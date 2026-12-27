(function(root){'use strict';
const copy=x=>JSON.parse(JSON.stringify(x)),fail=(v,m)=>{if(!v)throw Error(m);};
const TYPES=['ADMIT','ADD_SESSION','APPLY_TEMPLATE','REMOVE_SESSION','SET_SERVICE_DETAILS','SET_SESSION_FREE','SET_VISIT_FREE','SET_TIME','SET_SESSION_MODE'];
function order(s){return {id:s.id,label:s.label,free:!!s.isFree,mode:s.trackingMode||'timer',seconds:s.plannedSec,removed:s.status==='removed',details:s.serviceDetails||null};}
function record(before,after,c,at,actor){
 if(!TYPES.includes(c.type))return;
 const visits=new Set(),oldVisits=new Map(before.visits.map(v=>[v.id,v])),oldSessions=new Map(before.sessions.map(t=>[t.id,t]));
 for(const v of after.visits){const old=oldVisits.get(v.id);if(!old||!!old.isFree!==!!v.isFree)visits.add(v.id);}
 for(const t of after.sessions){const old=oldSessions.get(t.id);if(old===t&&Object.isFrozen(t))continue;if(!old||JSON.stringify(order(old))!==JSON.stringify(order(t)))visits.add(t.visitId);}
 for(const id of visits){const v=after.visits.find(x=>x.id===id);if(!v)continue;const old=before.visits.find(x=>x.id===id);
 (after.prescriptionChanges??=[]).push({id:globalThis.crypto.randomUUID(),visitId:id,patientId:v.patientId,at,actor,type:c.type,reason:String(c.reason||c.freeReason||(c.type==='ADMIT'?'최초 입실 처방 등록':'변경 사유 별도 미입력')).slice(0,200),before:{free:!!old?.isFree,items:before.sessions.filter(t=>t.visitId===id).map(order)},after:{free:!!v.isFree,items:after.sessions.filter(t=>t.visitId===id).map(order)}});
 }
}
function restore(s,c,at,actor,C){
 fail(c.expectedRevision===s.revision,'최신 화면에서 복원 대상을 다시 확인하세요.');
 const d=(s.deletionArchive||[]).find(x=>x.id===c.deletionId);fail(d&&!d.restoredAt,'이미 복원했거나 없는 삭제 기록입니다.');
 const reason=String(c.reason||'').trim();fail(reason&&reason.length<=200,'복원 사유를 200자 이내로 입력하세요.');
 const chart=d.patients[0]?.chart||d.visits[0]?.chart||d.queue[0]?.chart;fail(c.confirmedChart===chart,'차트번호를 다시 확인하세요.');if(!chart&&d.queue[0]?.identityStatus==='unresolved')fail(c.confirmedName===d.queue[0].name,'환자 이름을 다시 확인하세요.');
 for(const p of d.patients)fail(!s.patients.some(x=>x.id===p.id||x.chart===p.chart),'같은 환자 ID 또는 차트번호가 재등록되어 복원할 수 없습니다.');
 for(const v of d.visits){const p=s.patients.find(x=>x.id===v.patientId)||d.patients.find(x=>x.id===v.patientId);fail(p&&p.chart===v.chart&&p.name===v.name,'환자 정보가 삭제 당시와 다릅니다. 환자 원본을 먼저 확인하세요.');if(!v.dischargedAt)fail(!s.visits.some(x=>x.patientId===v.patientId&&!x.dischargedAt)&&!s.queue.some(q=>q.chart===v.chart&&q.status==='waiting'),'환자가 이미 입실 또는 대기 중입니다.');}
 for(const b of d.beds){const current=s.beds.find(x=>x.id===b.id);fail(current&&!current.visitId&&current.readiness!=='maintenance','원래 베드가 없거나 사용 중/사용 중지 상태입니다. 복원 전에 베드를 확인하세요.');}
 for(const q of d.queue)if(q.status==='waiting'&&q.chart)fail(!s.queue.some(x=>x.chart===q.chart&&x.status==='waiting')&&!s.visits.some(v=>v.chart===q.chart&&!v.dischargedAt),'같은 환자가 이미 대기 또는 입실 중입니다.');
 const keys=['patients','visits','sessions','queue','alerts','policyHistory','manualEpisodes'];
 for(const k of keys)for(const row of d[k])fail(!(s[k]||[]).some(x=>x.id===row.id),'동일한 기록이 이미 존재하여 복원하지 않습니다: '+k);
 // Existing linked appointments may only be reversed if untouched since deletion.
 for(const a of d.appointments){const curr=s.appointments.find(x=>x.id===a.id);if(curr){const expected={...a,status:'scheduled',visitId:null,queueId:null,updatedAt:d.at,...(curr.autoQueueSuppressed===true?{autoQueueSuppressed:true}:{})};fail(d.type!=='DELETE_PATIENT'&&JSON.stringify(curr)===JSON.stringify(expected),'연결 예약이 변경되어 복원할 수 없습니다.');}}
 for(const k of keys){s[k]??=[];s[k].push(...copy(d[k]));}
 for(const t of s.sessions.filter(t=>d.sessions.some(x=>x.id===t.id)))if(t.status==='running'){t.activeMs=C.elapsed(t,d.at);t.remainingMs=C.remaining(t,d.at);t.status='paused';t.runStartedAt=null;t.deadlineAt=null;}
 // Historical notifications must not unexpectedly ring when a record is restored.
 for(const a of s.alerts.filter(a=>d.alerts.some(x=>x.id===a.id)))if(!a.ackAt){a.ackAt=at;a.ackBy=actor;a.restoreAcknowledged=true;}
 for(const old of d.beds){const b=s.beds.find(x=>x.id===old.id);Object.assign(b,{visitId:old.visitId,patientId:old.patientId,body:old.body,note:old.note,readiness:'ready'});}
 for(const a of d.appointments){const i=s.appointments.findIndex(x=>x.id===a.id);if(i<0)s.appointments.push(copy(a));else s.appointments[i]=copy(a);}
 const dates=new Set(d.visits.map(v=>C.day(v.admittedAt)));s.closingChecks=s.closingChecks.filter(x=>!dates.has(x.date));
 // Old output edits/closing approvals remain in the archive; recheck restored source.
 d.restoredAt=at;d.restoredBy=actor;d.restoreReason=reason;C.validate(s);
 return {deletionId:d.id,reason,pausedTimers:d.sessions.filter(x=>x.status==='running').length};
}
function wait(q,at,threshold=20){const minutes=Math.max(0,Math.floor((at-q.createdAt)/60000));return {minutes,delayed:minutes>=threshold,called:!!q.lastCalledAt,callMinutes:q.lastCalledAt?Math.max(0,Math.floor((at-q.lastCalledAt)/60000)):null};}
function validate(s){if(s.settings.waitWarningMinutes!==undefined)fail(Number.isInteger(s.settings.waitWarningMinutes)&&s.settings.waitWarningMinutes>=1&&s.settings.waitWarningMinutes<=240,'대기 지연 기준은 1~240분입니다.');if(s.prescriptionChanges!==undefined){fail(Array.isArray(s.prescriptionChanges),'처방 변경 이력 형식 오류');for(const x of s.prescriptionChanges)fail(x&&typeof x.id==='string'&&typeof x.visitId==='string'&&typeof x.patientId==='string'&&Number.isFinite(x.at)&&typeof x.actor==='string'&&typeof x.reason==='string'&&Array.isArray(x.before?.items)&&Array.isArray(x.after?.items),'처방 변경 이력 오류');}}
const api={TYPES,record,restore,wait,validate};if(typeof module==='object'&&module.exports)module.exports=api;root.PTSafety=api;
})(typeof globalThis!=='undefined'?globalThis:this);
