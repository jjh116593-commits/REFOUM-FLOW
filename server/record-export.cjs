const {createHash}=require('node:crypto');
const day=t=>Number.isFinite(t)&&t>0?new Date(t+32400000).toISOString().slice(0,10):'';
const clock=t=>Number.isFinite(t)&&t>0?new Date(t+32400000).toISOString().slice(11,16):'';
function recordExport(state,date,sync){
 if(!/^\d{4}-\d{2}-\d{2}$/.test(date)||!Number.isFinite(Date.parse(date))||new Date(date).toISOString().slice(0,10)!==date)throw Error('날짜를 확인하세요.');
 const kinds={manual:'manual',shockwave:'eswt',spray:'spray'},groups=[],withdrawnVisits=[];
 for(const v of state.visits||[]){if(day(v.admittedAt)!==date)continue;const p=(state.patients||[]).find(p=>p.id===v.patientId);if(!p)continue;
 const sessions=(state.sessions||[]).filter(t=>t.visitId===v.id&&!['removed','cancelled','skipped'].includes(t.status)&&!t.removedAt&&!t.isFree&&!v.isFree);const cards=[];let hasEligiblePrescription=false;
 for(const t of sessions){const catalog=(state.therapies||[]).find(x=>x.id===t.therapyId);const key=kinds[t.serviceDetails?.kind||catalog?.serviceKind||t.therapyId];if(!key)continue;
 hasEligiblePrescription=true;
 if(t.status!=='completed')continue;
 const checkedAt=t.trackingMode==='check'?(t.actualCheck?.forCheckAt===t.manualCompletedAt?t.actualCheck?.at:t.manualCompletedAt):null;
 const startAt=t.recordedTimes?.start??t.startedAt,endAt=t.recordedTimes?.end??(checkedAt||t.endedAt);
 const detail=t.serviceDetails||{},start=clock(startAt),end=clock(endAt),duration=t.activeMs>0?String(Math.round(t.activeMs/60000*10)/10):'';
 const data={patientName:p.name,chartNumber:p.chart,treatmentDate:date,painBefore:'',painAfter:'',painScale:'VAS',startTime:start,endTime:end,endNextDay:start&&end&&day(endAt)!==day(startAt)?'yes':'',duration,practitioner:t.staffName||v.staffName||'',therapist:t.staffName||v.staffName||'',cost:(t.isFree||v.isFree)?'0':Number.isFinite(detail.feeWon)?String(detail.feeWon):''};
 if(key==='manual')Object.assign(data,{sites:(t.body||v.body)?['기타']:[],siteOther:t.body||v.body||'',techniques:[],techniqueDetail:'',romBefore:'',romAfter:'',mmtBefore:'',mmtAfter:''});else Object.assign(data,{site:t.body||v.body||'',painBeforeStatus:'pending',painAfterStatus:'pending',painBeforeReason:'',painAfterReason:''});
 if(key==='eswt'&&Number.isFinite(detail.shots))data.totalPulses=String(detail.shots);
 cards.push({key,sourceId:t.id,label:t.label,prescription:{therapyId:t.therapyId,body:t.body||v.body||'',details:detail},data,note:[...new Set([v.chartingMemo,v.note,t.note].filter(Boolean))].join(' / '),timeWarning:!start||!end?'치료 시작·종료 시각을 직접 확인하세요.':''});}
 if(!hasEligiblePrescription)withdrawnVisits.push({visitId:v.id,patientName:p.name,chartNumber:p.chart,date,cards:[],withdrawn:true});
 if(cards.length)groups.push({visitId:v.id,patientName:p.name,chartNumber:p.chart,date,admitted:clock(v.admittedAt),discharged:clock(v.dischargedAt),chartingMemo:v.chartingMemo||'',patientId:p.id,journalEdited:(state.journalEdits||[]).some(e=>e.date===date&&(e.visitIds||[]).includes(v.id)),cards});
 }
 for(const g of groups)g.fingerprint=prescriptionFingerprint(g);
 return {schema:'refoum-flow-record/v1',date,revision:state.revision,lastSyncedAt:sync?.lastSeen||null,lanConnected:!!sync?.active,groups,withdrawnVisits};
}

function recordRange(state,from,to,sync){
 const valid=d=>/^\d{4}-\d{2}-\d{2}$/.test(d)&&Number.isFinite(Date.parse(d))&&new Date(d).toISOString().slice(0,10)===d;
 if(!valid(from)||!valid(to)||from>to)throw Error('시작일과 종료일을 확인하세요.');
 if((Date.parse(to)-Date.parse(from))/86400000>92)throw Error('한 번에 최대 93일을 조회할 수 있습니다.');
 const groups=[],withdrawnVisits=[];for(let t=Date.parse(from);t<=Date.parse(to);t+=86400000){const d=recordExport(state,new Date(t).toISOString().slice(0,10),sync);groups.push(...d.groups);withdrawnVisits.push(...d.withdrawnVisits);}
 return {schema:'refoum-flow-record/v1',date:from,from,to,revision:state.revision,lastSyncedAt:sync?.lastSeen||null,lanConnected:!!sync?.active,groups,withdrawnVisits};
}

function canonical(x){return Array.isArray(x)?x.map(canonical):x&&typeof x==='object'?Object.fromEntries(Object.keys(x).sort().map(k=>[k,canonical(x[k])])):x;}
function prescriptionFingerprint(g){return createHash('sha256').update(JSON.stringify(canonical({visitId:g.visitId,patientId:g.patientId,patientName:g.patientName,chartNumber:g.chartNumber,date:g.date,cards:g.cards.map(c=>({key:c.key,sourceId:c.sourceId,label:c.label,prescription:c.prescription,data:c.data,note:c.note})).sort((a,b)=>a.sourceId.localeCompare(b.sourceId))}))).digest('hex');}

module.exports={recordExport,recordRange,prescriptionFingerprint};
