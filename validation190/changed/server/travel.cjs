'use strict';
// Travel rules are independent of the UI, clinical data and transport.
const crypto = require('node:crypto');
const fs = require('node:fs/promises');
const path = require('node:path');
const {atomicWrite} = require('./durable-io.cjs');
const {seal,unseal} = require('./local-auth.cjs');
const modes = [
 {tiles:20, seconds:12, rounds:[12,8,6]},
 {tiles:20, seconds:15, rounds:[15,10,8]},
 {tiles:28, seconds:20, rounds:[30,20,15]},
 {tiles:32, seconds:25, rounds:[36,24,18]}
];
const stories=['공항의 여행 안내소에서','여권에 도장을 찍다가','기차역 매표소에서','은하 연구소에서','구름성 광장에서','산호 우체국에서'];
const arrivals=['공항','공항','기차역','우주항','선착장','항구'];
const compensation=[[69,44,28],[80,60,50],[64,47,48],[58,40,46]];
const events=['여행 지원금','무료 건설','여행권 한 장','간식 구입','자리 교환','한 걸음 더','다시 굴리기'];
const fail=(status,message)=>{throw Object.assign(new Error(message),{status});};
const valid=(ok,msg='지금 할 수 없는 선택입니다.')=>{if(!ok)fail(409,msg);};
const random=n=>crypto.randomInt(n);
const humans=r=>r.seats.filter(s=>!s.ai&&!s.left);
const seat=(r,id)=>humans(r).find(s=>s.id===id);
const live=r=>r.phase==='play';
const current=r=>r.seats[r.turn];
const pending=r=>r.step==='buy'||r.step==='build'||r.step==='toll';
function log(r,text){r.log.unshift(text);r.log.length=Math.min(24,r.log.length);}
function costs(r,level){
 const long=r.mode>=2;
 return {cost:(long?[200,60,80,120]:[200,100])[level]||0,
  rent:(long?[0,80,110,150,200]:[0,80,160])[level]||0};
}
function score(r,s){
 let invested=0,groups=0,n=0;
 for(const tile of r.tiles){
  if(tile.kind!=='land')continue;
  if(tile.owner===s.no){invested+=tile.paid;n++;}
  if(tile.end){if(n===4)groups++;n=0;}
 }
 const bonus=r.mode>=2?Math.min(groups*80,240):0;
 return {invested,groups,bonus,total:s.cash+invested+bonus};
}
function finish(r,now){
 r.phase='over';r.step='done';r.vote=null;r.ended=now;
 const remaining=r.seats.filter(s=>!s.left);
 for(const s of remaining)Object.assign(s,score(r,s));
 for(const s of remaining)s.rank=1+remaining.filter(o=>o.total>s.total).length;
 log(r,'여행을 마쳤어요.');
}
function stage(r,name,now){
 r.step=name;
 const timed=name==='roll'?now+4000:r.deadline;
 r.due=Math.min(r.deadline,current(r).ai?now+(name==='roll'?700:880):timed);
}
function beginTurn(r,now){
 r.deadline=now+modes[r.mode].seconds*1000;
 r.dice=null;r.card=null;r.offer=null;r.last=null;
 stage(r,'roll',now);
}
function start(r,now,rnd=random){
 const m=modes[r.mode],n=r.seats.length;
 for(let i=n-1;i;i--){const j=rnd(i+1);[r.seats[j],r.seats[i]]=[r.seats[i],r.seats[j]];}
 r.seats.forEach((s,i)=>Object.assign(s,{no:i,cash:800+i*compensation[r.mode][n-2],pos:0,tickets:1,ready:false}));
 let k=0;
 r.tiles=Array.from({length:m.tiles},(_,i)=>i%(m.tiles/4)===0?
  {kind:i===0?'start':i===m.tiles/2?'air':'mail'}:
  {kind:'land',place:k++,end:k%4===0,paid:0,owner:-1,level:0});
 Object.assign(r,{phase:'play',turn:0,round:1,rounds:m.rounds[n-2],vote:null,code:'',started:now,runRev:(r.rev??0)+1});
 log(r,'첫 번째 여행을 시작합니다.');beginTurn(r,now);
}
function next(r,now){
 do{
  r.turn=(r.turn+1)%r.seats.length;
  if(!r.turn&&++r.round>r.rounds){r.round=r.rounds;finish(r,now);return;}
 }while(current(r).left);
 beginTurn(r,now);
}
function move(r,s,steps){
 const distance=s.pos+steps;
 if(distance>=r.tiles.length){s.cash+=100;log(r,s.name+' · 출발 통과 +100');}
 s.pos=distance%r.tiles.length;
}
function arrivalBonus(r,s){
 s.cash+=100;log(r,s.name+' · '+arrivals[r.map]+' 보너스 +100');
}
function land(r,now){
 const s=current(r),tile=r.tiles[s.pos];
 const {cost,rent}=costs(r,tile.level);
 const type=tile.owner<0?'buy':tile.owner===r.turn?'build':'toll';
 r.offer={type,cost,rent,nextRent:costs(r,tile.level+1).rent,owner:tile.owner};
 if(type==='toll'||cost&&s.cash>=cost)stage(r,type,now);
 else{log(r,s.name+(cost?' · 구매 잔액 부족':' · 건설 완료 지역'));stage(r,'settled',now);r.due=Math.min(r.deadline,now+1000);}
}
function dice(rnd){return [1+rnd(6),1+rnd(6)];}
function roll(r,now,rnd=random){
 const s=current(r);r.dice=dice(rnd);const hops=r.dice[0]+r.dice[1];
 move(r,s,hops);log(r,s.name+' · '+hops+'칸 이동');
 const tile=r.tiles[s.pos];
 if(tile.kind==='land')return land(r,now);
 if(tile.kind==='air')arrivalBonus(r,s);
 if(tile.kind==='mail'){
  const n=rnd(events.length);
  const eligible=r.seats.filter(o=>o!==s&&!o.left);
  const own=r.tiles.filter(t=>t.owner===r.turn&&costs(r,t.level).cost);
  const shift=n===5?1+rnd(3):n===6?dice(rnd):null;
  r.card={n,label:events[n],shift,target:n===4?eligible[rnd(eligible.length)].no:n===1&&own.length?r.tiles.indexOf(own[rnd(own.length)]):-1};
  r.card.story=stories[r.map];
  if(n===1&&!own.length||n===2&&s.tickets>=2)r.card.label+=' 대신 지원금 +60';
  if(n===3)r.card.label+=' −'+Math.min(40,s.cash);
  if(n===0)r.card.label+=' +60';
  if(n===5||n===6)r.card.label+=' · '+(n===5?shift:shift.join(' + '))+'칸';
  stage(r,'card',now);
  r.due=Math.min(r.due,now+3000);
  return;
 }
 stage(r,'settled',now);r.due=Math.min(r.deadline,now+1150);
}
function resolveCard(r,now){
 const s=current(r),c=r.card;
 let text=events[c.n];
 if(c.n===1&&c.target>=0)r.tiles[c.target].level++;
 else if(c.n===2&&s.tickets<2)s.tickets++;
 else if(c.n===3){const loss=Math.min(s.cash,40);s.cash-=loss;text+=' −'+loss;}
 else if(c.n===4&&!r.seats[c.target].left){
  const other=r.seats[c.target];[s.pos,other.pos]=[other.pos,s.pos];text+=' · '+other.name;
 }
 else if(c.n===5||c.n===6){
  const hops=c.n===5?c.shift:c.shift[0]+c.shift[1];
  move(r,s,hops);text+=' · '+hops+'칸';
 }else{s.cash+=60;text=c.n===0?'여행 지원금 +60':'대체 지원금 +60';}
 log(r,s.name+' · '+(c.story||'엽서')+' '+text);
 // A bonus move has the same landing effects, except for chaining postcards.
 // Even a delayed sweep must settle a mandatory toll exactly once.
 if(c.n>=5){
  const tile=r.tiles[s.pos];
  if(tile.kind==='air')arrivalBonus(r,s);
  if(tile.kind==='land'){
   land(r,now);
   if(now<r.deadline)return;
   if(pending(r))return decide(r,r.step==='toll'?'pay':'pass',now);
  }
 }
 next(r,now);
}
function decide(r,action,now){
 const s=current(r),t=r.tiles[s.pos],o=r.offer;
 if(r.step==='toll'){
  valid(action==='pay'||action==='ticket'&&s.tickets>0);
  if(action==='ticket'){s.tickets--;move(r,s,1);log(r,s.name+' · 여행권 사용');}
  else{
   const paid=Math.min(s.cash,o.rent);
   s.cash-=paid;r.seats[t.owner].cash+=paid;
   log(r,s.name+' → '+r.seats[t.owner].name+' · 통행료 '+paid);
  }
 }else{
  valid(['buy','build'].includes(r.step)&&(action==='pass'||action===r.step&&o.cost>0&&s.cash>=o.cost));
  if(action!=='pass'){
   s.cash-=o.cost;t.paid+=o.cost;t.owner=s.no;t.level++;
   log(r,s.name+(action==='buy'?' · 구입 ':' · 건설 ')+o.cost);
  }
 }
 next(r,now);
}
function computer(r,rnd=random){
 const s=current(r),a=r.offer,skill=s.ai-1;
 if(r.step==='toll')return s.tickets&&(skill===0?rnd(2):skill===1||s.tickets===2||a.rent>=110||r.round>=r.rounds-2||s.cash<200)?'ticket':'pay';
 if(skill===0&&rnd(3)===0)return 'pass';
 if(skill===2&&r.round+2<r.rounds&&s.cash-a.cost<80&&r.step==='build')return 'pass';
 return r.step;
}
function advance(r,now,rnd=random){
 if(r.step==='roll')return roll(r,now,rnd);
 if(r.step==='card')return resolveCard(r,now);
 if(r.step==='settled')return next(r,now);
 if(pending(r))decide(r,current(r).ai?computer(r,rnd):r.step==='toll'?'pay':'pass',now);
}
function pause(r,now,reason){
 if(r.phase!=='countdown'){
  r.remain=Math.max(0,r.deadline-now);r.delay=Math.max(0,r.due-now);
 }
 r.phase='paused';r.vote=null;r.reason=reason;
 for(const s of r.seats){s.ready=false;s.readyRev=r.rev+1;}
 log(r,reason);
}
function readyToResume(r,now){
 if(humans(r).length&&humans(r).every(s=>s.ready)){
  r.phase='countdown';r.due=now+3000;r.runRev=r.rev+1;
 }
}
function resume(r,now){
 r.phase='play';r.deadline=now+r.remain;r.due=now+r.delay;log(r,'여행을 이어갑니다.');
}
function quit(r,s,delegate,now){
 const idx=r.seats.indexOf(s);
 if(r.phase==='lobby')r.seats.splice(idx,1);
 else if(delegate){
  s.ai=2;s.name='AI '+(idx+1);s.id='delegate-'+idx;s.ready=false;
 }else{
  s.left=true;s.ready=false;
  for(const t of r.tiles)if(t.owner===idx)Object.assign(t,{owner:-1,level:0,paid:0});
 }
 r.vote=null;
 const people=humans(r);
 if(r.host===s.id||!seat(r,r.host))r.host=people[0]?.id;
 if(!people.length){r.phase='closed';return;}
 if(r.phase==='lobby'){
  // The host has a start button in place of the ready toggle.
  seat(r,r.host).ready=true;
  return;
 }
 if(r.seats.filter(p=>!p.left).length===1){finish(r,now);return;}
 const frozen=r.phase!=='play';
 if(frozen)resume(r,now);
 if(!delegate){
  if(r.turn===idx)next(r,now);
  else if(r.step==='toll'&&r.offer.owner===idx)land(r,now);
 }else if(r.turn===idx)r.due=Math.min(r.deadline,now+700);
 if(frozen&&live(r))pause(r,now,'참가자 변경 · 다시 준비해 주세요.');
}


