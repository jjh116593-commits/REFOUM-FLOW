'use strict';
const fs=require('node:fs/promises'),path=require('node:path'),{randomUUID}=require('node:crypto');
const {seal,unseal}=require('./local-auth.cjs'),{atomicWrite}=require('./durable-io.cjs'),{has}=require('./permissions.cjs');
const fail=(status,message)=>{throw Object.assign(Error(message),{status});};
const clean=value=>typeof value==='string'?value.normalize('NFC').replace(/[\p{Cc}\p{Cf}\p{Zl}\p{Zp}]/gu,' ').replace(/\s+/g,' ').trim():'';
const queueKey=q=>'q:'+q.id+':'+(q.nameChanges?.at(-1)?.at||0);
const allowed=user=>['view','call'].every(p=>has(user,p));
function index(state){
 const queueByVisit=new Map(state.queue.filter(q=>q.visitId&&q.status==='admitted').map(q=>[q.visitId,q]));
 const activeVisits=new Map(state.visits.filter(v=>!v.dischargedAt).map(v=>[v.id,v]));
 const beds=new Map(),queues=new Map(),people=new Map();
 const add=(kind,row,key,staffIds,aliases=[])=>{
  const item={kind,id:row.id,visit:row.visitId||'',key,staffIds:[...new Set(staffIds.filter(Boolean))],row,aliases};
  (kind==='bed'?beds:queues).set(row.id,item);
  if(key){people.set(key,item);for(const alias of aliases)people.set(alias,item);}
 };
 const assigned=new Map();
 for(const t of state.sessions)if(t.staffId&&!['removed','cancelled','stopped','completed','checked'].includes(t.status)){
  if(!assigned.has(t.visitId))assigned.set(t.visitId,new Set());
  assigned.get(t.visitId).add(t.staffId);
 }
 const appointments=new Map((state.appointments||[]).map(a=>[a.id,a]));
 for(const q of state.queue)if(q.status==='waiting'){
  const a=appointments.get(q.appointmentId);
  add('queue',q,q.identityStatus==='unresolved'?'':queueKey(q),[q.staffId,a?.staffId||a?.bookingStaffId]);
 }
 for(const b of state.beds){
  const v=activeVisits.get(b.visitId),q=queueByVisit.get(b.visitId);
  const key=v?(q?queueKey(q):'v:'+v.id):'';
  add('bed',b,key,v?[v.staffId||b.staffId,...(assigned.get(v.id)||[])]:[],v&&q?['v:'+v.id]:[]);
 }
 return {beds,queues,people};
}
function target(state,key){
 const item=index(state).people.get(key);
 if(!item)return null;
 if(item.kind==='queue')return {kind:'dock-queue',queueId:item.id};
 return {kind:'bed',bedId:item.id,visitId:item.visit,patientId:item.row.patientId};
}
function active(ref,kind,id){return (kind==='bed'?ref.beds:ref.queues).get(id);}
function version(target,revision){return {kind:target.kind,id:target.id,visit:target.visit,key:target.key,revision};}
class DockWork{
 constructor({store,member,notify,now=Date.now}){
  Object.assign(this,{store,member,notify,now});
  this.file=path.join(store.dir,'dock-work.enc');this.data={version:1,serial:0,memos:{},users:{}};this.chain=Promise.resolve();this.error=false;
 }
 async init(){try{
  const data=unseal(JSON.parse(await fs.readFile(this.file,'utf8')),this.store.key);
  if(data.version!==1||!Number.isSafeInteger(data.serial)||!data.memos||!data.users)throw Error('format');
  this.data=data;
 }catch(e){if(e.code!=='ENOENT')this.error=true;}}
 run(fn){const task=this.chain.then(fn);this.chain=task.catch(()=>{});return task;}
 async save(data){data.serial++;await atomicWrite(this.file,JSON.stringify(seal(data,this.store.key)));this.data=data;}
 close(){return this.chain;}
 profile(user,data=this.data){return data.users[user.id]||{mine:false,pins:[],tracked:'',reminders:[]};}
 enabled(user){return !this.error&&allowed(user);}
 decorate(board,state,user,ref=index(state)){
  if(!this.enabled(user))return {enabled:false};
  const profile=this.profile(user),staff=new Set((state.staff||[]).filter(x=>x.active&&x.userId===user.id).map(x=>x.id));
  const pinSet=new Set(profile.pins),slots=new Map();
  for(const [kind,rows] of [['bed',board.beds||[]],['queue',board.queues||board.quick?.queues||[]]])for(const row of rows){
   const item=active(ref,kind,row.id);
   if(!item)continue;
   const memo=item.key&&(this.data.memos[item.key]||item.aliases.map(x=>this.data.memos[x]).find(Boolean));
   const bedPin=kind==='bed'&&pinSet.has('b:'+item.id),patientPin=!!item.key&&pinSet.has(item.key);
   Object.assign(row,{workKey:item.key,workMine:item.staffIds.some(id=>staff.has(id)),workTracked:!!item.key&&profile.tracked===item.key,workPinned:patientPin,workBedPinned:bedPin,workMemo:memo?.text||''});
   if(patientPin)slots.set(item.key,{kind,id:item.id,visit:item.visit,name:row.name||'',label:row.label||'입실 대기',patient:true});
   if(bedPin)slots.set('b:'+item.id,{kind,id:item.id,visit:item.visit,label:row.label||'베드',patient:false});
  }
  return {enabled:true,serial:this.data.serial,mine:profile.mine,linked:staff.size>0,canEdit:has(user,'edit'),copyAllowed:has(user,'edit')&&process.env.DOCK_WORK_COPY!=='off'&&state.settings?.dockWorkCopy!==false,
   pins:profile.pins.map(id=>slots.get(id)).filter(Boolean),due:profile.reminders.filter(r=>r.status==='delivered'&&ref.people.has(r.key)&&this.now()-r.at<7200000).map(r=>({id:r.id,at:r.at,key:r.key}))};
 }
 read(state,user,input,project){
  const ref=index(state),item=active(ref,input.kind,input.id);
  if(!item)fail(409,'현재 현황에서 대상이 이동하거나 종료되었습니다.');
  const previous=input.kind==='bed'&&item.visit!==(input.visit||'')||input.key!==undefined&&item.key!==input.key;
  if(previous)return {...version(item,state.revision),conflict:true};
  const board=project(item),field=input.kind==='bed'?'beds':'queues';
  const {chart,body,patientId,...row}=board[field].find(r=>r.id===item.id);
  const profile=this.decorate({[field]:[row]},state,user,ref);
  const memo=this.data.memos[item.key]||item.aliases.map(x=>this.data.memos[x]).find(Boolean);
  const reminder=this.profile(user).reminders.find(r=>r.key===item.key&&r.status==='scheduled');
  const legacy=require('./signal-team.cjs').dockDetail(state,{kind:item.kind,id:item.id,visit:item.visit});
  return {...version(item,state.revision),workSerial:this.data.serial,serverAt:this.now(),conflict:false,row,profile,legacyNote:legacy.note,
   memo:memo||{text:'',at:0,by:'',stamp:0},reminder:reminder?{id:reminder.id,at:reminder.at}:null};
 }
 write(readState,user,input){
  return this.run(async()=>{
   if(!this.enabled(user))fail(403,'간편 업무 사용 권한 또는 저장 상태를 확인하세요.');
   const state=await readState(),ref=index(state),data=structuredClone(this.data);
   const profile=data.users[user.id]??={mine:false,pins:[],tracked:'',reminders:[]};
   const now=this.now();
   profile.pins=profile.pins.filter(key=>key.startsWith('b:')?ref.beds.has(key.slice(2)):ref.people.has(key));
   if(!ref.people.has(profile.tracked))profile.tracked='';
   profile.reminders=profile.reminders.filter(r=>r.status==='scheduled'?ref.people.has(r.key):now-r.at<7200000);
   if(input.op==='mine'){if(typeof input.value!=='boolean')fail(400,'표시 범위를 확인하세요.');profile.mine=input.value;}
   else if(input.op==='dismiss'){const r=profile.reminders.find(r=>r.id===input.reminderId&&r.status==='delivered');if(r)r.status='dismissed';}
   else {
    const item=active(ref,input.kind,input.id);
    if(!item||item.visit!==(input.visit||'')||item.key!==input.key)fail(409,'다른 곳에서 환자 상태가 변경되었습니다. 다시 확인하세요.');
    const key=input.op==='pin-bed'&&item.kind==='bed'?'b:'+item.id:item.key;
    if(!key)fail(409,'현재 환자 연결을 확인할 수 없습니다.');
    switch(input.op){
     case 'pin-bed':case 'pin':
      if(typeof input.value!=='boolean')fail(400,'고정 상태를 확인하세요.');
      if(input.value&&!profile.pins.includes(key)){if(profile.pins.length>=8)fail(400,'최대 8개까지 고정할 수 있습니다.');profile.pins.push(key);}
      if(!input.value)profile.pins=profile.pins.filter(id=>id!==key);
      break;
     case 'track':if(typeof input.value!=='boolean')fail(400,'추적 상태를 확인하세요.');if(input.value)profile.tracked=key;else if(profile.tracked===key)profile.tracked='';break;
     case 'memo':{
      if(!has(user,'edit'))fail(403,'업무 메모 수정 권한이 필요합니다.');
      const old=data.memos[key]||item.aliases.map(x=>data.memos[x]).find(Boolean);
      if((old?.stamp||0)!==input.stamp)fail(409,'다른 직원이 메모를 수정했습니다. 작성 내용은 유지됩니다.');
      if(typeof input.text!=='string'||input.text.length>200)fail(400,'업무 메모는 200자 이내입니다.');
      const text=clean(input.text);
      data.memos[key]={text,at:now,by:user.nickname||user.username||'직원',stamp:data.serial+1};break;
     }
     case 'reminder':{
      const old=profile.reminders.find(r=>r.key===key&&r.status==='scheduled');
      if((old?.id||'')!==(input.reminderId||''))fail(409,'알림 예약이 변경되었습니다.');
      if(input.minutes===0){if(old)old.status='cancelled';break;}
      if(!Number.isInteger(input.minutes)||input.minutes<1||input.minutes>1440)fail(400,'1~1440분을 입력하세요.');
      if(!old&&profile.reminders.filter(r=>r.status==='scheduled').length>=30)fail(400,'예약은 30건까지 가능합니다.');
      if(old)old.status='cancelled';
      profile.reminders.push({key,id:randomUUID(),at:now+input.minutes*60000,status:'scheduled'});break;
     }
     default:fail(400,'지원하지 않는 간편 업무 작업입니다.');
    }
   }
   await this.save(data);return {ok:true,serial:data.serial};
  });
 }
 tick(){return this.run(async()=>{
  if(this.error||!Object.values(this.data.users).some(p=>p.pins.length||p.tracked||p.reminders.length))return;
  const state=await this.store.read(),ref=index(state),data=structuredClone(this.data),now=this.now();
  let changed=false;
  for(const [id,p] of Object.entries(data.users)){
   const member=this.member(id),canAccess=!!member&&allowed(member);
   const pins=canAccess?p.pins.filter(key=>key.startsWith('b:')?ref.beds.has(key.slice(2)):ref.people.has(key)):[];
   if(pins.length!==p.pins.length){p.pins=pins;changed=true;}
   if(p.tracked&&(!canAccess||!ref.people.has(p.tracked))){p.tracked='';changed=true;}
   const fresh=p.reminders.filter(r=>now-r.at<7200000||r.status==='scheduled'||r.status==='outbox');
   if(fresh.length!==p.reminders.length){p.reminders=fresh;changed=true;}
   for(const r of p.reminders){
   if(!['scheduled','outbox'].includes(r.status))continue;
   if(!canAccess||!ref.people.has(r.key)||now-r.at>=7200000){r.status='cancelled';changed=true;continue;}
   if(r.status==='scheduled'&&now>=r.at){r.status='outbox';changed=true;}
   }
  }
  if(changed)await this.save(data);
  for(const [id,p] of Object.entries(this.data.users))for(const r of p.reminders.filter(x=>x.status==='outbox')){
   const latest=await this.store.read(),member=this.member(id);
   const valid=!!member&&allowed(member)&&!!target(latest,r.key);
   if(valid)await this.notify({kind:'dock-reminder',id:r.id,workKey:r.key,at:r.at,recipientUserIds:[id]});
   const next=structuredClone(this.data);next.users[id].reminders.find(x=>x.id===r.id).status=valid?'delivered':'cancelled';await this.save(next);
  }
 });}
}
module.exports={DockWork,index,target,allowed};
