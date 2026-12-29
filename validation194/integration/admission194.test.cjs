'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const {EventEmitter}=require('node:events'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const A=require('../server/admission186.cjs'),C=require('../src/core.js');
const RELEASE=require('../package.json').version;

test('194 admission distinguishes masked device, receipt and explicit reply across reconnect and restore',async()=>{
 const now=Date.now(),user={id:'desk-test',role:'owner'};
 const store={
  state:C.reduce(C.createState(now,false),{type:'QUEUE_ADD',name:'가상 예시',chart:'1940'},now,'test'),
  async commit(next,prev,actor,command){
   assert.equal(prev,this.state);
   this.state=next;admission.commit(next,prev,command);return true;
  }
 };
 const admission=A.create({store,C,serial:fn=>fn(),broadcast(){},maintenance:{},body:req=>req.payload,
  limit(){},json:(res,status,data)=>data,RELEASE});
 async function desk(){
  const packets=[],res=new EventEmitter();
  res.write=buf=>packets.push(JSON.parse(buf.split('\ndata: ')[1]));
  const close=admission.connect({res,user,token:'desk',station:'frontdesk'});
  await Promise.resolve();
  return {packets,close,view:packets[0].view};
 }
 const row=store.state.queue[0];
 function send(action,view,fields={}){
  const payload={action,view,station:action==='call'?'therapy':'frontdesk',queueId:row.id,chart:row.chart,
   calledAt:store.state.queue[0].admission186?.calledAt||0,...fields};
  return admission.handle({user,token:action==='call'?'sender':'desk',req:{method:'POST',payload,headers:{'x-care-version':RELEASE}}});
 }
 const a=await desk(),sent=await send('call');
 assert.equal(sent.rows[0].status,'sent');
 const saved=JSON.stringify(store.state);
 const masked=await send('received',a.view,{masked:true});
 assert(masked.rows[0].maskedAt);
 assert.equal(masked.history[0].maskedAt,masked.rows[0].maskedAt);
 assert.equal(masked.history[0].receivedAt,0);
 const delivered=await send('received',a.view,{toneStarted:true});
 assert.equal(delivered.history[0].status,'sent');
 assert.equal(delivered.history[0].receivedAt,delivered.rows[0].receivedAt);
 assert(delivered.history[0].audioAt);
 assert.equal(JSON.stringify(store.state),saved);
 a.close();
 const b=await desk();
 await assert.rejects(send('reply',a.view,{reason:'안내했어요'}),{status:409});
 assert.equal(b.packets[0].rows[0].receivedAt,delivered.rows[0].receivedAt);
 const restored=JSON.parse(saved);restored.revision++;
 await store.commit(restored,store.state,'admin','RESTORE');
 const replacement=b.packets.at(-1);
 assert(replacement.view&&replacement.view!==b.view);
 assert.equal(replacement.restoreRevision,restored.revision);
 assert.equal(replacement.rows[0].receivedAt,0);
 assert.equal(replacement.history[0].audioAt,undefined);
 await assert.rejects(send('received',b.view),{status:409});
 const confirmed=await send('received',replacement.view);
 const moved=await send('reply',replacement.view,{reason:'안내했어요'});
 assert.equal(moved.rows[0].status,'moving');
 assert.equal(moved.history.find(h=>h.status==='sent').receivedAt,confirmed.rows[0].receivedAt);
 assert.equal(moved.revision,restored.revision+1);
 b.close();
 // Preserve a restore marker even if every desk was disconnected.
 const offline=JSON.parse(saved);offline.revision=moved.revision+1;
 await store.commit(offline,store.state,'admin','RESTORE');
 const get=station=>admission.handle({user,req:{method:'GET'},url:new URL('http://localhost/?station='+station)});
 assert.equal((await get('frontdesk')).restoreRevision,offline.revision);
 assert.equal((await get('therapy')).restoreRevision,undefined);
 const c=await desk();
 assert.equal(c.packets[0].restoreRevision,offline.revision);
 c.close();
});

