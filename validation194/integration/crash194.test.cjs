'use strict';
// Only kill the child we just started, with an isolated temporary vault.
// Never inspect or terminate processes based on a lock file or inherited PID.
const test=require('node:test'),assert=require('node:assert/strict');
const {spawn}=require('node:child_process'),{once}=require('node:events');
const fs=require('node:fs/promises'),os=require('node:os'),path=require('node:path'),net=require('node:net');
const {setTimeout:sleep}=require('node:timers/promises'),{randomUUID}=require('node:crypto');
const C=require('../src/core.js'),A=require('../server/local-auth.cjs');
const {readCurrent,FORMAT}=require('../server/archive192.cjs');
const version=require('../package.json').version;

function fixture(){
 const at=Date.now()-60000;
 let state=C.createState(at,false);
 state=C.reduce(state,{type:'ADMIT',bedId:state.beds[0].id,name:'가상검사',chart:'T1234',
  therapies:[{therapyId:'heat',seconds:1200,trackingMode:'timer'},{therapyId:'deep',trackingMode:'check'}]},at,'fixture');
 for(let i=0;i<200;i++){
  const patientId=randomUUID(),chart='X'+(9000+i),name='가상기록'+i,admittedAt=at-86400000*(i+1);
  state.patients.push({id:patientId,chart,name,createdAt:admittedAt});
  state.visits.push({id:randomUUID(),patientId,chart,name,bedId:state.beds[0].id,bedNumber:1,
   staffId:null,staffName:'',body:'',note:'',admittedAt,dischargedAt:admittedAt+600000});
 }
 C.validate(state);return state;
}

async function withChild(dir,key,password,work){
 const probe=net.createServer();
 probe.listen(0,'127.0.0.1');await once(probe,'listening');
 const port=probe.address().port,origin='http://127.0.0.1:'+port;
 await new Promise(r=>probe.close(r));
 const child=spawn(process.execPath,['server/server.cjs'],{cwd:path.resolve(__dirname,'..'),env:{
  DATA_DIR:dir,LOCAL_AUTH_FILE:path.join(dir,'accounts.json'),PT_DATA_KEY:key.toString('base64'),
  PORT:String(port),PUBLIC_ORIGIN:origin,HOST:'127.0.0.1',APP_MODE:'local-secure'
 },stdio:['ignore','ignore','inherit']});
 const exit=once(child,'exit');
 let cookie='';
 async function send(route,body){
  const response=await fetch(origin+route,{method:body?'POST':'GET',
   headers:{Origin:origin,Cookie:cookie,'X-Care-Version':version,'X-RF-Target':'187','Content-Type':'application/json'},
   body:body?JSON.stringify(body):undefined,signal:AbortSignal.timeout(15000)});
  assert.equal(response.status,200,route);
  if(route==='/api/auth/login')cookie=response.headers.getSetCookie().map(v=>v.split(';')[0]).join('; ');
  return response.json();
 }
 try{
  for(let i=0;;i++){
   try{await send('/api/config');break}
   catch(e){if(child.exitCode!==null||e.cause?.code!=='ECONNREFUSED'||i>=300)throw e;await sleep(50)}
  }
  await send('/api/auth/login',{email:'owner',password});
  await work(send);
  assert.equal(child.kill('SIGKILL'),true);
  await exit;
  // A graceful shutdown removes the lock and materializes a monolithic board.
  assert.equal(await fs.readFile(path.join(dir,'server.lock'),'utf8'),String(child.pid));
  const raw=JSON.parse(await fs.readFile(path.join(dir,'board.enc'),'utf8'));
  assert.equal(A.unseal(raw,key).format,FORMAT);
 }finally{
  if(child.exitCode===null&&child.signalCode===null)child.kill('SIGKILL');
  await exit;
 }
}

test('194: acknowledged writes survive forced process exits and a fresh login cannot apply them twice',async t=>{
 const dir=await fs.mkdtemp(path.join(os.tmpdir(),'rf194-crash-'));
 t.after(()=>fs.rm(dir,{recursive:true,force:true,maxRetries:6}));
 const password=randomUUID(),{key}=await A.createVault(dir,'owner',password),initial=fixture();
 await fs.writeFile(path.join(dir,'board.enc'),JSON.stringify(A.seal(initial,key)));
 const [timer,check]=initial.sessions;
 const start={requestId:randomUUID(),revision:initial.revision,command:{type:'START',sessionId:timer.id}};
 const mark={requestId:randomUUID(),revision:initial.revision+1,op:'check',bedId:check.bedId,visitId:check.visitId,sessionId:check.id};
 const end={requestId:randomUUID(),revision:initial.revision+2,op:'end',bedId:timer.bedId,visitId:timer.visitId,sessionId:timer.id,reason:'가상시험'};
 const flow='/api/command',quick='/api/fix67/quick-action',receipt='/api/clinical-receipt';
 await withChild(dir,key,password,async send=>{
  assert.equal((await send(flow,start)).state.revision,start.revision+1);
  assert.equal((await send(quick,mark)).revision,mark.revision+1);
 });
 const recovered=await readCurrent(dir,key);
 assert.equal(recovered.revision,end.revision);
 assert.equal(recovered.sessions[0].status,'running');
 assert.equal(recovered.sessions[1].manualChecks.length,1);
 assert.deepEqual(recovered.visits,initial.visits);
 await withChild(dir,key,password,async send=>{
  for(const [route,request] of [[flow,start],[quick,mark]]){
   const proof=await send(receipt,request);
   assert.equal(proof.committed,true);assert.equal(proof.revision,request.revision+1);
   assert.equal((await send(route,request)).replayed,true);
  }
  assert.equal((await send('/api/state')).state.revision,end.revision);
  assert.equal((await send(quick,end)).revision,end.revision+1);
 });
 const final=await readCurrent(dir,key);
 assert.equal(final.revision,end.revision+1);
 assert.deepEqual(final.visits,initial.visits);
 assert.equal(final.sessions[0].status,'stopped');
 assert.equal(final.sessions[1].manualChecks.length,1);
 assert.deepEqual(final.requests.map(row=>row.id),[start.requestId,mark.requestId,end.requestId]);
 const audit=(await fs.readFile(path.join(dir,'audit.ndjson'),'utf8')).trim().split('\n').map(line=>JSON.parse(line));
 assert.deepEqual(audit.map(row=>row.command),['START','MARK_PERFORMED','STOP']);
});
