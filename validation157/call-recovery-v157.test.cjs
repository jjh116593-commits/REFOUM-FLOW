
'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs/promises');
const path=require('node:path'),os=require('node:os'),net=require('node:net');
const {randomUUID}=require('node:crypto');
const {spawn}=require('node:child_process');
const A=require('../server/local-auth.cjs'),C=require('../src/core.js');
const {setTimeout:sleep}=require('node:timers/promises');

test('two directions recover a dropped response or send using same request; same IP quotas and receipt scope remain isolated',async()=>{
 const baseDir=await fs.mkdtemp(path.join(os.tmpdir(),'refoum157-call-'));
 const password='Synthetic157-Fictional!';
 const s=net.createServer();
 await new Promise(r=>s.listen(0,'127.0.0.1',r));
 const port=s.address().port;
 await new Promise(r=>s.close(r));
 const base='http://127.0.0.1:'+port;
 const vault=await A.createVault(baseDir,'owner',password);
 const at=Date.now(),state=C.createState(at,false);
 state.patients=[{id:'fiction1',chart:'T0004',name:'가상환자일',createdAt:at},{id:'fiction2',chart:'T0005',name:'가상환자이',createdAt:at}];
 await fs.writeFile(path.join(baseDir,'board.enc'),JSON.stringify(A.seal(state,vault.key)));
 const key=vault.key.toString('base64');vault.key.fill(0);
 const child=spawn(process.execPath,['server/server.cjs'],{cwd:path.resolve(__dirname,'..'),env:{
  ...process.env,APP_MODE:'local-secure',DATA_DIR:baseDir,LOCAL_AUTH_FILE:path.join(baseDir,'accounts.json'),PT_DATA_KEY:key,
  HOST:'127.0.0.1',PORT:String(port),PUBLIC_ORIGIN:base,REFOUM_LUNCH_DISABLED:'1'
 },stdio:'ignore'});
 const req=(route,cookie='',b)=>fetch(base+route,{method:b===undefined?'GET':'POST',headers:{
  Origin:base,'X-Care-Version':require('../package.json').version,'Content-Type':'application/json',Cookie:cookie
 },body:b===undefined?undefined:JSON.stringify(b),signal:AbortSignal.timeout(5000)});
 const api=async(route,c,b)=>{const r=await req(route,c,b),j=await r.json();if(!r.ok)throw Object.assign(Error(j.error),{status:r.status});return j;};
 const login=async email=>{const r=await req('/api/auth/login','',{email,password});assert.equal(r.status,200);
  return r.headers.getSetCookie().map(x=>x.split(';')[0]).join('; ');};
 try{
  let up=false;for(let i=0;i<80;i++)try{await req('/api/config');up=true;break}catch{await sleep(25)}
  assert(up);
  let owner=await login('owner');
  await api('/api/accounts',owner,{action:'create',username:'desk',password,role:'staff'});
  owner=await login('owner');const desk=await login('desk');
  const moduleCode=await fs.readFile(path.resolve(__dirname,'../public/fix67/transport.js'),'utf8');
  const {sendPatientCall}=await import('data:text/javascript;base64,'+Buffer.from(moduleCode).toString('base64'));
  const known={name:'가상환자일',chart:'T0004',patientId:'fiction1',identityStatus:'confirmed',template:'{name}님 확인해 주세요.',sourceMode:'therapy',targetStation:'frontdesk',callKind:'patient',requestId:randomUUID(),fix67Quick:true};
  const other={name:'가상환자이',chart:'T0005',patientId:'fiction2',identityStatus:'confirmed',template:'{name}님 치료 대기 중입니다.',sourceMode:'frontdesk',targetStation:'therapy',callKind:'patient',requestId:randomUUID()};
  const receipt=(c,id)=>api('/api/desk/call-receipt?id='+encodeURIComponent(id),c);
  const reverted=[];
  const lostAfter=await sendPatientCall(async b=>{reverted.push(b.requestId);await api('/api/desk/chat-call',owner,b);throw new DOMException('response lost','TimeoutError');},id=>receipt(owner,id),known);
  assert.equal(lostAfter.replayed,true);assert.equal(reverted.length,1);
  const attempted=[];
  const lostBefore=await sendPatientCall(async b=>{attempted.push(b.requestId);if(attempted.length===1)throw new DOMException('send lost','TimeoutError');return api('/api/desk/announce',desk,b);},id=>receipt(desk,id),other);
  assert.equal(lostBefore.ok,true);assert.equal(lostBefore.station,'therapy');assert.deepEqual(attempted,[other.requestId,other.requestId]);
  assert.equal((await receipt(owner,known.requestId)).found,true);
  assert.equal((await receipt(owner,other.requestId)).found,false);
  const put=(cookie,b)=>api('/api/desk/chat-call',cookie,b);
  const [a,b]=await Promise.all([put(owner,known),put(owner,known)]);
  assert.equal(a.replayed,true);assert.equal(b.replayed,true);
  const pending=async (c,station)=>(await api('/api/calls/pending?station='+station+'&client='+randomUUID(),c)).events?.filter(e=>e.type==='desk-call')||[];
  const toDesk=await pending(desk,'frontdesk'),toTherapy=await pending(owner,'therapy');
  assert.equal(toDesk.length,1);assert.equal(toTherapy.length,1);
  assert.equal(toDesk[0].data.sourceStation,'therapy');
  assert.equal(toTherapy[0].data.sourceStation,'frontdesk');
  assert.equal(toDesk[0].data.name,known.name);
  assert.equal(toTherapy[0].data.name,other.name);
  const after=(await api('/api/state',owner)).state;
  assert.equal(after.deskCallStatuses.length,2);
  assert.equal(after.callRegistrationReceipts.length,2);
  assert.equal(after.queue.filter(q=>q.chart==='T0004').length,1);
  // Use one staff account's entire allotment without throttling the other, both on 127.0.0.1.
  for(let i=0;i<9;i++)await put(owner,{...known,template:'{name}님 확인 안내 '+i+'번입니다.',requestId:randomUUID()});
  await assert.rejects(put(owner,{...known,template:'{name}님 한도를 확인합니다.',requestId:randomUUID()}),e=>e.status===429);
  assert.equal((await put(owner,known)).replayed,true);
  assert.equal((await api('/api/desk/announce',desk,{...other,template:'{name}님 추가 안내입니다.',requestId:randomUUID()})).ok,true);
  let posts=0,reads=0,active=true;
  await assert.rejects(sendPatientCall(async ()=>{posts++;throw Error('network');},async ()=>{reads++;throw Error('receipt network');},known),/network/);
  assert.equal(posts,1);assert.equal(reads,1);
  await assert.rejects(sendPatientCall(async ()=>{posts++;throw Error('network');},async ()=>{active=false;return {found:false};},known,()=>active),e=>e.staleSession);
  assert.equal(posts,2);
  await assert.rejects(sendPatientCall(async ()=>{posts++;throw Object.assign(Error('stale version'),{status:426});},async ()=>{reads++;return {found:false};},known),e=>e.status===426);
  assert.equal(posts,3);assert.equal(reads,1);
 } finally {
  if (child.exitCode===null){child.kill('SIGTERM');await new Promise(r=>child.once('exit',r));}
  await fs.rm(baseDir,{recursive:true,force:true});
 }
});
