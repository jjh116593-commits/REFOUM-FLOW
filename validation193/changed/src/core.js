/* Shared domain model. No browser or database dependencies. Times are UTC ms;
   reporting dates are Asia/Seoul. The server supplies `now` in connected mode. */
(function(root){
'use strict';
const W=root.PTWorkflow||(typeof require==='function'?require('./workflow-v16.js'):null);
const SV=root.PTServices||(typeof require==='function'?require('./services-v17.js'):null);
const POL=root.PTPolicy||(typeof require==='function'?require('./policy-v19.js'):null);
const SAFE=root.PTSafety||(typeof require==='function'?require('./safety-v1916.js'):null);
const BOOK=root.PTBooking||(typeof require==='function'?require('./booking-v1917.js'):null);
const OPS=root.PTOps||(typeof require==='function'?require('./operations-v1918.js'):null);
const NEXT=root.PTWorkNext||(typeof require==='function'?require('./work-next.js'):null);
const FLOW=root.PTFlow||(typeof require==='function'?require('./flow-v1933.js'):null);
const HUB=root.PTWorkHub||(typeof require==='function'?require('./workhub-v1941.js'):null);
const EFF=root.PTEfficiency||(typeof require==='function'?require('./efficiency-v1971.js'):null);
const MG=root.PTManagement||(typeof require==='function'?require('./operations-management.js'):null);
const APPT=root.PTAppointments||(typeof require==='function'?require('./appointment-import.js'):null);
const VERSION=4; // Explicit service specifications and per-visit Free; never downgrade active records.
const DEFAULT_THERAPIES=[
 ['heat','표층열치료','heat','#ef7046',20],['deep','심층열치료','deep','#eb4e87',15],
 ['laser','재활저출력레이저','laser','#9864df',10],['ion','이온도입치료','ion','#159fca',15],
 ['traction','견인치료','traction','#3d82ee',15],['ifc','간섭파치료','wave','#8e63d8',15],
 ['electric','전기치료','bolt','#20a781',15],['paraffin','파라핀치료','paraffin','#c277ce',15]
].map(([id,name,icon,color,min])=>({id,name,icon,color,seconds:min*60,active:true,defaultMode:id==='heat'?'timer':'check'})).concat(SV.SPECIAL.map(t=>({...t,serviceDefaults:{...t.serviceDefaults}})));
const ICONS=['heat','deep','laser','ion','traction','wave','bolt','paraffin','cold','exercise','manual','shockwave','spray'];
const copy=x=>JSON.parse(JSON.stringify(x));
const uuid=()=>globalThis.crypto?.randomUUID?.() || 'id-'+Date.now().toString(36)+'-'+Math.random().toString(36).slice(2);
function day(ms=Date.now()){return new Date(ms+9*3600000).toISOString().slice(0,10);}
function text(x,max=120){return String(x??'').trim().slice(0,max);}
function bedLabel(b){return b?.label?.trim()||((b?.number??'?')+'번 베드');}

const CARE_AREAS=['therapy','manual'];
function bedArea(b){return b?.areaId==='manual'?'manual':'therapy';}
function areaName(s,id){return id==='frontdesk'?'안내데스크':s.settings?.careAreas?.[id]||(id==='manual'?'도수치료실':'물리치료실');}
function alertBed(s,a){const t=(s.sessions||[]).find(t=>t.id===a.sessionId);const id=a.bedId||t?.bedId||(s.visits||[]).find(v=>v.id===a.visitId)?.bedId;return id?(s.beds||[]).find(b=>b.id===id):(s.beds||[]).find(b=>b.number===a.bedNumber);}
function alertBedLabel(s,a){const b=alertBed(s,a);return b?bedLabel(b):a.bedLabel||((a.bedNumber??'?')+'번 베드');}
function therapyInitial(value){const name=String(value??'').trim();return Array.from(name)[0]||'?';}
function assert(ok,msg){if(!ok)throw new Error(msg);}
function seconds(x){const n=Number(x);assert(Number.isInteger(n)&&n>=1&&n<=14400,'시간은 1초~240분으로 입력하세요.');return n;}

// Existing sessions with no trackingMode are ALWAYS legacy timers. Catalog
// defaults apply only to newly added sessions and never rewrite active history.
const TRACKING_MODES=['timer','check'];
function trackingMode(t){return t?.trackingMode==='check'?'check':'timer';}
function catalogMode(th){return TRACKING_MODES.includes(th?.defaultMode)?th.defaultMode:(['deep','laser','ion','traction','ifc','electric','paraffin'].includes(th?.id)?'check':'timer');}
function checked(t){return trackingMode(t)==='check'&&t.status==='completed'&&Number.isFinite(t.manualCompletedAt)&&typeof t.manualCompletedBy==='string'&&!!t.manualCompletedBy;}
function sessionDay(t){return day(t.startedAt??t.createdAt);}

// Report layout is shared clinic configuration, separate from treatment orders.
const RECORD_KINDS=['date','number','chart','name','start','end','therapy','note','body','staff','status'];
const JOURNAL_ABBREVIATIONS=Object.freeze({manual:'도수',shockwave:'ESWT',spray:'신분',free:'F'});
function defaultRecordTemplate(){
 const fields=[['date','날짜',10],['number','번호',8],['chart','차트번호',14],['name','성함',14],['start','시작',12],['end','종료',12]];
 const therapies=[['heat','표층열'],['laser','레이저'],['deep','심층열'],['ion','이온'],['paraffin','파라핀']];
 return {version:1,groupBy:'patient-day',timeBasis:'visit',mergeDates:true,includeUnmapped:true,noteMode:'concise',useAbbreviations:true,abbreviations:{...JOURNAL_ABBREVIATIONS},doneMark:'O',skipMark:'X',updatedAt:0,
 columns:[...fields.map(([kind,label,width])=>({id:kind,kind,label,width,enabled:true,therapyIds:[]})),...therapies.map(([id,label])=>({id:'therapy-'+id,kind:'therapy',label,width:12,enabled:true,therapyIds:[id]})),{id:'note',kind:'note',label:'기타',width:32,enabled:true,therapyIds:[]}]};
}
function validateRecordTemplate(t,therapies){
 assert(t&&t.version===1,'기록표 양식 형식이 올바르지 않습니다.');
 assert(['patient-day','visit'].includes(t.groupBy)&&['visit','therapy','therapy-discharge','visit-therapy'].includes(t.timeBasis),'기록표 묶음·시각 기준 오류입니다.');
 assert(typeof t.mergeDates==='boolean'&&typeof t.includeUnmapped==='boolean','기록표 옵션 오류입니다.');
 assert(t.noteMode===undefined||['concise','memo','detailed'].includes(t.noteMode),'기타 표시 방식을 확인하세요.');
 assert(t.useAbbreviations===undefined||typeof t.useAbbreviations==='boolean','일지 약어 사용 설정을 확인하세요.');
 if(t.abbreviations!==undefined){assert(t.abbreviations&&typeof t.abbreviations==='object'&&!Array.isArray(t.abbreviations),'일지 약어 형식 오류');for(const key of Object.keys(JOURNAL_ABBREVIATIONS)){const value=t.abbreviations[key];assert(value===undefined||(typeof value==='string'&&value.trim()&&value.length<=12&&!/[\x00-\x1f\x7f]/.test(value)),'일지 약어는 1~12자여야 합니다.');}}
 for(const k of ['doneMark','skipMark'])assert(typeof t[k]==='string'&&t[k].trim().length>0&&t[k].length<=8&&!/[\x00-\x1f\x7f]/.test(t[k]),'O/X 기호는 서로 다른 1~8자 문자열로 입력하세요.');
 assert(t.doneMark.trim()!==t.skipMark.trim(),'완료와 미시행 기호가 같을 수 없습니다.');
 assert(Number.isFinite(t.updatedAt)&&t.updatedAt>=0,'기록표 설정 시각 오류입니다.');
 assert(Array.isArray(t.columns)&&t.columns.length>=1&&t.columns.length<=30,'기록표 열은 1~30개까지 지원합니다.');
 const ids=new Set(),known=new Set((therapies||[]).map(th=>th.id));
 for(const c of t.columns){
  assert(c&&typeof c.id==='string'&&/^[a-zA-Z0-9_-]{1,80}$/.test(c.id)&&!ids.has(c.id),'기록표 열 ID 오류 또는 중복입니다.');ids.add(c.id);
  assert(RECORD_KINDS.includes(c.kind)&&typeof c.label==='string'&&c.label.trim()&&c.label.length<=30&&!/[\x00-\x1f\x7f]/.test(c.label),'열 이름·종류 오류입니다.');
  assert(typeof c.enabled==='boolean'&&Number.isInteger(c.width)&&c.width>=8&&c.width<=50,'열 표시·너비 오류입니다.');
  assert(Array.isArray(c.therapyIds)&&c.therapyIds.length<=40&&new Set(c.therapyIds).size===c.therapyIds.length,'치료 연결 형식 오류입니다.');
  if(c.kind==='therapy')assert(c.therapyIds.length>0&&c.therapyIds.every(id=>typeof id==='string'&&known.has(id)),'치료 열에 실제 치료 항목을 연결하세요.');
  else assert(c.therapyIds.length===0,'일반 열에는 치료를 연결할 수 없습니다.');
 }
 const visible=t.columns.filter(c=>c.enabled);
 assert(visible.length>=1&&visible.some(c=>c.kind==='chart')&&visible.some(c=>c.kind==='name'),'성함·차트번호 열은 하나 이상 표시해야 합니다.');
 return true;
}

function createState(now=Date.now(),demo=false){
 let s={schemaVersion:VERSION,revision:0,settings:{clinicName:'물리치료실',department:'물리치료실',boardTitle:'리포움 플로우',phone:'',address:'',clinicNote:'',timezone:'Asia/Seoul'},
  staff:[],closingChecks:[],templates:[],queue:[],appointments:[],therapies:copy(DEFAULT_THERAPIES),beds:[],patients:[],visits:[],sessions:[],alerts:[],audit:[],updatedAt:now};
 POL.upgrade(s,now,'system');
 for(let i=1;i<=8;i++)s.beds.push({id:'bed-'+i,number:i,x:((i-1)%4)*320,y:Math.floor((i-1)/4)*360,patientId:null,visitId:null,body:'',note:'',staffId:null});
 if(demo){
  const people=[['D001','김민수','우측 어깨'],['D002','이서연','좌측 무릎'],['D003','박지훈','허리'],['D004','최유진','목'],['D005','정태호','좌측 어깨'],['D006','한지민','우측 손목']];
  const types=[['heat','ifc','traction'],['electric','paraffin'],['deep','ion'],['laser','electric'],['heat','laser'],['electric','paraffin']];
  people.forEach(([chart,name,body],i)=>{
   s=reduce(s,{type:'ADMIT',bedId:s.beds[i].id,chart,name,body,therapies:types[i].map(id=>({therapyId:id,trackingMode:'timer'}))},now-600000,'demo');
   let rows=s.sessions.filter(t=>t.bedId===s.beds[i].id);
   rows.forEach((t,j)=>{
    if(i===1)return;
    s=reduce(s,{type:'START',sessionId:t.id},now-(i===5?1300000:210000+j*80000),'demo');
   });
   if(i===4)for(const t of rows)s=reduce(s,{type:'PAUSE',sessionId:t.id},now-30000,'demo');
  });
  s=reduce(s,{type:'TICK'},now,'demo');
  s.alerts.forEach(a=>{a.ackAt=now;a.ackBy='예시';});
  // A previous completed visit makes the history-import workflow testable.
  const p=s.patients[0],v={id:uuid(),patientId:p.id,chart:p.chart,name:p.name,bedId:'bed-1',bedNumber:1,body:'우측 어깨',note:'가상 예시 기록',admittedAt:now-86400000,dischargedAt:now-85000000};
  s.visits.push(v);
  for(const id of ['heat','ifc']){
   const th=s.therapies.find(t=>t.id===id),t=makeSession(v,th,th.seconds,now-86400000,'timer');
   t.status='completed';t.startedAt=t.createdAt;t.endedAt=t.createdAt+th.seconds*1000;t.activeMs=th.seconds*1000;t.remainingMs=0;s.sessions.push(t);
  }
  s.revision=1;s.audit=[];s.updatedAt=now;
 }
 return s;
}
function makeSession(v,th,secs,now,mode=catalogMode(th),details){assert(TRACKING_MODES.includes(mode),'기록 방식을 확인하세요.');return SV.attach({id:uuid(),trackingMode:mode,modeChanges:[],manualChecks:[],manualCompletedAt:null,manualCompletedBy:null,staffId:v.staffId||null,staffName:v.staffName||'',visitId:v.id,patientId:v.patientId,chart:v.chart,name:v.name,bedId:v.bedId,bedNumber:v.bedNumber,body:v.body,note:v.note||'',therapyId:th.id,label:th.name,icon:th.icon,color:th.color,plannedSec:secs,originalPlannedSec:secs,catalogSeconds:th.seconds||secs,timeAdjustments:[],status:'ready',remainingMs:mode==='check'?0:secs*1000,startedAt:null,runStartedAt:null,deadlineAt:null,endedAt:null,activeMs:0,createdAt:now,cycle:1,parentId:null},th,details);}
function remaining(t,now=Date.now()){if(trackingMode(t)==='check')return 0;return t.status==='running'?Math.max(0,t.deadlineAt-now):Math.max(0,t.remainingMs);}
function elapsed(t,now=Date.now()){if(trackingMode(t)==='check')return 0;return t.activeMs+(t.status==='running'?Math.max(0,Math.min(now,t.deadlineAt)-t.runStartedAt):0);}
function finish(t,now,status){if(t.status==='running')t.activeMs+=Math.max(0,Math.min(now,t.deadlineAt)-t.runStartedAt);t.remainingMs=status==='completed'?0:remaining(t,now);t.status=status;t.endedAt=now;t.runStartedAt=null;t.deadlineAt=null;}
function expire(s,now){let changed=false;for(const t of s.sessions){if(trackingMode(t)==='timer'&&t.status==='running'&&t.deadlineAt<=now){const end=t.deadlineAt;finish(t,end,'completed');const id=t.id+':'+t.cycle;if(!s.alerts.some(a=>a.id===id))s.alerts.push({id,sessionId:t.id,visitId:t.visitId,cycle:t.cycle,bedId:t.bedId,originBedId:t.bedId,bedLabel:bedLabel(s.beds.find(b=>b.id===t.bedId)||{number:t.bedNumber}),bedNumber:t.bedNumber,therapy:t.label,at:end,ackAt:null,ackBy:null,staffId:t.staffId||null,staffName:t.staffName||''});changed=true;}}return changed;}
function canRemoveTreatment(t){
 return t.status==='ready'?t.startedAt===null&&t.activeMs===0&&!t.manualCompletedAt:
 trackingMode(t)==='timer'&&['running','paused','stopped'].includes(t.status)&&Number.isFinite(t.startedAt);
}
function appointmentOverlap(a,b){
 if(a.date!==b.date||!a.time||!b.time||a.status==='cancelled'||b.status==='cancelled')return false;
 if(a.bookingStaffId&&b.bookingStaffId&&a.bookingStaffId!==b.bookingStaffId&&a.chart!==b.chart)return false;
 const minute=x=>Number(x.slice(0,2))*60+Number(x.slice(3,5));
 const startA=minute(a.time),startB=minute(b.time);
 return startA<startB+(b.plannedMinutes||10)&&startB<startA+(a.plannedMinutes||10);
}
function reduce(input,c,now=Date.now(),actor='local',privateCopy=copy){
 assert(input&&[1,2,3,VERSION].includes(input.schemaVersion),'지원하지 않는 데이터 형식입니다.');assert(c&&typeof c.type==='string','잘못된 요청입니다.');
 if(!BOOK.due(input,now)&&input.schemaVersion===VERSION&&SV.currentCatalog(input)&&c.type==='TICK'&&['staff','closingChecks','templates','queue','appointments','policyHistory','manualEpisodes'].every(k=>Array.isArray(input[k]))&&input.policySettings&&!input.sessions.some(t=>t.status==='running'&&t.deadlineAt<=now))return input;
 const s=privateCopy(input);s.schemaVersion=VERSION;s.staff??=[];s.closingChecks??=[];s.templates??=[];s.queue??=[];s.appointments??=[];if(input.schemaVersion<4&&s.settings.recordTemplate)s.settings.recordTemplate.mergeDates=true;let changed=SV.upgrade(s);changed=POL.upgrade(s,now,actor)||changed||input.schemaVersion!==VERSION;changed=expire(s,now)||changed;let auditDetail=null;
 const bed=()=>{const b=s.beds.find(b=>b.id===c.bedId);assert(b,'베드가 없습니다.');return b;};
 const session=()=>{const t=s.sessions.find(t=>t.id===c.sessionId);assert(t,'치료 기록이 없습니다.');assert(t.status!=='removed','입력 삭제된 치료입니다. 기록은 보존하며 다시 조작할 수 없습니다.');return t;};
 const guardBed186=id=>assert(!s.queue.some(q=>q.status==='waiting'&&q.admission186?.bedId===id&&!(c.type==='ADMIT'&&q.id===c.queueId)),'사전 지정된 베드입니다. 해당 환자를 입실시키거나 지정을 해제하세요.');
 const activeVisit=b=>{const v=s.visits.find(v=>v.id===b.visitId&&!v.dischargedAt);assert(v,'환자를 먼저 등록하세요.');return v;};
 const commandBefore=NEXT.LABELS[c.type]?privateCopy(s):input;
 switch(c.type){
 case 'WORK_REQUEST_CREATE':case 'WORK_REQUEST_UPDATE':assert(c.expectedRevision===input.revision,'현황이 변경되었습니다. 최신 요청을 확인하세요.');changed=HUB.apply(s,c,now,actor,{uuid});auditDetail={requestId:c.id||s.workRequests.at(-1)?.id,status:c.status||'open'};break;
 case 'SET_CHECK_ESTIMATE':case 'SET_FLOW_SETTINGS':case 'SET_AI_BETA':case 'APPEND_FLOW_NOTE':assert(c.expectedRevision===input.revision,'최신 화면에서 다시 확인하세요.');changed=FLOW.apply(s,c,now,actor);break;
 case 'DESK_CALL_RECORD':case 'DESK_CALL_RESPOND':case 'QUEUE_RESPOND':case 'ACK_VISIBLE_CALLS':changed=FLOW.apply(s,c,now,actor);break;
 case 'SET_EQUIPMENT_COUNTS':case 'MOVE_EQUIPMENT':case 'SET_TODAY_TAGS':case 'SET_PATIENT_TAGS':case 'UNDO_LAST':assert(c.expectedRevision===input.revision,'최신 화면에서 다시 확인하세요.');changed=NEXT.apply(s,c,now,actor,{uuid,validate});break;
 case 'BOOKING_WAIT_SAVE':case 'BOOKING_WAIT_END':case 'BOOKING_WAIT_CLAIM':case 'BOOKING_WAIT_RELEASE':case 'BOOKING_WAIT_CONFIRM':
 case 'RESCHEDULE_APPOINTMENT':case 'ADD_HANDOVER':case 'ACK_HANDOVER':case 'CLOSE_HANDOVER':assert(c.expectedRevision===input.revision,'최신 화면에서 다시 확인하세요.');changed=OPS.apply(s,c,now,actor);break;
 case 'TICK':changed=BOOK.autoQueue(s,now,actor)||changed;break;
 case 'SET_AUTO_APPOINTMENT_QUEUE':case 'IMPORT_PASTED_APPOINTMENTS':case 'RESOLVE_APPOINTMENT_IDENTITY':case 'CANCEL_PENDING_APPOINTMENT':changed=BOOK.apply(s,c,now,actor);break;
 case 'RESTORE_DELETION':auditDetail=SAFE.restore(s,c,now,actor,{elapsed,remaining,day,validate});changed=true;break;
 case 'SET_WAIT_WARNING':{const minutes=Number(c.minutes);assert(Number.isInteger(minutes)&&minutes>=1&&minutes<=240,'대기 지연 기준은 1~240분입니다.');auditDetail={before:s.settings.waitWarningMinutes||20,after:minutes};s.settings.waitWarningMinutes=minutes;changed=true;break;}
 case 'SET_TEMP_AWAY':{
  assert(c.expectedRevision===input.revision,'현황이 바뀌었습니다. 다시 확인하세요.');
  const target=c.queueId?s.queue.find(q=>q.id===c.queueId&&q.status==='waiting'):s.visits.find(v=>v.id===c.visitId&&!v.dischargedAt&&s.beds.some(b=>b.id===c.bedId&&b.visitId===v.id));assert(target,'대기 또는 입실 환자가 변경되었습니다.');
  assert(typeof c.away==='boolean','이탈 여부를 확인하세요.');
  if(c.away){if(c.queueId&&target.away)target.excluded191=Math.max(0,now-target.createdAt-waited191(target,now));assert(['검사','진료','화장실','기타'].includes(c.reason),'이탈 사유를 선택하세요.');const minutes=Number(c.minutes||0);assert(Number.isInteger(minutes)&&minutes>=0&&minutes<=240,'예상 복귀는 0~240분입니다.');target.away={reason:c.reason,note:text(c.note,80),since:now,expectedAt:minutes?now+minutes*60000:null,actor};}
  else{assert(target.away,'이미 복귀한 환자입니다.');if(c.queueId)target.excluded191=Math.max(0,now-target.createdAt-waited191(target,now));target.away=null;target.returnedAt=now;}
  if(c.queueId){delete target.lastCalledAt;delete target.lastCalledBy;delete target.callResponse;}
  auditDetail={queueId:c.queueId||null,visitId:c.visitId||null,away:c.away,reason:c.away?c.reason:null};changed=true;break;
 }
 case 'QUEUE_CALLED':{const q=s.queue.find(x=>x.id===c.queueId&&x.status==='waiting');assert(q&&!q.away,'임시 이탈 중이거나 대기 환자가 변경되었습니다. 복귀 후 호출하세요.');assert(c.targetStation===undefined||['therapy','manual','frontdesk','radiology'].includes(c.targetStation),'호출 구역 오류');q.callStation=c.targetStation||'therapy';q.lastCallSourceStation=['therapy','manual','frontdesk','radiology'].includes(c.sourceStation)?c.sourceStation:'frontdesk';delete q.workReply;q.lastCallTicket=s.settings.numberCalls===true&&q.publicTicketDate===day(now)?q.publicTicket||null:null;delete q.callResponse;q.lastCalledAt=now;q.lastCalledBy=actor;q.callCount=(q.callCount||0)+1;changed=true;break;}


 case 'DELETE_PATIENT':case 'DELETE_VISIT':case 'DELETE_QUEUE':{
  assert(c.expectedRevision===input.revision,'삭제 대상이 변경될 수 있습니다. 최신 화면에서 다시 확인하세요.');
  const reason=text(c.reason,200);assert(reason,'삭제 사유를 입력하세요.');
  const patient=c.type==='DELETE_PATIENT'?s.patients.find(p=>p.id===c.patientId):null;
  const visit=c.type==='DELETE_VISIT'?s.visits.find(v=>v.id===c.visitId&&v.patientId===c.patientId):null;
  const queue=c.type==='DELETE_QUEUE'?s.queue.find(q=>q.id===c.queueId&&q.status==='waiting'):null;
  const target=patient||visit||queue;assert(target,'삭제 대상이 없거나 이미 변경되었습니다.');
  const chart=patient?.chart||(visit?s.patients.find(p=>p.id===visit.patientId)?.chart:queue?.chart);
  assert(c.confirmedChart===chart,'차트번호가 일치하지 않습니다. 삭제 대상을 다시 확인하세요.');if(queue?.identityStatus==='unresolved')assert(c.confirmedName===queue.name,'대기 환자 이름을 다시 확인하세요.');
  const visits=s.visits.filter(v=>patient?v.patientId===patient.id:visit?v.id===visit.id:false),vids=new Set(visits.map(v=>v.id));
  const sessions=s.sessions.filter(t=>vids.has(t.visitId)),sids=new Set(sessions.map(t=>t.id));
  const queues=s.queue.filter(q=>q.id===queue?.id||vids.has(q.visitId)||patient&&q.chart===patient.chart),qids=new Set(queues.map(q=>q.id));
  const editKeys=new Set((s.journalEdits||[]).filter(e=>patient?e.patientId===patient.id:e.visitIds.some(id=>vids.has(id))).map(e=>e.groupBy+'|'+e.key));
  const dates=new Set([...visits.map(v=>day(v.admittedAt)),...sessions.map(t=>sessionDay(t))]);
  const archive={id:uuid(),type:c.type,at:now,actor,reason,patientId:patient?.id||visit?.patientId||null,patients:patient?[copy(patient)]:[],visits:copy(visits),sessions:copy(sessions),queue:copy(queues),alerts:copy(s.alerts.filter(a=>sids.has(a.sessionId))),beds:copy(s.beds.filter(b=>vids.has(b.visitId))),appointments:copy(s.appointments.filter(a=>vids.has(a.visitId)||qids.has(a.queueId)||patient&&a.chart===patient.chart)),journalEdits:copy((s.journalEdits||[]).filter(e=>editKeys.has(e.groupBy+'|'+e.key))),closingChecks:copy(s.closingChecks.filter(x=>dates.has(x.date))),policyHistory:copy((s.policyHistory||[]).filter(x=>patient&&x.patientId===patient.id)),manualEpisodes:copy((s.manualEpisodes||[]).filter(x=>patient&&x.patientId===patient.id))};
  (s.deletionArchive??=[]).push(archive);
  s.visits=s.visits.filter(v=>!vids.has(v.id));s.sessions=s.sessions.filter(t=>!sids.has(t.id));s.alerts=s.alerts.filter(a=>!sids.has(a.sessionId));s.queue=s.queue.filter(q=>!qids.has(q.id));
  s.journalEdits=(s.journalEdits||[]).filter(e=>!editKeys.has(e.groupBy+'|'+e.key));s.closingChecks=s.closingChecks.filter(x=>!dates.has(x.date));
  for(const b of s.beds)if(vids.has(b.visitId))Object.assign(b,{visitId:null,patientId:null,body:'',note:'',readiness:'cleaning',readinessAt:now});
  if(patient){s.patients=s.patients.filter(p=>p.id!==patient.id);s.policyHistory=(s.policyHistory||[]).filter(x=>x.patientId!==patient.id);s.manualEpisodes=(s.manualEpisodes||[]).filter(x=>x.patientId!==patient.id);s.appointments=s.appointments.filter(a=>a.chart!==patient.chart&&!vids.has(a.visitId)&&!qids.has(a.queueId));}
  else for(const a of s.appointments)if(vids.has(a.visitId)||qids.has(a.queueId)){a.status='scheduled';a.visitId=null;a.queueId=null;a.updatedAt=now;a.autoQueueSuppressed=true;}
  auditDetail={deletionId:archive.id,reason,patientId:archive.patientId,visitIds:[...vids],queueIds:[...qids]};changed=true;break;
 }

 case 'ADMIT':{
  const b=bed();guardBed186(b.id);if(c.expectedRevision!==undefined)assert(c.expectedRevision===input.revision,'배정 화면을 다시 열어 최신 상태를 확인하세요.');assert(!b.visitId,'사용 중인 베드입니다. 먼저 퇴실 처리하세요.');assert((b.readiness||'ready')==='ready','정리 완료 또는 사용 가능 처리한 베드만 배정할 수 있습니다.');
  const chart=text(c.chart,40),name=text(c.name,50);assert(chart&&name,'차트번호와 이름을 모두 입력하세요.');
  let p=s.patients.find(p=>p.chart===chart);
  if(c.patientId)assert(p&&p.id===c.patientId,'환자 목록 정보가 변경되었습니다. 같은 환자를 다시 선택하세요.');
  if(p)assert(p.name===name,'같은 차트번호에 다른 이름이 있습니다. 기존 환자 정보를 확인하세요.');
  else {p={id:uuid(),chart,name,createdAt:now};s.patients.push(p);}
  assert(!s.beds.some(other=>other.patientId===p.id),'이 환자는 이미 다른 베드에 등록되어 있습니다.');
  assert(c.queueId||!s.queue.some(q=>q.chart===chart&&q.status==='waiting'),'대기 목록의 베드 배정 버튼으로 입실하세요.');
  if(b.fix34LastDeparture){
   (s.bedTurnovers??=[]).push({bedId:b.id,leftAt:b.fix34LastDeparture,readyAt:b.fix34ReadyAfterDeparture||null,admittedAt:now});
   if(s.bedTurnovers.length>3000)s.bedTurnovers.shift();
   delete b.fix34LastDeparture;delete b.fix34ReadyAfterDeparture;
  }
  const v={id:uuid(),patientId:p.id,chart,name,bedId:b.id,bedNumber:b.number,staffId:b.staffId||null,staffName:staffName(s,b.staffId),body:text(c.body,150),note:text(c.note,500),admittedAt:now,dischargedAt:null};
  if(c.queueId){const q=s.queue.find(q=>q.id===c.queueId&&q.status==='waiting');assert(q&&q.identityStatus!=='unresolved'&&!q.away&&q.chart===chart&&q.name===name,'임시 이탈 중이거나 대기 환자 정보가 변경되었습니다. 복귀 후 배정하세요.');q.status='admitted';q.visitId=v.id;q.admittedAt=now;const linked=s.appointments.find(x=>x.queueId===q.id);if(linked){assert(linked.sheetTreatment?.freeState!=='pending','예약표에서 Free 여부를 먼저 확인하세요.');linked.status='admitted';linked.visitId=v.id;linked.updatedAt=now;}}
  if(c.appointmentId){const a=s.appointments.find(x=>x.id===c.appointmentId);assert(a&&['scheduled','queued','admitted'].includes(a.status)&&a.date===day(now)&&a.chart===chart&&a.name===name,'예약표가 변경되었거나 오늘 예약이 아닙니다. 다시 확인하세요.');assert(a.sheetTreatment?.freeState!=='pending','예약표에서 Free 여부를 먼저 확인하세요.');assert(a.status==='scheduled'||a.queueId===c.queueId||a.visitId===v.id,'예약에서 대기 배정 정보를 다시 확인하세요.');a.status='admitted';a.visitId=v.id;a.updatedAt=now;}
  if(c.isFree===true)SV.setFree(v,true,text(c.freeReason,200)||'입실 시 원장님 처방에 따른 Free 확인',actor,now);
  s.visits.push(v);Object.assign(b,{patientId:p.id,visitId:v.id,body:v.body,note:v.note});
  if(c.therapies!==undefined){assert(Array.isArray(c.therapies)&&c.therapies.length<=20&&new Set(c.therapies.map(x=>x.therapyId)).size===c.therapies.length,'치료는 중복 없이 20개까지 선택하세요.');assert(c.therapies.every(x=>s.therapies.some(t=>t.id===x.therapyId&&t.active)),'치료 설정이 변경되었습니다.');}
  for(const item of (Array.isArray(c.therapies)?c.therapies:[]).slice(0,20)){
   const th=s.therapies.find(t=>t.id===item.therapyId&&t.active);if(!th)continue;
   s.sessions.push(makeSession(v,th,item.seconds?seconds(item.seconds):th.seconds,now,item.trackingMode??catalogMode(th),item.serviceDetails));
  }
  changed=true;break;
 }
 case 'SET_CHARTING_MEMO':{
  const v=s.visits.find(x=>x.id===c.visitId);assert(v&&v.patientId===c.patientId,'방문 환자를 확인하세요.');assert(typeof c.memo==='string'&&c.memo.length<=10000,'차팅 메모는 10000자까지 입력하세요.');assert((v.chartingMemo||'')===c.expectedMemo,'다른 화면에서 차팅 메모가 바뀌었습니다. 새로 조회하세요.');if((v.chartingMemo||'')===c.memo)break;
  auditDetail={visitId:v.id,before:v.chartingMemo||'',after:c.memo};v.chartingMemo=c.memo;changed=true;break;
 }
 case 'SET_VISIT_NOTES':case 'SET_BED_NOTES':{
  if(c.type==='SET_BED_NOTES')assert(c.expectedRevision===input.revision,'다른 직원이 내용을 변경했습니다. 메모를 다시 열어 확인하세요.');
  const b=c.type==='SET_BED_NOTES'?bed():s.beds.find(x=>x.visitId===c.visitId),v=c.type==='SET_BED_NOTES'?activeVisit(b):s.visits.find(x=>x.id===c.visitId),p=s.patients.find(p=>p.id===c.patientId);
  assert(p&&v&&(!b||b.patientId===p.id)&&v.patientId===p.id&&v.id===c.visitId,'환자가 변경되었습니다. 메모를 다시 열어주세요.');
  assert(typeof c.patientMemo==='string'&&c.patientMemo.length<=1000&&typeof c.visitNote==='string'&&c.visitNote.length<=500,'특이사항은 1000자, 방문 메모는 500자까지 입력하세요.');
  if(c.type==='SET_VISIT_NOTES')assert(c.expectedPatientMemo===(p.clinicalMemo||'')&&c.expectedVisitNote===(v.note||'')&&c.expectedChanges===(p.memoChanges||[]).length,'다른 직원이 메모를 수정했습니다. 입력 내용은 유지됩니다. 최신 기록을 다시 열어 비교하세요.');
  const before={patientMemo:p.clinicalMemo||'',visitNote:v.note||''},after={patientMemo:c.patientMemo.trim(),visitNote:c.visitNote.trim()};
  if(before.patientMemo===after.patientMemo&&before.visitNote===after.visitNote)break;
  assert((p.memoChanges||[]).length<10000,'메모 변경 이력 한도에 도달했습니다. 관리자에게 문의하세요.');
  const entry={at:now,actor,visitId:v.id,before,after};(p.memoChanges??=[]).push(entry);p.clinicalMemo=after.patientMemo;
  if(b)b.note=after.visitNote;v.note=after.visitNote;for(const t of s.sessions.filter(t=>t.visitId===v.id&&t.status==='ready'))t.note=after.visitNote;
  auditDetail={patientId:p.id,...entry};changed=true;break;
 }
 case 'BODY':{
  const b=bed(),v=activeVisit(b);assert(!c.visitId||c.visitId===v.id,'환자가 변경되었습니다. 다시 확인하세요.');
  b.body=text(c.body,150);b.note=text(c.note,500);v.body=b.body;v.note=b.note;
  for(const t of s.sessions.filter(t=>t.visitId===v.id&&t.status==='ready')){t.body=v.body;t.note=v.note;}
  changed=true;break;
 }
 case 'ADD_SESSION':{
  const v=activeVisit(bed()),batch=c.therapyIds!==undefined;
  if(batch){
   assert(c.visitId===v.id&&c.expectedRevision===input.revision,'환자 또는 현황이 변경되었습니다. 치료 추가 화면을 다시 여세요.');
   assert(Array.isArray(c.therapyIds)&&c.therapyIds.length>=1&&c.therapyIds.length<=40&&new Set(c.therapyIds).size===c.therapyIds.length,'추가할 치료를 다시 선택하세요.');
  }
  const ids=batch?c.therapyIds:[c.therapyId];
  const catalog=ids.map(id=>s.therapies.find(t=>t.id===id&&t.active));
  assert(catalog.every(Boolean),'사용 가능한 치료 항목이 없습니다.');
  assert(s.sessions.filter(t=>t.visitId===v.id&&t.status!=='removed').length+catalog.length<=40,'한 방문에는 최대 40개 치료까지 추가할 수 있습니다.');
  for(const th of catalog)s.sessions.push(batch?makeSession(v,th,th.seconds,now,catalogMode(th)):makeSession(v,th,c.seconds?seconds(c.seconds):th.seconds,now,c.trackingMode??catalogMode(th),c.serviceDetails));
  changed=true;break;
 }

 case 'SET_SERVICE_DEFAULTS':{
  const th=s.therapies.find(x=>x.id===c.therapyId&&x.active);assert(th&&SV.kind(th),'세부값 치료를 선택하세요.');
  const d=SV.normalize(SV.kind(th),c.values);auditDetail={before:SV.defaults(th),after:d};th.serviceDefaults=d;if(d.durationMinutes!==null)th.seconds=d.durationMinutes*60;changed=true;break;
 }
 case 'SET_SERVICE_DETAILS':{
  const t=session();assert(c.visitId===t.visitId&&s.visits.some(v=>v.id===t.visitId&&!v.dischargedAt),'입실 중인 해당 방문에서 세부값을 수정하세요.');
  if(SV.setDetails(t,c.values,c.reason,actor,now)){auditDetail=t.serviceChanges.at(-1);changed=true;}break;
 }
 case 'SET_SESSION_FREE':{
  const t=session(),v=s.visits.find(v=>v.id===t.visitId);
  assert(v&&c.visitId===v.id&&c.patientId===v.patientId,'환자와 치료 기록을 다시 확인하세요.');
  assert(!v.isFree,'전체 Free 방문에서는 개별 Free를 변경할 수 없습니다. 전체 Free를 먼저 해제하세요.');
  assert(t.status!=='removed','삭제된 치료는 변경할 수 없습니다.');
  if(SV.setSessionFree(t,c.isFree,c.reason,actor,now)){auditDetail=t.freeChanges.at(-1);changed=true;}break;
 }
 case 'SET_VISIT_FREE':{
  const v=s.visits.find(x=>x.id===c.visitId&&x.patientId===c.patientId);assert(v,'Free를 적용할 방문을 다시 확인하세요.');
  assert(day(v.admittedAt)<=day(now),'방문 날짜를 확인하세요.');
  if(SV.setFree(v,c.isFree,c.reason,actor,now)){auditDetail=v.freeChanges.at(-1);changed=true;}break;
 }
 case 'REMOVE_SESSION':{
  const t=session(),v=s.visits.find(v=>v.id===t.visitId&&!v.dischargedAt);
  assert(c.visitId===t.visitId&&v,'현재 입실한 방문의 치료만 입력 삭제할 수 있습니다.');
  assert(day(v.admittedAt)===day(now),'오늘 입실한 환자의 치료만 삭제할 수 있습니다. 과거 기록은 정정 메모를 남기세요.');
  assert(canRemoveTreatment(t),'삭제할 수 없는 치료입니다. 완료된 치료는 기록 정정을 사용하세요.');
  const reason=text(c.reason,200);assert(reason,'잘못 추가한 항목의 삭제 사유를 입력하세요.');
  const previousStatus=t.status;
  if(previousStatus!=='ready'){
   assert(c.expectedRevision===input.revision&&c.expectedStatus===previousStatus,'치료 상태가 바뀌었습니다. 최신 내용을 확인하세요.');
   assert(c.confirmed===true,'실제 장비와 환자 상태를 확인하세요.');
   if(previousStatus!=='stopped')finish(t,now,'stopped');
   for(const alert of s.alerts.filter(a=>a.sessionId===t.id&&!a.ackAt)){alert.ackAt=now;alert.ackBy=actor;}
  }
  t.removal={at:now,actor,reason,previousStatus};t.status='removed';
  auditDetail={...t.removal,label:t.label,visitId:t.visitId};changed=true;break;
 }
 case 'EDIT_REGISTER_ROW':{
  const J=root.PTJournal||(typeof require==='function'?require('./journal.js'):null);assert(J,'기록표 모듈을 불러오지 못했습니다.');
  assert(validDate(c.date)&&c.date<=day(now),'오늘 또는 과거 기록 날짜를 선택하세요.');
  const raw=J.build(s,c.date,c.date,now,{ignoreEdits:true,privacy:false});
  const entry=W.saveCorrection(s,c,now,actor,raw);(s.journalEdits??=[]).push(entry);
  auditDetail={editId:entry.id,key:entry.key,reason:entry.reason};changed=true;break;
 }
 case 'SET_SESSION_MODE':{
  const t=session();assert(c.visitId===t.visitId&&s.visits.some(v=>v.id===t.visitId&&!v.dischargedAt),'환자·방문이 변경되었거나 퇴실했습니다.');
  assert(TRACKING_MODES.includes(c.mode),'타이머 또는 시행 체크 방식을 선택하세요.');
  assert(c.expectedMode===undefined||c.expectedMode===trackingMode(t),'기록 방식이 변경되었습니다. 최신 항목을 다시 확인하세요.');
  assert(t.status==='ready'&&t.startedAt===null&&t.activeMs===0&&!t.manualCompletedAt,'이미 시작·완료한 치료의 방식은 바꿀 수 없습니다. 진행 기록을 보존하고 새 치료를 추가하세요.');
  if(trackingMode(t)===c.mode)break;
  const entry={at:now,actor,from:trackingMode(t),to:c.mode};(t.modeChanges??=[]).push(entry);
  t.trackingMode=c.mode;t.remainingMs=c.mode==='check'?0:t.plannedSec*1000;t.runStartedAt=null;t.deadlineAt=null;
  auditDetail=entry;changed=true;break;
 }
 case 'MARK_PERFORMED':{
  const t=session();assert(c.visitId===t.visitId&&s.visits.some(v=>v.id===t.visitId&&!v.dischargedAt),'환자·방문이 변경되었거나 퇴실했습니다.');
  assert(trackingMode(t)==='check','시행 체크 모드에서만 체크할 수 있습니다.');
  if(checked(t))break; // Explicit SET, never a blind toggle: duplicate clicks do not undo.
  assert(t.status==='ready','이미 처리된 치료입니다. 최신 상태를 확인하세요.');
  assert(c.expectedChecks===undefined||c.expectedChecks===(t.manualChecks?.length||0),'체크 기록이 변경되었습니다. 최신 항목을 다시 확인하세요.');
  SV.assertReady(t);const entry={action:'complete',at:now,actor};(t.manualChecks??=[]).push(entry);
  Object.assign(t,{status:'completed',manualCompletedAt:now,manualCompletedBy:actor,remainingMs:0,activeMs:0,startedAt:null,endedAt:null,runStartedAt:null,deadlineAt:null});
  // A checked timestamp is not a measured treatment start/end or an alarm ACK.
  auditDetail=entry;changed=true;break;
 }
 case 'UNDO_PERFORMED':{
  const t=session();assert(c.visitId===t.visitId&&s.visits.some(v=>v.id===t.visitId&&!v.dischargedAt),'이미 퇴실했거나 방문이 변경되었습니다. 종료 기록은 그대로 보존합니다.');
  assert(checked(t),'시행 체크 완료 항목만 정정할 수 있습니다.');
  assert(c.expectedChecks===undefined||c.expectedChecks===(t.manualChecks?.length||0),'체크 기록이 변경되었습니다. 정정 창을 다시 여세요.');
  const reason=text(c.reason,200);assert(reason,'체크 취소·정정 사유를 입력하세요.');
  const entry={action:'undo',at:now,actor,reason,previousAt:t.manualCompletedAt,previousBy:t.manualCompletedBy};(t.manualChecks??=[]).push(entry);
  Object.assign(t,{status:'ready',manualCompletedAt:null,manualCompletedBy:null,endedAt:null,remainingMs:0,activeMs:0,startedAt:null,runStartedAt:null,deadlineAt:null});
  auditDetail=entry;changed=true;break;
 }
 case 'SET_TIME':{
  const t=session();SV.blockIndependentTime(t);assert(trackingMode(t)==='timer','시간 변경은 타이머 모드에서 가능합니다.');assert(c.expectedStatus===undefined||(t.status===c.expectedStatus&&t.plannedSec===c.expectedPlanned&&(t.timeAdjustments?.length||0)===c.expectedChanges),'다른 기기에서 치료 설정을 변경했습니다. 시간 창을 다시 열어주세요.');assert(t.status==='ready','시작한 치료는 환자별 시간 변경 메뉴를 사용하세요.');
  const target=seconds(c.seconds),before={plannedSec:t.plannedSec,remainingMs:t.remainingMs,status:t.status,deadlineAt:t.deadlineAt};
  if(target!==t.plannedSec){t.originalPlannedSec??=t.plannedSec;t.plannedSec=target;t.remainingMs=target*1000;
   const entry={at:now,actor,basis:'total',requestedSec:target,reason:text(c.reason,200)||'환자별 시작 전 시간 설정',before,after:{plannedSec:target,remainingMs:t.remainingMs,status:t.status,deadlineAt:null}};
   (t.timeAdjustments??=[]).push(entry);auditDetail=entry;changed=true;}break;
 }
 case 'ADJUST_TIME':{
  const t=session();SV.blockIndependentTime(t);assert(trackingMode(t)==='timer','시간 변경은 타이머 모드에서 가능합니다.');assert(c.expectedStatus===undefined||(t.status===c.expectedStatus&&t.plannedSec===c.expectedPlanned&&(t.timeAdjustments?.length||0)===c.expectedChanges),'다른 기기에서 치료 설정을 변경했습니다. 시간 창을 다시 열어주세요.');assert(['running','paused'].includes(t.status),'이미 종료되었거나 미시작 상태입니다. 최신 치료 상태를 다시 확인하세요.');
  assert(s.visits.some(v=>v.id===t.visitId&&!v.dischargedAt),'이미 퇴실한 방문입니다.');
  assert(['total','remaining'].includes(c.basis),'총 시간 또는 남은 시간을 선택하세요.');
  const reason=text(c.reason,200);assert(reason,'시간 변경 사유를 입력하세요.');
  const target=seconds(c.seconds),used=elapsed(t,now),left=c.basis==='remaining'?target*1000:target*1000-used;
  assert(left>0,'총 시간이 이미 진행한 시간보다 짧습니다. 중도종료 버튼을 사용하거나 남은 시간을 설정하세요.');
  const planned=c.basis==='total'?target:Math.ceil((used+left)/1000);seconds(planned);
  const before={plannedSec:t.plannedSec,remainingMs:remaining(t,now),status:t.status,deadlineAt:t.deadlineAt};
  t.originalPlannedSec??=t.plannedSec;t.plannedSec=planned;t.activeMs=used;t.remainingMs=left;
  if(t.status==='running'){t.runStartedAt=now;t.deadlineAt=now+left;}
  const entry={at:now,actor,basis:c.basis,requestedSec:target,reason,before,after:{plannedSec:planned,remainingMs:left,status:t.status,deadlineAt:t.deadlineAt}};
  (t.timeAdjustments??=[]).push(entry);auditDetail=entry;changed=true;break;
 }
 case 'UNDO_START191':{
  const t=session();
  assert(c.visitId===t.visitId&&s.beds.some(b=>b.visitId===t.visitId&&b.id===c.bedId)&&canUndoStart191(t,actor,now)&&t.runStartedAt===c.startedAt,'처음 시작한 본인이 30초 안에만 정정할 수 있습니다. 환자와 타이머를 다시 확인하세요.');
  const reason=text(c.reason,200);assert(reason,'정정 사유를 입력하세요.');
  auditDetail={reason,startedAt:t.runStartedAt,therapy:t.label};
  t.status='ready';t.startedAt=null;t.runStartedAt=null;t.deadlineAt=null;delete t.start191;changed=true;break;
 }
 case 'START':{
  const t=session();SV.assertReady(t);assert(trackingMode(t)==='timer','이 항목은 시행 체크입니다. 치료 후 / 체크를 누르거나 시작 전에 타이머로 전환하세요.');assert(['ready','paused'].includes(t.status),'시작할 수 없는 치료 상태입니다.');assert(s.visits.some(v=>v.id===t.visitId&&!v.dischargedAt),'이미 퇴실한 방문입니다.');
  if(t.status==='ready'&&t.startedAt===null)t.start191={actor,at:now,deadline:now+t.remainingMs};else delete t.start191;
  t.status='running';if(t.startedAt===null)t.startedAt=now;t.runStartedAt=now;t.deadlineAt=now+t.remainingMs;changed=true;break;
 }
 case 'START_ALL':{
  const v=activeVisit(bed());const targets=s.sessions.filter(t=>t.visitId===v.id&&trackingMode(t)==='timer'&&['ready','paused'].includes(t.status));
  if(c.selected191!==undefined){
   assert(!v.away&&c.visitId===v.id&&Array.isArray(c.selected191)&&c.selected191.length&&new Set(c.selected191).size===c.selected191.length&&c.selected191.every(id=>targets.some(t=>t.id===id)),'선택한 환자와 치료 상태를 다시 확인하세요.');
  }
  for(const t of targets){if(c.selected191&&!c.selected191.includes(t.id))continue;SV.assertReady(t);
   if(t.status==='ready'&&t.startedAt===null)t.start191={actor,at:now,deadline:now+t.remainingMs};else delete t.start191;t.status='running';if(t.startedAt===null)t.startedAt=now;t.runStartedAt=now;t.deadlineAt=now+t.remainingMs;changed=true;}break;
 }
 case 'PAUSE':{const t=session();delete t.start191;assert(t.status==='running','진행 중인 치료만 일시정지할 수 있습니다.');const left=remaining(t,now);t.activeMs+=Math.max(0,now-t.runStartedAt);t.remainingMs=left;t.runStartedAt=null;t.deadlineAt=null;t.status='paused';changed=true;break;}
 case 'STOP':{const t=session();assert(text(c.reason,200),'중도종료·미시행 사유를 입력하세요.');t.stopReason=text(c.reason,200);if(t.status==='ready')t.skipReason=t.stopReason;assert(['running','paused','ready'].includes(t.status),'이미 종료된 치료입니다.');finish(t,now,t.startedAt===null?'cancelled':'stopped');changed=true;break;}
 case 'EXTEND':{
  const old=session();SV.blockIndependentTime(old);assert(trackingMode(old)==='timer','시행 체크에는 타이머 연장이 없습니다. 필요하면 새 치료를 추가하세요.');assert(['completed','stopped'].includes(old.status),'종료된 치료만 추가 치료로 연장할 수 있습니다.');
  const v=s.visits.find(v=>v.id===old.visitId&&!v.dischargedAt);assert(v,'퇴실한 환자에게는 새 방문을 등록하세요.');
  const t=makeSession({...v,body:old.body},{id:old.therapyId,name:old.label,icon:old.icon,color:old.color,serviceKind:SV.kind(old),serviceDefaults:old.serviceDetails},seconds(c.seconds),now,'timer');t.parentId=old.id;t.status='running';t.startedAt=now;t.runStartedAt=now;t.deadlineAt=now+t.remainingMs;s.sessions.push(t);
  for(const a of s.alerts.filter(a=>a.sessionId===old.id&&!a.ackAt)){a.ackAt=now;a.ackBy=actor;}changed=true;break;
 }
 case 'ACK':{const a=s.alerts.find(a=>a.id===c.alertId);assert(a,'알림이 없습니다.');if(!a.ackAt){a.ackAt=now;a.ackBy=actor;changed=true;}break;}
 case 'ACK_ALL':for(const a of s.alerts.filter(a=>!a.ackAt)){a.ackAt=now;a.ackBy=actor;changed=true;}break;
 case 'DISCHARGE':{
  const b=bed(),v=activeVisit(b);assert(!c.visitId||c.visitId===v.id,'방문이 변경되었습니다.');
  const reason=text(c.reason,200),force=c.force===true,active=s.sessions.filter(t=>t.visitId===v.id&&['running','paused'].includes(t.status)),alarms=s.alerts.filter(a=>a.visitId===v.id&&!a.ackAt),omitted=s.sessions.filter(t=>t.visitId===v.id&&t.status==='ready');
  if(force){
   assert(c.expectedRevision===input.revision&&c.visitId===v.id,'현황이 변경되었습니다. 환자와 치료를 다시 확인하세요.');
   assert(c.confirmed===true&&reason,'강제 퇴실은 실제 환자·장비 확인과 사유가 필요합니다.');
   v.forcedDischarge={at:now,actor,reason,sessions:[...active,...omitted].map(t=>({id:t.id,status:t.status,remainingMs:remaining(t,now),deadlineAt:t.deadlineAt})),alertIds:alarms.map(a=>a.id)};
   for(const t of active){t.stopReason='강제 퇴실: '+reason;finish(t,now,'stopped');}
   auditDetail={forced:true,visitId:v.id,reason,active:active.map(t=>t.id),unconfirmed:alarms.map(a=>a.id),unchecked:omitted.map(t=>t.id)};
  }else{
   assert(!active.length,'진행·일시정지 치료를 먼저 종료하거나 사유를 남기고 강제 퇴실하세요.');
   assert(!alarms.length,'종료 알림을 먼저 확인하거나 사유를 남기고 강제 퇴실하세요.');
   assert(!omitted.length||reason,'미시행 치료가 남아 있습니다. 사유를 기록한 후 퇴실하세요.');
  }
  for(const t of omitted){t.skipReason=force?'강제 퇴실 · 시행 여부 미확인: '+reason:reason;t.stopReason=t.skipReason;finish(t,now,'cancelled');}
  v.dischargeNote=reason;v.dischargeReviewedAt=now;v.dischargeReviewedBy=actor;
  for(const a of alarms){a.ackAt=now;a.ackBy=actor;if(force)a.forcedDischarge=true;}
  v.dischargedAt=now;b.fix34LastDeparture=now;delete b.fix34ReadyAfterDeparture;Object.assign(b,{visitId:null,patientId:null,body:'',note:'',readiness:'cleaning',readinessAt:now});changed=true;break;
 }
 case 'SET_CARE_AREAS':{
  assert(c.expectedRevision===input.revision,'설정이 변경되었습니다. 다시 열어 확인하세요.');
  const names={};for(const id of CARE_AREAS){const n=String(c.names?.[id]||'').trim();assert(n&&n.length<=24&&!/[\x00-\x1f\x7f<>]/.test(n),'구역 이름은 24자 이내로 입력하세요.');names[id]=n;}
  assert(names.therapy!==names.manual&&!Object.values(names).includes('안내데스크'),'구역 이름은 서로 다르게 입력하세요.');
  assert(Array.isArray(c.beds)&&c.beds.length===s.beds.length&&new Set(c.beds.map(b=>b.id)).size===s.beds.length,'베드 목록이 변경되었습니다.');
  for(const row of c.beds){const b=s.beds.find(b=>b.id===row.id);assert(b&&CARE_AREAS.includes(row.areaId),'베드 구역을 확인하세요.');b.areaId=row.areaId;}
  s.settings.careAreas=names;changed=true;break;
 }
 case 'ADD_BED':{
  assert(c.areaId===undefined||CARE_AREAS.includes(c.areaId),'베드 구역을 확인하세요.');
  assert(s.beds.length<40,'이 버전은 최대 40개 베드를 지원합니다.');let n=1;while(s.beds.some(b=>b.number===n))n++;
  let label='';if(c.areaId==='manual'){let k=1;while(s.beds.some(b=>bedLabel(b)==='도수 '+k))k++;label='도수 '+k;}
  s.beds.push({id:uuid(),areaId:c.areaId||'therapy',...(label?{label}:{}),number:n,x:((n-1)%4)*320,y:Math.floor((n-1)/4)*360,visitId:null,patientId:null,body:'',note:''});changed=true;break;
 }
 case 'RENAME_BED':{
  const b=bed(),previous=b.label||'',label=String(c.label??'').trim();
  assert(c.expectedLabel===undefined||c.expectedLabel===previous,'다른 기기에서 베드 이름이 변경됐습니다. 다시 확인하세요.');
  assert(label.length<=24&&!/[\x00-\x1f\x7f]/.test(label),'베드 이름은 줄바꿈 없이 24자 이내로 입력하세요.');
  const shown=label||(b.number+'번 베드');
  assert(!s.beds.some(other=>other.id!==b.id&&bedLabel(other).toLocaleLowerCase('ko-KR')===shown.toLocaleLowerCase('ko-KR')),'다른 베드와 이름이 중복됩니다.');
  if(previous===label)break;
  if(label)b.label=label;else delete b.label;
  auditDetail={number:b.number,before:previous||b.number+'번 베드',after:shown};changed=true;break;
 }
 case 'REMOVE_BED':{const b=bed();guardBed186(b.id);assert(!(s.equipmentUnits||[]).some(u=>u.bedId===b.id),'기기를 먼저 대기공간으로 반환하세요.');assert(s.beds.length>1,'베드는 최소 1개 필요합니다.');assert(!b.visitId&&!b.patientId,'환자가 있는 베드는 삭제할 수 없습니다.');assert(!s.sessions.some(t=>t.bedId===b.id&&['ready','running','paused'].includes(t.status)),'미종료 치료가 있는 베드는 삭제할 수 없습니다.');s.beds=s.beds.filter(x=>x.id!==b.id);changed=true;break;}
 case 'MOVE_BED':{const b=bed();const x=Number(c.x),y=Number(c.y);assert(Number.isFinite(x)&&Number.isFinite(y),'잘못된 위치입니다.');b.x=Math.max(0,Math.min(5000,Math.round(x/10)*10));b.y=Math.max(0,Math.min(5000,Math.round(y/10)*10));changed=true;break;}
 case 'REORDER_BEDS':{
  assert(Array.isArray(c.bedIds)&&c.bedIds.length===s.beds.length,'모든 베드의 순서를 다시 확인하세요.');
  const ids=c.bedIds,known=new Set(s.beds.map(b=>b.id));
  assert(new Set(ids).size===ids.length&&ids.every(id=>typeof id==='string'&&known.has(id)),'중복되거나 없는 베드가 포함되었습니다.');
  const byId=new Map(s.beds.map(b=>[b.id,b]));
  ids.forEach((id,i)=>{const b=byId.get(id);b.x=(i%4)*320;b.y=Math.floor(i/4)*360;});
  auditDetail={order:[...ids]};changed=true;break;
 }
 case 'RESET_LAYOUT':s.beds.forEach((b,i)=>{b.x=(i%4)*320;b.y=Math.floor(i/4)*360;});changed=true;break;
 case 'SAVE_THERAPY':{
  const name=text(c.name,50);assert(name,'치료 이름을 입력하세요.');assert(ICONS.includes(c.icon),'아이콘을 선택하세요.');assert(/^#[0-9a-f]{6}$/i.test(c.color),'색상 형식이 잘못되었습니다.');
  const previous=s.therapies.find(t=>t.id===c.therapyId);const mode=c.defaultMode??catalogMode(previous);assert(TRACKING_MODES.includes(mode),'기본 기록 방식을 선택하세요.');
  const v={name,icon:c.icon,color:c.color,seconds:seconds(c.seconds),active:true,defaultMode:mode};
  if(c.visual!==undefined)v.visual=therapyVisual(c.visual);
  if(SV.kind(previous)==='manual')assert(v.seconds===1800,'도수치료는 30분 고정입니다.');
  if(SV.kind(previous)==='spray'&&previous.serviceDefaults?.durationMinutes)assert(v.seconds===previous.serviceDefaults.durationMinutes*60,'신장분사 기본 시간은 비용·시간 기본값 메뉴에서 변경하세요.');
  if(c.therapyId){const th=s.therapies.find(t=>t.id===c.therapyId);assert(th,'항목이 없습니다.');if(th.name!==name)th.aliases=[...new Set([th.name,...(th.aliases||[])])].slice(0,20);Object.assign(th,v);}
  else {assert(s.therapies.filter(t=>t.active).length<40,'최대 40개 항목까지 설정 가능합니다.');s.therapies.push({id:uuid(),...v});}changed=true;break;
 }
 case 'SET_QUICK_THERAPIES':{
  assert(Array.isArray(c.therapyIds)&&c.therapyIds.length>=1&&c.therapyIds.length<=8,'바로 추가할 치료는 1~8개를 선택하세요.');
  assert(new Set(c.therapyIds).size===c.therapyIds.length&&c.therapyIds.every(id=>s.therapies.some(t=>t.id===id&&t.active)),'즐겨찾기에 중복되거나 사용 중지된 치료가 포함됐습니다.');
  const before=s.settings.quickTherapyIds||null;s.settings.quickTherapyIds=[...c.therapyIds];auditDetail={before,after:[...c.therapyIds]};changed=true;break;
 }
 case 'ARCHIVE_THERAPY':{const th=s.therapies.find(t=>t.id===c.therapyId);assert(th,'항목이 없습니다.');th.active=false;changed=true;break;}

 case 'FIX34_THERAPY_ALIASES':{
  const therapy=s.therapies.find(t=>t.id===c.therapyId);
  assert(therapy&&Array.isArray(c.aliases)&&c.aliases.length<=20&&c.aliases.every(x=>typeof x==='string'&&x.trim()&&x.length<=50),'약칭은 20개, 각 50자 이내로 입력하세요.');
  therapy.aliases=[...new Set(c.aliases.map(x=>text(x,50)))];changed=true;break;
 }
 case 'FIX34_NUMBER_CALLS':{assert(typeof c.enabled==='boolean','호출 옵션을 확인하세요.');s.settings.numberCalls=c.enabled;changed=true;break;}
 case 'FIX34_CLEAN_BEDS':{
  assert(c.all===true||Array.isArray(c.ids)&&c.ids.length>0,'정리한 베드를 선택하세요.');
  const beds=s.beds.filter(b=>!b.visitId&&b.readiness==='cleaning'&&(c.all===true||c.ids.includes(b.id)));
  assert(beds.length>0&&(c.all===true||beds.length===new Set(c.ids).size),'베드 상태가 바뀌었습니다. 다시 확인하세요.');
  for(const b of beds){Object.assign(b,{readiness:'ready',readinessNote:'',readinessAt:now});if(b.fix34LastDeparture)b.fix34ReadyAfterDeparture=now;}
  auditDetail={count:beds.length};changed=true;break;
 }
 case 'FIX34_DELAY':{
  assert(Number.isInteger(c.minutes)&&c.minutes>=0&&c.minutes<=180,'0~180분을 입력하세요.');
  s.settings.physioDelayUntil=c.minutes?now+c.minutes*60000:0;
  changed=true;break;
 }
 case 'FIX34_WAIT_REASON':{
  const q=s.queue.find(x=>x.id===c.queueId&&x.status==='waiting');
  assert(q,'대기 목록을 다시 확인하세요.');
  q.waitReason=text(c.reason,80);changed=true;break;
 }
 case 'FIX34_DESK_VISIT':{
  const rows=s.deskVisits??=[];
  if(c.id){const row=rows.find(x=>x.id===c.id&&!x.completedAt);assert(row,'이미 처리되었거나 찾을 수 없는 방문입니다.');row.completedAt=now;}
  else{const p=s.patients.find(x=>x.id===c.patientId),purpose=text(c.purpose,60);
   assert(p&&purpose,'기존 환자와 방문 목적을 선택하세요.');
   assert(!rows.some(x=>x.patientId===p.id&&!x.completedAt),'처리 중인 방문이 있습니다.');
   assert(rows.length<10000,'안내 방문 기록 저장 한도입니다.');
   rows.push({id:uuid(),patientId:p.id,purpose,createdAt:now,completedAt:null});}
  changed=true;break;
 }
 case 'FIX34_SESSION_BODY':{
  const t=session();
  assert(t.visitId===c.visitId&&typeof c.body==='string'&&c.body.length<=150,'치료와 부위를 확인하세요.');
  t.treatmentBody=text(c.body,150);t.body=t.treatmentBody;changed=true;break;
 }
 case 'FIX34_BOOK_MINUTES':{
  const a=s.appointments.find(x=>x.id===c.appointmentId&&x.status!=='cancelled');
  assert(a&&Number.isInteger(c.minutes)&&c.minutes>=0&&c.minutes<=480,'예약과 예정 시간을 확인하세요.');
  a.plannedMinutes=c.minutes||null;changed=true;break;
 }
 case 'FIX34_PURGE_SESSION':{
  const t=session(),v=s.visits.find(x=>x.id===t.visitId);
  assert(v&&t.visitId===c.visitId&&t.patientId===c.patientId&&c.confirmedChart===v.chart,'환자·방문·차트번호를 다시 확인하세요.');
  assert(t.status==='completed'||t.status==='stopped'&&t.startedAt,'시행한 치료만 이 화면에서 삭제할 수 있습니다.');
  assert(c.expectedRevision===input.revision&&c.confirmed===true,'최신 화면에서 삭제 대상을 확인하세요.');
  const journal=root.PTJournal||(typeof require==='function'?require('./journal.js'):null);
  const currentEdits=new Set();
  const groups=journal&&s.journalEdits?.length?journal.build(s,day(v.admittedAt),day(v.admittedAt),now,{ignoreEdits:true}).rows:[];
  for(const g of groups)if(g.visits.some(row=>row.id===v.id)){
   const tpl=journal.template(s);
   const prior=W.latestEdits(s).get(tpl.groupBy+'|'+g.key);
   if(prior&&prior.templateKey===W.templateKey(tpl)&&prior.sourceToken===W.sourceToken(s,g,tpl))currentEdits.add(prior.id);
  }
  s.sessions=s.sessions.filter(x=>x.id!==t.id);
  s.alerts=s.alerts.filter(x=>x.sessionId!==t.id);
  // Affected output overrides must not reintroduce the removed treatment.
  if(s.journalEdits)for(const entry of s.journalEdits){
   if(!entry.visitIds.includes(v.id))continue;
   entry.fields=entry.fields.filter(f=>!['therapy','start','end','status'].includes(f.kind));
  }
  if(s.deletionArchive)for(const entry of s.deletionArchive){
   entry.sessions=entry.sessions.filter(x=>x.id!==t.id);
   entry.alerts=entry.alerts.filter(x=>x.sessionId!==t.id);
  }
  for(const entry of s.prescriptionChanges||[])for(const side of ['before','after'])entry[side].items=entry[side].items.filter(x=>x.id!==t.id);
  if(s.undoRecords)s.undoRecords=s.undoRecords.filter(x=>!x.deltas.some(d=>d.key==='sessions'&&d.id===t.id||d.key==='alerts'&&(d.before?.sessionId===t.id||d.after?.sessionId===t.id)));
  if(s.undoHeads)for(const actor of Object.keys(s.undoHeads))if(!s.undoRecords?.some(x=>x.id===s.undoHeads[actor]))delete s.undoHeads[actor];
  s.audit=s.audit.filter(x=>x.ref!==t.id&&!JSON.stringify(x.detail||null).includes(JSON.stringify(t.id)));
  if(currentEdits.size){
   const report=journal.build(s,day(v.admittedAt),day(v.admittedAt),now,{ignoreEdits:true});
   for(const g of report.rows){
    const edit=W.latestEdits(s).get(report.template.groupBy+'|'+g.key);
    if(edit&&currentEdits.has(edit.id))edit.sourceToken=W.sourceToken(s,g,report.template);
   }
  }
  auditDetail={deletedTreatmentCount:1};changed=true;break;
 }
 case 'FIX34_SWAP_BOOKINGS':{
  const a=s.appointments.find(x=>x.id===c.first),b=s.appointments.find(x=>x.id===c.second);
  assert(a&&b&&a!==b&&a.time&&b.time&&a.status==='scheduled'&&b.status==='scheduled','미접수 예약 두 건을 선택하세요.');
  assert(c.expectedRevision===input.revision,'예약표가 변경되었습니다. 다시 선택하세요.');
  const first={date:a.date,time:a.time},second={date:b.date,time:b.time};
  const movedA={...a,...second},movedB={...b,...first};
  assert(!appointmentOverlap(movedA,movedB)&&!s.appointments.some(x=>x!==a&&x!==b&&(appointmentOverlap(movedA,x)||appointmentOverlap(movedB,x))),'교환 후 기존 예약과 시간이 겹칩니다.');
  Object.assign(a,second,{updatedAt:now});Object.assign(b,first,{updatedAt:now});
  auditDetail={firstId:a.id,secondId:b.id,first,second};changed=true;break;
 }
 case 'SET_BED_READY':{
  const b=bed();assert(!b.visitId,'환자가 없는 베드만 상태를 바꿀 수 있습니다.');
  assert(['ready','cleaning','maintenance'].includes(c.readiness),'베드 상태를 확인하세요.');
  if(c.expectedReadiness!==undefined){assert(!b.patientId&&b.readiness===c.expectedReadiness&&(b.readinessAt??null)===c.expectedReadinessAt,'베드 정리 상태가 변경되었습니다. 다시 확인하세요.');assert(c.expectedReadiness==='cleaning'&&c.readiness==='ready','정리 완료 요청을 확인하세요.');}
  if(c.readiness!=='ready')guardBed186(b.id);
  if(c.readiness==='maintenance')assert(text(c.reason,200),'사용 중지 사유를 입력하세요.');
  if(b.fix34LastDeparture){if(c.readiness==='ready')b.fix34ReadyAfterDeparture=now;else delete b.fix34ReadyAfterDeparture;}b.readiness=c.readiness;b.readinessNote=text(c.reason,200);b.readinessAt=now;changed=true;break;
 }
 case 'SWAP_ACTIVE_BEDS':{
  assert(c.expectedRevision===input.revision,'베드 상태가 변경되었습니다. 다시 선택하세요.');
  const first=bed(),second=s.beds.find(b=>b.id===c.otherBedId);
  assert(second&&first.id!==second.id&&first.visitId===c.visitId&&second.visitId===c.otherVisitId,'두 베드의 환자를 다시 확인하세요.');
  const a=activeVisit(first),b=activeVisit(second);
  const reason=text(c.reason,200);
  assert(c.confirmed===true&&reason,'실제 베드와 기기 연결을 확인하고 사유를 입력하세요.');
  const fields=x=>({visitId:x.visitId,patientId:x.patientId,body:x.body,note:x.note,staffId:x.staffId||null});
  const x=fields(first),y=fields(second);
  for(const [v,from,to] of [[a,first,second],[b,second,first]]){
   const movement={at:now,actor,reason,fromBedId:from.id,fromNumber:from.number,toBedId:to.id,toNumber:to.number};
   (v.movements??=[]).push(movement);v.originalBedId??=v.bedId;v.originalBedNumber??=v.bedNumber;v.bedId=to.id;v.bedNumber=to.number;
   for(const t of s.sessions.filter(t=>t.visitId===v.id&&(['ready','running','paused'].includes(t.status)||s.alerts.some(a=>a.sessionId===t.id&&!a.ackAt)))){
    t.originalBedId??=t.bedId;t.originalBedNumber??=t.bedNumber;(t.movements??=[]).push(movement);t.bedId=to.id;t.bedNumber=to.number;
   }
   for(const alert of s.alerts.filter(row=>row.visitId===v.id&&!row.ackAt))Object.assign(alert,{bedId:to.id,bedNumber:to.number,bedLabel:bedLabel(to)});
  }
  Object.assign(first,y);Object.assign(second,x);
  auditDetail={reason,visitId:a.id,otherVisitId:b.id,otherBedId:second.id};changed=true;break;
 }
 case 'SET_NEXT_VISIT_MEMO':{
  const p=s.patients.find(x=>x.id===c.patientId),v=s.visits.find(x=>x.id===c.visitId&&x.patientId===c.patientId);
  const message=text(c.message,300);assert(p&&v&&message,'환자, 방문 및 메모 내용을 확인하세요.');
  assert((p.nextVisitMemo?.id||null)===(c.expectedMemoId||null),'다른 직원이 다음 방문 메모를 바꿨습니다.');
  p.nextVisitMemo={id:uuid(),visitId:v.id,text:message,at:now,actor};changed=true;break;
 }
 case 'ACK_NEXT_VISIT_MEMO':{
  const p=s.patients.find(x=>x.id===c.patientId),memo=p?.nextVisitMemo;
  assert(memo&&memo.id===c.memoId&&!memo.ackAt,'메모가 이미 확인되거나 변경되었습니다.');
  memo.ackAt=now;memo.ackBy=actor;changed=true;break;
 }
 case 'RESTORE_CANCELLED_QUEUE':{
  const q=s.queue.find(x=>x.id===c.queueId&&x.status==='cancelled');
  assert(q&&day(q.endedAt)===day(now),'오늘 취소한 대기만 복구할 수 있습니다.');
  assert(q.chart&&q.identityStatus!=='unresolved','차트번호를 확인한 대기만 복구할 수 있습니다.');
  const patient=s.patients.find(p=>p.chart===q.chart);assert(!patient||patient.name===q.name,'환자 정보가 바뀌었습니다. 기존 환자를 확인해 다시 접수하세요.');
  assert(!s.queue.some(x=>x.status==='waiting'&&x.chart===q.chart)&&!s.visits.some(v=>v.chart===q.chart&&!v.dischargedAt),'이미 대기 중이거나 입실한 환자입니다.');
  const reason=text(c.reason,200);assert(reason,'복구 사유를 입력하세요.');
  (q.restorations??=[]).push({at:now,actor,reason,cancelledAt:q.endedAt,cancelReason:q.reason||''});
  const appointment=s.appointments.find(a=>a.id===q.appointmentId);
  if(appointment){
   assert(appointment.status==='scheduled'&&!appointment.queueId&&!appointment.visitId&&appointment.chart===q.chart&&appointment.name===q.name&&appointment.date===day(now),'원래 예약이 변경되었거나 취소됐습니다. 예약표에서 확인하세요.');
   appointment.status='queued';appointment.queueId=q.id;appointment.updatedAt=now;delete appointment.autoQueueSuppressed;
  }
  delete q.admission186;q.status='waiting';if(!c.keepArrival)q.createdAt=now;delete q.endedAt;delete q.reason;delete q.lastCalledAt;delete q.lastCalledBy;delete q.callResponse;q.away=null;
  auditDetail={queueId:q.id,reason};changed=true;break;
 }
 case 'CHANGE_PENDING_ORDER':{
  const t=session(),v=s.visits.find(v=>v.id===c.visitId&&v.id===t.visitId&&!v.dischargedAt);
  assert(v&&c.expectedRevision===input.revision&&t.status==='ready'&&t.startedAt===null&&t.activeMs===0,'현재 미시행 치료만 변경할 수 있습니다. 최신 상태를 확인하세요.');
  const th=s.therapies.find(x=>x.active&&x.id===c.therapyId),reason=text(c.reason,200);
  assert(th&&reason&&th.id!==t.therapyId,'다른 치료와 변경 사유를 선택하세요.');
  assert(!s.sessions.some(row=>row.visitId===v.id&&row.therapyId===th.id&&!['removed','cancelled'].includes(row.status)),'이미 등록된 치료입니다.');
  const next=makeSession(v,th,th.seconds,now,catalogMode(th));s.sessions.push(next);
  t.removal={at:now,actor,reason,previousStatus:t.status};t.status='removed';
  auditDetail={visitId:v.id,before:t.id,after:next.id,reason};changed=true;break;
 }
 case 'SET_ACTUAL_CHECK_TIME':{
  const t=session(),v=s.visits.find(v=>v.id===c.visitId&&v.id===t.visitId);
  assert(v&&checked(t)&&t.manualCompletedAt===c.expectedCheckAt,'수동 시행 확인이 변경되었습니다. 다시 선택하세요.');
  const time=c.actualAt,reason=text(c.reason,200);
  assert(Number.isSafeInteger(time)&&time>=v.admittedAt&&time<=Math.min(now,t.manualCompletedAt,v.dischargedAt??now)&&reason,'입실 이후, 저장 시각 이전의 실제 시행 시각과 사유를 확인하세요.');
  assert((t.actualCheck?.at??null)===(c.expectedActualAt??null),'다른 직원이 시행 시각을 수정했습니다.');
  auditDetail={visitId:v.id,before:t.actualCheck?.at??null,after:time,reason};
  t.actualCheck={at:time,recordedAt:now,actor,reason,forCheckAt:t.manualCompletedAt};changed=true;break;
 }
 case 'SET_DAILY_STAFF_RULES':{
  const content=text(c.content,4000);
  assert(c.expectedRevision===input.revision,'업무 안내가 변경되었습니다. 다시 확인하세요.');
  s.settings.dailyStaffRules={text:content,at:now,actor};changed=true;break;
 }
 case 'TRANSFER_VISIT':{
  assert(c.expectedRevision===undefined||c.expectedRevision===input.revision,'다른 직원이 내용을 변경했습니다. 이동 창을 다시 여세요.');
  const from=bed(),v=activeVisit(from),to=s.beds.find(b=>b.id===c.toBedId);
  assert(c.visitId===v.id,'환자가 변경되었습니다. 이동 창을 다시 여세요.');
  assert(to&&to.id!==from.id&&!to.visitId,'다른 빈 베드를 선택하세요.');
  guardBed186(to.id);
  assert((to.readiness||'ready')==='ready','정리 완료된 베드로만 이동할 수 있습니다.');
  const event={at:now,actor,fromBedId:from.id,fromNumber:from.number,toBedId:to.id,toNumber:to.number,reason:text(c.reason,200)||'환자 베드 이동'};
  (v.movements??=[]).push(event);v.originalBedId??=v.bedId;v.originalBedNumber??=v.bedNumber;v.bedId=to.id;v.bedNumber=to.number;
  Object.assign(to,{visitId:v.id,patientId:from.patientId,body:from.body,note:from.note,staffId:from.staffId||null,readiness:'ready'});
  for(const t of s.sessions.filter(t=>t.visitId===v.id)){
   if(['ready','running','paused'].includes(t.status)||s.alerts.some(a=>a.sessionId===t.id&&!a.ackAt)){
    t.originalBedId??=t.bedId;t.originalBedNumber??=t.bedNumber;(t.movements??=[]).push(event);t.bedId=to.id;t.bedNumber=to.number;
   }
  }
  for(const a of s.alerts.filter(a=>a.visitId===v.id&&!a.ackAt))Object.assign(a,{bedId:to.id,bedNumber:to.number,bedLabel:bedLabel(to)});
  Object.assign(from,{visitId:null,patientId:null,body:'',note:'',readiness:'cleaning',readinessAt:now});auditDetail=event;changed=true;break;
 }
 case 'SAVE_TEMPLATE':{
  const name=text(c.name,60);assert(name,'묶음 이름을 입력하세요.');
  const nameKey=value=>value.normalize('NFC').replace(/\s+/g,'').toLowerCase();
  assert(!s.templates.some(t=>t.active&&t.id!==c.templateId&&nameKey(t.name)===nameKey(name)),'같은 이름의 치료 묶음이 있습니다. 다른 이름을 입력하세요.');
  assert(Array.isArray(c.items)&&c.items.length>=1&&c.items.length<=20,'치료 1~20개를 선택하세요.');
  const seen=new Set(),items=c.items.map(item=>{const th=s.therapies.find(t=>t.id===item.therapyId&&t.active);assert(th,'현재 사용하지 않는 치료가 포함되어 있습니다.');assert(!seen.has(th.id),'같은 치료가 중복 선택되었습니다.');seen.add(th.id);if(SV.kind(th)==='manual')assert((item.seconds??th.seconds)===1800,'도수치료 묶음 시간은 30분 고정입니다.');if(item.trackingMode!==undefined)assert(TRACKING_MODES.includes(item.trackingMode),'묶음 기록 방식 오류입니다.');return {therapyId:th.id,seconds:seconds(item.seconds??th.seconds),...(item.trackingMode?{trackingMode:item.trackingMode}:{})};});
  let x=s.templates.find(t=>t.id===c.templateId);if(c.templateId)assert(x,'묶음이 없습니다.');
  if(!x){assert(s.templates.length<100,'묶음은 최대 100개입니다.');x={id:uuid(),createdAt:now};s.templates.push(x);}
  Object.assign(x,{name,items,active:true,updatedAt:now});changed=true;break;
 }
 case 'ARCHIVE_TEMPLATE':{const x=s.templates.find(t=>t.id===c.templateId);assert(x,'묶음이 없습니다.');x.active=false;x.updatedAt=now;changed=true;break;}
 case 'APPLY_TEMPLATE':{
  const b=bed(),v=activeVisit(b),x=s.templates.find(t=>t.id===c.templateId&&t.active);
  assert(c.visitId===v.id,'환자가 변경되었습니다. 다시 확인하세요.');assert(x,'사용 가능한 묶음이 없습니다.');
  assert(c.templateUpdatedAt===x.updatedAt,'묶음 설정이 변경되었습니다. 다시 확인하세요.');
  const items=x.items.filter(item=>!s.sessions.some(t=>t.visitId===v.id&&t.therapyId===item.therapyId&&!['cancelled','removed'].includes(t.status)));
  assert(items.length,'이미 등록된 치료입니다. 중복 추가하지 않았습니다.');
  assert(s.sessions.filter(t=>t.visitId===v.id&&t.status!=='removed').length+items.length<=40,'한 방문에는 최대 40개 치료까지 가능합니다.');
  for(const item of items){const th=s.therapies.find(t=>t.id===item.therapyId&&t.active);assert(th,'묶음에 사용 중지된 항목이 있습니다. 묶음 설정을 수정하세요.');const t=makeSession(v,th,seconds(item.seconds),now,item.trackingMode??catalogMode(th),item.serviceDetails);t.templateId=x.id;s.sessions.push(t);}
  auditDetail={templateId:x.id,visitId:v.id,added:items.length};changed=true;break;
 }
 case 'BOOKING_SHEET_IMPORT':{
  assert(Array.isArray(c.rows)&&c.rows.length>=1&&c.rows.length<=1200,'한 번에 최대 1,200건의 예약을 등록할 수 있습니다.');
  assert(typeof c.batchId==='string'&&/^[a-f0-9-]{36}$/i.test(c.batchId),'예약 등록 식별자 오류');
  if(s.audit.some(x=>x.type===c.type&&x.actor===actor&&x.detail?.batchId===c.batchId))break;
  const slots=new Map(s.appointments.filter(a=>a.status!=='cancelled'||a.sheetTreatment).map(a=>[JSON.stringify([a.date,a.time,a.chart]),a]));
  for(const a of s.appointments)if(a.status!=='cancelled')slots.set(JSON.stringify([a.date,a.time,a.chart]),a);
  const people=new Map(s.patients.map(p=>[p.chart,p]));
  const results=[];
  for(const [index,row] of c.rows.entries()){
   const chart=row?.chart,name=row?.name;
   const report=(kind,message)=>results.push({index,kind,...(message?{message}:{})});
   if(typeof chart!=='string'||!chart||/[\x00-\x1f]/.test(chart)||chart!==text(chart,40)||typeof name!=='string'||!name||/^\d+$|[\x00-\x1f]/.test(name)||name!==text(name,50)||!validDate(row.date)||typeof row.time!=='string'||!/^([01]\d|2[0-3]):[0-5]\d$/.test(row.time)||typeof row.rawTherapy!=='string'||!row.rawTherapy.trim()){
    report('error','날짜·시간·차트번호·이름·치료를 확인하세요.');continue;
   }
   const parsed=APPT.treatment(row.rawTherapy,s.therapies);
   if(!parsed){report('error','치료명과 횟수 표기를 확인하세요.');continue;}
   let person=people.get(chart);
   if(person&&person.name!==name){report('error','기존 환자의 차트번호와 이름이 다릅니다.');continue;}
   const key=JSON.stringify([row.date,row.time,chart]), old=slots.get(key);
   if(old){
    if(old.name!==name){report('error','같은 차트번호의 예약 이름이 다릅니다.');continue;}
    if(old.sheetTreatment?.original===parsed.original){report('duplicate');continue;}
    if(old.status!=='scheduled'||old.sheetTreatment?.countOverride!=null||['confirmed','not-free'].includes(old.sheetTreatment?.freeState)){
     report('error','접수·취소·수동 수정된 예약입니다. 기존 관리 화면에서 확인하세요.');continue;
    }
    if(row.confirmUpdate!==true||row.expectedAt!==old.updatedAt||row.existingId!==old.id){report('error','다른 원본의 기존 예약입니다. 최신 내용을 비교하세요.');continue;}
    const prior=old.sheetTreatment;
    if(!person&&s.patients.length>=100000){report('error','환자 저장 한도에 도달했습니다.');continue;}
    if(!person){person={id:uuid(),chart,name,createdAt:now};people.set(chart,person);s.patients.push(person);}
    (old.sheetHistory??=[]).push({at:now,actor,before:prior||null,after:parsed,kind:'source'});
    Object.assign(old,{patientId:person.id,sheetTreatment:{...parsed,createdAt:prior?.createdAt??now,updatedAt:Math.max(now,(prior?.updatedAt??0)+1)},therapy:parsed.label,updatedAt:Math.max(now,old.updatedAt+1),autoQueueSuppressed:true});
    report('updated');continue;
   }
   if(s.appointments.length>=20000){report('error','예약 저장 한도에 도달했습니다.');continue;}
   if(!person&&s.patients.length>=100000){report('error','환자 저장 한도에 도달했습니다.');continue;}
   if(!person){person={id:uuid(),chart,name,createdAt:now};people.set(chart,person);s.patients.push(person);}
   const a={id:uuid(),patientId:person.id,date:row.date,time:row.time,chart,name,therapy:parsed.label,body:text(row.body,150),note:text(row.note,160),status:'scheduled',receptionIdentityOnly:true,autoQueueSuppressed:true,queueId:null,visitId:null,createdAt:now,updatedAt:now,createdBy:actor,sheetTreatment:{...parsed,createdAt:now,updatedAt:now}};
   s.appointments.push(a);slots.set(key,a);report('added');
  }
  auditDetail={batchId:c.batchId,results};changed=true;break;
 }
 case 'BOOKING_TREATMENT_UPDATE':{
  const a=s.appointments.find(x=>x.id===c.appointmentId&&x.sheetTreatment),t=a?.sheetTreatment;
  assert(a&&a.status!=='cancelled'&&t.updatedAt===c.expectedAt,'예약 치료 정보가 변경되었습니다. 다시 조회하세요.');
  const next={...t};
  if(c.countOverride!==undefined){
   assert(c.countOverride===null||Number.isSafeInteger(c.countOverride)&&c.countOverride>=0&&c.countOverride<=9999,'진행 횟수는 0~9999여야 합니다.');
   next.countOverride=c.countOverride;
  }
  if(c.freeState!==undefined){
   assert(t.freeMark&&['confirmed','not-free','pending'].includes(c.freeState),'Free 표기와 확인 결과를 확인하세요.');
   next.freeState=c.freeState;
  }
  if(JSON.stringify(t)===JSON.stringify(next))break;
  (a.sheetHistory??=[]).push({at:now,actor,before:t,after:next,kind:'manual'});
  a.sheetTreatment={...next,updatedAt:Math.max(now,t.updatedAt+1)};a.updatedAt=now;
  auditDetail={appointmentId:a.id};changed=true;break;
 }
 case 'IMPORT_APPOINTMENTS':{
  const rows=c.rows;assert(Array.isArray(rows)&&rows.length>=1&&rows.length<=150,'한 번에 1~150건의 예약을 가져올 수 있습니다.');
  assert(s.appointments.length+rows.length<=20000,'예약표 저장 가능 건수는 최대 20,000건입니다.');
  const existing=new Set(s.appointments.filter(a=>a.status!=='cancelled').map(a=>a.date+'|'+a.chart+'|'+a.time));
  const seen=new Set(),validated=[];
  for(const x of rows){assert(x&&typeof x==='object'&&validDate(x.date),'예약일을 확인하세요.');const chart=text(x.chart,40),name=text(x.name,50),time=text(x.time,5),body=text(x.body,150),therapy=text(x.therapy,120),note=text(x.note,160);
   assert(chart&&name&&chart.length<=40&&name.length<=50&&x.chart===chart&&x.name===name,'예약표의 차트번호·이름을 확인하세요.');
   assert(!time||/^([01]\d|2[0-3]):[0-5]\d$/.test(time),'예약시간이 잘못되었습니다.');
   assert(typeof x.body==='string'&&x.body.length<=150&&typeof x.therapy==='string'&&x.therapy.length<=120&&typeof x.note==='string'&&x.note.length<=160,'예약표 메모·치료 항목은 길이를 줄여주세요.');
   const key=x.date+'|'+chart+'|'+time;assert(!seen.has(key)&&!existing.has(key),'중복 예약이 포함되어 있습니다. 미리보기를 새로고침하세요.');seen.add(key);
   const person=s.patients.find(p=>p.chart===chart);assert(!person||person.name===name,'기존 차트번호의 환자 이름과 예약표 이름이 다릅니다.');
   const plannedMinutes=x.plannedMinutes??null,bookingStaffId=x.bookingStaffId||null;
   assert(plannedMinutes===null||Number.isInteger(plannedMinutes)&&plannedMinutes>=1&&plannedMinutes<=480,'예정 시간을 확인하세요.');
   assert(bookingStaffId===null||s.staff.some(st=>st.id===bookingStaffId&&st.active),'예약 담당자를 다시 선택하세요.');
   validated.push({date:x.date,time,chart,name,body,therapy,note,...(plannedMinutes?{plannedMinutes}:{}),...(bookingStaffId?{bookingStaffId}:{})});
  }
  if(c.repeatConfirmed===true){
   assert(validated.every(a=>a.time&&a.date>=day(now)),'반복 예약 날짜와 시간을 확인하세요.');
   const occupied=[...s.appointments];
   for(const a of validated){
    assert(!occupied.some(b=>appointmentOverlap(a,b)),'이미 예약이 있는 시간입니다. 날짜별 시간을 다시 확인하세요.');
    occupied.push(a);
   }
  }
  let queued=0,nowWaiting=s.queue.filter(q=>q.status==='waiting').length;
  const today=day(now);
  for(const x of validated){const a={id:uuid(),...x,status:'scheduled',createdAt:now,updatedAt:now,createdBy:actor,queueId:null,visitId:null};s.appointments.push(a);
   if(c.autoQueueToday===true&&x.date===today&&!s.queue.some(q=>q.status==='waiting'&&q.chart===x.chart)&&!s.beds.some(b=>b.visitId&&s.patients.some(p=>p.id===b.patientId&&p.chart===x.chart))){
    assert(nowWaiting<200,'대기목록이 가득 찼습니다. 먼저 대기 환자를 정리해 주세요.');const note=['예약 '+(x.time||'시간 미기재'),x.therapy?'예정 '+x.therapy:'',x.note].filter(Boolean).join(' · ').slice(0,200);
    const q={id:uuid(),chart:x.chart,name:x.name,body:x.body,note,createdAt:now,status:'waiting',appointmentId:a.id};s.queue.push(q);a.queueId=q.id;a.status='queued';queued++;nowWaiting++;
   }
  }
  auditDetail={count:validated.length,queued,dates:[...new Set(validated.map(x=>x.date))].slice(0,30)};changed=true;break;
 }
 case 'APPOINTMENT_TO_QUEUE':{
  const a=s.appointments.find(a=>a.id===c.appointmentId&&a.status==='scheduled');assert(a,'대기 등록할 예약을 찾을 수 없습니다.');assert(a.date===day(now),'오늘 예약만 대기 등록할 수 있습니다.');
  if(a.sheetTreatment?.freeState==='pending'){
   assert(a.sheetTreatment.updatedAt===c.expectedSheetAt&&['confirmed','not-free'].includes(c.freeState),'예약표에서 Free 여부를 먼저 확인하세요.');
   const before=a.sheetTreatment,after={...before,freeState:c.freeState,updatedAt:now};
   (a.sheetHistory??=[]).push({at:now,actor,before,after,kind:'reception'});a.sheetTreatment=after;
  }
  const p=s.patients.find(p=>p.chart===a.chart);assert(!p||p.name===a.name,'현재 차트·이름을 다시 확인해 주세요.');assert(!s.queue.some(q=>q.chart===a.chart&&q.status==='waiting'),'이미 대기 중인 환자입니다.');assert(!p||!s.beds.some(b=>b.patientId===p.id),'이미 입실 중인 환자입니다.');
  assert(s.queue.filter(q=>q.status==='waiting').length<200,'대기 목록이 가득 찼습니다.');const note=['예약 '+(a.time||'시간 미기재'),a.therapy&&!a.receptionIdentityOnly?'예정 '+a.therapy:'',a.note].filter(Boolean).join(' · ').slice(0,200);
  const q={id:uuid(),chart:a.chart,name:a.name,body:a.body,note,createdAt:now,status:'waiting',appointmentId:a.id};s.queue.push(q);a.queueId=q.id;a.status='queued';a.updatedAt=now;auditDetail={appointmentId:a.id,queueId:q.id};changed=true;break;
 }
 case 'CANCEL_APPOINTMENT':{
  const a=s.appointments.find(a=>a.id===c.appointmentId&&a.status==='scheduled');assert(a,'변경된 예약입니다. 다시 조회해 주세요.');const reason=text(c.reason,200);assert(reason,'예약 취소 사유를 입력하세요.');a.status='cancelled';a.cancelReason=reason;a.cancelBy=actor;a.updatedAt=now;auditDetail={appointmentId:a.id,reason};changed=true;break;
 }
 case 'QUEUE_ADD_BATCH':{
  assert(c.expectedRevision===input.revision,'미리보기 이후 현황이 변경되었습니다. 다시 검토하세요.');
  assert(Array.isArray(c.rows)&&c.rows.length>0&&c.rows.length<=50,'한 번에 1~50명까지 등록하세요.');
  let draft=s;for(const row of c.rows){assert(row&&typeof row.chart==='string'&&row.chart.trim().length<=40&&typeof row.name==='string'&&row.name.trim().length<=50,'차트번호·이름 길이를 확인하세요.');const previous=row.copyVisitId?recentTreatment(draft,row.chart,row.name):null;if(row.copyVisitId)assert(previous&&previous.visitId===row.copyVisitId&&previous.items.length,'이전 치료 기록이 변경되었습니다. 다시 검토하세요.');draft=reduce(draft,{type:'QUEUE_ADD',expectedPatientId:row.expectedPatientId,chart:row.chart,name:row.name,body:previous?.body||''},now,actor);if(previous){const q=draft.queue[draft.queue.length-1];q.previousTreatment={visitId:previous.visitId,at:previous.at,items:copy(previous.items)};}}
  s.queue=draft.queue;auditDetail={count:c.rows.length,queueIds:s.queue.slice(-c.rows.length).map(q=>q.id)};changed=true;break;
 }

 case 'QUEUE_QUICK_ADD':{
  const name=text(c.name,40).normalize('NFC');assert(name&&/^[\p{L}\p{N} .·'-]+$/u.test(name),'환자 이름을 확인하세요.');
  assert(['confirmed','unresolved'].includes(c.identityStatus),'환자 구분 확인이 필요합니다.');
  const p=c.identityStatus==='confirmed'?s.patients.find(p=>p.id===c.patientId&&p.chart===c.chart&&p.name.normalize('NFC')===name):null;
  if(c.identityStatus==='confirmed')assert(p,'환자 정보가 변경되었습니다. 이름과 차트번호를 다시 확인하세요.');
  if(p){assert(!s.queue.some(q=>q.chart===p.chart&&q.status==='waiting'),'이미 대기 중인 환자입니다. 대기 환자 리스트에서 알림을 보내세요.');assert(!s.beds.some(b=>b.patientId===p.id),'이미 입실 중인 환자입니다.');}
  assert(s.queue.filter(q=>q.status==='waiting').length<200,'대기 목록은 최대 200명입니다.');
  const prior=p?recentTreatment(s,p.chart,p.name):null;
  s.queue.push({id:uuid(),chart:p?.chart||'',name:p?.name||name,body:prior?.body||'',note:'',createdAt:now,status:'waiting',identityStatus:p?'confirmed':'unresolved',identityPatientId:p?.id||null,identityCheckedBy:p?actor:null,identityCheckedAt:p?now:null,...(prior?{previousTreatment:copy(prior)}:{}),quickRequestId:c.requestId,quickFingerprint:c.fingerprint});changed=true;break;
 }
 case 'QUEUE_IDENTITY_RESOLVE':{
  const q=s.queue.find(q=>q.id===c.queueId&&q.status==='waiting');assert(q,'대기 환자가 변경되었습니다.');
  assert(q.chart===c.expectedChart&&(q.identityStatus||'legacy')===c.expectedStatus,'다른 직원이 환자 구분을 변경했습니다. 다시 확인하세요.');
  if(c.unresolved===true){q.chart='';q.identityStatus='unresolved';q.identityPatientId=null;delete q.previousTreatment;q.body='';q.identityCheckedBy=actor;q.identityCheckedAt=now;changed=true;break;}
  const chart=text(c.chart,40);assert(chart,'차트번호를 입력하세요.');const p=s.patients.find(p=>p.chart===chart);
  assert(!p||p.name.normalize('NFC')===q.name.normalize('NFC'),'이 차트번호는 다른 이름의 환자입니다. 차트번호를 다시 확인하세요.');
  assert(!s.queue.some(x=>x.id!==q.id&&x.status==='waiting'&&x.chart===chart),'이미 대기 중인 차트번호입니다. 중복 대기를 확인하세요.');assert(!p||!s.beds.some(b=>b.patientId===p.id),'이미 입실 중인 환자입니다.');
  assert(!p||c.expectedPatientId===p.id,'기존 환자 확인 후 다시 저장하세요.');assert(p||!c.expectedPatientId,'환자 정보가 변경되었습니다.');
  q.chart=chart;q.identityStatus='confirmed';q.identityPatientId=p?.id||null;q.identityCheckedBy=actor;q.identityCheckedAt=now;
  delete q.previousTreatment;const prior=p?recentTreatment(s,p.chart,p.name):null;if(prior){q.previousTreatment=copy(prior);q.body=prior.body;}else q.body='';changed=true;break;
 }
 case 'IMPORT_LEGACY_JOURNAL':{
  const batch={source:c.source,headers:c.headers,rows:c.rows};
  validateLegacyJournalBatch(batch);
  assert(batch.rows.every(r=>r.date<day(now)),'오늘과 미래 기록은 과거 일지로 가져올 수 없습니다.');
  const prior=s.legacyJournal||[];
  const keys=new Set(prior.flatMap(b=>b.rows.map(r=>legacyJournalKey(b.headers,r))));
  const added=[];
  for(const r of batch.rows){
   const key=legacyJournalKey(batch.headers,r);
   if(keys.has(key))continue;
   keys.add(key);added.push(r);
  }
  if(!added.length)break;
  assert(prior.reduce((n,b)=>n+b.rows.length,0)+added.length<=10000,'과거 일지는 총 10,000행까지 보관할 수 있습니다.');
  s.legacyJournal=[...prior,{...copy(batch),rows:copy(added),id:uuid(),at:now,actor}];
  changed=true;auditDetail={source:batch.source,importedRows:added.length};break;
 }
 case 'QUEUE_ADD':{
  const plannedTherapies=c.plannedTherapies===undefined?undefined:c.plannedTherapies;assert(plannedTherapies===undefined||Array.isArray(plannedTherapies)&&plannedTherapies.length<=50&&new Set(plannedTherapies).size===plannedTherapies.length&&plannedTherapies.every(id=>s.therapies.some(t=>t.id===id&&t.active)),'접수 치료 선택을 확인하세요.');
  if(c.expectedPatientId){const selected=s.patients.find(p=>p.id===c.expectedPatientId);assert(selected&&selected.chart===String(c.chart).trim()&&selected.name===String(c.name).trim(),'선택한 환자 정보가 변경되었습니다. 다시 검색하세요.');}
  const chart=text(c.chart,40),name=text(c.name,50);assert(chart&&name,'차트번호와 이름을 입력하세요.');
  const p=s.patients.find(p=>p.chart===chart);assert(!p||p.name===name,'등록된 차트번호의 이름과 다릅니다. 환자 정보를 확인하세요.');
  assert(!s.queue.some(q=>q.chart===chart&&q.status==='waiting'),'이미 대기 중인 환자입니다.');assert(!p||!s.beds.some(b=>b.patientId===p.id),'이미 치료실에 입실한 환자입니다.');
  assert(s.queue.filter(q=>q.status==='waiting').length<200,'대기 목록은 최대 200명입니다.');
  s.queue.push({id:uuid(),chart,name,body:text(c.body,150),note:text(c.note,200),...(plannedTherapies!==undefined?{plannedTherapies:copy(plannedTherapies)}:{}),createdAt:now,status:'waiting'});changed=true;break;
 }
 case 'QUEUE_RENAME':{
  const q=s.queue.find(q=>q.id===c.queueId&&q.status==='waiting');assert(q,'입실 또는 취소된 대기는 수정할 수 없습니다.');assert(q.name===c.expectedName,'다른 직원이 이름을 수정했습니다. 다시 확인하세요.');
  const name=text(c.name,40).normalize('NFC');assert(name&&/^[\p{L}\p{N} .·'-]+$/u.test(name)&&/[\p{L}\p{N}]/u.test(name),'환자 이름을 확인하세요.');if(name===q.name)break;
  delete q.admission186;
  const before={name:q.name,chart:q.chart,body:q.body,identityPatientId:q.identityPatientId||null,previousTreatment:q.previousTreatment?copy(q.previousTreatment):null};q.name=name;q.chart='';q.identityStatus='unresolved';q.identityPatientId=null;q.identityCheckedAt=null;q.identityCheckedBy=null;delete q.previousTreatment;delete q.plannedTherapies;
  (q.nameChanges??=[]).push({at:now,actor,before,after:name});auditDetail={queueId:q.id,before,after:name};changed=true;break;
 }
 case 'QUEUE_CANCEL':{const q=s.queue.find(q=>q.id===c.queueId&&q.status==='waiting');assert(q,'대기 환자가 없습니다.');assert(text(c.reason,200),'대기 취소 사유를 입력하세요.');q.status='cancelled';q.endedAt=now;q.reason=text(c.reason,200);const a=s.appointments.find(a=>a.queueId===q.id);if(a){q.appointmentId=a.id;a.status='scheduled';a.queueId=null;a.updatedAt=now;a.autoQueueSuppressed=true;}changed=true;break;}
 case 'UPDATE_PATIENT':{
  const p=s.patients.find(p=>p.id===c.patientId);assert(p,'환자 정보가 없습니다.');
  if(c.expectedChart!==undefined)assert(c.expectedChart===p.chart&&c.expectedName===p.name,'다른 기기에서 환자 정보를 변경했습니다. 다시 열어 확인하세요.');
  const chart=text(c.chart,40),name=text(c.name,50),reason=text(c.reason,200);
  assert(chart&&name,'차트번호와 이름을 모두 입력하세요.');
  assert(!s.patients.some(other=>other.id!==p.id&&other.chart===chart),'이미 다른 환자가 사용하는 차트번호입니다. 환자를 합치지 말고 정보를 다시 확인하세요.');
  if(chart===p.chart&&name===p.name)break;
  assert(reason,'환자 정보 수정 사유를 입력하세요.');
  const before={chart:p.chart,name:p.name},after={chart,name},entry={at:now,actor,reason,before,after};
  (p.identityChanges??=[]).push(entry);p.chart=chart;p.name=name;p.updatedAt=now;
  // Stable patientId preserves history linkage. First-entered identity and each
  // correction are retained; no treatment parameters or timestamps are changed.
  for(const key of ['visits','sessions'])for(const row of s[key].filter(x=>x.patientId===p.id)){
   row.originalIdentity??={chart:row.chart,name:row.name};row.chart=chart;row.name=name;
  }
  for(const q of s.queue.filter(q=>q.chart===before.chart&&q.status==='waiting')){q.chart=chart;q.name=name;}for(const a of s.appointments.filter(a=>a.chart===before.chart&&(a.status!=='cancelled'||a.patientId===p.id))){a.chart=chart;a.name=name;a.updatedAt=now;}auditDetail=entry;changed=true;break;
 }

 case 'SAVE_STAFF':{
  const name=text(c.name,40),color=text(c.color,7),userId=text(c.userId,36)||null;
  assert(name,'담당자 이름을 입력하세요.');assert(/^#[0-9a-f]{6}$/i.test(color),'담당자 색상을 선택하세요.');
  if(userId)assert(/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(userId),'로그인 계정 ID는 UUID 형식이어야 합니다.');
  let staff=s.staff.find(x=>x.id===c.staffId);
  if(c.staffId)assert(staff,'담당자가 없습니다.');
  assert(!s.staff.some(x=>x.active&&x.id!==staff?.id&&x.name===name),'동일한 담당자 표시 이름이 있습니다. 구분할 수 있는 이름을 입력하세요.');
  assert(!userId||!s.staff.some(x=>x.active&&x.id!==staff?.id&&x.userId===userId),'이미 다른 담당자에게 연결된 로그인 계정입니다.');
  if(staff&&c.expectedUpdatedAt!==undefined)assert((staff.updatedAt||0)===c.expectedUpdatedAt,'담당자 정보가 변경되었습니다. 다시 열어주세요.');
  const before=staff?copy(staff):null;
  if(!staff){assert(s.staff.length<100,'담당자는 최대 100명까지 등록할 수 있습니다.');staff={id:uuid(),createdAt:now};s.staff.push(staff);}
  Object.assign(staff,{name,color,userId,active:true,updatedAt:now});auditDetail={before,after:copy(staff)};changed=true;break;
 }
 case 'ARCHIVE_STAFF':{
  const staff=s.staff.find(x=>x.id===c.staffId);assert(staff,'담당자가 없습니다.');
  assert(!s.beds.some(b=>b.staffId===staff.id),'먼저 이 담당자의 베드 배정을 변경하거나 해제하세요. 빈 베드도 확인하세요.');
  assert(!s.alerts.some(a=>!a.ackAt&&alertStaffId(s,a)===staff.id),'미확인 알림이 있습니다. 확인 또는 담당 변경 후 사용 중지하세요.');
  staff.active=false;staff.updatedAt=now;changed=true;break;
 }
 case 'ASSIGN_BED':{
  const b=bed();assert(c.visitId===undefined||(c.visitId||null)===(b.visitId||null),'베드 환자가 변경되었습니다. 다시 확인하세요.');
  assert(c.expectedStaffId===undefined||(c.expectedStaffId||null)===(b.staffId||null),'담당자가 다른 기기에서 변경되었습니다. 다시 확인하세요.');
  const target=c.staffId||null;assert(!target||s.staff.some(x=>x.id===target&&x.active),'사용 가능한 담당자를 선택하세요.');
  const before=b.staffId||null;if(before===target)break;
  b.staffId=target;
  const entry={at:now,actor,from:before,to:target,reason:text(c.reason,200)||'베드 담당자 변경'};
  if(b.visitId){
   const v=activeVisit(b);v.staffId=target;v.staffName=staffName(s,target);(v.assignmentChanges??=[]).push(entry);
   // Completed, acknowledged sessions retain their historical assignee. Only
   // active work and unacknowledged alarms are handed to the next staff member.
   for(const t of s.sessions.filter(t=>t.visitId===v.id)){
    if(['ready','running','paused'].includes(t.status)||s.alerts.some(a=>a.sessionId===t.id&&!a.ackAt)){
     t.staffId=target;t.staffName=v.staffName;(t.assignmentChanges??=[]).push(entry);
    }
   }
   for(const a of s.alerts.filter(a=>a.visitId===v.id&&!a.ackAt)){a.staffId=target;a.staffName=v.staffName;}
  }
  auditDetail=entry;changed=true;break;
 }
 case 'ACK_MANY':{
  assert(Array.isArray(c.alertIds)&&c.alertIds.length>0&&c.alertIds.length<=500,'확인할 알림을 선택하세요.');
  const ids=new Set(c.alertIds);assert([...ids].every(id=>s.alerts.some(a=>a.id===id)),'변경된 알림 목록을 다시 확인하세요.');
  for(const a of s.alerts.filter(a=>ids.has(a.id)&&!a.ackAt)){a.ackAt=now;a.ackBy=actor;changed=true;}
  break;
 }
 case 'SAVE_CLOSING':{
  const date=text(c.date,10);assert(validDate(date)&&date<=day(now),'오늘 또는 과거 날짜를 선택하세요.');
  assert(['review','complete'].includes(c.mode),'점검 저장 방식을 확인하세요.');
  const r=closingReview(s,date,now),staff=c.staffId?s.staff.find(x=>x.id===c.staffId&&x.active):null;
  assert(!c.staffId||staff,'점검 담당자를 다시 선택하세요.');
  if(c.mode==='complete'){
   assert(!r.blocked,'미확인 알림 · 진행/일시정지/미시작 치료 · 미퇴실 환자를 먼저 처리하세요.');
   assert(c.equipmentChecked===true&&c.backupChecked===true,'장비·환자 확인과 기록 보관 점검을 모두 확인하세요.');
  }
  s.closingChecks.push({id:uuid(),date,at:now,actor,staffId:staff?.id||null,staffName:staff?.name||'',
   status:c.mode==='complete'?'complete':'review',counts:r.counts,daily:r.daily,
   equipmentChecked:c.equipmentChecked===true,backupChecked:c.backupChecked===true,note:text(c.note,500),asOfRevision:s.revision+1});
  auditDetail={date,status:c.mode,counts:r.counts};changed=true;break;
 }

 case 'SET_RECORD_TEMPLATE':{
  assert(c.expectedUpdatedAt===undefined||c.expectedUpdatedAt===(s.settings.recordTemplate?.updatedAt||0),'다른 기기에서 기록표 양식을 변경했습니다. 설정 창을 다시 열어주세요.');
  validateRecordTemplate(c.template,s.therapies);
  const clean={version:1,groupBy:c.template.groupBy,timeBasis:c.template.timeBasis,mergeDates:c.template.mergeDates,includeUnmapped:c.template.includeUnmapped,noteMode:c.template.noteMode||'concise',useAbbreviations:c.template.useAbbreviations!==false,abbreviations:Object.fromEntries(Object.keys(JOURNAL_ABBREVIATIONS).map(k=>[k,(c.template.abbreviations?.[k]||JOURNAL_ABBREVIATIONS[k]).trim()])),doneMark:c.template.doneMark.trim(),skipMark:c.template.skipMark.trim(),updatedAt:now,
   columns:c.template.columns.map(x=>({id:x.id,kind:x.kind,label:x.label.trim(),width:x.width,enabled:x.enabled,therapyIds:[...x.therapyIds]}))};
  auditDetail={before:s.settings.recordTemplate||null,after:copy(clean)};s.settings.recordTemplate=clean;changed=true;break;
 }
 case 'SET_RECORD_NOTE':{
  const v=s.visits.find(x=>x.id===c.visitId);assert(v,'방문 기록이 없습니다.');
  assert(c.expectedUpdatedAt===undefined||c.expectedUpdatedAt===(v.recordNoteAt||0),'다른 기기에서 이 기록 메모를 바꿨습니다. 다시 열어주세요.');
  assert(typeof c.note==='string'&&c.note.length<=500,'기록표 추가 메모는 500자까지 입력하세요.');
  const value=c.note.trim();if(value===(v.recordNote||''))break;
  auditDetail={visitId:v.id,before:v.recordNote||'',after:value};v.recordNote=value;v.recordNoteAt=now;v.recordNoteBy=actor;changed=true;break;
 }
 case 'SET_CLINIC':{
  assert(c.expectedUpdatedAt===undefined||c.expectedUpdatedAt===(s.settings.updatedAt||0),'다른 기기에서 병원 정보를 변경했습니다. 설정 창을 다시 열어주세요.');const name=text(c.name,80);assert(name,'병원명을 입력하세요.');const before=copy(s.settings);
  if(c.nearEndMinutes!==undefined){assert(c.expectedRevision===input.revision,'최신 화면에서 다시 확인하세요.');NEXT.apply(s,{type:'SET_NEAR_END',minutes:c.nearEndMinutes},now,actor,{uuid,validate});}
  if(c.appointmentHours!==undefined){const h=c.appointmentHours;assert(Number.isInteger(h.start)&&Number.isInteger(h.end)&&h.start>=0&&h.end<=1430&&h.start<h.end&&h.start%10===0&&h.end%10===0,'예약표 시간은 00:00~23:50 사이 10분 단위로 입력하세요.');s.settings.appointmentHours={start:h.start,end:h.end};}
  s.settings.clinicName=name;
  for(const [key,max]of [['department',40],['boardTitle',60],['phone',40],['address',180],['clinicNote',300]]){
   if(c[key]!==undefined){const value=text(c[key],max);if(['department','boardTitle'].includes(key))assert(value,'치료실 이름과 현황판 제목을 입력하세요.');s.settings[key]=value;}
  }
  if(c.logoData!==undefined){W.logoInfo(c.logoData);s.settings.logoData=c.logoData||'';}
  s.settings.updatedAt=now;
  // Audit metadata, not repeated 96KB logo blobs. Latest logo remains in settings/backup.
  const summary=x=>{const v=copy(x);if(v.logoData)v.logoData=W.logoInfo(v.logoData);return v;};
  auditDetail={before:summary(before),after:summary(s.settings)};changed=true;break;
 }
 default:{const mr=MG.apply(s,c,now,actor,{uuid});if(mr!==null){changed=mr;break;}const er=EFF.apply(s,c,now,actor);if(er!==null){changed=er;break;}const pr=POL.apply(s,c,now,actor);if(pr.handled){changed=pr.changed;auditDetail=pr.auditDetail;break;}throw new Error('지원하지 않는 작업입니다.');}
 }
 if(changed&&c.type==='RESTORE_DELETION'){
  for(const q of s.queue)if(q.admission186&&!input.queue.some(prev=>prev.id===q.id))delete q.admission186;
 }
 if(changed&&c.queueId){
  const q=s.queue.find(x=>x.id===c.queueId),a=q?.admission186;
  if(a&&(q.status!=='waiting'||c.type==='SET_TEMP_AWAY')){
   const {history=[],...prior}=a;
   a.history=[...history,prior].slice(-12);
   a.status=q.status==='admitted'?'in':q.status==='cancelled'?'cancelled':q.away?'away':'back';
   a.reason=q.away?.reason||'';a.changedAt=now;a.by=s.staff?.find(z=>z.userId===actor)?.name||'직원';
   if(q.status!=='waiting')a.bedId=q.status==='admitted'?c.bedId:'';
  }
 }
 if(changed){for(const q of s.queue)if(c.type!=='RESTORE_DELETION'&&!(input.queue||[]).some(old=>old.id===q.id)){q.createdBy=actor;q.createdByName=text(c.actorName,80)||actor;q.sourceMode=['frontdesk','therapy','manual'].includes(c.sourceMode)?c.sourceMode:(c.type==='TICK'?'automatic':'staff');}EFF.tickets(s,now);SAFE.record(input,s,c,now,actor);recordUndo191(commandBefore,s,c,now,actor);s.revision=input.revision+1;s.updatedAt=now;if(c.type!=='TICK'){const recordVisit=c.visitId||s.sessions.find(t=>t.id===c.sessionId)?.visitId||(c.bedId?(c.type==='ADMIT'?s.beds:input.beds).find(b=>b.id===c.bedId)?.visitId:null);const recordQueue=c.queueId||(c.type==='QUEUE_ADD'?s.queue.find(q=>!input.queue?.some(x=>x.id===q.id))?.id:null);s.audit.push({at:now,actor,type:c.type,...(recordVisit?{visitRef:recordVisit}:{}),...(recordQueue?{queueRef:recordQueue}:{}),ref:c.sessionId||c.patientId||c.bedId||c.therapyId||c.visitId||c.queueId||null,...(auditDetail?{detail:auditDetail}:{})});if(s.audit.length>5000)s.audit=s.audit.slice(-5000);}}
 return s;
}

// Workflow helpers are pure and shared by browser, HTTP worker and tests.
function staffName(s,id,fallback=''){return (s.staff||[]).find(x=>x.id===id)?.name||fallback;}
function maskName(name){const chars=Array.from(String(name??'').trim());if(!chars.length)return '';if(chars.length===1)return '○';if(chars.length===2)return chars[0]+'○';return chars[0]+'○'.repeat(chars.length-2)+chars.at(-1);}
function maskChart(chart){return String(chart??'')?'••••':'';}
function alertStaffId(s,a){if(Object.hasOwn(a,'staffId'))return a.staffId||null;return s.sessions.find(t=>t.id===a.sessionId)?.staffId||null;}
function normalizeRoute(r={}){return {scope:r?.scope==='mine'?'mine':'all',staffId:typeof r?.staffId==='string'?r.staffId:null,includeUnassigned:r?.includeUnassigned!==false};}
function shouldNotify(s,a,r={}){
 const route=normalizeRoute(r);if(a.ackAt)return false;if(route.scope==='all')return true;
 // A deactivated or missing local selection must not silently suppress alarms.
 if(!(s.staff||[]).some(x=>x.id===route.staffId&&x.active))return true;
 const assigned=alertStaffId(s,a);return assigned===route.staffId||(!assigned&&route.includeUnassigned);
}
function validDate(date){return /^\d{4}-\d{2}-\d{2}$/.test(date)&&Number.isFinite(Date.parse(date+'T00:00:00Z'))&&new Date(date+'T00:00:00Z').toISOString().slice(0,10)===date;}
function closingReview(s,date=day(),now=Date.now()){
 assert(validDate(date),'점검 날짜 형식이 잘못되었습니다.');
 // All unresolved work is included, even from before midnight or another
 // operator. The selected day affects only daily totals, never safety checks.
 const alerts=s.alerts.filter(a=>!a.ackAt),running=s.sessions.filter(t=>t.status==='running'),paused=s.sessions.filter(t=>t.status==='paused'),ready=s.sessions.filter(t=>t.status==='ready'),occupied=s.beds.filter(b=>b.visitId),unassigned=occupied.filter(b=>!b.staffId);
 const waiting=(s.queue||[]).filter(q=>q.status==='waiting');const start193=Date.parse(date+'T00:00:00+09:00');
 const rows=s.sessions.filter(t=>t.status!=='removed'&&(t.startedAt??t.createdAt)>=start193&&(t.startedAt??t.createdAt)<start193+86400000),counts={alerts:alerts.length,running:running.length,paused:paused.length,ready:ready.length,occupied:occupied.length,unassigned:unassigned.length,waiting:waiting.length,cleaning:s.beds.filter(b=>!b.visitId&&b.readiness==='cleaning').length};
 return {date,at:now,counts,alerts,running,paused,ready,occupied,unassigned,waiting,blocked:alerts.length+running.length+paused.length+ready.length+occupied.length+waiting.length>0,
  daily:{patients:new Set(rows.map(t=>t.patientId)).size,sessions:rows.length,completed:rows.filter(t=>t.status==='completed').length,stopped:rows.filter(t=>t.status==='stopped').length,cancelled:rows.filter(t=>t.status==='cancelled').length}};
}

function therapyVisual(v){
 assert(v&&typeof v==='object','이미지 설정 형식 오류');
 const out={};for(const k of ['iconImage','backgroundImage']){const x=v[k]||'';assert(typeof x==='string'&&x.length<=90000&&(!x||/^data:image\/(png|webp);base64,[A-Za-z0-9+/]+=*$/.test(x)),'PNG/WebP 이미지 용량 또는 형식을 확인하세요.');out[k]=x;}
 assert(Number.isFinite(v.opacity)&&v.opacity>=0&&v.opacity<=0.25,'배경 농도는 0~25%입니다.');out.opacity=v.opacity;return out;
}
function legacyJournalKey(headers,row){
 return JSON.stringify([row.date,headers,row.cells]);
}
function validateLegacyJournalBatch(b){
 const validText=(value,max)=>typeof value==='string'&&value.length<=max&&!/[\x00-\x1f\x7f]/.test(value);
 assert(b&&validText(b.source,180)&&b.source.trim()&&Array.isArray(b.headers)&&b.headers.length>=2&&b.headers.length<=40&&b.headers.every(x=>validText(x,100)),'과거 일지의 출처 또는 열 형식을 확인하세요.');
 assert(Array.isArray(b.rows)&&b.rows.length>0&&b.rows.length<=500&&JSON.stringify(b.rows).length<=40000,'한 번에 최대 500행 또는 40,000자까지 가져올 수 있습니다.');
 assert(b.rows.every(r=>r&&validDate(r.date)&&Array.isArray(r.cells)&&r.cells.length===b.headers.length&&r.cells.every(x=>validText(x,500))&&r.cells.some(x=>x.trim())),'과거 일지의 날짜 또는 셀 값을 확인하세요.');
}
function normalizeState(input){
 const s=copy(input);validate(s);if(s.queue===undefined)s.queue=[];if(s.templates===undefined)s.templates=[];return s;
}
function validate(s){
 assert(s&&typeof s==='object'&&!Array.isArray(s),'백업 형식 오류');
 for(const key of ['queue','templates'])assert(s[key]===undefined||Array.isArray(s[key]),'추가 기능 백업 형식 오류: '+key);
 s={...s,queue:s.queue===undefined?[]:s.queue,templates:s.templates===undefined?[]:s.templates};
 if(s.legacyJournal!==undefined){
  assert(Array.isArray(s.legacyJournal),'과거 일지 저장 형식 오류');
  let count=0;
  for(const batch of s.legacyJournal){validateLegacyJournalBatch(batch);assert(typeof batch.id==='string'&&Number.isFinite(batch.at)&&typeof batch.actor==='string','과거 일지 출처 기록 오류');count+=batch.rows.length;}
  assert(count<=10000,'과거 일지 저장 한도 초과');
 }
 assert(s&&[1,2,3,VERSION].includes(s.schemaVersion),'이 앱의 백업 파일이 아닙니다.');if(s.schemaVersion===1)assert(!(s.sessions||[]).some(t=>trackingMode(t)==='check'),'시행 체크는 새 데이터 형식이 필요합니다.');
 for(const key of ['beds','therapies','patients','visits','sessions','alerts','audit'])assert(Array.isArray(s[key]),'백업 형식 오류: '+key);
 for(const p of s.patients)if(p.nextVisitMemo!==undefined){const m=p.nextVisitMemo;assert(m&&typeof m.id==='string'&&typeof m.visitId==='string'&&typeof m.text==='string'&&m.text.length<=300&&Number.isFinite(m.at)&&typeof m.actor==='string'&&(m.ackAt===undefined||Number.isFinite(m.ackAt)&&typeof m.ackBy==='string'),'다음 방문 메모 형식 오류');}
 for(const t of s.sessions)if(t.actualCheck!==undefined){const a=t.actualCheck;assert(a&&Number.isFinite(a.at)&&Number.isFinite(a.recordedAt)&&Number.isFinite(a.forCheckAt)&&a.at<=a.forCheckAt&&a.forCheckAt<=a.recordedAt&&typeof a.actor==='string'&&typeof a.reason==='string'&&a.reason.length<=200,'실제 시행 시각 형식 오류');}
 if(s.settings?.dailyStaffRules!==undefined){const r=s.settings.dailyStaffRules;assert(r&&typeof r.text==='string'&&r.text.length<=4000&&Number.isFinite(r.at)&&typeof r.actor==='string','업무 안내 형식 오류');}
 assert(Number.isSafeInteger(s.revision)&&s.revision>=0,'잘못된 버전입니다.');assert(s.settings&&typeof s.settings.clinicName==='string','설정이 없습니다.');EFF.validate(s);SAFE.validate(s);BOOK.validate(s);OPS.validate(s);NEXT.validate(s);FLOW.validate(s);HUB.validate(s);MG.validate(s);
 for(const [k,max]of [['clinicName',80],['department',40],['boardTitle',60],['phone',40],['address',180],['clinicNote',300]])if(s.settings[k]!==undefined)assert(typeof s.settings[k]==='string'&&s.settings[k].length<=max,'병원 설정 형식 오류입니다.');
 for(const t of s.therapies)if(t.visual!==undefined)therapyVisual(t.visual);
 if(s.settings.logoData!==undefined)W.logoInfo(s.settings.logoData);
 if(s.settings.quickTherapyIds!==undefined)assert(Array.isArray(s.settings.quickTherapyIds)&&s.settings.quickTherapyIds.length>=1&&s.settings.quickTherapyIds.length<=8&&new Set(s.settings.quickTherapyIds).size===s.settings.quickTherapyIds.length&&s.settings.quickTherapyIds.every(id=>s.therapies.some(t=>t.id===id)),'자주 쓰는 치료 설정이 올바르지 않습니다.');
 if(s.deletionArchive!==undefined){assert(Array.isArray(s.deletionArchive),'삭제 이력 형식 오류');const ids=new Set();for(const d of s.deletionArchive){assert(d&&typeof d.id==='string'&&!ids.has(d.id)&&['DELETE_PATIENT','DELETE_VISIT','DELETE_QUEUE'].includes(d.type)&&Number.isFinite(d.at)&&typeof d.actor==='string'&&typeof d.reason==='string'&&d.reason.trim()&&d.reason.length<=200,'삭제 이력 오류');ids.add(d.id);for(const k of ['patients','visits','sessions','queue','alerts','beds','appointments','journalEdits','closingChecks','policyHistory','manualEpisodes'])assert(Array.isArray(d[k]),'삭제 보관 자료 오류');}}
 W.validateEdits(s);SV.validate(s);POL.validate(s);
 if(s.schemaVersion<3)assert(!(s.journalEdits?.length)&&!s.sessions.some(t=>t.status==='removed'),'입력 삭제·출력 수정 기록은 데이터 형식 3이 필요합니다.');
 for(const t of s.sessions)if(t.status==='removed'){
  const r=t.removal;
  assert(r&&Number.isFinite(r.at)&&typeof r.actor==='string'&&r.actor&&typeof r.reason==='string'&&r.reason.trim()&&r.reason.length<=200&&t.runStartedAt===null&&t.deadlineAt===null&&!t.manualCompletedAt,'입력 삭제 기록 형식 오류');
  if(r.previousStatus==='ready')assert(t.startedAt===null&&t.endedAt===null&&t.activeMs===0,'미시행 삭제 기록 형식 오류');
  else assert(['running','paused','stopped'].includes(r.previousStatus)&&trackingMode(t)==='timer'&&Number.isFinite(t.startedAt)&&Number.isFinite(t.endedAt)&&t.startedAt<=t.endedAt&&t.endedAt<=r.at,'시작한 치료의 삭제 기록 형식 오류');
 }
 if(s.settings.appointmentHours!==undefined){const h=s.settings.appointmentHours;assert(h&&Number.isInteger(h.start)&&Number.isInteger(h.end)&&h.start>=0&&h.end<=1430&&h.start<h.end&&h.start%10===0&&h.end%10===0,'예약 표시 시간 설정 오류');}
 if(s.settings.recordTemplate!==undefined)validateRecordTemplate(s.settings.recordTemplate,s.therapies);
 for(const v of s.visits)if(v.recordNote!==undefined)assert(typeof v.recordNote==='string'&&v.recordNote.length<=500&&Number.isFinite(v.recordNoteAt),'기록표 메모 형식 오류입니다.');
 for(const b of s.beds)assert(b.areaId===undefined||CARE_AREAS.includes(b.areaId),'베드 구역 오류');
 if(s.settings.careAreas){for(const id of CARE_AREAS){const n=s.settings.careAreas[id];assert(typeof n==='string'&&n.trim()&&n.length<=24&&!/[\x00-\x1f\x7f<>]/.test(n),'구역 이름 오류');}assert(s.settings.careAreas.therapy!==s.settings.careAreas.manual,'구역 이름 중복');}
 assert(s.beds.length>=1&&s.beds.length<=40,'베드 개수 오류입니다.');assert(s.patients.length<=100000&&s.sessions.length<=200000,'백업 크기가 너무 큽니다.');
 for(const key of ['beds','therapies','patients','visits','sessions','alerts']){const seen=new Set();for(const x of s[key]){assert(typeof x.id==='string'&&!seen.has(x.id),'중복 또는 잘못된 ID입니다.');seen.add(x.id);}}
 const visitIndex=new Map(s.visits.map(v=>[v.id,v])),sessionIndex=new Map(s.sessions.map(t=>[t.id,t])),alarmSessions=new Set(s.alerts.map(a=>a.sessionId));
 assert(s.staff!==undefined||!s.beds.some(b=>b.staffId),'담당자 목록이 없는 베드 배정입니다.');
 if(s.staff!==undefined){
  assert(Array.isArray(s.staff)&&s.staff.length<=100,'담당자 목록 형식 오류입니다.');
  const ids=new Set(),users=new Set();for(const x of s.staff){assert(typeof x.id==='string'&&!ids.has(x.id)&&typeof x.name==='string'&&x.name.trim()&&x.name.length<=40&&/^#[0-9a-f]{6}$/i.test(x.color)&&typeof x.active==='boolean','담당자 정보 오류입니다.');ids.add(x.id);if(x.userId){assert(/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(x.userId),'담당자 계정 형식 오류입니다.');if(x.active){assert(!users.has(x.userId),'담당자 계정 중복입니다.');users.add(x.userId);}}}
  for(const b of s.beds)assert(!b.staffId||s.staff.some(x=>x.id===b.staffId&&x.active),'베드 담당자 오류입니다.');
 }
 if(s.closingChecks!==undefined){assert(Array.isArray(s.closingChecks),'마감 점검 목록 형식 오류입니다.');for(const x of s.closingChecks)assert(x&&validDate(x.date)&&Number.isFinite(x.at)&&['review','complete'].includes(x.status)&&x.counts&&typeof x.note==='string','마감 점검 기록 오류입니다.');}
 const charts=new Set();for(const p of s.patients){assert(typeof p.chart==='string'&&p.chart.length>0&&p.chart.length<=40&&!charts.has(p.chart),'차트번호 오류입니다.');assert(typeof p.name==='string'&&p.name.trim().length>0&&p.name.length<=50,'이름 오류입니다.');if(p.identityChanges!==undefined)assert(Array.isArray(p.identityChanges),'환자 수정 이력 형식 오류입니다.');if(p.clinicalMemo!==undefined)assert(typeof p.clinicalMemo==='string'&&p.clinicalMemo.length<=1000,'환자 특이사항 형식 오류');if(p.memoChanges!==undefined){assert(Array.isArray(p.memoChanges)&&p.memoChanges.length<=10000,'메모 이력 형식 오류');for(const e of p.memoChanges){assert(e&&Number.isFinite(e.at)&&typeof e.actor==='string'&&typeof e.visitId==='string','메모 이력 식별 오류');for(const key of ['before','after'])assert(e[key]&&typeof e[key].patientMemo==='string'&&e[key].patientMemo.length<=1000&&typeof e[key].visitNote==='string'&&e[key].visitNote.length<=500,'메모 변경 내용 오류');}}charts.add(p.chart);}
 for(const t of s.therapies){if(t.defaultMode!==undefined)assert(TRACKING_MODES.includes(t.defaultMode),'기본 기록 방식 오류입니다.');seconds(t.seconds);assert(typeof t.name==='string'&&t.name.length<=50&&ICONS.includes(t.icon)&&/^#[0-9a-f]{6}$/i.test(t.color),'치료 설정 오류입니다.');}
 for(const b of s.beds){assert(Number.isInteger(b.number)&&Number.isFinite(b.x)&&Number.isFinite(b.y),'베드 위치 오류입니다.');if(b.label!==undefined)assert(typeof b.label==='string'&&b.label.trim()===b.label&&b.label.length>0&&b.label.length<=24&&!/[\x00-\x1f\x7f]/.test(b.label),'베드 이름 형식 오류입니다.');if(b.visitId)assert((visitIndex.has(b.visitId)&&!visitIndex.get(b.visitId).dischargedAt&&visitIndex.get(b.visitId).patientId===b.patientId),'베드 방문 오류입니다.');}
 for(const t of s.sessions){seconds(t.plannedSec);if(t.originalPlannedSec!==undefined)seconds(t.originalPlannedSec);if(t.timeAdjustments!==undefined)assert(Array.isArray(t.timeAdjustments),'시간 변경 이력 형식 오류입니다.');assert(['ready','running','paused','completed','stopped','cancelled','removed'].includes(t.status),'타이머 상태 오류입니다.');assert(Number.isFinite(t.activeMs)&&t.activeMs>=0&&Number.isFinite(t.remainingMs)&&t.remainingMs>=0,'타이머 시간 오류입니다.');if(t.status==='running')assert(Number.isFinite(t.deadlineAt)&&Number.isFinite(t.runStartedAt)&&t.deadlineAt>=t.runStartedAt,'종료 시각 오류입니다.');assert(visitIndex.has(t.visitId),'치료 방문 오류입니다.');assert(typeof t.label==='string'&&ICONS.includes(t.icon)&&/^#[0-9a-f]{6}$/i.test(t.color),'치료 표시 오류입니다.');}


 // Check-only confirmations must never look like measured timer history.
 for(const t of s.sessions){
  if(t.trackingMode!==undefined)assert(TRACKING_MODES.includes(t.trackingMode),'치료 기록 방식 오류입니다.');
  for(const key of ['modeChanges','manualChecks'])if(t[key]!==undefined)assert(Array.isArray(t[key]),'체크·방식 변경 이력 오류입니다.');
  for(const e of t.modeChanges||[])assert(e&&Number.isFinite(e.at)&&typeof e.actor==='string'&&TRACKING_MODES.includes(e.from)&&TRACKING_MODES.includes(e.to)&&e.from!==e.to,'방식 변경 이력 오류입니다.');
  const events=t.manualChecks||[];
  for(let i=0;i<events.length;i++){const e=events[i];assert(e&&Number.isFinite(e.at)&&typeof e.actor==='string'&&e.actor&&e.action===(i%2?'undo':'complete'),'시행 체크 이력 오류입니다.');if(i)assert(e.at>=events[i-1].at,'시행 체크 시각 오류입니다.');if(e.action==='undo')assert(typeof e.reason==='string'&&e.reason.trim()&&e.previousAt===events[i-1].at&&e.previousBy===events[i-1].actor,'체크 취소 사유·원본 연결 오류입니다.');}
  if(trackingMode(t)==='check'){
   assert(['ready','completed','cancelled','removed'].includes(t.status)&&t.activeMs===0&&t.remainingMs===0&&t.startedAt===null&&t.runStartedAt===null&&t.deadlineAt===null,'시행 체크에 타이머 진행 값이 포함되었습니다.');
   if(t.status==='completed')assert(checked(t)&&t.endedAt===null&&events.at(-1)?.action==='complete'&&events.at(-1).at===t.manualCompletedAt&&events.at(-1).actor===t.manualCompletedBy,'시행 확인자·확인 시각이 없습니다.');
   else assert(!t.manualCompletedAt&&!t.manualCompletedBy&&(!events.length||events.at(-1).action==='undo'),'미완료 치료에 시행 완료 표시가 남아 있습니다.');
   assert(!alarmSessions.has(t.id),'시행 체크에는 종료 알림을 만들 수 없습니다.');
  }else assert(!t.manualCompletedAt&&!t.manualCompletedBy&&(!events.length||events.at(-1).action==='undo'),'타이머 기록에 수동 완료 표시가 남아 있습니다.');
 }
 for(const key of ['templates','queue'])if(s[key]!==undefined)assert(Array.isArray(s[key]),'추가 기능 백업 형식 오류: '+key);
 const bedNums=new Set(),activePatients=new Set(),activeVisits=new Set();
 for(const b of s.beds){assert(!bedNums.has(b.number)&&b.number>=1,'베드번호가 중복됩니다.');bedNums.add(b.number);assert(['ready','cleaning','maintenance'].includes(b.readiness||'ready'),'베드 준비 상태 오류');if(b.visitId){assert(!activeVisits.has(b.visitId)&&!activePatients.has(b.patientId),'환자 또는 방문이 여러 베드에 중복 배정되어 있습니다.');activeVisits.add(b.visitId);activePatients.add(b.patientId);}}
 const names=new Set();for(const b of s.beds){const n=bedLabel(b).toLocaleLowerCase('ko-KR');assert(!names.has(n),'베드 이름이 중복됩니다.');names.add(n);}
 const pids=new Set(s.patients.map(p=>p.id)),vids=new Set(s.visits.map(v=>v.id)),sids=new Set(s.sessions.map(t=>t.id));
 for(const v of s.visits){assert(pids.has(v.patientId)&&Number.isFinite(v.admittedAt),'방문 환자 연결 오류');if(!v.dischargedAt)assert(activeVisits.has(v.id),'입실 방문의 베드 연결이 없습니다.');}
 for(const t of s.sessions){assert(pids.has(t.patientId)&&vids.has(t.visitId)&&visitIndex.get(t.visitId).patientId===t.patientId,'치료 환자 연결 오류');if(['ready','paused','running'].includes(t.status))assert(activeVisits.has(t.visitId),'퇴실 방문에 미종료 치료가 있습니다.');}
 for(const a of s.alerts)assert(sids.has(a.sessionId)&&vids.has(a.visitId)&&sessionIndex.get(a.sessionId).visitId===a.visitId,'알림 연결 오류');
 const tids=new Set();for(const t of s.templates||[]){assert(typeof t.id==='string'&&!tids.has(t.id)&&typeof t.name==='string'&&t.name.trim()&&t.name.length<=60&&Array.isArray(t.items)&&t.items.length>=1&&t.items.length<=20,'묶음 형식 오류');tids.add(t.id);for(const i of t.items){assert(s.therapies.some(th=>th.id===i.therapyId),'묶음 치료 연결 오류');seconds(i.seconds);if(i.trackingMode!==undefined)assert(TRACKING_MODES.includes(i.trackingMode),'묶음 기록 방식 오류입니다.');}}
 assert(s.appointments===undefined||Array.isArray(s.appointments)&&s.appointments.length<=20000,'예약표 데이터 형식 오류입니다.');
 const appointmentIds=new Set(),activeAppointmentKeys=new Set();for(const a of s.appointments||[]){
  assert(a&&typeof a.id==='string'&&!appointmentIds.has(a.id)&&validDate(a.date)&&typeof a.time==='string'&&(!a.time||/^([01]\d|2[0-3]):[0-5]\d$/.test(a.time)),'예약표 날짜·시간 오류');appointmentIds.add(a.id);
  assert(typeof a.chart==='string'&&a.chart.length>0&&a.chart.length<=40&&typeof a.name==='string'&&a.name.trim()&&a.name.length<=50,'예약표 환자정보 오류');
  for(const [key,max] of [['body',150],['therapy',120],['note',160]])assert(typeof a[key]==='string'&&a[key].length<=max,'예약표 상세 내용 오류');
  assert(['scheduled','queued','admitted','cancelled'].includes(a.status)&&Number.isFinite(a.createdAt)&&Number.isFinite(a.updatedAt),'예약표 상태·시각 오류');
  if(a.sheetTreatment){
   const t=a.sheetTreatment;
   assert(s.patients.some(p=>p.id===a.patientId&&p.chart===a.chart)&&(typeof t.original==='string'&&t.original.length<=120)&&typeof t.therapyId==='string'&&typeof t.label==='string'&&['pending','none','unclassified','confirmed','not-free'].includes(t.freeState)&&typeof t.freeMark==='string'&&t.freeMark.length<=15&&Number.isFinite(t.createdAt)&&Number.isFinite(t.updatedAt),'예약 치료 연결 오류');
   for(const n of [t.sourceCount,t.countOverride])assert(n==null||Number.isSafeInteger(n)&&n>=0&&n<=9999,'예약 치료 횟수 오류');
   assert(Array.isArray(a.sheetHistory??[]),'예약 치료 변경 이력 오류');
  }
  const identity=a.date+'|'+a.chart+'|'+a.time;if(a.status!=='cancelled'){assert(!activeAppointmentKeys.has(identity),'예약표 중복');activeAppointmentKeys.add(identity);}
  if(a.status==='queued')assert(s.queue?.some(q=>q.id===a.queueId&&q.status==='waiting'&&q.chart===a.chart),'대기 예약 연결 오류');
  if(a.status==='admitted')assert(s.visits.some(v=>v.id===a.visitId),'예약 방문 연결 오류');
 }
 for(const x of [...(s.queue||[]),...s.visits])if(x.away)assert(['검사','진료','화장실','기타'].includes(x.away.reason)&&typeof x.away.note==='string'&&x.away.note.length<=80&&Number.isFinite(x.away.since)&&typeof x.away.actor==='string'&&(x.away.expectedAt===null||Number.isSafeInteger(x.away.expectedAt)&&x.away.expectedAt>=x.away.since),'임시 이탈 기록 오류');
 const assigned186=new Set();
 for(const q of s.queue)if(q.admission186){
  const a=q.admission186;
  assert(['sent','moving','away','back','cancelled','in'].includes(a.status)&&Number.isSafeInteger(a.calledAt)&&Number.isSafeInteger(a.changedAt)&&typeof a.by==='string'&&typeof a.reason==='string'&&typeof a.bedId==='string'&&Array.isArray(a.history)&&a.history.length<=12&&a.history.every(x=>x&&typeof x==='object'&&Number.isSafeInteger(x.changedAt)),'입실 안내 형식 오류');
  if(q.status==='waiting'&&a.bedId){
   assert(!assigned186.has(a.bedId)&&s.beds.some(b=>b.id===a.bedId&&!b.visitId&&!b.patientId&&(b.readiness||'ready')==='ready'),'입실 사전 지정 상태를 확인하세요.');
   assigned186.add(a.bedId);
  }
 }
 const qids=new Set(),qcharts=new Set();for(const q of s.queue||[]){assert(typeof q.id==='string'&&!qids.has(q.id)&&typeof q.name==='string'&&q.name.length>0&&q.name.length<=50&&typeof q.chart==='string'&&(q.chart.length>0||q.identityStatus==='unresolved')&&q.chart.length<=40&&['waiting','admitted','cancelled'].includes(q.status)&&Number.isFinite(q.createdAt),'대기 환자 형식 오류');if(q.plannedTherapies!==undefined)assert(Array.isArray(q.plannedTherapies)&&q.plannedTherapies.length<=50&&q.plannedTherapies.every(x=>typeof x==='string'),'접수 치료 형식 오류');qids.add(q.id);if(q.status==='waiting'&&q.chart){assert(!qcharts.has(q.chart),'대기 차트번호 중복');qcharts.add(q.chart);}}
 if(s.requests!==undefined){assert(Array.isArray(s.requests)&&s.requests.length<=4096,'요청 중복 방지 기록 형식 오류');const ids=new Set();for(const q of s.requests){assert(q&&/^[a-f0-9-]{36}$/i.test(q.id)&&!ids.has(q.id)&&typeof q.actor==='string'&&/^[a-f0-9]{64}$/.test(q.fingerprint)&&Number.isFinite(q.at)&&Number.isSafeInteger(q.revision),'요청 중복 방지 기록 오류');ids.add(q.id);}}
 return true;
}
// Keep stable IDs when combining live rows with historical pages.
function recentTreatment(s,chart,name){
 const p=s.patients.find(p=>p.chart===chart&&p.name===name);if(!p)return null;
 let v;
 for(const t of s.visits)if(t.patientId===p.id&&t.dischargedAt&&(!v||t.admittedAt>v.admittedAt))v=t;
 if(!v)return null;
 const seen=new Set(),items=s.sessions.filter(t=>t.visitId===v.id&&!['removed','cancelled'].includes(t.status)&&(t.startedAt!=null||checked(t))&&!t.parentId&&s.therapies.some(th=>th.id===t.therapyId&&th.active)).filter(t=>{if(seen.has(t.therapyId))return false;seen.add(t.therapyId);return true;}).map(t=>({therapyId:t.therapyId,seconds:t.plannedSec,trackingMode:trackingMode(t),label:t.label}));
 return {visitId:v.id,at:v.admittedAt,body:v.body||'',items};
}
// Identity is safe only for recursively frozen server-side history. Keep
// all mutable rows in both input sets. NEXT still computes and bounds the
// full undo record, including additions and edits to historical patients.
function recordUndo191(before,after,c,at,actor){
 if(!NEXT.LABELS[c.type]||before.visits.length<128||!['ADMIT','QUEUE_ADD'].includes(c.type))return NEXT.record(before,after,c,at,actor,{uuid});
 const a={...before},b={...after};
 for(const k of ['visits','patients','sessions']){
  const x=before[k],y=after[k];
  a[k]=x.filter((row,i)=>row!==y[i]||!Object.isFrozen(row));
  b[k]=y.filter((row,i)=>row!==x[i]||!Object.isFrozen(row));
 }
 NEXT.record(a,b,c,at,actor,{uuid});
 if(b.undoRecords)after.undoRecords=b.undoRecords;
 if(b.undoHeads)after.undoHeads=b.undoHeads;
}
function waited191(row,at){
 const span=Math.max(0,at-row.createdAt);
 const away=row.away?.since?Math.max(0,at-row.away.since):0;
 return Math.max(0,span-away-(Number.isFinite(row.excluded191)?Math.max(0,row.excluded191):0));
}
function canUndoStart191(t,actor,at){
 const token=t?.start191;
 return !!token&&!!actor&&token.actor===actor&&t.status==='running'&&t.runStartedAt===token.at&&t.startedAt===token.at&&t.deadlineAt===token.deadline&&t.deadlineAt>at&&at>=token.at&&at-token.at<30000;
}
const api={waited191,canUndoStart191,normalizeState,appointmentOverlap,canRemoveTreatment,recentTreatment,CARE_AREAS,bedArea,areaName,alertBed,alertBedLabel,nearEnd:NEXT.near,services:SV,workflow:W,policy:POL,TRACKING_MODES,trackingMode,catalogMode,checked,sessionDay,RECORD_KINDS,JOURNAL_ABBREVIATIONS,defaultRecordTemplate,validateRecordTemplate,VERSION,DEFAULT_THERAPIES,ICONS,bedLabel,therapyInitial,copy,uuid,day,createState,reduce,remaining,elapsed,validate,staffName,maskName,maskChart,alertStaffId,normalizeRoute,shouldNotify,validDate,closingReview};
if(typeof module!=='undefined'&&module.exports)module.exports=api;else root.PTCore=api;
})(typeof window!=='undefined'?window:globalThis);
