'use strict';
const fs=require('node:fs/promises'),path=require('node:path'),crypto=require('node:crypto');
const {seal,unseal}=require('./local-auth.cjs'),{atomicWrite}=require('./durable-io.cjs');
const C=require('../src/core.js');
const {has}=require('./permissions.cjs'),{pushAllowed}=require('./routing.cjs');
const {completionId,detailed,payload,resolveTreatment}=require('./mobile-push-content.cjs');
const links=require('./mobile-push-links.cjs');
const {normalizeProfile,onDuty}=require('./mobile-push-account.cjs');
const retention=7*86400000;
const replyOperations=require('./reply-operations.cjs');
const profileRouting=(state,user,sub,profile)=>{
 if(!profile)return sub.sub.routing;
 if(profile.scope!=='mine')return {scope:'all'};
 const staff=(state.staff||[]).find(x=>x.active&&x.userId===user.id);
 return {scope:'mine',staffId:staff?.id||null,includeUnassigned:false};
};
const webpush=(()=>{try{return require('web-push');}catch(e){if(e.code!=='MODULE_NOT_FOUND'||!e.message.startsWith("Cannot find module 'web-push'"))throw e;return require('./push-vendor/node_modules/web-push');}})();
function fail(s,m){const e=Error(m);e.status=s;throw e;}
function preferences(p={}){if(!['therapy','frontdesk','manual','radiology'].includes(p.station)||typeof p.calls!=='boolean'||typeof p.treatments!=='boolean'||!Number.isInteger(p.hours)||p.hours<1||p.hours>12)fail(400,'수신 장소·종류·시간을 확인하세요.');if(p.types!==undefined&&(p.types===null||typeof p.types!=='object'||Array.isArray(p.types)||Object.entries(p.types).some(([k,x])=>
 !Object.hasOwn(links.types,k)||!x||!['enabled','quiet','vibrate','important'].every(f=>typeof x[f]==='boolean')||!Number.isInteger(x.minutes)||x.minutes<1||x.minutes>1440)))fail(400,'알림별 유효시간은 1~1440분으로 설정하세요.');
 return {station:p.station,calls:p.calls,treatments:p.treatments,hours:p.hours,preview:detailed(p),previewVersion:p.previewVersion===2?2:1,types:links.settings(p)};}
const tokenId=t=>crypto.createHash('sha256').update(t||'').digest('hex');
const eventKey=e=>e.kind==='call'&&e.callRef
 ?['call',e.callRef.type,e.callRef.id,e.callRef.at,e.escalated?'reminder':'initial'].join(':')
 :e.kind+':'+e.id;
