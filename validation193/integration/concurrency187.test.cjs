'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs/promises'),path=require('node:path'),os=require('node:os'),net=require('node:net');
const {spawn}=require('node:child_process');
const C=require('../src/core.js'),A=require('../server/admission186.cjs');
const {randomUUID}=require('node:crypto');
const {journal}=require('../server/concurrency187.cjs');
test('187 journal expires, keeps true collisions, does not accept gaps, force or restored states',()=>{
 let tick=0;const gate=journal(()=>tick);
 const s=C.createState(Date.now(),true),z=C.copy(s),b=s.beds.find(b=>b.visitId);
 const task={type:'START',sessionId:s.sessions.find(t=>t.visitId===b.visitId).id};
 z.revision++;
 gate.commit(z,s,'OTHER');
 assert.ok(gate.permits(z,s.revision,task));
 // The store accepts a no-op without replacing its state or incrementing the revision.
 gate.commit(C.copy(z),z,'ACK_ALL');
 assert.ok(gate.permits(z,s.revision,task),'unchanged acknowledgement must keep unrelated updates eligible');
 const restart=journal(()=>tick);restart.commit(z,s,'OTHER');restart.commit(z,z,'RESTORE');
 assert.equal(restart.permits(z,s.revision,task),false);
 assert.equal(gate.permits(z,s.revision,{...task,type:'EXTEND'}),false);
 assert.equal(gate.permits(z,s.revision-1,task),false);
 assert.equal(gate.permits(z,s.revision,{...task,expectedRevision:s.revision-1}),false);
 assert.equal(gate.permits(z,s.revision,{type:'DISCHARGE',force:true,bedId:b.id}),false);
 assert.equal(gate.permits(z,s.revision,{type:'ACK_ALL'}),false);
 tick=120001;assert.equal(gate.permits(z,s.revision,task),false);
 const y=C.copy(z);y.revision++;y.sessions.find(t=>t.id===task.sessionId).note='changed';
 gate.commit(y,z,'UPDATE');
 assert.equal(gate.permits(y,z.revision,task),false);
 const r=C.copy(y);r.revision++;
 gate.commit(r,y,'RESTORE');assert.equal(gate.permits(r,y.revision,task),false);
});
async function freePort(){
 const s=net.createServer();await new Promise(r=>s.listen(0,'127.0.0.1',r));
 const {port}=s.address();await new Promise(r=>s.close(r));return port;
}
test('187 two active beds, real encrypted server, no false conflicts, exact once and no stale override',async()=>{
 const dir=await fs.mkdtemp(path.join(os.tmpdir(),'rf186-'));
 const port=await freePort(),base='http://127.0.0.1:'+port;
 const password='Synthetic-186-Testing!',vault=await require('../server/local-auth.cjs').createVault(dir,'admin',password);
 const version=require('../package.json').version;
 const child=spawn(process.execPath,['server/server.cjs'],{cwd:path.resolve(__dirname,'..'),env:{
  ...process.env,APP_MODE:'local-secure',DATA_DIR:dir,LOCAL_AUTH_FILE:path.join(dir,'accounts.json'),PT_DATA_KEY:vault.key.toString('base64'),
  HOST:'127.0.0.1',PORT:String(port),PUBLIC_ORIGIN:base},stdio:['ignore','ignore','inherit']});
 let cookie='',active=[];
 async function request(route,data,status=200,headers={}){
  const response=await fetch(base+route,{method:data?'POST':'GET',headers:{Origin:base,'X-Care-Version':version,Cookie:cookie,...headers,'Content-Type':'application/json'},
   body:data?JSON.stringify(data):undefined,signal:AbortSignal.timeout(8000)});
  if(route==='/api/auth/login')cookie=response.headers.getSetCookie().map(x=>x.split(';')[0]).join('; ');
  const json=await response.json();
  if(status)assert.equal(response.status,status,JSON.stringify(json).slice(0,220));
  return {code:response.status,...json};
 }
 try{
  let started=false;for(let i=0;i<130;i++){try{await request('/api/config');started=true;break}catch{await new Promise(r=>setTimeout(r,40))}}
  assert.equal(started,true);await request('/api/auth/login',{email:'admin',password});
  const initial=await request('/api/state');
  assert.ok(initial.stamp);
  const same=await request('/api/state',null,200,{'X-RF-Snapshot':initial.stamp});
  assert.ok(same.unchanged);assert.equal(same.state,undefined);
  const headers={'X-RF-Target':'187'};
  const cmd=(s,c,status=200,id=randomUUID(),h=headers)=>request('/api/command',{revision:s.revision,command:c,requestId:id},status,h);
  const admit=(s,i)=>cmd(s,{type:'ADMIT',bedId:s.beds[i].id,chart:'100'+i,name:'가상'+i,therapies:[{therapyId:'heat',trackingMode:'timer'}]});
  const a=await admit(initial.state,0),b=await admit(a.state,1);
  assert.ok((await request('/api/state',null,200,{'X-RF-Snapshot':initial.stamp})).state);
  const x=b.state.sessions[0],y=b.state.sessions[1];
  const op=(t,kind)=>({type:kind,sessionId:t.id});
  const [k,l]=await Promise.all([cmd(b.state,op(x,'START')),cmd(b.state,op(y,'START'))]);
  const cur=(await request('/api/state')).state;
  assert.equal(cur.revision,b.state.revision+2);assert.ok(cur.sessions.every(t=>t.status==='running'));
  // Another operator working on the SAME patient must review the new state.
  await cmd(b.state,op(x,'PAUSE'),409);
  const k2=await cmd(cur,op(x,'PAUSE'));
  await cmd(cur,op(y,'PAUSE'),409,randomUUID(),{});
  const quick={revision:cur.revision,op:'pause',requestId:randomUUID(),bedId:y.bedId,sessionId:y.id,visitId:y.visitId};
  const act=(d,status=200)=>request('/api/fix67/quick-action',d,status,headers);
  const [r1,r2]=await Promise.all([act(quick),act(quick)]);
  assert.equal(r1.revision,r2.revision);assert.equal(r1.revision,k2.state.revision+1);
  await act({...quick,op:'start'},409);
  const end=(await request('/api/state')).state;
  assert.ok(end.sessions.every(t=>t.status==='paused'));
  const req=randomUUID();
  const startResult=await cmd(end,op(x,'START'),200,req);
  const replay=await cmd(end,op(x,'START'),200,req);
  assert.equal(replay.replayed,true);assert.equal(replay.state.revision,startResult.state.revision);
  await cmd(end,op(y,'START'),409,req);
  const z=await cmd(startResult.state,{type:'QUEUE_ADD',chart:'4567',name:'가상대기'});
  const q=z.state.queue[0];
  await request('/api/queue/call',{queueId:q.id,queueChart:q.chart,targetStation:'therapy',sourceStation:'frontdesk'});
  const timer=await cmd(z.state,op(x,'PAUSE'));
  assert.equal(timer.state.queue.length,1);assert.ok(timer.state.queue[0].lastCalledAt);
  assert.equal(timer.state.sessions[0].status,'paused');
 }finally{
  for(const c of active)c.abort();
  if(child.exitCode===null){child.kill('SIGTERM');await new Promise(r=>child.once('exit',r))}
  await fs.rm(dir,{recursive:true,force:true});
 }
});
