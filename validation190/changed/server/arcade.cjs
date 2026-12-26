'use strict';
// Short-lived staff matches share only the authenticated game event channel.
// Nothing here reads or writes clinical records. Only a seat may see its board.
const crypto=require('node:crypto');
const R=require('../public/fix67/mini/arcade-rules.js');
const Party=require('../public/fix67/mini/party-rules.js');
const random=n=>crypto.randomInt(n);
function createArcade({now=Date.now,notify=()=>{}}={}){
 const rooms=new Map(),membership=new Map(),invites=new Map();
 const fail=(status,message)=>{throw Object.assign(Error(message),{status});};
 const valid=(x,m='요청을 확인하세요.')=>{if(!x)fail(400,m);};
 const check=(x,m='대전 상태가 바뀌었습니다. 다시 확인해 주세요.')=>{if(!x)fail(409,m);};
 const person=u=>({id:u.id,name:u.name});
 const byId=id=>rooms.get(membership.get(id));
 const seat=(r,id)=>r?.seats.find(s=>s.id===id);
 const token=()=>crypto.randomUUID();
 function code(){
  let c;do{c=String(crypto.randomInt(100000,1000000));}while([...rooms.values()].some(r=>r.code===c));return c;
 }
 function emit(r,...extra){notify([...new Set([...r.seats.map(s=>s.id),...extra])]);}
 function uninvite(r){
  const ids=[];
  for(const [id,key] of invites)if(key===r.id){ids.push(id);invites.delete(id);}
  return ids;
 }
 function dispose(r){
  for(const s of r.seats)if(membership.get(s.id)===r.id)membership.delete(s.id);
  rooms.delete(r.id);emit(r,...uninvite(r));
 }
 function finish(r,reason){
  r.phase='over';r.until=now()+600000;r.reason=reason;
  if(r.session){
   if(r.kind==='mafia'){r.session.teamTalk=[];delete r.session.plan;}
   r.winners=reason==='done'?r.session.winners.map(i=>r.seats[i].id):[];
   return;
  }
  const eligible=r.seats.filter(p=>!p.out);
  const points=p=>r.kind==='bubble'?p.state.score:-p.state.remaining;
  const best=Math.max(...eligible.map(points));
  r.winners=eligible.filter(p=>points(p)===best).map(p=>p.id);
 }
 function sweep(){
  for(const r of rooms.values()){
   if(r.until>now())continue;
   if(['play','hold'].includes(r.phase)){finish(r,'timeout');emit(r);}
   else dispose(r);
  }
 }
 function available(id){
  const old=byId(id);
  check(!old||old.phase==='over','먼저 진행 중인 대전을 마쳐 주세요.');
 }
 function enter(r,u){
  available(u.id);
  if(membership.has(u.id))leave(byId(u.id),u.id);
  r.seats.push({...person(u),out:false,seq:0});membership.set(u.id,r.id);invites.delete(u.id);
 }
 function leave(r,id){
  if(!r)return;
  membership.delete(id);
  if(r.phase==='wait'){
   r.seats=r.seats.filter(p=>p.id!==id);
   if(!r.seats.length||r.host===id){dispose(r);notify([id]);return;}
  }else if(r.phase!=='over'){
   seat(r,id).out=true;
   if(r.host===id)r.host=r.seats.find(p=>!p.out)?.id;
   if(r.session||r.seats.filter(p=>!p.out).length<=1)finish(r,'left');
   else if(r.seats.every(p=>p.out||p.state.outcome))finish(r,'done');
   else if(r.pausedBy===id){r.phase='play';r.pausedBy='';}
  }
  emit(r,id);
 }
 function make(me,kind,level=2,scene=-1){
  if(kind==='spot')valid(Number.isInteger(scene)&&scene>=-1&&scene<Party.spots.length,'장면을 확인하세요.');
  const party=Party.supports(kind);
  valid(['links','bubble'].includes(kind)||party&&Number.isInteger(level)&&level>=0&&level<Party.levelsFor(kind).length);available(me.id);
  const r={id:token(),host:me.id,code:code(),kind,seats:[],phase:'wait',...party?{level}:{},...kind==='spot'?{scene}:{},max:party?Party.capacity(kind):kind==='bubble'?2:4,until:now()+300000,messages:[],winners:[]};
  enter(r,me);rooms.set(r.id,r);return r;
 }
 function command(me,people,c){
  sweep();
  const uid=me.id,op=c.action;
  let r=byId(uid);
  if(op==='create'){r=make(me,c.kind,c.level,c.scene);emit(r);return;}
  if(op==='join'||op==='accept'||op==='decline'){
   const key=invites.get(uid);
   const target=op==='join'?typeof c.code==='string'&&/^\d{6}$/.test(c.code)&&[...rooms.values()].find(r=>r.phase==='wait'&&r.code===c.code):key&&key===c.room&&rooms.get(key);
   check(target&&target.phase==='wait','초대 코드가 만료되었거나 존재하지 않습니다.');
   if(op==='decline'){invites.delete(uid);emit(target,uid);return;}
   check(target.seats.length<target.max,'이미 가득 찬 방입니다.');enter(target,me);
   emit(target,...(target.seats.length===target.max?uninvite(target):[]));return;
  }
  check(r&&r.id===c.room);
  const p=seat(r,uid);if(!p||p.out)fail(403,'참가자만 이용할 수 있습니다.');
  if(op==='leave'){leave(r,uid);return;}
  if(op==='say'){
   if(r.kind==='mafia'){
    // Check the audience even on the transition to the results screen.
    // A delayed team whisper must never be sent to the entire room.
    if(r.phase==='play'){
     const game=r.session;
     const message=c.channel===undefined&&game.stage==='day'?{...c,channel:'day',round:game.round}:c;
     if(c.nonce!==undefined){
      valid(typeof c.nonce==='string'&&/^[a-zA-Z0-9_-]{8,64}$/.test(c.nonce));
      if(p.sent?.includes(c.nonce))return;
     }
     check(Party.speak(game,r.seats.indexOf(p),message),'토론 시간과 대상을 확인하세요. 밤에는 생존한 마피아끼리만 대화할 수 있어요.');
     if(c.nonce)p.sent=[...(p.sent||[]).slice(-31),c.nonce];
     r.until=now()+1800000;
     if(message.channel==='team'){
      notify(r.seats.filter((_,j)=>game.seats[j].alive&&game.seats[j].role==='mafia').map(x=>x.id));
     }else emit(r);
     return;
    }
    check(['wait','over'].includes(r.phase)&&(!c.channel||c.channel===r.phase)&&!c.phrase,'대전 상태가 바뀌어 메시지를 전송하지 않았어요.');
   }
   valid(typeof c.text==='string'&&c.text.trim()&&[...c.text].length<=160&&!/[\x00-\x1f\x7f]/.test(c.text),'한 줄로 160자 이내로 입력하세요.');
   r.messages.push({name:me.name,text:c.text.trim()});r.messages=r.messages.slice(-36);emit(r);return;
  }
  if(op==='rematch'){
   check(r.phase==='over');
   const old=r;r=make(me,old.kind,old.level,old.scene);
   for(const u of old.seats)if(u.id!==uid&&!u.out&&byId(u.id)===old&&!invites.has(u.id))invites.set(u.id,r.id);
   emit(old);emit(r);return;
  }
  if(op==='invite'){
   check(r.phase==='wait'&&r.host===uid&&r.seats.length<r.max);
   const peer=people.find(u=>u.id===c.to&&u.id!==uid);
   check(peer&&!seat(r,c.to)&&!invites.has(c.to),'초대할 수 없는 직원입니다.');available(peer.id);
   invites.set(peer.id,r.id);emit(r,peer.id);return;
  }
  if(op==='start'){
   check(r.phase==='wait'&&r.host===uid&&r.seats.length>=2,'방장이 두 명 이상 모인 뒤 시작할 수 있습니다.');
   check(r.seats.every(p=>p.id===uid||people.some(u=>u.id===p.id)),'다른 직원의 재접속을 기다려 주세요.');
   const seed=token();
   if(Party.supports(r.kind))r.session=Party.create(r.kind,r.level,r.seats.map(p=>p.name),random,r.scene);
   else for(const s of r.seats)s.state=r.kind==='bubble'?R.makeBubbles(seed,18,'race'):R.makeLinks(seed,1,'race',2,0);
   r.phase='play';r.until=now()+1800000;delete r.code;emit(r,...uninvite(r));return;
  }
  if(op==='pause'||op==='resume'){
   check(r.phase===(op==='pause'?'play':'hold'));
   check(op==='pause'||r.pausedBy===uid||r.host===uid,'일시정지한 직원 또는 방장이 재개할 수 있습니다.');
   r.phase=op==='pause'?'hold':'play';r.pausedBy=op==='pause'?uid:'';
   r.until=now()+1800000;emit(r);return;
  }
  check(r.phase==='play'&&c.seq===p.seq);
  if(r.session){
   check(Party.move(r.session,r.seats.indexOf(p),op,c.target,random),'이미 처리됐거나 지금 선택할 수 없습니다.');
   if(r.kind==='memory')for(const player of r.seats)player.seq++;
   else p.seq++;
   if(r.session.outcome)finish(r,'done');else r.until=now()+1800000;
   emit(r);return;
  }
  check(!p.state.outcome);
  if(op==='shoot'&&r.kind==='bubble'){
   valid(R.shoot(p.state,{angle:c.angle,swap:c.swap}),'조준 위치를 확인하세요.');
   if(r.seats.every(x=>x.out||x.state.outcome))finish(r,'done');
  }else if(op==='match'&&r.kind==='links'){
   valid(R.pair(p.state,c.a,c.b,now()),'연결할 수 없는 패입니다.');
   if(p.state.outcome)finish(r,'done');
  }else fail(400,'대전 동작을 확인하세요.');
  if(r.phase==='play')r.until=now()+1800000;
  p.seq++;emit(r);
 }
 function view(me,people){
  sweep();
  const r=byId(me.id),s=seat(r,me.id),waiting=rooms.get(invites.get(me.id));
  const invite=waiting?.phase==='wait'?{room:waiting.id,name:waiting.seats[0].name,kind:waiting.kind}:null;
  if(!s)return {invite,room:null};
  return {invite,room:{id:r.id,kind:r.kind,host:r.host,max:r.max,phase:r.phase,pausedBy:r.pausedBy,reason:r.reason,
   ...(r.phase==='wait'?{code:r.code,invited:[...invites].filter(x=>x[1]===r.id).map(x=>x[0])}:{}),
   ...Party.supports(r.kind)?{level:r.level}:{},...r.kind==='spot'?{scene:r.scene}:{},
   seq:s.seq,state:r.session?Party.project(r.session,r.seats.indexOf(s)):s.state&&structuredClone(s.state),winners:r.winners.slice(),messages:r.messages.map(m=>({...m})),
   seats:r.seats.map(u=>({...person(u),online:people.some(v=>v.id===u.id),out:u.out,score:u.state?.score,remaining:u.state?.remaining,ammo:u.state?.ammo,done:!!u.state?.outcome}))}};
 }
 return {command,view,sweep};
}
module.exports={createArcade};
