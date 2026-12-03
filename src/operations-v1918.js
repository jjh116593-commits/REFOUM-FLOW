(function(root){'use strict';const fail=(ok,m)=>{if(!ok)throw Error(m);},uuid=()=>globalThis.crypto.randomUUID();
function dateOK(d){return /^\d{4}-\d{2}-\d{2}$/.test(d)&&Number.isFinite(Date.parse(d+'T00:00:00Z'))&&new Date(d+'T00:00:00Z').toISOString().slice(0,10)===d;}
function pendingNotes(p,v){return (p?.handoverNotes||[]).filter(n=>!n.ackAt&&!n.closedAt&&(!n.nextVisitOnly||v&&v.admittedAt>n.at));}
const waitActive=r=>r.status==='waiting'||r.status==='contacting';
const waitClock=s=>typeof s==='string'&&/^([01]\d|2[0-3]):[0-5]\d$/.test(s);
const waitAt=a=>Date.parse(a.date+'T'+a.time+':00+09:00');
const waitLabel=a=>(a.therapy||'').normalize('NFKC').trim();
function waitWindows(value){
 fail(Array.isArray(value)&&value.length>0&&value.length<=8,'희망 날짜·시간을 1~8개 입력하세요.');
 return value.map(w=>{
  fail(w&&dateOK(w.from)&&dateOK(w.to)&&w.from<=w.to&&waitClock(w.start)&&waitClock(w.end)&&w.start<=w.end,'희망 날짜·시간을 확인하세요.');
  const days=w.days??[];
  fail(Array.isArray(days)&&days.length<=7&&new Set(days).size===days.length&&days.every(d=>Number.isInteger(d)&&d>=0&&d<=6),'요일을 확인하세요.');
  return {from:w.from,to:w.to,start:w.start,end:w.end,days};
 });
}
function bookingWaitCandidates(s,slot,at){
 if(!slot||slot.status!=='cancelled'||!waitClock(slot.time)||!(waitAt(slot)>at)||!waitLabel(slot))return [];
 const all=s.bookingWait||[];
 if(all.some(r=>r.status==='done'&&r.matchedSlotId===slot.id))return [];
 const weekday=new Date(slot.date+'T00:00:00Z').getUTCDay();
 return all.filter(r=>{
  const original=s.appointments.find(a=>a.id===r.appointmentId);
  return waitActive(r)&&original?.status==='scheduled'&&waitAt(original)>waitAt(slot)
   &&waitLabel(original)===waitLabel(slot)
   &&!(original.plannedMinutes>slot.plannedMinutes)
   &&!(r.declined||[]).includes(slot.id)&&r.windows.some(w=>w.from<=slot.date&&slot.date<=w.to&&w.start<=slot.time&&slot.time<=w.end&&(!w.days.length||w.days.includes(weekday)));
 }).sort((a,b)=>a.createdAt-b.createdAt||a.id.localeCompare(b.id));
}
const waitSnapshot=a=>JSON.stringify([a.id,a.date,a.time,a.status,a.updatedAt??null,a.plannedMinutes??null,waitLabel(a)]);
function bookingSlotSnapshot(s,slot){
 const slots=[...s.appointments,...(s.appointmentInbox||[])].filter(a=>a.date===slot.date&&a.time===slot.time&&!['cancelled','resolved'].includes(a.status)).map(waitSnapshot).sort();
 return JSON.stringify([waitSnapshot(slot),slots]);
}
function changeBookingWait(s,c,at,actor){
 const all=s.bookingWait??=[];
 if(c.type==='BOOKING_WAIT_SAVE'){
  const a=s.appointments.find(x=>x.id===c.appointmentId);
  fail(a?.status==='scheduled'&&waitClock(a.time)&&waitAt(a)>at,'변경 가능한 기존 예약을 선택하세요.');
  const windows=waitWindows(c.windows),old=all.find(r=>r.appointmentId===a.id&&waitActive(r));
  if(old){fail(old.status==='waiting','연락 중인 요청을 먼저 처리하세요.');old.windows=windows;old.updatedAt=at;}
  else all.push({id:uuid(),appointmentId:a.id,windows,status:'waiting',createdAt:at,updatedAt:at});
  return true;
 }
 const r=all.find(x=>x.id===c.waitId);
 fail(r&&waitActive(r),'이미 처리된 예약대기입니다.');
 if(c.type==='BOOKING_WAIT_END'){
  fail(r.status==='waiting'||r.contact?.actor===actor,'다른 직원이 연락 중입니다.');
  r.status='cancelled';r.updatedAt=at;delete r.contact;return true;
 }
 if(c.type==='BOOKING_WAIT_RELEASE'){
  fail(r.status==='contacting'&&r.contact.actor===actor,'연락을 시작한 직원만 정리할 수 있습니다.');
  if(c.declined===true)r.declined=[...new Set([...(r.declined||[]),r.contact.slotId])].slice(-40);
  r.status='waiting';r.updatedAt=at;delete r.contact;return true;
 }
 const slot=s.appointments.find(a=>a.id===c.slotId),original=s.appointments.find(a=>a.id===r.appointmentId);
 fail(bookingWaitCandidates(s,slot,at).some(x=>x.id===r.id),'취소 자리 또는 기존 예약이 변경되었습니다.');
 if(c.type==='BOOKING_WAIT_CLAIM'){
  fail(r.status==='waiting'&&!all.some(x=>x.status==='contacting'&&x.contact.slotId===slot.id),'다른 직원이 연락 중입니다.');
  r.status='contacting';r.updatedAt=at;r.contact={actor,slotId:slot.id,slot:bookingSlotSnapshot(s,slot),original:waitSnapshot(original)};return true;
 }
 fail(c.type==='BOOKING_WAIT_CONFIRM'&&r.status==='contacting'&&r.contact.actor===actor&&r.contact.slotId===slot.id,'연락 결과를 먼저 확인하세요.');
 fail(r.contact.original===waitSnapshot(original)&&r.contact.slot===bookingSlotSnapshot(s,slot),'연락 중 예약이 변경되었습니다. 다시 확인하세요.');
 apply(s,{type:'RESCHEDULE_APPOINTMENT',appointmentId:original.id,date:slot.date,time:slot.time,reason:'예약대기 · 취소 자리 확정'},at,actor);
 r.status='done';r.matchedSlotId=slot.id;r.updatedAt=at;delete r.contact;return true;
}
function validateBookingWait(s){
 if(s.bookingWait===undefined)return;
 fail(Array.isArray(s.bookingWait),'예약대기 목록 오류');
 const ids=new Set(),open=new Set(),filled=new Set(),claim=new Set();
 for(const r of s.bookingWait){
  fail(r&&typeof r.id==='string'&&!ids.has(r.id)&&typeof r.appointmentId==='string'&&['waiting','contacting','done','cancelled'].includes(r.status)&&Number.isFinite(r.createdAt)&&Number.isFinite(r.updatedAt),'예약대기 정보 오류');
  ids.add(r.id);waitWindows(r.windows);
  if(waitActive(r)){fail(!open.has(r.appointmentId),'같은 예약의 중복 대기');open.add(r.appointmentId);}
  if(r.status==='contacting'){
   fail(r.contact&&['actor','slotId','slot','original'].every(k=>typeof r.contact[k]==='string')&&!claim.has(r.contact.slotId),'연락 상태 오류');
   claim.add(r.contact.slotId);
  }
  if(r.status==='done'){fail(typeof r.matchedSlotId==='string'&&!filled.has(r.matchedSlotId),'중복 확정 자리');filled.add(r.matchedSlotId);}
  if(r.declined!==undefined)fail(Array.isArray(r.declined)&&r.declined.length<=40&&r.declined.every(id=>typeof id==='string'),'거절 이력 오류');
 }
}
function apply(s,c,at,actor){if(c.type.startsWith('BOOKING_WAIT_'))return changeBookingWait(s,c,at,actor);switch(c.type){case 'RESCHEDULE_APPOINTMENT':{const list=s.appointments.some(a=>a.id===c.appointmentId)?s.appointments:s.appointmentInbox||[],a=list.find(a=>a.id===c.appointmentId);fail(a&&['scheduled','queued','pending'].includes(a.status),'입실 완료·취소 예약은 변경할 수 없습니다.');fail(dateOK(c.date)&&/^([01]\d|2[0-3]):[0-5]\d$/.test(c.time),'새 날짜·시간을 확인하세요.');const reason=String(c.reason||'').trim();fail(reason&&reason.length<=200,'변경 사유를 입력하세요.');fail(!list.some(x=>x.id!==a.id&&x.status!=='cancelled'&&x.status!=='resolved'&&x.date===c.date&&x.time===c.time&&(a.chart?x.chart===a.chart:x.name===a.name)),'변경할 시각에 동일 환자의 예약이 있습니다.');if(a.date===c.date&&a.time===c.time)return false;const before={date:a.date,time:a.time,status:a.status,queueId:a.queueId||null};if(a.status==='queued'){const q=s.queue.find(q=>q.id===a.queueId&&q.status==='waiting');fail(q,'대기 상태가 변경되었습니다.');q.status='cancelled';q.endedAt=at;q.reason='예약 변경: '+reason;a.queueId=null;a.status='scheduled';}a.date=c.date;a.time=c.time;a.autoQueueSuppressed=false;a.updatedAt=at;(a.changes??=[]).push({at,actor,reason,before,after:{date:a.date,time:a.time,status:a.status}});return true;}
case 'ADD_HANDOVER':{const p=s.patients.find(p=>p.id===c.patientId);fail(p,'환자를 다시 확인하세요.');const text=String(c.text||'').trim();fail(text&&text.length<=500,'인계 메모는 1~500자로 입력하세요.');fail((p.handoverNotes||[]).filter(x=>!x.ackAt&&!x.closedAt).length<100,'미확인 인계가 100건입니다. 먼저 정리하세요.');(p.handoverNotes??=[]).push({id:uuid(),text,at,actor,nextVisitOnly:c.nextVisitOnly!==false,ackAt:null});return true;}
case 'ACK_HANDOVER':case 'CLOSE_HANDOVER':{const p=s.patients.find(p=>p.id===c.patientId),n=p?.handoverNotes?.find(n=>n.id===c.noteId);fail(n&&!n.ackAt&&!n.closedAt,'이미 처리됐거나 없는 인계 메모입니다.');if(c.type==='ACK_HANDOVER'){n.ackAt=at;n.ackBy=actor;n.ackVisitId=s.visits.find(v=>v.patientId===p.id&&!v.dischargedAt)?.id||null;}else{const reason=String(c.reason||'').trim();fail(reason,'해제 사유를 입력하세요.');n.closedAt=at;n.closedBy=actor;n.closeReason=reason.slice(0,200);}return true;}
default:return null;}}
function load(s,at){const waiting=s.queue.filter(q=>q.status==='waiting'),beds=s.beds.map(b=>{const rows=s.sessions.filter(t=>t.visitId===b.visitId&&!['removed','cancelled'].includes(t.status));const running=rows.filter(t=>t.status==='running'),uncertain=rows.some(t=>['ready','paused'].includes(t.status));return {id:b.id,label:b.label||b.number+'번 베드',occupied:!!b.visitId,readiness:b.readiness||'ready',pending:rows.some(t=>s.alerts.some(a=>a.sessionId===t.id&&!a.ackAt)),endAt:running.length?Math.max(...running.map(t=>t.deadlineAt)):null,uncertain,unknown:!!b.visitId&&!running.length};});return {waiting:waiting.length,automatic:waiting.filter(q=>q.automatic).length,available:beds.filter(b=>!b.occupied&&b.readiness==='ready').length,occupied:beds.filter(b=>b.occupied).length,cleaning:beds.filter(b=>!b.occupied&&b.readiness==='cleaning').length,maintenance:beds.filter(b=>!b.occupied&&b.readiness==='maintenance').length,beds};}
function validate(s){validateBookingWait(s);for(const p of s.patients){if(p.handoverNotes!==undefined){fail(Array.isArray(p.handoverNotes),'인계 목록 오류');const ids=new Set();for(const n of p.handoverNotes){fail(n&&typeof n.id==='string'&&!ids.has(n.id)&&typeof n.text==='string'&&n.text.length<=500&&Number.isFinite(n.at)&&typeof n.actor==='string','인계 메모 오류');ids.add(n.id);}}}}
const api={apply,pendingNotes,load,validate,bookingWaitCandidates};if(typeof module==='object'&&module.exports)module.exports=api;root.PTOps=api;
})(globalThis);
