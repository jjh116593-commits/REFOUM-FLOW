'use strict';
const radiologyPresence=require('./radiology.cjs').createPresence();
const callRegistration=require('./call-registration.cjs');
const {treatmentEvents}=require('./treatment-notices.cjs');
const https=require('node:https'),{LocalAuth,unseal}=require('./local-auth.cjs');
const fix67Quick=require('./fix67-quick.cjs');
const {BookingSheets,CALLBACK:bookingSheetsCallback}=require('./google-booking-sync.cjs');
const {has:hasPermission}=require('./permissions.cjs');
const http=require('node:http'),fs=require('node:fs/promises'),path=require('node:path'),crypto=require('node:crypto');
const C=require('../src/core.js'),{Store}=require('./store.cjs'),{pushRouting,pushAllowed}=require('./routing.cjs');
const RELEASE=require('../package.json').version,{Maintenance}=require('./update-safety.cjs');
const PORT=Number(process.env.PORT||8787),HOST=process.env.HOST||'127.0.0.1',cloud=process.env.APP_MODE==='cloud',secureLocal=process.env.APP_MODE==='local-secure';
const localAuth=secureLocal?new LocalAuth(process.env.LOCAL_AUTH_FILE||path.resolve(process.env.DATA_DIR||'data-secure','accounts.json')):null;
const ORIGIN=process.env.PUBLIC_ORIGIN||`http://localhost:${PORT}`;
const {PortableBackups}=require('./portable-backup.cjs'),{validateConnection}=require('./configuration.cjs');
const fix34CallTests=new Map();
const store=new Store(process.env),externalBackups=new PortableBackups(store,process.env),clients=new Set(),chatClients=new Set(),root=path.resolve(__dirname,'../public');
const {createGomoku}=require('../public/fix67/mini/rooms.js');
// Game events carry no chat content. The authenticated client retrieves its own snapshot.
function canPlayGomoku(u){return !!u&&['message','view','call'].every(scope=>hasPermission(u,scope));}
function duelPerson(u){return {id:u.id,name:u.nickname&&u.nickname!==u.username?u.nickname+' ('+u.username+')':u.username};}
function duelConnections(){
 const online=[];
 if(secureLocal)for(const c of [...clients,...chatClients]){
  if(!c.duelReady||c.res.writableEnded||c.res.destroyed)continue;
  const fresh=localAuth.get(c.token);
  if(canPlayGomoku(fresh)&&fresh.id===c.user.id)online.push({c,person:duelPerson(fresh)});
 }
 return online;
}
let duelRosterTimer=null;
function signalDuelRoster(){
 if(!secureLocal||duelRosterTimer)return;
 duelRosterTimer=setTimeout(()=>{
  duelRosterTimer=null;
  for(const {c} of duelConnections())try{c.res.write('event: gomoku-list\ndata: {}\n\n');}catch{}
 },220);
 duelRosterTimer.unref();
}
const staffDuels=secureLocal?createGomoku({
 makeId:()=>crypto.randomUUID(),makeCode:()=>String(crypto.randomInt(100000,1000000)),
 rules:require('../public/fix67/mini/rules.js'),
 notify(ids,roster){
  for(const {c,person} of duelConnections())if(ids.includes(person.id))try{c.res.write('event: gomoku\ndata: {}\n\n');}catch{}
  if(roster)signalDuelRoster();
 }
}):null;
const races=secureLocal?require('./arcade.cjs').createArcade({
 notify(ids){
  for(const {c,person} of duelConnections())if(ids.includes(person.id))try{c.res.write('event: gomoku\ndata: {}\n\n');}catch{}
 }
}):null;
if(staffDuels)setInterval(()=>{staffDuels.sweep();races.sweep();},5000).unref();

// Games use their own encrypted file, queue and error boundary.
let journey;
function travelService(){
 return journey??=require('./travel.cjs').createTravel({
  dir:store.dir,key:store.key,online:()=>duelConnections().map(x=>x.person.id),
  notify(ids){for(const {c,person} of duelConnections())if(ids.includes(person.id))
    try{c.res.write('event: gomoku\ndata: {}\n\n');}catch{}}
 });
}
const cloudSync=secureLocal?new (require('./cloud-sync.cjs').CloudSync)(store):null;
const inbox=new (require('./staff-inbox.cjs').StaffInbox)(store);
const liveChatFile=path.join(store.dir,'staff-live-chat.enc');
async function readLiveChat(){
 try{
  const rows=unseal(JSON.parse(await fs.readFile(liveChatFile,'utf8')),store.key);
  if(!Array.isArray(rows))throw error(500,'채팅 보관 파일 형식을 확인하세요.');
  return rows;
 }catch(e){
  if(e.code!=='ENOENT')throw e;
  return C.copy((await projection187()).signalLiveChat||[]);
 }
}
function boardWithoutLiveChat(state){
 const {signalLiveChat,replyOperations,...board}=state;
 const withoutReply=({workReply,...row})=>workReply?{...row,workReplied:true}:row;
 if(board.queue)board.queue=board.queue.map(withoutReply);
 if(board.deskCallStatuses)board.deskCallStatuses=board.deskCallStatuses.map(withoutReply);
 return board;
}

const maintenance=new Maintenance(store,path.resolve(__dirname,'..'),RELEASE);
const AIBeta=require('./ai-beta.cjs');
const {CallDelivery,recoveryEvents,WINDOW:CALL_EVIDENCE_WINDOW}=require('./call-delivery.cjs'),callDelivery=new CallDelivery();
const stability193=require('./stability193.cjs');
const records193=new (require('./clinical193.cjs').Confirmations)();
const monitor193=secureLocal?new stability193.Monitor(store,callDelivery,externalBackups):null;
const {responseNotice,responseRecipient,prepareWorkReply,bindOrigin}=require('./call-responses.cjs');
// Random, process-local routing key. Neither credentials nor network addresses enter board data.
const routeSalt=crypto.randomBytes(32);
function callEndpoint(req){
 const token=cookie(req,'pt_access');
 return token?crypto.createHmac('sha256',routeSalt).update(token).digest('hex'):null;
}
function recordEndpoint(next,payload,req){
 const row=payload.queueId?next.queue.find(q=>q.id===payload.queueId):next.deskCallStatuses?.find(c=>c.id===payload.id);
 if(!row)return;
 bindOrigin(row,payload.at,callEndpoint(req));
 if(row.originRoute&&payload.sourceStation)payload.canReplySender=true;
}
function callSource(req,explicit){
 if(['frontdesk','therapy','manual','radiology'].includes(explicit))return explicit;
 const token=cookie(req,'pt_access');
 const live=new Set([...clients].filter(c=>token&&c.token===token&&!c.res.writableEnded&&hasPermission(c.user,'call')).map(c=>c.station));
 return live.size===1?[...live][0]:undefined;
}
const replyOps=require('./reply-operations.cjs');
const {createQueueCalls}=require('./queue-calls.cjs'),queueCalls=createQueueCalls();
const {createDeskAnnouncements}=require('./desk-announcements.cjs'),deskAnnouncements=createDeskAnnouncements();
let chain=Promise.resolve(),workerRunning=false,pushRunning=false,lastWorkerAt=null,push,shuttingDown=false;
try{const imported=require('web-push');push=imported.default||imported;}catch{}
const pushEnabled=cloud&&!!push&&!!process.env.VAPID_PUBLIC_KEY&&!!process.env.VAPID_PRIVATE_KEY&&!!process.env.VAPID_SUBJECT;
if(pushEnabled)push.setVapidDetails(process.env.VAPID_SUBJECT,process.env.VAPID_PUBLIC_KEY,process.env.VAPID_PRIVATE_KEY);
const mobilePush=secureLocal?new (require('./mobile-push.cjs').MobilePush)({store,inbox,member:id=>localAuth.member(id),memberName:id=>localAuth.listAccounts().find(u=>u.id===id&&u.active)?.username,validate:validateSubscription,automationAllowed:id=>!!automation&&!automation.error&&automation.data.rules.call.enabled&&(!automation.data.rules.call.recipientUserIds.length||automation.data.rules.call.recipientUserIds.includes(id))}):null;
// These observers only inspect committed snapshots. A private copy of the
// whole chart every two seconds blocked the event loop even with no rules.
const observer192={dir:store.dir,get key(){return store.key},read:async()=>projection187()};
const automation=secureLocal?new (require('./automation.cjs').Automation)({store:observer192,member:id=>localAuth.member(id),notify:async event=>{if(mobilePush)await mobilePush.enqueue(event);for(const c of clients){const u=localAuth.member(c.user.id);if(u&&c.station===event.station&&hasPermission(u,'view')&&hasPermission(u,'call')&&(!event.recipientUserIds.length||event.recipientUserIds.includes(c.user.id)))c.res.write('event: workflow-reminder\ndata: '+JSON.stringify({id:event.id,callRef:event.callRef})+'\n\n');}}}):null;
const dockWork=secureLocal?new (require('./dock-work.cjs').DockWork)({store:observer192,member:id=>localAuth.member(id),notify:event=>mobilePush.enqueue(event)}):null;
const presence=new (require('./presence.cjs').Presence)();
const timeline=secureLocal?new (require('./timeline.cjs').Timeline)(observer192):null;
const revision187=require('./concurrency187.cjs').journal();
const boot187=crypto.randomUUID();
const deltas189=secureLocal?require('./delta189.cjs').journal(boot187,boardWithoutLiveChat):null;
function projection189(req,source,allow=true){
 const state=boardWithoutLiveChat(source);
 if(allow&&deltas189&&req.headers['x-care-version']===RELEASE&&req.headers['x-rf-delta']==='189'){
  const delta189=deltas189.read(req.headers['x-rf-snapshot'],state);
  if(delta189)return {delta189};
 }
 return {state};
}
// Local commits replace store.state only after a successful atomic write.
// Consumers here may only project it or pass it to the copying domain reducer.
function projection187(){return !cloud&&store.state?store.state:store.read()}
const originalCommit=store.commit.bind(store);store.commit=async(...args)=>{const result=await originalCommit(...args);if(result&&secureLocal){
 const start=performance.now();
 revision187.commit(args[0],args[1],args[3]);
 deltas189.commit(args[0],args[1],args[3]);
 metrics189.phase('changes',performance.now()-start);
}if(result)try{admission186.commit(args[0],args[1],args[3]);}catch{console.error('Admission refresh failed');}
if(result&&timeline)await timeline.record(args[0]);return result;};
const metrics189=require('./metrics189.cjs');
let queueDepth188=0;
const priority191=require('./priority191.cjs');
const schedule191=priority191.scheduler();
const history191=require('./history191.cjs');
// Mutate only the private result. Reuse immutable history just like treatment
// edits. Retain the original copy strategy for cloud and legacy clients.
const callCore194=secureLocal ? {...C,reduce:history191.reduce,copy:s=>history191.draft(s)} : C;
const serial=(fn,kind)=>{queueDepth188++;const start189=performance.now();const result=schedule191(()=>{
 const waited=performance.now()-start189;
 metrics189.phase('wait',waited);
 if(kind==='call'||kind?.kind==='request')metrics189.phase('callWait',waited);
 return fn();
},kind);const done=()=>{queueDepth188--};chain=Promise.all([chain,result.then(done,done)]).then(()=>{});return result;};
const health188=secureLocal?require('./health188.cjs').start({store,worker:()=>lastWorkerAt,depth:()=>queueDepth188,maintenance,
 channels:()=>[...clients,...admission186.exclusive].filter(c=>!c.res.writableEnded&&!c.res.destroyed).map(c=>c.station)}):null;
const admission186=require('./admission186.cjs').create({store,C,serial,broadcast:refreshAfterCall189,maintenance,body,limit,json,RELEASE});
const diagnostics187=require('./diagnostics187.cjs').create({body,limit,json,RELEASE,canUse:admission186.canUse,maintenance});
if(secureLocal)require('./social180.cjs').worker({store,localAuth,hasPermission,serial,maintenance,readLiveChat,liveChatFile,clients,chatClients});
const bookingSheets=secureLocal?new BookingSheets({store,env:process.env,origin:new URL(ORIGIN).origin,serialize:serial,
 broadcast,blocked:()=>maintenance.active||shuttingDown}):null;