// Drive the real browser module with deterministic event/timer ordering.
// No DOM layout, physical playback or wall-clock timing is inferred here.
function client(station,api,{mask=()=>true,sound=()=>0,storage=new Map()}={}){
 let next=0,tones=0;
 const timers=new Map(),source=new EventTarget(),window=new EventTarget(),document=new EventTarget(),alerts=[];
 const buttons=[],speech=[];
 const element=tag=>{
  const el={classList:{contains:()=>false},append(){},remove(){},replaceChildren(){},setAttribute(){},
   children:[],dataset:{},insertBefore(){},querySelectorAll:()=>[]};
  if(tag==='button')buttons.push(el);
  return el;
 };
 Object.assign(document,{hidden:true,body:element(),querySelector:()=>null,createElement:element});
 class Notification{
  static permission='granted';
  constructor(title,options){alerts.push(options.tag)}
  close(){}
 }
 window.Notification=Notification;
 window.AudioContext=class{
  state='running';currentTime=0;
  createGain(){return {connect(){},gain:{setValueAtTime(){},linearRampToValueAtTime(){},exponentialRampToValueAtTime(){}}}}
  createOscillator(){return {frequency:{setValueAtTime(){}},connect(){},start(){tones++},stop(){}}}
 };
 window.speechSynthesis={speak:u=>speech.push(u.text)};
 window.SpeechSynthesisUtterance=class{constructor(text){this.text=text}};
 const ctx={window,document,Notification,Event,crypto:require('node:crypto'),AudioContext:window.AudioContext,
  speechSynthesis:window.speechSynthesis,SpeechSynthesisUtterance:window.SpeechSynthesisUtterance,
  localStorage:{getItem:k=>storage.get(k),setItem:(k,v)=>storage.set(k,v)},setTimeout(fn,ms){
  const id=++next;timers.set(id,{fn,ms});return id;
 },clearTimeout:id=>timers.delete(id)};
 vm.runInNewContext(fs.readFileSync(path.join(__dirname,'../public/sage/admit186.js'),'utf8'),ctx);
 const rf=window.RF186;
 rf.connect({station,api,source,sound,mask});
 document.dispatchEvent(new Event('pointerdown'));
 return {rf,alerts,speech,tones:()=>tones,
  button:text=>buttons.findLast(b=>b.textContent===text),
  hasTimer:ms=>[...timers.values()].some(task=>task.ms===ms),
  open(){source.readyState=1;source.dispatchEvent(new Event('open'))},
  drop(){source.readyState=0;source.dispatchEvent(new Event('error'))},
  packet(data){source.dispatchEvent(Object.assign(new Event('admission186'),{data:JSON.stringify(data)}))},
  async fire(ms){
   const timer=[...timers].find(([,task])=>task.ms===ms);
   assert(timer,'missing timer '+ms);
   timers.delete(timer[0]);await timer[1].fn();
   await new Promise(resolve=>setImmediate(resolve));
  },
  size:()=>timers.size
 };
}
const snapshot=(revision,rows=[],extra={})=>({revision,online:true,now:Date.now(),sequence:revision,history:[],beds:[],rows,...extra});
test('194 admission never replays a cached request or accepts an earlier stream response on reopen',async()=>{
 const pending=[],requests=[];
 const client194=client('frontdesk',(route,request)=>{
  requests.push(request);
  return new Promise(resolve=>pending.push(resolve));
 });
 const {rf,alerts,open,drop,packet,fire}=client194;
 const calledAt=Date.now(),row={queueId:'synthetic',status:'sent',calledAt,changedAt:calledAt};
 open();packet(snapshot(1,[row],{view:'a',badge:'desk-a'}));
 await fire(0);
 assert.equal(requests[0].view,'a');
 assert.equal(requests[0].masked,true);
 assert.equal(alerts.length,1);
 drop();open();
 assert.equal(rf.online(),false);
 await assert.rejects(rf.send('reply',row.queueId),/연결/);
 assert.equal(requests.length,1);
 packet(snapshot(1,[row],{view:'b',badge:'desk-b'}));
 assert.equal(rf.online(),true);
 await fire(0);
 assert.equal(requests[1].view,'b');
 assert.equal(alerts.length,1);
 pending[1](snapshot(2));
 await new Promise(resolve=>setImmediate(resolve));
 pending[0](snapshot(3,[row]));
 await new Promise(resolve=>setImmediate(resolve));
 assert.equal(rf.rows().length,0);
 assert.equal(alerts.length,1);
 rf.stop();
});
test('194 admission restores fresh audio evidence without replaying on ordinary reconnect or a second tab',async()=>{
 const storage=new Map(),requests=[];
 let volume=1;
 const tab=()=>client('frontdesk',async(route,request)=>{requests.push(request)},{mask:()=>false,sound:()=>volume,storage});
 const a=tab(),b=tab(),calledAt=Date.now();
 const row={queueId:'synthetic',status:'sent',calledAt,changedAt:calledAt,name:'가상',chart:'194'};
 const show=(c,revision,view)=>c.packet(snapshot(revision,[row],{view}));
 a.open();show(a,1,'first');await a.fire(0);
 assert.equal(a.tones(),1);assert.equal(requests.at(-1).toneStarted,true);
 a.drop();a.open();show(a,1,'reconnected');await a.fire(0);
 assert.equal(a.tones(),1);assert.equal(a.alerts.length,1);
 a.packet(snapshot(1,[{...row,receivedAt:calledAt,audioAt:calledAt}]));
 volume=0;show(a,2,'restored-muted');await a.fire(0);
 assert.equal(a.tones(),1);assert.equal(requests.at(-1).toneStarted,false);
 b.open();show(b,2,'other');await b.fire(0);
 volume=1;show(a,3,'restored');show(b,3,'restored-other');
 await a.fire(0);await b.fire(0);
 assert.equal(a.tones(),2);assert.equal(b.tones(),0);
 assert.equal(requests.at(-2).toneStarted,true);assert.equal(requests.at(-1).toneStarted,false);
 a.rf.stop();b.rf.stop();
});
test('194 admission detects a restore missed while offline through the desk SSE or recovery GET',async()=>{
 const storage=new Map(),requests=[];
 let fallback;
 const tab=()=>client('frontdesk',async(route,data)=>{
  if(!data)return fallback;
  requests.push(data);
 },{mask:()=>false,sound:()=>1,storage});
 const calledAt=Date.now(),row={queueId:'synthetic',status:'sent',calledAt,changedAt:calledAt,name:'가상',chart:'194'};
 const state=(revision,restoreRevision,view)=>snapshot(revision,[row],{restoreRevision,view});
 const a=tab();a.open();a.packet(state(1,0,'first'));await a.fire(0);
 assert.equal(a.tones(),1);
 const fresh=tab();fresh.open();fresh.packet(state(3,2,'initial'));await fresh.fire(0);
 assert.equal(fresh.tones(),0);fresh.rf.stop();
 a.drop();a.open();a.packet(state(3,2,'after-restore'));await a.fire(0);
 assert.equal(a.tones(),2);assert.equal(requests.at(-1).toneStarted,true);
 a.drop();a.open();a.packet(state(4,2,'ordinary'));await a.fire(0);
 assert.equal(a.tones(),2);
 a.drop();a.open();fallback=state(6,5);await a.fire(400);
 assert.equal(a.tones(),3);
 a.packet(state(7,5,'after-read'));await a.fire(0);
 assert.equal(requests.at(-1).view,'after-read');
 assert.equal(a.tones(),3);a.rf.stop();
});
test('194 admission discards pending receipts, reads and speech from the pre-restore view',async()=>{
 const requests=[];
 const c=client('frontdesk',(route,data)=>new Promise((resolve,reject)=>requests.push({data,resolve,reject})),{mask:()=>false});
 const calledAt=Date.now(),row={queueId:'synthetic',status:'sent',calledAt,changedAt:calledAt,name:'가상',chart:'194'};
 c.open();c.packet(snapshot(1,[row],{view:'original'}));await c.fire(0);
 const oldReply=c.button('안내했어요'),read=c.rf.sync(),play=c.button('방송').onclick(new Event('click'));
 assert.equal(requests[2].data.action,'play');
 c.packet(snapshot(2,[row],{view:'interim'}));
 c.packet(snapshot(3,[row],{view:'restored'}));await c.fire(0);
 assert.equal(requests[3].data.view,'restored');assert.equal(requests[3].data.action,'received');
 await oldReply.onclick(new Event('click'));assert.equal(requests.length,4);
 const reply=c.rf.send('reply',row.queueId,{reason:'안내했어요'});
 assert.equal(requests[4].data.view,'restored');
 requests[0].resolve(snapshot(4));
 requests[1].reject(Object.assign(Error('superseded'),{status:403}));
 requests[2].resolve(snapshot(1,[row],{playText:'이전 요청'}));
 await Promise.all([read,play]);
 assert.equal(c.rf.online(),true);assert.equal(c.rf.find(row.queueId).status,'sent');
 assert.deepEqual(c.speech,[]);
 await assert.rejects(c.rf.send('reply',row.queueId),/처리 중/);
 c.rf.privacy();assert(!c.hasTimer(0));
 requests[3].resolve(snapshot(3,[{...row,receivedAt:Date.now()}]));
 requests[4].resolve(snapshot(4,[{...row,status:'moving'}]));
 await reply;assert.equal(c.rf.find(row.queueId).status,'moving');
 c.rf.stop();
});
test('194 admission coalesces recovery reads, limits retries and accepts a late SSE snapshot',async()=>{
 let attempts=0;
 const {rf,open,drop,packet,fire,size}=client('therapy',async(route,body)=>{
  assert.equal(body,undefined);attempts++;throw Error('temporary');
 });
 open();packet(snapshot(1));drop();open();
 assert(!rf.online());
 for(const delay of [400,1200,3000])await fire(delay);
 assert.equal(attempts,3);assert.equal(size(),0);
 assert(!rf.online());
 await Promise.all([rf.sync(),rf.sync(),rf.sync()]);
 assert.equal(attempts,4);
 packet(snapshot(2));assert(rf.online());
 rf.stop();assert.equal(size(),0);
});
