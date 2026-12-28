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
 const state=store.secure&&store.state||await store.read();
 const pending=(state.deskCallStatuses||[]).some(c=>c.status==='pending'&&Date.now()-c.at<600000);
 return maintenance.active?'업데이트 준비 중':maintenance.status().dirtyClients?'작성 중인 내용 있음':pending?'호출 처리 중':review(state).blocked?'대기·치료·종료 확인 필요':'';
}
function reason(row){return !live(row)?'연결 점검 필요':row.dirty?'PC 입력 중':!row.sound?'호출음 점검 필요':''}
// These settings never supply a URL, shell command, file name or hash to a receiver.
// The client can report its own version and a short stage code only. Do not persist
// user IDs, workstation paths, patient details, exception text or web view records.
const inventoryFile=store=>path.join(store.dir,'staff-devices-v183.json');
const stageReason={
 space:'저장 공간이 부족합니다. 직원 PC 여유 공간 확인',network:'패키지 서버 연결 실패',integrity:'체크섬 오류로 설치 중단',package:'패키지 형식 확인 필요',
 storage:'파일 저장 또는 접근 실패',verify:'재시작 후 연결 확인 필요',install:'설치 실패',unknown:'직원용 설치 기록 확인 필요'
};
async function devices(store){
 try{
  const rows=JSON.parse(await fs.readFile(inventoryFile(store),'utf8'));
  if(!Array.isArray(rows)||!rows.every(r=>valid(r.id)&&Array.isArray(r.history)))throw new Error('직원 PC 목록을 읽을 수 없습니다.');
  return new Map(rows.map(r=>[r.id,r]))
 }catch(e){if(e.code==='ENOENT')return new Map();throw e}
}
function change(store,fn){
 const job=chain.then(async()=>{
  const rows=await devices(store);
  const answer=await fn(rows);
  await atomicWrite(inventoryFile(store),JSON.stringify([...rows.values()]));
  return answer;
 });
 chain=job.catch(()=>{});return job
}
function logPC(row,code,why,goal,prior=row.app){
 row.history.unshift({at:Date.now(),code,why,from:prior,to:row.app,goal});
 row.history.length=Math.min(row.history.length,80)
}
const simple=s=>String(s).replace(/\.0$/,'');
const connected=x=>Date.now()-x.at<180000;
const supported=x=>Number(simple(x.app).split('.')[2])>=181;
async function heartbeat(store,id,b,rule,hold,goal,error){
 const now=Date.now(),latest=simple(b.app)===goal;
 return change(store,rows=>{
  const prev=rows.get(id);
  if(!prev&&rows.size>=500)throw error(429,'등록된 직원 PC가 너무 많습니다.');
  const row=prev||{id,name:'',history:[],due:0,app:b.app};
  const station=['therapy','frontdesk','manual','radiology'].includes(b.station)?b.station:'';
  const changed=simple(row.app)!==simple(b.app),old=row.app,was=row.stage;
  Object.assign(row,{app:b.app,station,at:now,stage:b.stage,hold});
  if(row.requestedFor&&row.requestedFor!==goal){row.due=0;row.requestedFor=''}
  if(!prev)logPC(row,'seen','직원용 앱 첫 연결',goal,'');
  if(changed||latest&&b.ticket===true&&row.confirmed!==goal){
   const auto=latest&&b.ticket===true;
   const manual=latest&&!auto&&b.manual===true;
   row.result=auto?'auto':manual?'manual':'observed';
   row.confirmed=simple(b.app);
   row.reason=auto?'자동 설치 후 새 버전 연결 확인':manual?'수동 설치 후 새 버전 연결 확인':'설치 버전 변경 확인 · 설치 경로 미확인';
   row.resultAt=now;logPC(row,row.result,row.reason,goal,old)
  }
  if(latest){
   row.due=0;row.requestedFor='';
   if(!row.result){row.result='observed';row.reason='설치 버전 확인 · 설치 경로 미확인';row.resultAt=now}
  }else if(['error','recovered'].includes(b.stage)){
   const why=b.stage==='recovered'?'이전 버전으로 복구':Object.hasOwn(stageReason,b.reason)?stageReason[b.reason]:stageReason.unknown;
   if(was!==b.stage||row.reason!==why){
    row.result='error';row.reason=why;row.resultAt=now;logPC(row,'error',why,goal)
   }
  }else if(was!==b.stage&&['downloading','ready','installing','deferred','login'].includes(b.stage)){
   logPC(row,b.stage,({downloading:'패키지 다운로드 시작',ready:'다운로드 및 체크섬 대조 완료',installing:'설치 전 상태 재확인',deferred:'사용자가 내일로 연기',login:'자동 로그인 필요'})[b.stage],goal)
  }
  const ready=rule.enabled&&row.due>0&&row.due<=now;
  if(rule.enabled&&row.due>now&&!hold)row.hold='개별 예약 시각 대기';
  rows.set(id,row);
  const result={...rule,hour:ready?0:rule.hour,version:goal,hold:row.hold};
  if(ready&&b.protocol===183)result.request=row.due;
  return result
 })
}
async function manage(store,b,goal,error){
 return change(store,async rows=>{
  const row=rows.get(b.id);
  if(!row)throw error(404,'직원 PC가 아직 보고하지 않았습니다.');
  if(b.op==='rename'){
   if(typeof b.name!=='string'||b.name.trim().length>32||/[\x00-\x1f\x7f]/.test(b.name))throw error(400,'PC 이름은 32자 이내로 입력해 주세요.');
   row.name=b.name.trim();return
  }
  if(b.op==='cancelInstall'){
   row.due=0;row.requestedFor='';logPC(row,'cancel','개별 예약 취소 · 공통 설정 적용',goal);return
  }
  if(!supported(row)||simple(row.app)===goal||Number(simple(row.app).split('.')[2])>Number(goal.split('.')[2]))throw error(409,'설치 버전을 다시 확인하세요.');
  if(!(await policy(store)).enabled)throw error(409,'직원용 자동 설치를 먼저 켜 주세요.');
  if(connected(row)&&row.stage==='installing')throw error(409,'설치 결과를 기다리고 있습니다.');
  const now=Date.now();
  if(b.op==='retry'){
   if(!connected(row))throw error(409,'다시 연결한 후 재시도하세요.');
   row.due=now;
  }else{
   if(!Number.isSafeInteger(b.due)||b.due<=now||b.due>now+90*86400000)throw error(400,'90일 안의 미래 시각을 선택하세요.');
   row.due=b.due
  }
  row.requestedFor=goal;
  logPC(row,b.op,b.op==='retry'?'재시도 요청 · 업무 종료 및 미사용 조건 적용':'설치 예약 · '+new Date(b.due).toLocaleString('ko-KR',{timeZone:'Asia/Seoul'}),goal)
 })
}