const topic=e=>crypto.createHash('sha256').update(eventKey(e)).digest('base64url').slice(0,32);
function observationKeys(state){
 return new Set([...state.alerts.map(a=>'treatment:'+a.id),
  ...state.sessions.map(completionId).filter(Boolean).map(id=>'completion:'+id)]);
}
class MobilePush {
 constructor({store,member,memberName=()=>null,validate,inbox,send=webpush.sendNotification.bind(webpush),now=Date.now,automationAllowed=()=>true}){Object.assign(this,{store,member,memberName,validate,inbox,send,now,automationAllowed});this.file=path.join(store.dir,'mobile-push.enc');this.data={version:1,enabled:false,keys:null,subject:null,subscriptions:[],jobs:[],seen:[],links:[],profiles:{}};this.chain=Promise.resolve();this.running=false;this.closed=false;this.error=null;}
 serial(fn){const r=this.chain.then(fn);this.chain=r.catch(()=>{});return r;}
 async init(){try{this.data=unseal(JSON.parse(await fs.readFile(this.file,'utf8')),this.store.key);if(this.data.version!==1||!Array.isArray(this.data.subscriptions)||!Array.isArray(this.data.jobs)||!Array.isArray(this.data.seen))throw Error('format');}catch(e){if(e.code!=='ENOENT'){this.error='모바일 푸시 저장 파일을 읽지 못했습니다. 기존 파일을 보존하고 관리자에게 문의하세요.';return;}}
  this.data.links??=[];
  this.data.profiles??={};
  if(!Array.isArray(this.data.links)||!this.data.profiles||Array.isArray(this.data.profiles)||typeof this.data.profiles!=='object'){this.error='모바일 푸시 연결 파일 형식을 확인하세요.';return;}
  // Do not replay historical treatment completions on first enable/restart.
  const s=await this.store.read();this.observed=observationKeys(s);
  // A request interrupted by shutdown might already have reached the provider.
  const uncertain=this.data.jobs.filter(j=>j.inflight);
  if(uncertain.length){
   for(const job of uncertain){
    const sub=this.data.subscriptions.find(row=>row.id===job.subscriptionId);
    const row=this.data.links.find(r=>r.id===job.id);if(row)row.delivery='delivery-unknown';
    if(sub){sub.lastResult={status:'delivery-unknown',at:this.now()};if(job.event.kind==='test'&&sub.lastTest?.id===job.id)sub.lastTest.result='delivery-unknown';}
   }
   this.data.jobs=this.data.jobs.filter(j=>!j.inflight);
   await this.save();
  }
 }
 async save(){await atomicWrite(this.file,JSON.stringify(seal(this.data,this.store.key)));}
 status(){return {available:!this.error,enabled:!!this.data.enabled&&!this.error,publicKey:this.data.enabled?this.data.keys?.publicKey:null,error:this.error};}
 async configure(enabled,email){return this.serial(async()=>{if(this.error)fail(503,this.error);if(typeof enabled!=='boolean')fail(400,'사용 여부를 확인하세요.');if(enabled&&!/^[^\s@<>]{1,80}@[^\s@<>.]+(?:\.[^\s@<>.]+)+$/.test(email||''))fail(400,'관리자 연락 이메일을 입력하세요.');if(enabled){this.data.keys||=webpush.generateVAPIDKeys();this.data.subject='mailto:'+email;this.observed=observationKeys(await this.store.read());}this.data.enabled=enabled;if(!enabled)this.data.jobs=[];await this.save();return this.status();});}
 async subscribe(user,sub,routing,prefs,token){return this.serial(async()=>{if(!this.status().enabled)fail(503,'관리자가 서버 모바일 푸시를 먼저 켜야 합니다.');sub=this.validate(sub);prefs=preferences(prefs);if(!has(user,'view')||((prefs.types.waiting.enabled||prefs.types.staff.enabled)&&!has(user,'call'))||((prefs.types.message.enabled||prefs.types.urgent.enabled)&&!has(user,'message')))fail(403,'조회 및 호출 권한을 확인하세요.');const old=this.data.subscriptions.find(s=>s.sub.endpoint===sub.endpoint);if(old&&old.userId!==user.id)fail(409,'다른 계정에 연결된 기기입니다. 기존 계정에서 알림을 해제하세요.');if(!old&&this.data.subscriptions.length>=200)fail(400,'등록 기기 한도입니다. 관리자에게 문의하세요.');const row={id:old?.id||crypto.randomUUID(),userId:user.id,session:tokenId(token),sub:{...sub,routing},prefs,until:this.now()+prefs.hours*3600000,lastResult:old?.lastResult||null,lastTest:old?.lastTest||null,lastTestAt:old?.lastTestAt};this.data.subscriptions=this.data.subscriptions.filter(s=>s.id!==row.id);this.data.subscriptions.push(row);this.data.jobs=this.data.jobs.filter(j=>j.subscriptionId!==row.id);await this.save();return this.publicRow(row);});}
 publicRow(s){return s?{registered:true,active:this.status().enabled&&s.until>this.now(),until:s.until,prefs:{...s.prefs,preview:detailed(s.prefs),types:links.settings(s.prefs)},lastResult:s.lastResult,lastTest:s.lastTest?{requestedAt:s.lastTest.requestedAt,result:s.lastTest.result,openedAt:s.lastTest.openedAt||null}:null}:{registered:false};}
 get(user,endpoint){return this.publicRow(this.data.subscriptions.find(s=>s.userId===user.id&&s.sub.endpoint===endpoint));}
 async remove(user,endpoint){return this.serial(async()=>{const ids=new Set(this.data.subscriptions.filter(s=>s.userId===user.id&&s.sub.endpoint===endpoint).map(s=>s.id));this.data.subscriptions=this.data.subscriptions.filter(s=>!ids.has(s.id));this.data.jobs=this.data.jobs.filter(j=>!ids.has(j.subscriptionId));await this.save();});}
 async logout(token){if(this.error)return;return this.serial(async()=>{const ids=new Set(this.data.subscriptions.filter(s=>s.session===tokenId(token)).map(s=>s.id));if(!ids.size)return;this.data.subscriptions=this.data.subscriptions.filter(s=>!ids.has(s.id));this.data.jobs=this.data.jobs.filter(j=>!ids.has(j.subscriptionId));await this.save();});}
 async route(user,endpoint,routing){return this.serial(async()=>{const s=this.data.subscriptions.find(s=>s.userId===user.id&&s.sub.endpoint===endpoint);if(!s)fail(404,'등록된 기기가 없습니다.');s.sub.routing=routing;await this.save();});}
 profile(user){return Object.hasOwn(this.data.profiles||{},user.id)?this.data.profiles[user.id]:null;}
 async saveProfile(user,input){return this.serial(async()=>{
  if(this.error)fail(503,this.error);
  const profile=normalizeProfile(input,user),state=await this.store.read();
  if(profile.scope==='mine'&&!(state.staff||[]).some(x=>x.active&&x.userId===user.id))fail(400,'관리자에게 직원 계정과 담당자 연결을 요청하세요.');
  this.data.profiles={...this.data.profiles,[user.id]:profile};
  await this.save();return profile;
 });}
 eligible(s,event,state,binding=links.capture(state,event,this.now())){
  const member=this.member(s.userId),user=member&&{...member,id:s.userId};
  if(!binding||!user||!has(user,'view')||s.until<=this.now())return false;
  if(binding.type==='test')return true;
  const profile=this.profile(user),routing=profileRouting(state,user,s,profile);
  const enabled=profile?profile.enabled[binding.type]:links.settings(s.prefs)[binding.type]?.enabled;
  if(!enabled||!onDuty(profile,this.now())||!has(user,links.permissions[binding.type]))return false;
  if(event.escalated&&!this.automationAllowed(s.userId))return false;
  if(event.recipientUserIds?.length&&!event.recipientUserIds.includes(s.userId))return false;
  if(event.kind==='call'){
   const station=profile?.scope==='all'||s.prefs.station===event.station;
   if(!station||event.callRef&&!require('./automation.cjs').pending(state,event.callRef))return false;
   if(profile?.scope!=='mine'||binding.type!=='waiting')return true;
   const staffId=(state.beds||[]).find(b=>b.id===binding.bedId&&b.visitId===binding.visitId)?.staffId||
     (state.queue||[]).find(q=>q.id===binding.queueId)?.staffId;
   return !!staffId&&staffId===routing.staffId;
  }
  if(event.kind==='dock-reminder')return event.recipientUserIds?.includes(s.userId)===true&&!!require('./dock-work.cjs').target(state,event.workKey)&&require('./dock-work.cjs').allowed(user);
  if(binding.type==='urgent')return (profile?.scope==='all'||s.prefs.station===event.station)&&event.actorId!==s.userId;
  if(binding.type==='notice'||binding.type==='message')return event.recipientUserIds?.includes(s.userId)===true;
  const alert=resolveTreatment(state,event)?.routingAlert;
  return !!alert&&(profile?.scope==='all'||profile?.scope==='mine'||s.prefs.station==='frontdesk'||C.bedArea(C.alertBed(state,alert))===s.prefs.station)&&pushAllowed(state,alert,user,{routing});
 }
 record(user,token){
  if(this.error||typeof token!=='string'||!links.tokenFormat.test(token))return null;
  const row=this.data.links?.find(x=>x.id===token&&x.userId===user.id);
  return row&&this.retained(row)?row:null;
 }
 retained(row){return this.now()<(row.binding.at||row.expiresAt)+retention||row.binding.type==='test'&&this.now()<row.expiresAt+86400000;}
 async resolveLink(user,token){
  const row=this.record(user,token);
  if(!row)return {status:'unavailable'};
  const board=await this.store.read(),result=await links.resolve(board,this.inbox,user,row,this.now());
  if(result.status==='active'&&row.event.callRef){
   const info=links.replyContext(board,row);
   if(info&&replyOperations.stations.includes(row.event.station)){
    const {ref,station,sourceStation,callerId,sender,title,body,at}=info;
    const phrases=replyOperations.preferences(board,user,row.event.station);
    result.reply={ref,station,sourceStation,sender:sender||(callerId&&this.memberName(callerId))||null,title,body,at,canReply:this.validReplyRecipient(info,user),phrases:phrases.items,defaultReply:phrases.defaultReply};
   }
  }
  return result;
 }
 validReplyRecipient(info,user){
  if(!info.callerId)return replyOperations.stations.includes(info.sourceStation)&&info.sourceStation!==info.station;
  const recipient=this.member(info.callerId);
  return !!recipient&&has(recipient,'call')&&info.callerId!==user.id;
 }
 async validateReply(board,user,token,text){
  const row=this.record(user,token);
  if(!row||!has(user,'view')||!has(user,'call')||!row.event.callRef)fail(403,'이 알림의 답신 권한이 없습니다.');
  const info=links.replyContext(board,row);
  if(!info)fail(409,'원래 호출이 변경되었습니다.');
  if(!this.validReplyRecipient(info,user))fail(409,'원래 발신 계정 또는 부서로 답신할 수 없습니다.');
  const result=await links.resolve(board,this.inbox,user,row,this.now());
  const retry=info.existing?.text===text&&info.responder===user.id;
  if(result.status!=='active'&&!retry)fail(409,'이미 처리되었거나 만료된 알림입니다.');
  return {...info.ref,station:info.station,replyText:text};
 }
 async markOpened(user,token,result,endpoint){
  if(!['active','completed','expired'].includes(result.status))return;
  return this.serial(async()=>{
   const row=this.record(user,token);if(!row)return;
   let changed=false;
   if(row.binding.type==='test'){
    const sub=this.data.subscriptions.find(s=>s.id===row.subscriptionId&&s.userId===user.id&&s.sub.endpoint===endpoint&&s.lastTest?.id===token);
    if(sub&&result.status==='active'&&!sub.lastTest.openedAt){sub.lastTest.openedAt=this.now();changed=true;}
   }else{
    for(const item of this.data.links)if(item.userId===user.id&&eventKey(item.event)===eventKey(row.event)&&!item.readAt){item.readAt=this.now();changed=true;}
   }
   if(changed)await this.save();
  });
 }
 async history(user,input){
  if(this.error)fail(503,this.error);
  const type=input.type||'all',before=input.before;
  if(typeof type!=='string'||type!=='all'&&!Object.hasOwn(links.types,type)||before&&(!Number.isSafeInteger(before.at)||typeof before.id!=='string'||!links.tokenFormat.test(before.id)))fail(400,'알림 종류 또는 다음 페이지를 확인하세요.');
  const dedup=new Set(),rows=this.data.links.filter(x=>x.userId===user.id&&x.binding.type!=='test'&&this.retained(x)&&
   (type==='all'||x.binding.type===type)&&has(user,links.permissions[x.binding.type])).filter(x=>{
    const key=eventKey(x.event);if(dedup.has(key))return false;dedup.add(key);return true;
   }).sort((a,b)=>b.binding.at-a.binding.at||b.id.localeCompare(a.id)).filter(x=>!before||x.binding.at<before.at||x.binding.at===before.at&&x.id.localeCompare(before.id)<0);
  const board=await this.store.read(),sub=this.data.subscriptions.find(s=>s.userId===user.id&&s.sub.endpoint===input.endpoint);
  const detail=input.mask!==true&&detailed(sub?.prefs);
  const pageRows=rows.slice(0,25);
  const messageIds=pageRows.filter(row=>row.binding.type==='message').map(row=>row.event.id);
  const messages=await this.inbox?.receivedMany?.(user,messageIds);
  const inbox=messages?{received:(_user,id)=>messages.get(id)||null}:this.inbox;
  const page=await Promise.all(pageRows.map(async row=>{
   const result=await links.resolve(board,inbox,user,row,this.now());
   const safe=payload(row.event,board,{},'',row.binding.type);
   const info=result.status==='unavailable'?{}:links.historyContent(board,row,detail);
   return {id:row.id,at:row.binding.at,type:row.binding.type,status:result.status,read:!!row.readAt,delivery:row.delivery||'unknown',title:safe.title,...info};
  }));
  return {rows:page,before:rows.length>25?{at:page.at(-1).at,id:page.at(-1).id}:null};
 }
 async enqueue(event,onlyEndpoint){return this.serial(async()=>{
  if(!this.status().enabled)return;
  const now=this.now(),key=eventKey(event);
  if(this.data.seen.includes(key)||this.data.seen.includes(event.kind+':'+event.id))return;
  const state=await this.store.read(),binding=links.capture(state,event,now);
  if(!binding||!Number.isFinite(binding.at))return;
  this.data.seen.push(key);this.data.seen=this.data.seen.slice(-4096);
  for(const s of this.data.subscriptions){
   if(onlyEndpoint&&s.sub.endpoint!==onlyEndpoint)continue;
   if(!this.eligible(s,event,state,binding))continue;
   if(this.data.jobs.length>=1000)break;
   if(event.kind==='test'){
    if(s.lastTestAt!==undefined&&now-s.lastTestAt<15000)continue;
    s.lastTestAt=now;
   }
   const expiresAt=binding.type==='test'?now+120000:binding.at+links.settings(s.prefs)[binding.type].minutes*60000;
   if(expiresAt<=now)continue;
   const id=crypto.randomUUID();
   if(event.kind==='test')s.lastTest={id,requestedAt:now,result:'queued'};
   this.data.jobs.push({id,subscriptionId:s.id,event,binding,expiresAt,attempts:0,due:now+(event.kind==='test'?5000:0),expires:Math.min(now+120000,expiresAt)});
  }
  await this.save();
 });}
 async scan(){
  if(!this.status().enabled)return;
  const state=await this.store.read(),now=this.now();
  for(const a of state.alerts){
   if(!this.observed.has('treatment:'+a.id)&&!a.ackAt&&now-a.at<120000)await this.enqueue({kind:'treatment',id:a.id});
  }
  for(const t of state.sessions){
   const id=completionId(t);
   if(id&&!this.observed.has('completion:'+id)&&now-t.manualCompletedAt<120000)await this.enqueue({kind:'completion',id,sessionId:t.id});
  }
  this.observed=observationKeys(state);
 }
 async test(user,endpoint){
  const s=this.data.subscriptions.find(s=>s.userId===user.id&&s.sub.endpoint===endpoint);
  if(!s||!this.status().enabled||s.until<=this.now())fail(400,'이 기기의 수신을 먼저 시작하세요.');
  await this.enqueue({kind:'test',id:crypto.randomUUID()},endpoint);
 }
 async tick(){
  if(this.running||this.closed||!this.status().enabled)return;
  this.running=true;
  try{
   await this.scan();
   for(let i=0;i<8;i++){
    const job=await this.serial(async()=>{
     const now=this.now();
     const unexpired=this.data.jobs.filter(j=>j.expires>now);
     if(unexpired.length!==this.data.jobs.length){
      for(const j of this.data.jobs)if(j.expires<=now&&j.event.kind==='test'){
       const sub=this.data.subscriptions.find(s=>s.id===j.subscriptionId&&s.lastTest?.id===j.id);
       if(sub&&sub.lastTest.result==='queued')sub.lastTest.result='not-sent';
      }
      this.data.jobs=unexpired;await this.save();
     }
     const j=this.data.jobs.find(j=>j.due<=now&&!j.inflight);
     if(!j)return null;
     const s=this.data.subscriptions.find(s=>s.id===j.subscriptionId),state=await this.store.read();
     const binding=j.binding||links.capture(state,j.event,now);
     const expiresAt=j.expiresAt||j.expires;
     const member=s&&this.member(s.userId),user=member&&{...member,id:s.userId};
     const record=s&&binding&&user&&{id:j.id,userId:s.userId,event:j.event,binding,expiresAt,routing:profileRouting(state,user,s,this.profile(user)),subscriptionId:s.id};
     // Legacy orphan alerts retain their generic delivery without a resolvable patient link.
     const linked=record&&user&&await links.resolve(state,this.inbox,user,record,now);
     const legacyGeneric=binding?.type==='treatment'&&!binding.sessionId||binding?.type==='staff'&&!j.event.callRef;
     if(!s||!this.eligible(s,j.event,state,binding)||(!legacyGeneric&&linked?.status!=='active')){
      this.data.jobs=this.data.jobs.filter(x=>x.id!==j.id);await this.save();return {skip:true};
     }
     j.attempts++;j.inflight=true;j.due=now+15000;
     const tag=topic(j.event),shown=payload(j.event,state,s.prefs,tag,binding.type);
     const preference=links.settings(s.prefs)[binding.type];
     const {title,body}=shown;
     const content={title,body,tag,link:j.id,expiresAt,occurredAt:binding.at,kind:j.event.kind,
      quiet:!!preference?.quiet,vibrate:!!preference?.vibrate,important:!!preference?.important};
     this.data.links=this.data.links.filter(x=>x.id!==j.id&&this.retained(x)).slice(-19999);
     record.delivery='sending';
     record.readAt=this.data.links.find(x=>x.userId===record.userId&&x.readAt&&eventKey(x.event)===eventKey(record.event))?.readAt;
     this.data.links.push(record);
     await this.save();
     return {j:structuredClone(j),s:structuredClone(s),keys:this.data.keys,subject:this.data.subject,tag,content};

    });
    if(!job)break;
    if(job.skip)continue;
    let result='accepted',retry=false;
    try{
     await this.send(this.validate(job.s.sub),JSON.stringify(job.content),{
      vapidDetails:{subject:job.subject,...job.keys},TTL:Math.max(1,Math.floor((job.j.expires-this.now())/1000)),
      topic:job.tag,urgency:job.content.quiet?'low':job.content.important?'high':'normal',timeout:8000
     });
    }catch(e){
     const code=Number(e.statusCode)||0;
     retry=code===429||[500,502,503,504].includes(code);
     result=[404,410].includes(code)?'expired':code===401||code===403?'auth-error':
      code===0||code===408?'delivery-unknown':'send-error';
    }
    await this.serial(async()=>{
     const s=this.data.subscriptions.find(s=>s.id===job.s.id&&s.session===job.s.session);
     if(s){s.lastResult={status:result,at:this.now()};if(job.j.event.kind==='test'&&s.lastTest?.id===job.j.id)s.lastTest.result=result;}
     if(s&&result==='expired')this.data.subscriptions=this.data.subscriptions.filter(row=>row!==s);
     const delivered=this.data.links.find(r=>r.id===job.j.id);if(delivered)delivered.delivery=result;
     const current=this.data.jobs.find(j=>j.id===job.j.id);
     if(current&&s&&retry&&current.attempts<3)delete current.inflight;
     else this.data.jobs=this.data.jobs.filter(j=>j.id!==job.j.id);
     await this.save();
    });
   }
  }catch{this.error='모바일 푸시 처리에 실패했습니다. 저장 공간·서버 상태를 확인하고 재시작하세요.';}
  finally{this.running=false;}
 }
 async close(){this.closed=true;while(this.running)await new Promise(r=>setTimeout(r,30));await this.chain;}
}
module.exports={MobilePush,preferences};
