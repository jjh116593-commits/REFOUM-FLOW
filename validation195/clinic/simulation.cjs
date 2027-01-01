'use strict';
// A, B and C are independent simulated therapy clients. D is a simulated desk.
// Tests store/transport, not OS notifications or physical sound.
const {test}=require('node:test'),assert=require('node:assert/strict');
const {randomUUID}=require('node:crypto'),fs=require('node:fs/promises'),os=require('node:os'),path=require('node:path');
const {spawn}=require('node:child_process'),{once}=require('node:events'),net=require('node:net');
const {setTimeout:sleep}=require('node:timers/promises');
const runtime=path.resolve(process.env.RF_RUNTIME);
const C=require(runtime+'/src/core.js'),auth=require(runtime+'/server/local-auth.cjs');
const version=require(runtime+'/package.json').version;
assert.equal(version,'1.9.195');
test('3 therapy clients and a desk: receipts, staff replies, recovery, chat and bed conflicts',{timeout:90000},async t=>{
 const dir=await fs.mkdtemp(path.join(os.tmpdir(),'sim195-'));
 const file=path.join(dir,'accounts.json'),vault=await auth.createVault(dir,'owner',randomUUID());
 const local=new auth.LocalAuth(file);await local.init();
 const accounts=Array.from({length:4},(_,i)=>({email:'sim'+i,password:randomUUID()}));
 for(const u of accounts)await local.manageAccount({action:'create',username:u.email,password:u.password,role:'staff'});
 let state=C.createState(Date.now(),false);
 while(state.beds.length<8)state=C.reduce(state,{type:'ADD_BED'},Date.now(),'sim');
 assert.equal(state.beds.length,8);
 for(let i=0;i<9;i++)state=C.reduce(state,{type:'QUEUE_ADD',name:'가상시험'+i,chart:'SIM-'+(501+i)},Date.now(),'sim');
 await fs.writeFile(path.join(dir,'board.enc'),JSON.stringify(auth.seal(state,vault.key)));
 const probe=net.createServer();probe.listen(0,'127.0.0.1');await once(probe,'listening');
 const port=probe.address().port,origin='http://127.0.0.1:'+port;
 await new Promise(resolve=>probe.close(resolve));
 const proc=spawn(process.execPath,['server/server.cjs'],{cwd:runtime,env:{
  APP_MODE:'local-secure',HOST:'127.0.0.1',PUBLIC_ORIGIN:origin,PORT:String(port),DATA_DIR:dir,
  FLOW_LUNCH_ENABLED:'0',LOCAL_AUTH_FILE:file,PT_DATA_KEY:vault.key.toString('base64')
 },stdio:['ignore','ignore','inherit']});
 const exit=once(proc,'exit'),cookies=[],feeds=[],events=accounts.map(()=>[]),faults=[];
 async function request(i,url,body,ok=[200]){
  const r=await fetch(origin+url,{method:body?'POST':'GET',headers:{Origin:origin,Cookie:cookies[i]||'',
   'X-Care-Version':version,'X-RF-Target':'187','Content-Type':'application/json'},
   body:body?JSON.stringify(body):undefined,signal:AbortSignal.timeout(10000)});
  if(url==='/api/auth/login')cookies[i]=r.headers.getSetCookie().map(x=>x.split(';')[0]).join('; ');
  const data=await r.json();assert(ok.includes(r.status),url+' '+r.status+' '+(data.error||''));
  return {code:r.status,data};
 }
 async function until(fn,label){
  for(let i=0;i<100;i++){if(await fn())return;await sleep(50)}
  throw Error(label)
 }
 async function connect(i){
  const abort=new AbortController(),station=i===3?'frontdesk':'therapy';
  const response=await fetch(origin+'/api/events?admission186=1&station='+station,{headers:{Cookie:cookies[i]},signal:abort.signal});
  assert.equal(response.status,200);
  const reader=response.body.pipeThrough(new TextDecoderStream()).getReader();
  const done=(async()=>{
   let buffer='';
   for(;;){
    const {value,done}=await reader.read();if(done)return;
    buffer+=value;let k;
    while((k=buffer.indexOf('\n\n'))>=0){
     const part=buffer.slice(0,k);buffer=buffer.slice(k+2);
     const m=part.match(/^event: (admission186|signal-chat)\ndata: (.+)$/);
     if(m)events[i].push({kind:m[1],item:JSON.parse(m[2])})
    }
   }
  })().catch(e=>{if(!abort.signal.aborted)faults.push(e.name)});
  feeds[i]=async()=>{abort.abort();await done};
 }
 const clients=[0,1,2,3],admit='/api/admission186',chat='/api/signal/chat',quick='/api/fix67/quick-action';
 const health=async()=>(await request(0,'/api/health188')).data;
 const replies=(i,q,at)=>events[i].filter(e=>e.kind==='admission186'&&e.item.rows.some(x=>x.queueId===q&&x.calledAt===at&&x.status==='away'));
 const chats=(i,id)=>events[i].filter(e=>e.kind==='signal-chat'&&e.item.id===id);
 const message=async text=>{
  const cmd={requestId:randomUUID(),text};
  const a=await request(1,chat,cmd),b=await request(1,chat,cmd);
  assert.equal(a.data.replayed,false);assert.equal(b.data.replayed,true);return cmd.requestId;
 };
 try{
  await until(async()=>{try{return (await request(0,'/api/config')).data.version===version}catch(e){if(e.cause?.code!=='ECONNREFUSED')throw e}},'startup');
  await Promise.all(accounts.map((a,i)=>request(i,'/api/auth/login',a)));assert.equal(new Set(cookies).size,4);
  await Promise.all(clients.map(connect));
  await until(()=>clients.every(i=>events[i].some(e=>e.item.online)),'desk online');
  const snap=async()=>(await request(0,admit+'?station=therapy')).data;
  const initial=await health();
  assert.equal(initial.live195.sessions,4);assert.equal(initial.live195.streams,4);
  const call=async index=>{
   const {id:queueId,chart}=state.queue[index];
   const cmd={action:'call',station:'therapy',queueId,chart,calledAt:0};
   const created=(await request(0,admit,cmd)).data;
   const calledAt=created.rows.find(q=>q.queueId===queueId).calledAt;
   await until(()=>events[3].some(e=>e.item.rows?.some(q=>q.queueId===queueId&&q.calledAt===calledAt&&q.status==='sent')),'desk delivery');
   await request(0,admit,cmd,[409]);
   const desk={queueId,station:'frontdesk',calledAt};
   const ack=(await request(3,admit,{...desk,action:'received'})).data.rows.find(q=>q.queueId===queueId);
   assert(ack.receivedAt);assert.equal(ack.status,'sent');
   await request(3,admit,{...desk,action:'received'});
   await request(3,admit,{...desk,action:'reply',reason:'검사 중'});
   return {queueId,calledAt,desk};
  };
  const first=await call(0);
  const firstChat=await message('가상시험-1');
  await until(()=>clients.every(i=>chats(i,firstChat).length===1&&replies(i,first.queueId,first.calledAt).length===1),'first reply and chat');
  await sleep(250);
  assert.deepEqual(clients.map(i=>replies(i,first.queueId,first.calledAt).length),[1,1,1,1]);
  assert.deepEqual(clients.map(i=>chats(i,firstChat).length),[1,1,1,1]);
  t.diagnostic('Desk received the call. A/B/C each observed the same explicit reply and one chat event.');
  await request(3,admit,{...first.desk,action:'return'});
  await feeds[2]();
  await until(async()=> (await health()).live195.streams===3,'stream cleanup');
  const second=await call(1),secondChat=await message('가상시험-2');
  await until(()=>[0,1].every(i=>replies(i,second.queueId,second.calledAt).length===1&&chats(i,secondChat).length===1),'online recipients');
  assert.equal(chats(2,secondChat).length,0);assert.equal(replies(2,second.queueId,second.calledAt).length,0);
  await connect(2);await until(()=>replies(2,second.queueId,second.calledAt).length===1,'reconnected snapshot');
  const history=(await request(2,chat)).data.messages;
  for(const id of [firstChat,secondChat])assert.equal(history.filter(r=>r.id===id).length,1);
  const restored=await health();
  assert.equal(restored.live195.reconnects,1);assert.equal(restored.live195.sessions,4);
  assert.equal(restored.perf189[0].stats.admitReceipt195.n,2);
  assert(Object.values(restored.live195).every(v=>Number.isFinite(v)||typeof v==='boolean'));
  t.diagnostic('C recovered the second reply via current snapshot and both chats via history. 2 unique receipts, 1 reconnect.');
  await request(3,admit,{...second.desk,action:'return'});
  const revision=(await snap()).revision,assign=(i,n,r)=>({op:'assign',bedId:state.beds[n].id,queueId:state.queue[i].id,revision:r,requestId:randomUUID()});
  const compete=[assign(0,0,revision),assign(1,0,revision)];
  const attempts=await Promise.all(compete.map((x,i)=>request(i,quick,x,[200,409])));
  assert.deepEqual(attempts.map(a=>a.code).sort(),[200,409]);
  const winner=attempts.findIndex(x=>x.code===200);
  assert.equal((await request(winner,quick,compete[winner])).data.replayed,true);
  for(let i=1;i<8;i++)await request(0,quick,assign(i===1?1-winner:i,i,(await snap()).revision));
  const full=await snap();assert.equal(full.rows.length,1);assert.equal(full.beds.filter(b=>b.available).length,0);
  await request(1,quick,assign(8,0,full.revision),[409]);
  assert.equal((await snap()).revision,full.revision);assert.deepEqual(faults,[]);
  t.diagnostic('Same bed collision yielded 200 and 409. Replaying the accepted operation did not admit twice. 8 occupied, 1 waiting.');
 }finally{
  await Promise.all(feeds.map(f=>f?.()));proc.kill('SIGTERM');const [code]=await exit;
  await fs.rm(dir,{recursive:true,force:true});assert.equal(code,0)
 }
});
