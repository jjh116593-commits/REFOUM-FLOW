'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs/promises'),os=require('node:os'),path=require('node:path');
const {randomUUID}=require('node:crypto'),net=require('node:net'),{spawn}=require('node:child_process');
const rt=process.env.RF189_RUNTIME||[path.resolve(__dirname,'..'),path.resolve(__dirname,'../../runtime'),process.cwd()].find(dir=>require('node:fs').existsSync(path.join(dir,'server/call-delivery.cjs')));
const team=require(path.join(rt,'server/signal-team.cjs'));
const {CallDelivery}=require(path.join(rt,'server/call-delivery.cjs'));
test('189: indexed call links preserve the last registration and clearing semantics',()=>{
 const s={callRegistrationReceipts:[
  {result:{id:'x',registration:{queueId:'old'}}},{result:{id:'x'}},
  {result:{id:'y',registration:{queueId:'before'}}},{result:{payload:{id:'y'},registration:{queueId:'now'}}}
 ]};
 const m=team.links189(s);
 for(const id of ['x','y'])assert.deepEqual(m.get(id),team.callLink(s,id));
 assert.equal(m.get('x'),null);assert.equal(m.get('y').queueId,'now');
});
test('189: preparing the enabled bell once does not reset its cached waveform before every call',()=>{
 const PTCallAudio=require(path.join(rt,'src/call-audio.js')),{Player}=PTCallAudio;
 const ui=require('node:fs').readFileSync(path.join(rt,'src/queue-call-ui.js'),'utf8');
 const prepare=require('node:vm').runInNewContext('('+ui.slice(ui.indexOf('function prepareCallBell189'),ui.indexOf('function applyCallMix'))+')',{PTCallAudio});
 const bell=new Player();
 let count=0;bell.context={createBuffer:(_,n)=>{count++;return {getChannelData:()=>new Float32Array(n)}}};
 prepare(bell,'soft');prepare(bell,'soft');assert.equal(count,1);
 prepare(bell,'ding');assert.equal(count,2);
});
test('189: paired sound ownership is scoped by account, device, station and call and is separate from actual playback',()=>{
 const user={id:'a'},device=randomUUID(),d=new CallDelivery(),at=Date.now();
 assert(d.reserve189(user,device,'therapy','call','app:x',at));
 assert(!d.handled(user,device,'therapy','call',at));
 assert(!d.reserve189(user,device,'therapy','call','web:y',at));
 d.release189(user,device,'therapy','call','app:x');
 assert(d.reserve189(user,device,'therapy','call','web:y',at));
 assert(d.reserve189(user,device,'therapy','call','web:y',at+5));
 assert(!d.reserve189(user,device,'therapy','call','web:z',at+6));
 assert(!d.reserve189(user,device,'therapy','call','app:x',at+3000));
 assert(d.reserve189(user,device,'manual','call','app:x',at+3000));
 assert(d.reserve189({id:'b'},device,'therapy','call','app:x',at+3000));
 assert(d.reserve189(user,randomUUID(),'therapy','call','app:x',at+3000));
});
test('189: live event precedes general invalidation, paired web fallback is exclusive and native connection wins',async()=>{
 const listener=net.createServer();await new Promise(r=>listener.listen(0,'127.0.0.1',r));
 const port=listener.address().port;await new Promise(r=>listener.close(r));
 const origin='http://127.0.0.1:'+port;
 const dir=await fs.mkdtemp(path.join(os.tmpdir(),'rf189-call-'));
 const password='Call189!'+randomUUID();
 const user='owner',vault=await require(path.join(rt,'server/local-auth.cjs')).createVault(dir,user,password);
 const version=require(path.join(rt,'package.json')).version;
 const child=spawn(process.execPath,['server/server.cjs'],{cwd:rt,env:{...process.env,APP_MODE:'local-secure',DATA_DIR:dir,PT_DATA_KEY:vault.key.toString('base64'),LOCAL_AUTH_FILE:path.join(dir,'accounts.json'),HOST:'127.0.0.1',PORT:String(port),PUBLIC_ORIGIN:origin},stdio:'ignore'});
 const abort=new AbortController();
 let cookie='';
 const send=async(route,b)=>{
  const res=await fetch(origin+route,{method:b?'POST':'GET',headers:{'X-Care-Version':version,Origin:origin,Cookie:cookie,'Content-Type':'application/json'},body:b&&JSON.stringify(b),signal:AbortSignal.timeout(7000)});
  assert.equal(res.status,200,route);
  if(route==='/api/auth/login')cookie=res.headers.getSetCookie().map(x=>x.split(';')[0]).join('; ');
  return res.json();
 };
 try{
  for(let i=0;i<100;i++)try{await send('/api/config');break}catch(e){if(i>98)throw e;await new Promise(r=>setTimeout(r,45))}
  await send('/api/auth/login',{email:user,password});
  const stream=await fetch(origin+'/api/events?station=therapy&fix34=1',{headers:{Cookie:cookie},signal:AbortSignal.any([abort.signal,AbortSignal.timeout(12000)])});
  const reader=stream.body.getReader(),decoder=new TextDecoder();let pending='';
  const event=async()=>{while(!pending.includes('\n\n')){const {value,done}=await reader.read();assert(!done);pending+=decoder.decode(value,{stream:true});}const e=pending.slice(0,pending.indexOf('\n\n'));pending=pending.slice(e.length+2);return e};
  assert.match(await event(),/^event: update/);
  const call=await send('/api/desk/announce',{name:'직원 안내',template:'{name} 호출 시험입니다',targetStation:'therapy',sourceMode:'frontdesk',callKind:'general'});
  assert.match(await event(),/^event: desk-call/);assert.match(await event(),/^event: update/);
  const receiverDevice=randomUUID(),client=randomUUID(),station='therapy';
  const ask=(obj)=>send('/api/calls/received',{station,client,ids:[call.id],...obj});
  const live=randomUUID();await send('/api/signal/heartbeat',{device:live,station});
  assert.equal((await ask({fallbackDevice:live})).playback,'wait');
  assert.equal((await ask({fallbackDevice:receiverDevice})).playback,'play');
  assert.equal((await ask({client:randomUUID(),fallbackDevice:receiverDevice})).playback,'skip');
  assert.equal((await ask({client:randomUUID(),receiverDevice,nativeAttempt:true})).playback,false);
  const native={client:randomUUID(),receiverDevice:live,nativeAttempt:true};
  assert.equal((await ask(native)).playback,true);
  assert.equal((await ask(native)).playback,true,'same owner after lost HTTP response');
  assert.equal((await ask({...native,ids:['unknown']})).playback,false,'stale event must not sound');
  assert.equal((await ask({...native,station:'manual'})).playback,false,'wrong station must not sound');
  const delayed=randomUUID();await send('/api/signal/heartbeat',{device:delayed,station});
  assert.equal((await ask({fallbackDevice:delayed})).playback,'wait');
  assert.equal((await ask({fallbackDevice:delayed,afterGrace:true})).playback,'play');
  assert.equal((await ask({client:randomUUID(),receiverDevice:delayed,nativeAttempt:true})).playback,false,'late UI cannot replay a browser-owned event');
  const race=randomUUID();
  const [app,web]=await Promise.all([ask({receiverDevice:race,nativeAttempt:true}),ask({fallbackDevice:race,afterGrace:true})]);
  assert.equal(Number(app.playback===true)+Number(web.playback==='play'),1,'concurrent owners are exclusive');
  assert.equal((await ask({fallbackDevice:live,afterGrace:true})).playback,'skip');
  assert.equal((await ask({fallbackDevice:randomUUID(),ids:['unknown']})).playback,'skip');
 }finally{
  abort.abort();
  if(child.exitCode===null){const exit=new Promise(r=>child.once('exit',r));child.kill('SIGTERM');await exit}
  await fs.rm(dir,{recursive:true,force:true});
 }
});
