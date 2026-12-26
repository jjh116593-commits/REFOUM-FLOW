'use strict';
// Bound the optimistic recheck to a short, continuous sequence of local
// commits. Store changed identifiers only. A gap, process restart, restore,
// unsupported operation or changed clinical target always requires review.
const {isDeepStrictEqual:equal}=require('node:util');
const sessions=new Set(['START','PAUSE','MARK_PERFORMED','UNDO_PERFORMED','SET_SESSION_MODE','STOP','SET_TIME','ADJUST_TIME']);
const beds=new Set(['START_ALL','ADD_SESSION','SET_BED_NOTES','SET_BED_READY','DISCHARGE']);
const queues=new Set(['FIX34_WAIT_REASON','QUEUE_CANCEL','SET_TEMP_AWAY']);
const keys=(arr,field)=>new Set(arr.map(r=>r[field]).filter(Boolean));
function changes(before,after){
 const changed=new Set();
 if(!equal(before.settings,after.settings)||!equal(before.therapies,after.therapies)||!equal(before.staff,after.staff))return null;
 const active=new Set([...keys(before.beds,'visitId'),...keys(after.beds,'visitId')]);
 const patients=new Set([...keys(before.beds,'patientId'),...keys(after.beds,'patientId')]);
 function diff(kind,filter=()=>true,track=()=>{}){
  const prev=new Map();
  for(const r of before[kind])if(filter(r))prev.set(r.id,r);
  for(const r of after[kind])if(filter(r)){
   const old=prev.get(r.id);prev.delete(r.id);
   if(!equal(old,r)){changed.add(kind+':'+r.id);track(r);if(old)track(old)}
  }
  for(const r of prev.values()){changed.add(kind+':'+r.id);track(r)}
 }
 const group=r=>changed.add('group:'+r.visitId);
 diff('beds');diff('visits',r=>active.has(r.id));
 diff('sessions',r=>active.has(r.visitId),group);
 diff('alerts',r=>!r.ackAt,group);
 diff('patients',r=>patients.has(r.id));
 diff('queue',q=>q.status==='waiting',q=>{if(q.admission186?.bedId)changed.add('beds:'+q.admission186.bedId)});
 // A registration or admission must not cross a change to the patient index
 // or an appointment. Do not retain any chart or name in this journal.
 if(before.patients.length!==after.patients.length||!equal(before.appointments,after.appointments))changed.add('registry');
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
  wanted.push('registry');
 }else if(c.type==='ACK'){
  const a=s.alerts.find(x=>x.id===c.alertId&&!x.ackAt);
  if(!a||!bed(s.beds.find(b=>b.visitId===a.visitId)))return;
  wanted.push('alerts:'+a.id);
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
