'use strict';
const fs=require('node:fs'),assert=require('node:assert/strict'),vm=require('node:vm'),path=require('node:path');
const {test}=require('node:test'),{EventEmitter}=require('node:events'),{randomUUID}=require('node:crypto');
const dir=path.resolve(process.env.RF_RUNTIME);
const A=require(dir+'/server/admission186.cjs'),C=require(dir+'/src/core.js');
const RELEASE=require(dir+'/package.json').version;
assert.equal(RELEASE,'1.9.196');
test('only explicit, live desk confirmation is counted, once, independently from a reply',async()=>{
 const user={id:'desk',role:'owner'},t=Date.now();
 const store={
  state:C.reduce(C.createState(t,false),{type:'QUEUE_ADD',name:'가상',chart:'TEST196'},t,'test'),
  async commit(next,prev,actor,command){
   assert.equal(prev,this.state);this.state=next;admission.commit(next,prev,command);return true;
  }
 };
 const admission=A.create({store,C,serial:fn=>fn(),broadcast(){},maintenance:{},body:req=>req.payload,
  limit(){},json:(res,status,data)=>data,RELEASE});
 async function desk(token){
  const packets=[],res=new EventEmitter();res.write=buf=>packets.push(JSON.parse(buf.split('\ndata: ')[1]));
  const close=admission.connect({res,user,token,station:'frontdesk'});await Promise.resolve();
  return {token,packets,close,view:packets[0].view};
 }
 const d=await desk('desk'),tab=await desk('desk'),peer=await desk('peer');
 const q=store.state.queue[0];
 const call={action:'call',station:'therapy',queueId:q.id,chart:q.chart,calledAt:0};
 const invoke=(token,payload)=>admission.handle({user,token,req:{method:'POST',payload,headers:{'x-care-version':RELEASE}}});
 const first=await invoke('staff',call);
 assert.equal(first.deskSessions,2);
 const {calledAt,signalKey196}=first.rows[0];assert.match(signalKey196,/^[0-9a-f]{32}$/);
 const request=(action,desk=d,extra={})=>invoke(desk.token,{action,calledAt,view:desk.view,queueId:q.id,station:'frontdesk',...extra});
 assert.equal((await request('received',d,{masked:true})).rows[0].confirmedAt,0);
 const seen=(await request('received')).rows[0];
 assert(seen.receivedAt);assert.equal(seen.confirmedAt,0);
 await assert.rejects(request('confirm',d,{view:undefined}),{status:409});
 await assert.rejects(request('confirm',peer,{view:d.view}),{status:409});
 await assert.rejects(request('confirm',peer,{station:'therapy'}),{status:403});
 const claim=(await request('claim')).rows[0].claim;
 await assert.rejects(request('confirm',peer),{status:409});
 const confirmed=(await request('confirm',d,{claimId:claim.id})).rows[0];
 assert(confirmed.confirmedAt>=calledAt);assert.equal(confirmed.status,'sent');
 const rev=store.state.revision;
 await request('confirm',d,{claimId:claim.id});
 assert.equal(store.state.revision,rev);
 const reply=await request('reply',d,{claimId:claim.id,reason:'검사 중'});
 assert.equal(reply.rows[0].confirmedAt,confirmed.confirmedAt);
 assert.equal(reply.rows[0].receivedAt,seen.receivedAt);
 assert.equal(reply.rows[0].status,'away');
 await assert.rejects(request('confirm'),{status:409});
 await request('return');
 const next=(await invoke('staff',{...call,calledAt})).rows[0];
 assert.equal(next.confirmedAt,0);assert.equal(next.receivedAt,0);assert.notEqual(next.signalKey196,signalKey196);
 await assert.rejects(request('confirm'),{status:409});
 assert.equal(store.state.audit.filter(x=>x.type==='ADMISSION186_CONFIRM').length,1);
 for(const c of [d,tab,peer])c.close();
});
test('committed projection cannot leak mutable array structure into next readers or another revision',()=>{
 const H=require(dir+'/server/history191.cjs');
 const s={visits:Array.from({length:50000},(_,id)=>({id})),beds:[{visitId:2,patientId:12}],
  patients:[{id:12},{id:11}],sessions:[{id:'s',visitId:2},{id:'t',visitId:1}]};
 H.committed196(s);
 const a=H.bedRows(s);assert.equal(a.visits.length,1);a.visits.pop();a.sessions.pop();
 assert.equal(H.bedRows(s).visits[0].id,2);assert.equal(H.bedRows(s).sessions.length,1);
 const b={...s,beds:[{visitId:1,patientId:11}]};
 H.committed196(b);assert.equal(H.bedRows(b).sessions[0].id,'t');
 const mutable={...s};H.bedRows(mutable);mutable.beds=[];assert.equal(H.bedRows(mutable).visits.length,0);
});
function browser(){
 const timers=new Map(),window={addEventListener(){}},storage={removeItem:k=>delete storage[k],getItem:k=>storage[k]},document={hidden:false,addEventListener(){}};
 const src=fs.readFileSync(dir+'/public/sage/recovery188.js','utf8');
 vm.runInNewContext(src,{window,document,localStorage:storage,setTimeout(fn,ms){const t={fn,ms};timers.set(t,true);return t},clearTimeout(t){timers.delete(t)}});
 return {r:window.RFRecovery188,storage,timers};
}
test('more than 32 pending IDs, another actor, interrupted lookup, and a stale login',async()=>{
 const {r,storage}=browser(),ids=Array.from({length:68},()=>randomUUID());
 for(const id of ids)storage['rf193:pending:test:'+id]=String(Date.now()-4000);
 const other='rf193:pending:other:'+randomUUID();
 storage[other]=String(Date.now()-4000);
 let valid=true,attempt=0;const batches=[];
 const lookup=async({ids})=>{
  assert(ids.length<=32);batches.push(ids);
  if(!attempt++)throw Error('dropped');
  return {found:attempt<3?[]:ids};
 };
 const resume=()=>r.resume193('test',lookup,()=>{},()=>valid);
 for(let n=0;n<5;n++)await resume();
 assert.equal(new Set(batches.flat()).size,68);
 for(let i=0;i<3;i++)await resume();
 assert.deepEqual(Object.keys(storage).filter(k=>k.startsWith('rf193:')), [other]);
 const key='rf193:pending:test:'+randomUUID();
 storage[key]=String(Date.now()-4000);
 await r.resume193('test',async({ids})=>{valid=false;return {found:ids}},()=>assert.fail('stale login'),()=>valid);
 assert(storage[key]);
});
test('conflict comparison uses clinical states, never a patient name or chart',()=>{
 const {r}=browser();
 const sample={beds:[{id:'a',visitId:3,name:'가상',chart:'T123',therapies:[{id:4,status:'paused'}]}]};
 const describe=r.compare196(sample,'a',4,'start');
 const label=describe({beds:[{id:'a',visitId:1}]});
 assert.equal(label.before,'일시정지');assert.equal(label.intent,'시작');assert.match(label.current,/배정 변경/);
 assert(!JSON.stringify(label).includes('T123'));assert(!JSON.stringify(label).includes('가상'));
});
test('process report holds an eight-hour numeric window and prunes backward jumps',()=>{
 const code=fs.readFileSync(path.join(__dirname,'resources.js'),'utf8');
 const r=vm.runInNewContext(code+';({sampleResources196,resourceReport196})',{process});
 for(let i=0;i<550;i++)r.sampleResources196(i*60000);
 assert.equal(r.resourceReport196().samples.length,480);
 assert(r.resourceReport196().peakRSS>0);
 r.sampleResources196(1000);assert.equal(r.resourceReport196().samples.length,1);
});
test('desk and SIGNAL latency uses the intended station, first evidenced arrival and server time',()=>{
 const {CallDelivery}=require(dir+'/server/call-delivery.cjs');
 const d=new CallDelivery(),e=[{data:{id:'trial'}}],ids=['trial'];
 d.recordDisplay(e,ids,'other','manual',true,true,1100);
 d.recordDisplay(e,ids,'tab1','therapy',false,false,1200);
 assert(!d.displayStatus('trial','therapy',2000,1000).received);
 d.recordDisplay(e,ids,'tab1','therapy',true,false,1750);
 d.recordDisplay(e,ids,'tab3','therapy',false,true,1900);
 const r=d.displayStatus('trial','therapy',2100,1000);
 assert.equal(r.deliveryMs,750);
 assert.equal(d.displayStatus('trial','therapy',2200,2000).deliveryMs,undefined);
 assert.equal(d.displayStatus('trial','therapy',2200).deliveryMs,undefined);
});

