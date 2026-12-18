'use strict';
const stations=['frontdesk','therapy','manual','radiology'];
const defaults=['물리치료실로 들어오세요','잠시만 기다려주세요','지금 가능해요','곧 호출드릴게요','직접 와주세요','확인했습니다'];
const day=86400000, retention=30*day;
const fail=(status,message)=>{throw Object.assign(Error(message),{status});};
const actor=user=>({id:user.id,name:String(user.nickname||user.username||user.id).slice(0,80)});
const validId=id=>typeof id==='string'&&id.length>0&&id.length<=250;
const label=(kind)=>kind==='desk'?'맞춤 호출':'대기 환자 호출';
const area=station=>stations.includes(station)?station:null;

const modeDefaults={therapy:defaults[0],frontdesk:defaults[1],radiology:defaults[5]};
function fallback(scope){return modeDefaults[scope]||defaults[5];}
function preferences(state,user,station,now=Date.now()){
 const groups=state.replyOperations?.groups||[];
 const own=['common',...(user.role==='owner'?stations:[station]),'personal'].map(scope=>{
  const group=groups.find(x=>x.scope===scope&&(scope!=='personal'||x.owner===user.id));
  return {scope,revision:group?.revision||0,defaultReply:scope==='personal'?group?.defaultReply||'':stations.includes(scope)?group?.defaultReply||fallback(scope):undefined,...(scope==='personal'?{autoDefault:group?.autoDefault!==false}:{}),items:group?.items??(scope==='common'?defaults:[]),editable:scope==='personal'||user.role==='owner'};
 });
 const items=[...new Set(['personal',station,'common'].flatMap(scope=>own.find(g=>g.scope===scope).items))].slice(0,12);
 const personal=own.find(g=>g.scope==='personal'),mode=own.find(g=>g.scope===station);
 const configured=personal.defaultReply||mode.defaultReply;
 const explicitMode=groups.find(g=>g.scope===station)?.defaultReply||'';
 const base=personal.defaultReply||explicitMode||(items.includes(configured)?configured:items[0]||'');
 const usage=new Map();
 for(const row of records(state,now))if(row.to===station&&row.reply?.actor?.id===user.id&&items.includes(row.reply.text)){
  const previous=usage.get(row.reply.text)||{text:row.reply.text,count:0,last:0};previous.count++;previous.last=Math.max(previous.last,row.reply.at);usage.set(previous.text,previous);
 }
 const ranked=[...usage.values()].sort((a,b)=>b.count-a.count||Number(b.text===base)-Number(a.text===base)||b.last-a.last||items.indexOf(a.text)-items.indexOf(b.text));
 return {groups:own,items,autoDefault:personal.autoDefault,defaultReply:personal.autoDefault&&ranked.length?ranked[0].text:base,usageWindowDays:30,usage:ranked};
}
function savePhrases(ops,input,user){
 const {scope,revision}=input;
 if(!['common','personal',...stations].includes(scope))fail(400,'문구 구분을 확인하세요.');
 if(scope!=='personal'&&user.role!=='owner')fail(403,'공통·부서 문구는 관리자만 바꿀 수 있습니다.');
 if(!Array.isArray(input.items)||input.items.length>12)fail(400,'문구는 목록별 최대 12개입니다.');
 const items=input.items.map(x=>typeof x==='string'?x.trim().normalize('NFC'):'');
 if(items.some(x=>!x||x.length>200||/[\u0000-\u001f\u007f]/.test(x))||new Set(items).size!==items.length)fail(400,'비어 있거나 중복된 문구가 있습니다. 한 줄에 최대 200자입니다.');
 const supplied=Object.hasOwn(input,'defaultReply');
 const defaultReply=typeof input.defaultReply==='string'?input.defaultReply.trim().normalize('NFC'):'';
 if(supplied&&(!['personal',...stations].includes(scope)||typeof input.defaultReply!=='string'||defaultReply.length>200||/[\u0000-\u001f\u007f]/.test(defaultReply)))fail(400,'기본 답신은 한 줄, 최대 200자입니다.');
 if(Object.hasOwn(input,'autoDefault')&&(scope!=='personal'||typeof input.autoDefault!=='boolean'))fail(400,'개인별 기본 답신 방식을 확인하세요.');
 const owner=scope==='personal'?user.id:null;
 const prior=ops.groups.find(g=>g.scope===scope&&g.owner===owner);
 if(revision!==(prior?.revision||0))fail(409,'다른 화면에서 문구를 바꿨습니다. 다시 열어 확인하세요.');
 if(prior){prior.items=items;if(scope==='personal'&&Object.hasOwn(input,'autoDefault'))prior.autoDefault=input.autoDefault;if(supplied)prior.defaultReply=defaultReply;prior.revision++;}
 else if(ops.groups.length<2000)ops.groups.push({scope,owner,items,revision:1,...(scope==='personal'?{autoDefault:input.autoDefault!==false}:{}),...(supplied?{defaultReply}:{})});
 else fail(409,'저장할 수 있는 개인 문구 목록 수에 도달했습니다.');
}

