'use strict';

const C=require('../src/core.js');
const {has}=require('./permissions.cjs');
const {pushAllowed}=require('./routing.cjs');
const {resolveTreatment,completionId,callContent}=require('./mobile-push-content.cjs');
const types={treatment:15,waiting:10,staff:10,message:120,urgent:30,notice:720};
const permissions={treatment:'view',waiting:'call',staff:'call',message:'message',urgent:'message',notice:'view'};
const tokenFormat=/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;

function settings(p={}){
 return Object.fromEntries(Object.entries(types).map(([type,minutes])=>{
  const saved=p.types?.[type]||{};
  const legacy=type==='treatment'?p.treatments:type==='waiting'||type==='staff'?p.calls:false;
  return [type,{enabled:saved.enabled??!!legacy,quiet:saved.quiet===true,vibrate:saved.vibrate===true,
   important:saved.important??type==='treatment',minutes:Number.isInteger(saved.minutes)&&saved.minutes>=1&&saved.minutes<=1440?saved.minutes:minutes}];
 }));
}
function callLink(state,ref){
 return (state.callRegistrationReceipts||[]).find(r=>r.at===ref.at&&(r.result?.id===ref.id||r.result?.payload?.id===ref.id))?.result?.registration;
}
function capture(state,e,now){
 if(e.kind==='dock-reminder')return require('./dock-work.cjs').target(state,e.workKey)?{type:'notice',at:e.at}:null;
 if(e.kind==='test')return {type:'test',at:now};
 if(e.kind==='call'){
  const ref=e.callRef;
  if(!ref)return {type:'staff',at:now};
  const link=ref.type==='desk'?callLink(state,ref):null;
  const queueId=ref.type==='queue'?ref.id:link?.queueId;
  const bed=(state.beds||[]).find(b=>b.id===link?.bedId&&b.visitId===link.visitId);
  return {type:ref.type==='queue'||queueId||link?.visitId?'waiting':'staff',at:ref.at,
   ...(queueId?{queueId}:{}),...(link?.visitId?{bedId:link.bedId,visitId:link.visitId,patientId:bed?.patientId}:{}),
   ...(queueId?{queueVisit:(state.queue||[]).find(q=>q.id===queueId)?.visitId||null}:{})};
 }
 if(e.kind==='treatment'||e.kind==='completion'){
  const resolved=resolveTreatment(state,e),alert=resolved?.routingAlert;
  if(!alert)return null;
  const session=(state.sessions||[]).find(t=>t.id===alert.sessionId);
  const at=e.kind==='completion'?session?.manualCompletedAt:alert.at;
  const visit=(state.visits||[]).find(v=>v.id===session?.visitId);
  return {type:'treatment',at,sessionId:session?.id,visitId:visit?.id,patientId:visit?.patientId,bedId:alert.originBedId||alert.bedId||session?.bedId};
 }
 if(['message','urgent','notice'].includes(e.kind))return {type:e.kind,at:e.at};
 return null;
}

function generic(status){return {status};}
function visitTarget(state,target){
 const visit=(state.visits||[]).find(v=>v.id===target.visitId&&v.patientId===target.patientId);
 if(!visit||!(state.patients||[]).some(p=>p.id===target.patientId))return generic('unavailable');
 if(visit.dischargedAt)return generic('completed');
 if(visit.bedId!==target.bedId||(visit.movements||[]).some(m=>m.at>=target.at))return generic('expired');
 const bed=(state.beds||[]).find(b=>b.id===target.bedId&&b.visitId===visit.id&&b.patientId===visit.patientId);
 if(!bed)return generic('unavailable');
 return {status:'active',target:{kind:'bed',bedId:bed.id,visitId:visit.id,patientId:visit.patientId,sessionId:target.sessionId}};
}

