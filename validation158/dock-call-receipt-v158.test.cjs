'use strict';
const {test}=require('node:test'), assert=require('node:assert/strict');
const fs=require('node:fs/promises'), path=require('node:path'), os=require('node:os'), net=require('node:net');
const {randomUUID}=require('node:crypto'), {spawn}=require('node:child_process'), {setTimeout:sleep}=require('node:timers/promises');
const A=require('../server/local-auth.cjs'), C=require('../src/core.js');
const version=require('../package.json').version;

test('dock receipt reports only verified target display and sound evidence and preserves legacy replies',async t=>{
 const dir=await fs.mkdtemp(path.join(os.tmpdir(),'refoum158-receipts-'));
 const pass='Synthetic158-Fictional!', listener=net.createServer();
 await new Promise(resolve=>listener.listen(0,'127.0.0.1',resolve));
 const port=listener.address().port;
 await new Promise(resolve=>listener.close(resolve));
 const base='http://127.0.0.1:'+port;
 const vault=await A.createVault(dir,'owner',pass);
 const at=Date.now(), state=C.createState(at,false);
 state.patients=[
  {id:'dock-fake',chart:'0015',name:'가상호출환자',createdAt:at},
  {id:'dock-fake-conflict',chart:'００２２',name:'가상기존환자',createdAt:at}
 ];
 await fs.writeFile(path.join(dir,'board.enc'),JSON.stringify(A.seal(state,vault.key)));
 const key=vault.key.toString('base64');
 vault.key.fill(0);
 const child=spawn(process.execPath,['server/server.cjs'],{cwd:path.join(__dirname,'..'),
  env:{...process.env, HOST:'127.0.0.1', PORT:String(port), PUBLIC_ORIGIN:base, APP_MODE:'local-secure', DATA_DIR:dir,
   LOCAL_AUTH_FILE:path.join(dir,'accounts.json'), PT_DATA_KEY:key, REFOUM_LUNCH_DISABLED:'1'},stdio:'ignore'});
 t.after(async()=>{
  if(child.exitCode===null){child.kill('SIGTERM');await new Promise(resolve=>child.once('exit',resolve));}
  await fs.rm(dir,{recursive:true,force:true});
 });
 const req=(route,cookie='',body)=>fetch(base+route,{method:body===undefined?'GET':'POST',
  headers:{Origin:base,'X-Care-Version':version,'Content-Type':'application/json',Cookie:cookie},
  body:body===undefined?undefined:JSON.stringify(body), signal:AbortSignal.timeout(5000)});
 const api=async(route,cookie,body)=>{const r=await req(route,cookie,body);const j=await r.json();if(!r.ok)throw Object.assign(Error(j.error),{status:r.status});return j;};
 async function login(email){
  const r=await req('/api/auth/login','',{email,password:pass});
  assert.equal(r.status,200);
  return r.headers.getSetCookie().map(row=>row.split(';')[0]).join('; ');
 }
 let up=false;
 for(let i=0;i<80;i++)try{up=(await req('/api/config')).ok;if(up)break;}catch{await sleep(25);}
 assert(up,'test server available');
 let owner=await login('owner');
 await api('/api/accounts',owner,{action:'create',username:'staff',password:pass,role:'staff'});
 owner=await login('owner');
 const other=await login('staff');
 const trace={name:'가상호출환자',chart:'0015',patientId:'dock-fake',identityStatus:'confirmed',template:'{name}님 확인해 주세요.',
  sourceMode:'therapy',targetStation:'frontdesk',callKind:'patient',requestId:randomUUID(),fix67Quick:true,dockCall:true};
 const read=(cookie=owner,requestId=trace.requestId,status=true)=>api('/api/desk/call-receipt?id='+requestId+(status?'&status=1':''),cookie);
 const post=(b)=>api('/api/desk/chat-call',owner,b);
 const native=randomUUID(), web=randomUUID();
 const ack=(cookie,b)=>api('/api/calls/received',cookie,b);
 const sent=await post(trace);
 const view=(received,popup,audioDispatched)=>({found:true,at:sent.at,callId:sent.id,station:'frontdesk',received,popup,audioDispatched});
 await t.test('saved call has no receipt before a receiver reports it',async()=>{
  assert.deepEqual(await read(),view(false,false,false));
  assert.deepEqual(await read(owner,trace.requestId,false),{found:true,at:sent.at});
  assert.deepEqual(await read(other),{found:false});
 });
 await t.test('wrong station and transport acknowledgments are not rendered evidence',async()=>{
  await ack(other,{client:web,station:'therapy',ids:[sent.id],noticeShown:true});
  await ack(other,{client:web,station:'frontdesk',ids:[sent.id]});
  assert.deepEqual(await read(),view(false,false,false));
 });
 await t.test('browser notice rendering is not a popup or audio proof',async()=>{
  await ack(owner,{client:web,station:'frontdesk',ids:[sent.id],noticeShown:true});
  assert.deepEqual(await read(),view(true,false,false));
 });
 await t.test('same station same account on native app reports presentation, then sound even after reply',async()=>{
  const body={client:native,station:'frontdesk',ids:[sent.id],receiverDevice:native};
  await ack(owner,{...body,popupShown:false,audioOk:true});
  assert.deepEqual(await read(),view(true,false,false)); // Older receivers could report audioOk before playback.
  await ack(owner,{...body,popupShown:true,audioOk:false});
  assert.deepEqual(await read(),view(true,true,false));
  const reply=await api('/api/queue/respond',owner,{callId:sent.id,calledAt:sent.at,station:'frontdesk',status:'acknowledged'});
  assert(reply.ok);
  await ack(owner,{...body,popupShown:false,audioOk:true,audioDispatched:true});
  assert.deepEqual(await read(),view(true,true,true));
  await ack(owner,{...body,popupShown:false,audioOk:false});
  assert.deepEqual(await read(),view(true,true,true));
 });
 await t.test('repeat UUID returns the identical stored call; route and chart conflicts cannot create calls',async()=>{
  const same=await post(trace);
  assert(same.replayed);
  assert.equal(same.id,sent.id);
  await assert.rejects(post({...trace,targetStation:'therapy',requestId:randomUUID()}),e=>e.status===400);
  const conflict={...trace,name:'가상다른환자',chart:'0022',patientId:undefined,identityStatus:'unresolved',requestId:randomUUID()};
  await assert.rejects(post(conflict),e=>e.status===409);
  assert.deepEqual(await read(owner,conflict.requestId),{found:false});
 });
 await t.test('a cancelled call rejects new display evidence, and a resend cannot change scope',async()=>{
  const requestId=randomUUID(),b={...trace,requestId,template:'{name}님 확인이 필요합니다.'};
  const call=await post(b);
  await api('/api/signal/team',owner,{op:'cancel',requestId:randomUUID(),callId:call.id,calledAt:call.at,sourceMode:'therapy'});
  await ack(owner,{client:native,station:'frontdesk',ids:[call.id],receiverDevice:native,popupShown:true,audioOk:true,audioDispatched:true});
  assert.deepEqual(await read(owner,requestId),{found:true,at:call.at,callId:call.id,station:'frontdesk',received:false,popup:false,audioDispatched:false});
  await assert.rejects(post({...b,dockCall:false}),e=>e.status===409);
 });
}); 

