'use strict';
// These are requests to staff. Never enqueue a patient announcement or
// populate legacy lastCalledAt, which would replay it on older receivers.
const {createHash}=require('node:crypto');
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
  if(q.status==='waiting'){
   const label=q.name.normalize('NFC').trim();
   if(names.has(label))duplicates.add(label);
   names.add(label);
   if(a?.bedId)reserved.add(a.bedId);
   const auto=!!q.automatic&&!a?.arrived;
   const item={...publicRow(s,q,day),...details(a),automatic:auto,held:!!q.waitReason,careSort:q.careSort||q.createdAt,
     blocked:!!(auto||!q.chart||q.away||q.identityStatus==='unresolved'),away:!!q.away};
   if(a&&receipts.get(q.id)?.calledAt===a.calledAt)item.receivedAt=receipts.get(q.id).at;
   rows.push(item);
  }
  if(a?.changedAt>=now-86400000){
   for(const e of a.history||[])if(e.changedAt>=now-86400000)history.push({...publicRow(s,q,day),...details(e)});
   history.push({...publicRow(s,q,day),...details(a)});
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
 if(a&&ctx.receipts.get(q.id)?.calledAt===a.calledAt)previous.receivedAt=ctx.receipts.get(q.id).at;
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
    if(a.playDeviceKey&&a.playDeviceKey!==key)fail(409,'다른 PC에서 방송한 호출입니다.');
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
 const next=C.copy(s),row=next.queue.find(r=>r.id===q.id);
 row.admission186=record;
 if(away!==q.away){row.away=away;if(!away)row.returnedAt=at;
  // Suppress recovery of any prior waiting-room notification on return.
  if(away&&!row.callResponse&&!row.workReply){delete row.lastCalledAt;delete row.lastCalledBy;}
 }
 next.revision++;next.updatedAt=at;
 next.audit.push({type:'ADMISSION186_'+d.action.toUpperCase(),ref:q.id,queueRef:q.id,actor:u.id,at});
 if(next.audit.length>5000)next.audit=next.audit.slice(-5000);
 C.validate(next);
 return {next,playText};
}
function create({store,C,serial,broadcast,maintenance,body,limit,json,RELEASE}){
 const live=new Set(),exclusive=new Set(),receipts=new Map();
 const alive=c=>!c.res.destroyed&&!c.res.writableEnded&&canUse(c.user)&&stations.includes(c.station);
 const online=()=>{for(const c of live)if(c.station==='frontdesk'&&alive(c))return true;return false;};
 function read(s,at=Date.now()){return snapshot(s,online(),C.day(at),receipts,at)}
 function emit(s,only){
  if(!live.size)return;
  let packet;
  for(const c of live){
   if(only&&only!==c||!alive(c))continue;
   if(c.res.writableLength>1024*1024){c.res.destroy();continue;}
   if((c.lastAdmissionRevision??-1)>s.revision)continue;
   packet??='event: admission186\ndata: '+JSON.stringify(read(s))+'\n\n';
   try{c.res.write(packet);c.lastAdmissionRevision=s.revision;}catch{c.res.destroy();}
  }
 }
 function refresh(only){
  // No extra state copy or I/O in the legacy notification path.
  if(!live.size)return;
  store.read().then(s=>emit(s,only)).catch(()=>{if(only)only.res.end();});
 }
 function connect(c){
  const prev=online();live.add(c);
  refresh(prev===online()?c:null);
  let removed=false;
  const remove=()=>{
   if(removed)return;
   removed=true;live.delete(c);
   if(c.station==='frontdesk'&&!online())refresh();
  };
  c.res.once('close',remove);return remove;
 }
 function commit(next,previous,command){
  if(!live.size&&!receipts.size)return;
  if(command!=='ADMISSION186'&&!changing(previous,next))return;
  for(const [key,val] of receipts)if(!next.queue.some(q=>q.id===key&&q.status==='waiting'&&q.admission186?.calledAt===val.calledAt))receipts.delete(key);
  emit(next);
 }
 async function handle({req,res,url,user,token}){
  if(!canUse(user))fail(403,'조회와 호출 권한이 필요합니다.');
  if(req.method==='GET'){
   if(!stations.includes(url.searchParams.get('station')))fail(403,'수신 구역을 확인하세요.');
   return json(res,200,read(await store.read()));
  }
  if(req.method!=='POST')fail(405,'요청 방식을 확인하세요.');
  if(req.headers['x-care-version']!==RELEASE)fail(426,'새 화면으로 다시 접속하세요.');
  const d=await body(req,2048);
  if(!d||!['call','cancel','release','reply','return','play','received'].includes(d.action)||typeof d.queueId!=='string'||!d.queueId||!Number.isSafeInteger(d.calledAt))fail(400,'요청 번호와 호출 시각을 확인하세요.');
  const desk=['reply','return','play','received'].includes(d.action);
  if(d.station!==(desk?'frontdesk':'therapy'))fail(403,'작업 장소가 일치하지 않습니다.');
  limit(req,d.action==='received'?'admission-ack':'admission-action',120,60000,user);
  const task=async()=>{
   if(maintenance.active)fail(423,'점검 중에는 호출할 수 없습니다.');
   const s=await store.read(),at=Date.now();
   if(desk&&!Array.from(live).some(c=>c.token===token&&c.user.id===user.id&&c.station==='frontdesk'&&alive(c)))fail(403,'안내데스크 수신 화면에 연결하세요.');
   if(d.action==='received'){
    const q=s.queue.find(q=>q.id===d.queueId&&q.status==='waiting'),a=q?.admission186;
    if(a?.status==='sent'&&a.calledAt===d.calledAt&&receipts.get(q.id)?.calledAt!==a.calledAt){
     receipts.set(q.id,{at,calledAt:a.calledAt});emit(s);
    }
    return read(s,at);
   }
   const {next,playText}=transition(s,d,user,C,at,{online:online(),receipts});
   if(!await store.commit(next,s,user.id,'ADMISSION186'))fail(409,'대기 상태가 변경되었습니다. 다시 확인하세요.');
   broadcast();
   return {...read(next),playText};
  };
  // PC receipts never mutate the board or queue behind clinical writes.
  const response=await (d.action==='received'?task():serial(task));
  return json(res,200,response);
 }
 return {connect,handle,commit,exclusive,canUse};
}
module.exports={create,snapshot,transition,changing};
