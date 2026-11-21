/* Explicit clinic-entered service specifications. Not a tariff lookup or device measurement. */
(function(root){'use strict';
const fail=(ok,msg)=>{if(!ok)throw Error(msg);},clone=x=>JSON.parse(JSON.stringify(x));
const IDS={manual:'manual',shockwave:'shockwave',spray:'spray'};
const SPECIAL=[
 {id:'manual',name:'도수치료',icon:'manual',color:'#178c9b',seconds:1800,active:true,defaultMode:'timer',serviceKind:'manual',serviceDefaults:{feeWon:43850,shots:null,durationMinutes:30}},
 {id:'shockwave',name:'체외충격파치료',icon:'shockwave',color:'#4289c9',seconds:60,active:true,defaultMode:'check',serviceKind:'shockwave',serviceDefaults:{feeWon:null,shots:null,durationMinutes:null}},
 {id:'spray',name:'신장분사치료',icon:'spray',color:'#8a62ca',seconds:60,active:true,defaultMode:'check',serviceKind:'spray',serviceDefaults:{feeWon:null,shots:null,durationMinutes:null}}
];
function kind(t){return t?.serviceKind||IDS[t?.therapyId||t?.id]||t?.serviceDetails?.kind||null;}
function number(v,max,label,positive=false){if(v===undefined||v===null||v==='')return null;fail(typeof v==='number'&&Number.isSafeInteger(v)&&v>=(positive?1:0)&&v<=max,label+' 값을 올바르게 입력하세요.');return v;}
function normalize(k,value={}){
 fail(Object.values(IDS).includes(k),'지원하지 않는 세부 치료입니다.');fail(value&&typeof value==='object'&&!Array.isArray(value),'세부값 형식 오류');
 const fee=number(value.feeWon,100000000,'비용(원)'),shots=number(value.shots,10000000,'타수',true),mins=number(value.durationMinutes,240,'시간(분)',true);
 if(k==='manual'){fail(fee===null||fee===43850,'도수치료 비용은 43,850원 고정입니다.');fail(mins===null||mins===30,'도수치료 시간은 30분 고정입니다.');fail(shots===null,'도수치료에는 타수를 입력하지 않습니다.');return {kind:k,feeWon:43850,shots:null,durationMinutes:30};}
 if(k==='shockwave'){fail(mins===null,'체외충격파 세부값은 비용과 타수입니다.');return {kind:k,feeWon:fee,shots,durationMinutes:null};}
 fail(shots===null,'신장분사치료에는 타수를 입력하지 않습니다.');return {kind:k,feeWon:fee,shots:null,durationMinutes:mins};
}
function defaults(th){const k=kind(th);return k?normalize(k,th.serviceDefaults||{}):null;}
function upgrade(s){let changed=false;for(const x of SPECIAL)if(!s.therapies.some(th=>th.id===x.id)){s.therapies.push(clone(x));changed=true;}return changed;}
function currentCatalog(s){return SPECIAL.every(x=>s.therapies.some(th=>th.id===x.id));}
function attach(t,th,value){const k=kind(th);if(!k)return t;const d=normalize(k,{...defaults(th),...(value||{})});t.serviceDetails=d;t.serviceChanges=[];if(d.durationMinutes!==null){t.plannedSec=d.durationMinutes*60;t.originalPlannedSec=t.plannedSec;t.catalogSeconds=t.plannedSec;t.remainingMs=t.trackingMode==='check'?0:t.plannedSec*1000;}return t;}
function assertReady(t){const d=t.serviceDetails;if(!d)return;fail(d.feeWon!==null,'먼저 비용·타수·시간 메뉴에서 비용을 입력하세요 (Free여도 기준 비용을 보존합니다).');if(d.kind==='shockwave')fail(d.shots!==null,'체외충격파 타수를 먼저 입력하세요.');if(d.kind==='spray')fail(d.durationMinutes!==null,'신장분사 치료 시간을 먼저 입력하세요.');}
function setDetails(t,value,reason,actor,at){fail(t.status!=='removed'&&t.status!=='cancelled','삭제·미시행 항목은 수정할 수 없습니다.');const k=kind(t);fail(k,'세부값 관리 대상이 아닙니다.');const before=clone(t.serviceDetails||normalize(k,{})),after=normalize(k,{...before,...value});if(JSON.stringify(before)===JSON.stringify(after))return false;
 fail(typeof reason==='string'&&reason.trim()&&reason.length<=200,'세부값 변경 사유를 입력하세요 (200자 이하).');
 const durationChanged=after.durationMinutes!==before.durationMinutes;
 if(durationChanged){fail(t.status==='ready'&&t.startedAt===null&&!t.manualCompletedAt,'시작·시행한 치료 시간은 세부값에서 바꿀 수 없습니다. 실제 기록을 보존하고 중도종료 또는 새 항목을 사용하세요.');fail(after.durationMinutes!==null,'설정된 시간은 비울 수 없습니다.');t.originalPlannedSec??=t.plannedSec;t.plannedSec=after.durationMinutes*60;t.remainingMs=t.trackingMode==='check'?0:t.plannedSec*1000;}
 t.serviceDetails=after;(t.serviceChanges??=[]).push({at,actor,reason:reason.trim(),before,after:clone(after)});return true;
}
function blockIndependentTime(t){if(['manual','spray'].includes(t.serviceDetails?.kind))throw Error(t.serviceDetails.kind==='manual'?'도수치료는 비용 43,850원·시간 30분 고정입니다.':'신장분사 시간은 시작 전 비용·시간 메뉴에서 변경하세요. 시작 후에는 중도종료 사유를 기록합니다.');}
function setFree(v,flag,reason,actor,at){fail(typeof flag==='boolean','Free 선택값 오류');fail(typeof reason==='string'&&reason.trim()&&reason.length<=200,'원장님 처방 확인 등 Free 설정·해제 사유를 입력하세요.');const before=v.isFree===true;if(before===flag)return false;v.isFree=flag;(v.freeChanges??=[]).push({at,actor,reason:reason.trim(),before,after:flag});return true;}
function setSessionFree(t,flag,reason,actor,at){
 fail(typeof flag==='boolean','치료별 Free 선택값 오류');
 fail(typeof reason==='string'&&reason.trim()&&reason.length<=200,'Free 변경 사유를 입력하세요 (200자 이내).');
 const before=t.isFree===true;if(before===flag)return false;
 t.isFree=flag;(t.freeChanges??=[]).push({at,actor,reason:reason.trim(),before,after:flag});return true;
}
function rowPolicy(g){
 g.isFree=g.visits.length>0&&g.visits.every(v=>v.isFree===true);
 const full=g.visits.some(v=>v.isFree===true),visitMap=new Map(g.visits.map(v=>[v.id,v]));
 const partial=g.sessions.filter(t=>t.isFree===true&&!visitMap.get(t.visitId)?.isFree&&t.status!=='removed');
 g.hasFree=full||partial.length>0;g.mixedFree=g.hasFree&&!g.isFree;
 g.partialFreeLabels=[...new Set(partial.map(t=>t.label))];
 return g;
}
function outputSessions(g){const visits=new Map(g.visits.map(v=>[v.id,v]));return g.sessions.filter(t=>!visits.get(t.visitId)?.isFree&&!t.isFree);}
function notePrefix(g){
 if(g.isFree)return 'Free';
 const parts=[];if(g.visits.some(v=>v.isFree))parts.push('일부 방문');
 if(g.partialFreeLabels?.length)parts.push(...g.partialFreeLabels);
 return parts.length?'Free ('+parts.join(' / ')+')':'';
}
function applyFreePolicy(report){for(const g of report.rows){rowPolicy(g);if(!g.hasFree)continue;const tag=notePrefix(g);
  for(let i=0;i<report.columns.length;i++){const c=report.columns[i];if(g.isFree&&c.kind==='therapy')g.values[i]='';if(c.kind==='note'){let n=String(g.values[i]||'');if(!n.startsWith(tag))n=tag+(n?' · '+n:'');g.values[i]=n;g.note=n;}}
 }return report;}
function money(v){return v===null||v===undefined?'미입력':Number(v).toLocaleString('ko-KR')+'원';}
function description(t){const d=t.serviceDetails;if(!d)return '';return [money(d.feeWon),d.kind==='shockwave'?(d.shots===null?'타수 미입력':d.shots.toLocaleString('ko-KR')+'타'):d.durationMinutes===null?'시간 미입력':d.durationMinutes+'분'+(d.kind==='manual'?' 고정':'')].join(' · ');}
function validate(s){
 if(s.schemaVersion<4)fail(!s.visits.some(v=>v.isFree!==undefined||v.freeChanges?.length)&&!s.sessions.some(t=>t.serviceDetails||t.serviceChanges?.length),'Free·치료 세부값은 데이터 형식 4가 필요합니다.');
 const actor=e=>fail(e&&Number.isFinite(e.at)&&typeof e.actor==='string'&&e.actor&&typeof e.reason==='string'&&e.reason.trim()&&e.reason.length<=200,'변경 이력 시각·작성자·사유 오류');
 for(const th of s.therapies){if(kind(th)==='manual')fail(th.seconds===1800,'도수치료 기본 시간은 30분이어야 합니다.');if(th.serviceKind!==undefined)fail(Object.values(IDS).includes(th.serviceKind),'치료 종류 오류');if(th.serviceDefaults!==undefined){fail(!!kind(th),'세부값 종류 오류');normalize(kind(th),th.serviceDefaults);}}
 for(const v of s.visits){if(v.isFree===true)fail(v.freeChanges?.length>0,'Free 확인 이력이 없습니다.');if(v.isFree!==undefined)fail(typeof v.isFree==='boolean','Free 형식 오류');if(v.freeChanges!==undefined){fail(Array.isArray(v.freeChanges)&&v.freeChanges.length<=10000,'Free 이력 형식 오류');let last=false;for(const e of v.freeChanges){actor(e);fail(typeof e.before==='boolean'&&typeof e.after==='boolean'&&e.before===last&&e.before!==e.after,'Free 이력 연결 오류');last=e.after;}fail(last===(v.isFree===true),'Free 값·이력 불일치');}}
 for(const t of s.sessions){
  if(t.isFree!==undefined)fail(typeof t.isFree==='boolean','치료별 Free 형식 오류');
  if(t.isFree===true)fail(Array.isArray(t.freeChanges)&&t.freeChanges.length>0,'치료별 Free 변경 이력이 없습니다.');
  if(t.freeChanges!==undefined){fail(Array.isArray(t.freeChanges)&&t.freeChanges.length<=10000,'치료별 Free 변경 이력 오류');let last=false;for(const e of t.freeChanges){actor(e);fail(typeof e.before==='boolean'&&typeof e.after==='boolean'&&e.before===last&&e.before!==e.after,'치료별 Free 변경 이력 연결 오류');last=e.after;}fail(last===(t.isFree===true),'치료별 Free 값·이력 불일치');}
  if(t.serviceDetails){const d=normalize(kind(t),t.serviceDetails);fail(JSON.stringify(d)===JSON.stringify(t.serviceDetails),'치료 세부값에 지원하지 않는 값이 있습니다.');if(['manual','spray'].includes(d.kind)&&d.durationMinutes!==null)fail(t.plannedSec===d.durationMinutes*60,'치료 시간과 타이머 설정이 다릅니다.');if(t.status==='running'||t.status==='paused'||t.status==='completed')assertReady(t);}
  if(t.serviceChanges!==undefined){fail(Array.isArray(t.serviceChanges)&&t.serviceChanges.length<=10000,'세부값 이력 형식 오류');let previous=null;for(const e of t.serviceChanges){actor(e);const before=normalize(kind(t),e.before),after=normalize(kind(t),e.after);if(previous)fail(JSON.stringify(previous)===JSON.stringify(before),'세부값 이력 연결 오류');previous=after;}if(previous)fail(JSON.stringify(previous)===JSON.stringify(t.serviceDetails),'세부값 이력·현재값 불일치');}}
 return true;
}
const api={SPECIAL,kind,defaults,normalize,upgrade,currentCatalog,attach,assertReady,setDetails,blockIndependentTime,setFree,setSessionFree,rowPolicy,outputSessions,notePrefix,applyFreePolicy,money,description,validate};
if(typeof module!=='undefined'&&module.exports)module.exports=api;else root.PTServices=api;
})(typeof window!=='undefined'?window:globalThis);
