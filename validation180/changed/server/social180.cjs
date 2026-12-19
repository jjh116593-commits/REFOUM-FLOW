'use strict';
// Staff-only workspace. Never mix the chat file or this private state into the board snapshot.
const fs=require('node:fs/promises'),path=require('node:path'),crypto=require('node:crypto');
const {unseal}=require('./local-auth.cjs');
const {chatWrite}=require('./signal-team.cjs');
const DAY=86400000;
const today=now=>new Date(now+32400000).toISOString().slice(0,10);
const file=(c,files=false)=>path.join(c.store.dir,files?'staff-social-files-v1.enc':'staff-social-v1.enc');
const fail=(msg,code=400)=>{throw Object.assign(new Error(msg),{status:code})};
function check(ok,msg,code){if(!ok)fail(msg,code)}
function clean(v,max=500){
 const s=typeof v==='string'?v.normalize('NFC').trim():'';
 check(s.length>0&&s.length<=max&&!/[\x00-\x08\x0b-\x1f\x7f]/u.test(s),'내용을 1~'+max+'자로 입력하세요.');
 return s;
}
const choice=(v,valid)=>{check(valid.includes(v),'항목을 다시 선택하세요.');return v};
const num=(v,max,min=0)=>{check(Number.isSafeInteger(v)&&v>=min&&v<=max,'숫자 또는 날짜를 확인하세요.');return v};
function allowed(c,u){return u&&['message','view','call'].every(k=>c.hasPermission(u,k))}
const roster=c=>c.localAuth.listAccounts().filter(u=>u.active&&allowed(c,u));
const blank=()=>({rows:[],ids:[]});
async function load(c,files=false){
 let data;
 try{data=unseal(JSON.parse(await fs.readFile(file(c,files),'utf8')),c.store.key)}
 catch(e){if(e.code==='ENOENT')return blank();fail('직원 라운지 자료를 열지 못했습니다. 관리자 확인이 필요합니다.',503)}
 check(Array.isArray(data?.rows)&&Array.isArray(data.ids),'라운지 자료를 확인하세요.',503);
 return data;
}
function expire(d,now){
 d.rows=d.rows.filter(r=>r.until>now);d.ids=d.ids.filter(r=>r.until>now).slice(-2500);
 return d;
}
const ownKinds=new Set(['note','prefs','reminder','schedule']);
function visible(r,me){
 if(ownKinds.has(r.kind))return r.by===me;
 return r.kind!=='file'||!r.target||r.by===me||r.target===me;
}
function snapshot(c,d,now){
 const me=c.user.id;
 const rows=d.rows.filter(r=>visible(r,me)).map(r=>{
  if(r.kind==='poll'){
   const {votes,...row}=r;
   return {...row,vote:votes.find(v=>v.by===me)?.i,counts:r.choices.map((_,i)=>votes.filter(v=>v.i===i).length)}
  }
  return r;
 });
 return {rows,actor:me,now,owner:c.user.role==='owner',lunch:process.env.REFOUM_LUNCH_DISABLED!=='1',
  people:roster(c).map(u=>({id:u.id,name:u.username})),version:c.RELEASE}
}
function canChange(c,row){check(row&&(c.user.id===row.by||c.user.role==='owner'),'작성자나 관리자만 변경할 수 있습니다.',403)}
function checkVersion(row,b){check(row.rev===b.rev,'동료가 먼저 변경했습니다. 새로고침하세요.',409)}
async function source(c,ref,now){
 const row=(await c.readLiveChat()).find(x=>x.id===ref&&now-x.at<DAY);
 check(row,'최근 24시간 이내의 공용 채팅을 선택하세요.',409);
 return row
}
function send(c,type,data,recipient='',except=''){
 const packet='event: '+type+'\ndata: '+JSON.stringify(data)+'\n\n';
 for(const cl of [...c.clients,...c.chatClients]){
  if(!cl.res.writableEnded&&allowed(c,cl.user)&&(!recipient||cl.user.id===recipient)&&cl.user.id!==except)try{cl.res.write(packet)}catch{}
 }
}
// IDs identify a single submission even if a response is lost. All mutations are serialized.
async function change(c,d,b,now){
 const me=c.user.id,by=me;
 check(typeof b.requestId==='string'&&/^[a-f0-9-]{36}$/i.test(b.requestId),'다시 시도하세요.');
 const prior=d.ids.find(x=>x.id===b.requestId);
 if(prior){check(prior.by===me&&prior.action===b.action,'중복된 요청입니다.',409);return}
 check(!d.rows.some(x=>x.id===b.requestId),'이미 처리한 요청입니다.',409);
 const row=(kind,id=b.id)=>{
  const r=d.rows.find(r=>r.kind===kind&&r.id===id);check(r,'삭제되었거나 만료된 항목입니다.',409);return r;
 };
 const add=(kind,props,until=now+30*DAY)=>{
  check(d.rows.length<4500&&d.rows.filter(x=>x.by===by&&x.kind===kind).length<250,'저장 한도에 도달했습니다. 이전 항목을 정리하세요.',409);
  const r={kind,by,id:b.requestId,at:now,rev:1,until,...props};d.rows.unshift(r);return r
 };
 const discard=fn=>{d.rows=d.rows.filter(r=>!fn(r))};
 const ref=b.ref;
 const validTarget=t=>{check(roster(c).some(u=>u.id===t),'활성 직원 계정을 선택하세요.');return t};
 const due=()=>num(b.due,now+7*DAY,now+1000);
 const lunch=()=>check(process.env.REFOUM_LUNCH_DISABLED!=='1','점심 기능이 꺼져 있습니다.',403);
 switch(b.action){
 case 'task':{
  if(ref)await source(c,ref,now);
  check(!ref||!d.rows.some(r=>r.kind==='task'&&r.ref===ref&&!r.done),'이 채팅에 미완료 요청이 있습니다.',409);
  add('task',{ref:ref||'',text:clean(b.text,300),assignee:validTarget(b.assignee),done:false},Number.MAX_SAFE_INTEGER);break
 }
 case 'taskUpdate':{
  const t=row('task');checkVersion(t,b);
  if(me!==t.assignee)canChange(c,t);
  if(b.assignee)t.assignee=validTarget(b.assignee);
  if(typeof b.done==='boolean'){t.done=b.done;t.until=t.done?now+7*DAY:Number.MAX_SAFE_INTEGER}
  t.rev++;t.changedBy=me;t.changed=now;break
 }
 case 'comment':case 'react':{
  const orig=await source(c,ref,now);
  if(b.action==='comment')add('comment',{ref,text:clean(b.text)},orig.at+DAY);
  else{
   discard(r=>r.kind==='react'&&r.by===by&&r.ref===ref);
   if(b.emoji)add('react',{ref,emoji:choice(b.emoji,['👍','❤️','👏','✅','😊'])},orig.at+DAY)
  }
  break
 }
 case 'post':add('post',{tag:choice(b.tag,['공지','매뉴얼','자유']),text:clean(b.text,1000)});break;
 case 'poll':{
  check(Array.isArray(b.choices)&&b.choices.length>=2&&b.choices.length<=6,'보기 2~6개를 입력하세요.');
  const choices=[...new Set(b.choices.map(s=>clean(s,60)))];
  check(choices.length===b.choices.length,'중복된 보기입니다.');
  add('poll',{text:clean(b.text,160),choices,votes:[]},now+7*DAY);break
 }
 case 'vote':{
  const t=row('poll');t.votes=t.votes.filter(v=>v.by!==by);
  t.votes.push({i:num(b.i,t.choices.length-1),by});break
 }
 case 'status':
  discard(r=>r.kind==='status'&&r.by===by);
  add('status',{text:choice(b.text,['업무 중','치료 중','식사 중','자리 비움'])},now+12*3600000);break;
 case 'prefs':
  discard(r=>r.kind==='prefs'&&r.by===by);
  add('prefs',{muteLive:b.muteLive===true,muteNotes:b.muteNotes===true,muteBoard:b.muteBoard===true},Number.MAX_SAFE_INTEGER);break;
 case 'note':add('note',{text:clean(b.text,1000),due:b.due?due():0});break;
 case 'reminder':{
  const msg=await source(c,ref,now);const t=due();
  check(t<msg.at+DAY,'원문 보관 기간(24시간) 안으로 선택하세요.');
  add('reminder',{ref,due:t,text:msg.text.slice(0,300)},msg.at+DAY);break
 }
 case 'schedule':{
  const t=due();check(d.rows.filter(r=>r.kind==='schedule'&&r.by===by).length<10,'예약은 10건까지 가능합니다.');
  add('schedule',{text:clean(b.text,1000),due:t},t+DAY);break
 }
 case 'meal':{
  lunch();const key=today(now);
  check(!d.rows.some(r=>r.kind==='meal'&&r.day===key),'오늘 주문표가 이미 있습니다.',409);
  check(Array.isArray(b.menu)&&b.menu.length>=1&&b.menu.length<=25,'메뉴를 1~25개 입력하세요.');
  const menu=b.menu.map(x=>({name:clean(x?.name,40),price:num(x?.price,1000000)}));
  check(new Set(menu.map(x=>x.name)).size===menu.length,'메뉴 이름을 구분해 주세요.');
  add('meal',{day:key,menu,title:clean(b.title,60),fee:num(b.fee,100000),orders:[],closed:false},Date.parse(key+'T00:00:00+09:00')+DAY);break
 }
 case 'order':{
  lunch();const t=row('meal');check(!t.closed,'주문이 마감되었습니다.',409);
  t.orders=t.orders.filter(o=>o.by!==by);
  if(b.i!==-1)t.orders.push({by,i:num(b.i,t.menu.length-1),qty:num(b.qty,20,1)});
  t.rev++;break
 }
 case 'close':{
  lunch();const t=row('meal');canChange(c,t);checkVersion(t,b);t.closed=!t.closed;t.rev++;break
 }
 case 'file':{
  const target=b.target==='all'?'':validTarget(b.target);
  const kind=choice(b.mime,['image/png','image/jpeg','application/pdf','text/plain']);
  const name=clean(b.name,96);
  check(!/[\\/:*?"<>|\u202a-\u202e\u2066-\u2069]/u.test(name)&&/\.(png|jpe?g|txt|pdf)$/i.test(name),'지원하지 않는 파일 이름입니다.');
  const buf=typeof b.data==='string'?Buffer.from(b.data,'base64'):Buffer.alloc(0);
  check(buf.length>0&&buf.length<=1048576&&buf.toString('base64')===b.data,'파일을 1MB 이내로 선택하세요.');
  const valid={'image/png':/\.png$/i.test(name)&&buf.subarray(0,8).toString('hex')==='89504e470d0a1a0a',
   'image/jpeg':/\.jpe?g$/i.test(name)&&buf[0]===255&&buf[1]===216&&buf[2]===255,
   'application/pdf':/\.pdf$/i.test(name)&&buf.subarray(0,5).toString()==='%PDF-',
   'text/plain':/\.txt$/i.test(name)&&!buf.includes(0)};
  check(valid[kind],'파일 형식과 확장자를 확인하세요.');
  const f=expire(await load(c,true),now);
  check(f.rows.reduce((n,r)=>n+r.bytes,0)+buf.length<=8388608,'오늘의 첨부 파일 용량이 가득 찼습니다.',409);
  const r=add('file',{name,mime:kind,bytes:buf.length,target},now+DAY);
  f.rows.push({...r,data:b.data});await c.store.atomic(file(c,true),f);break
 }
 case 'delete':{
  const t=d.rows.find(r=>r.id===b.id);
  check(t&&!['order','prefs','meal','task'].includes(t.kind),'삭제할 수 없는 항목입니다.',409);
  check(visible(t,me),'이 항목을 볼 수 없습니다.',403);
  if(ownKinds.has(t.kind))check(t.by===me,'본인의 항목만 삭제할 수 있습니다.',403);
  else canChange(c,t);
  if(t.kind==='file'){
   const f=expire(await load(c,true),now);f.rows=f.rows.filter(r=>r.id!==b.id);await c.store.atomic(file(c,true),f)
  }
  discard(r=>r.id===b.id);break
 }
 default:fail('지원하지 않는 라운지 작업입니다.')
 }
 d.ids.push({id:b.requestId,by,action:b.action,until:now+DAY});
 await c.store.atomic(file(c),d);
 if(!['note','prefs','reminder','schedule','delete'].includes(b.action))send(c,'staff-social',{kind:b.action},b.action==='file'&&b.target!=='all'?b.target:'',me);
}
async function handle(c){
 const {req,res,json,user,secureLocal,maintenance}=c;
 check(secureLocal&&allowed(c,user),'암호화 서버의 직원 채팅 권한이 필요합니다.',403);
 const post=req.method==='POST';check(post||req.method==='GET','잘못된 요청입니다.',405);
 const q=c.url.searchParams;
 if(post){
  check(req.headers['x-care-version']===c.RELEASE,'앱을 새로고침하세요.',426);
  c.limit(req,'social180',60,60000,user)
 }
 const input=post?await c.body(req,1450000):null;
 check((post?input?.actor:q.get('actor'))===user.id,'계정을 다시 확인하세요.',403);
 const get=async()=>{
  const u=c.authorize?await c.authorize(req):user;
  check(u?.id===user.id&&allowed(c,u),'다시 로그인하세요.',403);
  c.user=u;
  const now=Date.now();
  if(!post&&q.has('capture')){
   const state=await c.store.read();
   return {actor:u.id,beds:state.beds.map((b,i)=>({number:Number.isInteger(b.number)?b.number:i+1,busy:!!b.visitId}))}
  }
  if(!post&&q.has('ref')){
   const list=(await c.readLiveChat()).filter(row=>now-row.at<DAY);
   const idx=list.findIndex(row=>row.id===q.get('ref'));
   check(idx>=0,'이 대화는 만료되었습니다.',409);
   return {actor:u.id,original:list[idx],nearby:list.slice(Math.max(0,idx-5),idx+6).map(({id,text,sender,nickname})=>({id,text:text.slice(0,80),sender:nickname||sender}))}
  }
  const d=expire(await load(c),now);
  if(post){
   check(!maintenance.active,'점검 중에는 라운지를 변경할 수 없습니다.',423);
   await change(c,d,input,now)
  }
  if(!post&&q.has('file')){
   const id=q.get('file');
   check(d.rows.some(r=>r.id===id&&r.kind==='file'&&visible(r,u.id)),'첨부가 만료되었습니다.',404);
   const f=expire(await load(c,true),now).rows.find(r=>r.id===id);
   check(f,'첨부를 찾을 수 없습니다.',404);return {actor:u.id,file:f}
  }
  if(!post&&q.has('alerts'))return {actor:u.id,rows:d.rows.filter(x=>x.by===u.id&&
    (x.kind==='prefs'||x.due&&['reminder','note'].includes(x.kind))).map(({id,kind,due,muteLive,muteNotes,muteBoard})=>({id,kind,due,muteLive,muteNotes,muteBoard})),now};
  return snapshot(c,d,now)
 };
 return json(res,200,post?await c.serial(get):await get())
}
// Release a scheduled public message only if the author is still eligible.
// Use the original request ID so retries after an interrupted write cannot send twice.
async function tick(c,now=Date.now(),checkFiles=true){
 if(c.maintenance.active||!c.store.key)return;
 const d=await load(c),len=d.rows.length;
 expire(d,now);let touched=len!==d.rows.length;
 for(const item of d.rows.filter(r=>r.kind==='schedule'&&r.due<=now&&!r.failed).slice(-8).reverse()){
  const sender=roster(c).find(u=>u.id===item.by);
  if(!sender||now-item.due>300000){item.failed=true;touched=true;continue}
  const live=await c.readLiveChat();
  let r;
  try{r=chatWrite({revision:0,signalLiveChat:live},{text:item.text,requestId:item.id},sender,now)}
  catch{item.failed=true;touched=true;continue}
  if(!r.replayed){await c.store.atomic(c.liveChatFile,r.state.signalLiveChat);send(c,'signal-chat',r.message)}
  d.rows=d.rows.filter(t=>t!==item);touched=true
 }
 if(touched)await c.store.atomic(file(c),d);
 if(checkFiles){
  const f=await load(c,true),n=f.rows.length;expire(f,now);
  if(n!==f.rows.length)await c.store.atomic(file(c,true),f)
 }
}
function worker(c){
 let active=false,sequence=0;
 const timer=setInterval(()=>{
  if(active||!c.store.key||c.maintenance.active)return;
  active=true;
  c.serial(()=>tick(c,Date.now(),sequence++%20===0)).catch(()=>console.warn('직원 라운지 예약 처리 상태를 확인하세요.')).finally(()=>{active=false});
 },15000);
 timer.unref?.();return timer
}
module.exports={worker,handle,tick};
