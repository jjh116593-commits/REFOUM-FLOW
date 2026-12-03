'use strict';
function responseNotice(previous,next,input){
 const desk=!!input.callId,old=desk?(previous.deskCallStatuses||[]).find(x=>x.id===input.callId):previous.queue.find(x=>x.id===input.queueId),row=desk?(next.deskCallStatuses||[]).find(x=>x.id===input.callId):next.queue.find(x=>x.id===input.queueId);
 if(!row)return null;
 if(row.workReply&&row.workReply.calledAt===(desk?row.at:row.lastCalledAt)){
  const reply=row.workReply;
  if(old?.workReply?.id===reply.id)return null;
  return {id:reply.id,status:'reply',responseOnly:true,message:reply.text,name:String(desk?row.callName||'':row.lastCallTicket?'':row.name||''),originalCallText:desk?String(row.callText||''):row.lastCallTicket?'대기번호 '+row.lastCallTicket+'번 호출입니다.':String(row.name||'')+'님 호출입니다.',replyAuthor:reply.authorName||'',originalCallId:desk?row.id:'queue:'+row.id+':'+reply.calledAt,callId:desk?row.id:undefined,queueId:desk?undefined:row.id,
   maskedMessage:'업무 답신이 도착했습니다. 직원 화면에서 확인하세요.',
   at:reply.at,calledAt:reply.calledAt,sourceStation:reply.sourceStation,
   targetStation:reply.targetStation,callerId:reply.callerId};
 }
 const named=(next.deskCallStatuses||[]).find(x=>x.id===row.responseAnnouncementId);
 if(named?.responseOrigin?.kind===(desk?'desk':'queue')&&named.responseOrigin.id===row.id&&named.responseOrigin.calledAt===(desk?row.at:row.lastCalledAt))return null;
 const response=desk?{status:row.status,at:row.responseAt,readyAt:row.readyAt,preferredBedId:row.preferredBedId}:row.callResponse,prior=desk?{status:old?.status,readyAt:old?.readyAt,preferredBedId:old?.preferredBedId}:old?.callResponse;
 const station=desk?row.targetStation:row.callStation||'therapy';if(!['frontdesk','therapy','manual','radiology'].includes(station)||!response||!['acknowledged','hold','ready','waiting_ready'].includes(response.status))return null;
 if(response.status==='acknowledged')return null;
 if(prior&&prior.status===response.status&&prior.readyAt===response.readyAt&&prior.preferredBedId===response.preferredBedId)return null;
 const rawName=String(desk?row.callName||'':row.name||'').trim().slice(0,50),name=['대기 환자','직원 안내','안내'].includes(rawName)?'':rawName;
 const destination=String(next.settings?.careAreas?.[station]||(station==='radiology'?'방사선실':station==='frontdesk'?'안내데스크':station==='manual'?'도수치료실':'물리치료실'));
 const prefix=name?(name.endsWith('님')?name:name+'님'):'환자분';
 const sentence=who=>response.status==='waiting_ready'?who+' 준비되면 알려주세요.':response.status==='ready'?who+' '+destination+'로 들어오세요.':response.status==='hold'?who+' 잠시 대기해주세요.':who+' 호출을 확인했습니다.';
 const message=sentence(prefix),maskedMessage=sentence('환자분');
 return {originalCallText:desk?String(row.callText||''):row.lastCallTicket?'대기번호 '+row.lastCallTicket+'번 호출입니다.':String(row.name||'')+'님 호출입니다.',originalCallId:desk?row.id:'queue:'+row.id+':'+row.lastCalledAt,message,maskedMessage,name,destination,id:'response:'+ (desk?'desk:':'queue:')+row.id+':'+response.at+':'+response.status,status:response.status,at:response.at,calledAt:desk?row.at:row.lastCalledAt,sourceStation:station,targetStation:desk?row.sourceStation||null:'frontdesk',callerId:desk?row.actor:row.lastCalledBy,summary:desk?String(row.callText||'대기 환자 알림').slice(0,160):String(row.name||'대기 환자').slice(0,50)+'님 대기 호출',readyAt:response.readyAt||null,bedLabel:next.beds.find(b=>b.id===response.preferredBedId)?.label||null};
}
function responseRecipient(client,payload,can){return !!payload&&!client.res.writableEnded&&!!client.user?.id&&can(client.user,'call')&&responseDestination(client.user.id,client.station,payload);}
function responseDestination(userId,station,payload){
 if(payload.status==='reply')return payload.callerId?userId===payload.callerId:station===payload.targetStation;
 return station===(payload.targetStation||'frontdesk')||userId===payload.callerId&&station!==payload.sourceStation;
}
function prepareWorkReply(previous,input,user,at,C){
 const reject=(status,message)=>{throw Object.assign(Error(message),{status});};
 const desk=typeof input.callId==='string'&&input.callId.length>0;
 const queue=typeof input.queueId==='string'&&input.queueId.length>0;
 const stations=['therapy','manual','frontdesk','radiology'];
 const content=typeof input.replyText==='string'?input.replyText.trim().normalize('NFC'):'';
 if(desk===queue||!Number.isSafeInteger(input.calledAt)||!stations.includes(input.station)||
  !content||content.length>200||/[\u0000-\u001f\u007f]/.test(content))reject(400,'답신 문구와 원본 호출을 확인하세요. (한 줄, 최대 200자)');
 const row=desk?(previous.deskCallStatuses||[]).find(x=>x.id===input.callId):previous.queue.find(x=>x.id===input.queueId);
 const calledAt=row&&(desk?row.at:row.lastCalledAt),station=row&&(desk?row.targetStation:row.callStation||'therapy');
 if(!row||station!==input.station||calledAt!==input.calledAt||at<calledAt||at-calledAt>=86400000||
  row.signalInformation||!desk&&(row.status!=='waiting'||row.away))reject(409,'답신할 호출이 변경되었거나 만료되었습니다.');
 const callerId=(desk?row.actor:row.lastCalledBy)||null;
 const targetStation=(desk?row.sourceStation:row.lastCallSourceStation)||null;
 if(!callerId&&!stations.includes(targetStation))reject(409,'원래 호출의 발신자를 확인할 수 없습니다.');
 const prior=row.workReply;
 if(prior&&prior.calledAt===calledAt){
  if(prior.text===content)return {duplicate:true};
  reject(409,'이 호출에는 이미 업무 답신이 저장되었습니다.');
 }
 if(desk&&row.status==='cancelled'||(previous.replyOperations?.records||[]).some(r=>r.id===(desk?row.id:'queue:'+row.id+':'+calledAt)&&r.completed))reject(409,'이미 처리 완료되거나 취소된 호출입니다.');
 if((previous.signalTeam||[]).some(x=>x.closed&&x.at===calledAt&&x.id===(desk?row.id:'queue:'+row.id+':'+calledAt)))reject(409,'이미 취소된 호출입니다.');
 const status=content==='물리치료실로 들어오세요'||content==='지금 가능해요'?'ready':content==='잠시만 기다려주세요'?'hold':'acknowledged';
 const next=C.reduce(previous,desk?{type:'DESK_CALL_RESPOND',callId:row.id,status}:{type:'QUEUE_RESPOND',queueId:row.id,calledAt,status},at,user.id);
 const updated=desk?next.deskCallStatuses.find(x=>x.id===row.id):next.queue.find(x=>x.id===row.id);
 updated.workReply={id:'reply:'+ (desk?'desk:':'queue:')+row.id+':'+calledAt,text:content,at,calledAt,sourceStation:station,targetStation,callerId,authorName:String(user.nickname||user.username||user.id).slice(0,80)};
 return {next,notice:responseNotice(previous,next,input)};
}
module.exports={responseNotice,responseRecipient,responseDestination,prepareWorkReply};
