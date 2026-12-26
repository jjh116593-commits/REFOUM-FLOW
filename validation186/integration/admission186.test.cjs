'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs/promises'),path=require('node:path'),os=require('node:os'),net=require('node:net');
const {spawn}=require('node:child_process');
const C=require('../src/core.js'),A=require('../server/admission186.cjs');
const user={role:'owner',id:'test'},time=1710000000000;
const add=(s,chart='1234',name='가상 일')=>C.reduce(s,{type:'QUEUE_ADD',chart,name},time,user.id);
function change(s,body,ctx={},at=time){
 const q=s.queue[0];
 return A.transition(s,{action:'call',queueId:q.id,chart:q.chart,calledAt:q.admission186?.calledAt||0,...body},user,C,at,{receipts:new Map(),online:true,...ctx});
}
test('admission186: only checked-in, unambiguous patients, chart match and online desk',()=>{
 let s=add(C.createState(time));
 assert.throws(()=>change(s,{},{online:false}),{status:409});
 assert.throws(()=>change(s,{chart:'9999'}),{status:409});
 const held=C.copy(s);held.queue[0].waitReason='일시 보류';
 assert.equal(A.changing(s,held),true);
 assert.equal(A.snapshot(held,true,C.day(time),new Map(),time).rows[0].held,true);
 assert.throws(()=>change(held,{}),{status:409});
 assert.equal(change(held,{confirmHold:true}).next.queue[0].admission186.status,'sent');
 s.queue[0].automatic=true;
 assert.throws(()=>change(s,{}),{status:409});
 s=add(s,'5678');
 assert.throws(()=>change(s,{confirmArrival:true}),{status:409});
 s=change(s,{confirmArrival:true,confirmName:true}).next;
 assert.equal(s.queue[0].admission186.status,'sent');
 assert.equal(s.queue[0].lastCalledAt,undefined);
 assert.throws(()=>change(s,{action:'play',device:'pc1'}),{status:409});
 assert.equal(require('../server/call-delivery.cjs').recoveryEvents(s,user,'frontdesk',time).length,0);
});
test('admission186: reserved beds exclude other patients without occupying a bed, release and arrival',()=>{
 let s=add(add(C.createState(time)),'5678','가상 이');
 const [b,c]=s.beds,[q,r]=s.queue;
 const admit={type:'ADMIT',bedId:b.id,queueId:r.id,name:r.name,chart:r.chart};
 s=change(s,{bedId:b.id}).next;
 assert.equal(s.beds[0].visitId,null);
 assert.throws(()=>change(s,{queueId:r.id,chart:r.chart,calledAt:0,bedId:b.id}),{status:409});
 assert.throws(()=>C.reduce(s,admit,time+1,user.id),/사전 지정/);
 assert.throws(()=>C.reduce(s,{type:'REMOVE_BED',bedId:b.id},time+1,user.id),/사전 지정/);
 assert.throws(()=>change(s,{action:'release',bedId:c.id}),{status:409});
 const released=change(s,{action:'release',bedId:b.id}).next;
 assert.equal(C.reduce(released,admit).queue[1].status,'admitted');
 s=change(s,{action:'reply',reason:'화장실'}).next;
 assert.throws(()=>C.reduce(s,{...admit,queueId:q.id,name:q.name,chart:q.chart}),/이탈/);
 s=change(s,{action:'return'}).next;
 assert.equal(s.queue[0].admission186.status,'back');
 s=change(s,{}).next;
 assert.equal(s.queue[0].admission186.bedId,b.id);
 s=change(s,{action:'reply',reason:'안내했어요'}).next;
 assert.equal(s.beds[0].visitId,null);
 s=C.reduce(s,{...admit,queueId:q.id,name:q.name,chart:q.chart},time+100,user.id);
 C.validate(s);assert.equal(s.queue[0].admission186.status,'in');
 assert.equal(A.snapshot(s,true,C.day(time),new Map(),time+100).rows.length,1);
});
test('admission186: held reasons, return preserves queue order, old references rejected, explicit cancel',()=>{
 for(const reason of ['환자 부재','화장실','검사 중','진료 중','잠시 대기','귀가함']){
  let s=change(add(C.createState(time)),{}).next;
  s=change(s,{action:'reply',reason}).next;
  assert.equal(s.queue[0].admission186.reason,reason);assert.equal(s.queue[0].createdAt,time);
  assert.throws(()=>change(s,{action:'call'}),{status:409});
  s=C.reduce(s,{type:'SET_TEMP_AWAY',queueId:s.queue[0].id,away:false,expectedRevision:s.revision},time+2,user.id);
  assert.equal(s.queue[0].admission186.status,'back');
  s=change(s,{}).next;
  assert.throws(()=>change(s,{action:'reply',reason,calledAt:time}),{status:409});
  s=change(s,{action:'cancel'}).next;
  assert.throws(()=>change(s,{action:'reply',reason}),{status:409});
 }
});
test('admission186: manual broadcast never reads chart or fallback name in ticket mode',()=>{
 const device='pc1';
 let s=change(add(C.createState(time)),{}).next;
 s.settings.numberCalls=true;s.queue[0].publicTicketDate=C.day(time-86400000);
 assert.throws(()=>change(s,{action:'play',device}),{status:409});
 s.queue[0].publicTicketDate=C.day(time);s.queue[0].publicTicket='34';
 const {next,playText}=change(s,{action:'play',device});s=next;
 assert.equal(playText,'대기번호 34번, 물리치료실로 들어와 주세요.');
 assert.throws(()=>change(s,{action:'play',device}),{status:429});
 s=C.normalizeState(JSON.parse(JSON.stringify(s)));
 assert.throws(()=>change(s,{action:'play',device:'pc2'},{},time+20000),{status:409});
 assert.equal(change(s,{action:'play',device},{},time+20000).playText,playText);
});
async function freePort(){
 const s=net.createServer();await new Promise(r=>s.listen(0,'127.0.0.1',r));
 const {port}=s.address();await new Promise(r=>s.close(r));return port;
}
test('admission186: encrypted HTTP + SSE, isolated receivers, concurrent requests and replies, disconnect recovery',async()=>{
 const dir=await fs.mkdtemp(path.join(os.tmpdir(),'rf186-'));
 const port=await freePort(),base='http://127.0.0.1:'+port;
 const password='Synthetic-186-Testing!',vault=await require('../server/local-auth.cjs').createVault(dir,'admin',password);
 const version=require('../package.json').version;
 const child=spawn(process.execPath,['server/server.cjs'],{cwd:path.resolve(__dirname,'..'),env:{
  ...process.env,APP_MODE:'local-secure',DATA_DIR:dir,LOCAL_AUTH_FILE:path.join(dir,'accounts.json'),PT_DATA_KEY:vault.key.toString('base64'),
  HOST:'127.0.0.1',PORT:String(port),PUBLIC_ORIGIN:base},stdio:['ignore','ignore','inherit']});
 let cookie='',active=[];
 async function request(route,data,status=200){
  const response=await fetch(base+route,{method:data?'POST':'GET',headers:{Origin:base,'X-Care-Version':version,Cookie:cookie,'Content-Type':'application/json'},
   body:data?JSON.stringify(data):undefined,signal:AbortSignal.timeout(8000)});
  if(route==='/api/auth/login')cookie=response.headers.getSetCookie().map(x=>x.split(';')[0]).join('; ');
  const json=await response.json();
  if(status)assert.equal(response.status,status,JSON.stringify(json).slice(0,220));
  return {code:response.status,...json};
 }
 const act=(data,status)=>request('/api/admission186',data,status);
 async function connect(station,enabled=true){
  const ac=new AbortController();active.push(ac);
  const response=await fetch(base+'/api/events?station='+station+(enabled?'&admission186=1&admissionOnly=1':''),{headers:{Cookie:cookie},signal:ac.signal});
  assert.equal(response.status,200);const reader=response.body.getReader(),decoder=new TextDecoder();let text='';
  return {stop:()=>ac.abort(),until:async ok=>{
   const timeout=setTimeout(()=>ac.abort(),6000);
   try{for(;;){
    let mark;
    while((mark=text.indexOf('\n\n'))>=0){
     const item=text.slice(0,mark);text=text.slice(mark+2);
     if(item.startsWith(':'))continue;
     assert.match(item,/^event: admission186\ndata: /);
     const data=JSON.parse(item.split('\ndata: ')[1]);
     if(ok(data))return data;
    }
    const {value,done}=await reader.read();assert.equal(done,false);
    text+=decoder.decode(value,{stream:true});
   }}finally{clearTimeout(timeout);}
  }};
 }
 try{
  let started=false;for(let i=0;i<130;i++){try{await request('/api/config');started=true;break}catch{await new Promise(r=>setTimeout(r,40))}}
  assert.equal(started,true);await request('/api/auth/login',{email:'admin',password});
  const state=(await request('/api/state')).state;
  const added=await request('/api/command',{command:{type:'QUEUE_ADD',name:'점검환자',chart:'5097'},revision:state.revision});
  const q=added.state.queue.find(x=>x.chart==='5097');
  const d={station:'therapy',action:'call',queueId:q.id,calledAt:0,chart:q.chart};
  const sender=await connect('therapy'),legacy=await connect('frontdesk',false);
  assert.equal((await sender.until(()=>true)).online,false);await act(d,409);
  await request('/api/admission186?station=manual',null,403);
  await act({...d,station:'frontdesk'},403);
  const a=await connect('frontdesk'),b=await connect('frontdesk');await sender.until(x=>x.online);
  legacy.stop();
  const attempts=await Promise.all([act(d,0),act(d,0)]);
  assert.deepEqual(attempts.map(x=>x.code).sort(),[200,409]);
  const pending=x=>x.rows[0]?.status==='sent';
  const hit=(await a.until(pending)).rows[0];assert.equal((await b.until(pending)).rows[0].calledAt,hit.calledAt);
  const ack={station:'frontdesk',action:'received',queueId:q.id,calledAt:hit.calledAt};
  const receipt=await act(ack);
  assert.equal((await sender.until(x=>x.rows[0].receivedAt>0)).revision,receipt.revision);
  assert.equal((await act(ack)).rows[0].receivedAt,receipt.rows[0].receivedAt);
  a.stop();b.stop();await sender.until(x=>!x.online);
  const recovered=await connect('frontdesk');assert.equal((await recovered.until(pending)).rows[0].calledAt,hit.calledAt);
  const results=await Promise.all(['안내했어요','화장실'].map(reason=>act({...ack,action:'reply',reason},0)));
  assert.deepEqual(results.map(x=>x.code).sort(),[200,409]);
  const end=await sender.until(x=>['moving','away'].includes(x.rows[0].status));
  assert.equal(end.rows[0].status,results.find(x=>x.code===200).rows[0].status);
  assert.equal((await request('/api/state')).state.queue[0].lastCalledAt,undefined);
 }finally{
  for(const c of active)c.abort();
  if(child.exitCode===null){child.kill('SIGTERM');await new Promise(r=>child.once('exit',r))}
  await fs.rm(dir,{recursive:true,force:true});
 }
});