const configFile=store=>path.join(store.dir,'staff-install-policy.json');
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
 if(store.lastBackupError)return '서버 백업 상태 확인 필요';
 const s=store.secure&&store.state||await store.read();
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
  return json(res,200,{policy:await policy(store),agents:[...(await devices(store)).values()].sort(sortPC).map(x=>({...x,online:connected(x),supported:supported(x)})),rows,stop,version:RELEASE,verified:maintenance.status().backupVerifiedAt});
 }
 if(req.method!=='POST')throw error(405,'지원하지 않는 요청입니다.');
 if(req.headers['x-care-version']!==RELEASE)throw error(426,'화면을 다시 열어 주세요.');
 const b=await body(req,1800),current=await authorize(req);
 if(current.id!==user.id||b?.actor!==user.id||!valid(b.id))throw error(409,'계정과 PC를 다시 확인하세요.');
 const id=b.id;
 if(b.op==='agent'){
  if(typeof b.app!=='string'||!/^1\.9\.\d{1,4}(?:\.0)?$/.test(b.app)||!stages.includes(b.stage))throw error(400,'직원용 버전과 상태를 확인하세요.');
  const rule=await policy(store);
  const hold=rule.enabled&&b.app.replace(/\.0$/,'')!==RELEASE?await autoHold(store,maintenance):'';
  return json(res,200,await heartbeat(store,id,b,rule,hold,RELEASE,error));
 }
 if(b.op==='status'){
  if(!clients.has(id)&&clients.size>=500)throw error(429,'연결 화면이 너무 많습니다.');
  const item={id,at:Date.now(),station:['therapy','frontdesk','radiology','manual'].includes(b.station)?b.station:'',app:/^1\.9\.\d{1,4}(?:\.0)?$/.test(b.app)?String(b.app):'',sound:b.sound===true,dirty:b.dirty!==false,screen:RELEASE};
  const p189=b.performance189;
  if(p189&&typeof p189==='object'){
   const validMs=n=>Number.isSafeInteger(n)&&n>=0&&n<=86400000?n:null;
   item.performance189={response:validMs(p189.response),callAgo:validMs(p189.callAgo),sound:['audio','audio-error','blocked','muted'].includes(p189.sound)?p189.sound:''};
  }
  clients.set(id,item);
  const due=(await plans(store)).get(id)||0;
  return json(res,200,{due,hold:due&&due<=Date.now()?reason(item)||await block(store,maintenance):''});
 }
 if(current.role!=='owner')throw error(403,'관리자 전용입니다.');
 if(['retry','installAt','cancelInstall','rename'].includes(b.op)){
  await manage(store,b,RELEASE,error);return json(res,200,{ok:true});
 }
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
// No names, device identifiers, versions or histories in the shared health panel.
async function totals188(store){
 const rows=[...(await devices(store)).values()];
 return {online:rows.filter(connected).length,total:rows.length};
}
module.exports={handle,totals188};