test('admission drafts share frozen history only and can never mutate the source active visit',()=>{
 const H=require(dir+'/server/history191.cjs');
 const sample={visits:[],sessions:[],patients:[],audit:[],queue:[{id:'q',memo:{a:1}}]};
 for(let i=0;i<242;i++){
  sample.visits.push({id:i,patientId:i,dischargedAt:i<240?500:0});
  sample.sessions.push({id:i,visitId:i,status:i<240?'completed':'running',checks:[1]});
  sample.patients.push({id:i,chart:String(i),memo:{a:1}});
 }
 const s=H.draft(sample);
 H.committed196(s);
 const before=JSON.stringify(s),draft=H.admissionDraft196(s);
 assert.deepEqual(draft,s);
 for(const name of ['visits','sessions','patients']){
  assert.notEqual(s[name],draft[name]);
  assert(Object.isFrozen(s[name][1]));
  assert.equal(s[name][1],draft[name][1]);
  assert.notEqual(s[name][241],draft[name][241]);
  assert.throws(()=>{draft[name][1].id='invalid'},TypeError);
 }
 draft.queue[0].memo.a=2;
 draft.visits[241].dischargedAt=40;
 draft.sessions[241].checks.push(2);
 draft.patients[241].memo.a=2;
 draft.sessions.splice(0,80);
 draft.audit.push('test');
 assert.equal(JSON.stringify(s),before);
 const small={visits:[],queue:[{id:'q'}]};
 assert.notEqual(H.admissionDraft196(small).queue[0],small.queue[0]);
});
test('flush after a call keeps the worker serialized and preserves assignment and restore barriers',async()=>{
 const scheduler=require(dir+'/server/priority191.cjs').scheduler();
 let active=0;
 const done=[],pending=[];
 function add(id,kind){
  pending.push(scheduler(async()=>{
   assert.equal(active++,0);
   try{
    done.push(id);
    await new Promise(resolve=>setImmediate(resolve));
    if(id==='failed')throw Error('fixture');
    return id;
   }finally{active--}
  },kind));
 }
 add('t1','timer');add('t2','timer');add('c1','call');add('fence','barrier');
 add('bed',{kind:'assign',queue:'q',bed:'b'});add('request',{kind:'request',queue:'q',bed:'x'});
 add('failed','call');add('restore','barrier');add('last','call');
 const r=await Promise.allSettled(pending);
 assert.deepEqual(done,['c1','t1','t2','fence','bed','request','failed','restore','last']);
 assert.deepEqual(r.filter(x=>x.status==='rejected').map(x=>x.reason.message),['fixture']);
 assert.equal(active,0);
});