// Every mutation runs in the same queue, including deadlines and disconnects.
// Only publish a new revision after durable replacement of the encrypted file.
function createTravel({dir,key,notify=()=>{},online=()=>[],clock=Date.now,rnd=random,uid=crypto.randomUUID}){
 const filename=path.join(dir,'staff-travel-v1.enc');
 let db,sequence=Promise.resolve(),timer;
 const queue=fn=>{const p=sequence.then(fn);sequence=p.catch(()=>{});return p;};
 const active=(state,id)=>state.rooms.find(r=>seat(r,id)&&r.phase!=='over');
 const emit=ids=>{try{notify([...new Set(ids)]);}catch{}};
 const authIds=r=>[...humans(r).map(s=>s.id),...r.invites.map(x=>x.id)];
 async function persist(state){
  await atomicWrite(filename,JSON.stringify(seal(state,key)));
  db=state;
 }
 async function load(){
  if(db)return;
  let data;
  try{data=unseal(JSON.parse(await fs.readFile(filename,'utf8')),key);}
  catch(e){if(e.code==='ENOENT'){db={version:1,rooms:[],scores:[],requests:[],preferences:[]};return;}throw e;}
  if(data.version!==1||!Array.isArray(data.rooms))throw Error('Unsupported travel data');
  let changed=false;
  for(const room of data.rooms){
   const host=seat(room,room.host);
   if(room.phase==='lobby'&&host&&!host.ready){
    host.ready=true;room.rev++;changed=true;
   }else if(live(room)||room.phase==='countdown'){
    pause(room,room.saved,'서버 재시작 · 이어하기');room.rev++;changed=true;
   }else if(room.phase==='paused'&&humans(room).some(s=>s.ready)){
    for(const s of humans(room)){s.ready=false;s.readyRev=room.rev+1;}
    room.rev++;changed=true;
   }
  }
  if(changed)await persist(data);else db=data;
 }
 function bump(state,r,now){
  r.rev++;r.saved=now;
  if(r.phase==='over'&&!r.recorded){
   r.recorded=true;
   for(const s of humans(r)){
    let entry=state.scores.find(t=>t.id===s.id);
    if(!entry){entry={id:s.id,finished:0,wins:0,best:[0,0,0,0]};state.scores.push(entry);}
    entry.finished++;if(s.rank===1)entry.wins++;
    entry.best[r.mode]=Math.max(entry.best[r.mode],s.total);
   }
  }
 }
 const connected=()=>new Set(online());
 function wantsTick(r,now,ids){
  if(r.phase==='lobby')return r.invites.some(i=>now>=i.until);
  if(!live(r)&&r.phase!=='countdown')return false;
  return r.due<=now||r.vote?.until<=now||(!humans(r).some(s=>ids.has(s.id))&&now>=r.saved+1800);
 }
 function schedule(){
  clearTimeout(timer);
  if(!db?.rooms.some(r=>live(r)||r.phase==='countdown'||r.invites.length))return;
  timer=setTimeout(()=>queue(sweep).catch(()=>{timer=setTimeout(schedule,2000);timer.unref();}),250);
  timer.unref();
 }
 async function sweep(){
  await load();const now=clock(),ids=connected();
  const list=db.rooms.filter(r=>wantsTick(r,now,ids));
  if(!list.length){schedule();return;}
  const state=structuredClone(db),changed=[];
  for(const item of list){
   const r=state.rooms.find(x=>x.id===item.id);
   changed.push(...authIds(r));
   if(r.phase==='lobby')r.invites=r.invites.filter(i=>i.until>now);
   else if(!humans(r).some(s=>ids.has(s.id)))pause(r,Math.min(now,r.due),'모두 연결 해제 · 자동 저장');
   else{
    if(r.vote?.until<=now){r.vote=null;log(r,'정지 요청 만료');}
    if(r.phase==='countdown'&&r.due<=now)resume(r,now);
    else if(live(r)&&r.due<=now)advance(r,now,rnd);
   }
   bump(state,r,now);
  }
  await persist(state);schedule();emit(changed);
 }
 function view(id){
  const now=clock(),ids=connected();
  const own=active(db,id)||db.rooms.find(r=>r.phase==='over'&&seat(r,id)&&!seat(r,id).dismissed);
  let room=null;
  if(own){
   room=structuredClone(own);
   room.remaining=live(own)?Math.max(0,own.deadline-now):own.remain||0;
   // Auto-roll, postcards and AI actions can finish before the turn deadline.
   room.actionRemaining=live(own)?Math.max(0,own.due-now):own.delay||0;
   room.countdown=own.phase==='countdown'?Math.max(0,own.due-now):0;
   if(own.host!==id||own.expires<=now)room.code='';
   if(own.phase==='lobby'&&room.code)room.codeRemaining=Math.max(0,own.expires-now);
   delete room.invites;
   // Prices are view data, never new fields in a persisted v1 game.
   for(const t of room.tiles||[])if(t.kind==='land'){
    Object.assign(t,costs(room,t.level),{nextRent:costs(room,t.level+1).rent});
   }
   for(const s of room.seats){
    s.online=!!s.ai||ids.has(s.id);
    if(room.tiles&&!s.left)Object.assign(s,score(room,s));
   }
  }
  const invitations=db.rooms.filter(r=>r.phase==='lobby'&&r.invites.some(i=>i.id===id&&i.until>now)).map(r=>({id:r.id,host:seat(r,r.host)?.name,mode:r.mode,map:r.map,size:r.size}));
  return {room,invitations,stats:db.scores.find(e=>e.id===id)||null,prefs:db.preferences.find(e=>e.id===id)?.prefs||null};
 }
 function newRoom(state,user,c,now){
  const {size,mode,map,bots,skill}=c;
  valid([size,mode,map,bots,skill].every(Number.isInteger)&&size>=2&&size<=4&&modes[mode]&&map>=0&&map<6&&bots>=0&&bots<size&&skill>=1&&skill<=3);
  const r={id:uid(),version:1,rev:0,phase:'lobby',host:user.id,size,mode,map,skill,seats:[{...user,ready:true}],created:now,invites:[],log:[],chat:[]};
  for(let i=0;i<bots;i++)r.seats.push({id:'cpu-'+i,name:'AI '+(i+1),ai:skill,ready:true});
  issue(state,r,now);state.rooms.unshift(r);return r;
 }
 function issue(state,r,now){
  for(let tries=0;tries<24;tries++){
   const code=String(100000+rnd(900000));
   if(state.rooms.some(x=>x!==r&&x.phase==='lobby'&&x.code===code))continue;
   r.code=code;r.expires=now+300000;return;
  }
  fail(503,'초대 코드를 발급하지 못했습니다. 다시 시도해 주세요.');
 }
 // Automatic travel steps advance the shared revision, but an away request
 // still applies to the same solo run. Ready toggles belong to one seat,
 // and consent belongs to one vote. Purchases and rolls always require an
 // exact revision. Legacy saves without these markers use that same check.
 function currentRequest(r,s,c){
  if(c.rev===r.rev)return true;
  if(!Number.isSafeInteger(c.rev)||c.rev<0||c.rev>=r.rev)return false;
  if(c.action==='away')return c.rev>=r.runRev;
  if(c.action==='ready'||c.action==='resume')return c.rev>=s.readyRev;
  if(c.action==='agree')return c.rev>=r.vote?.rev&&!r.vote.yes.includes(s.id);
  return false;
 }
 function execute(state,user,people,c,now,updates){
  const id=user.id,op=c.action;
  if(op==='prefs'){
   const p=c.prefs||{};
   valid(['cozy','lunch','night','wave'].includes(p.theme)&&Array.isArray(p.order)&&p.order.length===3&&new Set(p.order).size===3&&p.order.every(x=>['pin','replay','flow'].includes(x)&&['top','menu','hide'].includes(p[x])));
   const prefs={theme:p.theme,order:p.order,pin:p.pin,replay:p.replay,flow:p.flow,sound:!!p.sound,reduced:!!p.reduced,auto:p.auto!==false};
   state.preferences=state.preferences.filter(e=>e.id!==id);state.preferences.push({id,prefs});updates.push(id);return;
  }
  let r=active(state,id);
  if(op==='create'||op==='rematch'){
   valid(!r,'이미 참여 중인 여행이 있습니다.');
   let prior;
   if(op==='rematch'){
    prior=state.rooms.find(x=>x.id===c.room&&x.phase==='over'&&seat(x,id));valid(prior);
    c={...prior,bots:prior.seats.filter(s=>s.ai).length};
   }
   r=newRoom(state,user,c,now);
   if(prior){
    r.invites=humans(prior).filter(s=>s.id!==id).map(s=>({id:s.id,until:now+120000}));
    seat(prior,id).dismissed=true;
    r.rematchOf=prior.id;
   }
  }else if(['join','accept','decline'].includes(op)){
   valid(!r||op==='decline','다른 방에 참여 중입니다.');
   r=state.rooms.find(x=>x.phase==='lobby'&&(op==='join'?x.code===c.code&&x.expires>now:x.id===c.room&&x.invites.some(a=>a.id===id&&a.until>now)));
   valid(r,'초대가 만료되었거나 코드를 확인해야 합니다.');
   if(op!=='decline'){
    valid(r.seats.length<r.size&&!seat(r,id),'이미 가득 찬 방입니다.');
    const previous=state.rooms.find(old=>old.id===r.rematchOf);
    if(previous&&seat(previous,id))seat(previous,id).dismissed=true;
    r.seats.push({...user,ready:false,readyRev:r.rev+1});
   }
   r.invites=r.invites.filter(i=>i.id!==id);updates.push(id);
   if(r.seats.length===r.size){updates.push(...r.invites.map(i=>i.id));r.invites=[];}
  }else{
   if(!r&&op==='dismiss')r=state.rooms.find(x=>x.id===c.room&&x.phase==='over'&&seat(x,id));
   if(!r||c.room!==r.id)fail(403,'이 게임의 참여자만 이용할 수 있습니다.');
   const s=seat(r,id),owner=id===r.host,lobby=r.phase==='lobby';
   updates.push(...authIds(r));
   if(op!=='say')valid(currentRequest(r,s,c),'게임 상태가 바뀌었습니다. 최신 화면에서 다시 선택해 주세요.');
   if(op==='dismiss'){valid(r.phase==='over');s.dismissed=true;}
   else if(op==='say'){
    valid(typeof c.text==='string'&&c.text.trim().length>0&&c.text.length<=180);
    r.chat.push({name:s.name,text:c.text.trim(),at:now});r.chat=r.chat.slice(-40);
    // A parallel message must not invalidate a pending roll or purchase.
    r.saved=now;return;
   }else if(op==='invite'){
    const peer=people.find(p=>p.id===c.peer);
    valid(owner&&lobby&&r.seats.length<r.size&&peer&&!active(state,peer.id),'초대할 수 없는 직원입니다.');
    r.invites=r.invites.filter(i=>i.id!==peer.id);
    valid(r.invites.length<8);r.invites.push({id:peer.id,until:now+120000});
   }else if(op==='refresh'){valid(owner&&lobby);issue(state,r,now);}
   else if(op==='ready'){valid(lobby&&!owner);s.ready=!s.ready;s.readyRev=r.rev+1;}
   else if(op==='start'){
    valid(lobby&&owner&&r.seats.length===r.size&&r.seats.every(p=>p.ready),'정원과 모두의 준비를 확인하세요.');
    r.invites=[];delete r.rematchOf;start(r,now,rnd);
   }else if(op==='quit'||op==='delegate'){
    valid(r.phase!=='over'&&(lobby?op==='quit':c.confirm===true));
    quit(r,s,op==='delegate',now);
   }else if(op==='save'){
    valid(r.phase==='paused');s.ready=false;s.readyRev=r.rev+1;
    if(owner){const nextHost=humans(r).find(p=>p.id!==id&&connected().has(p.id));if(nextHost)r.host=nextHost.id;}
   }else if(op==='resume'){
    valid(r.phase==='paused');s.ready=!s.ready;s.readyRev=r.rev+1;readyToResume(r,now);
   }else if(op==='pause'||op==='agree'||op==='reject'||op==='away'){
    valid(live(r)||r.phase==='countdown'&&['pause','away'].includes(op));
    if(op==='away')valid(humans(r).length===1);
    if(op==='reject'){valid(r.vote);r.vote=null;log(r,'정지 요청이 거절되었습니다.');}
    else{
     if(op==='agree')valid(r.vote);
     if(!r.vote)r.vote={yes:[],until:now+20000,by:s.name,rev:r.rev+1};
     if(!r.vote.yes.includes(id))r.vote.yes.push(id);
     if(humans(r).every(p=>r.vote.yes.includes(p.id)))pause(r,now,'여행을 멈췄습니다.');
    }
   }else{
    valid(live(r)&&current(r)===s&&r.due>now,'내 차례와 남은 시간을 확인하세요.');
    if(op==='roll'){valid(r.step==='roll');roll(r,now,rnd);}
    else if(op==='ok'){valid(['card','settled'].includes(r.step));advance(r,now,rnd);}
    else decide(r,op,now);
   }
  }
  bump(state,r,now);updates.push(...authIds(r));
  state.rooms=state.rooms.filter(x=>x.phase!=='closed'&&(x.phase!=='over'||humans(x).some(s=>!s.dismissed)));
 }
 async function request(user,people,command){
  return queue(async()=>{
   await load();
   if(command){
    const nonce=command.nonce;
    if(typeof nonce!=='string'||!/^[a-z0-9-]{12,64}$/i.test(nonce))fail(400,'요청 식별자가 필요합니다.');
    const rid=user.id+':'+nonce;
    if(!db.requests.includes(rid)){
     await sweep();
     const draft=structuredClone(db),updates=[];
     execute(draft,{id:user.id,name:user.name},people,command,clock(),updates);
     draft.requests=[rid,...draft.requests.slice(0,2047)];
     await persist(draft);schedule();emit(updates);
    }
   }
   return view(user.id);
  });
 }
 return {request,tick:()=>queue(sweep),close:()=>clearTimeout(timer)};
}
module.exports={createTravel,modes,events,start,advance,roll,decide,score,computer,finish,resolveCard,move,costs};