async function resolve(state,inbox,user,delivery,now){
 const {event:e,binding:b,expiresAt}=delivery;
 if(!has(user,'view')||(b.type!=='test'&&!has(user,permissions[b.type])))return generic('unavailable');
 if(e.kind==='dock-reminder'){
  if(!e.recipientUserIds?.includes(user.id)||!require('./dock-work.cjs').allowed(user))return generic('unavailable');
  if(now>=expiresAt)return generic('expired');
  const target=require('./dock-work.cjs').target(state,e.workKey);
  return target?{status:'active',target}:generic('completed');
 }
 if(b.type==='test')return now<expiresAt?{status:'active',target:{kind:'test'}}:generic('expired');
 if(b.type==='treatment'){
  const alert=(state.alerts||[]).find(a=>a.id===e.id);
  const t=(state.sessions||[]).find(t=>t.id===b.sessionId);
  if(!t||t.visitId!==b.visitId||t.patientId!==b.patientId)return generic('unavailable');
  const routeAlert={...(alert||{sessionId:t.id,bedId:t.bedId,staffId:t.staffId||null}),ackAt:null};
  if(!pushAllowed(state,routeAlert,user,{routing:delivery.routing}))return generic('unavailable');
  if(e.kind==='treatment'&&alert?.ackAt)return generic('completed');
  if(e.kind==='treatment'&&!resolveTreatment(state,e)||e.kind==='completion'&&completionId(t)!==e.id)return generic('expired');
  if(now>=expiresAt)return generic('expired');
  const destination=visitTarget(state,b);
  if(destination.target){
   if(e.kind==='treatment')destination.target.alertId=e.id;
   else destination.target.completedAt=b.at;
   destination.target.occurredAt=b.at;
  }
  return destination;
 }
 if(b.type==='waiting'||b.type==='staff'){
  const ref=e.callRef;
  if(!ref)return generic('unavailable');
  const q=(state.queue||[]).find(q=>q.id===b.queueId);
  const row=ref.type==='desk'?(state.deskCallStatuses||[]).find(c=>c.id===ref.id&&c.at===ref.at):q;
  if(!row)return generic('unavailable');
  if(ref.type==='queue'&&q.lastCalledAt!==ref.at||row.signalInformation||row.status==='cancelled'||q?.status==='cancelled'||
     (state.signalTeam||[]).some(x=>x.id===ref.id&&x.at===ref.at&&x.closed))return generic('expired');
  const completed=(state.replyOperations?.records||[]).some(x=>x.id===(ref.type==='desk'?ref.id:'queue:'+ref.id+':'+ref.at)&&x.completed);
  if(completed||row.workReply?.calledAt===ref.at||(ref.type==='queue'?q.callResponse?.calledAt===ref.at:row.status!=='pending')||q?.status==='admitted'&&b.queueVisit!==q.visitId)return generic('completed');
  if(now>=expiresAt||q?.away||(q?.nameChanges||[]).some(m=>m.at>=ref.at))return generic('expired');
  if(b.visitId)return visitTarget(state,b);
  if(b.queueId&&(!q||q.status!=='waiting'))return generic('unavailable');
  return {status:'active',target:{kind:'call',ref,queueId:b.queueId}};
 }
 if(b.type==='message'){
  const message=await inbox?.received(user,e.id);
  if(!message)return generic('unavailable');
  if(message.readAt)return generic('completed');
  if(now>=expiresAt)return generic('expired');
  return {status:'active',target:{kind:'message',id:e.id,at:message.at,sender:message.sender,message:message.message}};
 }
 if(b.type==='urgent'){
  const r=(state.workRequests||[]).find(r=>r.id===e.id&&r.createdAt===b.at&&r.urgent&&r.targetStation===e.station);
  if(!r)return generic('unavailable');
  if(r.status==='done')return generic('completed');
  if(r.status==='cancelled'||now>=expiresAt)return generic('expired');
  return {status:'active',target:{kind:'urgent',id:r.id,station:r.targetStation}};
 }
 const r=(state.operationsManagement?.notices||[]).find(r=>r.id===e.noticeId);
 if(!r||!(r.targets||[]).some(x=>x.userId===user.id))return generic('unavailable');
 if(r.reads?.some(x=>x.actor===user.id&&x.version===e.version))return generic('completed');
 if(!r.active||r.version!==e.version||now>=expiresAt)return generic('expired');
 return {status:'active',target:{kind:'notice',id:r.id,version:r.version}};
}
function replyContext(board,delivery){
 const ref=delivery.event.callRef;
 if(!ref)return null;
 const desk=ref.type==='desk',row=desk?(board.deskCallStatuses||[]).find(x=>x.id===ref.id&&x.at===ref.at):(board.queue||[]).find(x=>x.id===ref.id&&x.lastCalledAt===ref.at);
 if(!row)return null;
 const station=(desk?row.targetStation:row.callStation)||'therapy';
 if(station!==delivery.event.station)return null;
 const callerId=(desk?row.actor:row.lastCalledBy)||null,sourceStation=(desk?row.sourceStation:row.lastCallSourceStation)||null;
 const sender=(board.staff||[]).find(x=>x.userId===callerId&&x.active)?.name||null;
 const shown=callContent(board,delivery.event,{previewVersion:2});
 const replyId=desk?row.id:'queue:'+row.id+':'+ref.at;
 const responder=(board.replyOperations?.records||[]).find(r=>r.id===replyId&&r.reply?.id===row.workReply?.id)?.reply?.actor?.id;
 return {ref:desk?{callId:ref.id,calledAt:ref.at}:{queueId:ref.id,calledAt:ref.at},station,sourceStation,callerId,sender,
  title:shown.title,body:shown.body,at:ref.at,existing:row.workReply?.calledAt===ref.at?row.workReply:null,
  responder:responder||(desk?row.responseBy:row.callResponse?.actor)};
}
function historyContent(board,delivery,detail){
 const b=delivery.binding,e=delivery.event;
 if(e.callRef){
  const info=replyContext(board,delivery);
  return info?{sourceStation:info.sourceStation,...(detail?{title:info.title,body:info.body}:{})}:{};
 }
 if(b.type==='treatment'){
  const original=(board.beds||[]).find(bed=>bed.id===b.bedId),sourceStation=original?C.bedArea(original):null;
  if(!detail)return {sourceStation};
  const t=(board.sessions||[]).find(t=>t.id===b.sessionId&&t.patientId===b.patientId&&t.visitId===b.visitId);
  const v=(board.visits||[]).find(v=>v.id===b.visitId&&v.patientId===b.patientId);
  const p=(board.patients||[]).find(p=>p.id===b.patientId);
  const a=(board.alerts||[]).find(a=>a.id===e.id&&a.sessionId===b.sessionId&&a.visitId===b.visitId);
  if(t&&v&&p&&(e.kind==='completion'?completionId(t)===e.id:a?.at===b.at&&a.cycle===t.cycle)){
   return {sourceStation,body:[p.name,t.label].join(' · ')};
  }
  return {sourceStation};
 }
 if(b.type==='urgent'){
  const row=(board.workRequests||[]).find(r=>r.id===e.id&&r.createdAt===b.at);
  if(row)return {sourceStation:row.sourceStation};
 }
 return {};
}
module.exports={types,permissions,tokenFormat,settings,capture,resolve,replyContext,historyContent};
