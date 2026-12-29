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
 assert.equal(replacement.rows[0].receivedAt,0);
 assert.equal(replacement.history[0].audioAt,undefined);
 await assert.rejects(send('received',b.view),{status:409});
 const confirmed=await send('received',replacement.view);
 const moved=await send('reply',replacement.view,{reason:'안내했어요'});
 assert.equal(moved.rows[0].status,'moving');
 assert.equal(moved.history.find(h=>h.status==='sent').receivedAt,confirmed.rows[0].receivedAt);
 assert.equal(moved.revision,restored.revision+1);
 b.close();
});

// Drive the real browser module with deterministic event/timer ordering.
// No DOM layout, physical playback or wall-clock timing is inferred here.
function client(station,api){
 let next=0;
 const timers=new Map(),source=new EventTarget(),window=new EventTarget(),document=new EventTarget(),alerts=[];
 const element=()=>({classList:{contains:()=>false},append(){},remove(){},replaceChildren(){},setAttribute(){}});
 Object.assign(document,{hidden:true,body:element(),querySelector:()=>null,createElement:element});
 class Notification{
  static permission='granted';
  constructor(title,options){alerts.push(options.tag)}
  close(){}
 }
 window.Notification=Notification;
 const ctx={window,document,Notification,Event,crypto:require('node:crypto'),setTimeout(fn,ms){
  const id=++next;timers.set(id,{fn,ms});return id;
 },clearTimeout:id=>timers.delete(id)};
 vm.runInNewContext(fs.readFileSync(path.join(__dirname,'../public/sage/admit186.js'),'utf8'),ctx);
 const rf=window.RF186;
 rf.connect({station,api,source,sound:()=>0,mask:()=>true});
 return {rf,alerts,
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
