// Only the two seats have access to a match. No persistence or patient records.
function createGomoku({makeId, makeCode, rules, now=Date.now, notify=()=>{}}){
 const byUser=new Map();
 const INVITE=120000, IDLE=30*60000, AFTER=10*60000;
 const fail=(status,message)=>{throw Object.assign(new Error(message),{status});};
 const seat=(m,id)=>m.black.id===id?1:m.white.id===id?2:0;
 const active=m=>!!m&&m.phase!=='over';
 function emit(m,lobby=false){notify([m.black.id,m.white.id],lobby);}
 function finish(m,reason,winner=0){
  delete m.code;m.phase='over';m.reason=reason;m.winner=winner;m.until=now()+AFTER;
  emit(m,true);
 }
 function sweep(){
  const t=now();
  for(const [id,m] of byUser){
   if(t<m.until)continue;
   if(m.phase==='over'){byUser.delete(id);continue;}
   finish(m,m.phase==='play'?'idle':'expired');
  }
 }
 function view(me,others){
  sweep();
  const m=byUser.get(me.id);
  const online=new Set(others.map(u=>u.id));
  const room=m?{id:m.id,phase:m.phase,rule:m.rule,...(m.phase==='code'?{code:m.code}:{}),black:{...m.black},white:{...m.white},
   moves:m.moves.slice(),messages:m.messages.map(t=>({...t})),line:m.line?.slice()||null,reason:m.reason||'',
   winner:m.winner||0,remaining:Math.max(0,m.until-now()),online:online.has(seat(m,me.id)===1?m.white.id:m.black.id)}:null;
  return {me:{id:me.id,name:me.name},room,
   peers:others.filter(u=>u.id!==me.id).map(u=>({id:u.id,name:u.name,busy:active(byUser.get(u.id))}))};
 }
 function command(me,people,x){
  sweep();
  if(!x||typeof x!=='object'||Array.isArray(x))fail(400,'요청 내용을 확인하세요.');
  const uid=me.id,m=byUser.get(uid);
  if(x.op==='create'||x.op==='join'){
   if(active(m))fail(409,'먼저 진행 중인 초대나 대국을 마쳐 주세요.');
   if(x.op==='create'){
    let code;
    const used=new Set(Array.from(byUser.values(),item=>item.code));
    do{code=makeCode();}while(used.has(code));
    const next={id:makeId(),phase:'code',code,rule:x.rule==='renju'?'renju':'free',black:{...me},
     white:{id:'',name:'참가 대기'},moves:[],messages:[],until:now()+INVITE};
    byUser.set(uid,next);emit(next,true);return;
   }
   const match=typeof x.code==='string'&&/^\d{6}$/.test(x.code)&&
    Array.from(byUser.values()).find(g=>g.phase==='code'&&g.code===x.code);
   if(!match||!people.some(u=>u.id===match.black.id))fail(409,'초대 코드와 상대의 접속 상태를 확인해 주세요.');
   delete match.code;match.phase='invite';match.white={...me};match.until=now()+INVITE;
   byUser.set(uid,match);emit(match,true);return;
  }
  if(x.op==='invite'){
   if(active(m))fail(409,'진행 중인 초대나 대국을 먼저 마쳐 주세요.');
   const peer=people.find(u=>u.id===x.to);
   if(!peer||peer.id===uid)fail(409,'상대가 접속 중인지 확인하세요.');
   if(active(byUser.get(peer.id)))fail(409,'상대가 다른 대국이나 초대에 참여 중입니다.');
   const next={id:makeId(),phase:'invite',rule:x.rule==='renju'?'renju':'free',black:{id:uid,name:me.name},white:{id:peer.id,name:peer.name},
    moves:[],messages:[],until:now()+INVITE};
   byUser.set(uid,next);byUser.set(peer.id,next);emit(next,true);return;
  }
  if(!m||x.room!==m.id||!seat(m,uid))fail(409,'초대 또는 대국 상태가 바뀌었습니다. 다시 확인하세요.');
  const color=seat(m,uid);
  if(x.op==='dismiss'&&m.phase==='over'){byUser.delete(uid);notify([uid],false);return;}
  if(m.phase==='code'&&x.op==='cancel'&&color===1){finish(m,'cancelled');return;}
  if(m.phase==='invite'){
   if(x.op==='cancel'&&color===1){finish(m,'cancelled');return;}
   if(color!==2)fail(403,'초대받은 직원만 응답할 수 있습니다.');
   if(x.op==='decline'){finish(m,'declined');return;}
   if(x.op!=='accept')fail(409,'초대를 먼저 수락하세요.');
   m.phase='play';m.until=now()+IDLE;emit(m);return;
  }
  if(m.phase!=='play')fail(409,'이미 끝난 대국입니다.');
  if(x.op==='resign'){finish(m,'resign',3-color);return;}
  if(x.op==='say'){
   if(typeof x.text!=='string'||!x.text.trim()||[...x.text.trim()].length>160||/[\u0000-\u001f\u007f]/u.test(x.text))fail(400,'한 줄로 160자 이내의 메시지를 입력하세요.');
   if(typeof x.nonce!=='string'||!/^[a-zA-Z0-9_-]{8,64}$/.test(x.nonce))fail(400,'메시지 번호가 필요합니다.');
   if(m.messages.some(t=>t.color===color&&t.nonce===x.nonce))return;
   m.messages.push({color,text:x.text.trim(),nonce:x.nonce,at:now()});
   if(m.messages.length>80)m.messages.shift();
   emit(m);return;
  }
  if(x.op!=='move')fail(400,'지원하지 않는 대국 동작입니다.');
  if(x.ply!==m.moves.length||color!==m.moves.length%2+1)fail(409,'착수 순서를 확인하세요.');
  const verdict=rules.outcome(m.moves,x.cell,m.rule);
  if(verdict.error)fail(400,verdict.error);
  m.moves.push(x.cell);m.until=now()+IDLE;m.line=verdict.line||null;
  if(m.line)finish(m,'five',color);
  else if(verdict.draw)finish(m,'draw');
  else emit(m);
 }
 return {view,command,sweep};
}

if(typeof module==='object'&&module.exports)module.exports={createGomoku};
else globalThis.createGomoku=createGomoku;
