'use strict';
// Also works when placed in the generated runtime's tests/ directory.
const {test}=require('node:test'), assert=require('node:assert/strict');
const fs=require('node:fs/promises'),os=require('node:os'),path=require('node:path'),net=require('node:net');
const {randomUUID}=require('node:crypto'),{spawn}=require('node:child_process'),{setTimeout:sleep}=require('node:timers/promises');
const dir=path.resolve(__dirname,'..');
const candidates=[dir,path.join(dir,'runtime'),path.resolve(dir,'../../runtime'),process.cwd()];
const rt=process.env.RF188_RUNTIME||candidates.find(root=>require('node:fs').existsSync(path.join(root,'src/core.js')));
const auth=require(path.join(rt,'server/local-auth.cjs')),C=require(path.join(rt,'src/core.js'));
const version=require(path.join(rt,'package.json')).version;
const {journal}=require(path.join(rt,'server/concurrency187.cjs'));
test('188: queue dependencies, alerts, boot and restore boundaries',()=>{
 const at=Date.now(), j=journal(),base=C.reduce(C.createState(at,false),{type:'QUEUE_ADD',chart:'X100',name:'예시'},at,'a');
 const q=base.queue[0], command={type:'ADMIT',bedId:base.beds[0].id,queueId:q.id,chart:q.chart,name:q.name};
 function verify(change,expected){
  const next=C.copy(base);
  change(next);
  next.revision++;
  j.commit(next,base,'TEST');
  assert.equal(j.permits(next,base.revision,command),expected);
  assert.equal(journal().permits(next,base.revision,command),false);
  j.commit(next,base,'RESTORE');
  assert.equal(j.permits(next,base.revision,command),false);
 }
 verify(s=>s.patients.push({chart:'X101',name:'다른예시',id:'new'}),true);
 verify(s=>s.patients.push({chart:q.chart,name:q.name,id:'new'}),false);
 verify(s=>s.patients.push({chart:'X102',name:q.name,id:'new'}),false);
 verify(s=>s.queue[0].away={since:at},false);
 verify(s=>s.appointments.push({id:'test',queueId:q.id}),false);
 verify(s=>s.appointments.push({id:'test',queueId:'other',chart:'other'}),true);
 verify(s=>s.beds[0].readiness='cleaning',false);
 const alarms=C.createState(at,true),open=alarms.beds[0].visitId;
 alarms.alerts=[{id:'test',visitId:open}];const updated=C.copy(alarms);updated.revision++;
 j.commit(updated,alarms,'TEST');
 assert.equal(j.permits(updated,alarms.revision,{type:'ACK_MANY',alertIds:['test']}),true);
 const acknowledged=C.copy(updated);acknowledged.revision++;acknowledged.alerts[0].ackAt=at;j.commit(acknowledged,updated,'ACK');
 assert.equal(j.permits(acknowledged,updated.revision,{type:'ACK_MANY',alertIds:['test']}),false);
});
async function freePort(){
 const s=net.createServer();await new Promise(r=>s.listen(0,'127.0.0.1',r));
 const {port}=s.address();await new Promise(r=>s.close(r));return port;
}
test('188: four independently authenticated staff, concurrent FLOW and SIGNAL against real encrypted local server', async t=>{
 const temp=await fs.mkdtemp(path.join(os.tmpdir(),'rf188-clients-')),port=await freePort(),origin='http://127.0.0.1:'+port;
 const password='Test-Only!'+randomUUID(),vault=await auth.createVault(temp,'admin',password);
 const child=spawn(process.execPath,['server/server.cjs'],{cwd:rt,env:{...process.env,APP_MODE:'local-secure',DATA_DIR:temp,LOCAL_AUTH_FILE:path.join(temp,'accounts.json'),PT_DATA_KEY:vault.key.toString('base64'),HOST:'127.0.0.1',PORT:String(port),PUBLIC_ORIGIN:origin},stdio:['ignore','ignore','inherit']});
 const cookies=[],latencies=[],outcomes={};
 const cmd='/api/command',quick='/api/fix67/quick-action',receipt='/api/clinical-receipt',board='/api/fix67/quick-board';
 async function send(client,route,data,expected=200){
  const tm=performance.now();
  const res=await fetch(origin+route,{method:data?'POST':'GET',headers:{Origin:origin,'X-Care-Version':version,'X-RF-Target':'187',Cookie:cookies[client]||'','Content-Type':'application/json'},body:data&&JSON.stringify(data),signal:AbortSignal.timeout(12000)});
  if(route==='/api/auth/login')cookies[client]=res.headers.getSetCookie().map(x=>x.split(';')[0]).join('; ');
  const json=await res.json();
  if(expected)assert.equal(res.status,expected,route+' '+(data?.command?.type||data?.op||'')+' '+(json.error||''));
  if(route===cmd||route===quick){outcomes[res.status]=(outcomes[res.status]||0)+1;if(res.ok)latencies.push(performance.now()-tm);}
  return {...json,code:res.status};
 }
 const state=async(i=0)=>(await send(i,'/api/state')).state;
 const flow=(s,c)=>({requestId:randomUUID(),revision:s.revision,command:c});
 const wait=(s,i,n=i)=>({type:'ADMIT',queueId:s.queue[i].id,bedId:s.beds[n].id,chart:s.queue[i].chart,name:s.queue[i].name,expectedRevision:s.revision,therapies:[{therapyId:'heat',trackingMode:'timer'},{therapyId:'deep',trackingMode:'check'}]});
 const assign=(s,i,n=i)=>({requestId:randomUUID(),revision:s.revision,op:'assign',bedId:s.beds[n].id,queueId:s.queue[i].id});
 const target=(s,i,mode='timer')=>s.sessions.find(t=>t.visitId===s.beds[i].visitId&&C.trackingMode(t)===mode);
 const start=(s,i)=>flow(s,{type:'START',sessionId:target(s,i).id});
 const quickOp=(s,i,op)=>({requestId:randomUUID(),revision:s.revision,op,bedId:s.beds[i].id,visitId:s.beds[i].visitId,sessionId:target(s,i,op==='check'?'check':'timer').id,...(op==='end'?{reason:'시험'}:{})});
 const check=(s,i)=>flow(s,{type:'MARK_PERFORMED',sessionId:target(s,i,'check').id,visitId:s.beds[i].visitId,expectedChecks:0,expectedRevision:s.revision});
 const end=(s,i)=>flow(s,{type:'STOP',sessionId:target(s,i).id,visitId:s.beds[i].visitId,expectedRevision:s.revision,reason:'시험'});
 try{
  for(let i=0;i<150;i++){try{await send(0,'/api/config');break}catch{if(i===149)throw Error('boot failed');await sleep(40)}}
  for(let i=1;i<=4;i++){
   await send(0,'/api/auth/login',{email:'admin',password});
   const username='rtTest'+i;
   await send(0,'/api/accounts',{action:'create',username,password,role:'staff'});
  }
  for(let i=1;i<=4;i++)await send(i,'/api/auth/login',{email:'rtTest'+i,password});
  assert.equal(new Set(cookies.slice(1)).size,4);cookies[0]=cookies[1];
  let s=await state();
  for(let i=0;i<9;i++)s=(await send(0,cmd,flow(s,{type:'QUEUE_ADD',chart:'1880'+i,name:'가상시험'+i,plannedTherapies:['heat','deep']}))).state;
  const four=[0,1,2,3];
  const revisions=await Promise.all(four.map(i=>state(1+i)));
  assert(revisions.every(v=>v.revision===s.revision));
  const applyAll=async list=>{
   const rev=s.revision;
   await Promise.all(list.map(([i,route,body])=>send(i,route,body)));
   s=await state();assert.equal(s.revision,rev+list.length);
  };
  await applyAll(four.map(i=>[i+1,...(i%2?[quick,assign(s,i)]:[cmd,flow(s,wait(s,i))])]));
  for(const i of four){assert.equal(s.queue[i].visitId,s.beds[i].visitId);assert.equal(s.queue[i].status,'admitted');}
  // Two distinct therapies for each of four patients from the same revision.
  const first=start(s,0),second=quickOp(s,1,'start');
  assert.equal((await send(1,receipt,first)).committed,false);
  await applyAll(four.flatMap(i=>[
   [i+1,...(i%2?[quick,i===1?second:quickOp(s,i,'start')]:[cmd,i===0?first:start(s,i)])],
   [(i+1)%4+1,...(i%2?[cmd,check(s,i)]:[quick,quickOp(s,i,'check')])]
  ]));
  for(const i of four){
   assert.equal(target(s,i).status,'running');assert.equal(target(s,i,'check').manualChecks.length,1);
  }
  const before=s.revision;
  // Simulate response loss: recover by receipt, then replay the identical
  // request multiple times. Neither actor nor edited content can be swapped.
  for(const [i,route,body] of [[1,cmd,first],[2,quick,second]]){
   const proof=await send(i,receipt,body);assert.equal(proof.committed,true);assert.ok(proof.revision<=before);
   assert.equal(proof.state,undefined);
   await Promise.all([send(i,route,body),send(i,route,body),send(i,route,body)]);
   await send(4,receipt,body,409);await send(4,route,body,409);
   const changed=body.command?{...body,command:{...body.command,type:'PAUSE'}}:{...body,op:'pause'};
   await send(i,receipt,changed,409);await send(i,route,changed,409);
   await send(i,receipt,{...body,revision:s.revision},409);
  }
  await send(5,receipt,first,401);
  s=await state();assert.equal(s.revision,before);
  await applyAll(four.map(i=>[i+1,...(i%2?[cmd,end(s,i)]:[quick,quickOp(s,i,'end')])]));
  for(const i of four)assert.equal(target(s,i).status,'stopped');
  await send(1,cmd,first);assert.equal(target(await state(),0).status,'stopped');
  // A true collision on one bed must leave the losing patient waiting.
  async function race(routeA,a,routeB,b,reason){
   const rev=s.revision;
   const results=await Promise.all([send(1,routeA,a,null),send(2,routeB,b,null)]);
   assert.deepEqual(results.map(x=>x.code).sort(),[200,409]);
   if(reason)assert.equal(results.find(x=>x.code===409).conflictReason,reason);
   s=await state();assert.equal(s.revision,rev+1);
  }
  await race(cmd,flow(s,wait(s,4)),quick,assign(s,5,4),'bed_taken');
  const lost=[4,5].find(i=>s.queue[i].status==='waiting');assert.ok(lost!==undefined);
  await race(cmd,flow(s,wait(s,lost,5)),quick,assign(s,lost,6),'queue_changed');
  assert.equal(s.beds.filter(b=>b.visitId===s.queue[lost].visitId).length,1);
  await race(cmd,start(s,4),quick,quickOp(s,4,'start'),'session_changed');
  await race(quick,quickOp(s,4,'check'),cmd,check(s,4),'session_changed');
  await race(cmd,end(s,4),quick,quickOp(s,4,'end'),'session_changed');
  assert.equal(target(s,4,'check').manualChecks.length,1);
  assert.equal(s.audit.filter(x=>x.ref===target(s,4).id&&['START','STOP'].includes(x.type)).length,2);
  // The current user's undo is limited to the exact queue assignment.
  const unused=s.beds.findIndex(b=>!b.visitId);
  const q=await send(3,quick,assign(s,6,unused)),bed=q.beds[unused];
  const undo={requestId:randomUUID(),revision:q.revision,bedId:bed.id,op:'undo-assign',visitId:bed.visitId,undoId:bed.actions.undoAssignId};
  assert.ok(undo.undoId);assert.equal((await send(2,board)).beds[unused].actions.undoAssignId,undefined);
  await send(2,quick,undo,409);await send(3,quick,undo);
  s=await state();assert.equal(s.queue[6].status,'waiting');assert.equal(s.beds[unused].visitId,null);
  const again=await send(3,quick,assign(s,6,unused)),b=again.beds[unused];
  s=await state();await send(2,cmd,start(s,unused));s=await state();
  await send(3,quick,{...undo,requestId:randomUUID(),revision:s.revision,visitId:b.visitId,undoId:b.actions.undoAssignId},409);
  const memo={type:'EFF_NOTES',bedId:b.id,visitId:b.visitId,patientId:b.patientId,expectedPatientMemo:'',expectedVisitNote:'',patientMemo:'',visitNote:'기록A'};
  await send(3,cmd,flow(s,memo));
  const conflict=await send(4,cmd,flow(s,{...memo,visitNote:'기록B'}),409);
  assert.equal(conflict.fieldConflict.current,'기록A');assert.equal(conflict.fieldConflict.draft,'기록B');
  await send(4,cmd,flow(s,{...memo,bedId:s.beds[0].id,visitNote:'기록C'}),409);
  s=await state();assert.equal(s.beds[unused].note,'기록A');C.validate(s);
  for(const i of four)assert.deepEqual(await state(i+1),s);
  latencies.sort((a,b)=>a-b);
  t.diagnostic(JSON.stringify({version,clients:4,outcomes,latencyMsSuccessfulLoopbackIncludingReplay:{p50:Math.round(latencies[Math.floor(latencies.length/2)]),p95:Math.round(latencies[Math.ceil(.95*latencies.length)-1]),max:Math.round(latencies.at(-1))}}));
 }finally{
  if(child.exitCode===null){const exited=new Promise(r=>child.once('exit',r));child.kill('SIGTERM');await exited;}
  await fs.rm(temp,{recursive:true,force:true});
 }
});
