'use strict';
// Run from a separate Node process once per assembled runtime. No live server,
// existing accounts, patient files, or networking outside loopback are used.
// node validation194/bench194.cjs /path/to/runtime 5000,10000,30000,50000 4,8,12 1
// Append "expiry" to start one-second timers on each bed and call near expiry.
// JSONL, one line per sample. Measure SIGNAL HTTP to parsed response and
// admission POST to SSE arrival, not the time to paint a popup or hear audio.
const assert=require('node:assert/strict');
const fs=require('node:fs/promises'), path=require('node:path'), os=require('node:os');
const http=require('node:http'),net=require('node:net');
const {spawn}=require('node:child_process'),{once}=require('node:events');
const {randomUUID}=require('node:crypto'),{setTimeout:sleep}=require('node:timers/promises');
const [runtime,sizes='30000',counts='8',repeat='1',scenario='work']=process.argv.slice(2);
if(!runtime)throw Error('Specify an assembled runtime, visit counts, staff counts, and optional repeats.');
assert(['work','expiry'].includes(scenario));
const expiry=scenario==='expiry';
const root=path.resolve(runtime);
const C=require(path.join(root,'src/core.js')),auth=require(path.join(root,'server/local-auth.cjs'));
const version=require(path.join(root,'package.json')).version;
const operations=expiry?['start']:['start','check','pause','start','end'];
const now=()=>performance.now();
const round=n=>Math.round(10*n)/10;
function stats(numbers){
 const a=numbers.slice().sort((a,b)=>a-b);
 const p=f=>round(a[Math.ceil(f*a.length)-1]);
 return {n:a.length,p50:p(.5),p95:p(.95),p99:p(.99),max:p(1)};
}

function fixture(visits,clients){
 const at=Date.now()-60000;
 let state=C.createState(at,false);
 function apply(cmd,t=at){state=C.reduce(state,cmd,t,'fixture')}
 while(state.beds.length<clients)apply({type:'ADD_BED'});
 for(let i=0;i<clients;i++){
  apply({type:'ADMIT',bedId:state.beds[i].id,chart:'A'+(1000+i),name:'가상입실'+i,therapies:[
   {therapyId:'heat',trackingMode:'timer',seconds:expiry?1:1200},{therapyId:'deep',trackingMode:'check'}]});
 }
 for(let i=0;i<=operations.length;i++)apply({type:'QUEUE_ADD',chart:'Q'+(1000+i),name:'가상대기'+i});
 const active=state.beds.slice(0,clients).map(b=>{
  const ids=state.sessions.filter(t=>t.visitId===b.visitId);
  return {bedId:b.id,visitId:b.visitId,timer:ids.find(t=>C.trackingMode(t)==='timer').id,check:ids.find(t=>C.trackingMode(t)==='check').id};
 });
 const t0=at-86400000;
 let old=C.createState(t0,false);
 old=C.reduce(old,{type:'ADMIT',name:'가상',chart:'X1',bedId:old.beds[0].id,therapies:[{therapyId:'heat',seconds:180,trackingMode:'timer'}]},t0,'fixture');
 old=C.reduce(old,{type:'START',sessionId:old.sessions[0].id},t0,'fixture');
 old=C.reduce(old,{type:'TICK'},t0+181000,'fixture');
 assert.equal(old.sessions[0].status,'completed');
 // Each completed visit has a distinct prior patient and one timer record.
 const prior={patients:[],visits:[],sessions:[]};
 for(let i=0;i<visits;i++){
  const id=randomUUID(),name='가상이력'+i,chart='H'+(100000+i),visitId=randomUUID(),admittedAt=t0-1800000*(i+1);
  prior.patients.push({id,chart,name,createdAt:admittedAt});
  prior.visits.push({id:visitId,patientId:id,chart,name,bedId:state.beds[0].id,bedNumber:1,staffId:null,staffName:'',body:'',note:'',admittedAt,dischargedAt:admittedAt+600000});
  const row={...old.sessions[0],id:randomUUID(),patientId:id,visitId,name,chart};
  for(const key of ['createdAt','startedAt','endedAt'])row[key]+=admittedAt-t0;
  prior.sessions.push(row);
 }
 for(const key of Object.keys(prior))state[key]=prior[key].concat(state[key]);
 C.validate(state);
 return {state,active};
}