function callRecords(state){
 const records=[];
 for(const [kind,rows] of [['desk',state.deskCallStatuses||[]],['queue',state.queue||[]]]){
  for(const row of rows){
   const at=kind==='desk'?row.at:row.lastCalledAt;
   if(!Number.isSafeInteger(at)||at<=0||row.signalInformation)continue;
   const id=kind==='desk'?row.id:'queue:'+row.id+':'+at;
   const reply=row.workReply?.calledAt===at?row.workReply:null;
   const caller=kind==='desk'?row.actor:row.lastCalledBy;
   const legacyActor=kind==='desk'?row.responseBy:row.callResponse?.actor;
   records.push({id,kind,at,caller:caller||null,from:area(kind==='desk'?row.sourceStation:row.lastCallSourceStation),
    to:area(kind==='desk'?row.targetStation:row.callStation||'therapy'),activity:[],
    subject:String(kind==='desk'?row.callText||'':row.lastCallTicket?'대기번호 '+row.lastCallTicket+'번':row.name||'').slice(0,200),
    reply:reply?{id:reply.id,at:reply.at,text:reply.text,actor:typeof legacyActor==='string'?{id:legacyActor,name:legacyActor}:null}:null,completed:null,
    metadata:{type:kind,priority:'normal'}});
  }
 }
 return records;
}
function records(state,now){
 const map=new Map();
 for(const row of callRecords(state))if(now-row.at<=retention)map.set(row.id,row);
 for(const row of state.replyOperations?.records||[])if(now-row.at<=retention)map.set(row.id,row);
 return [...map.values()].sort((a,b)=>b.at-a.at);
}
function operations(state,now){
 const current=state.replyOperations||{};
 return {version:1,groups:current.groups||[],records:(current.records||[]).filter(r=>now-r.at<=retention)};
}
function keep(ops,row){
 if(!ops.records.some(x=>x.id===row.id))ops.records.push(row);
 ops.records.sort((a,b)=>b.at-a.at);
 ops.records=ops.records.slice(0,1500);
}
function noteCall(state,payload){
 const ops=operations(state,payload.at);
 const row=callRecords(state).find(x=>x.id===payload.id);
 if(row){keep(ops,row);state.replyOperations=ops;}
}
function noteReply(state,ops,id,user,now,notice){
 const row=ops.records.find(x=>x.id===id)||callRecords(state).find(x=>x.id===id);
 if(!row)return;
 row.reply={id:notice.id,at:now,text:notice.message,actor:actor(user)};
 keep(ops,row);
}
function visible(row,user){
 return user.role==='owner'||row.caller===user.id||row.reply?.actor?.id===user.id||row.activity.some(a=>a.actor.id===user.id);
}
function canComplete(row,user){
 return user.role==='owner'||row.caller===user.id||row.reply?.actor?.id===user.id||row.activity.some(a=>a.actor.id===user.id&&a.side==='call');
}
function history(state,user,now,mask,offset){
 const rows=records(state,now).filter(r=>visible(r,user)),page=rows.slice(offset,offset+50);
 return {more:rows.length>offset+50,rows:page.map(r=>({
  id:r.id,kind:r.kind,label:label(r.kind),subject:mask?null:r.subject,at:r.at,from:r.from,to:r.to,metadata:r.metadata,
  activity:r.activity.filter(a=>a.actor.id===user.id||user.role==='owner'),
  reply:r.reply?{...r.reply,text:mask?null:r.reply.text}:null,completed:r.completed,
  canComplete:canComplete(r,user)
 }))};
}
function mark(state,ops,input,user,now){
 if(!validId(input.id)||!['read','closed','completed'].includes(input.action)||!stations.includes(input.station))fail(400,'알림과 상태를 확인하세요.');
 const row=ops.records.find(r=>r.id===input.id||r.reply?.id===input.id)||callRecords(state).find(r=>r.id===input.id||r.reply?.id===input.id);
 if(!row||now-row.at>retention)fail(404,'해당 알림을 찾을 수 없습니다.');
 if(input.action==='completed'){
  if(input.id!==row.id||!canComplete(row,user))fail(403,'이 알림을 처리 완료할 권한이 없습니다.');
  if(row.completed)return false;
  row.completed={at:now,actor:actor(user)};
 }else{
  const side=input.id===row.id?'call':'reply';
  if(side==='call'?row.to!==input.station:row.from?row.from!==input.station:row.caller!==user.id)fail(403,'이 알림을 받은 계정만 상태를 남길 수 있습니다.');
  let item=row.activity.find(a=>a.actor.id===user.id&&a.side===side);
  if(!item){
   if(row.activity.length>=64)fail(409,'이 호출의 수신 상태 기록이 가득 찼습니다.');
   item={side,actor:actor(user)};row.activity.push(item);
  }
  if(item[input.action])return false;
  item[input.action]=now;
 }
 keep(ops,row);return true;
}
module.exports={records,stations,preferences,savePhrases,operations,noteCall,noteReply,history,mark};