// Browser HTML tokenization normalizes CR and CRLF before evaluating script text.
function inlineScriptHashes(html){return [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map(m=>"'sha256-"+crypto.createHash('sha256').update(m[1].replace(/\r\n?/g,'\n')).digest('base64')+"'");}
function error(status,message){const e=new Error(message);e.status=status;return e;}
// Match the same chart cohort in the transaction that registers/sends a dock call.
// Keep the original chart string (including zeroes), and don't merge an alias.
// Only committed snapshots enter this lookup index. Full identity checks
// are repeated on the live revision in the actual transaction.
let last193;
function lookup193(state,text){
 if(state.patients.length<128)return state;
 if(last193?.source!==state.patients){
  const byName=new Map(),byChart=new Map();
  function include(index,k,p){let a=index.get(k);if(!a)index.set(k,a=[]);a.push(p)}
  for(const p of state.patients){
   include(byName,String(p.name||'').normalize('NFC').trim(),p);
   include(byChart,String(p.chart??'').normalize('NFKC').trim(),p);
  }
  last193={source:state.patients,byName,byChart};
 }
 const selected=new Set([...(last193.byName.get(text)||[]),...(last193.byChart.get(text.normalize('NFKC').trim())||[])]);
 return {...state,patients:[...selected]};
}
function verifyDockChart(state,data){
 const chart=data.queueId?data.queueChart:data.chart;
 if(typeof chart!=='string'||!chart||chart!==chart.trim()||chart.normalize('NFKC')!==chart.normalize('NFKC').trim())throw error(409,'환자 차트번호를 다시 확인하세요.');
 const name=String(data.name||'').normalize('NFC').trim(),key=chart.normalize('NFKC');
 const same=row=>typeof row.chart==='string'&&row.chart.normalize('NFKC').trim()===key;
 const patients=state.patients.filter(same),waiting=state.queue.filter(q=>q.status==='waiting'&&same(q));
 if(patients.length>1||waiting.length>1||[...patients,...waiting].some(r=>r.chart!==chart||r.name.normalize('NFC').trim()!==name))throw error(409,'같은 차트번호의 등록 정보가 일치하지 않습니다. 환자를 다시 확인하세요.');
 if(waiting.some(q=>q.away||q.identityStatus==='unresolved'))throw error(409,'임시 이탈 또는 확인이 필요한 대기 환자입니다.');
}
function cookie(req,name){const item=(req.headers.cookie||'').split(';').map(x=>x.trim()).find(x=>x.startsWith(name+'='));if(!item)return null;try{return decodeURIComponent(item.slice(name.length+1));}catch{return null;}}
function setSession(res,session){const secure=ORIGIN.startsWith('https:')?'; Secure':'';res.setHeader('Set-Cookie',[
 'pt_access='+encodeURIComponent(session.access_token||'')+'; HttpOnly; SameSite=Strict; Path=/; Max-Age='+(session.access_token?Math.min(session.expires_in||3600,86400):0)+secure,
 'pt_refresh='+encodeURIComponent(session.refresh_token||'')+'; HttpOnly; SameSite=Strict; Path=/api/auth/; Max-Age='+(session.refresh_token?604800:0)+secure]);}
function headers(res){res.setHeader('X-Content-Type-Options','nosniff');res.setHeader('Referrer-Policy','no-referrer');res.setHeader('X-Frame-Options','DENY');res.setHeader('Cache-Control','no-store');res.setHeader('Permissions-Policy','camera=(), microphone=(self), geolocation=()');if(ORIGIN.startsWith('https:'))res.setHeader('Strict-Transport-Security','max-age=31536000');}
function json(res,status,data){if(res.writableEnded)return;headers(res);metrics189.serverTiming(res);res.writeHead(status,{'Content-Type':'application/json; charset=utf-8'});res.end(JSON.stringify(data));}
async function body(req,max=65536){const chunks=[];let len=0;for await(const chunk of req){len+=chunk.length;if(len>max)throw error(413,'요청 데이터가 너무 큽니다.');chunks.push(chunk);}try{return JSON.parse(Buffer.concat(chunks).toString('utf8')||'{}');}catch{throw error(400,'올바른 JSON 요청이 아닙니다.');}}
function originCheck(req){const origin=req.headers.origin;if(!origin||origin!==ORIGIN)throw error(403,'허용되지 않은 요청 출처입니다. PUBLIC_ORIGIN과 접속 주소가 같아야 합니다.');if(req.headers['content-type']?.split(';')[0]!=='application/json')throw error(415,'JSON 요청만 허용됩니다.');}
async function authRequest(route,method,bodyValue,token){const r=await fetch(store.url+'/auth/v1/'+route,{method,headers:{apikey:process.env.SUPABASE_ANON_KEY,'Content-Type':'application/json',...(token?{Authorization:'Bearer '+token}:{})},body:bodyValue===undefined?undefined:JSON.stringify(bodyValue),signal:AbortSignal.timeout(10000)});let data;try{data=await r.json();}catch{data={};}if(!r.ok)throw error(401,'로그인 또는 세션을 확인하세요.');return data;}
async function authorize(req){if(secureLocal){const u=localAuth.get(cookie(req,'pt_access'));if(!u)throw error(401,'로그인이 필요합니다.');return u;}if(!cloud)return {id:'demo',role:'owner'};const token=cookie(req,'pt_access');if(!token)throw error(401,'로그인이 필요합니다.');const user=await authRequest('user','GET',undefined,token);const m=await store.member(user.id);if(!m)throw error(403,'이 병원에 등록된 직원 계정이 아닙니다.');return {id:user.id,role:m.role};}
function broadcast(){for(const c of clients)if(!c.res.writableEnded&&!c.res.destroyed&&hasPermission(c.user,'view'))try{c.res.write('event: update\ndata: {}\n\n');}catch{clients.delete(c);}}
// A targeted call has already been committed. Write it to the receiver
// streams before waking every general-purpose board in the facility.
let refreshCalls189=null;
function refreshAfterCall189(){
 if(!refreshCalls189)refreshCalls189=setTimeout(()=>{refreshCalls189=null;broadcast()},220);
}
function broadcastQueueCall(payload){let sent=0;const packet='event: queue-call\ndata: '+JSON.stringify(payload)+'\n\n';for(const c of clients)if(!c.res.writableEnded&&(cloud||secureLocal)&&c.user?.id&&hasPermission(c.user,'call')&&c.station===(payload.targetStation||'therapy')){try{c.res.write(packet);sent++;}catch{clients.delete(c);}}if(sent&&Number.isFinite(payload.at))metrics189.phase('delivery',Date.now()-payload.at);return sent;}
function broadcastDeskCall(payload){const packet='event: desk-call\ndata: '+JSON.stringify(payload)+'\n\n';let sent=0;for(const c of clients)if(!c.res.writableEnded&&(cloud||secureLocal)&&c.user?.id&&hasPermission(c.user,'call')&&c.station===(payload.targetStation||'frontdesk')){try{c.res.write(packet);sent++;}catch{clients.delete(c);}}if(sent&&Number.isFinite(payload.at))metrics189.phase('delivery',Date.now()-payload.at);return sent;}
// Periodic reads share a bounded budget per authenticated account across all
// windows. Do not let those refreshes consume the call and receipt budget.
// Network and login limits and each endpoint's own write limits still apply.
const refreshingViews=new Set(['/api/admission186','/api/fix67/quick-board','/api/care180','/api/staff/social180',
 '/api/staff/gomoku','/api/staff/directory','/api/staff/messages','/api/signal/sync',
 '/api/reply-operations','/api/staff/pc180','/api/update/status','/api/presence','/api/signal/dock-work',
 '/api/fix34/call-stations','/api/treatment-native-status','/api/calls/native-status']);
const rate=new Map();function limit(req,bucket,max=15,ms=60000,user){const key=JSON.stringify([bucket,user?.id?'actor':'ip',user?.id||req.socket.remoteAddress]),now=Date.now();let r=rate.get(key);if(!r||r.until<now)r={count:0,until:now+ms};r.count++;rate.set(key,r);if(r.count>max)throw error(429,'요청이 너무 많습니다. 잠시 후 다시 시도하세요.');}
function validateSubscription(sub){
 if(!sub||typeof sub.endpoint!=='string'||sub.endpoint.length>4096)throw error(400,'잘못된 푸시 구독입니다.');
 let u;try{u=new URL(sub.endpoint);}catch{throw error(400,'구독 주소 오류입니다.');}
 const h=u.hostname.toLowerCase(),allowed=h==='fcm.googleapis.com'||h==='updates.push.services.mozilla.com'||h.endsWith('.push.services.mozilla.com')||h.endsWith('.push.apple.com')||h==='web.push.apple.com'||h.endsWith('.notify.windows.com')||h.endsWith('.wns.windows.com');
 if(u.protocol!=='https:'||u.port||u.username||u.password||!allowed)throw error(400,'지원하지 않는 푸시 제공자입니다. 서버의 명시적 허용 목록을 확인하세요.');
 if(!/^[A-Za-z0-9_-]{80,200}={0,2}$/.test(sub.keys?.p256dh||'')||!/^[A-Za-z0-9_-]{20,100}={0,2}$/.test(sub.keys?.auth||''))throw error(400,'구독 키 오류입니다.');
 return {endpoint:sub.endpoint,expirationTime:sub.expirationTime??null,keys:{p256dh:sub.keys.p256dh,auth:sub.keys.auth}};
}
// Verify the same actor and original action for BOTH status checks and
// replays. Do not rely on requestId alone or on a mutable current bed state.
function clinicalDigest188(command,quick){
 return crypto.createHash('sha256').update(JSON.stringify(quick?['quick187',quick]:command)).digest('hex');
}
function prior188(state,user,id,digest,base){
 if(typeof id!=='string'||!/^[a-f0-9-]{36}$/i.test(id))throw error(400,'요청 식별자 형식 오류');
 const prior=(state.requests||[]).find(x=>x.id===id)||records193.get(id);
 if(prior&&(prior.actor!==user.id||prior.fingerprint!==digest||(prior.base188!==undefined&&prior.base188!==base))){
  throw error(409,'이미 사용한 요청 번호입니다. 최신 상태를 확인하세요.');
 }
 return prior;
}
function collision188(s,c){
 if(c?.op==='assign'||c?.type==='ADMIT'){
  if(c.queueId&&!s.queue.some(q=>q.id===c.queueId&&q.status==='waiting'&&!q.away)){
   return {conflictReason:'queue_changed',error:'입실 대기 상태가 바뀌었습니다. 현재 위치와 배정 내역을 확인하세요.'};
  }
  const bed=s.beds.find(b=>b.id===c.bedId);
  if(bed?.visitId)return {conflictReason:'bed_taken',error:'이 베드는 이미 배정됐습니다. 다른 빈 베드를 선택하세요.'};
 }
 if(c?.sessionId){
  const t=s.sessions.find(r=>r.id===c.sessionId),op=c.type||c.op;
  const same=t&&((['START','start'].includes(op)&&t.status==='running')||
   (['MARK_PERFORMED','check'].includes(op)&&C.checked(t))||
   (['STOP','stop','end'].includes(op)&&['completed','stopped'].includes(t.status)));
  if(same)return {conflictReason:'session_changed',error:'이미 반영된 치료 상태입니다. 중복 저장하지 않았습니다. 현재 치료를 확인하세요.'};
 }
 if(c?.sessionId)return {conflictReason:'session_changed',error:'현재 치료 상태를 다시 확인하세요. 이 요청으로 변경된 기록은 없습니다.'};
 return {conflictReason:'review',error:'최신 상태를 다시 확인하세요. 이 요청으로 변경된 기록은 없습니다.'};
}
async function mutation(command,revision,user,requestId,ownWaitingCancellation=false,merge187=false,quick187=null){return serial(async()=>{if(maintenance.active)throw error(423,'업데이트 점검 중이라 읽기 전용입니다. 관리자 확인 후 다시 조작하세요.');if(['SET_DAILY_STAFF_RULES','IMPORT_LEGACY_JOURNAL'].includes(command?.type)&&user.role!=='owner')throw error(403,'관리자만 업무 안내를 수정하거나 과거 일지를 가져올 수 있습니다.');if(!hasPermission(user,'edit')&&!(ownWaitingCancellation&&(quick187?['cancel-queue','restore-queue'].includes(quick187.op):['QUEUE_CANCEL','RESTORE_CANCELLED_QUEUE'].includes(command?.type)))&&!['WORK_REQUEST_CREATE','WORK_REQUEST_UPDATE','MGMT_NOTICE_READ'].includes(command?.type))throw error(403,'이 계정에는 치료 기록 변경 권한이 없습니다.');const current=await projection187();
 if(!quick187&&(!command||typeof command.type!=='string'||Array.isArray(command)))throw error(400,'잘못된 요청입니다.');
 const fingerprint=clinicalDigest188(command,quick187);
 if(requestId&&prior188(current,user,requestId,fingerprint,revision))return {state:current,replayed:true};
 if(quick187){
  // Look up the receipt before deriving an action from an already changed session.
  if(current.revision!==revision&&!merge187)return {conflict:true,state:current};
  try{
   command=quick187.op==='restore-queue'?{type:'RESTORE_CANCELLED_QUEUE',queueId:quick187.queueId,keepArrival:true,reason:'직전 대기 취소 되돌리기'}:fix67Quick.command(current,user,{...quick187,revision:current.revision},C);
  }catch(e){
   if(e.status===409&&(quick187.sessionId||quick187.op==='assign')){
    const info=collision188(current,quick187);
    if(info.conflictReason!=='review')return {conflict:true,state:current};
   }
   throw e;
  }
 }
 if(ownWaitingCancellation&&!hasPermission(user,'edit')&&!(hasPermission(user,'view')&&hasPermission(user,'call')&&current.queue.some(q=>q.id===command.queueId&&q.createdBy===user.id&&(command.type==='QUEUE_CANCEL'||(q.cancelledBy===user.id&&Date.now()-q.endedAt<=15000)))))throw error(403,'본인이 등록한 대기만 취소할 수 있습니다.');
 if(command.type==='EFF_NOTES'&&command.bedId!==undefined){
  const active=current.beds.find(b=>b.id===command.bedId&&b.visitId===command.visitId&&b.patientId===command.patientId);
  if(!active||!current.visits.some(v=>v.id===active.visitId&&!v.dischargedAt&&v.patientId===active.patientId)){
   throw error(409,'베드의 환자가 변경되었습니다. 입력 내용을 보관하고 환자와 방문을 다시 확인하세요.');
  }
 }
 if(current.revision!==revision&&!require('../src/efficiency-v1971.js').safeTypes.includes(command?.type)){
  const target=quick187&&command.expectedRevision!==undefined?{...command,expectedRevision:revision}:command;
  if(!secureLocal||!merge187||!requestId||!revision187.permits(current,revision,target))return {conflict:true,state:current};
  if(command.expectedRevision!==undefined)command={...command,expectedRevision:current.revision};
 }
 const settings=['FIX34_THERAPY_ALIASES','FIX34_NUMBER_CALLS','FIX34_PURGE_SESSION','EFF_DISPLAY_KEY','SET_AI_BETA','SET_FLOW_SETTINGS','SET_AUTO_APPOINTMENT_QUEUE','RESTORE_DELETION','SET_WAIT_WARNING','DELETE_PATIENT','DELETE_VISIT','ADD_BED','REMOVE_BED','RENAME_BED','SET_CARE_AREAS','SET_QUICK_THERAPIES','SET_SERVICE_DEFAULTS','SAVE_THERAPY','ARCHIVE_THERAPY','SET_CLINIC','SET_RECORD_TEMPLATE','SAVE_STAFF','ARCHIVE_STAFF','SAVE_TEMPLATE','ARCHIVE_TEMPLATE','SET_POLICY_SETTINGS'];if(settings.includes(command?.type)&&user.role!=='owner')throw error(403,'베드 수·치료 항목·병원 정보 설정은 관리자만 변경할 수 있습니다.');if((cloud||secureLocal)&&command?.type==='SAVE_STAFF'&&command.userId&&!(secureLocal?localAuth.member(String(command.userId)):await store.member(String(command.userId))))throw error(400,'이 병원에 등록되지 않은 로그인 계정입니다.');if(['TICK','QUEUE_QUICK_ADD','QUEUE_CALLED','QUEUE_RESPOND','DESK_CALL_RECORD','DESK_CALL_RESPOND','ACK_VISIBLE_CALLS'].includes(command?.type))throw error(400,'서버 타이머 처리는 클라이언트가 실행할 수 없습니다.');if((cloud||secureLocal)&&command?.type==='SAVE_CLOSING')command={...command,staffId:(current.staff||[]).find(x=>x.active&&x.userId===user.id)?.id||null};if(['WORK_REQUEST_CREATE','WORK_REQUEST_UPDATE'].includes(command?.type)){if(!hasPermission(user,'message')||!hasPermission(user,'view'))throw error(403,'업무 요청에는 조회·메시지 권한이 필요합니다.');command={...command,actorName:(current.staff||[]).find(x=>x.active&&x.userId===user.id)?.name||user.username||'직원',isOwner:user.role==='owner'};}if(command?.type?.startsWith('MGMT_')){if(!hasPermission(user,'view'))throw error(403,'운영 관리 조회 권한이 필요합니다.');command={...command,actorName:(current.staff||[]).find(x=>x.active&&x.userId===user.id)?.name||user.username||'직원',isOwner:user.role==='owner'};}if(['QUEUE_ADD','QUEUE_ADD_BATCH','APPOINTMENT_IMPORT','APPOINTMENT_TO_QUEUE'].includes(command?.type))command={...command,actorName:user.username||user.id};
 const reduceStart=performance.now();
 const next=history191.reduce(current,command,Date.now(),user.id);
 metrics189.phase('reduce',performance.now()-reduceStart);
 if(command.type==='QUEUE_CANCEL')next.queue.find(q=>q.id===command.queueId).cancelledBy=user.id;if(requestId&&next.revision!==current.revision)await records193.retain(current);if(requestId&&next.revision!==current.revision)next.requests=[...(current.requests||[]),{id:requestId,actor:user.id,fingerprint,base188:revision,at:Date.now(),revision:next.revision}].slice(-4096);if(!await store.commit(next,current,user.id,command.type))return {conflict:true,state:await store.read()};if(next.revision!==current.revision){
 broadcast();
 if(mobilePush&&command.type==='WORK_REQUEST_CREATE'){
  const r=next.workRequests.at(-1);
  if(r.urgent)queueMobileNotice({kind:'urgent',id:r.id,station:r.targetStation,actorId:user.id,at:r.createdAt});
 }
 if(mobilePush&&command.type==='MGMT_NOTICE_SAVE'){
  const rows=next.operationsManagement.notices,r=command.id?rows.find(n=>n.id===command.id):rows.at(-1);
  if(r?.active)queueMobileNotice({kind:'notice',id:r.id+':'+r.version,noticeId:r.id,version:r.version,at:r.updatedAt,recipientUserIds:r.targets.map(x=>x.userId).filter(id=>id!==user.id)});
 }
 }return {state:next};},priority191.classify(command,quick187,secureLocal&&merge187&&!!requestId));}
function queueMobileNotice(event){mobilePush?.enqueue(event).catch(()=>console.error('Mobile push enqueue failed'));}
async function worker(){if(maintenance.active){lastWorkerAt=Date.now();return;}if(workerRunning)return;if(!store.cloud&&store.state&&!store.state.sessions.some(t=>t.status==='running'&&t.deadlineAt<=Date.now())&&!require('../src/booking-v1917.js').due(store.state,Date.now())){lastWorkerAt=Date.now();return;}workerRunning=true;try{
 await serial(async()=>{if(maintenance.active)return;const current=await projection187(),next=history191.reduce(current,{type:'TICK'},Date.now(),'worker');if(next.revision!==current.revision&&await store.commit(next,current,'worker','TICK'))broadcast();});
 lastWorkerAt=Date.now();
 }catch(e){console.error('Timer worker error:',e.dbCode||e.status||e.message);}finally{workerRunning=false;}}
async function pushWorker(){if(pushRunning||!pushEnabled)return;pushRunning=true;try{
 if(pushEnabled){const jobs=await store.rest('rpc/pt_claim_push','POST',{p_clinic:store.clinic,p_limit:8});for(const j of jobs||[]){try{
  const snapshot=await store.read(),a=snapshot.alerts.find(a=>a.id===j.event_id);const member=await store.member(j.user_id);
  if(!a||a.ackAt||!member){await store.rest('pt_push_outbox?id=eq.'+j.id,'PATCH',{status:'cancelled',leased_until:null});continue;}
  // Load the current registration immediately before sending. Device routing
  // may have changed since this job was enqueued or claimed.
  const registration=(await store.rest('pt_push_subscriptions?id=eq.'+j.subscription_id+'&clinic_id=eq.'+store.clinic+'&select=subscription,user_id'))[0];
  if(!registration||registration.user_id!==j.user_id||!pushAllowed(snapshot,a,{id:j.user_id},registration.subscription)){
   await store.rest('pt_push_outbox?id=eq.'+j.id,'PATCH',{status:'cancelled',last_error:'route-filtered',leased_until:null});continue;
  }
  const sub=validateSubscription(registration.subscription);
  await push.sendNotification(sub,JSON.stringify({title:'물리치료 종료 알림',body:`${C.alertBedLabel(snapshot,a)} · ${a.therapy}\n설정한 시간이 종료되었습니다.`,tag:a.id,bedNumber:a.bedNumber,eventId:a.id}),{TTL:120,urgency:'high',timeout:8000});
  await store.rest('pt_push_outbox?id=eq.'+j.id,'PATCH',{status:'sent',sent_at:new Date().toISOString(),leased_until:null});
 }catch(e){if([404,410].includes(e.statusCode)){await store.rest('pt_push_subscriptions?id=eq.'+j.subscription_id,'DELETE');}else{await store.rest('pt_push_outbox?id=eq.'+j.id,'PATCH',{status:j.attempts>=5?'failed':'pending',leased_until:null,next_attempt:new Date(Date.now()+Math.min(60000,2**j.attempts*1000)).toISOString(),last_error:String(e.statusCode||e.status||'push-error')});}}}}
 }catch(e){console.error('Push worker error:',e.dbCode||e.status||e.message);}finally{pushRunning=false;}}
async function main(stopKey){if(!['demo','local-secure','cloud'].includes(process.env.APP_MODE))throw Error('실행 모드를 지정하세요. 일반 실행은 START_WINDOWS.cmd 또는 node scripts/launch.cjs를 사용하세요.');if(secureLocal){await validateConnection(path.resolve(__dirname,'..'),process.env);await localAuth.init();if(!['127.0.0.1','localhost','::1'].includes(HOST)&&(!process.env.TLS_CERT||!process.env.TLS_KEY))throw Error('외부 PC 연결에는 신뢰된 HTTPS 인증서가 필요합니다. HTTP 외부 바인딩을 차단했습니다.');}await store.init();await callDelivery.open193(store);await records193.open(store);if(bookingSheets)await bookingSheets.init();if(timeline){await timeline.init();await timeline.record(await projection187());}if(mobilePush)await mobilePush.init();if(automation)await automation.init();if(dockWork)await dockWork.init();try{await maintenance.init();await monitor193?.start();}catch(e){await store.close();throw e;}const html=await fs.readFile(path.join(root,'index.html'),'utf8');const hashes=inlineScriptHashes(html);
 const csp="default-src 'self'; script-src 'self' "+hashes.join(' ')+"; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; connect-src 'self'; worker-src 'self'; frame-src 'self' https:; object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'none'";
 const tls=process.env.TLS_CERT&&process.env.TLS_KEY?{cert:await fs.readFile(process.env.TLS_CERT),key:await fs.readFile(process.env.TLS_KEY)}:null;const handler=async(req,res)=>{try{
  headers(res);if(shuttingDown)throw error(503,'서버 종료 중입니다. 다시 연결한 뒤 확인하세요.');if(req.headers.host!==new URL(ORIGIN).host)throw error(403,'설정된 병원 주소로 접속하세요.');const url=new URL(req.url,ORIGIN),pathname=url.pathname;
  if(pathname==='/api/local-flow-stop'&&req.method==='POST'){
   const key=req.headers['x-refoum-stop'];
   if(!secureLocal||typeof stopKey!=='string'||!/^[a-f0-9]{64}$/.test(stopKey)||typeof key!=='string'||!/^[a-f0-9]{64}$/.test(key)||!crypto.timingSafeEqual(Buffer.from(key),Buffer.from(crypto.createHmac('sha256',stopKey).update('stop:'+process.pid).digest('hex'))))throw error(404,'API 경로가 없습니다.');
   res.once('finish',()=>{shutdown().then(()=>process.exit(process.exitCode||0));});
   return json(res,202,{ok:true});
  }
  if(pathname==='/api/config'&&req.method==='GET')return json(res,200,{version:RELEASE,patch:'1.9.194',uiRevision:'v1.9.194',uiFeatures:['bed-detail','preset-editor','ordered-beds','batch-queue','patient-free','updates-menu'],googleReservationSync:!!bookingSheets,lunch:(secureLocal||cloud)&&process.env.REFOUM_LUNCH_DISABLED!=='1',fix67QuickWork:secureLocal,fix67QuickProtocol:secureLocal||cloud?1:null,mode:cloud?'cloud':secureLocal?'local-secure':'shared-demo',pushEnabled:!!pushEnabled||!!mobilePush?.status().enabled,vapidPublicKey:mobilePush?.status().publicKey||(pushEnabled?process.env.VAPID_PUBLIC_KEY:null),mobilePushAvailable:!!mobilePush&&mobilePush.status().available});
  if(pathname==='/healthz')return json(res,lastWorkerAt&&Date.now()-lastWorkerAt<30000?200:503,{status:lastWorkerAt&&Date.now()-lastWorkerAt<30000?'ok':'starting-or-degraded',workerLastSeen:lastWorkerAt});
  if(!pathname.startsWith('/api/')){
   if(!['GET','HEAD'].includes(req.method))throw error(405,'허용하지 않는 메서드입니다.');
   if(pathname==='/journal-worker193.js'){
    const script=await require('./report193.cjs').worker();
    res.writeHead(200,{'Content-Type':'text/javascript; charset=utf-8','Content-Security-Policy':"default-src 'none'; connect-src 'none'",'Cache-Control':'no-store'});
    return res.end(req.method==='HEAD'?undefined:script);
   }
   const files={'/sage/speed189.css':'sage/speed189.css','/sage/speed189.js':'sage/speed189.js','/sage/delta189.js':'sage/delta189.js','/sage/ward188.js':'sage/ward188.js','/sage/ward188.css':'sage/ward188.css','/sage/recovery188.js':'sage/recovery188.js','/sage/recovery188.css':'sage/recovery188.css','/sage/diagnostics187.css':'sage/diagnostics187.css','/sage/diagnostics187.js':'sage/diagnostics187.js','/sage/admit186.js':'sage/admit186.js','/sage/admit186.css':'sage/admit186.css','/sage/flow186.js':'sage/flow186.js','/sage/flow186.css':'sage/flow186.css','/sage/standard181.css':'sage/standard181.css','/sage/standard181.js':'sage/standard181.js','/fix67/mini/spot-story.webp':'fix67/mini/spot-story.webp','/fix67/mini/spot-wonder.webp':'fix67/mini/spot-wonder.webp','/fix67/mini/spot-journey.webp':'fix67/mini/spot-journey.webp','/fix67/mini/spot-festival.webp':'fix67/mini/spot-festival.webp','/fix67/mini/spot-scenes.js':'fix67/mini/spot-scenes.js','/fix67/mini/mafia190.css':'fix67/mini/mafia190.css','/fix67/mini/mafia190.js':'fix67/mini/mafia190.js','/fix67/mini/party.js':'fix67/mini/party.js','/fix67/mini/party-rules.js':'fix67/mini/party-rules.js','/fix67/mini/party.css':'fix67/mini/party.css','/fix67/mini/journey180.css':'fix67/mini/journey180.css','/sage/social180.js':'sage/social180.js','/sage/social180.css':'sage/social180.css','/sage/care180.js':'sage/care180.js','/sage/care180.css':'sage/care180.css','/sage/modes180.js':'sage/modes180.js','/sage/modes180.css':'sage/modes180.css','/sage/desk180.js':'sage/desk180.js','/sage/desk180.css':'sage/desk180.css','/fix67/mini/arcade-rules.js':'fix67/mini/arcade-rules.js','/fix67/mini/arcade-art.js':'fix67/mini/arcade-art.js','/fix67/mini/arcade.js':'fix67/mini/arcade.js','/fix67/mini/arcade.css':'fix67/mini/arcade.css','/fix67/mini/wave.webp':'fix67/mini/wave.webp','/fix67/mini/waveicons.webp':'fix67/mini/waveicons.webp','/fix67/mini/covers.webp':'fix67/mini/covers.webp','/fix67/mini/forest.webp':'fix67/mini/forest.webp','/fix67/mini/icons.webp':'fix67/mini/icons.webp','/fix67/mini/sea.webp':'fix67/mini/sea.webp','/sage/theme.css':'sage/theme.css','/sage/theme.js':'sage/theme.js','/sage/workspace.js':'sage/workspace.js','/sage/satin.png':'sage/satin.png','/sage/pretendard.woff2':'sage/pretendard.woff2','/sage/rf.svg':'sage/rf.svg','/sage/LICENSE.txt':'sage/LICENSE.txt','/fix67/mini/rides.webp':'fix67/mini/rides.webp','/fix67/mini/travelers.webp':'fix67/mini/travelers.webp','/fix67/mini/worlds.webp':'fix67/mini/worlds.webp','/fix67/mini/journey.js':'fix67/mini/journey.js','/fix67/mini/signal.js':'fix67/mini/signal.js','/fix67/mini/tiles.webp':'fix67/mini/tiles.webp','/fix67/mini/catalog.js':'fix67/mini/catalog.js','/fix67/mini/app.js':'fix67/mini/app.js','/fix67/mini/bridge.css':'fix67/mini/bridge.css','/fix67/mini/bridge.js':'fix67/mini/bridge.js','/fix67/mini/channel.js':'fix67/mini/channel.js','/fix67/mini/controller.svg':'fix67/mini/controller.svg','/fix67/mini/cover-go.webp':'fix67/mini/cover-go.webp','/fix67/mini/cover-su.webp':'fix67/mini/cover-su.webp','/fix67/mini/cozy-1.webp':'fix67/mini/cozy-1.webp','/fix67/mini/cozy-2.webp':'fix67/mini/cozy-2.webp','/fix67/mini/cozy-a.webp':'fix67/mini/cozy-a.webp','/fix67/mini/cozy-b.webp':'fix67/mini/cozy-b.webp','/fix67/mini/games.css':'fix67/mini/games.css','/fix67/mini/icons.js':'fix67/mini/icons.js','/fix67/mini/licenses.txt':'fix67/mini/licenses.txt','/fix67/mini/lunch-1.webp':'fix67/mini/lunch-1.webp','/fix67/mini/lunch-2.webp':'fix67/mini/lunch-2.webp','/fix67/mini/lunch-a.webp':'fix67/mini/lunch-a.webp','/fix67/mini/maple.webp':'fix67/mini/maple.webp','/fix67/mini/night-1.webp':'fix67/mini/night-1.webp','/fix67/mini/night-2.webp':'fix67/mini/night-2.webp','/fix67/mini/night-a.webp':'fix67/mini/night-a.webp','/fix67/mini/night-b.webp':'fix67/mini/night-b.webp','/fix67/mini/nunito.woff2':'fix67/mini/nunito.woff2','/fix67/mini/rooms.js':'fix67/mini/rooms.js','/fix67/mini/rules.js':'fix67/mini/rules.js','/fix67/mini/sky.webp':'fix67/mini/sky.webp','/fix67/mini/worker.js':'fix67/mini/worker.js','/ui-polish.css':'ui-polish.css','/glass-beta.js':'glass-beta.js','/glass-beta.css':'glass-beta.css','/fix67/index.html':'fix67/index.html','/fix67/ui.css':'fix67/ui.css','/fix67/entry.js':'fix67/entry.js','/fix67/transport.js':'fix67/transport.js','/fix67/ui.js':'fix67/ui.js','/fix67/quick.js':'fix67/quick.js','/fix67/quick.css':'fix67/quick.css','/fix67/dock.js':'fix67/dock.js','/fix67/dock.css':'fix67/dock.css','/fix67/chat-shell.html':'fix67/chat-shell.html','/fix67/bed-order.js':'fix67/bed-order.js','/lunch.js':'lunch.js','/lunch.css':'lunch.css','/dock-work.js':'dock-work.js','/quick-layout.js':'quick-layout.js','/quick-work.js':'quick-work.js','/call-reply.js':'call-reply.js','/room-workspace.js':'room-workspace.js','/signal.html':'signal.html','/signal.js':'signal.js','/signal.css':'signal.css','/signal-audio.js':'signal-audio.js','/reception.html':'reception.html','/reception.js':'reception.js','/workcenter.html':'workcenter.html','/transfer-queue.js':'transfer-queue.js','/transfer-queue.css':'transfer-queue.css','/radiology.html':'radiology.html','/radiology.js':'radiology.js','/radiology.css':'radiology.css','/radiology-base.css':'radiology-base.css','/workflow-appearance.js':'workflow-appearance.js','/workflow-sync.html':'workflow-sync.html','/workflow-sync.js':'workflow-sync.js','/workflow-sync.css':'workflow-sync.css','/record-export':'record-export.html','/record-export.html':'record-export.html','/record-export.js':'record-export.js','/clinical-note.js':'clinical-note.js','/cloud-sync.html':'cloud-sync.html','/cloud-sync.js':'cloud-sync.js','/brand-static/symbol.svg':'brand-static/symbol.svg','/brand-static/favicon.svg':'brand-static/favicon.svg','/brand-static/brand.css':'brand-static/brand.css','/waiting-room.html':'waiting-room.html','/waiting-room.js':'waiting-room.js','/training.html':'training.html','/training-board.html':'training-board.html','/':'index.html','/index.html':'index.html','/sw.js':'sw.js','/manifest.webmanifest':'manifest.webmanifest','/icon.svg':'icon.svg','/guide.html':'guide.html','/user-guide.pdf':'user-guide.pdf','/icon-192.png':'icon-192.png','/push-badge-96.png':'push-badge-96.png','/icon-512.png':'icon-512.png','/favicon.ico':'icon.svg'};
   if(!files[pathname])throw error(404,'파일이 없습니다.');const name=files[pathname],types={webp:'image/webp',woff2:'font/woff2',txt:'text/plain; charset=utf-8',css:'text/css; charset=utf-8',pdf:'application/pdf',html:'text/html; charset=utf-8',js:'text/javascript; charset=utf-8',webmanifest:'application/manifest+json',svg:'image/svg+xml',png:'image/png'};
   let pageCsp=csp;
   if(name==='fix67/index.html' && new URL(req.url,ORIGIN).searchParams.get('embedded')==='1'){
    res.setHeader('X-Frame-Options','SAMEORIGIN');
    pageCsp=csp.replace("frame-ancestors 'none'","frame-ancestors 'self'");
   }
   if(name==='training-board.html'||name==='training.html'){
    const content=await fs.readFile(path.join(root,name),'utf8');const h=inlineScriptHashes(content).join(' ');
    if(name==='training-board.html'){res.removeHeader('X-Frame-Options');pageCsp="sandbox allow-scripts allow-forms allow-modals allow-downloads; default-src 'none'; script-src "+h+" "+hashes.join(" ")+"; style-src 'unsafe-inline'; img-src data: blob:; connect-src 'none'; object-src 'none'; base-uri 'none'; form-action 'none'; frame-ancestors 'self'";}
    else pageCsp="default-src 'none'; frame-src 'self'; script-src "+h+" "+hashes.join(" ")+"; style-src 'unsafe-inline'; img-src data:; connect-src 'none'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'";
   }
   res.setHeader('Content-Security-Policy',pageCsp);res.setHeader('Content-Type',types[name.split('.').pop()]);if(name==='sw.js')res.setHeader('Service-Worker-Allowed','/');res.writeHead(200);const content=name==='index.html'?html.replace('<meta name="pt-server-mode" content="standalone">','<meta name="pt-server-mode" content="'+(cloud?'cloud':secureLocal?'local-secure':'shared-demo')+'">'):await fs.readFile(path.join(root,name));return res.end(req.method==='HEAD'?'':content);
  }
  if(req.method!=='GET')originCheck(req);
  if(pathname.startsWith('/api/auth/')||!(secureLocal||cloud))limit(req,'api',300);
  else limit(req,'api-network',1500);
  if(pathname==='/api/auth/login'&&req.method==='POST'){
   if(secureLocal){limit(req,'login',8);const b=await body(req),session=await localAuth.loginAsync(b.email,b.password);if(!session)throw error(401,'아이디 또는 비밀번호를 확인하세요.');setSession(res,session);return json(res,200,{ok:true});}if(!cloud)throw error(400,'공유 데모는 로그인하지 않습니다.');limit(req,'login',8);const b=await body(req);if(typeof b.email!=='string'||typeof b.password!=='string'||b.email.length>255||b.password.length>1000)throw error(400,'로그인 입력을 확인하세요.');
   const session=await authRequest('token?grant_type=password','POST',{email:b.email,password:b.password});const member=await store.member(session.user.id);if(!member)throw error(403,'이 병원의 직원 계정이 아닙니다.');setSession(res,session);return json(res,200,{ok:true});
  }
  if(pathname==='/api/auth/refresh'&&req.method==='POST'){
   if(!cloud)throw error(400,'클라우드 모드가 아닙니다.');limit(req,'refresh',20);const refresh=cookie(req,'pt_refresh');if(!refresh)throw error(401,'다시 로그인하세요.');const session=await authRequest('token?grant_type=refresh_token','POST',{refresh_token:refresh});if(!await store.member(session.user.id))throw error(403,'병원 접근 권한이 없습니다.');setSession(res,session);return json(res,200,{ok:true});
  }
  if(pathname==='/api/auth/logout'&&req.method==='POST'){const token=cookie(req,'pt_access');presence.logout(token);if(mobilePush)await mobilePush.logout(token).catch(()=>console.error('Mobile logout persistence failed'));if(secureLocal)localAuth.logout(token);if(token&&cloud)await authRequest('logout','POST',{},token).catch(()=>{});setSession(res,{});for(const c of [...clients,...chatClients,...admission186.exclusive])if(c.token===token)c.res.end();return json(res,200,{ok:true});}
  if(pathname==='/api/waiting-display'&&req.method==='GET'){const snapshot=await projection187(),display=require('./waiting-display.cjs');if(!display.allowed(snapshot.settings.waitingDisplayHash,req.headers['x-waiting-key']))throw error(403,'대기실 연결 키를 확인하세요.');return json(res,200,display.view(snapshot,Date.now()));}
  if(pathname===bookingSheetsCallback&&req.method==='GET'){
   const received=bookingSheets?.receiveAuth(url);
   res.writeHead(received?200:400,{'Content-Type':'text/html; charset=utf-8','Content-Security-Policy':"default-src 'none'; frame-ancestors 'none'; base-uri 'none'"});
   res.end('<!doctype html><html lang="ko"><meta charset="utf-8"><title>FLOW 구글 인증</title><main><h1>구글 시트 연결</h1><p>'+(received?'FLOW 예약표의 설정 창으로 돌아가 인증 완료를 누르세요.':'인증을 확인하지 못했습니다. FLOW 설정에서 다시 시작하세요.')+'</p></main></html>');
   return;
  }
  const user=await authorize(req);
  if(secureLocal||cloud){
   if(req.method==='GET'&&refreshingViews.has(pathname))limit(req,'api-view',300,60000,user);
   else limit(req,'api-staff',300,60000,user);
  }
  if(pathname==='/api/health188'&&req.method==='GET'){
   if(!health188||!hasPermission(user,'view'))throw error(403,'병원 서버 조회 권한이 필요합니다.');
   limit(req,'health188',30,60000,user);
   if(monitor193&&url.searchParams.get('check')==='1'&&Date.now()-(monitor193.info?.at||0)>3000)await monitor193.sample(false);
   return json(res,200,{...await health188.report(url.searchParams.get('check')==='1'),operations193:{...monitor193?.report(),clinicalError:!!records193.error},perf189:metrics189.report(),slow189:metrics189.recent(),backups189:store.backupJobs189||0,storage192:store.history?{...store.history.info,external:externalBackups.status().enabled,checked:externalBackups.status().lastVerifiedAt||0,problem:!!(externalBackups.status().verifyError||externalBackups.status().error)}:null,history191:store.state?{visits:store.state.visits.length,sessions:store.state.sessions.length,backupAt:store.lastBackupAt||null,backupError:!!store.lastBackupError}:null});
  }
  if(pathname==='/api/visit-memo188'&&req.method==='POST'){
   if(req.headers['x-care-version']!==RELEASE)throw error(426,'화면 버전을 확인하세요.');
   if(!(secureLocal||cloud)||!hasPermission(user,'edit')||!hasPermission(user,'view'))throw error(403,'치료 기록 수정 권한이 필요합니다.');
   const input=await body(req,1024),s=await projection187();
   const b=s.beds.find(r=>r.id===input?.bedId&&r.visitId&&r.visitId===input?.visitId),
    v=b&&s.visits.find(r=>r.id===b.visitId&&r.patientId===b.patientId&&!r.dischargedAt),
    p=v&&s.patients.find(r=>r.id===v.patientId);
   if(!p)throw error(409,'환자와 베드가 변경됐습니다. 현재 상태를 확인하세요.');
   return json(res,200,{bedId:b.id,patientId:p.id,visitId:v.id,revision:s.revision,expectedPatientMemo:p.clinicalMemo||'',expectedVisitNote:v.note||''});
  }
  if(pathname==='/api/staff/social180')return await require('./social180.cjs').handle({req,res,secureLocal,store,localAuth,user,hasPermission,body,json,error,serial,maintenance,RELEASE,readLiveChat,liveChatFile,clients,chatClients,limit,url,authorize});
  if(pathname==='/api/staff/pc180')return await require('./pc180.cjs').handle({req,res,secureLocal,user,hasPermission,body,json,error,maintenance,RELEASE,limit,url,store,authorize});
  if(pathname.startsWith('/api/lunch/')){
   if(!(secureLocal||cloud)||process.env.REFOUM_LUNCH_DISABLED==='1')throw error(404,'점심 추천 기능이 꺼져 있습니다.');
   if(!hasPermission(user,'message'))throw error(403,'직원 메시지 권한이 필요합니다.');
   const lunch=require('./lunch.cjs');
   if(pathname==='/api/lunch/settings'&&req.method==='GET')return json(res,200,lunch.settings(process.env));
   if(pathname==='/api/lunch/shared'&&secureLocal){
    if(req.method==='GET')return json(res,200,await lunch.shared(store));
    if(req.method==='POST'){
     const input=await body(req,8192);
     if(!input||typeof input!=='object'||Array.isArray(input))throw error(400,'점심 기록을 확인하세요.');
     return json(res,200,await serial(()=>{if(maintenance.active)throw error(423,'점검 중에는 점심 기록을 저장할 수 없습니다.');return lunch.shared(store,input);}));
    }
   }
   throw error(404,'점심 추천 경로를 확인하세요.');
  }
  if(pathname.startsWith('/api/appointment-sheets/')){
   if(!bookingSheets)throw error(403,'내부망 암호화 서버에서 사용할 수 있습니다.');
   const action=pathname.slice('/api/appointment-sheets/'.length);
   if((action==='history-edit'&&!hasPermission(user,'edit'))||(action!=='history-edit'&&user.role!=='owner'))throw error(403,'예약 동기화 설정은 관리자만 사용할 수 있습니다.');
   if(action==='status'&&req.method==='GET')return json(res,200,bookingSheets.status(user));
   if(req.method!=='POST')throw error(405,'허용하지 않는 메서드입니다.');
   if(req.headers['x-care-version']!==RELEASE)throw error(426,'화면을 새로고침하세요.');
   limit(req,'google-booking-'+action,24,60000);
   const input=await body(req,4096);
   if(action==='history-edit')return json(res,200,await bookingSheets.historyEdit(input,user));
   return json(res,200,await bookingSheets.action(action,input,user));
  }

  if(pathname==='/api/radiology/board'&&req.method==='GET'){
   if(!hasPermission(user,'view'))throw error(403,'조회 권한이 필요합니다.');
   const state=await projection187(),quick=secureLocal&&url.searchParams.get('quick')==='1';
   const board=require('./radiology-board.cjs').board(state);
   if(quick)board.quick={
    queues:hasPermission(user,'call')?require('./signal-team.cjs').queueSnapshot(state,Date.now()).filter(q=>q.status==='waiting').map(({id,name,chart,status,away,plannedTreatmentLabel,createdAt,waitWarningMinutes,response})=>({id,name,chart,status,away:!!away,plannedTreatmentLabel,createdAt,waitWarningMinutes,response})):[],
    edit:hasPermission(user,'edit')&&!maintenance.active,message:hasPermission(user,'message')&&!maintenance.active
   };
   if(quick)board.work=dockWork.decorate(board,state,user);
   return json(res,200,{...board,revision:state.revision,staffGuide:{text:state.settings.dailyStaffRules?.text||'',at:state.settings.dailyStaffRules?.at||0,day:C.day(),revision:state.revision,account:user.id,canEdit:user.role==='owner'&&!maintenance.active},presence:radiologyPresence.view(),version:RELEASE,capabilities:{receive:hasPermission(user,'call'),call:hasPermission(user,'call')&&!maintenance.active,presence:hasPermission(user,'call')&&!maintenance.active},readOnlyReason:maintenance.active?'업데이트 점검 중입니다.':'',homeUrl:'/'});
  }
  if(pathname==='/api/radiology/status'){
   if(!hasPermission(user,'view'))throw error(403,'조회 권한이 필요합니다.');
   if(req.method==='GET')return json(res,200,radiologyPresence.view());
   if(req.method!=='POST')throw error(405,'POST 전용');
   if(!hasPermission(user,'call'))throw error(403,'호출 권한이 필요합니다.');
   if(maintenance.active)throw error(423,'업데이트 점검 중에는 상태를 변경할 수 없습니다.');if(req.headers['x-care-version']!==RELEASE)throw error(426,'화면을 새로고침하세요.');limit(req,'radiology-status',60,60000);
   const input=await body(req,2048);return json(res,200,{ok:true,status:radiologyPresence.update(user,input)});
  }

  if(pathname.startsWith('/api/cloud-sync/')){
   if(!cloudSync||user.role!=='owner')throw error(403,'암호화 내부망 서버 관리자만 사용할 수 있습니다.');
   if(pathname==='/api/cloud-sync/status'&&req.method==='GET')return json(res,200,await cloudSync.details());
   if(req.method!=='POST')throw error(405,'POST 전용');limit(req,'cloud-sync',10);const b=await body(req,8192);
   if(pathname==='/api/cloud-sync/retry')return json(res,200,await cloudSync.retry());
   if(pathname==='/api/cloud-sync/verify')return json(res,200,await cloudSync.verify(b.date));
   if(pathname==='/api/cloud-sync/preview')return json(res,200,await cloudSync.preview(b.config));
   if(pathname==='/api/cloud-sync/configure'){await cloudSync.configure(b.config,b.confirmed===true);return json(res,200,await cloudSync.details());}
   if(pathname==='/api/cloud-sync/pause'){await cloudSync.pause();return json(res,200,await cloudSync.details());}
   if(pathname==='/api/cloud-sync/record')return json(res,200,await cloudSync.match(b.patientId));
   throw error(404,'동기화 경로가 없습니다.');
  }

  if(['/api/fix67/quick-action','/api/desk/patient-match','/api/desk/register-waiting','/api/presence','/api/command','/api/restore','/api/update/prepare','/api/update/finish','/api/update/cancel','/api/queue/call','/api/queue/respond','/api/queue/respond-origin','/api/calls/received','/api/treatment-notices/ack','/api/ai/run','/api/desk/announce','/api/desk/chat-call','/api/staff/message','/api/staff/draft','/api/staff/message/read','/api/accounts','/api/profile/nickname'].includes(pathname)&&req.method==='POST'&&(secureLocal||cloud)&&req.headers['x-care-version']!==RELEASE)throw error(426,'화면 버전이 서버와 다릅니다. 저장하지 않은 입력을 확인한 후 모든 이전 탭을 닫고 다시 접속하세요.');
  if(pathname==='/api/client-status'&&req.method==='POST'){maintenance.heartbeat(user,await body(req,2048));return json(res,200,{ok:true,maintenance:maintenance.status(),version:RELEASE});}
  if(pathname==='/api/update/status'&&req.method==='GET'){return json(res,200,{...maintenance.status(),review:require('./update-safety.cjs').review(await projection187())});}
  if(pathname.startsWith('/api/update/')&&req.method==='POST'){
   if(!secureLocal||user.role!=='owner')throw error(403,'업데이트 준비는 병원 내부 로그인 서버 관리자만 할 수 있습니다.');
   const b=await body(req,4096);let status;
   if(pathname==='/api/update/prepare')status=await serial(()=>maintenance.prepare(user,b));
   else if(pathname==='/api/update/cancel')status=await serial(()=>maintenance.cancel(user,b.confirmed));
   else if(pathname==='/api/update/finish')status=await serial(()=>maintenance.finish(user,b.confirmed));
   else throw error(404,'업데이트 경로가 없습니다.');
   for(const c of clients)if(!c.res.writableEnded)c.res.write('event: maintenance\ndata: '+JSON.stringify(status)+'\n\n');
   return json(res,200,status);
  }
  if(pathname==='/api/diagnostics'&&req.method==='GET')return json(res,200,{version:RELEASE,mode:cloud?'cloud':secureLocal?'local-secure':'shared-demo',workerLastSeen:lastWorkerAt,lastBackupAt:store.lastBackupAt,backupError:store.lastBackupError,encrypted:secureLocal,staffNoteCapacity:secureLocal&&user.role==='owner'?await inbox.capacity():undefined,externalBackup:externalBackups.status(),serverTime:Date.now(),accounts:secureLocal&&user.role==='owner'?localAuth.cfg.users.map(({id,username,role})=>({id,username,role})):undefined});
  if(pathname==='/api/restore'&&req.method==='POST'){if(!secureLocal||user.role!=='owner')throw error(403,'암호화 서버 관리자만 복원할 수 있습니다.');const b=await body(req,128*1024*1024);const result=await serial(async()=>{if(maintenance.active)throw error(423,'업데이트 중에는 복원할 수 없습니다.');const current=await store.read();if(b.revision!==current.revision)return {conflict:true,state:current};const next=C.normalizeState(b.state);next.revision=current.revision+1;next.updatedAt=Date.now();next.audit.push({at:next.updatedAt,actor:user.id,type:'RESTORE',detail:{previousRevision:current.revision}});await store.restore(next,current,user.id);await records193.clear();await callDelivery.clear193();broadcast();return {state:next};});return json(res,result.conflict?409:200,{...result,state:boardWithoutLiveChat(result.state),serverTime:Date.now(),stamp:secureLocal?boot187+'-'+result.state.revision:null});}
  if(pathname==='/api/backup-verify'&&req.method==='POST'){if(!secureLocal||user.role!=='owner')throw error(403,'관리자만 백업을 검사할 수 있습니다.');limit(req,'backup-verify',3);const ok=await externalBackups.verifyLatest();return json(res,ok?200:503,{externalBackup:externalBackups.status()});}
  if(pathname==='/api/backup-now'&&req.method==='POST'){if(!secureLocal||user.role!=='owner')throw error(403,'서버 관리자만 외부 백업을 요청할 수 있습니다.');if(!externalBackups.enabled)throw error(400,'SETUP에서 외부 백업 폴더를 먼저 지정하세요.');limit(req,'backup',3);await externalBackups.tick(true);return json(res,externalBackups.lastError?503:200,{externalBackup:externalBackups.status()});}
  if(pathname==='/api/me'&&req.method==='GET'){const s=await projection187();return json(res,200,{...user,staffId:(s.staff||[]).find(x=>x.active&&x.userId===user.id)?.id||null});}
  if(pathname==='/api/profile/nickname'&&req.method==='POST'){
   if(!secureLocal)throw error(403,'병원 내부망 계정에서 지원합니다.');
   limit(req,'profile-nickname',10,60000);
   const input=await body(req,2048);
   return json(res,200,await serial(()=>{
    if(maintenance.active)throw error(423,'점검 중입니다.');
    return localAuth.setNickname(user.id,input.nickname);
   }));
  }
  if(pathname==='/api/queue/delivery'&&req.method==='GET'){
   if(!secureLocal||!hasPermission(user,'view')||!hasPermission(user,'call'))throw error(403,'조회 및 호출 권한이 필요합니다.');
   const snapshot=await projection187(),at=Date.now();
   callDelivery.prune(at);
   const rows=(snapshot.queue||[]).filter(q=>q.status==='waiting'&&q.lastCalledAt&&at-q.lastCalledAt<10*60000).map(q=>({
    id:q.id,calledAt:q.lastCalledAt,received:callDelivery.announced.has('queue:'+q.id+':'+q.lastCalledAt)
   }));
   return json(res,200,{rows});
  }
  if(pathname==='/api/workflow'&&req.method==='GET'){if(!hasPermission(user,'view'))throw error(403,'조회 권한이 없습니다.');const state=await projection187(),date=url.searchParams.get('date')||C.day(),review=C.closingReview(state,date);return json(res,200,{date,counts:review.counts,pendingCalls:(state.deskCallStatuses||[]).filter(x=>x.status==='pending').length,closing:(state.closingChecks||[]).filter(x=>x.date===date).at(-1)||null,revision:state.revision,local:true,canSync:user.role==='owner',sync:user.role==='owner'&&cloudSync?await cloudSync.details():null});}
  if(pathname==='/api/record/handoff'&&req.method==='GET'){if(!cloudSync||user.role!=='owner')throw error(403,'관리자만 인계 상태를 확인할 수 있습니다.');const state=await projection187(),date=url.searchParams.get('date')||'',report=require('./record-export.cjs').recordRange(state,date,date,null),cards=report.groups.flatMap(g=>g.cards.map(c=>({key:c.key,sourceId:c.sourceId}))),items=[];for(let i=0;i<cards.length;i+=1000)items.push(...(await cloudSync.handoff(cards.slice(i,i+1000))).items);return json(res,200,{date,groups:report.groups,items,checkedAt:new Date().toISOString()});}
  if(pathname==='/api/record/export'&&req.method==='GET'){if(!hasPermission(user,'view'))throw error(403,'조회 권한이 없습니다.');const state=await store.read();return json(res,200,{actor:user.id,canTransfer:hasPermission(user,'edit'),...require('./record-export.cjs').recordRange(state,url.searchParams.get('from')||'',url.searchParams.get('to')||'',null)});}
  if(pathname==='/api/diagnostics187'){
   if(!(secureLocal||cloud))throw error(403,'로그인된 직원용 서버가 필요합니다.');
   return await diagnostics187.handle({req,res,user,token:cookie(req,'pt_access')});
  }
  if(pathname==='/api/admission186'){
   if(!(secureLocal||cloud))throw error(403,'직원 로그인과 HTTPS 연결이 필요합니다.');
   return await admission186.handle({req,res,url,user,token:cookie(req,'pt_access')});
  }
  if(pathname==='/api/care180')return await require('./care180.cjs').handle({req,res,url,store,user,C,serial,maintenance,limit,body,json,error,secureLocal,cloud,RELEASE,broadcast,callDelivery});
  if(pathname==='/api/fix67/quick-routes'&&req.method==='GET'){
   if(!(secureLocal||cloud))throw error(403,'로그인된 직원용 서버가 필요합니다.');
   return json(res,200,fix67Quick.routes(user));
  }
  if(pathname==='/api/fix67/quick-board'&&req.method==='GET'){
   if(!(secureLocal||cloud))throw error(403,'로그인된 직원용 서버가 필요합니다.');
   fix67Quick.routes(user);
   return json(res,200,fix67Quick.board(await projection187(),user,Date.now()));
  }
  if(pathname==='/api/fix67/quick-action'&&req.method==='POST'){
   if(!(secureLocal||cloud)||!hasPermission(user,'view')||!hasPermission(user,'call'))throw error(403,'조회 및 호출 권한이 필요합니다.');
   const b=await body(req,4096);
   if(!Number.isSafeInteger(b.revision)||b.revision<0||!['assign','undo-assign','clean','acknowledge','undo-start','start-selected','start','pause','check','undo-check','mode','stop','end','wait-reason','cancel-queue','restore-queue'].includes(b.op)||typeof b.requestId!=='string'||!(/^[a-f0-9-]{36}$/i).test(b.requestId))throw error(400,'업무 요청을 확인하세요.');
   const own=['cancel-queue','restore-queue'].includes(b.op);
   if(!own&&!hasPermission(user,'edit'))throw error(403,'베드 및 치료 정보 수정 권한이 필요합니다.');
   const result=await mutation(null,b.revision,user,b.requestId,own,req.headers['x-rf-target']==='187',b);
   if(result.conflict)return json(res,409,{conflict:true,...collision188(result.state,b)});
   return json(res,200,{...fix67Quick.board(result.state,user,Date.now()),...(result.replayed?{replayed:true}:{})});
  }
  if(pathname==='/api/state'&&req.method==='GET'){if(!hasPermission(user,'view'))throw error(403,'조회 권한이 없습니다.');const snap=await projection187();
   const stamp=secureLocal?boot187+'-'+snap.revision:null;
   const header={serverTime:Date.now(),version:RELEASE,maintenance:maintenance.status()};
   if(stamp&&req.headers['x-rf-snapshot']===stamp)return json(res,200,{...header,stamp,unchanged:true});
   return json(res,200,{...projection189(req,snap),...header,stamp});}
  if(pathname==='/api/events'&&req.method==='GET'){if(!['view','call','message'].some(x=>hasPermission(user,x)))throw error(403,'실시간 알림 권한이 없습니다.');
   const chatOnly=url.searchParams.get('chatOnly')==='1';
   if(chatOnly&&(!secureLocal||!hasPermission(user,'message')))throw error(403,'직원 메시지 권한이 필요합니다.');
   const admissionOnly=url.searchParams.get('admissionOnly')==='1';
   const opted=(secureLocal||cloud)&&admission186.canUse(user)&&url.searchParams.get('admission186')==='1'&&['therapy','frontdesk'].includes(url.searchParams.get('station'));
   if(admissionOnly&&!opted)throw error(403,'입실 안내 수신 권한과 수신 구역을 확인하세요.');
   const listeners=admissionOnly?admission186.exclusive:chatOnly?chatClients:clients;
   res.writeHead(200,{'Content-Type':'text/event-stream','Cache-Control':'no-store','Connection':'keep-alive','X-Accel-Buffering':'no'});if(admissionOnly)res.write(': connected\n\n');else res.write('event: update\ndata: {}\n\n');const station=['therapy','frontdesk','manual','radiology'].includes(url.searchParams.get('station'))?url.searchParams.get('station'):'therapy';const client={res,user,station,originRoute:callEndpoint(req),fix34Test:['1','native'].includes(url.searchParams.get('fix34')),fix34Native:url.searchParams.get('fix34')==='native',token:cookie(req,'pt_access')};
   client.closeAdmission=opted?admission186.connect(client):null;
   if(opted&&url.searchParams.get('diag187')==='1')client.closeDiagnostics=diagnostics187.connect(client);
   client.duelReady=!admissionOnly&&secureLocal&&canPlayGomoku(user)&&url.searchParams.get('duel')==='1';
   listeners.add(client);if(client.duelReady)signalDuelRoster();
   let checking=false;const heartbeat=setInterval(async()=>{if(checking||res.writableEnded)return;checking=true;try{const fresh=await authorize(req);if(chatOnly?!hasPermission(fresh,'message'):!['view','call','message'].some(k=>hasPermission(fresh,k))){res.end();return;}client.user=fresh;res.write(': ping\n\n');}catch{res.end();}finally{checking=false;}},15000);req.on('close',()=>{client.closeDiagnostics?.();client.closeAdmission?.();listeners.delete(client);if(client.duelReady)signalDuelRoster();clearInterval(heartbeat);});return;
  }
  if(pathname==='/api/fix34/call-stations'&&req.method==='GET'){
   if(!(secureLocal||cloud)||!hasPermission(user,'call'))throw error(403,'호출 권한이 필요합니다.');
   const stations={therapy:0,frontdesk:0,manual:0,radiology:0};
   for(const c of clients)if(!c.res.writableEnded&&hasPermission(c.user,'call'))stations[c.station]++;
   return json(res,200,{stations});
  }
  if(pathname==='/api/fix34/call-test'&&req.method==='POST'){
   if(!(secureLocal||cloud)||!hasPermission(user,'call'))throw error(403,'호출 권한이 필요합니다.');
   if(req.headers['x-care-version']!==RELEASE)throw error(426,'화면을 새로 열어 주세요.');
   limit(req,'fix34-test',18,60000);
   const data=await body(req,1024),at=Date.now();
   for(const [id,test] of fix34CallTests)if(test.until<at)fix34CallTests.delete(id);
   if(data.id){
    const test=fix34CallTests.get(data.id),client=[...clients].find(c=>c.token===cookie(req,'pt_access')&&test?.targets.has(c));
    if(!client||typeof data.popup!=='boolean'||typeof data.sound!=='boolean')throw error(404,'유효한 시험 호출이 없습니다.');
    for(const c of test.targets)if(c.token===client.token)test.targets.delete(c);
    for(const c of clients)if(c.token===test.source&&!c.res.writableEnded)c.res.write('event: fix34-call-test\ndata: '+JSON.stringify({id:data.id,result:true,station:client.station,popup:data.popup,sound:data.sound})+'\n\n');
    return json(res,200,{ok:true});
   }
   if(!['therapy','frontdesk','manual','radiology'].includes(data.station))throw error(400,'수신 구역을 확인하세요.');
   if(fix34CallTests.size>=1000)throw error(429,'잠시 뒤 다시 시도하세요.');
   const id=crypto.randomUUID(),source=cookie(req,'pt_access'),targets=new Set();
   for(const c of clients)if(!c.res.writableEnded&&c.fix34Test&&c.token!==source&&c.station===data.station&&hasPermission(c.user,'call')&&(c.fix34Native||![...clients].some(other=>other.fix34Native&&other.token===c.token&&other.station===c.station&&!other.res.writableEnded))){
    c.res.write('event: fix34-call-test\ndata: '+JSON.stringify({id})+'\n\n');targets.add(c);
   }
   if(targets.size)fix34CallTests.set(id,{source,targets,until:at+120000});
   return json(res,200,{id,delivered:targets.size});
  }
  if(pathname==='/api/ai/status'&&req.method==='GET'){if(!hasPermission(user,'view'))throw error(403,'조회 권한이 없습니다.');return json(res,200,{ready:AIBeta.configured()});}
  if(pathname==='/api/ai/run'&&req.method==='POST'){
   if(!(secureLocal||cloud)||maintenance.active)throw error(403,'로그인 서버의 정상 운영 중에만 AI를 사용할 수 있습니다.');limit(req,'ai-beta',6,60000);const input=await body(req,4096),epochState=await store.read();
   const output=await AIBeta.run({state:epochState,user,input,can:hasPermission});const latest=await store.read();if(maintenance.active||latest.settings.aiBeta?.[input.kind]!==true)throw error(409,'AI 기능이 중지되었습니다.');return json(res,200,output);
  }
  if(pathname==='/api/treatment-native-status'&&req.method==='GET'){
   if(!(secureLocal||cloud)||!hasPermission(user,'view')||!hasPermission(user,'call'))throw error(403,'조회 및 호출 권한이 필요합니다.');
   const device=url.searchParams.get('device'),station=url.searchParams.get('station');if(!/^[a-f0-9-]{36}$/i.test(device||'')||!['therapy','manual','frontdesk','radiology'].includes(station))throw error(400,'수신 설정 오류');
   const events=treatmentEvents(await projection187(),station);return json(res,200,{receipts:events.map(e=>({id:e.data.id,remainingMs:callDelivery.remaining(user,device,station,e.data.id)})).filter(e=>e.remainingMs>0)});
  }
  if(pathname==='/api/treatment-notices'&&req.method==='GET'){
   if(!(secureLocal||cloud)||!hasPermission(user,'view')||!hasPermission(user,'call'))throw error(403,'조회 및 호출 권한이 필요합니다.');
   const station=url.searchParams.get('station');if(!['therapy','manual','frontdesk','radiology'].includes(station))throw error(400,'수신 구역 오류');
   return json(res,200,{events:treatmentEvents(await projection187(),station)});
  }
  if(pathname==='/api/treatment-notices/ack'&&req.method==='POST'){
   if(!(secureLocal||cloud)||!hasPermission(user,'view')||!hasPermission(user,'call'))throw error(403,'조회 및 호출 권한이 필요합니다.');
   const input=await body(req,60000);if(!['therapy','manual','frontdesk','radiology'].includes(input.station)||!Array.isArray(input.ids)||input.ids.length>200||input.ids.some(id=>typeof id!=='string'||id.length>250))throw error(400,'알림 확인 형식 오류');
   await serial(async()=>{if(maintenance.active)throw error(423,'서버 점검 중입니다.');const previous=await projection187(),events=treatmentEvents(previous,input.station),ids=events.filter(e=>input.ids.includes(e.data.id)&&e.data.alertId).map(e=>e.data.alertId);if(!ids.length)return;const next=history191.reduce(previous,{type:'ACK_MANY',alertIds:ids},Date.now(),user.id);if(!await store.commit(next,previous,user.id,'ACK_MANY'))throw error(409,'다시 확인하세요.');});broadcast();return json(res,200,{ok:true});
  }
  if(pathname==='/api/calls/native-status'&&req.method==='GET'){
   if(!(secureLocal||cloud)||!hasPermission(user,'call'))throw error(403,'호출 권한이 필요합니다.');
   const device=url.searchParams.get('device'),station=url.searchParams.get('station'),id=url.searchParams.get('id');
   if(!/^[a-f0-9-]{36}$/i.test(device||'')||!['therapy','manual','frontdesk','radiology'].includes(station)||!id||id.length>250)throw error(400,'수신 확인 형식 오류');
   return json(res,200,{handled:callDelivery.handled(user,device,station,id,Date.now(),id.startsWith('treatment:')?9000:undefined)});
  }
  if((pathname==='/api/calls/pending'&&req.method==='GET')||(pathname==='/api/calls/received'&&req.method==='POST')){
   if(!(secureLocal||cloud)||!hasPermission(user,'call'))throw error(403,'호출 수신 권한이 필요합니다.');
   const input=req.method==='POST'?await body(req,16000):Object.fromEntries(url.searchParams),station=input.station,client=input.client;
   if(!['therapy','manual','frontdesk','radiology'].includes(station)||typeof client!=='string'||!/^[a-f0-9-]{36}$/i.test(client))throw error(400,'수신 장소 또는 화면 식별자를 확인하세요.');
   const snapshot=await projection187(),events=[...require('./signal-team.cjs').reliableEvents(snapshot,user,station,Date.now(),callEndpoint(req)),...(req.method==='POST'&&hasPermission(user,'view')?treatmentEvents(snapshot,station):[])];
   if(req.method==='GET')return json(res,200,{events:callDelivery.pending(events,user,client).slice(0,100),windowMinutes:10});
   if(!Array.isArray(input.ids)||input.ids.length>100||input.ids.some(x=>typeof x!=='string'||x.length>250))throw error(400,'수신 확인 형식 오류');
   const native=typeof input.receiverDevice==='string'&&/^[a-f0-9-]{36}$/i.test(input.receiverDevice);
   // Resolve a fallback only for an authenticated receiver's current event.
   // A lost response retries with the same client identifier.
   let playback=input.nativeAttempt===true?false:undefined;
   const single=input.ids.length===1&&events.some(e=>e.data.id===input.ids[0]&&['desk-call','queue-call','call-response'].includes(e.type));
   if(native&&single){
    if(input.nativeAttempt===true)playback=callDelivery.reserve189(user,input.receiverDevice,station,input.ids[0],'app:'+client);
    if(input.audioFailed===true)callDelivery.release189(user,input.receiverDevice,station,input.ids[0],'app:'+client);
   }
   if(!native&&input.fallbackDevice&&/^[a-f0-9-]{36}$/i.test(input.fallbackDevice)){
    const id=input.ids[0],device=input.fallbackDevice;
    if(!single||callDelivery.handled(user,device,station,id))playback='skip';
    else if(!input.afterGrace&&(
      require('./signal-team.cjs').activeDevice189(user,device,station)||
      [...clients].some(c=>c.fix34Native&&c.station===station&&c.user?.id===user.id&&!c.res.destroyed&&!c.res.writableEnded)))playback='wait';
    else playback=callDelivery.reserve189(user,device,station,id,'web:'+client)?'play':'skip';
   }
   if(native||input.noticeShown===true){
    const at=Date.now(),wanted=new Set(input.ids);
    // A fast staff reply can leave pending before sound has finished. Validate
    // its late receipt against the original dock call and target instead.
    const dockReceipts=new Map((snapshot.callRegistrationReceipts||[]).filter(r=>r.result?.dockCall&&wanted.has(r.result.id)).map(r=>[r.result.id,r.result]));
    const closed=new Set((snapshot.signalTeam||[]).filter(r=>r.closed).map(r=>r.id));
    const cancelledQueues=new Set(snapshot.queue.filter(q=>q.status==='cancelled').map(q=>q.id));
    const dock=hasPermission(user,'view')?(snapshot.deskCallStatuses||[])
     .filter(r=>dockReceipts.has(r.id)&&r.targetStation===station&&r.sourceStation!==station&&!closed.has(r.id)&&!cancelledQueues.has(dockReceipts.get(r.id).registration?.queueId)&&at-r.at<=CALL_EVIDENCE_WINDOW&&r.at<=at)
     .map(r=>({data:{id:r.id}})):[];
    if(native){
     const others=events.filter(e=>!dockReceipts.has(e.data.id));
     const audio=input.audioDispatched===true,device=crypto.createHash('sha256').update(input.receiverDevice).digest('hex').slice(0,12);
     if(input.audioOk===true)callDelivery.nativeAck(others,input.ids,user,input.receiverDevice,station,at);
     if(audio)callDelivery.nativeAck(dock,input.ids,user,input.receiverDevice,station,at);
     if(typeof input.popupShown==='boolean')callDelivery.recordDisplay(others,input.ids,device,station,input.popupShown,input.audioOk===true,at);
     if(input.popupShown===true||audio)callDelivery.recordDisplay(dock,input.ids,device,station,input.popupShown===true,audio,at);
    }else if(dock.length||events.length){
     const tab=crypto.createHash('sha256').update(JSON.stringify([user.id,client])).digest('hex').slice(0,12);
     callDelivery.recordDisplay([...dock,...events.filter(e=>e.type==='desk-call'&&!dockReceipts.has(e.data.id))],input.ids,'web:'+tab,station,false,input.webDispatched===true,at,true);
    }
   }
   // Never include a patient, station label, employee or audio text. Match
   // both the sending session and the original request. A dropped event is
   // recovered by the sender's read-only lookup, never a second call.
   if(native||input.noticeShown===true){
    const ids=new Set(input.ids);
    for(const item of snapshot.callRegistrationReceipts||[]){
     const id=item.result?.id;if(!id||!ids.has(id))continue;
     const row=snapshot.deskCallStatuses?.find(r=>r.id===id);
     if(!row?.originRoute||row.originAt!==row.at||row.targetStation!==station||row.sourceStation===station)continue;
     const status=callDelivery.displayStatus(id,station);
     if(!status.received)continue;
     const packet='event: call-receipt191\ndata: '+JSON.stringify({id:item.id,callId:id,station,...status})+'\n\n';
     for(const c of [...clients,...chatClients,...admission186.exclusive]){
      if(c.user?.id===item.actor&&c.originRoute===row.originRoute&&!c.res.writableEnded&&!c.res.destroyed&&hasPermission(c.user,'call')){
       try{c.res.write(packet)}catch{}
      }
     }
    }
   }
   // An audio reservation alone does not mean the notice was delivered.
   if(input.nativeAttempt!==true&&!input.fallbackDevice||input.noticeShown===true||input.popupShown===true||input.audioOk===true){
    const accepted=events.filter(e=>input.ids.includes(e.data.id));
    callDelivery.ack(events,input.ids,user,client);
    if(accepted.length||native||input.noticeShown===true)await callDelivery.save193();
   }
   return json(res,200,{ok:true,playback});
  }
  if(pathname==='/api/signal/dock-work'){
   if(!dockWork||!require('./dock-work.cjs').allowed(user))throw error(403,'조회 및 호출 권한이 필요합니다.');
   if(req.method==='GET'){
    if(!dockWork.enabled(user))throw error(503,'간편 업무 저장 상태를 확인하세요.');
    const state=await projection187(),kind=url.searchParams.get('kind');
    if(!['bed','queue'].includes(kind))throw error(400,'대상을 확인하세요.');
    return json(res,200,dockWork.read(state,user,{kind,id:url.searchParams.get('id'),visit:url.searchParams.get('visit'),key:url.searchParams.get('key')??undefined},item=>require('./signal-team.cjs').snapshot(state,Date.now(),item)));
   }
   if(req.method!=='POST')throw error(405,'POST 전용');
   if(req.headers['x-care-version']!==RELEASE)throw error(426,'새로고침 후 다시 확인하세요.');
   limit(req,'dock-work',70,60000);const input=await body(req,4096);
   return json(res,200,await serial(async()=>{
    const current=localAuth.get(cookie(req,'pt_access'));
    if(!current)throw error(401,'로그인이 필요합니다.');
    if(maintenance.active)throw error(423,'업데이트 점검 중입니다.');
    return dockWork.write(()=>store.read(),current,input);
   }));
  }
  // REFOUM_SIGNAL_ACTIONS_V2_BEGIN
  if(pathname==='/api/signal/dock-detail'&&req.method==='GET'){
   if(!secureLocal||!hasPermission(user,'call')||!hasPermission(user,'view'))throw error(403,'호출 및 조회 권한이 필요합니다.');
   return json(res,200,require('./signal-team.cjs').dockDetail(await projection187(),{
    kind:url.searchParams.get('kind'),id:url.searchParams.get('id'),visit:url.searchParams.get('visit')
   }));
  }
  if(pathname==='/api/signal/capabilities'&&req.method==='GET'){
   if(!secureLocal||!hasPermission(user,'call')||!hasPermission(user,'view'))throw error(403,'호출 및 조회 권한이 필요합니다.');
   return json(res,200,{atomicAction:1,team:3,liveBoard:1,liveChat:1} /* REFOUM_SIGNAL_LIVE_V3 */);
  }
  if(pathname==='/api/staff/gomoku'){
   if(!staffDuels||!canPlayGomoku(user))throw error(403,'직원 채팅 권한이 필요합니다.');
   if(!['GET','POST'].includes(req.method))throw error(405,'GET 또는 POST를 사용하세요.');
   let command;
   if(req.method==='POST'){
    if(req.headers['x-care-version']!==RELEASE)throw error(426,'화면을 새로고침하세요.');
    limit(req,'gomoku',180,60000,user);
    command=await body(req,4096);
    if(command?.actor&&command.actor!==user.id)throw error(403,'직원 계정을 확인하세요.');
    if(['invite','join','create'].includes(command?.op))limit(req,'gomoku-invite',12,60000,user);
    if(command?.op==='say')limit(req,'gomoku-chat',50,60000,user);
    if(maintenance.active)throw error(423,'서버 점검 중입니다.');
   }
   const current=localAuth.get(cookie(req,'pt_access'));
   if(!canPlayGomoku(current)||current.id!==user.id)throw error(403,'직원 계정과 권한을 확인하세요.');
   const people=[...new Map(duelConnections().map(x=>[x.person.id,x.person])).values()].sort((a,b)=>a.name.localeCompare(b.name,'ko')||a.id.localeCompare(b.id));
   const me=duelPerson(current);
   const travelAction=command?.op==='travel';
   if(travelAction){
    if(['invite','join','create','rematch','refresh','accept'].includes(command.action))limit(req,'journey-invite',12,60000,user);
    if(command.action==='say')limit(req,'journey-talk',50,60000,user);
   }else if(command?.op==='arcade'){
    if(['invite','join','accept','create','rematch'].includes(command.action))limit(req,'arcade-invite',12,60000,user);
    if(command.action==='say')limit(req,'arcade-chat',50,60000,user);
    races.command(me,people,command);
   }else if(req.method==='POST')staffDuels.command(me,people,command);
   const response=staffDuels.view(me,people);
   response.arcade=races.view(me,people);
   try{response.travel=await travelService().request(me,people,travelAction?command:null);}
   catch(e){if(travelAction)throw e;response.travel={unavailable:true};}
   return json(res,200,response);
  }

  if(pathname==='/api/signal/chat'){
   if(!secureLocal||!hasPermission(user,'message')||!hasPermission(user,'view')||!hasPermission(user,'call'))throw error(403,'채팅 권한이 필요합니다.');
   if(req.method==='GET'){const rows=await readLiveChat();return json(res,200,{messages:rows.filter(x=>Date.now()-x.at<86400000).slice(-2000)});}
   if(req.method!=='POST')throw error(405,'POST 전용');if(req.headers['x-care-version']!==RELEASE)throw error(426,'다시 로그인하세요.');limit(req,'signal-chat',60,60000);const input=await body(req,8192);
   const result=await serial(async()=>{if(maintenance.active)throw error(423,'점검 중입니다.');const current=localAuth.get(cookie(req,'pt_access'));if(!current)throw error(401,'다시 로그인하세요.');if(!['message','view','call'].every(x=>hasPermission(current,x)))throw error(403,'채팅 권한이 필요합니다.');const rows=await readLiveChat(),p=require('./signal-team.cjs').chatWrite({revision:0,signalLiveChat:rows},input,current);if(!p.replayed)await store.atomic(liveChatFile,p.state.signalLiveChat);return p;});
   if(!result.replayed){const packet='event: signal-chat\ndata: '+JSON.stringify(result.message)+'\n\n';for(const c of [...clients,...chatClients])if(!c.res.writableEnded&&hasPermission(c.user,'message')&&hasPermission(c.user,'view')&&hasPermission(c.user,'call'))try{c.res.write(packet);}catch{clients.delete(c);chatClients.delete(c);}}
   return json(res,200,{ok:true,message:result.message,replayed:result.replayed});
  }
  if(pathname==='/api/signal/action'&&req.method==='POST'){
   if(!secureLocal||!hasPermission(user,'call')||!hasPermission(user,'view'))throw error(403,'호출 및 조회 권한이 필요합니다.');
   if(req.headers['x-care-version']!==RELEASE)throw error(426,'다시 로그인하여 서버 버전을 확인하세요.');
   limit(req,'signal-action',30,60000);const input=await body(req,4096);
   const result=await serial(async()=>{
    if(maintenance.active)throw error(423,'점검 중입니다.');
    const previous=await projection187(),prepared=require('./signal-actions.cjs').prepare(previous,input,user,callCore194);
    if(!prepared.replayed)replyOps.noteCall(prepared.state,prepared.payload);
    if(!prepared.replayed&&!await store.commit(prepared.state,previous,user.id,'SIGNAL_ACTION'))throw error(409,'현황이 변경되었습니다. 다시 확인하세요.');
    return prepared;
   },priority191.callOrder(pathname,input));
   const delivered=result.replayed?0:broadcastDeskCall(result.payload);
   if(!result.replayed)refreshAfterCall189();
   if(!result.replayed&&mobilePush)mobilePush.enqueue({kind:'call',id:result.payload.id,station:result.payload.targetStation,callRef:{type:'desk',id:result.payload.id,at:result.payload.at}}).catch(()=>console.error('Signal push queue failed'));
   return json(res,200,{ok:true,atomic:true,replayed:result.replayed,delivered});
  }
  if(pathname.startsWith('/api/signal/')&&['/api/signal/sync','/api/signal/team','/api/signal/heartbeat'].includes(pathname)){
   if(!secureLocal||!hasPermission(user,'call')||!hasPermission(user,'view'))throw error(403,'호출 및 조회 권한이 필요합니다.');
   const team=require('./signal-team.cjs');
   if(pathname==='/api/signal/sync'&&req.method==='GET'){
    const state=await projection187(),withWork=url.searchParams.get('dock')==='1';
    const profileChanged=withWork&&(dockWork.data.serial!==Number(url.searchParams.get('dockSerial'))||!dockWork.enabled(user));
    const board=team.sync(state,user,Date.now(),profileChanged?null:url.searchParams.get('revision'),url.searchParams.get('station'),callEndpoint(req));
    if(url.searchParams.get('delivery')==='1'&&board.sent)board.delivery=callDelivery.displaysFor(board.sent);
    if(withWork&&!board.unchanged)board.work=dockWork.decorate(board,state,user);
    return json(res,200,{...board,presence:team.presence(id=>{const u=localAuth.member(id);return u&&hasPermission(u,'call')&&hasPermission(u,'view');})});
   }
   if(req.method!=='POST')throw error(405,'POST 전용');if(req.headers['x-care-version']!==RELEASE)throw error(426,'다시 로그인하세요.');
   limit(req,'signal-team',60,60000);const input=await body(req,8192);
   if(pathname==='/api/signal/heartbeat'){team.heartbeat(user,input);return json(res,200,{ok:true});}
   const result=await serial(async()=>{if(maintenance.active)throw error(423,'점검 중입니다.');const prev=await projection187(),p=team.prepare(prev,input,user,callCore194);if(!p.replayed&&p.payload&&!p.payload.responseOnly){p.payload.sourceStation=p.state.deskCallStatuses.find(row=>row.id===p.payload.id)?.sourceStation;recordEndpoint(p.state,p.payload,req);replyOps.noteCall(p.state,p.payload);}if(!p.replayed&&!await store.commit(p.state,prev,user.id,'SIGNAL_TEAM'))throw error(409,'현황이 변경되었습니다.');return p;},
    priority191.callOrder(pathname,input));
   if(!result.replayed){
    const call=result.payload;
    if(call){
     broadcastDeskCall(call);
     if(mobilePush&&!call.responseOnly){
      mobilePush.enqueue({kind:'call',id:call.id,station:call.targetStation,callRef:{type:'desk',id:call.id,at:call.at}})
       .catch(()=>console.error('Signal team push queue failed'));
     }
    }
    refreshAfterCall189();
    if(result.change){const packet='event: signal-change\ndata: '+JSON.stringify(result.change)+'\n\n';for(const c of clients)if(!c.res.writableEnded&&hasPermission(c.user,'view')&&hasPermission(c.user,'call'))try{c.res.write(packet);}catch{clients.delete(c);}}
   }
   return json(res,200,{ok:true,registration:result.registration,replayed:result.replayed});
  }
  if(pathname==='/api/signal/bed'&&req.method==='GET'){
   if(!secureLocal||!hasPermission(user,'view')||!hasPermission(user,'call'))throw error(403,'조회 및 호출 권한이 필요합니다.');
   const s=await store.read(),id=url.searchParams.get('notice');let visitId=null;
   const a=(s.alerts||[]).find(a=>'treatment:'+a.id===id);if(a)visitId=a.visitId;
   const t=(s.sessions||[]).find(t=>'estimate:'+t.id+':'+t.estimatedEndAt===id);if(t)visitId=t.visitId;
   const bed=(s.beds||[]).find(b=>visitId&&b.visitId===visitId);if(!bed)throw error(409,'환자가 이동·퇴실했거나 알림이 만료되었습니다.');
   return json(res,200,{bedId:bed.id});
  }
  // REFOUM_SIGNAL_ACTIONS_V2_END

  if(pathname==='/api/reply-operations'){
   if(!(secureLocal||cloud)||!hasPermission(user,'call')||!hasPermission(user,'view'))throw error(403,'호출 및 조회 권한이 필요합니다.');
   const station=url.searchParams.get('station');
   if(!replyOps.stations.includes(station))throw error(400,'수신 부서를 확인하세요.');
   if(req.method==='GET'){
    const snapshot=await store.read();
    if(url.searchParams.get('view')==='history'){
     const offset=Number(url.searchParams.get('offset')||0);
     if(!Number.isSafeInteger(offset)||offset<0||offset>10000)throw error(400,'기록 페이지를 확인하세요.');
     return json(res,200,replyOps.history(snapshot,user,Date.now(),url.searchParams.get('mask')!=='off',offset));
    }
    return json(res,200,replyOps.preferences(snapshot,user,station));
   }
   if(req.method!=='POST')throw error(405,'POST 전용');
   if(req.headers['x-care-version']!==RELEASE)throw error(426,'화면을 새로고침하세요.');
   const input=await body(req,18000);limit(req,'reply-operations',180,60000);
   return json(res,200,await serial(async()=>{
    if(maintenance.active)throw error(423,'업데이트 점검 중입니다.');
    const previous=await store.read(),next=C.copy(previous),now=Date.now(),ops=replyOps.operations(next,now);
    if(input.action==='phrases')replyOps.savePhrases(ops,input,user);
    else if(!replyOps.mark(next,ops,{...input,station},user,now))return {ok:true};
    next.replyOperations=ops;next.revision=previous.revision+1;next.updatedAt=now;
    C.validate(next);
    if(!await store.commit(next,previous,user.id,'REPLY_OPERATIONS'))throw error(409,'현황이 변경되었습니다. 다시 시도하세요.');
    return input.action==='phrases'?replyOps.preferences(next,user,station):{ok:true};
   }));
  }
  if((pathname==='/api/queue/respond'||pathname==='/api/queue/respond-origin')&&req.method==='POST'){
   if(!(secureLocal||cloud)||!hasPermission(user,'call')||!hasPermission(user,'view'))throw error(403,'호출 및 조회 권한이 필요합니다.');limit(req,'call-response',30,60000);const input=await body(req,32768);
   if(pathname==='/api/queue/respond-origin'&&(input.replyScope!=='sender'||input.replyText===undefined||input.mobileLink!==undefined))throw error(400,'발신 기기 전용 답신을 확인하세요.');
   if(input.replyText!==undefined){
    const result=await serial(async()=>{
     if(maintenance.active)throw error(423,'점검 중입니다.');
     const previous=await projection187();
     const request=input.mobileLink!==undefined?await mobilePush?.validateReply(previous,user,input.mobileLink,typeof input.replyText==='string'?input.replyText.trim().normalize('NFC'):input.replyText):input;
     if(!request)throw error(403,'모바일 답신을 사용할 수 없습니다.');
     const reply=prepareWorkReply(previous,request,user,Date.now(),callCore194);
     if(reply.notice?.replyScope==='sender'&&![...clients].some(c=>responseRecipient(c,reply.notice,hasPermission)))throw error(409,'발신 기기가 연결되어 있지 않습니다. 연결을 확인한 뒤 다시 시도하세요.');
     if(reply.duplicate)return reply;
     const stamp=reply.notice.at,ops=replyOps.operations(reply.next,stamp);
     const id=request.callId||'queue:'+request.queueId+':'+request.calledAt;
     replyOps.noteReply(reply.next,ops,id,user,stamp,reply.notice);
     reply.next.replyOperations=ops;
     C.validate(reply.next);
     if(!await store.commit(reply.next,previous,user.id,'WORK_CALL_REPLY'))throw error(409,'현황이 변경되었습니다. 다시 확인하세요.');
     return reply;
    },'call');
    if(result.notice){
     broadcast();
     const packet='event: call-response\ndata: '+JSON.stringify(result.notice)+'\n\n';
     for(const c of clients)if(responseRecipient(c,result.notice,hasPermission))try{c.res.write(packet);}catch{clients.delete(c);}
    }
    return json(res,200,{ok:true,duplicate:result.duplicate===true});
   }
   if(input.calls!==undefined){
    if(!['therapy','manual','frontdesk','radiology'].includes(input.station)||!Array.isArray(input.calls)||!input.calls.length||input.calls.length>100||!input.calls.every(x=>x&&(
     typeof x.callId==='string'&&x.callId.length>0&&x.callId.length<=128||
     typeof x.queueId==='string'&&x.queueId.length>0&&x.queueId.length<=128&&Number.isSafeInteger(x.calledAt))))throw error(400,'일괄 확인 호출을 다시 확인하세요.');
    const result=await serial(async()=>{
     if(maintenance.active)throw error(423,'점검 중입니다.');
     const previous=await projection187(),stamp=Date.now();
     const confirmed=[],already=[],skipped=[],seen=new Set();
     for(const raw of input.calls){
      const ref=raw.callId?{callId:raw.callId}:{queueId:raw.queueId,calledAt:raw.calledAt};
      const key=JSON.stringify(ref);if(seen.has(key))continue;seen.add(key);
      const row=ref.callId?(previous.deskCallStatuses||[]).find(x=>x.id===ref.callId&&x.targetStation===input.station&&stamp-x.at<86400000):
       previous.queue.find(x=>x.id===ref.queueId&&x.lastCalledAt===ref.calledAt&&(x.callStation||'therapy')===input.station&&x.status==='waiting'&&!x.away);
      if(!row){skipped.push(ref);continue;}
      const answered=ref.callId?row.status!=='pending':row.callResponse?.calledAt===row.lastCalledAt;
      (answered?already:confirmed).push(ref);
     }
     if(confirmed.length){
      const next=(previous.visits?.length>=128?history191:C).reduce(previous,{type:'ACK_VISIBLE_CALLS',calls:confirmed,station:input.station},stamp,user.id);
      if(next.revision===previous.revision||!await store.commit(next,previous,user.id,'ACK_VISIBLE_CALLS'))throw error(409,'현황이 변경되었습니다. 다시 확인하세요.');
     }
     return {confirmed,already,skipped};
    },'call');
    if(result.confirmed.length)broadcast();
    return json(res,200,{ok:true,...result});
   }
   const notice=await serial(async()=>{if(maintenance.active)throw error(423,'점검 중입니다.');const previous=await projection187(),next=history191.reduce(previous,input.callId?{type:'DESK_CALL_RESPOND',callId:input.callId,status:input.status,readyMinutes:input.readyMinutes,preferredBedId:input.preferredBedId}:{type:'QUEUE_RESPOND',queueId:input.queueId,calledAt:input.calledAt,status:input.status,readyMinutes:input.readyMinutes,preferredBedId:input.preferredBedId},Date.now(),user.id);C.validate(next);if(!await store.commit(next,previous,user.id,'QUEUE_RESPOND'))throw error(409,'현황이 변경되었습니다. 다시 확인하세요.');return responseNotice(previous,next,input);},'call');broadcast();if(notice){const packet='event: call-response\ndata: '+JSON.stringify(notice)+'\n\n';for(const c of clients)if(responseRecipient(c,notice,hasPermission)){try{c.res.write(packet);}catch{clients.delete(c);}}}return json(res,200,{ok:true});
  }
  if(pathname==='/api/queue/call'&&req.method==='POST'){if(!hasPermission(user,'call'))throw error(403,'환자 호출 권한이 없습니다.');
   if(!(secureLocal||cloud))throw error(403,'로그인 및 HTTPS 서버에서만 환자 호출을 사용할 수 있습니다.');
   if(maintenance.active)throw error(423,'업데이트 점검 중에는 환자를 호출할 수 없습니다.');
   limit(req,'queue-call',12,60000,user);const data=await body(req,1024);
   const result=await serial(async()=>{if(maintenance.active)throw error(423,'업데이트 점검 중입니다.');const previous=await projection187();if(!data.queueChart||!previous.queue.some(q=>q.id===data.queueId&&q.chart===data.queueChart))throw error(409,'환자 차트번호를 다시 확인하세요.');const payload=queueCalls.call(previous,data.queueId,data.targetStation);payload.id='queue:'+payload.queueId+':'+payload.at;const next=history191.reduce(previous,{type:'QUEUE_CALLED',queueId:data.queueId,targetStation:payload.targetStation,sourceStation:callSource(req,data.sourceStation)},payload.at,user.id);payload.sourceStation=next.queue.find(q=>q.id===payload.queueId)?.lastCallSourceStation;payload.sourceStation=payload.sourceStation||next.deskCallStatuses?.find(r=>r.id===payload.id)?.sourceStation;
    recordEndpoint(next,payload,req);replyOps.noteCall(next,payload);C.validate(next);if(!await store.commit(next,previous,user.id,'QUEUE_CALLED'))throw error(409,'현황이 변경되었습니다. 다시 호출하세요.');return payload;},'call');const delivered=result.callType==='desk'?broadcastDeskCall(result):broadcastQueueCall(result);refreshAfterCall189();if(mobilePush)mobilePush.enqueue({kind:'call',id:result.id,station:result.targetStation,callRef:result.callType==='desk'?{type:'desk',id:result.id,at:result.at}:{type:'queue',id:result.queueId,at:result.at}}).catch(()=>console.error('Mobile call queue failed'));
   return json(res,200,{ok:true,id:result.id,at:result.at,delivered});
  }

  if(pathname==='/api/desk/call-receipt'&&req.method==='GET'){
   if(!(secureLocal||cloud)||!hasPermission(user,'call'))throw error(403,'호출 권한이 필요합니다.');
   const id=url.searchParams.get('id');
   if(!/^[a-f0-9-]{36}$/i.test(id||''))throw error(400,'요청 번호를 확인하세요.');
   const state=await projection187();
   const row=(state.callRegistrationReceipts||[]).find(r=>r.id===id&&r.actor===user.id&&Date.now()-r.at<86400000);
   if(!row)return json(res,200,{found:false});
   if(url.searchParams.get('status')==='signal'&&row.result?.id){
    const d=state.deskCallStatuses?.find(c=>c.id===row.result.id);
    if(d)return json(res,200,{found:true,at:row.at,callId:d.id,station:d.targetStation,...callDelivery.displayStatus(d.id,d.targetStation)});
   }
   if(url.searchParams.get('status')!=='1'||!row.result?.dockCall)return json(res,200,{found:true,at:row.at});
   const {id:callId,station}=row.result;
   return json(res,200,{found:true,at:row.at,callId,station,...callDelivery.displayStatus(callId,station)});
  }
  if(pathname==='/api/admin/storage-preview'&&req.method==='GET'){
   if(!secureLocal||user?.role!=='owner')throw error(403,'서버 관리자만 확인할 수 있습니다.');
   return json(res,200,await store.storagePreview());
  }
  if(pathname==='/api/desk/patient-match'&&req.method==='POST'){
   if(!(secureLocal||cloud)||!hasPermission(user,'call'))throw error(403,'로그인 및 호출 권한이 필요합니다.');
   limit(req,'desk-match',30,60000,user);const data=await body(req,1024),name=String(data.name||'').normalize('NFC').trim();if(!name||name.length>40)throw error(400,'환자 이름을 확인하세요.');
   let snapshot=await projection187();
   if(data.quick===true){
    fix67Quick.routes(user);
    const chart=fix67Quick.waitingChartIdentity(snapshot,name);
    if(chart)return json(res,200,chart);
   }
   if(secureLocal)snapshot=lookup193(snapshot,name);
   if(/^\d+$/.test(name.normalize('NFKC'))){
    if(!hasPermission(user,'view'))throw error(403,'차트번호 호출에는 조회 권한이 필요합니다.');
    return json(res,200,callRegistration.chartIdentity(snapshot,name));
   }
   if(data.chat===true){
    if(!hasPermission(user,'view'))throw error(403,'환자 간이 호출에는 조회 권한이 필요합니다.');
    const exactChart=callRegistration.chartIdentity(snapshot,name,true);
    if(exactChart)return json(res,200,exactChart);
   }
   return json(res,200,callRegistration.matches(snapshot,name));
  }
  if(pathname==='/api/desk/register-waiting'&&req.method==='POST'){
   if(!(secureLocal||cloud)||!hasPermission(user,'call'))throw error(403,'로그인 및 호출 권한이 필요합니다.');
   limit(req,'desk-register',15,60000,user);const data=await body(req,2048);
   if(typeof data.requestId!=='string'||!/^[a-f0-9-]{36}$/i.test(data.requestId)||!['therapy','manual'].includes(data.targetStation))throw error(400,'요청 식별자·수신 구역을 확인하세요.');
   const fingerprint=crypto.createHash('sha256').update(JSON.stringify([data.name,data.identityStatus,data.patientId||null,data.chart||null,data.targetStation])).digest('hex');
   const result=await serial(async()=>{
    if(maintenance.active)throw error(423,'업데이트 점검 중입니다.');const previous=await projection187();
    const replay=callRegistration.replay(previous,data,user,Date.now());if(replay)return replay;
    const prepared=callRegistration.prepare(previous,data,user,Date.now(),{...C,reduce:history191.reduce});let next=prepared.state,payload;
    if(prepared.registration.status==='bed'){
     payload=createDeskAnnouncements().announce({name:data.name,template:'{name}님 '+(data.targetStation==='manual'?'도수치료실':'물리치료실')+' 대기 알림을 확인해 주세요.',targetStation:data.targetStation},(previous.deskCallStatuses||[]).filter(r=>require('./signal-team.cjs').callLink(previous,r.id)?.visitId===prepared.registration.visitId));
     next=history191.reduce(next,{type:'DESK_CALL_RECORD',callId:payload.id,targetStation:payload.targetStation,callText:payload.text,callName:payload.name,sourceMode:callSource(req,data.sourceMode)},payload.at,user.id);payload.callType='desk';
    }else{payload=queueCalls.call(next,prepared.registration.queueId,data.targetStation);payload.id='queue:'+payload.queueId+':'+payload.at;next=history191.reduce(next,{type:'QUEUE_CALLED',queueId:payload.queueId,targetStation:payload.targetStation,sourceStation:callSource(req,data.sourceMode)},payload.at,user.id);}
    payload.sourceStation=payload.callType==='desk'?next.deskCallStatuses.find(row=>row.id===payload.id)?.sourceStation:next.queue.find(q=>q.id===payload.queueId)?.lastCallSourceStation;payload.registration=prepared.registration;next=callRegistration.remember(next,data,user,{id:payload.id,at:payload.at,queueId:prepared.registration.queueId,registration:prepared.registration},payload.at);payload.sourceStation=payload.sourceStation||next.deskCallStatuses?.find(r=>r.id===payload.id)?.sourceStation;
    recordEndpoint(next,payload,req);replyOps.noteCall(next,payload);C.validate(next);
    if(!await store.commit(next,previous,user.id,'PATIENT_CALL'))throw error(409,'현황이 변경되었습니다. 다시 확인하세요.');return payload;
   },priority191.callOrder(pathname,data));
   if(result.replayed)return json(res,200,{ok:true,...result});
   const delivered=result.callType==='desk'?broadcastDeskCall(result):broadcastQueueCall(result);refreshAfterCall189();if(mobilePush)mobilePush.enqueue({kind:'call',id:result.id,station:result.targetStation,callRef:result.callType==='desk'?{type:'desk',id:result.id,at:result.at}:{type:'queue',id:result.queueId,at:result.at}}).catch(()=>console.error('Mobile call queue failed'));
   return json(res,200,{ok:true,queueId:result.queueId,registration:result.registration,delivered});
  }
  if((pathname==='/api/desk/announce'||pathname==='/api/desk/chat-call')&&req.method==='POST'){if(!hasPermission(user,'call'))throw error(403,'안내 방송 권한이 없습니다.');
   if(!(secureLocal||cloud))throw error(403,'접수부 호출은 로그인된 내부망 HTTPS 직원 PC에서만 가능합니다.');
   if(maintenance.active)throw error(423,'업데이트 점검 중에는 호출할 수 없습니다.');
   const data=await body(req,2048);
   const dockCall=data.dockCall===true;
   if(dockCall&&(pathname!=='/api/desk/chat-call'||data.fix67Quick!==true||data.sourceMode===data.targetStation))throw error(400,'발신 구역과 다른 수신 구역을 확인하세요.');
   if(pathname==='/api/desk/chat-call'){
    if(!hasPermission(user,'view'))throw error(403,'환자 간이 호출에는 조회 권한이 필요합니다.');
    if(data.fix67Quick===true)fix67Quick.validateRoute(user,data);
    data.matchedOnly=true;data.callKind='patient';
   }else delete data.matchedOnly;
   // Retain recent call text with encrypted board state for notification deep links.
   const result=await serial(async()=>{if(maintenance.active)throw error(423,'점검 중입니다.');const previous=await projection187();const patient=!priority191.generalAnnouncement(data);let next=previous,registration=null;
    const before=patient?callRegistration.replay(previous,data,user,Date.now()):null;
    if(before){
     if(Boolean(before.dockCall)!==dockCall)throw error(409,'같은 호출의 발신 화면이 변경되었습니다. 다시 확인하세요.');
     return before;
    }
    limit(req,'desk-announce',10,60000,user);
    if(dockCall)verifyDockChart(previous,data);
    if(patient){const prepared=callRegistration.prepare(previous,data,user,Date.now(),{...C,reduce:history191.reduce});next=prepared.state;registration=prepared.registration;}
    const q=patient&&next.queue.find(x=>x.id===registration?.queueId&&x.status==='waiting');
    const numbered=next.settings.numberCalls===true&&q?.publicTicketDate===C.day(Date.now())&&q.publicTicket;
    const identity=registration?.queueId||registration?.visitId;
    const links=patient&&identity?require('./signal-team.cjs').links189(previous):null;
    const history=patient?(previous.deskCallStatuses||[]).filter(r=>{const link=links?.get(r.id);return identity&&(link?.queueId||link?.visitId)===identity;}):previous.deskCallStatuses;
    const payload=(patient?createDeskAnnouncements():deskAnnouncements).announce(numbered?{...data,name:'대기번호 '+q.publicTicket+'번',template:'{name} 호출입니다.'}:data,history);next=history191.reduce(next,{type:'DESK_CALL_RECORD',callId:payload.id,targetStation:payload.targetStation,callText:payload.text,callName:payload.name,sourceMode:callSource(req,data.sourceMode)},payload.at,user.id);
    if(patient)next=callRegistration.remember(next,data,user,{id:payload.id,at:payload.at,registration,...(dockCall?{dockCall:true,station:payload.targetStation}: {})},payload.at);else next.deskCallStatuses.find(row=>row.id===payload.id).mobileCallKind='staff';payload.sourceStation=payload.sourceStation||next.deskCallStatuses?.find(r=>r.id===payload.id)?.sourceStation;
    recordEndpoint(next,payload,req);replyOps.noteCall(next,payload);C.validate(next);if(!await store.commit(next,previous,user.id,'PATIENT_CALL'))throw error(409,'현황이 변경되었습니다. 다시 확인하세요.');return {...payload,sourceStation:next.deskCallStatuses.find(row=>row.id===payload.id)?.sourceStation,registration};},priority191.callOrder(pathname,data));
   if(result.replayed)return json(res,200,{ok:true,...result});
   const delivered=broadcastDeskCall(result);refreshAfterCall189();if(mobilePush)mobilePush.enqueue({kind:'call',id:result.id,station:result.targetStation,callRef:{type:'desk',id:result.id,at:result.at}}).catch(()=>console.error('Mobile call queue failed'));
   return json(res,200,{ok:true,id:result.id,at:result.at,delivered,station:result.targetStation,registration:result.registration});
  }
  if(pathname==='/api/staff/directory'&&req.method==='GET'){if(!hasPermission(user,'message'))throw error(403,'직원 메시지 권한이 없습니다.');if(!secureLocal)throw error(403,'Windows 암호화 서버에서만 직원 명단을 조회할 수 있습니다.');return json(res,200,{accounts:localAuth.listAccounts().filter(x=>x.active&&hasPermission(x,'message')).map(x=>({id:x.id,username:x.username}))});}
  if(pathname==='/api/accounts'&&req.method==='GET'){
   if(!secureLocal||user.role!=='owner')throw error(403,'서버 관리자만 직원 계정을 관리할 수 있습니다.');
   return json(res,200,{accounts:localAuth.listAccounts()});
  }
  if(pathname==='/api/accounts'&&req.method==='POST'){
   if(!secureLocal||user.role!=='owner')throw error(403,'서버 관리자만 직원 계정을 관리할 수 있습니다.');
   limit(req,'accounts',8,60000);const input=await body(req,4096);
   const accounts=await serial(()=>localAuth.manageAccount(input));
   for(const c of [...clients,...chatClients,...admission186.exclusive])c.res.end();clients.clear();chatClients.clear();
   setSession(res,{});return json(res,200,{ok:true,accounts,relogin:true});
  }
  if(pathname==='/api/staff/draft'&&['GET','POST'].includes(req.method)){
   if(!secureLocal||!hasPermission(user,'message'))throw error(403,'메시지 권한이 필요합니다.');
   const write=req.method==='POST';
   const input=write?await body(req,8192):null;
   if(write){
    limit(req,'staff-draft',30,60000);
    if(input?.actor!==user.id||!['chat','notes'].includes(input.tab)||typeof input.text!=='string'||input.text.length>500||typeof input.target!=='string'||input.target.length>120)throw error(400,'직원과 임시 저장 항목을 확인하세요.');
   }
   const result=await serial(async()=>{
    const data=await inbox.read();
    const at=Date.now(),drafts=(data.drafts||[]).filter(d=>d.at>at-86400000);
    if(write){
     if(maintenance.active)throw error(423,'점검 중에는 임시 저장할 수 없습니다.');
     const prev=drafts.find(d=>d.actor===user.id&&d.tab===input.tab);
     if((prev?.key||'')!==input.key)throw error(409,'다른 창에서 임시 저장 내용이 변경되었습니다. 다시 불러오세요.');
     if(prev)drafts.splice(drafts.indexOf(prev),1);
     if(input.text)drafts.push({actor:user.id,tab:input.tab,key:require('node:crypto').randomUUID(),at,text:input.text,target:input.target});
     data.drafts=drafts;await inbox.save(data);
    }
    return {actor:user.id,drafts:drafts.filter(d=>d.actor===user.id)};
   });
   return json(res,200,result);
  }
  if(pathname==='/api/staff/messages'&&req.method==='GET'){
   if(!secureLocal||!hasPermission(user,'message'))throw error(403,'암호화 로컬 서버의 메시지 권한이 필요합니다.');
   const result=await inbox.list(user,url.searchParams.get('before'));if(!hasPermission(user,'view'))for(const m of result.messages)m.patientId=null;
   return json(res,200,result);
  }
  if(pathname==='/api/staff/message/read'&&req.method==='POST'){
   if(!secureLocal||!hasPermission(user,'message'))throw error(403,'메시지 권한이 필요합니다.');
   const input=await body(req,1024);const readAt=await serial(()=>{if(maintenance.active)throw error(423,'점검 중에는 읽음 상태를 변경할 수 없습니다.');return inbox.markRead(user,input.id);});return json(res,200,{readAt});
  }
  if(pathname==='/api/staff/message'&&req.method==='POST'){
   if(!secureLocal||!hasPermission(user,'message'))throw error(403,'지속형 메신저는 암호화 로컬 서버에서 지원합니다.');
   if(maintenance.active)throw error(423,'점검 중에는 메시지를 전송할 수 없습니다.');
   limit(req,'staff-message',20,60000);const input=await body(req,8192);input.target=String(input.target||'all');
   const event=await serial(async()=>{if(maintenance.active)throw error(423,'점검 중입니다.');
    const frontdeskIds=input.target==='station:frontdesk'?new Set([...clients].filter(c=>!c.res.writableEnded&&c.station==='frontdesk').map(c=>c.user?.id)):null;
    const recipients=localAuth.listAccounts().filter(u=>u.active&&u.id!==user.id&&hasPermission(u,'message')&&(frontdeskIds?frontdeskIds.has(u.id)&&hasPermission(u,'view'):input.target==='all'||u.id===input.target));
    if(frontdeskIds&&!recipients.length)throw error(409,'현재 연결된 안내데스크 수신 계정이 없습니다. 안내데스크 직원을 직접 선택하세요.');
    if(input.patientId){if(!hasPermission(user,'view'))throw error(403,'환자 조회 권한이 필요합니다.');const current=await store.read();if(!current.patients.some(p=>p.id===input.patientId))throw error(400,'연결 환자를 다시 확인하세요.');if(recipients.some(u=>!hasPermission(u,'view')))throw error(400,'환자 연결 메시지는 조회 권한이 있는 수신자에게 보내세요.');}
    return inbox.send(user,input,recipients);
   });let delivered=0;
   if(event.replayed)return json(res,200,{ok:true,id:event.id,stored:true,recipients:event.recipients.length,delivered,replayed:true});
   for(const c of [...clients,...(event.target==='station:frontdesk'?[]:chatClients)])if(!c.res.writableEnded&&hasPermission(c.user,'message')&&event.recipients.some(u=>u.id===c.user?.id)){
    try{c.res.write('event: staff-message\ndata: '+JSON.stringify({id:event.id,at:event.at,sender:event.sender,message:event.message,target:event.target})+'\n\n');delivered++;}catch{clients.delete(c);chatClients.delete(c);}
   }
   if(Date.now()-event.at<120000)queueMobileNotice({kind:'message',id:event.id,at:event.at,recipientUserIds:event.recipients.map(r=>r.id)});
   return json(res,200,{ok:true,id:event.id,stored:true,recipients:event.recipients.length,delivered});
  }
  if(pathname==='/api/clinical-status193'&&req.method==='POST'){
   if(!(secureLocal||cloud)||!hasPermission(user,'view')||!hasPermission(user,'edit'))throw error(403,'업무 기록 조회 권한을 확인하세요.');
   if(req.headers['x-care-version']!==RELEASE)throw error(426,'화면을 새로고침하세요.');
   limit(req,'clinical-status193',30,60000,user);
   const b=await body(req,4096);
   if(!Array.isArray(b.ids)||b.ids.length>32||b.ids.some(id=>typeof id!=='string'||!/^[a-f0-9-]{36}$/i.test(id)))throw error(400,'요청 번호를 확인하세요.');
   const snap=await projection187();
   const found=b.ids.filter(id=>{
    const prior=snap.requests?.find(r=>r.id===id)||records193.get(id);
    return prior&&prior.actor===user.id&&prior.revision<=snap.revision;
   });
   return json(res,200,{found,revision:snap.revision});
  }
  if(pathname==='/api/clinical-receipt'&&req.method==='POST'){
   if(!(secureLocal||cloud)||!hasPermission(user,'view'))throw error(403,'로그인 및 조회 권한이 필요합니다.');
   if(req.headers['x-care-version']!==RELEASE)throw error(426,'화면을 새로고침하세요.');
   limit(req,'clinical-receipt',120,60000,user);
   const b=await body(req,160*1024);
   const quick=typeof b?.op==='string';
   if(!Number.isSafeInteger(b?.revision)||b.revision<0||(!quick&&(typeof b.command?.type!=='string'||Array.isArray(b.command)))||
      (quick&&b.command!==undefined))throw error(400,'기존 요청으로 다시 확인하세요.');
   if(!hasPermission(user,'edit')&&!(quick&&hasPermission(user,'call')&&['cancel-queue','restore-queue'].includes(b.op)))throw error(403,'작업 권한을 확인하세요.');
   const digest=clinicalDigest188(b.command,quick?b:null);
   const prior=prior188(await projection187(),user,b.requestId,digest,b.revision);
   // A missing receipt is inconclusive: the original write may be in flight.
   return json(res,200,{committed:!!prior,...(prior?{revision:prior.revision}:{}),serverTime:Date.now()});
  }
  if(pathname==='/api/command'&&req.method==='POST'){const b=await body(req,160*1024);if(!Number.isSafeInteger(b.revision)||b.revision<0)throw error(400,'잘못된 버전입니다.');const result=await mutation(b.command,b.revision,user,b.requestId,false,req.headers['x-rf-target']==='187');const {state:source,...rest}=result;
   return json(res,result.conflict?409:200,{...rest,...(result.conflict?collision188(source,b.command):{}),...projection189(req,source,(!result.conflict||req.headers['x-rf-review']==='192')&&hasPermission(user,'view')),serverTime:Date.now(),stamp:secureLocal?boot187+'-'+source.revision:null});}
  if(pathname==='/api/presence'&&req.method==='POST'){if(!(secureLocal||cloud)||!hasPermission(user,'view'))throw error(403,'로그인 및 조회 권한이 필요합니다.');const b=await body(req,2048);if(!Array.isArray(b.resources)||b.resources.length&&!hasPermission(user,'edit'))throw error(403,'수정 권한이 필요합니다.');const token=cookie(req,'pt_access');presence.heartbeat(user,b,await projection187(),token);return json(res,200,{rows:presence.list(token,b.tabId)});}
  if(pathname==='/api/timeline'&&req.method==='GET'){if(!timeline)throw error(400,'내부망 암호화 서버에서 사용할 수 있습니다.');if(!hasPermission(user,'view'))throw error(403,'조회 권한이 필요합니다.');return json(res,200,await timeline.get(url.searchParams.has('at')?Number(url.searchParams.get('at')):undefined));}
  if(pathname.startsWith('/api/automation/')){
   if(!automation)throw error(400,'내부망 암호화 서버에서 사용하는 기능입니다.');if(!hasPermission(user,'view'))throw error(403,'조회 권한이 필요합니다.');
   if(pathname==='/api/automation/status'&&req.method==='GET'){const result=await automation.status();if(user.role!=='owner')result.rules.call.recipientUserIds=[];return json(res,200,result);}
   if(req.method!=='POST')throw error(405,'POST 요청이 필요합니다.');if(req.headers['x-care-version']!==RELEASE)throw error(426,'화면을 새로고침하세요.');if(maintenance.active)throw error(423,'업데이트 점검 중입니다.');limit(req,'automation',30);const input=await body(req,8192);
   if(pathname==='/api/automation/configure'){if(user.role!=='owner')throw error(403,'관리자만 규칙을 변경할 수 있습니다.');return json(res,200,await automation.configure(input.rules,input.revision));}
   if(pathname==='/api/automation/dismiss'){if(!hasPermission(user,'call'))throw error(403,'호출 권한이 필요합니다.');await automation.dismiss(input.id);return json(res,200,{ok:true});}
   if(pathname==='/api/automation/accounts'){if(user.role!=='owner')throw error(403,'관리자 전용입니다.');return json(res,200,{accounts:localAuth.listAccounts().filter(u=>u.active&&hasPermission(u,'view')&&hasPermission(u,'call')).map(u=>({id:u.id,username:u.username}))});}
   throw error(404,'자동화 경로가 없습니다.');
  }
  if(pathname.startsWith('/api/push/')&&mobilePush){
   if(!hasPermission(user,'view'))throw error(403,'조회 권한이 필요합니다.');
   if(req.method!=='POST')throw error(405,'POST 요청이 필요합니다.');
   if(req.headers['x-care-version']!==RELEASE)throw error(426,'화면을 새로고침하세요.');
   if(maintenance.active)throw error(423,'점검 중에는 모바일 알림 설정을 변경할 수 없습니다.');
   limit(req,'mobile-push',30);const b=await body(req,12000);
   if(pathname==='/api/push/open'){
    const result=await mobilePush.resolveLink(user,b.link);
    await mobilePush.markOpened(user,b.link,result,b.endpoint);
    return json(res,200,result);
   }
   if(pathname==='/api/push/history')return json(res,200,await mobilePush.history(user,b));
   if(pathname==='/api/push/profile')return json(res,200,await mobilePush.saveProfile(user,b));
   if(pathname==='/api/push/configure'){if(user.role!=='owner')throw error(403,'관리자만 서버 푸시를 설정할 수 있습니다.');return json(res,200,await mobilePush.configure(b.enabled,b.email));}
   if(pathname==='/api/push/status')return json(res,200,{...mobilePush.status(),device:mobilePush.get(user,b.endpoint),profile:mobilePush.profile(user),checkedAt:Date.now()});
   if(pathname==='/api/push/subscribe'){const routing=pushRouting(await store.read(),user,b.routing);return json(res,200,await mobilePush.subscribe(user,b.subscription,routing,b.preferences,cookie(req,'pt_access')));}
   if(typeof b.endpoint!=='string'||b.endpoint.length>4096)throw error(400,'구독 주소를 확인하세요.');
   if(pathname==='/api/push/unsubscribe'){await mobilePush.remove(user,b.endpoint);return json(res,200,{ok:true});}
   if(pathname==='/api/push/route'){await mobilePush.route(user,b.endpoint,pushRouting(await store.read(),user,b.routing));return json(res,200,{ok:true});}
   if(pathname==='/api/push/test'){limit(req,'mobile-test',3);await mobilePush.test(user,b.endpoint);return json(res,200,{ok:true});}
   throw error(404,'알림 경로가 없습니다.');
  }
  if(pathname==='/api/push/subscribe'&&req.method==='POST'){if(!pushEnabled)throw error(503,'서버 푸시 설정이 완료되지 않았습니다.');const b=await body(req);const routing=pushRouting(await store.read(),user,b.routing);await store.subscribe(user.id,{...validateSubscription(b.subscription),routing});return json(res,200,{ok:true});}
  if(pathname==='/api/push/route'&&req.method==='POST'){
   if(!cloud)throw error(400,'클라우드 모드가 아닙니다.');const b=await body(req);
   if(typeof b.endpoint!=='string'||b.endpoint.length>4096)throw error(400,'구독 주소를 확인하세요.');
   const routing=pushRouting(await store.read(),user,b.routing);await store.updateRoute(user.id,b.endpoint,routing);return json(res,200,{ok:true,routing});
  }
  if(pathname==='/api/push/unsubscribe'&&req.method==='POST'){if(!cloud)throw error(400,'클라우드 모드가 아닙니다.');const b=await body(req);if(typeof b.endpoint!=='string'||b.endpoint.length>4096)throw error(400,'주소 형식 오류입니다.');await store.unsubscribe(user.id,b.endpoint);return json(res,200,{ok:true});}
  throw error(404,'API 경로가 없습니다.');
 }catch(e){json(res,e.status||400,{error:e.message||'서버 작업 실패',...(e.fieldConflict?{fieldConflict:e.fieldConflict}:{})});}};
 const measured189=secureLocal?metrics189.run(handler,()=>!!store.backupJobs189||!!externalBackups?.running):handler;
 const server=tls?https.createServer(tls,measured189):http.createServer(measured189);
 server.requestTimeout=15000;server.headersTimeout=10000;
 await new Promise((resolve,reject)=>{server.once('error',reject);server.listen(PORT,HOST,()=>{server.removeListener('error',reject);resolve();});}).catch(async e=>{await store.close();throw e;});console.log(`CARE BOARD ${cloud?'cloud':secureLocal?'ENCRYPTED LOCAL':'SHARED DEMO'} running at ${ORIGIN}`);if(!cloud&&!secureLocal)console.warn('DEMO ONLY: no authentication. Never enter real patient data.');if(cloud&&!pushEnabled)console.warn('Mobile push disabled: install optional web-push and configure all VAPID settings.');
 if(cloudSync){await cloudSync.init();cloudSync.start();}externalBackups.start();worker();const timer=setInterval(worker,1000);const bookingTimer=bookingSheets&&setInterval(()=>bookingSheets.tick(),1000);const pushTimer=setInterval(()=>{pushWorker();if(timeline&&!maintenance.active)timeline.pulse().catch(()=>{});if(mobilePush&&!maintenance.active)mobilePush.tick();if(dockWork&&!maintenance.active)dockWork.tick().catch(()=>console.error('Dock work reminder processing failed'));if(automation&&!maintenance.active)automation.tick().catch(()=>console.error('Automation processing failed'));},2000);const cleanup=setInterval(()=>{for(const[k,v]of rate)if(v.until<Date.now())rate.delete(k);},60000);
 let shutdownTask=null;
 function shutdown(){
  // Terminal and its launcher can both deliver a signal. Every caller must wait
  // for the SAME save task; returning early lets a second signal exit mid-save.
  if(shutdownTask)return shutdownTask;
  shuttingDown=true;cloudSync?.stop();clearInterval(timer);clearInterval(bookingTimer);clearInterval(pushTimer);clearInterval(cleanup);
  shutdownTask=(async()=>{
   for(const c of [...clients,...chatClients,...admission186.exclusive])c.res.end();
   const closed=new Promise(resolve=>server.close(resolve));server.closeIdleConnections?.();
   try{await closed;if(bookingSheets)await bookingSheets.close();await chain;if(timeline)await timeline.close();if(automation)await automation.close();if(dockWork)await dockWork.close();if(mobilePush)await mobilePush.close();await monitor193?.stop();await externalBackups.stop();
    await stability193.finish(store,monitor193);process.exitCode=0;}
   catch(e){console.error('종료 저장 확인 필요: '+e.message);process.exitCode=1;}
  })();
  return shutdownTask;
 }
 for(const sig of ['SIGINT','SIGTERM'])process.on(sig,()=>{shutdown().then(()=>process.exit(process.exitCode||0));});
}
if(require.main===module)main().catch(e=>{console.error('Startup refused:',e.message);process.exit(1);});
module.exports={validateSubscription,main};
