'use strict';
const crypto=require('node:crypto');
const {createDeskAnnouncements}=require('./desk-announcements.cjs');
const fail=(message,status=400)=>Object.assign(Error(message),{status});
function prepare(previous,input,user,C,at=Date.now()){
 if(!input||!/^([a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12})$/i.test(input.requestId||''))throw fail('요청 식별자를 확인하세요.');
 if(!['none','acknowledged','hold','ready','waiting_ready'].includes(input.status))throw fail('처리 상태를 확인하세요.');
 if(!!input.callId===!!input.queueId||typeof(input.callId||input.queueId)!=='string'||(input.callId||input.queueId).length>250||!Number.isSafeInteger(input.calledAt))throw fail('원래 호출을 확인하세요.');
 const fingerprint=crypto.createHash('sha256').update(JSON.stringify(['signal-v1',input.callId||null,input.queueId||null,input.calledAt,input.status,input.template,input.targetStation])).digest('hex');
 const old=(previous.callRegistrationReceipts||[]).find(r=>r.id===input.requestId);
 if(old){if(old.actor!==user.id||old.fingerprint!==fingerprint)throw fail('이전 전송과 요청 내용이 다릅니다.',409);return {state:previous,payload:old.result,replayed:true};}
 require('./signal-team.cjs').guard(previous,input,user,at);
 const desk=!!input.callId;
 const row=desk?(previous.deskCallStatuses||[]).find(r=>r.id===input.callId):(previous.queue||[]).find(r=>r.id===input.queueId);
 if(!row||(desk?row.at:row.lastCalledAt)!==input.calledAt||at-input.calledAt>86400000)throw fail('호출이 변경되었거나 만료되었습니다.',409);
 const name=String(desk?(require('./signal-team.cjs').callQueue(previous,input.callId)?.name||row.callName||''):row.name||'').trim();
 // Production validator limits the template, name and destination. No patient name is trusted from the client.
 const origin=[desk?'desk':'queue',row.id,input.calledAt,input.status].join(':');
 const recent=(previous.deskCallStatuses||[]).filter(r=>r.actor===user.id&&r.mobileOrigin===origin);
 const payload=createDeskAnnouncements({now:()=>at}).announce({name,template:input.template,targetStation:input.targetStation},recent);
 payload.id='signal:'+input.requestId;
 let next;
 try{next=input.status==='none'?C.copy(previous):C.reduce(previous,desk?{type:'DESK_CALL_RESPOND',callId:input.callId,status:input.status}:{type:'QUEUE_RESPOND',queueId:input.queueId,calledAt:input.calledAt,status:input.status},at,user.id);
 next=C.reduce(next,{type:'DESK_CALL_RECORD',callId:payload.id,targetStation:payload.targetStation,callText:payload.text,callName:payload.name,sourceMode:desk?row.targetStation:row.callStation||'therapy'},at,user.id);
 // The named announcement is the one notification for this atomic response.
 // Keep the clinical response status; do not synthesize a second generic popup during recovery.
 if(input.status!=='none'){const original=desk?next.deskCallStatuses.find(r=>r.id===input.callId):next.queue.find(r=>r.id===input.queueId);original.responseAnnouncementId=payload.id;}
 next.deskCallStatuses.find(r=>r.id===payload.id).responseOrigin={kind:desk?'desk':'queue',id:row.id,calledAt:input.calledAt};
 next.deskCallStatuses.find(r=>r.id===payload.id).mobileOrigin=origin;}catch(e){throw fail(e.message,409);}
 next.callRegistrationReceipts=[...(next.callRegistrationReceipts||[]).filter(r=>at-r.at<86400000),{id:input.requestId,actor:user.id,at,fingerprint,result:{...payload,registration:input.queueId?{queueId:input.queueId}:require('./signal-team.cjs').callLink(previous,input.callId)}}].slice(-2000);
 C.validate(next);
 return {state:next,payload,replayed:false};
}
module.exports={prepare};
