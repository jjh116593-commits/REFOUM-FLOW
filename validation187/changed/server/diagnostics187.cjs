'use strict';
// An opt-in, in-memory loopback over the existing authorized receiver stream.
// No reads of the board, no patient-call queue, no retries into clinical APIs.
const {randomUUID,createHmac,randomBytes}=require('node:crypto');
const fail=(code,message)=>{throw Object.assign(new Error(message),{status:code})};
const stations=['therapy','frontdesk'];
const levels=['ready','muted','gesture','locked','unknown','busy'];
const tones=['started','muted','gesture','locked','unknown','busy','failed'];
const lifetime=45000;
function create({body,limit,json,RELEASE,canUse,maintenance,clock=Date.now}){
 const channels=new Map(), endpoints=new Map(), tests=new Map(), key=randomBytes(32);
 const live=p=>p&&!p.client.res.destroyed&&!p.client.res.writableEnded&&canUse(p.client.user);
 const code=device=>createHmac('sha256',key).update(device).digest('hex').slice(0,18);
 function write(p,data){
  if(!live(p)||p.client.res.writableNeedDrain)return false;
  try{p.client.res.write('event: diag187\ndata: '+JSON.stringify(data)+'\n\n');return true}catch{return false}
 }
 function result(t){
  return {kind:'result',id:t.id,peer:t.to.unit,station:t.to.station,when:t.start,expires:t.start+lifetime,
   displayMs:t.ms??null,tone:t.tone||'',reply:t.answer||'',closed:t.closed||''};
 }
 function close(t,why){
  if(!tests.delete(t.id))return;
  clearTimeout(t.timer);t.closed=why;
  if(why!=='sender')write(t.from,result(t));
  if(why!=='disconnected')write(t.to,{kind:'clear',id:t.id});
  if(t.to.unit){const e=endpoints.get(t.to.unit);if(e)e.last={when:clock(),outcome:t.answer||why}}
 }
 function connect(client){
  if(!stations.includes(client.station)||!client.token||!canUse(client.user))return ()=>{};
  const p={client,id:randomUUID(),station:client.station,health:'unknown'};
  function dispose(){
   if(!channels.delete(p.id))return;
   for(const t of tests.values()){
    if(t.from===p)close(t,'sender');
    else if(t.to===p)close(t,'disconnected');
   }
   if(p.unit){const e=endpoints.get(p.unit);if(e)e.seen=clock()}
  }
  channels.set(p.id,p);client.res.once('close',dispose);
  if(!write(p,{kind:'hello',channel:p.id,station:p.station}))dispose();
  return dispose;
 }
 function receivers(){
  const out=new Map();
  for(const p of channels.values()){
   if(!p.unit||!live(p))continue;
   const n=out.get(p.unit)||{places:new Set(),active:null};
   n.places.add(p.station);
   // Prefer a single foreground, audio-ready window for this browser profile.
   const score=x=>(x.health==='locked'?-10:0)+(x.health==='ready'?4:0)+(x.foreground?2:0)+(x.health==='gesture'?1:0);
   if(!n.active||score(p)>score(n.active))n.active=p;
   out.set(p.unit,n);
  }
  return out;
 }
 function clean(now){
  for(const t of tests.values())if(t.start+lifetime<=now)close(t,'expired');
  const open=receivers();
  for(const [id,e] of endpoints)if(!open.has(id)&&(now-e.seen>4*3600000||endpoints.size>256))endpoints.delete(id);
  return open;
 }
 function list(p,now){
  const open=clean(now),devices=[];
  for(const [unit,e] of endpoints){
   const row=open.get(unit),peer=row?.active;
   const last=e.last&&now-e.last.when<3600000?e.last:null;
   devices.push({unit,short:e.short,station:peer?.station||e.station,health:peer?.health||'offline',
    conflict:!!(row?.places.size>1||peer?.mismatch),foreground:!!peer?.foreground,last});
  }
  return {unit:p.unit,station:p.station,devices,now};
 }
 async function handle({req,res,user,token}){
  if(!token||!canUse(user))fail(403,'로그인과 조회·호출 권한이 필요합니다.');
  if(req.method!=='POST')fail(405,'호출 점검 요청만 가능합니다.');
  if(req.headers['x-care-version']!==RELEASE)fail(426,'새로고침 후 점검하세요.');
  const d=await body(req,1024),p=channels.get(d?.channel);
  if(!live(p)||p.client.token!==token||p.client.user.id!==user.id)fail(403,'이 창의 수신 연결을 다시 확인하세요.');
  if(!p.unit&&d.action!=='health')fail(409,'수신 화면이 준비 중입니다.');
  const now=clock();
  limit(req,d.action==='test'?'diagnostics-test':'diagnostics-status',d.action==='test'?12:120,60000,user);
  let value={ok:true};
  switch(d.action){
   case 'health':{
    if(typeof d.device!=='string'||!/^[a-f0-9-]{20,80}$/i.test(d.device)||!levels.includes(d.health))fail(400,'점검 상태를 확인하세요.');
    const unit=code(d.device);
    if(p.unit&&p.unit!==unit)fail(409,'연결된 수신 화면이 바뀌었습니다.');
    p.unit=unit;p.health=d.health;p.foreground=d.foreground===true;p.mismatch=d.mismatch===true;
    endpoints.set(unit,{station:p.station,seen:now,short:d.device.slice(-6).toUpperCase(),last:endpoints.get(unit)?.last});
    if(endpoints.size>256)clean(now);
    value={unit,station:p.station,now};break;
   }
   case 'list': value=list(p,now);break;
   case 'test':{
    if(maintenance?.active)fail(423,'업데이트 점검 완료 후 시도하세요.');
    const open=clean(now),entry=open.get(d.target),to=entry?.active;
    if(!to)fail(409,'대상 화면이 연결되어 있지 않습니다.');
    if(to.unit===p.unit||to.station===p.station||to.station!==d.station||entry.places.size!==1||open.get(p.unit)?.places.size!==1||p.mismatch||to.mismatch)fail(409,'양쪽 수신 장소를 다시 확인하세요.');
    if(p.health==='locked'||to.health==='locked')fail(409,'자리비움 해제 후 확인하세요.');
    for(const t of tests.values())if([p.unit,to.unit].some(id=>id===t.from.unit||id===t.to.unit))fail(409,'이미 점검 중입니다. 진행 중인 점검을 마쳐 주세요.');
    if(now-(to.lastSent??-Infinity)<5000)fail(429,'5초 후 다시 점검하세요.');
    const t={from:p,to,start:now,id:randomUUID()};
    if(!write(to,{kind:'prompt',id:t.id,station:p.station,peer:p.unit,short:endpoints.get(p.unit)?.short,when:now,ttl:lifetime}))fail(409,'수신 상태가 불안정합니다. 다시 확인하세요.');
    to.lastSent=now;
    tests.set(t.id,t);t.timer=setTimeout(()=>close(t,'expired'),lifetime);t.timer.unref?.();
    value=result(t);break;
   }
   case 'display': case 'answer': case 'cancel':{
    const t=tests.get(d.id);
    if(!t||(d.action==='cancel'?t.from:t.to)!==p)fail(409,'이미 종료됐거나 다른 화면의 점검입니다.');
    if(now>=t.start+lifetime){close(t,'expired');fail(409,'점검 시간이 지났습니다.');}
    if(d.action==='cancel'){close(t,'cancelled');break}
    if(d.action==='display'){
     if(!tones.includes(d.tone))fail(400,'재생 상태를 확인하세요.');
     if(t.ms==null){t.ms=Math.max(0,now-t.start);t.tone=d.tone;write(t.from,result(t));}
    }else{
     if(!['heard','silent'].includes(d.reply))fail(400,'청취 결과를 선택하세요.');
     if(p.health==='locked')fail(409,'자리비움 해제 후 확인하세요.');
     t.ms??=Math.max(0,now-t.start);t.answer=d.reply;close(t,'answered');
    }
    break;
   }
   default:fail(400,'점검 작업을 확인하세요.');
  }
  return json(res,200,value);
 }
 return {connect,handle};
}
module.exports={create};
