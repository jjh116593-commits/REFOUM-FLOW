'use strict';
const fs=require('node:fs/promises');
const path=require('node:path');
const {randomUUID}=require('node:crypto');
const {directOwner}=require('./work-focus.cjs');
const {unseal}=require('./local-auth.cjs');
const {has}=require('./permissions.cjs');
const {records,stations}=require('./reply-operations.cjs');
const {recoveryEvents}=require('./call-delivery.cjs');
const uuid=x=>typeof x==='string'&&/^[a-f0-9]{8}(-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(x);
const version=x=>typeof x==='string'&&/^\d{1,4}(\.\d{1,4}){2,3}$/.test(x)?x:'';
const build='1.8.0',day=86400000;
const chatUser=u=>u&&u.active!==false&&['view','call','message'].every(k=>has(u,k));
const requireValue=(ok,status,message)=>{if(!ok)throw Object.assign(Error(message),{status});};
const check=ok=>requireValue(ok,400,'입력한 항목을 다시 확인하세요.');
const allow=ok=>requireValue(ok,403,'이 기능을 사용할 권한이 없습니다.');
function text(value,max){
 check(typeof value==='string'&&value.trim().length>0&&value.length<=max);
 return value.trim();
}
function calls(board,user,station,delivery,at){
 delivery.prune(at);
 const pending=new Set(recoveryEvents(board,user,station,at).filter(e=>['desk-call','queue-call'].includes(e.type)).map(e=>e.data.id));
 const rows=[];
 for(const r of records(board,at)){
  if(at-r.at>day)break;
  const incoming=r.to===station;
  if(!incoming&&r.caller!==user.id&&r.from!==station&&user.role!=='owner')continue;
  const seen=r.activity.some(a=>a.side==='call'&&a.read)||!!r.reply;
  const stage=r.completed?3:seen?2:delivery.announced.has(r.id)?1:0;
  const valid=pending.has(r.id);
  const mine=r.activity.find(a=>a.side==='call'&&a.actor.id===user.id);
  rows.push({id:r.id,at:r.at,kind:r.kind,from:r.from,to:r.to,incoming,stage,
   canRead:valid&&incoming&&stage<2,canComplete:stage<3&&(r.caller===user.id||user.role==='owner'||!!mine||r.reply?.actor?.id===user.id),
   reminder:valid&&incoming&&!mine?.closed&&stage<2&&at-r.at>=60000,expired:at-r.at>600000&&stage<2,
   receivedAt:delivery.announced.get(r.id)||null});
  if(rows.length>=100)break;
 }
 return rows;
}
async function openOps({store,auth,delivery,focus,clock=Date.now}){
 const file=path.join(store.dir,'operations-180.enc');
 let data={revision:0,members:{},messages:[],notice:null,update:null},damaged=false;
 try{
  const obj=unseal(JSON.parse(await fs.readFile(file,'utf8')),store.key);
  if(!Number.isSafeInteger(obj?.revision)||!Array.isArray(obj.messages)||!obj.members)throw Error('shape');
  data=obj;
 }catch(e){if(e.code!=='ENOENT'){damaged=true;console.error('운영 설정 읽기 실패 · 원본을 보존합니다.');}}
 const devices=new Map(),claims=new Map();
 const accounts=()=>auth.listAccounts().filter(u=>u.active);
 const allowed=(user,room)=>chatUser(user)&&stations.includes(room)&&(user.role==='owner'||data.members[room]?.includes(user.id));
 function heartbeat(input,user,now){
  check(stations.includes(input.station)&&uuid(input.device));
  for(const [k,v] of devices)if(now-v.at>3600000)devices.delete(k);
  const kind=input.kind==='signal'?'signal':'web',id=input.device+':'+kind;
  if(devices.size>=1000&&!devices.has(id))devices.delete(devices.keys().next().value);
  devices.set(id,{device:input.device.slice(0,8),kind,station:input.station,at:now,account:user.id,version:version(input.version),native:version(input.native)});
 }
 function visibleMessages(room,user,now){
  const rows=data.messages.filter(m=>m.room===room&&now-m.at<7*day&&m.audience.includes(user.id));
  const pin=rows.find(m=>m.pin),recent=rows.slice(-100);
  if(pin&&!recent.includes(pin))recent[0]=pin;
  return recent;
 }
 function listing(room,user,now){
  allow(allowed(user,room));
  return visibleMessages(room,user,now).map(m=>({
   id:m.id,at:m.at,name:m.name,text:m.text,mine:m.sender===user.id,pin:!!m.pin,read:m.read.includes(user.id),
   total:m.audience.length-1,readCount:m.read.length-1,canPin:user.role==='owner'||m.sender===user.id
  }));
 }
 // The secure local Store atomically publishes a new in-memory board on
 // commit. A heartbeat only reads these three collections synchronously.
 // Do not clone patient histories, notes or images for every connected tab.
 async function callRows(user,station,now){
  const board=store.secure&&store.state?store.state:await store.read();
  const {queue,deskCallStatuses,replyOperations}=board;
  return calls({queue,deskCallStatuses,replyOperations},user,station,delivery,now);
 }
 async function run(req,user,input){
  allow(has(user,'view'));
  const admin=directOwner(req,user),now=clock();
  check(input&&typeof input==='object');
  const {op,room}=input;
  if(op==='pulse'){
   heartbeat(input,user,now);
   const active=[...devices.values()].filter(x=>now-x.at<=45000);
   const rooms=stations.filter(r=>allowed(user,r)).map(r=>({id:r,unread:visibleMessages(r,user,now).filter(m=>!m.read.includes(user.id)).length}));
   const result={build,at:now,id:user.id,admin,rooms,notice:data.notice?.until>now?data.notice:null,
    update:data.update?.until>now?data.update:null,stations:Object.fromEntries(stations.map(st=>[st,new Set(active.filter(d=>d.station===st).map(d=>d.device)).size])),
    calls:has(user,'call')?await callRows(user,input.station,now):[],damaged};
   return result;
  }
  if(op==='claim'){
   allow(has(user,'call'));check(stations.includes(input.station)&&typeof input.id==='string');
   const row=(await callRows(user,input.station,now)).find(x=>x.id===input.id);
   for(const [key,expiry] of claims)if(expiry<now)claims.delete(key);
   const key=JSON.stringify([user.id,input.station,input.id]);
   if(!row?.reminder||claims.has(key))return {show:false};
   claims.set(key,now+600000);
   return {show:true};
  }
  if(op==='admin'){
   allow(admin);
   const users=accounts();
   return {build,revision:data.revision,at:now,uptime:Math.floor(process.uptime()),focus:focus.view(req,user),
    backup:store.lastBackupAt||null,backupError:!!store.lastBackupError,damaged,notice:data.notice,update:data.update,
    devices:[...devices.values()].filter(d=>now-d.at<=3600000).map(d=>({...d,name:users.find(u=>u.id===d.account)?.username||'로그아웃',online:now-d.at<=45000})),
    users:users.map(u=>({...u,canChat:!!chatUser(u),rooms:stations.filter(r=>allowed(u,r))}))};
  }
  if(op==='messages')return {messages:listing(room,user,now)};
  requireValue(!damaged,503,'운영 정보를 읽을 수 없어 원본 파일을 보존하고 있습니다.');
  const next={...data,members:{...data.members},messages:data.messages.filter(m=>now-m.at<7*day)};
  if(['member','announce','update','clear'].includes(op)){
   allow(admin);
   requireValue(input.revision===data.revision,409,'다른 창에서 변경했습니다. 관리 화면을 다시 여세요.');
   next.revision++;
   if(op==='member'){
    const account=accounts().find(x=>x.id===input.id);
    check(chatUser(account)&&account.role!=='owner'&&Array.isArray(input.rooms)&&input.rooms.every(r=>stations.includes(r)));
    for(const r of stations){
     const ids=new Set(data.members[r]||[]);
     if(input.rooms.includes(r))ids.add(input.id);else ids.delete(input.id);
     next.members[r]=Array.from(ids);
    }
   }else if(op==='announce')next.notice={id:randomUUID(),at:now,until:now+day,text:text(input.text,350)};
   else if(op==='update')next.update={id:randomUUID(),at:now,until:now+day,build};
   else {check(['notice','update'].includes(input.target));next[input.target]=null;}
  }else{
   allow(allowed(user,room));
   if(op==='message'){
    check(uuid(input.id));
    const body=text(input.text,600);
    const prior=next.messages.find(m=>m.id===input.id);
    if(prior){
     requireValue(prior.sender===user.id&&prior.room===room&&prior.text===body,409,'같은 요청 번호가 이미 사용됐습니다.');
     return {ok:true,replayed:true};
    }
    const audience=accounts().filter(x=>allowed(x,room)).map(x=>x.id);
    check(audience.includes(user.id));
    next.messages.push({id:input.id,at:now,room,text:body,sender:user.id,name:user.nickname||user.username,audience,read:[user.id]});
    next.messages=next.messages.slice(-1200);
   }else if(op==='read'){
    check(Array.isArray(input.ids)&&input.ids.length<=100&&input.ids.every(uuid));
    const ids=new Set(input.ids);let changed=false;
    next.messages=next.messages.map(m=>{
     if(m.room!==room||!ids.has(m.id)||!m.audience.includes(user.id)||m.read.includes(user.id))return m;
     changed=true;return {...m,read:[...m.read,user.id]};
    });
    if(!changed)return {ok:true};
   }else if(op==='pin'){
    const target=next.messages.find(m=>m.id===input.id&&m.room===room&&m.audience.includes(user.id));
    allow(target&&(user.role==='owner'||target.sender===user.id));check(typeof input.pin==='boolean');
    next.messages=next.messages.map(m=>m.room===room&&(m===target||input.pin&&m.pin)?{...m,pin:m===target&&input.pin}:m);
   }else check(false);
  }
  await store.atomic(file,next);data=next;
  return {ok:true,revision:data.revision};
 }
 return {run,logout(id){for(const [k,d] of devices)if(d.account===id)devices.delete(k);}};
}
module.exports={openOps,calls,build};
