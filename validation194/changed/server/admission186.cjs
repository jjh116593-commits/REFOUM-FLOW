'use strict';
// These are requests to staff. Never enqueue a patient announcement or
// populate legacy lastCalledAt, which would replay it on older receivers.
const {createHash,randomUUID}=require('node:crypto');
const {has}=require('./permissions.cjs');
const replies=['안내했어요','화장실','환자 부재','검사 중','진료 중','잠시 대기','귀가함'];
const stations=['therapy','frontdesk'];
const fail=(status,message)=>{throw Object.assign(Error(message),{status});};
const canUse=u=>!!u?.id&&u.role!=='radiology'&&has(u,'view')&&has(u,'call');
const same=(a,b)=>a.normalize('NFC').trim()===b.normalize('NFC').trim();
const ticket=(s,q,day)=>s.settings.numberCalls===true&&q.publicTicketDate===day&&/^\d+$/.test(q.publicTicket||'')?String(q.publicTicket):'';
const available=b=>!!b&&b.areaId!=='manual'&&!b.visitId&&!b.patientId&&(b.readiness||'ready')==='ready';
const publicRow=(s,q,day)=>({queueId:q.id,name:q.name,chart:q.chart,ticket:ticket(s,q,day),createdAt:q.createdAt});
const details=a=>({
 status:a?.status||'ready',reason:a?.reason||'',by:a?.by||'',calledAt:a?.calledAt||0,changedAt:a?.changedAt||0,
 bedId:a?.bedId||'',playedAt:a?.playedAt||0,receivedAt:a?.receivedAt||0
});
const waiting=s=>s.queue.filter(q=>q.status==='waiting');
function snapshot(s,online,day,receipts,now){
 const names=new Set(),duplicates=new Set(),reserved=new Set(),history=[],rows=[];
 for(const q of s.queue){
  const a=q.admission186;
  if(q.status!=='waiting'&&!(a?.changedAt>=now-86400000))continue;
  // The current history entry and the waiting list must show the same
  // device evidence. It never changes the admission status or its author.
  const current=details(a);
  if(q.status==='waiting'&&a?.status==='sent'&&receipts.get(q.id)?.calledAt===a.calledAt){
   const receipt=receipts.get(q.id);
   if(receipt.at)current.receivedAt=receipt.at;
   if(receipt.maskedAt&&!current.receivedAt)current.maskedAt=receipt.maskedAt;
   if(receipt.audioAt)current.audioAt=receipt.audioAt;
  }
  if(q.status==='waiting'){
   const label=q.name.normalize('NFC').trim();
   if(names.has(label))duplicates.add(label);
   names.add(label);
   if(a?.bedId)reserved.add(a.bedId);
   const auto=!!q.automatic&&!a?.arrived;
   const item={...publicRow(s,q,day),...current,automatic:auto,held:!!q.waitReason,careSort:q.careSort||q.createdAt,
     blocked:!!(auto||!q.chart||q.away||q.identityStatus==='unresolved'),away:!!q.away};
   rows.push(item);
  }
  if(a?.changedAt>=now-86400000){
   for(const e of a.history||[])if(e.changedAt>=now-86400000)history.push({...publicRow(s,q,day),...details(e)});
   history.push({...publicRow(s,q,day),...current});
  }
 }
 for(const r of rows)r.duplicate=duplicates.has(r.name.normalize('NFC').trim());
 const beds=s.beds.filter(b=>b.areaId!=='manual').map(b=>({id:b.id,label:b.label||b.name||b.number+'번 베드',available:available(b)&&!reserved.has(b.id)}));
 return {online,revision:s.revision,now,beds,rows:rows.sort((a,b)=>a.careSort-b.careSort),
  history:history.sort((a,b)=>b.changedAt-a.changedAt).slice(0,40)};
}
function changing(prev,next){
 if(prev.queue.length!==next.queue.length||prev.beds.length!==next.beds.length)return true;
 for(let i=0;i<next.queue.length;i++){
  const a=prev.queue[i],b=next.queue[i];
  if(a.id!==b.id||a.status!==b.status||a.chart!==b.chart||a.name!==b.name||a.careSort!==b.careSort||a.waitReason!==b.waitReason||!!a.away!==!!b.away||a.publicTicket!==b.publicTicket||a.admission186?.changedAt!==b.admission186?.changedAt)return true;
 }
 return next.beds.some((b,i)=>{const a=prev.beds[i];return b.id!==a.id||b.visitId!==a.visitId||b.readiness!==a.readiness||b.label!==a.label||b.areaId!==a.areaId})||
  prev.settings.numberCalls!==next.settings.numberCalls;
}
function transition(s,d,u,C,clock,ctx){
 const q=s.queue.find(r=>r.id===d.queueId&&r.status==='waiting');
 if(!q)fail(409,'이미 처리되었거나 대기 목록에서 사라졌습니다.');
 const a=q.admission186;
 if(d.calledAt!==(a?.calledAt||0))fail(409,'이전 요청입니다. 현재 환자와 호출 시각을 확인하세요.');
 const at=Math.max(clock,(a?.changedAt||0)+1);
 const by=String(s.staff?.find(v=>v.active&&v.userId===u.id)?.name||u.nickname||u.username||'직원').slice(0,80);
 const previous=a?details(a):null;
 if(a&&ctx.receipts.get(q.id)?.calledAt===a.calledAt)previous.receivedAt=ctx.receipts.get(q.id).at||0;
 const record={...previous,changedAt:at,by,history:[...(a?.history||[]),...(previous?[previous]:[])].slice(-12),arrived:!!a?.arrived,playDeviceKey:a?.playDeviceKey||''};
 let playText,away=q.away;
 if(d.action==='call'){
  if(!ctx.online)fail(409,'안내데스크 수신 화면이 연결되지 않아 호출하지 않았습니다.');
  if(!q.chart||q.identityStatus==='unresolved'||q.chart!==d.chart||q.away||a&&!['cancelled','back'].includes(a.status))
    fail(409,'환자 정보, 현재 호출 또는 자리 비움 상태를 확인하세요.');
  if(q.waitReason&&d.confirmHold!==true)fail(409,'대기 사유가 있습니다. 환자 상태를 다시 확인하세요.');
  if(q.automatic&&!a?.arrived&&d.confirmArrival!==true)fail(409,'내원 여부를 먼저 확인하세요.');
  if(d.confirmName!==true&&s.queue.some(other=>other!==q&&other.status==='waiting'&&same(other.name,q.name)))fail(409,'동명이인입니다. 차트번호를 확인하세요.');
  const bedId=d.bedId||a?.bedId||'';
  if(bedId){
   if(!has(u,'edit'))fail(403,'사전 지정은 베드 편집 권한이 필요합니다.');
   if(!available(s.beds.find(b=>b.id===bedId))||waiting(s).some(v=>v!==q&&v.admission186?.bedId===bedId))fail(409,'사용 중이거나 정리 또는 사전 지정된 베드입니다.');
  }
  Object.assign(record,{status:'sent',reason:'',calledAt:at,bedId,playedAt:0,receivedAt:0,arrived:true,playDeviceKey:''});
 }else{
  if(!a)fail(409,'유효한 호출이 없습니다.');
  if(d.action==='release'){
   if(!has(u,'edit'))fail(403,'베드 편집 권한이 필요합니다.');
   if(!a.bedId||d.bedId&&a.bedId!==d.bedId)fail(409,'베드 사전 지정을 다시 확인하세요.');
   record.bedId='';record.by=a.by;
  }else if(d.action==='return'){
   if(a.status!=='away'||!q.away)fail(409,'이미 복귀 처리됐거나 변경된 대기입니다.');
   away=null;record.status='back';record.reason='';
  }else{
   if(a.status!=='sent'||q.away)fail(409,'다른 직원이 먼저 처리한 호출입니다.');
   if(d.action==='reply'){
    if(!replies.includes(d.reason))fail(400,'안내 결과를 선택하세요.');
    record.reason=d.reason;record.status=d.reason===replies[0]?'moving':'away';
    if(record.status==='away')away={since:at,actor:u.id,expectedAt:null,reason:({'진료 중':'진료','검사 중':'검사','화장실':'화장실'})[d.reason]||'기타',note:d.reason};
   }else if(d.action==='cancel'){
    record.status='cancelled';record.reason='';record.bedId='';
   }else if(d.action==='play'){
    if(typeof d.device!=='string'||!d.device.trim()||d.device.length>128)fail(400,'방송 PC 설정을 확인하세요.');
    const key=createHash('sha256').update(JSON.stringify([q.id,a.calledAt,d.device])).digest('hex');
    if(a.playDeviceKey&&a.playDeviceKey!==key)fail(409,'이 요청을 처음 방송한 화면에서만 재방송할 수 있습니다. 직접 안내해 주세요.');
    if(a.playedAt&&clock-a.playedAt<15000)fail(429,'15초 후 다시 방송할 수 있습니다.');
    const num=ticket(s,q,C.day(clock));
    if(s.settings.numberCalls===true&&!num)fail(409,'오늘 발급된 대기번호가 없습니다. 방송하지 않았습니다.');
    if(!num&&s.queue.some(other=>other!==q&&other.status==='waiting'&&same(other.name,q.name)))fail(409,'동명이인이 있어 이름을 방송할 수 없습니다. 직접 안내해 주세요.');
    record.playDeviceKey=key;
    playText=(num?'대기번호 '+num+'번':q.name+'님')+', 물리치료실로 들어와 주세요.';
    record.playedAt=at;record.by=a.by;
    record.history.pop();record.history.push({...details(record),status:'played',by});
   }else fail(400,'호출 작업을 확인하세요.');
  }
 }
 const next=require('./history191.cjs').draft(s),row=next.queue.find(r=>r.id===q.id);
 row.admission186=record;
 if(away!==q.away){if(q.away&&!away)row.excluded191=Math.max(0,at-q.createdAt-C.waited191(q,at));row.away=away;if(!away)row.returnedAt=at;
  // Suppress recovery of any prior waiting-room notification on return.
  if(away&&!row.callResponse&&!row.workReply){delete row.lastCalledAt;delete row.lastCalledBy;}
 }
 next.revision++;next.updatedAt=at;
 next.audit.push({type:'ADMISSION186_'+d.action.toUpperCase(),ref:q.id,queueRef:q.id,actor:u.id,at});
 if(next.audit.length>5000)next.audit=next.audit.slice(-5000);
 C.validate(next);
 return {next,playText};
}
// A claim is a short-lived courtesy between open desks, never a patient
// record or a persisted lock. Only the active stream may submit its reply.
// A second stream can take over with the current claim ID when the old desk
// vanishes or its 60 s window elapses. The normal no-claim path stays one tap.
const claimActions=new Set(['claim','takeover','yield']);
const claimDuration=60000;
function create({store,C,serial,broadcast,maintenance,body,limit,json,RELEASE}){
 const live=new Set(),exclusive=new Set(),receipts=new Map(),claims=new Map();
 // The encrypted local store replaces state on commit. Read only. transition()
 // creates a copy before mutation. A receipt never copies past visits.
 const current=()=>!store.cloud&&store.state?Promise.resolve(store.state):store.read();
 let sequence=0,restoreRevision=0;
 const alive=c=>!c.res.destroyed&&!c.res.writableEnded&&canUse(c.user)&&stations.includes(c.station);
 const online=()=>{for(const c of live)if(c.station==='frontdesk'&&alive(c))return true;return false;};
 function multi(){
  let first;
  for(const c of live)if(c.station==='frontdesk'&&alive(c)){
   if(first&&first!==c.token)return true;
   first=c.token;
  }
  return false;
 }
 function read(s,at=Date.now()){
  const data=snapshot(s,online(),C.day(at),receipts,at);
  data.multipleDesks=multi();data.sequence=++sequence;
  if(claims.size)for(const item of data.rows){
   const claim=claims.get(item.queueId);
   if(item.status==='sent'&&claim?.calledAt===item.calledAt)item.claim={...claim};
  }
  return data;
 }
 function manageClaim(s,d,match,user,now){
  const q=s.queue.find(v=>v.id===d.queueId&&v.status==='waiting');
  const a=q?.admission186;
  if(!a||a.status!=='sent'||q.away||a.calledAt!==d.calledAt)fail(409,'대기 또는 안내 상태가 변경되었습니다.');
  const seen=claims.get(q.id);
  const claim=seen?.calledAt===a.calledAt?seen:null;
  if(!match)fail(409,'현재 안내데스크 화면의 연결을 확인하세요.');
  if((claim?.id||'')!==(d.claimId||''))fail(409,'담당 상태가 변경되었습니다. 다시 확인하세요.');
  if(d.action==='yield'){
   if(!claim||claim.owner!==match.admissionBadge||claim.lost)fail(409,'담당 상태가 변경되었습니다.');
   claim.lost=true;
  }else{
   if(d.action==='claim'&&(claim||!multi()))fail(409,'여러 데스크가 연결된 경우에 담당자를 선택할 수 있습니다.');
   if(d.action==='takeover'&&(!claim||(!claim.lost&&claim.until>now)))fail(409,'기존 담당자가 확인 중입니다. 잠시 후 다시 확인하세요.');
   const name=s.staff?.find(v=>v.active&&v.userId===user.id)?.name||user.nickname||('데스크 '+match.admissionBadge.slice(0,4).toUpperCase());
   claims.set(q.id,{id:randomUUID(),calledAt:a.calledAt,owner:match.admissionBadge,by:String(name).slice(0,40),until:now+claimDuration,lost:false});
  }
  return emit(s)||read(s,now);
 }
 const packetFor=x=>'event: admission186\ndata: '+JSON.stringify(x)+'\n\n';
 function emit(s,only){
  if(!live.size)return;
  let packet,data;
  for(const c of live){
   if(only&&only!==c||!alive(c))continue;
   if(c.res.writableLength>1024*1024){c.res.destroy();continue;}
   if((c.lastAdmissionRevision??-1)>s.revision)continue;
   data??=read(s);
   // The per-view secret is sent only to its own SSE stream. Other desks
   // can see the temporary badge but cannot use it to submit a reply.
   const first=c.station==='frontdesk'&&!c.sentView;
   const payload=first?packetFor({...data,view:c.admissionView,badge:c.admissionBadge,restoreRevision}):(packet??=packetFor(data));
   if(first)c.sentView=true;
   try{c.res.write(payload);c.lastAdmissionRevision=s.revision;}catch{c.res.destroy();}
  }
  return data;
 }
 function refresh(only){
  // No extra state copy or I/O in the legacy notification path.
  if(!live.size)return;
  current().then(s=>emit(s,only)).catch(()=>{if(only)only.res.end();});
 }
 function connect(c){
  const prev=online(),multiBefore=multi();
  if(c.station==='frontdesk'){c.admissionView=randomUUID();c.admissionBadge=randomUUID();}
  live.add(c);
  refresh(prev===online()&&multiBefore===multi()?c:null);
  let removed=false;
  const remove=()=>{
   if(removed)return;
   removed=true;live.delete(c);
   if(c.station==='frontdesk'){
    for(const claim of claims.values())if(claim.owner===c.admissionBadge)claim.lost=true;
    refresh();
   }
  };
  c.res.once('close',remove);return remove;
 }
 function commit(next,previous,command){
  // A desk may have been offline for the entire restore. Keep only the
  // revision in memory, including when no streams were active.
  if(command==='RESTORE')restoreRevision=next.revision;
  if(!live.size&&!receipts.size&&!claims.size)return;
  // A restored backup can have identical queue ids and timestamps.
  // Never attribute transport receipts or claims to that older timeline.
  if(command==='RESTORE'){
   receipts.clear();claims.clear();
   for(const c of live)if(c.station==='frontdesk'){
    c.admissionView=randomUUID();c.admissionBadge=randomUUID();c.sentView=false;
   }
  }
  else if(command!=='ADMISSION186'&&!changing(previous,next))return;
  if(receipts.size||claims.size){
   const pending=new Map();
   for(const q of next.queue)if(q.status==='waiting'&&q.admission186?.status==='sent')pending.set(q.id,q.admission186.calledAt);
   for(const m of [claims,receipts])for(const [id,val] of m)if(pending.get(id)!==val.calledAt)m.delete(id);
  }
  emit(next);
 }
 async function handle({req,res,url,user,token}){
  if(!canUse(user))fail(403,'조회와 호출 권한이 필요합니다.');
  if(req.method==='GET'){
   const station=url.searchParams.get('station');
   if(!stations.includes(station))fail(403,'수신 구역을 확인하세요.');
   const data=read(await current());
   if(station==='frontdesk')data.restoreRevision=restoreRevision;
   return json(res,200,data);
  }
  if(req.method!=='POST')fail(405,'요청 방식을 확인하세요.');
  if(req.headers['x-care-version']!==RELEASE)fail(426,'새 화면으로 다시 접속하세요.');
  const d=await body(req,2048);
  if(!d||(!claimActions.has(d.action)&&!['call','cancel','release','reply','return','play','received'].includes(d.action))||typeof d.queueId!=='string'||!d.queueId||!Number.isSafeInteger(d.calledAt))fail(400,'요청 번호와 호출 시각을 확인하세요.');
  const desk=claimActions.has(d.action)||['reply','return','play','received'].includes(d.action);
  if(d.station!==(desk?'frontdesk':'therapy'))fail(403,'작업 장소가 일치하지 않습니다.');
  limit(req,d.action==='received'?'admission-ack':'admission-action',120,60000,user);
  const task=async()=>{
   if(maintenance.active)fail(423,'점검 중에는 호출할 수 없습니다.');
   const s=await current(),at=Date.now();
   if(desk){
    let connected=false,match=null;
    for(const c of live)if(c.token===token&&c.user.id===user.id&&c.station==='frontdesk'&&alive(c)){
     connected=true;
     if(c.admissionView===d.view){match=c;break;}
    }
    if(!connected)fail(403,'안내데스크 수신 화면에 연결하세요.');
    // Legacy requests without a view still follow the original token checks.
    // A supplied view must belong to this live stream, even without a claim.
    if(d.view!==undefined&&!match)fail(409,'안내데스크 연결이 변경되었습니다. 현재 요청을 확인하세요.');
    if(claimActions.has(d.action))return manageClaim(s,d,match,user,at);
    if(d.action==='reply'||d.action==='play'){
     const claim=claims.get(d.queueId);
     if(claim?(claim.owner!==match?.admissionBadge||claim.lost||claim.id!==d.claimId):d.claimId)
      fail(409,'담당자가 바뀌었습니다. 안내 요청에서 담당 상태를 확인하세요.');
    }
   }
   if(d.action==='received'){
    const q=s.queue.find(q=>q.id===d.queueId&&q.status==='waiting'),a=q?.admission186;
    const seen=receipts.get(d.queueId);
    if(d.masked===true){
     if(a?.status==='sent'&&a.calledAt===d.calledAt&&seen?.calledAt!==a.calledAt){
      receipts.set(q.id,{maskedAt:at,calledAt:a.calledAt});
      require('./metrics189.cjs').phase('masked',at-a.calledAt);
      return emit(s)||read(s,at);
     }
     return read(s,at);
    }
    if(a?.status==='sent'&&a.calledAt===d.calledAt&&(!seen?.at||seen.calledAt!==a.calledAt)){
     receipts.set(q.id,{at,calledAt:a.calledAt,...(d.toneStarted===true?{audioAt:at}:{})});
     require('./metrics189.cjs').phase('delivery',at-a.calledAt);
     return emit(s)||read(s,at);
    }
    const prior=receipts.get(d.queueId);
    if(a?.status==='sent'&&prior&&a.calledAt===d.calledAt&&prior.calledAt===d.calledAt&&d.toneStarted===true&&!prior.audioAt){
     prior.audioAt=at;return emit(s)||read(s,at);
    }
    return read(s,at);
   }
   const {next,playText}=transition(s,d,user,C,at,{online:online(),receipts});
   if(!await store.commit(next,s,user.id,'ADMISSION186'))fail(409,'대기 상태가 변경되었습니다. 다시 확인하세요.');
   broadcast();
   return {...read(next),playText};
  };
  // PC receipts never mutate the board or queue behind clinical writes.
  const response=await (d.action==='received'?task():serial(task,['call','reply'].includes(d.action)?{kind:'request',queue:d.queueId,bed:d.bedId||''}:'call'));
  return json(res,200,response);
 }
 return {connect,handle,commit,exclusive,canUse};
}
module.exports={create,snapshot,transition,changing};
