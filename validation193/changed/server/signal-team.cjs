'use strict';
const crypto=require('node:crypto'),R=require('./call-registration.cjs'),D=require('./desk-announcements.cjs');
const fail=(m,status=409)=>Object.assign(Error(m),{status});
const peers=new Map(),FLOW=require('../src/flow-v1933.js');
function heartbeat(user,b,at=Date.now()){if(!/^[a-f0-9-]{36}$/i.test(b.device||'')||!['therapy','frontdesk','manual','radiology'].includes(b.station))throw fail('장치·구역 오류',400);peers.set(user.id+':'+b.device,{userId:user.id,device:b.device,station:b.station,at});}
function activeDevice189(user,device,station,at=Date.now()){
 const peer=peers.get(user.id+':'+device);
 return !!peer&&peer.station===station&&at-peer.at>=0&&at-peer.at<20000;
}
function presence(member,at=Date.now()){const counts={therapy:0,frontdesk:0,manual:0,radiology:0};for(const [key,p] of peers){if(at-p.at>20000){peers.delete(key);continue;}if(member(p.userId))counts[p.station]++;}return counts;}
function ref(s,b,at=Date.now()){
 const desk=!!b.callId; if(desk===!!b.queueId)throw fail('호출 참조 오류',400);
 const row=desk?(s.deskCallStatuses||[]).find(x=>x.id===b.callId):(s.queue||[]).find(x=>x.id===b.queueId);
 const stamp=desk?row?.at:row?.lastCalledAt;
 if(!row||!Number.isSafeInteger(b.calledAt)||stamp!==b.calledAt||at-stamp>86400000||(!desk&&(row.status!=='waiting'||row.away)))throw fail('호출이 변경되거나 만료되었습니다.');
 return {row,key:(desk?'desk:':'queue:')+row.id+':'+stamp,id:desk?row.id:'queue:'+row.id+':'+stamp,name:desk?row.callName:row.name,station:desk?row.targetStation:row.callStation||'therapy',actor:desk?row.actor:row.lastCalledBy,desk};
}
function guard(s,b,user,at=Date.now()){const r=ref(s,b,at),meta=(s.signalTeam||[]).find(x=>x.key===r.key);if(meta?.closed)throw fail('취소·정정된 호출입니다.');if(meta?.claimId&&meta.claimId!==user.id)throw fail('다른 직원이 담당 중입니다: '+meta.claimName);return r;}
function receipt(s,b,user){if(!/^[a-f0-9-]{36}$/i.test(b.requestId||''))throw fail('요청 식별자 오류',400);const fingerprint=crypto.createHash('sha256').update(JSON.stringify(b)).digest('hex'),old=(s.callRegistrationReceipts||[]).find(r=>r.id===b.requestId);if(old&&(old.actor!==user.id||old.fingerprint!==fingerprint))throw fail('이전 요청과 내용이 다릅니다.');return {fingerprint,old};}
function remember(next,b,user,fingerprint,result,at){next.callRegistrationReceipts=[...(next.callRegistrationReceipts||[]).filter(r=>at-r.at<86400000),{id:b.requestId,actor:user.id,at,fingerprint,result}].slice(-2000);}
function prepare(s,b,user,C,at=Date.now()){
 const {fingerprint,old}=receipt(s,b,user);if(old)return {state:s,...old.result,replayed:true};let next,change=null,payload=null,registration=null;
 if(b.op==='dispatch'){
  if(!['register','call','both'].includes(b.mode)||!['therapy','manual',...(b.mode==='call'?['frontdesk']:[])].includes(b.targetStation))throw fail('등록·호출 모드 오류',400);
  const prepared=R.prepare(s,b,user,at,C);registration=b.mode==='call'?(prepared.state===s?prepared.registration:null):prepared.registration;next=b.mode==='call'?C.copy(s):prepared.state;
  if(b.mode!=='register'){
   const q=next.queue.find(x=>x.id===registration?.queueId&&x.status==='waiting');
   const numbered=next.settings.numberCalls===true&&q?.publicTicketDate===C.day(at)&&q.publicTicket;
   const recent=(s.deskCallStatuses||[]).filter(row=>{
    if(row.actor!==user.id||at-row.at>=9000)return false;
    const link=callLink(s,row.id);
    return registration?.queueId?link?.queueId===registration.queueId:
     registration?.visitId?link?.visitId===registration.visitId:!link;
   });
   payload=D.createDeskAnnouncements({now:()=>at}).announce({name:numbered?'대기번호 '+q.publicTicket+'번':b.name,template:numbered?'{name} 호출입니다.':b.template||'{name}님 '+(b.targetStation==='manual'?'도수치료':'물리치료')+' 대기 중입니다.',targetStation:b.targetStation},recent);payload.id='signal:'+b.requestId;
   next=C.reduce(next,{type:'DESK_CALL_RECORD',callId:payload.id,targetStation:payload.targetStation,callText:payload.text,callName:payload.name,sourceMode:b.sourceMode},at,user.id);
  }
 }else if(b.op==='respond'){
  const r=guard(s,b,user,at);next=C.reduce(s,r.desk?{type:'DESK_CALL_RESPOND',callId:r.row.id,status:b.status}:{type:'QUEUE_RESPOND',queueId:r.row.id,calledAt:b.calledAt,status:b.status},at,user.id);
 }else if(b.op==='queue-rename'||b.op==='queue-cancel'){
  const q=(s.queue||[]).find(q=>q.id===b.queueId&&q.status==='waiting');if(!q||q.name!==b.expectedName)throw fail('대기 환자가 변경되거나 입실했습니다. 새로 확인하세요.');
  const canEdit=user.role==='owner'||q.createdBy===user.id||user.role==='staff'&&(!Array.isArray(user.permissions)||user.permissions.includes('edit'));if(!canEdit)throw fail('보낸 직원 또는 수정 권한 직원만 처리할 수 있습니다.',403);
  next=C.reduce(s,b.op==='queue-rename'?{type:'QUEUE_RENAME',queueId:q.id,expectedName:q.name,name:b.name}:{type:'QUEUE_CANCEL',queueId:q.id,reason:b.reason},at,user.id);
 }else{
  const r=ref(s,b,at),prior=(s.signalTeam||[]).find(x=>x.key===r.key)||{key:r.key,id:r.id,at:r.row.at||r.row.lastCalledAt};next=C.copy(s);change={...prior};
  if(prior.closed)throw fail('이미 취소·정정된 호출입니다.');
  if(['claim','release'].includes(b.op)&&s.replyOperations?.records?.some(row=>row.id===r.id&&row.completed))throw fail('이미 완료된 호출입니다.');
  if(b.op==='claim'){if(prior.claimId&&prior.claimId!==user.id)throw fail('다른 직원이 이미 담당 중입니다: '+prior.claimName);change.claimId=user.id;change.claimName=user.username||user.id;}
  else if(b.op==='release'){if(prior.claimId!==user.id&&user.role!=='owner')throw fail('담당자만 해제할 수 있습니다.',403);change.claimId='';change.claimName='';}
  else if(['cancel','correct'].includes(b.op)){
   if(r.actor!==user.id&&user.role!=='owner')throw fail('보낸 직원 또는 관리자만 취소·정정할 수 있습니다.',403);
   next=C.reduce(next,r.desk?{type:'DESK_CALL_RESPOND',callId:r.row.id,status:'acknowledged'}:{type:'QUEUE_RESPOND',queueId:r.row.id,calledAt:b.calledAt,status:'acknowledged'},at,user.id);
   change.closed=b.op;change.claimId='';change.claimName='';
   payload=D.createDeskAnnouncements({now:()=>at}).announce({name:r.name,template:b.op==='cancel'?'{name}님 이전 호출이 취소되었습니다.':b.template,targetStation:b.op==='cancel'?r.station:b.targetStation});payload.id='signal:'+b.requestId;payload.responseOnly=b.op==='cancel';
   next=C.reduce(next,{type:'DESK_CALL_RECORD',callId:payload.id,targetStation:payload.targetStation,callText:payload.text,callName:payload.name,sourceMode:b.sourceMode},at,user.id);if(payload.responseOnly)next.deskCallStatuses.find(x=>x.id===payload.id).signalInformation=true;
  }else throw fail('지원하지 않는 요청',400);
  change.updatedAt=at;next.signalTeam=[...(next.signalTeam||[]).filter(x=>x.key!==change.key&&at-x.at<86400000),change].slice(-2000);
 }
 if(next===s)next=C.copy(s);if(next.revision===s.revision){next.revision++;next.updatedAt=at;}
 const result={change,payload,registration};remember(next,b,user,fingerprint,result,at);C.validate(next);return {state:next,...result,replayed:false};
}
function sync(s,user,at=Date.now(),revision=null,station=null,originRoute){
 if(revision!==null&&Number(revision)===s.revision)return {unchanged:true,replyEventsAuthoritative:true,revision:s.revision,serverAt:at};
 const sent=[];for(const row of s.deskCallStatuses||[])if(at-row.at<86400000&&(row.actor===user.id||user.role==='owner'))sent.push({callId:row.id,calledAt:row.at,name:row.callName||'',text:row.callText||'',targetStation:row.targetStation});
 for(const q of s.queue||[])if(q.lastCalledAt&&at-q.lastCalledAt<86400000&&(q.lastCalledBy===user.id||user.role==='owner'))sent.push({queueId:q.id,calledAt:q.lastCalledAt,name:q.name,text:q.name+'님 대기 호출',targetStation:q.callStation||'therapy'});
 return {replyEventsAuthoritative:true,revision:s.revision,serverAt:at,...snapshot(s,at),events:station?reliableEvents(s,user,station,at,originRoute):[],changes:(s.signalTeam||[]).filter(x=>at-x.at<86400000).slice(-500),sent:sent.slice(-200),information:(s.deskCallStatuses||[]).filter(x=>x.signalInformation).map(x=>x.id)};
}
// Build one read-only lookup per projection. Never retain stale links across commits.
// Latest receipt wins even when a more recent entry intentionally clears registration.
function links189(s){
 const links=new Map();
 for(const r of s.callRegistrationReceipts||[]){
  const x=r.result;
  if(x?.id)links.set(x.id,x.registration||null);
  if(x?.payload?.id)links.set(x.payload.id,x.registration||null);
 }
 return links;
}
function recovery(s,events){
 const links=links189(s);
 const closed=(s.signalTeam||[]).filter(x=>x.closed).map(x=>({prefix:'response:'+x.key.slice(0,x.key.lastIndexOf(':'))+':',at:x.at}));
 return events.filter(e=>{const id=e.data?.id,q=callQueue(s,id,links);if(q?.status==='cancelled')return false;
  if(e.type!=='desk-call')return true;
  const link=links.get(id);
  if(link?.queueId&&(!q||q.status!=='waiting'||q.away||q.visitId))return false;
  if(link?.bedId&&!q&&!bedForCall(s,id,links))return false;
  return !s.signalTeam?.some(t=>t.id===id&&t.closed);}).filter(e=>!closed.some(c=>String(e.data?.id||'').startsWith(c.prefix)&&e.data?.calledAt===c.at)).map(e=>{
  const row=(s.deskCallStatuses||[]).find(x=>x.id===e.data?.id);
  const q=callQueue(s,e.data?.id,links);return row?{...e,data:{...e.data,name:row.callName||q?.name||e.data.name,queueId:q?.id||'',responseOnly:!!row.signalInformation,callRefId:row.id}}:e;
 });
}
function callLink(s,id){const row=(s.callRegistrationReceipts||[]).slice().reverse().find(r=>r.result?.id===id||r.result?.payload?.id===id);return row?.result?.registration||null;}
function callQueue(s,id,links){const link=links?links.get(id):callLink(s,id);return link?.queueId?(s.queue||[]).find(q=>q.id===link.queueId):null;}
function bedForCall(s,id,links){const link=links?links.get(id):callLink(s,id),q=callQueue(s,id,links),call=(s.deskCallStatuses||[]).find(r=>r.id===id);if(q)return (s.beds||[]).find(b=>q.visitId&&b.visitId===q.visitId)||null;if(link?.bedId){const b=s.beds.find(b=>b.id===link.bedId),v=s.visits.find(v=>v.id===b?.visitId);return b?.visitId&&v&&call&&v.admittedAt<=call.at?b:null;}return null;}
function dockDetail(s,{kind,id,visit}){
 if(!['bed','queue'].includes(kind)||typeof id!=='string'||!id||id.length>128||
    kind==='bed'&&(typeof visit!=='string'||visit.length>128))throw fail('상세 조회 대상을 확인하세요.',400);
 const row=kind==='bed'?(s.beds||[]).find(x=>x.id===id):(s.queue||[]).find(x=>x.id===id&&x.status==='waiting');
 if(!row||kind==='bed'&&(row.visitId||'')!==visit)throw fail('상태가 변경되었습니다. 현황에서 다시 선택하세요.',409);
 const record=kind==='bed'?s.visits.find(v=>v.id===row.visitId):row;
 const appointment=kind==='queue'&&row.appointmentId?(s.appointments||[]).find(a=>a.id===row.appointmentId):null;
 const staffId=record?.staffId||appointment?.staffId||appointment?.bookingStaffId||(record&&row.staffId);
 const staff=record?.staffName||(s.staff||[]).find(x=>x.id===staffId)?.name||'';
 return {staff:String(staff).slice(0,100),note:String(record?.note||(record&&row.note)||'').slice(0,2000)};
}
function queueSnapshot(s,at,only){
 return s.queue.filter(q=>(!only||q.id===only)&&(q.status==='waiting'||q.status==='admitted'&&at-(q.admittedAt||q.createdAt)<86400000||q.status==='cancelled'&&at-(q.endedAt||q.createdAt)<86400000)).map(q=>({id:q.id,name:q.name,chart:q.chart,status:q.status,away:q.away||null,visitId:q.visitId||'',createdBy:q.createdBy||'',createdAt:q.createdAt,plannedTreatmentLabel:(q.plannedTherapies||[]).map(id=>s.therapies.find(t=>t.id===id)?.name).filter(Boolean).join(' · '),waitWarningMinutes:s.settings.waitWarningMinutes||20,response:q.callResponse?.status||'pending',canEdit:false}));
}
function snapshot(s,at,only){
 const full=s;s=require("./history191.cjs").bedRows(s);
 const beds=(only?(only.kind==='bed'?s.beds.filter(b=>b.id===only.id):[]):s.beds).map(b=>{const p=s.patients.find(p=>p.id===b.patientId),v=s.visits.find(v=>v.id===b.visitId);return {id:b.id,number:b.number,x:b.x||0,y:b.y||0,readiness:b.readiness||'ready',away:v?.away?{since:v.away.since}:null,finish:b.visitId?FLOW.treatmentFinish(s.sessions.filter(t=>t.visitId===b.visitId),at):null,staffName:v?.staffName||'',needsReview:!!b.visitId&&(s.alerts||[]).some(a=>a.visitId===b.visitId&&!a.ackAt),label:b.label||b.name||b.number+'번 베드',station:b.areaId==='manual'?'manual':'therapy',visitId:b.visitId||'',patientId:p?.id||'',name:p?.name||'',chart:p?.chart||'',body:b.body||'',therapies:s.sessions.filter(t=>t.visitId===b.visitId&&b.visitId&&!['removed','cancelled'].includes(t.status)).map(t=>({id:t.id,label:t.label,plannedSec:t.plannedSec||0,fixedDuration:['manual','spray'].includes(t.serviceDetails?.kind),mode:t.trackingMode||'timer',status:t.status,deadlineAt:t.deadlineAt||0,remainingMs:t.remainingMs||0}))};});
 s=full;
 const queues=only?(only.kind==='queue'?queueSnapshot(s,at,only.id):[]):queueSnapshot(s,at);
 const links=only?null:links189(s);
 const calls=(only?[]:(s.deskCallStatuses||[])).filter(row=>at-row.at<86400000).map(row=>{const q=callQueue(s,row.id,links),b=bedForCall(s,row.id,links);return {noticeId:row.id,queueId:q?.id||'',name:q?.name||row.callName||'',chart:q?.chart||s.patients.find(p=>p.id===b?.patientId)?.chart||'',status:q?.status==='cancelled'?'cancelled':b?'admitted':q?.status==='admitted'?'discharged':q?.status==='waiting'?'waiting':'unlinked',bedId:b?.id||'',bedLabel:b?(b.label||b.name||b.number+'번 베드'):'',response:row.status};});
 return {beds,queues,calls};
}
function reliableEvents(s,user,station,at=Date.now(),originRoute){
 if(!['therapy','manual','frontdesk','radiology'].includes(station))throw fail('수신 구역 오류',400);
 const rows=[...require('./call-delivery.cjs').recoveryEvents(s,user,station,at,originRoute)];for(const q of s.queue||[])if(q.status==='waiting'&&!q.away&&!q.callResponse&&q.lastCalledAt&&at-q.lastCalledAt<86400000&&(q.callStation||'therapy')===station)rows.push({type:'queue-call',data:{id:'queue:'+q.id+':'+q.lastCalledAt,queueId:q.id,name:q.lastCallTicket?'대기번호 '+q.lastCallTicket+'번':q.name,...(q.lastCallTicket?{ticket:q.lastCallTicket}:{}),at:q.lastCalledAt,...(q.originAt===q.lastCalledAt&&q.originRoute?{canReplySender:true}:{}),sourceStation:q.lastCallSourceStation||undefined,targetStation:q.callStation||'therapy'}});
 for(const row of s.deskCallStatuses||[])if(row.status==='pending'&&row.targetStation===station&&at-row.at<86400000)rows.push({type:'desk-call',data:{id:row.id,at:row.at,name:row.callName||'',text:row.callText||'대기 호출을 확인하세요.',...(row.originAt===row.at&&row.originRoute?{canReplySender:true}:{}),sourceStation:row.sourceStation||undefined,targetStation:row.targetStation}});
 return recovery(s,[...new Map(rows.map(e=>[e.data.id,e])).values()]).sort((a,b)=>a.data.at-b.data.at);
}
module.exports={links189,activeDevice189,prepare,guard,ref,sync,heartbeat,presence,recovery,snapshot,queueSnapshot,dockDetail,callLink,callQueue,bedForCall,reliableEvents};

