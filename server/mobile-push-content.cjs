'use strict';

const C=require('../src/core.js');
const stations={therapy:'물리치료실',manual:'도수치료실',frontdesk:'안내데스크',radiology:'방사선실'};
const clean=(value,max=60)=>typeof value==='string'?value.normalize('NFC').replace(/[\p{Cc}\p{Cf}]/gu,' ').replace(/\s+/g,' ').trim().slice(0,max):'';
const nameOf=value=>clean(value,50);
const roomName=(state,id)=>C.CARE_AREAS.includes(id)?clean(C.areaName(state,id)):stations[id]||'';
const detailed=prefs=>prefs?.preview===true&&[1,2].includes(prefs.previewVersion);

function completionId(session){
 if(!C.checked(session)||!Number.isSafeInteger(session.manualCompletedAt)||session.manualCompletedAt<=0)return null;
 return session.id+':'+session.cycle+':'+session.manualCompletedAt;
}

function resolveTreatment(state,event){
 const manual=event.kind==='completion';
 const alert=manual?null:state.alerts.find(row=>row.id===event.id);
 const session=state.sessions.find(row=>row.id===(manual?event.sessionId:alert?.sessionId));
 if(manual&&(!session||completionId(session)!==event.id))return null;
 if(!manual){
  if(!alert||alert.ackAt)return null;
  if(!session)return alert.sessionId?null:{routingAlert:alert};
  if(C.trackingMode(session)!=='timer'||session.status!=='completed'||session.cycle!==alert.cycle||
     event.id!==session.id+':'+session.cycle||session.endedAt!==alert.at)return null;
 }
 const routingAlert=alert||{sessionId:session.id,bedId:session.bedId,staffId:session.staffId||null};
 const visit=(state.visits||[]).find(row=>row.id===session.visitId);
 const patient=(state.patients||[]).find(row=>row.id===session.patientId);
 if(!visit||!patient||visit.patientId!==patient.id||(!manual&&alert.visitId!==visit.id))return {routingAlert};
 const name=nameOf(patient.name),therapy=clean(session.label);
 if(!name||!therapy||(!manual&&clean(alert.therapy)!==therapy))return {routingAlert};
 const bed=(state.beds||[]).find(row=>row.id===routingAlert.bedId);
 const bedNumber=manual?session.bedNumber:alert.bedNumber;
 const number=Number.isInteger(bedNumber)&&bedNumber>0?bedNumber:null;
 const linkedBed=bed?.visitId===visit.id&&bed.patientId===patient.id;
 return {routingAlert,name,therapy,number,bedLabel:linkedBed?clean(C.bedLabel(bed)):undefined,bedNumber:linkedBed&&bed.number===number?number:undefined,seconds:session.plannedSec};
}

function queuePatient(state,q,calledAt){
 if(!q||q.identityStatus==='unresolved'||q.nameChanges?.some(change=>change.at>=calledAt))return null;
 const candidates=(state.patients||[]).filter(p=>q.chart&&p.chart===q.chart);
 if(q.identityPatientId)return candidates.find(p=>p.id===q.identityPatientId&&nameOf(p.name)===nameOf(q.name))||null;
 if(!candidates.length&&q.chart&&q.identityStatus===undefined)return q;
 return candidates.length===1&&nameOf(candidates[0].name)===nameOf(q.name)?candidates[0]:null;
}

