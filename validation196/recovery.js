// No payloads, identities or names are rendered by the connection indicator.
// At most one status reader per document. It can only look up a request ID.
const problems196=new Set(),checking196=new Set();
let status196,showTimer196,verifyTimer196,reader196,backoff196=0,offset196=0,epoch196=0;
function paint196(){
 if(typeof document==='undefined'||!document.body)return;
 const text=problems196.size?'연결 불안정 · 복구 중':checking196.size?'저장 결과 확인 중':'';
 if(!text){status196?.remove();return}
 if(!status196){status196=make('div','rf196status');status196.setAttribute('role','status')}
 if(status196.textContent!==text)status196.textContent=text;
 if(!status196.isConnected)document.body.append(status196);
}
function connection196(ok,channel='board',wake=true){
 if(ok){
  if(!problems196.delete(channel))return;
  if(!problems196.size){clearTimeout(showTimer196);showTimer196=null;paint196();if(wake)wake196()}
 }else if(!problems196.has(channel)){
  problems196.add(channel);
  if(!showTimer196)showTimer196=setTimeout(()=>{showTimer196=null;paint196()},1400);
 }
}
function wake196(){
 const r=reader196;
 if(!r||!r.valid()||document.hidden)return;
 clearTimeout(verifyTimer196);
 verifyTimer196=setTimeout(()=>{if(r===reader196)void resume193(r.actor,r.lookup,r.show,r.valid)},2200);
}
function pendingIDs196(actor){
 const ids=[],prefix=requestKey(actor,'');
 for(const key of Object.keys(localStorage)){
  if(!key.startsWith(prefix))continue;
  const id=key.slice(prefix.length),age=Date.now()-Number(localStorage.getItem(key));
  if(age>86400000||age<0||!Number.isFinite(age)){localStorage.removeItem(key);continue}
  if(/^[0-9a-f-]{36}$/i.test(id))ids.push({id,age});
 }
 return ids;
}
async function resume193(actor,lookup,show,valid){
 if(!actor||resolving.has(actor)||!valid()||document.hidden)return;
 const session=epoch196;
 if(reader196?.actor!==actor){offset196=0;backoff196=0}
 const reader=reader196={actor,lookup,show,valid};
 clearTimeout(verifyTimer196);
 resolving.add(actor);
 let retry=false,delay=5000;
 try{
  const all=pendingIDs196(actor),ready=all.filter(r=>r.age>1800);
  retry=all.length>0;
  if(!ready.length)return;
  const start=offset196%ready.length;
  const ids=ready.slice(start,start+32).map(x=>x.id);
  const answer=await lookup({ids});
  if(reader196!==reader||session!==epoch196||!valid())return;
  if(!Array.isArray(answer?.found))throw Error('receipt');
  const found=ids.filter(id=>answer.found.includes(id));
  for(const id of found)track193(actor,id,false);
  const remaining=pendingIDs196(actor).length;
  retry=remaining>0;
  const unknown=ids.length-found.length;
  offset196=start+ids.length>=ready.length?0:start+unknown;
  if(unknown&&backoff196===0)show('이전 업무 '+unknown+'건의 저장 여부를 확인하지 못했습니다. 베드와 치료 상태를 먼저 확인하세요.',true);
  else if(found.length)show('이전 업무 '+found.length+'건의 저장을 확인했습니다. 최신 현황을 확인하세요.');
  if(found.length)backoff196=0;
  connection196(true,'receipt',false);
  delay=ready.length>32?3500:Math.min(60000,5000*2**Math.min(4,backoff196));
 }catch(e){
  if(session!==epoch196||!valid())return;
  if([401,403,426].includes(e.status)){retry=false;return}
  if(!e.status)connection196(false,'receipt');
  delay=e.status===429?65000:Math.min(60000,5000*2**Math.min(4,backoff196));
 }finally{
  resolving.delete(actor);
  if(session===epoch196&&reader196===reader){
   if(!retry){backoff196=offset196=0;connection196(true,'receipt',false)}
   else if(valid()){
    backoff196++;
    verifyTimer196=setTimeout(()=>{if(reader===reader196)void resume193(actor,lookup,show,valid)},delay);
   }
  }
 }
}
function clear196(){
 epoch196++;reader196=null;clearTimeout(verifyTimer196);clearTimeout(showTimer196);showTimer196=null;
 backoff196=offset196=0;problems196.clear();checking196.clear();status196?.remove();status196=null;
}
function compare196(snapshot,bedId,sessionId,op){
 if(!snapshot||!bedId)return null;
 const describe=board=>{
  const bed=board?.beds?.find(b=>b.id===bedId);
  if(!bed)return '베드 정보 없음';
  if(!bed.visitId)return bed.readiness==='ready'?'사용 가능':'미배정';
  const tx=(bed.therapies||board.sessions||[]).find(t=>t.id===sessionId&&(!t.visitId||t.visitId===bed.visitId));
  return ({running:'진행 중',paused:'일시정지',stopped:'종료',completed:'완료',ready:'시작 전',removed:'삭제됨'})[tx?.status]||'사용 중';
 };
 const before=describe(snapshot),visit=snapshot.beds?.find(b=>b.id===bedId)?.visitId;
 const intent=({start:'시작',start_all:'전체 시작',stop:'종료',end:'종료',pause:'일시정지',resume:'재개',
  check:'시행 확인',mark_performed:'시행 확인',undo_performed:'시행 취소',assign:'베드 배정',admit:'입실'})[String(op).toLowerCase()]||'상태 변경';
 return board=>{
  const now=board?.beds?.find(b=>b.id===bedId);
  const current=now&&now.visitId!==visit?'배정 변경 · '+describe(board):describe(board);
  return {before,intent,current};
 };
}
async function conflict196(comparison,read,valid){
 if(!comparison||!valid()||typeof document==='undefined'||document.hidden||document.body.classList.contains('work19-locked'))return;
 const when=epoch196;
 const fresh=await read();
 if(when!==epoch196||!valid()||document.hidden||document.body.classList.contains('work19-locked')||q('dialog[open]'))return;
 const {before,intent,current}=comparison(fresh?.state||fresh);
 const {body}=modal('다른 변경과 겹쳤습니다');
 for(const [k,v] of [['요청 직전',before],['요청한 작업',intent],['현재 서버 상태',current]]){
  const line=make('div','r188row');line.append(make('span','',k),make('strong','',v));body.append(line);
 }
 body.append(make('p','','현재 상태를 확인한 뒤 필요한 작업만 다시 선택하세요. 자동으로 덮어쓰지 않습니다.'));
}
window.addEventListener('online',wake196);
if(typeof document!=='undefined')document.addEventListener('visibilitychange',wake196);
