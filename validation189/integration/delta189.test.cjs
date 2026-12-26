'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const path=require('node:path'),os=require('node:os'),net=require('node:net'),fs=require('node:fs/promises');
const {spawn}=require('node:child_process'),{randomUUID}=require('node:crypto'),{setTimeout:sleep}=require('node:timers/promises');
const {journal}=require('../server/delta189.cjs'),wire=require('../public/sage/delta189.js');
const C=require('../src/core.js'),A=require('../server/local-auth.cjs');
const version=require('../package.json').version;
const json=x=>JSON.parse(JSON.stringify(x));
test('189 delta covers additions, edits, truncation, deletion, growth, log rotation and missed updates immutably',()=>{
 const start={revision:1,beds:[{id:'a',details:{r:[1,2]}},{id:'b'}],visits:[{id:1},{id:2}],x:'drop',requests:Array.from({length:4096},(_,i)=>({id:'rq'+i}))};
 const log=journal('demo',s=>s);let prev=start;
 const stamp=s=>'demo-'+s.revision,revs=[start];
 for(let i=0;i<6;i++){
  const next=json(prev);next.revision++;
  if(i===0){next.beds[0].details.r.pop();next.visits.length=1;delete next.x}
  if(i===1){next.visits.push({id:3},{id:4});next.y=[]}
  if(i===2){next.beds.shift();next.y.push(2);next.x='new'}
  if(i===3){next.beds.unshift({id:'c'});next.visits[0].id=42;next.y=null}
  if(i===4){delete next.y;next.visits=[]}
  if(i===5){next.visits.push({id:42})}
  next.requests.shift();next.requests.push({id:'test-'+i});
  log.commit(next,prev,'START');
  for(const base of revs){
   const msg=json({stamp:stamp(next),delta189:log.read(stamp(base),next)});
   assert.ok(JSON.stringify(msg).length<1024);
   const old=json(base),out=wire.resolve(base,stamp(base),msg);
   assert.deepEqual(out,next);assert.deepEqual(base,old);
   assert.ok(wire.changes(out,base).includes('requests'));
   if(base!==prev)assert.equal(wire.changes(out,prev),null);
   assert.equal(wire.changes(json(out)),null);
  }
  revs.push(next);prev=next;
 }
});
test('189 delta rejects malformed packets, inconsistent stamps, unsafe keys, gaps, expired or restored data',()=>{
 let now=1;
 const log=journal('session',x=>x,()=>now),base={revision:4,rows:[1]},next={revision:5,rows:[1,2]};
 log.commit(next,base,'CHANGE');
 const msg={stamp:'session-5',delta189:json(log.read('session-4',next))};
 assert.deepEqual(wire.resolve(base,'session-4',msg),next);
 for(const tamper of [
  d=>d.rows.rows[3].pop(),d=>d.rows.rows[3].push([1,3]),d=>d.rows.rows[3].push([9,2]),
  d=>d.rows.rows[0]=0,d=>d.set.revision=99,d=>d.remove.push('rows'),d=>d.remove.push('prototype'),
  d=>d.v=188,d=>d.set.signalLiveChat=[],d=>d.base='session-3'
 ]){
  const packet=json(msg);tamper(packet.delta189);
  assert.equal(wire.resolve(base,'session-4',packet),undefined);
 }
 for(const key of ['session-0','session-3','session-04','session-5','other-4','',null])assert.equal(log.read(key,next),undefined);
 now=120002;assert.equal(log.read('session-4',next),undefined);
 const restored={revision:6,rows:[]};log.commit(restored,next,'RESTORE');assert.equal(log.read('session-5',restored),undefined);
 const y={revision:8};log.commit(y,restored,'CHANGE');assert.equal(log.read('session-6',y),undefined);
 const giant={revision:9,rows:Array.from({length:500},(_,n)=>n)};log.commit(giant,y,'CHANGE');
 const replaced={revision:10,rows:giant.rows.map(x=>-x)};log.commit(replaced,giant,'CHANGE');
 assert.equal(log.read('session-9',replaced),undefined);
});
test('189 authenticated FLOW delta matches full board after simultaneous admissions and timers, preserves old snapshot clients and conflicts',async t=>{
 const tmp=await fs.mkdtemp(path.join(os.tmpdir(),'rf189delta-')),sock=net.createServer();
 await new Promise(r=>sock.listen(0,'127.0.0.1',r));const port=sock.address().port;await new Promise(r=>sock.close(r));
 const base='http://127.0.0.1:'+port,pass='Synthetic-DElta-'+randomUUID()+'!',vault=await A.createVault(tmp,'admin',pass);
 const old=Date.now()-86400000,s=C.createState(old,false);
 for(let i=0;i<1000;i++){
  const patientId=randomUUID(),chart='OLD'+String(i+1).padStart(4,'0'),name='예시기록'+i,at=old-1800000*(i+1);
  s.patients.push({id:patientId,chart,name,createdAt:at});
  s.visits.push({id:randomUUID(),patientId,chart,name,bedId:s.beds[0].id,bedNumber:1,staffId:null,staffName:'',body:'',note:'',admittedAt:at,dischargedAt:at+600000});
 }
 C.validate(s);await fs.writeFile(path.join(tmp,'board.enc'),JSON.stringify(A.seal(s,vault.key)));
 const child=spawn(process.execPath,['server/server.cjs'],{cwd:path.resolve(__dirname,'..'),env:{...process.env,APP_MODE:'local-secure',PORT:String(port),HOST:'127.0.0.1',PUBLIC_ORIGIN:base,DATA_DIR:tmp,LOCAL_AUTH_FILE:path.join(tmp,'accounts.json'),PT_DATA_KEY:vault.key.toString('base64')},stdio:['ignore','ignore','inherit']});
 let cookie='';
 async function request(route,data=null,headers={},status=200){
  const res=await fetch(base+route,{method:data?'POST':'GET',headers:{'Content-Type':'application/json',Origin:base,'X-Care-Version':version,Cookie:cookie,...headers},body:data?JSON.stringify(data):undefined,signal:AbortSignal.timeout(10000)});
  if(route==='/api/auth/login')cookie=res.headers.getSetCookie().map(v=>v.split(';')[0]).join('; ');
  const body=await res.json();assert.equal(res.status,status,route+' '+(body.error||''));
  return body;
 }
 const read=(headers={},status=200)=>request('/api/state',null,headers,status);
 const headers=s=>({'X-RF-Delta':'189','X-RF-Snapshot':s.stamp,'X-RF-Target':'187'});
 const write=(s,command,id=randomUUID(),status=200,h=headers(s))=>request('/api/command',{command,requestId:id,revision:s.state.revision},h,status);
 const apply=(s,r)=>{
  assert.ok(r.delta189);assert.equal(r.state,undefined);
  const state=wire.resolve(s.state,s.stamp,r);assert.ok(state);return {state,stamp:r.stamp};
 };
 try{
  for(let i=0;i<150;i++){try{await request('/api/config');break}catch(e){if(i===149)throw e;await sleep(50)}}
  await read(headers({stamp:'fake'}),401);
  await request('/api/auth/login',{email:'admin',password:pass});
  const initial=await read();assert.ok(initial.stamp);assert.equal(initial.state.visits.length,1000);
  assert.equal((await read(headers(initial))).unchanged,true);
  const admit=(i)=>({type:'ADMIT',bedId:initial.state.beds[i].id,chart:'NEW'+i,name:'예시입실'+i,therapies:[{therapyId:'heat',trackingMode:'timer'}]});
  const first=apply(initial,await write(initial,admit(0)));
  assert.deepEqual(first.state,(await read()).state);
  const oldClient=await write(first,admit(1),randomUUID(),200,{'X-RF-Target':'187'});
  assert.ok(oldClient.state);assert.equal(oldClient.delta189,undefined);
  assert.deepEqual(apply(initial,await read(headers(initial))).state,oldClient.state);
  const id=randomUUID(),start=i=>({type:'START',sessionId:oldClient.state.sessions[i].id});
  const replies=await Promise.all([write(oldClient,start(0),id),write(oldClient,start(1))]);
  const [m,n]=replies.map(r=>apply(oldClient,r)).sort((a,b)=>a.state.revision-b.state.revision);
  assert.equal(n.state.revision,m.state.revision+1);
  const current=await read();
  assert.deepEqual(n.state,current.state);assert.deepEqual(apply(initial,await read(headers(initial))).state,current.state);
  const fullSize=Buffer.byteLength(JSON.stringify(current)),smallSize=Math.max(...replies.map(r=>Buffer.byteLength(JSON.stringify(r))));
  assert.ok(smallSize<fullSize/4);t.diagnostic('1,000 prior visits, simultaneous START responses max bytes '+smallSize+' vs full '+fullSize);
  const replay=await write(oldClient,start(0),id);assert.ok(replay.replayed);assert.deepEqual(apply(oldClient,replay).state,current.state);
  const collision=await write(oldClient,start(0),randomUUID(),409);
  assert.equal(collision.delta189,undefined);assert.deepEqual(collision.state,current.state);
  for(const h of [{'X-RF-Snapshot':initial.stamp},{...headers(initial),'X-Care-Version':'1.9.188'},{...headers(initial),'X-RF-Snapshot':'past-0'}]){
   const raw=await read(h);assert.equal(raw.delta189,undefined);assert.deepEqual(raw.state,current.state);
  }
 }finally{
  if(child.exitCode===null){const end=new Promise(r=>child.once('exit',r));child.kill('SIGTERM');await end}
  await fs.rm(tmp,{recursive:true,force:true});
 }
});