function gameInput(game){
 if(!game||!['ladder','draw'].includes(game.kind)||!Array.isArray(game.entries))throw fail('놀이 종류와 항목을 확인하세요.',400);
 const clean=(rows,min,max)=>{
  if(!Array.isArray(rows)||rows.length<min||rows.length>max)throw fail('서로 다른 항목을 2~8개 입력하세요.',400);
  const values=rows.map(x=>typeof x==='string'?x.trim().normalize('NFC'):'');
  if(values.some(x=>!x||x.length>40||/[\p{Cc}\p{Zl}\p{Zp}]/u.test(x))||new Set(values).size!==values.length)throw fail('항목은 중복 없이 한 줄에 40자까지 입력하세요.',400);
  return values;
 };
 const entries=clean(game.entries,2,8);
 return {kind:game.kind,entries,...(game.kind==='ladder'?{prizes:clean(game.prizes,entries.length,entries.length)}:{})};
}
function playChatGame(game){
 if(game.kind==='draw'){
  const winner=crypto.randomInt(game.entries.length);
  return {winner,text:'🎟 제비뽑기 · '+game.entries[winner]+' 당첨\n후보: '+game.entries.join(' · ')};
 }
 const count=game.entries.length,order=game.entries.slice(),bridges=[];
 for(let row=0;row<count*2;row++){
  const left=crypto.randomInt(count-1);
  bridges.push(left);
  [order[left],order[left+1]]=[order[left+1],order[left]];
 }
 const destinations=game.entries.map(name=>order.indexOf(name));
 return {bridges,destinations,text:'🪜 사다리타기\n'+game.entries.map((name,i)=>name+' → '+game.prizes[destinations[i]]).join('\n')};
}
function chatWrite(s,b,user,at=Date.now()){
 if(!/^[a-f0-9-]{36}$/i.test(b.requestId||''))throw fail('채팅 요청 번호 오류',400);
 const game=b.game===undefined?null:gameInput(b.game),text=game?'':typeof b.text==='string'?b.text.trim():'';
 if(!game&&(!text||text.length>1000))throw fail('채팅은 1~1000자로 입력하세요.',400);
 const rows=(s.signalLiveChat||[]).filter(x=>at-x.at<86400000),old=rows.find(x=>x.id===b.requestId);
 if(old){
  if(old.senderId!==user.id||(game?JSON.stringify(old.game)!==JSON.stringify(game):old.game||old.text!==text))throw fail('이전 요청과 내용이 다릅니다.');
  return {state:s,message:old,replayed:true};
 }
 const outcome=game?playChatGame(game):null;
 const message={id:b.requestId,at,senderId:user.id,sender:String(user.username||user.id).slice(0,60),nickname:user.nickname||'',text:outcome?.text||text,...(game?{game,gameResult:game.kind==='draw'?{winner:outcome.winner}:{bridges:outcome.bridges,destinations:outcome.destinations}}:{})};
 return {state:{...s,revision:s.revision+1,updatedAt:at,signalLiveChat:[...rows,message].slice(-2000)},message,replayed:false};
}
module.exports.chatWrite=chatWrite;