async function run(dir,visits,clients,iteration){
 const indices=Array.from({length:clients},(_,i)=>i);
 const accountFile=path.join(dir,'accounts.json');
 const vault=await auth.createVault(dir,'owner',randomUUID()),local=new auth.LocalAuth(accountFile);
 await local.init();
 const users=indices.map(i=>({email:'synthetic'+i,password:randomUUID()}));
 for(const {email,password} of users)await local.manageAccount({action:'create',username:email,password,role:'staff'});
 const {state,active}=fixture(visits,clients);
 const board=path.join(dir,'board.enc');
 await fs.writeFile(board,JSON.stringify(auth.seal(state,vault.key)));
 const probe=net.createServer();
 probe.listen(0,'127.0.0.1');await once(probe,'listening');
 const {port}=probe.address();await new Promise(resolve=>probe.close(resolve));
 const origin='http://127.0.0.1:'+port, cookies=[],ctrl=new AbortController();
 const child=spawn(process.execPath,['server/server.cjs'],{cwd:root,env:{
  APP_MODE:'local-secure',HOST:'127.0.0.1',PORT:String(port),PUBLIC_ORIGIN:origin,
  DATA_DIR:dir,LOCAL_AUTH_FILE:accountFile,PT_DATA_KEY:vault.key.toString('base64')
 },stdio:['ignore','ignore','inherit']});
 const exit=once(child,'exit');
 async function stop(){
  ctrl.abort();
  if(child.exitCode===null&&child.signalCode===null)child.kill('SIGTERM');
  const timeout=setTimeout(()=>child.kill('SIGKILL'),120000);
  try{const [code]=await exit;assert.equal(code,0,'server shutdown')}finally{clearTimeout(timeout)}
 }
 const admission='/api/admission186',clinical='/api/fix67/quick-action';
 async function send(i,route,data){
  const start=now();
  // One authenticated local client and connection pool identity per session.
  const req=http.request(origin+route,{method:data?'POST':'GET',localAddress:'127.0.0.'+(2+i),
   headers:{Origin:origin,'X-Care-Version':version,'X-RF-Target':'187',Cookie:cookies[i]||'','Content-Type':'application/json'},
   signal:AbortSignal.any([ctrl.signal,AbortSignal.timeout(90000)])});
  const pending=once(req,'response');req.end(data?JSON.stringify(data):undefined);
  const [res]=await pending;
  let raw='';res.setEncoding('utf8');for await(const chunk of res)raw+=chunk;
  assert.equal(res.statusCode,200,route+' '+(data?.op||data?.action||'')+' HTTP '+res.statusCode);
  const result=JSON.parse(raw);
  if(route==='/api/auth/login')cookies[i]=res.headers['set-cookie'].map(v=>v.split(';')[0]).join('; ');
  return {ms:now()-start,result};
 }
 const samples=[],sseMs=[],payloads=[],waves=[];
 let idleMs,finalRevision,firstCallAt;
 try{
  const end=now()+120000;
  for(;;){
   if(child.exitCode!==null||now()>end)throw Error('Server did not start');
   try{await send(0,'/api/config');break}catch(e){if(e.code!=='ECONNREFUSED')throw e;await sleep(75)}
  }
  await Promise.all(indices.map(i=>send(i,'/api/auth/login',users[i])));
  assert.equal(new Set(cookies).size,clients);
  const desk=clients-1;
  const stream=await fetch(origin+'/api/events?station=frontdesk&admission186=1&admissionOnly=1',{
   headers:{Cookie:cookies[desk]},signal:AbortSignal.any([ctrl.signal,AbortSignal.timeout(300000)])});
  assert.equal(stream.status,200);
  const reader=stream.body.pipeThrough(new TextDecoderStream()).getReader();
  let text='';
  async function receive(id){
   const timer=setTimeout(()=>ctrl.abort(),90000);
   try{
    for(;;){
     let n;
     while((n=text.indexOf('\n\n'))>=0){
      const frame=text.slice(0,n);text=text.slice(n+2);
      if(!frame.startsWith('event: admission186\n'))continue;
      const snapshot=JSON.parse(frame.split('\ndata: ')[1]);
      if(!id)return snapshot;
      const row=snapshot.rows.find(q=>q.queueId===id&&q.status==='sent');
      if(row)return row;
     }
     const part=await reader.read();assert(!part.done,'desk disconnected');text+=part.value;
    }
   }finally{clearTimeout(timer)}
  }
  let {revision}=await receive();
  assert.equal(revision,state.revision);
  async function call(n){
   const {id:queueId,chart}=state.queue[n];
   if(n===0)firstCallAt=Date.now();
   const started=now();
   const [hit]=await Promise.all([receive(queueId).then(row=>({row,ms:now()-started})),
    send(0,admission,{station:'therapy',action:'call',calledAt:0,queueId,chart})]);
   const ack={station:'frontdesk',action:'received',calledAt:hit.row.calledAt,queueId};
   const {result}=await send(desk,admission,ack);
   const delivered=result.rows.find(q=>q.queueId===queueId);
   assert(delivered.receivedAt&&delivered.status==='sent');
   const reply=await send(desk,admission,{...ack,action:'reply',reason:'안내했어요'});
   assert.equal(reply.result.rows.find(q=>q.queueId===queueId).status,'moving');
   return hit.ms;
  }
  for(const [n,op] of operations.entries()){
   const tasks=active.map(({bedId,visitId,timer,check},i)=>{
    const body={requestId:randomUUID(),revision,bedId,visitId,op,sessionId:op==='check'?check:timer,...(op==='end'?{reason:'가상시험'}:{})};
    payloads.push([i,body]);return send(i,clinical,body);
   });
   // First commit also queues the store's normal hourly backup.
   const [done,delivery]=await Promise.all([Promise.all(tasks),sleep(expiry?1000:2).then(()=>call(n))]);
   const elapsed=done.map(v=>v.ms);
   sseMs.push(delivery);samples.push(...elapsed);
   waves.push({op,workMs:stats(elapsed),sseMs:round(delivery)});
   revision+=clients+2;
   if(expiry){
    // TICK can commit its own revision or be included in a clinical change.
    const deadline=now()+30000;
    for(;;){
     const {result}=await send(0,'/api/fix67/quick-board');
     if(active.every(({timer},i)=>result.beds[i].therapies.some(t=>t.id===timer&&t.status==='completed'))){
      assert(result.revision>=revision);revision=result.revision;break;
     }
     assert(now()<deadline,'timer did not expire');
     await sleep(250);
    }
   }else assert.equal((await send(0,'/api/fix67/quick-board')).result.revision,revision);
  }
  idleMs=await call(operations.length);
  finalRevision=revision+2;
  for(const [i,body] of payloads){
   assert.equal((await send(i,'/api/clinical-receipt',body)).result.committed,true);
   const replay=await send(i,clinical,body);
   assert.equal(replay.result.replayed,true);
   assert.equal(replay.result.revision,finalRevision);
  }
 }finally{await stop()}
 const decode=async file=>auth.unseal(JSON.parse(await fs.readFile(file)),vault.key);
 const saved=await decode(board);
 C.validate(saved);
 assert.equal(saved.revision,finalRevision);
 assert.equal(saved.visits.length,visits+clients);
 const ids=new Set(saved.requests.map(r=>r.id));
 for(const [,body] of payloads)assert(ids.has(body.requestId));
 assert.equal(saved.requests.length,payloads.length);
 const endings=[];
 for(const {timer,check} of active){
  const row=saved.sessions.find(t=>t.id===timer);
  assert.equal(row.status,expiry?'completed':'stopped');
  assert.equal(saved.sessions.find(t=>t.id===check).manualChecks.length,expiry?0:1);
  if(expiry){
   assert.equal(row.endedAt-row.startedAt,1000);
   assert.equal(saved.alerts.filter(a=>a.sessionId===timer&&a.at===row.endedAt).length,1);
   endings.push(row.endedAt);
  }
 }
 assert.equal(saved.queue.filter(q=>q.admission186?.status==='moving').length,operations.length+1);
 const backups=path.join(dir,'backups'),names=await fs.readdir(backups);
 const hourly=names.filter(name=>name.startsWith('hourly-')).sort();
 assert(hourly.length>0,'missing hourly backup');
 for(const name of hourly){
  const copy=await decode(path.join(backups,name));C.validate(copy);
  assert.equal(copy.visits.length,saved.visits.length);
  assert(copy.revision>state.revision&&copy.revision<=saved.revision);
 }
 const shutdown=names.find(name=>name.startsWith('shutdown-'));
 assert(shutdown,'missing shutdown backup');
 assert.deepEqual(await decode(path.join(backups,shutdown)),saved);
 const timers=expiry?{
  expiredOnce:endings.length,callAfterFirstDeadlineMs:firstCallAt-Math.min(...endings),
  hourlyWriteAfterFirstDeadlineMs:round((await fs.stat(path.join(backups,hourly[0]))).mtimeMs-Math.min(...endings))
 }:undefined;
 return {version,node:process.version,visits,clients,iteration,timers,workMs:stats(samples),sseMs:stats(sseMs),
  idleSseMs:round(idleMs),waves,uniqueClinicalCommits:payloads.length,verifiedReplays:payloads.length,
  verifiedReplies:operations.length+1,hourlyBackups:hourly.length,shutdownMatched:true};
}

async function main(){
 function list(value,min,max){
  const values=value.split(',').map(Number);
  assert(values.every(n=>Number.isSafeInteger(n)&&n>=min&&n<=max),'Invalid visit, session or iteration count');
  return values;
 }
 const sizesList=list(sizes,0,50000),countsList=list(counts,2,12);
 assert(/^\d+$/.test(repeat));const [trials]=list(repeat,1,100);
 for(let iteration=1;iteration<=trials;iteration++)for(const visits of sizesList)for(const clients of countsList){
  const dir=await fs.mkdtemp(path.join(os.tmpdir(),'rf194-bench-'));
  try{console.log(JSON.stringify(await run(dir,visits,clients,iteration)))}
  finally{await fs.rm(dir,{recursive:true,force:true,maxRetries:5})}
 }
}
main().catch(e=>{console.error(e.message,e.stack?.split('\n').filter(x=>x.includes('bench194.cjs:')).join('\n'));process.exitCode=1});