function callContent(state,event,prefs){
 const ref=event.callRef, target=roomName(state,event.station)||'업무';
 if(!ref)return {title:target+' 호출',body:'앱에서 호출 내용을 확인하세요.'};
 let name='',source='',bedNumber=null,therapy=[],ticket='',callText='';
 if(ref.type==='queue'){
  const row=(state.queue||[]).find(q=>q.id===ref.id&&q.lastCalledAt===ref.at&&q.callStation===event.station);
  if(row){
   source=roomName(state,row.lastCallSourceStation);
   ticket=/^\d{1,8}$/.test(row.lastCallTicket||'')?String(row.lastCallTicket):'';
   name=ticket?'':nameOf(queuePatient(state,row,ref.at)?.name);
   if(name)therapy=(row.plannedTherapies||[]).map(id=>clean((state.therapies||[]).find(t=>t.id===id)?.name)).filter(Boolean);
  }
 }else if(ref.type==='desk'){
  const row=(state.deskCallStatuses||[]).find(r=>r.id===ref.id&&r.at===ref.at&&r.targetStation===event.station);
  if(row){
   source=roomName(state,row.sourceStation);
   const receipt=(state.callRegistrationReceipts||[]).find(r=>r.at===row.at&&r.actor===row.actor&&(r.result?.id===row.id||r.result?.payload?.id===row.id));
   const link=receipt?.result.registration;
   if(link?.queueId){
    const q=(state.queue||[]).find(item=>item.id===link.queueId);
    const number=/^대기번호 (\d{1,8})번$/.exec(row.callName||'');
    if(number&&q&&String(q.publicTicket)===number[1])ticket=number[1];
    if(q&&state.settings?.numberCalls===true&&q.publicTicketDate===C.day(row.at)&&/^\d{1,8}$/.test(q.publicTicket||''))ticket=String(q.publicTicket);
    if(!ticket&&!number&&q&&nameOf(q.name)===nameOf(row.callName)){
     name=nameOf(queuePatient(state,q,ref.at)?.name);
     if(name)therapy=(q.plannedTherapies||[]).map(id=>clean((state.therapies||[]).find(t=>t.id===id)?.name)).filter(Boolean);
    }
   }else if(link?.bedId&&link.visitId){
    const b=(state.beds||[]).find(item=>item.id===link.bedId&&item.visitId===link.visitId);
    const v=(state.visits||[]).find(item=>item.id===b?.visitId&&item.admittedAt<=row.at);
    const p=v&&(state.patients||[]).find(item=>item.id===v.patientId&&(!b.patientId||b.patientId===item.id));
    if(p&&nameOf(p.name)===nameOf(row.callName)){
     name=nameOf(p.name);
     bedNumber=Number.isInteger(b.number)&&b.number>0?b.number:null;
     therapy=state.sessions.filter(t=>t.visitId===v.id&&t.patientId===p.id&&['running','paused'].includes(t.status)).map(t=>clean(t.label)).filter(Boolean);
    }
   }
   if(prefs.previewVersion===2&&(name||row.mobileCallKind==='staff'))callText=clean(row.callText,160);
   if(row.mobileCallKind==='staff')return {title:target+' 직원 호출',body:[source?source+'에서 직원 호출을 보냈습니다.':'앱에서 직원 호출을 확인하세요.',callText].filter(Boolean).join(' · ')};
  }
 }
 const subject=name?name+' 환자':ticket?'대기번호 '+ticket+'번':'';
 const context=[bedNumber?bedNumber+'번 베드':'',...[...new Set(therapy)].slice(0,3)].filter(Boolean);
 const body=(source?source+'에서 ':'')+(subject?subject+'의 호출을 보냈습니다.':'호출을 보냈습니다. 앱에서 확인하세요.');
 return {title:(subject?subject+' · ':'')+target+' 호출',body:[body,...context,callText].filter(Boolean).join(' · ')};
}

function payload(event,state,prefs,tag,type){
 const base={kind:event.kind,eventId:event.id,tag};
 if(event.kind==='dock-reminder')return {...base,title:'RE:FOUM 환자 확인 알림',body:'로그인 후 간편 업무에서 확인하세요.'};
 if(event.kind==='test')return {...base,title:'RE:FOUM 푸시 테스트',body:'테스트 알림입니다. 실제 환자 정보가 포함되지 않습니다.'};
 if(event.kind==='call'){
  const content=detailed(prefs)?callContent(state,event,prefs):{title:type==='waiting'?'RE:FOUM 환자 호출':type==='staff'?'RE:FOUM 직원 호출':'RE:FOUM 새 호출',body:'앱에서 호출 내용을 확인하세요.'};
  return {...base,...content,title:content.title+(event.escalated?' 재알림':''),callRef:event.callRef};
 }
 const other={message:'직원 메시지',urgent:'긴급 업무 요청',notice:'일반 안내'};
 if(Object.hasOwn(other,event.kind))return {...base,title:'RE:FOUM '+other[event.kind],body:'앱에서 내용을 확인하세요.'};
 const completed=event.kind==='completion';
 const info=resolveTreatment(state,event);
 const status=completed?'시행 완료 기록':'종료 예정시간 도달';
 const body=completed?'담당자가 시행 완료를 기록했습니다.':'설정 시간이 지났습니다. 실제 치료 완료 여부를 확인하세요.';
 const safe={...base,title:'RE:FOUM 치료 '+status,body,bedNumber:info?.bedNumber};
 if(!detailed(prefs)||!info?.name)return safe;
 const duration=!completed&&Number.isFinite(info.seconds)&&info.seconds>0&&info.seconds%60===0?' ('+info.seconds/60+'분)':'';
 return {...safe,title:info.name+' 환자 · '+info.therapy+' '+status,body:[info.bedLabel||'',info.therapy+duration,body].filter(Boolean).join(' · ')};
}

module.exports={completionId,detailed,payload,resolveTreatment,callContent};
