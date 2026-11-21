/* v1.9.25 shared workflow rules. No transport or UI dependencies. */
(function(root){'use strict';
const copy=x=>JSON.parse(JSON.stringify(x)),same=(a,b)=>JSON.stringify(a)===JSON.stringify(b),fail=(ok,m)=>{if(!ok)throw Error(m);};
const KEYS=['beds','patients','visits','sessions','queue','appointments','alerts','policyHistory','manualEpisodes','journalEdits','closingChecks','equipmentUnits'];
const EQUIPMENT={deep:'심층열',laser:'레이저',ion:'이온치료'};
const day=at=>new Date(at+9*3600000).toISOString().slice(0,10);
const LABELS={MOVE_EQUIPMENT:'치료기기 이동',SET_TODAY_TAGS:'오늘 주의사항 변경',DELETE_QUEUE:'대기 삭제',ADMIT:'환자 입실',QUEUE_ADD:'대기 등록',ADD_SESSION:'치료 추가',APPLY_TEMPLATE:'치료 묶음 적용',TRANSFER_VISIT:'환자 베드 이동',BODY:'부위·메모 변경',SET_BED_NOTES:'환자 특이사항·메모 변경',SET_PATIENT_TAGS:'고정 주의 태그 변경',SET_BED_READY:'베드 준비 상태 변경'};
const LIMIT=100,AGE=10*60000;
function activeTags(p,at=Date.now()){return (p?.attentionTags||[]).filter(t=>!t.closedAt&&(!t.date||t.date===day(at)));}
function threshold(s){return s.settings.nearEndMinutes??2;}
function near(s,t,at){return (t.trackingMode||'timer')==='timer'&&t.status==='running'&&t.deadlineAt>at&&t.deadlineAt-at<=threshold(s)*60000;}
// REFOUM_EQUIPMENT_SAVE_FIX13B
function blocked(s,u){
 return u.status==='stop'||Boolean(u.managementId&&(s.operationsManagement?.equipment||[]).some(e=>e.id===u.managementId&&(!e.active||e.status==='stop')));
}
function apply(s,c,at,actor,C){
 if(c.type==='SET_EQUIPMENT_COUNTS'){
  fail(c.counts&&Object.keys(c.counts).length===3&&Object.keys(EQUIPMENT).every(k=>Number.isInteger(c.counts[k])&&c.counts[k]>=0&&c.counts[k]<=30),'각 기기 대수는 0~30대로 입력하세요.');
  s.equipmentUnits??=[];
  for(const kind of Object.keys(EQUIPMENT)){
   const units=s.equipmentUnits.filter(x=>x.kind===kind),n=c.counts[kind];
   fail(units.filter(x=>x.bedId).length<=n,'사용 중인 기기는 먼저 대기공간으로 반환하세요.');
   const remove=units.filter(x=>!x.bedId).sort((a,b)=>b.number-a.number).slice(0,Math.max(0,units.length-n));
   s.equipmentUnits=s.equipmentUnits.filter(x=>!remove.some(y=>y.id===x.id));
   for(let i=units.length;i<n;i++){let number=1;while(s.equipmentUnits.some(x=>x.kind===kind&&x.number===number))number++;s.equipmentUnits.push({id:C.uuid(),kind,number,bedId:null,movedAt:at,movedBy:actor});}
  }return true;
 }
 if(c.type==='MOVE_EQUIPMENT'){
  const unit=(s.equipmentUnits||[]).find(x=>x.id===c.equipmentId);fail(unit,'기기가 변경되었습니다.');fail(unit.bedId===c.fromBedId,'다른 직원이 기기를 이동했습니다. 최신 위치를 확인하세요.');
  fail(c.bedId===null||!blocked(s,unit),'사용 중지 장비입니다.');
  fail(c.bedId===null||s.beds.some(b=>b.id===c.bedId&&b.visitId),'환자가 입실한 베드에 배치하세요.');
  if(unit.bedId===c.bedId)return false;unit.bedId=c.bedId;unit.movedAt=at;unit.movedBy=actor;return true;
 }

 if(c.type==='SET_NEAR_END'){fail(Number.isInteger(c.minutes)&&c.minutes>=0&&c.minutes<=15,'종료 임박 기준은 0~15분입니다.');if(s.settings.nearEndMinutes===c.minutes)return false;s.settings.nearEndMinutes=c.minutes;return true;}
 if(['SET_PATIENT_TAGS','SET_TODAY_TAGS'].includes(c.type)){
  const date=c.type==='SET_TODAY_TAGS'?day(at):null;
  const p=s.patients.find(p=>p.id===c.patientId);fail(p,'환자가 변경되었습니다.');fail(Array.isArray(c.tags)&&c.tags.length<=8,'주의 태그는 최대 8개입니다.');
  const labels=c.tags.map(x=>{fail(typeof x==='string'&&x.trim()&&x.trim().length<=30&&!/[\x00-\x1f\x7f]/.test(x),'태그는 1~30자로 입력하세요.');return x.trim();});fail(new Set(labels).size===labels.length,'중복 태그를 확인하세요.');
  const scoped=()=> (p.attentionTags||[]).filter(t=>!t.closedAt&&(t.date||null)===date);
  if(same(scoped().map(x=>x.label),labels))return false;
  p.attentionTags??=[];for(const t of scoped())if(!labels.includes(t.label)){t.closedAt=at;t.closedBy=actor;}
  for(const label of labels)if(!scoped().some(t=>t.label===label))p.attentionTags.push({id:C.uuid(),label,at,actor,closedAt:null,...(date?{date}:{})});
  fail(p.attentionTags.length<=1000,'태그 이력이 1,000건입니다. 관리자에게 확인하세요.');return true;
 }
 if(c.type==='UNDO_LAST'){
  const result=undoStatus(s,actor,at);fail(result.ok,result.reason);const r=result.record;fail(c.undoId===r.id,'되돌리기 대상이 변경되었습니다.');
  for(const d of r.deltas){const rows=s[d.key]??=[];s[d.key]=rows;const i=rows.findIndex(x=>x.id===d.id);if(d.before===null){fail(i>=0,'되돌릴 기록이 없습니다.');rows.splice(i,1);}else if(i<0)rows.push(copy(d.before));else rows[i]=copy(d.before);}
  if(r.type==='DELETE_QUEUE'){const d=(s.deletionArchive||[]).find(x=>x.id===r.deletionId);fail(d&&!d.restoredAt,'이미 복원된 삭제입니다.');d.restoredAt=at;d.restoredBy=actor;d.restoreReason='직전 대기 삭제 실행 취소';}
  r.undoneAt=at;r.undoneBy=actor;C.validate(s);return true;
 }
 return null;
}
function record(before,after,c,at,actor,C){
 if(c.type==='TICK')return;
 if(c.type==='UNDO_LAST'){after.undoHeads??={};delete after.undoHeads[actor];return;}
 after.undoHeads??={};delete after.undoHeads[actor];
 if(!LABELS[c.type])return;
 const deltas=[];
 for(const key of KEYS){const old=new Map((before[key]||[]).map(x=>[x.id,x])),next=new Map((after[key]||[]).map(x=>[x.id,x]));for(const id of new Set([...old.keys(),...next.keys()])){const a=old.get(id)??null,b=next.get(id)??null;if(!same(a,b))deltas.push({key,id,before:copy(a),after:copy(b)});}}
 if(!deltas.length||deltas.length>200||JSON.stringify(deltas).length>250000)return;
 const r={...(c.type==='DELETE_QUEUE'?{deletionId:after.deletionArchive?.at(-1)?.id}:{}),id:C.uuid(),actor,type:c.type,label:LABELS[c.type],at,deltas,undoneAt:null};(after.undoRecords??=[]).push(r);after.undoRecords=after.undoRecords.slice(-LIMIT);while(after.undoRecords.length>1&&JSON.stringify(after.undoRecords).length>1000000)after.undoRecords.shift();after.undoHeads[actor]=r.id;
 // Heads only refer to retained records; actor IDs are server supplied.
 for(const [who,id] of Object.entries(after.undoHeads))if(!after.undoRecords.some(x=>x.id===id))delete after.undoHeads[who];
}
function undoStatus(s,actor,at){
 const r=(s.undoRecords||[]).find(x=>x.id===s.undoHeads?.[actor]&&x.actor===actor&&!x.undoneAt);
 const bad=reason=>({ok:false,reason,record:r||null});if(!r)return bad('되돌릴 수 있는 직전 작업이 없습니다. 치료 시작·시행 확인·삭제·퇴실은 별도 정정 기능을 사용하세요.');
 if(at-r.at>AGE||at<r.at)return bad('작업 후 10분이 지나 되돌릴 수 없습니다.');
 for(const d of r.deltas){const curr=(s[d.key]||[]).find(x=>x.id===d.id)??null;if(!same(curr,d.after))return bad('대상 기록이 이후 변경됐습니다. 최신 상태를 확인하세요.');}
 if(r.type==='DELETE_QUEUE'){
  const archive=(s.deletionArchive||[]).find(x=>x.id===r.deletionId);if(!archive||archive.restoredAt)return bad('삭제가 이미 복원되었거나 이력이 없습니다.');
  for(const d of r.deltas.filter(x=>x.key==='queue'&&x.before))if(s.queue.some(q=>q.status==='waiting'&&(q.id===d.id||d.before.chart&&q.chart===d.before.chart))||s.visits.some(v=>!v.dischargedAt&&d.before.chart&&v.chart===d.before.chart))return bad('환자가 다시 대기·입실 등록되었습니다.');
 }
 // Even an unrelated prescription addition prevents removing an admission or queue link.
 for(const d of r.deltas.filter(x=>x.key==='visits'&&x.before===null)){
  const vid=d.id,expected=new Set(r.deltas.filter(x=>x.key==='sessions'&&x.after?.visitId===vid).map(x=>x.id));
  if(s.sessions.some(t=>t.visitId===vid&&(!expected.has(t.id)||t.status!=='ready'||t.startedAt!==null)))return bad('입실 후 치료가 추가되거나 시작되어 되돌릴 수 없습니다.');
  if(s.alerts.some(a=>a.visitId===vid))return bad('치료 종료 기록이 있어 입실을 되돌릴 수 없습니다.');
 }
 for(const d of r.deltas.filter(x=>x.key==='patients'&&x.before===null))if(s.visits.some(v=>v.patientId===d.id&&!r.deltas.some(x=>x.key==='visits'&&x.id===v.id&&x.before===null))||s.queue.some(q=>q.chart===d.after.chart&&!r.deltas.some(x=>x.key==='queue'&&x.id===q.id)))return bad('환자에 연결된 다른 기록이 있어 되돌릴 수 없습니다.');
 return {ok:true,record:r,reason:''};
}
function tasks(s,at,route={scope:'all'}){
 const result=[],staffOf=b=>b?.staffId||null,include=id=>route.scope!=='mine'||id===route.staffId||(!id&&route.includeUnassigned!==false),add=x=>{if(include(x.staffId))result.push(x);};
 for(const a of s.alerts.filter(a=>!a.ackAt)){const b=s.beds.find(b=>b.visitId===a.visitId);add({id:'alert:'+a.id,kind:'alert',title:a.therapy+' 종료 확인',bedId:b?.id||null,bedNumber:b?.number||a.bedNumber,staffId:a.staffId||staffOf(b),at:a.at,priority:0});}
 for(const b of s.beds){if(!b.visitId){if(b.readiness==='cleaning')add({id:'clean:'+b.id,kind:'clean',title:'베드 정리 확인',bedId:b.id,bedNumber:b.number,staffId:staffOf(b),at:b.readinessAt||null,priority:4});continue;}
  const v=s.visits.find(v=>v.id===b.visitId),rows=s.sessions.filter(t=>t.visitId===b.visitId&&!['removed','cancelled'].includes(t.status));
  const ready=rows.filter(t=>t.status==='ready'),paused=rows.filter(t=>t.status==='paused'),running=rows.some(t=>t.status==='running');
  if(ready.length)add({id:'ready:'+b.id,kind:'ready',title:'미시작·미체크 '+ready.length+'개',bedId:b.id,bedNumber:b.number,staffId:staffOf(b),at:Math.min(...ready.map(t=>t.createdAt)),priority:running?3:2});
  if(paused.length)add({id:'paused:'+b.id,kind:'paused',title:'일시정지 '+paused.length+'개 확인',bedId:b.id,bedNumber:b.number,staffId:staffOf(b),at:Math.min(...paused.map(t=>t.startedAt||t.createdAt)),priority:2});
  if(rows.length&&rows.every(t=>['completed','stopped'].includes(t.status))&&!s.alerts.some(a=>a.visitId===b.visitId&&!a.ackAt))add({id:'discharge:'+b.id,kind:'discharge',title:'치료 종료 · 퇴실 확인',bedId:b.id,bedNumber:b.number,staffId:staffOf(b),at:Math.max(...rows.map(t=>t.endedAt||at)),priority:3});
 }
 const free=s.beds.filter(b=>!b.visitId&&(b.readiness||'ready')==='ready').length;
 for(const q of (s.queue||[]).filter(q=>q.status==='waiting'&&!q.away))add({id:'queue:'+q.id,kind:'queue',title:free?'대기 환자 베드 배정':'입실 대기 확인',queueId:q.id,name:q.name,automatic:!!q.automatic,staffId:null,at:q.createdAt,priority:free?1:4});
 const flow=root.PTFlow||(typeof require==='function'?require('./flow-v1933.js'):null);if(flow)for(const t of flow.extraTasks(s,at))add(t);
 return result.sort((a,b)=>a.priority-b.priority||(a.at??Infinity)-(b.at??Infinity)||a.id.localeCompare(b.id));
}
function reception(s,at){
 const beds=s.beds.map(b=>{const rows=s.sessions.filter(t=>t.visitId===b.visitId&&!['removed','cancelled'].includes(t.status)),running=rows.filter(t=>(t.trackingMode||'timer')==='timer'&&t.status==='running');return {id:b.id,label:b.label||b.number+'번 베드',occupied:!!b.visitId,readiness:b.readiness||'ready',pending:s.alerts.some(a=>a.visitId===b.visitId&&!a.ackAt),endAt:running.length?Math.max(...running.map(t=>t.deadlineAt)):null,uncertain:rows.some(t=>['ready','paused'].includes(t.status))};});
 return {waiting:(s.queue||[]).filter(q=>q.status==='waiting'&&!q.away).sort((a,b)=>a.createdAt-b.createdAt),available:beds.filter(b=>!b.occupied&&b.readiness==='ready').length,beds};
}
function validate(s){
 if(s.equipmentUnits!==undefined){fail(Array.isArray(s.equipmentUnits)&&s.equipmentUnits.length<=90,'기기 목록 오류');const ids=new Set(),numbers=new Set();for(const u of s.equipmentUnits){fail(u&&typeof u.id==='string'&&!ids.has(u.id)&&Object.hasOwn(EQUIPMENT,u.kind)&&Number.isInteger(u.number)&&u.number>0&&u.number<=30&&!numbers.has(u.kind+u.number)&&(u.bedId===null||s.beds.some(b=>b.id===u.bedId))&&Number.isFinite(u.movedAt)&&typeof u.movedBy==='string','기기 위치·번호 오류');ids.add(u.id);numbers.add(u.kind+u.number);}}

 if(s.settings.nearEndMinutes!==undefined)fail(Number.isInteger(s.settings.nearEndMinutes)&&s.settings.nearEndMinutes>=0&&s.settings.nearEndMinutes<=15,'종료 임박 설정 오류');
 for(const p of s.patients)if(p.attentionTags!==undefined){fail(Array.isArray(p.attentionTags)&&p.attentionTags.length<=1000,'주의 태그 형식 오류');const ids=new Set(),labels=new Set();let active=0;for(const t of p.attentionTags){if(t.date!==undefined)fail(typeof t.date==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(t.date),'주의사항 날짜 오류');fail(t&&typeof t.id==='string'&&!ids.has(t.id)&&typeof t.label==='string'&&t.label.trim()&&t.label.length<=30&&Number.isFinite(t.at)&&typeof t.actor==='string','주의 태그 기록 오류');ids.add(t.id);if(t.closedAt){fail(Number.isFinite(t.closedAt)&&typeof t.closedBy==='string','태그 해제 이력 오류');}else{fail(!labels.has((t.date||'')+t.label),'주의 태그 중복');labels.add((t.date||'')+t.label);if(!t.date||t.date===day(Date.now()))active++;}}fail(active<=16,'주의 태그 개수 오류');}
 if(s.undoHeads!==undefined)fail(s.undoHeads&&typeof s.undoHeads==='object'&&!Array.isArray(s.undoHeads)&&Object.entries(s.undoHeads).every(([k,v])=>typeof v==='string'&&k.length<=100),'되돌리기 대상 형식 오류');
 if(s.undoRecords!==undefined){fail(Array.isArray(s.undoRecords)&&s.undoRecords.length<=LIMIT,'되돌리기 이력 오류');const ids=new Set();for(const r of s.undoRecords){fail(r&&typeof r.id==='string'&&!ids.has(r.id)&&typeof r.actor==='string'&&LABELS[r.type]&&Number.isFinite(r.at)&&Array.isArray(r.deltas)&&r.deltas.length<=200&&JSON.stringify(r.deltas).length<=250000,'되돌리기 기록 오류');ids.add(r.id);const ds=new Set();for(const d of r.deltas){fail(d&&KEYS.includes(d.key)&&typeof d.id==='string'&&!ds.has(d.key+':'+d.id),'되돌리기 항목 오류');ds.add(d.key+':'+d.id);for(const x of [d.before,d.after])fail(x===null||x&&typeof x==='object'&&!Array.isArray(x)&&x.id===d.id,'되돌리기 원본 오류');}if(r.undoneAt)fail(Number.isFinite(r.undoneAt)&&typeof r.undoneBy==='string','되돌리기 확인 오류');}}
}
const api={blocked,EQUIPMENT,LABELS,KEYS,activeTags,threshold,near,apply,record,undoStatus,tasks,reception,validate};if(typeof module==='object'&&module.exports)module.exports=api;root.PTWorkNext=api;
})(typeof globalThis!=='undefined'?globalThis:this);
