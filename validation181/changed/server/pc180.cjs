'use strict';
// Owner controls the installation policy and the separate manual check schedule.
// No executable path or installation command is accepted from a browser.
const fs=require('node:fs/promises'),path=require('node:path');
const {atomicWrite}=require('./durable-io.cjs');
const {review}=require('./update-safety.cjs');
const clients=new Map();
const valid=s=>typeof s==='string'&&/^[a-f0-9]{24}$/.test(s);
const today=t=>Number.isSafeInteger(t)&&t>Date.now()-86400000;
const live=v=>v&&Date.now()-v.at<75000;
let chain=Promise.resolve();
async function plans(store){
 try{
  const rows=JSON.parse(await fs.readFile(path.join(store.dir,'pc-schedule-v180.json'),'utf8'));
  return new Map(rows.filter(r=>valid(r.id)&&today(r.due)).map(r=>[r.id,r.due]));
 }catch(e){if(e.code==='ENOENT')return new Map();throw e}
}
const sortPC=(a,b)=>b.at-a.at;
async function block(store,maintenance){
 const state=await store.read();
 const pending=(state.deskCallStatuses||[]).some(c=>c.status==='pending'&&Date.now()-c.at<600000);
 return maintenance.active?'업데이트 준비 중':maintenance.status().dirtyClients?'작성 중인 내용 있음':pending?'호출 처리 중':review(state).blocked?'대기·치료·종료 확인 필요':'';
}
function reason(row){return !live(row)?'연결 점검 필요':row.dirty?'PC 입력 중':!row.sound?'호출음 점검 필요':''}
// These settings never supply a URL, shell command, file name or hash to a receiver.
const agents=new Map(),configFile=store=>path.join(store.dir,'staff-install-policy.json');
const stages=['current','waiting','working','downloading','ready','deferred','installing','error','recovered','login','offline'];
const isPolicy=b=>typeof b?.enabled==='boolean'&&Number.isInteger(b.hour)&&b.hour>=0&&b.hour<24&&Number.isInteger(b.idle)&&b.idle>=10&&b.idle<=120;
async function policy(store){
 try{
  const p=JSON.parse(await fs.readFile(configFile(store),'utf8'));
  if(isPolicy(p))return {enabled:p.enabled,hour:p.hour,idle:p.idle};
  throw Error('직원용 업데이트 설정을 확인해 주세요.');
 }catch(e){if(e.code==='ENOENT')return {enabled:false,hour:19,idle:10};throw e}
}
async function autoHold(store,maintenance){
 const s=await store.read();
 if(s.sessions.some(t=>['paused','running'].includes(t.status))||s.alerts.some(a=>!a.ackAt))return '치료 진행 또는 종료 확인 중';
 if(s.beds.some(b=>b.visitId)||s.queue.some(q=>q.status==='waiting'))return '입실 또는 대기 환자 있음';
 return block(store,maintenance);
}
async function handle({req,res,secureLocal,user,hasPermission,body,json,error,maintenance,RELEASE,limit,url,store,authorize}){
 if(!secureLocal||!(hasPermission(user,'view')||hasPermission(user,'call')))throw error(403,'직원 로그인이 필요합니다.');
 limit(req,'pc180',45,60000,user);
 for(const [k,c] of clients)if(!today(c.at))clients.delete(k);
 if(req.method==='GET'){
  if(user.role!=='owner')throw error(403,'관리자만 확인할 수 있습니다.');
  const booked=await plans(store),stop=await block(store,maintenance);
  const rows=Array.from(clients.values()).sort(sortPC).map(c=>({...c,online:live(c),due:booked.get(c.id)||0,hold:reason(c)||stop}));
  for(const [id,due] of booked)if(!clients.has(id))rows.push({id,at:0,due,online:false,hold:'재연결 대기'});
  return json(res,200,{policy:await policy(store),agents:[...agents.values()].filter(x=>today(x.at)).map(x=>({...x,online:Date.now()-x.at<180000})),rows,stop,version:RELEASE,verified:maintenance.status().backupVerifiedAt});
 }
 if(req.method!=='POST')throw error(405,'지원하지 않는 요청입니다.');
 if(req.headers['x-care-version']!==RELEASE)throw error(426,'화면을 다시 열어 주세요.');
 const b=await body(req,1800),current=await authorize(req);
 if(current.id!==user.id||b?.actor!==user.id||!valid(b.id))throw error(409,'계정과 PC를 다시 확인하세요.');
 const id=b.id;
 if(b.op==='agent'){
  if(!/^1\.9\.\d{1,4}(?:\.0)?$/.test(b.app)||!stages.includes(b.stage))throw error(400,'직원용 버전과 상태를 확인하세요.');
  for(const [key,v] of agents)if(!today(v.at))agents.delete(key);
  if(!agents.has(id)&&agents.size>=500)throw error(429,'연결된 직원 PC가 너무 많습니다.');
  const rule=await policy(store);
  const hold=rule.enabled&&b.app.replace(/\.0$/,'')!==RELEASE?await autoHold(store,maintenance):'';
  agents.set(id,{id,at:Date.now(),stage:b.stage,station:['therapy','frontdesk','manual','radiology'].includes(b.station)?b.station:'',app:b.app,hold});
  return json(res,200,{...rule,version:RELEASE,hold});
 }
 if(b.op==='status'){
  if(!clients.has(id)&&clients.size>=500)throw error(429,'연결 화면이 너무 많습니다.');
  const item={id,at:Date.now(),station:['therapy','frontdesk','radiology','manual'].includes(b.station)?b.station:'',app:/^1\.9\.\d{1,4}(?:\.0)?$/.test(b.app)?String(b.app):'',sound:b.sound===true,dirty:b.dirty!==false,screen:RELEASE};
  clients.set(id,item);
  const due=(await plans(store)).get(id)||0;
  return json(res,200,{due,hold:due&&due<=Date.now()?reason(item)||await block(store,maintenance):''});
 }
 if(current.role!=='owner')throw error(403,'관리자 전용입니다.');
 if(b.op==='policy'){
  if(!isPolicy(b))throw error(400,'시작 시간과 미사용 시간(10~120분)을 확인하세요.');
  const op=chain.then(()=>atomicWrite(configFile(store),JSON.stringify({enabled:b.enabled,hour:b.hour,idle:b.idle})));
  chain=op.catch(()=>{});await op;
  return json(res,200,{ok:true});
 }
 if(!['plan','cancel'].includes(b.op))throw error(400,'작업을 확인하세요.');
 const op=chain.then(async()=>{
  const booked=await plans(store);
  if(b.op==='plan'){
   if(!Number.isSafeInteger(b.due)||b.due<Date.now()||b.due>Date.now()+31*86400000)throw error(400,'31일 안의 미래 시각을 선택하세요.');
   const hold=reason(clients.get(id))||await block(store,maintenance);
   if(hold)throw error(409,hold+' · 예약을 보류합니다.');
   booked.set(id,b.due);
  }else booked.delete(id);
  await atomicWrite(path.join(store.dir,'pc-schedule-v180.json'),JSON.stringify(Array.from(booked,([id,due])=>({id,due}))));
 });
 chain=op.catch(()=>{});await op;
 return json(res,200,{ok:true});
}
module.exports={handle};
