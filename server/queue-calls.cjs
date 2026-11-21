'use strict';
const crypto=require('node:crypto');
function createQueueCalls({now=()=>Date.now(),cooldownMs=15000}={}){
 const last=new Map();
 function call(state,queueId,targetStation='therapy'){
  if(!['therapy','manual','frontdesk','radiology'].includes(targetStation))throw Object.assign(new Error('수신 구역을 확인하세요.'),{status:400});
  if(typeof queueId!=='string'||!queueId||queueId.length>128)throw Object.assign(new Error('대기 환자 선택이 올바르지 않습니다.'),{status:400});
  const patient=(state.queue||[]).find(q=>q.id===queueId&&q.status==='waiting');
  if(!patient||patient.away)throw Object.assign(new Error('이미 입실했거나 대기목록에 없는 환자입니다.'),{status:409});
  const date=new Date(now()+32400000).toISOString().slice(0,10);
  const ticket=state.settings?.numberCalls===true&&patient.publicTicketDate===date&&/^\d+$/.test(patient.publicTicket||'')?patient.publicTicket:null;
  const name=String(ticket?'대기번호 '+ticket+'번':patient.name||'').replace(/[\u0000-\u001f\u007f]/g,' ').trim().slice(0,50);
  if(!name)throw Object.assign(new Error('환자 이름을 확인하세요.'),{status:400});
  const at=now(),prev=Math.max(last.get(queueId)||0,patient.lastCalledAt||0);
  if(prev&&at-prev<cooldownMs)throw Object.assign(new Error('방금 호출한 환자입니다. 잠시 후 다시 호출하세요.'),{status:429});
  last.set(queueId,at);
  // Prune non-sensitive per-queue timestamps; no patient names persisted.
  if(last.size>1000)for(const [key,t] of last)if(at-t>cooldownMs*2)last.delete(key);
  return {id:crypto.randomUUID(),name,at,queueId,targetStation,...(ticket?{ticket,text:name+' 호출입니다.'}:{})};
 }
 return {call};
}
module.exports={createQueueCalls};
