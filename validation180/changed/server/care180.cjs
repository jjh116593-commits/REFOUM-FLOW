'use strict';
// Wrap the existing SIGNAL claim and reply-completion records. A PC delivery
// receipt is not a human response, nor is an accepted task an admission.
const team=require('./signal-team.cjs');
const ops=require('./reply-operations.cjs');
const {has}=require('./permissions.cjs');
const {randomUUID}=require('node:crypto');
const reviews=new WeakMap();
const fail=(status,message)=>{throw Object.assign(Error(message),{status});};
const WINDOW=60*60*1000;
function list(state,who,station,now,delivery,mask){
 const rows=[],done=new Map((state.replyOperations?.records||[]).filter(x=>x.completed).map(x=>[x.id,x.completed]));
 const assignments=new Map((state.signalTeam||[]).map(x=>[x.key,x]));
 const links=new Map((state.callRegistrationReceipts||[]).map(x=>[x.result?.id||x.result?.payload?.id,x.result?.registration?.queueId]));
 const queues=new Map((state.queue||[]).map(x=>[x.id,x]));
 function add(row,desk){
  const calledAt=desk?row.at:row.lastCalledAt;
  if(!Number.isSafeInteger(calledAt)||now-calledAt>WINDOW||calledAt>now+5000||row.signalInformation)return;
  if(desk?row.status==='cancelled':row.away||row.status!=='waiting')return;
  const target=desk?row.targetStation:row.callStation||'therapy';
  const source=desk?row.sourceStation:row.lastCallSourceStation;
  const mine=(desk?row.actor:row.lastCalledBy)===who.id;
  if(station!==target&&!mine)return;
  const kind=desk?'desk':'queue',key=kind+':'+row.id+':'+calledAt;
  const id=desk?row.id:key;
  const assignment=assignments.get(key);
  const linked=desk&&queues.get(links.get(id));
  if(assignment?.closed||linked&&(linked.status!=='waiting'||linked.away))return;
  const completed=done.get(id),claim=assignment?.claimId;
  const answered=desk?row.status!=='pending':!!row.callResponse;
  rows.push({id,calledAt,source,target,mine,answered,completed:!!completed,
   label:mask?'호출':desk?row.callText||row.callName||'환자 호출':row.lastCallTicket?'대기 '+row.lastCallTicket+'번':row.name,
   owner:claim?String(assignment.claimName||'직원').slice(0,80):'',own:claim===who.id,
   version:assignment?.updatedAt||0,
   received:delivery.displayStatus(id,target,now).received,
   ref:desk?{callId:row.id}:{queueId:row.id}});
 }
 for(const q of queues.values())add(q,false);
 for(const r of state.deskCallStatuses||[])add(r,true);
 return rows.sort((a,b)=>b.calledAt-a.calledAt);
}
function updateCall(state,input,who,station,now,C,delivery){
 const call=list(state,who,station,now,delivery,true).find(x=>x.id===input.id&&x.calledAt===input.calledAt);
 if(!call||call.completed)fail(409,'종료되었거나 변경된 호출입니다. 최신 내역을 확인하세요.');
 if(call.target!==station)fail(403,'수신 구역에서만 담당할 수 있습니다.');
 if(call.version!==input.version)fail(409,'다른 직원이 먼저 변경했습니다. 담당 정보를 확인하세요.');
 if(input.op==='claim'){
  if(call.owner)fail(409,'이미 담당자가 있습니다.');
 }else if(!call.own&&!(input.op==='release'&&who.role==='owner'))fail(403,'현재 담당자만 처리할 수 있습니다.');
 const ref={...call.ref,calledAt:call.calledAt,requestId:randomUUID()};
 if(input.op!=='finish'){
  if(!['claim','release'].includes(input.op))fail(400,'동작을 확인하세요.');
  return team.prepare(state,{...ref,op:input.op},who,C,now).state;
 }
 // Preserve the original work reply if it exists. Otherwise acknowledge the
 // specific pending call so a recovering receiver won't sound it again.
 const next=call.answered?C.copy(state):team.prepare(state,{...ref,op:'respond',status:'acknowledged'},who,C,now).state;
 const owned=ops.operations(next,now);
 ops.mark(next,owned,{id:call.id,station,action:'read'},who,now);
 ops.mark(next,owned,{id:call.id,station,action:'completed'},who,now);
 next.replyOperations=owned;
 next.revision=state.revision+1;next.updatedAt=now;
 return next;
}
function reorder(state,input,who,now,C){
 if(!has(who,'edit'))fail(403,'대기 편집 권한이 필요합니다.');
 if(state.revision!==input.revision)fail(409,'대기 현황이 변경됐습니다. 순서를 다시 확인하세요.');
 const reason=typeof input.reason==='string'?input.reason.trim().normalize('NFC'):'';
 if(!reason||reason.length>80||/[\x00-\x1f\x7f]/.test(reason))fail(400,'변경 사유를 한 줄로 작성하세요. 최대 80자입니다.');
 const next=C.copy(state),queue=next.queue.filter(q=>q.status==='waiting');
 const to=input.to,from=queue.findIndex(q=>q.id===input.queueId);
 if(from<0||!Number.isInteger(to)||to===from||to<0||to>=queue.length)fail(409,'현재 순서와 이동할 위치를 확인하세요.');
 // Never rewrite arrival times, public ticket numbers, appointment or audit history.
 queue.splice(to,0,...queue.splice(from,1));
 const start=Math.min(...queue.map(q=>q.createdAt),now-queue.length);
 let i=0;
 next.queue=next.queue.map(q=>{
  if(q.status!=='waiting')return q;
  const row=queue[i];row.careSort=start+i++;return row;
 });
 const detail={before:from+1,after:to+1,reason};
 queue[to].careLastMove={...detail,at:now,actor:who.id};
 next.audit=[...next.audit,{type:'CARE_WAIT_ORDER',ref:input.queueId,queueRef:input.queueId,actor:who.id,at:now,detail}].slice(-5000);
 next.revision++;next.updatedAt=now;return next;
}
function checkReviews(store,state,who,now,beds){
 let map=reviews.get(store);
 if(!map){map=new Map();reviews.set(store,map);}
 for(const [id,r] of map)if(now>=r.until||!state.beds.some(b=>b.id===id&&!b.visitId&&(b.readiness||'ready')==='ready'))map.delete(id);
 if(beds!==undefined){
  if(!has(who,'edit'))fail(403,'배정 권한이 필요합니다.');
  if(!Array.isArray(beds)||beds.length>200||beds.some(v=>typeof v!=='string'))fail(400,'대상 베드를 확인하세요.');
  for(const [id,r] of map)if(r.user===who.id&&!beds.includes(id))map.delete(id);
  for(const id of beds){
   if(!state.beds.some(b=>b.id===id&&!b.visitId&&(b.readiness||'ready')==='ready'))continue;
   if(!map.has(id)||map.get(id).user===who.id)map.set(id,{user:who.id,until:now+15000});
  }
 }
 return Array.from(map).filter(([,r])=>r.user!==who.id).map(([id])=>id);
}
// Explicit, short-lived private drafts. No patient labels, no mutation of the live queue.
async function waitDraft(store,who,data,now){
 const fs=require('node:fs/promises'),path=require('node:path'),{unseal}=require('./local-auth.cjs');
 const {createHash}=require('node:crypto'),file=path.join(store.dir,'private-wait-drafts.enc');
 const state=await store.read(),row=state.queue.find(r=>r.status==='waiting'&&r.id===data.queueId);
 if(!row)fail(409,'이미 처리된 대기입니다.');
 const hash=v=>createHash('sha256').update(JSON.stringify(v)).digest('hex');
 const tag=hash([who.id,row.id,row.createdAt]),basis=hash(row.waitReason||'');
 let all=[];
 try{all=unseal(JSON.parse(await fs.readFile(file,'utf8')),store.key).rows}
 catch(err){if(err.code!=='ENOENT')fail(503,'보관된 초안을 확인할 수 없습니다.')}
 if(!Array.isArray(all))fail(503,'보관된 초안을 확인하세요.');
 const recent=all.filter(r=>r.until>now),found=recent.find(r=>r.tag===tag);
 if(data.action==='read'){
  if(recent.length<all.length)await store.atomic(file,{rows:recent});
  if(found&&found.basis!==basis)fail(409,'저장된 대기 사유가 변경되어 이전 초안을 불러올 수 없습니다.');
  return {text:found?.text||''};
 }
 if(data.action!=='save'||typeof data.text!=='string'||data.text.length>80||/[\x00-\x1f]/.test(data.text))fail(400,'초안은 80자 이내로 입력하세요.');
 const rows=recent.filter(r=>r.tag!==tag);
 if(data.text.trim()){
  if(data.original!==(row.waitReason||''))fail(409,'다른 직원이 변경했습니다. 최신 사유를 확인하세요.');
  if(rows.length>=1000)fail(409,'보관할 공간이 부족합니다.');
  rows.push({tag,basis,text:data.text.trim(),until:now+12*3600000});
 }
 await store.atomic(file,{rows});return {saved:!!data.text.trim()};
}
async function handle({req,res,url,store,user,C,serial,maintenance,limit,body,json,error,secureLocal,cloud,RELEASE,broadcast,callDelivery}){
 if(!(secureLocal||cloud)||!has(user,'view')||!has(user,'call'))throw error(403,'조회와 호출 권한이 필요합니다.');
 const station=url.searchParams.get('station');
 if(!ops.stations.includes(station)||user.role==='radiology'&&station!=='radiology')throw error(403,'수신 구역을 확인하세요.');
 if(req.method==='GET'){
  const state=await store.read(),now=Date.now();
  const response={account:user.id,serverAt:now,revision:state.revision,reviews:checkReviews(store,state,user,now)};
  if(url.searchParams.get('view')==='order'){
   if(!has(user,'edit'))throw error(403,'편집 권한을 확인하세요.');
   response.order=state.queue.filter(q=>q.status==='waiting').map(q=>({id:q.id,name:q.name,chart:q.chart,reason:q.careLastMove?.reason}));
  }else response.calls=list(state,user,station,now,callDelivery,url.searchParams.get('mask')!=='off').map(({ref,...row})=>row);
  return json(res,200,response);
 }
 if(req.method!=='POST')throw error(405,'잘못된 요청입니다.');
 if(req.headers['x-care-version']!==RELEASE)throw error(426,'화면을 새로고침하세요.');
 limit(req,'care180',120,60000);
 const data=await body(req,8192);
 if(!data||data.account!==user.id)throw error(403,'직원 계정이 변경되었습니다.');
 if(data.op==='draft'){
  if(!secureLocal||!store.key||!has(user,'edit'))throw error(403,'암호화 서버에서 편집 권한이 필요합니다.');
  return json(res,200,await serial(()=>{
   if(maintenance.active)throw error(423,'점검 중입니다.');
   return waitDraft(store,user,data,Date.now());
  }));
 }
 if(data.op==='review')return json(res,200,{reviews:checkReviews(store,await store.read(),user,Date.now(),data.beds)});
 const result=await serial(async()=>{
  if(maintenance.active)throw error(423,'점검 중입니다.');
  const previous=await store.read(),at=Date.now();
  const next=data.op==='reorder'?reorder(previous,data,user,at,C):updateCall(previous,data,user,station,at,C,callDelivery);
  C.validate(next);
  if(!await store.commit(next,previous,user.id,data.op==='reorder'?'CARE_WAIT_ORDER':'SIGNAL_TEAM'))throw error(409,'현황이 변경됐습니다. 다시 확인하세요.');
  return {ok:true,revision:next.revision};
 });
 broadcast();
 return json(res,200,result);
}
module.exports={handle,list,updateCall,reorder,checkReviews};
