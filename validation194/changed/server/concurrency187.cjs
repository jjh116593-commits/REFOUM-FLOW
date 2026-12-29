'use strict';
// Bound the optimistic recheck to a short, continuous sequence of local
// commits. Store changed identifiers only. A gap, process restart, restore,
// unsupported operation or changed clinical target always requires review.
const {isDeepStrictEqual:equal}=require('node:util');
const {day}=require('../src/core.js');
const sessions=new Set(['UNDO_START191','START','PAUSE','MARK_PERFORMED','UNDO_PERFORMED','SET_SESSION_MODE','STOP','SET_TIME','ADJUST_TIME']);
const beds=new Set(['START_ALL','ADD_SESSION','SET_BED_NOTES','SET_BED_READY','DISCHARGE']);
const queues=new Set(['FIX34_WAIT_REASON','QUEUE_CANCEL','SET_TEMP_AWAY']);
const keys=(arr,field)=>new Set(arr.map(r=>r[field]).filter(Boolean));
function compatibleSettings(before,after){
 if(equal(before.settings,after.settings))return true;
 // The first write after midnight also resets the KST public display
 // counter. Only accept that exact reset, never a ticket allocation or
 // a settings edit. Queue, session and bed dependencies are checked below.
 const prior=before.settings?.publicTicketSeq;
 if(!Number.isSafeInteger(before.updatedAt)||!Number.isSafeInteger(after.updatedAt)||
    !Number.isSafeInteger(prior?.next)||prior.next<1)return false;
 // A desk reply can update the board after midnight before the first
 // command that calls tickets(). The sequence date is authoritative.
 const from=prior.date,to=day(after.updatedAt);
 if(typeof from!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(from)||from>=to||
    from>day(before.updatedAt)||before.updatedAt>after.updatedAt)return false;
 return day(Date.parse(from+'T00:00:00+09:00'))===from&&equal(prior,{date:from,next:prior.next})&&
  equal(after.settings,{...before.settings,publicTicketSeq:{date:to,next:1}});
}
function changes(before,after){
 const changed=new Set();
 if(!compatibleSettings(before,after)||!equal(before.therapies,after.therapies)||!equal(before.staff,after.staff))return null;
 const active=new Set([...keys(before.beds,'visitId'),...keys(after.beds,'visitId')]);
 const patients=new Set([...keys(before.beds,'patientId'),...keys(after.beds,'patientId')]);
 function diff(kind,filter=()=>true,track=()=>{}){
  const prev=new Map();
  const a=before[kind],b=after[kind];
  // Shared archived rows have the same filter result on both sides.
  // Replacements and moves are still compared by ID, including deletions.
  for(let i=0;i<a.length;i++){
   const r=a[i];
   if(r!==b[i]&&filter(r))prev.set(r.id,r);
  }
  for(let i=0;i<b.length;i++){
   const r=b[i];
   if(r===a[i]||!filter(r))continue;
   const old=prev.get(r.id);prev.delete(r.id);
   if(!equal(old,r)){changed.add(kind+':'+r.id);track(r);if(old)track(old)}
  }
  for(const r of prev.values()){changed.add(kind+':'+r.id);track(r)}
 }
 const group=r=>changed.add('group:'+r.visitId);
 diff('beds');diff('visits',r=>active.has(r.id));
 diff('sessions',r=>active.has(r.visitId),group);
 diff('alerts',r=>!r.ackAt,group);
 // An admission on an unrelated chart may create a new patient, which
 // is not in itself a change to the waiting row we intend to admit. Index
 // dependent rows in this comparison only; retain IDs, not charts or names.
 const waiting=after.queue.filter(q=>q.status==='waiting');
 const waitingIds=keys(waiting,'id'), charts=new Map(),names=new Map();
 const identity=name=>String(name||'').normalize('NFC').replace(/\s+/g,'');
 const index=(map,key,id)=>{
  if(!key)return;
  if(!map.has(key))map.set(key,[]);
  map.get(key).push(id);
 };
 for(const q of waiting){
  index(charts,q.chart,q.id);
  index(names,identity(q.name),q.id);
 }
 function dependencies(r){
  for(const id of charts.get(r.chart)||[])changed.add('queue:'+id);
  for(const id of names.get(identity(r.name))||[])changed.add('queue:'+id);
 }
 diff('patients',r=>patients.has(r.id)||charts.has(r.chart)||names.size>0&&names.has(identity(r.name)),dependencies);
 diff('queue',q=>q.status==='waiting',q=>{
  if(q.admission186?.bedId)changed.add('beds:'+q.admission186.bedId);
  dependencies(q);
 });
 if(waiting.length)diff('appointments',a=>waitingIds.has(a.queueId)||charts.has(a.chart),a=>{
  if(a.queueId)changed.add('queue:'+a.queueId);
  dependencies(a);
 });
 return changed;
}
function targets(s,c){
 if(!c||typeof c.type!=='string')return;
 const wanted=[];
 function bed(b,all=false){
  if(!b)return false;
  wanted.push('beds:'+b.id);
  if(b.patientId)wanted.push('patients:'+b.patientId);
  if(b.visitId)wanted.push('visits:'+b.visitId);
  if(all)wanted.push('group:'+b.visitId);
  return true;
 }
 function queue(){if(!s.queue.some(q=>q.id===c.queueId&&q.status==='waiting'))return false;wanted.push('queue:'+c.queueId);return true}
 if(sessions.has(c.type)){
  const t=s.sessions.find(r=>r.id===c.sessionId);
  if(!t||!t.visitId||c.visitId&&t.visitId!==c.visitId||!bed(s.beds.find(b=>b.visitId===t.visitId)))return;
  wanted.push('sessions:'+t.id);
 }else if(beds.has(c.type)){
  if(c.force||!bed(s.beds.find(b=>b.id===c.bedId),true))return;
 }else if(queues.has(c.type)){
  if(!queue())return;
 }else if(c.type==='ADMIT'){
  if(c.appointmentId||!c.queueId||!queue()||!bed(s.beds.find(b=>b.id===c.bedId)))return;
  const row=s.queue.find(q=>q.id===c.queueId);
  if(!row.chart||row.name!==c.name||row.chart!==c.chart)return;
 }else if(c.type==='ACK'||c.type==='ACK_MANY'){
  const ids=c.type==='ACK'?[c.alertId]:c.alertIds;
  if(!Array.isArray(ids)||!ids.length||ids.length>500)return;
  const pending=new Map(s.alerts.filter(x=>!x.ackAt).map(x=>[x.id,x]));
  for(const id of ids){
   const a=pending.get(id);
   if(!a||!bed(s.beds.find(b=>b.visitId===a.visitId)))return;
   wanted.push('alerts:'+a.id);
  }
 }else return;
 return wanted;
}
function journal(now=Date.now){
 const history=new Map();
 function commit(next,prev,op){
  // store.commit returns success on a no-op without replacing its state.
  // A repeated acknowledgement must not invalidate other beds' edits.
  if(op!=='RESTORE'&&next&&prev&&next.revision===prev.revision)return;
  if(!next||!prev||op==='RESTORE'||next.revision!==prev.revision+1){history.clear();return}
  try{
   const touched=changes(prev,next);
   if(!touched){history.clear();return}
   history.set(next.revision,{touched,at:now()});
   while(history.size>128)history.delete(history.keys().next().value);
  }catch{history.clear()}
 }
 function permits(current,base,command){
  if(!Number.isSafeInteger(base)||base<0||base>=current.revision||current.revision-base>128||command?.expectedRevision!==undefined&&command.expectedRevision!==base)return false;
  const wanted=targets(current,command);
  if(!wanted?.length)return false;
  for(let n=base+1;n<=current.revision;n++){
   const delta=history.get(n);
   if(!delta||now()-delta.at>120000||wanted.some(k=>delta.touched.has(k)))return false;
  }
  return true;
 }
 return {commit,permits};
}
module.exports={journal};
