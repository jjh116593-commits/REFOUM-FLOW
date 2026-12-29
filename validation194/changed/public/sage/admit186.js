/* Staff admission requests. Render from one authoritative snapshot; the clock
   never sends another patient call or marks a treatment complete. */
(()=>{
'use strict';
const doc=document, route='/api/admission186',notified=new Set(),pending=new Map();
let cfg=null,snapshot=null,offset=0,card,modal,notice,toastTimeout,timer,expanded='',folded=false,signature='',audio,device;
const store=(key,value)=>{try{if(value!==undefined)localStorage.setItem(key,value);return localStorage.getItem(key)}catch{return null}};
const limits=()=>store('rf186:delay')==='long'?[30000,60000,120000,300000]:[15000,30000,60000,180000];
const clock=()=>Date.now()+offset;
const played189=new Set(),noted189=new Set();
function stage189(stage,ms){
 try{window.dispatchEvent(new CustomEvent('rf189-call',{detail:{stage,kind:'admission',...(Number.isFinite(ms)&&ms>=0&&ms<=60000?{ms}:{})}}))}catch{}
}
function once189(key,stage,ms){
 if(noted189.has(key))return;
 noted189.add(key);
 if(noted189.size>500)noted189.delete(noted189.values().next().value);
 stage189(stage,ms);
}
const desk=()=>cfg?.station==='frontdesk';
const locked=()=>doc.body?.classList.contains('work19-locked');
const masked=()=>!cfg||locked()||cfg.mask();
const index=new Map();
const rows=()=>snapshot?.rows||[],find=id=>index.get(id);
const mine=r=>!!r?.claim&&!r.claim.lost&&!!cfg?.badge&&r.claim.owner===cfg.badge;
const available=r=>!!r.claim&&(r.claim.lost||r.claim.until<=clock());
const claimText=r=>available(r)?'이어받기 가능':(mine(r)?'내가':r.claim.by)+' 확인 중';
const connected=()=>!!cfg?.stream?.ready&&cfg.source.readyState===1;
const online=()=>!!snapshot?.online&&connected();
const at=r=>r.calledAt||0;
const person=r=>masked()?'환자명 가림':r.name+' · 차트 '+r.chart;
const when=t=>new Date(t).toLocaleTimeString('ko-KR',{hour12:false,hour:'2-digit',minute:'2-digit',second:'2-digit'});
function label(r){
 if(!r)return '';
 const [warn,again,late,arrive]=limits(),age=clock()-at(r);
 if(r.status==='sent'&&r.claim&&online()){
  const owner=claimText(r);
  return age>=late?owner+' · 직접 확인':owner;
 }
 if(r.status==='sent'&&online()&&r.maskedAt&&!r.receivedAt)return age>=late?'가림 중 · 직접 확인':'기기 도착 · 가림 중';
 if(r.status==='sent')return !online()?'데스크 연결 확인':age>=late?'직원 미답신 · 직접 확인':!r.receivedAt?(age>=3000?'수신 확인 필요':'데스크 수신 대기'):age>=again?'답신 대기 · 재알림 시점':age>=warn?'직원 답신 대기':'데스크 PC 수신';
 if(r.status==='moving')return clock()-r.changedAt>=arrive?'환자 도착 확인 필요':'환자 이동 중';
 return {away:r.reason==='귀가함'?'귀가 확인 필요':(r.reason||'자리 비움'),back:'복귀했어요',cancelled:'호출 취소',in:'입실 완료',played:'방송 요청',ready:''}[r.status]||'';
}
function node(tag,text,cls=''){
 const el=doc.createElement(tag);el.className=cls;if(text)el.textContent=text;return el;
}
function button(text,fn,cls=''){
 const b=node('button',text,cls),writes=cfg?.writes;b.type='button';b.onclick=async ev=>{
  ev.stopPropagation();if(b.disabled||writes!==cfg?.writes)return;b.disabled=true;
  try{await fn()}catch(err){if(writes===cfg?.writes)toast(err.message)}finally{b.disabled=false}
 };return b;
}
function toast(text){
 if(locked())return;
 if(!notice){notice=node('div','','rf186msg');notice.role='status'}
 (doc.querySelector('dialog[open]')||doc.body).append(notice);notice.textContent=text;
 clearTimeout(toastTimeout);toastTimeout=setTimeout(()=>notice.remove(),4500);
}
function unlock(){
 if(!cfg||!window.AudioContext)return;
 try{if(!audio)audio=new AudioContext();if(audio.state==='suspended')audio.resume().catch(()=>{})}catch{}
}
doc.addEventListener('pointerdown',unlock,true);
doc.addEventListener('keydown',unlock,true);
function alertStaff(id,text){
 if(notified.has(id))return;notified.add(id);
 if(notified.size>300)notified.delete(notified.values().next().value);
 // A single device may have multiple tabs. Never use the normal speech queue,
 // which also handles treatment alarms. Staff tones carry no personal data.
 const key='rf186:chime:'+cfg.station;
 let prev;try{prev=JSON.parse(store(key)||'{}')}catch{}
 // A restored call can reuse the same id. Compare board revisions across
 // tabs, never persist the private, per-stream view token.
 if(prev?.id===id&&Date.now()-prev.t<600000&&(!cfg.restoreRevision||prev.revision>=cfg.restoreRevision))return;
 const incoming=id.startsWith('call');
 if(incoming){
  if(locked()||!cfg.sound())stage189('muted');
  else if(audio?.state!=='running')stage189('blocked');
 }
 if(!locked()&&cfg.sound()&&audio?.state==='running'){
  try{
   const t=audio.currentTime,v=audio.createGain(),o=audio.createOscillator();
   o.frequency.setValueAtTime(740,t);o.frequency.setValueAtTime(988,t+.12);
   v.gain.setValueAtTime(.001,t);v.gain.linearRampToValueAtTime(.065*Math.min(1,Math.max(.02,Number(cfg.sound()))),t+.02);v.gain.exponentialRampToValueAtTime(.001,t+.37);
   o.connect(v);v.connect(audio.destination);o.start(t);o.stop(t+.38);
   if(incoming){
    played189.add(id);
    if(played189.size>300)played189.delete(played189.values().next().value);
    stage189('audio',clock()-Number(id.slice(4).split('-')[0]));
   }
   store(key,JSON.stringify({id,t:Date.now(),revision:snapshot.revision}));
  }catch{if(incoming)stage189('audio-error')}
 }
 if(doc.hidden&&window.Notification?.permission==='granted'){
  try{const n=new Notification('RE:FOUM · 입실 안내',{body:text,tag:'rf186-'+id,silent:true});n.onclick=()=>{window.focus();n.close()};setTimeout(()=>n.close(),8000)}catch{}
 }
}
function announce(r){
 if(masked()||r.status!=='sent'||!desk())throw Error('환자명 가림을 해제하고 요청을 확인하세요.');
 if(!window.speechSynthesis||!window.SpeechSynthesisUtterance)throw Error('음성 방송을 지원하지 않습니다. 직접 안내해 주세요.');
 if(speechSynthesis.speaking||speechSynthesis.pending)throw Error('진행 중인 음성 안내가 끝난 뒤 방송하세요.');
 const stream=cfg.stream;
 return send('play',r.queueId,{calledAt:at(r),claimId:r.claim?.id||''}).then(data=>{
  if(stream!==cfg?.stream)return;
  if(!data.playText||masked()||find(r.queueId)?.status!=='sent'||find(r.queueId)?.calledAt!==r.calledAt||r.claim&&!mine(find(r.queueId))||speechSynthesis.speaking||speechSynthesis.pending)throw Error('방송이 시작되지 않았습니다. 직접 안내해 주세요.');
  const u=new SpeechSynthesisUtterance(data.playText);u.lang='ko-KR';
  u.onerror=()=>{if(stream===cfg?.stream)toast('방송 오류 · 직접 안내해 주세요.')};speechSynthesis.speak(u);
 });
}
let unresolved=true;
const outstanding=()=>rows().filter(r=>['sent','away','back','moving'].includes(r.status)).sort((a,b)=>(a.changedAt||a.calledAt)-(b.changedAt||b.calledAt));
function history(focusId){
 if(focusId)unresolved=true;
 if(!cfg)return;
 if(!modal){modal=node('dialog','','rf186history');modal.setAttribute('aria-label','입실 요청 내역');doc.body.append(modal)}
 const scroll=modal.scrollTop,head=node('div','','r186row');
 head.append(node('b','입실 요청 내역'),button('닫기',()=>modal.close()));modal.replaceChildren(head);
 const pendingRows=outstanding(),tabs=node('div','','r187tabs');
 for(const [text,open] of [['미처리 '+pendingRows.length,true],['전체 이력',false]]){
  const tab=button(text,()=>{unresolved=open;history();modal.scrollTop=0});
  tab.setAttribute('aria-pressed',String(unresolved===open));tabs.append(tab);
 }
 modal.append(tabs);
 const events=unresolved?pendingRows:(snapshot?.history||[]);
 if(!events.length)modal.append(node('p',unresolved?'처리할 입실 요청이 없습니다.':'최근 입실 요청이 없습니다.'));
 if(!connected()||!online()&&desk())modal.append(node('p','연결 확인 중 · 목록이 최신 상태가 아닐 수 있습니다.','r186warning'));
 for(const r of events){
  const line=node('div','','r186event');
  const stage={sent:'미답신',away:'부재',back:'복귀',moving:'도착 미확인'}[r.status];
  const result=unresolved?(stage===label(r)?stage:stage+' · '+label(r)):(r.status==='sent'?'입실 요청':r.status==='moving'?'직원 답신 · 안내했어요':label(r));
  const meta=node('div','','r186row');meta.append(node('strong',person(r)),node('small',when(r.changedAt||at(r))));
  if(unresolved&&desk()&&!masked()&&['sent','away'].includes(r.status))meta.append(button('요청 보기',()=>{
   if(!find(r.queueId))return;
   modal.close();folded=false;draw();
   const ticket=[...card.querySelectorAll('.r186ticket')].find(n=>n.queue===r.queueId);
   if(ticket){ticket.scrollIntoView({block:'nearest'});ticket.querySelector('button')?.focus({preventScroll:true})}
  }));
  line.append(meta,node('div',result+(!unresolved&&r.by?' · '+r.by:'')));
  if(r.status==='sent'&&r.receivedAt){
   const status=find(r.queueId);
   line.append(node('small','기기 도착 '+when(r.receivedAt)+(status?.calledAt===r.calledAt&&status.audioAt?' · 알림음 재생 시작':' · 알림음 미확인')));
  }else if(r.status==='sent'&&r.maskedAt){
   line.append(node('small','기기 도착 '+when(r.maskedAt)+' · 가림 중'));
  }
  modal.append(line);
  if(focusId&&r.queueId===focusId){line.tabIndex=-1;requestAnimationFrame(()=>{if(line.isConnected){line.scrollIntoView({block:'center'});line.focus({preventScroll:true})}})}
 }
 const slow=store('rf186:delay')==='long';
 const select=button(slow?'기본으로 변경':'여유 있게 변경',()=>{store('rf186:delay',slow?'normal':'long');tick(true)});
 const prefs=node('div','','r186prefs');
 prefs.append(node('div','이 PC 알림 시간 · '+(slow?'30초 / 1분 / 2분 / 도착 5분':'15초 / 30초 / 1분 / 도착 3분')),select);
 modal.append(prefs);
 if(!modal.open)modal.showModal();
 else modal.scrollTop=scroll;
}
function changed(){doc.dispatchEvent(new Event('rf186change'))}
function draw(){
 if(!cfg)return;
 if(!desk()){card?.remove();return}
 const list=rows().filter(r=>r.status==='sent'||r.status==='away');
 if(!list.length){card?.remove();card=null;return}
 if(!card){card=node('aside','','rf186box');card.setAttribute('aria-label','물리치료실 입실 요청');card.setAttribute('aria-live','polite')}
 if(!card.isConnected)doc.body.append(card);
 const scroll=card.scrollTop;
 const sent=list.filter(r=>r.status==='sent').sort((a,b)=>at(a)-at(b));
 const head=node('div','','r186row');
 head.append(node('strong',sent.length?'물리치료실 · 입실 요청 '+sent.length+'건':'복귀 대기 · '+list.length+'건'),button('내역',history),button(folded?'펼치기':'접기',()=>{folded=!folded;draw()}));
 if(folded){card.replaceChildren(head);return}
 if(masked()){card.replaceChildren(head,node('p','환자명 가림을 해제한 후 안내해 주세요.'));return}
 const old=new Map([...card.querySelectorAll('.r186ticket')].map(el=>[el.queue,el]));
 const nodes=[head];
 if(!online())nodes.push(node('p','연결 확인 중 · 답신 보류','r186warning'));
 const sendRow=(r,action,reason)=>send(action,r.queueId,{reason,calledAt:at(r),claimId:r.claim?.id||''});
 for(const r of [...sent,...list.filter(r=>r.status==='away')]){
  const id=r.queueId;
  const warn=clock()-at(r)>=limits()[1],multi=!!snapshot.multipleDesks;
  const key=JSON.stringify([r.status,r.name,r.chart,r.reason,r.ticket,r.calledAt,r.playedAt,r.claim,mine(r),available(r),expanded===id,multi,warn,online(),!!cfg.view]);
  if(old.get(id)?.stamp===key){nodes.push(old.get(id));continue}
  const box=node('div','','r186ticket');box.dataset.kind=r.status;box.queue=id;box.stamp=key;
  const title=node('div','','r186row');title.append(node('strong',person(r)),node('small',when(at(r))));box.append(title);
  if(r.status==='sent'){
   if(warn)box.append(node('div','직원 재알림 · 안내 결과를 알려 주세요.','r186warning'));
   const text=node('p','물리치료실로 안내해 주세요.');box.append(text);
   if(r.claim){
    const row=node('div','','r187owner r186row');
    if(mine(r)){
     row.append(node('strong',available(r)?'내가 확인 중 · 인계 가능':'내가 확인 중'),
      button('담당 넘기기',()=>sendRow(r,'yield')));
    }else{
     row.append(node('strong',r.claim.by+(available(r)?' · 담당 인계 가능':' 확인 중')));
     if(available(r))row.append(button('이어받기',()=>sendRow(r,'takeover'),'r187take'));
     else row.append(node('small',when(r.claim.until)+'부터 이어받기 가능'));
    }
    box.append(row);
   }
   if(!r.claim||mine(r)){
    const voice=node('div','','r186voice');
    voice.append(node('small',(r.ticket?'대기번호 '+r.ticket+'번':r.name+'님')+', 물리치료실로 들어와 주세요.'),button(r.playedAt?'재방송':'방송',()=>announce(r)));
    box.append(voice,button('안내했어요',()=>sendRow(r,'reply','안내했어요'),'r186main'));
    const buttons=node('div','','r186replies');
    const answer=t=>button(t,()=>sendRow(r,'reply',t));
    buttons.append(answer('환자 부재'),answer('화장실'),button(expanded===id?'접기':'기타 사유',()=>{expanded=expanded===id?'':id;draw()}));
    if(expanded===id)for(const t of ['진료 중','검사 중','잠시 대기','귀가함'])buttons.append(answer(t));
    box.append(buttons);
    if(!r.claim&&multi&&cfg.view)box.append(button('제가 확인할게요',()=>sendRow(r,'claim'),'r187claim'));
   }
  }else{
   const held=node('div','','r186row');
   held.append(node('strong',label(r)),button(r.reason==='귀가함'?'다시 방문했어요':'환자 복귀',()=>sendRow(r,'return'),'r186main'));box.append(held);
  }
  if(!online())for(const el of box.querySelectorAll('button'))el.disabled=true;
  nodes.push(box);
 }
 // Keep untouched request controls connected even during another desk's receipt.
 const keep=new Set(nodes);
 for(const n of [...card.children])if(!keep.has(n))n.remove();
 nodes.forEach((n,i)=>{if(card.children[i]!==n)card.insertBefore(n,card.children[i]||null)});
 card.scrollTop=scroll;
}
function receive(r){
 const hidden=masked(),k=r.queueId+':'+at(r)+(hidden?':masked':'');
 if(r.receivedAt||pending.has(k)||!online()||(hidden&&r.maskedAt)||r.status!=='sent')return;
 const delay=pending.size*20;
 const stream=cfg.stream;
 pending.set(k,setTimeout(()=>{
  if(stream!==cfg?.stream)return;
  const row=find(r.queueId);
  if(hidden!==masked()||row?.status!=='sent'||row.calledAt!==r.calledAt||row.receivedAt||hidden&&row.maskedAt||!online()){pending.delete(k);return}
  send('received',r.queueId,hidden?{calledAt:at(r),masked:true}:{calledAt:at(r),toneStarted:played189.has('call'+at(r)+'-'+r.queueId)}).catch(()=>{}).finally(()=>{if(stream===cfg?.stream)pending.delete(k)});
 },delay));
}
function tick(force=false){
 clearTimeout(timer);if(!cfg||!snapshot)return;
 // Do not replay old reminders, speech or receipts before the new stream
 // delivers its first snapshot. The previous rows stay visible read-only.
 if(!connected()){signature='';draw();if(modal?.open)history();changed();return}
 let wait=Infinity;
 const elapsed=clock(),times=limits(),statuses=[];
 function threshold(deadline){if(deadline>elapsed){wait=Math.min(wait,deadline-elapsed);return false}return true}
 for(const r of rows()){
  if(!r.calledAt||['cancelled','ready','in'].includes(r.status))continue;
  const id=String(at(r))+'-'+r.queueId;
  statuses.push(id,r.status,label(r),!!r.receivedAt,!!r.maskedAt,r.claim?.id,available(r));
  if(r.status==='sent'){
   if(!desk()&&r.receivedAt)once189('ack'+id,'ack',r.receivedAt-r.calledAt);
   if(!desk()&&!r.receivedAt&&!r.maskedAt){
    if(threshold(at(r)+3000))once189('missing'+id,'missing');
   }
   if(r.claim)threshold(r.claim.until);
   threshold(at(r)+times[0]);const again=threshold(at(r)+times[1]),late=threshold(at(r)+times[2]);
   if(desk()){
    receive(r);
    if(again&&elapsed-at(r)<600000&&!notified.has('remind'+id))folded=false;
    if(!notified.has('open'+id)){folded=false;notified.add('open'+id);if(!masked()&&elapsed-at(r)<60000)once189('display'+id,'display',elapsed-at(r))}
    if(online()&&elapsed-at(r)<600000)alertStaff((again?'remind':'call')+id,again?'아직 답신하지 않은 입실 요청이 있습니다.':'물리치료실에서 입실을 요청했습니다.');
    if(!r.receivedAt&&(!masked()||!r.maskedAt)&&online())wait=Math.min(wait,5000);
   }else if(late&&!notified.has('late'+id)){
    toast('입실 요청 미확인 · 안내데스크에 직접 확인해 주세요.');alertStaff('late'+id,'미확인 입실 요청을 확인해 주세요.');
   }
  }else if(!desk()){
   const key=id+'-'+r.status+'-'+r.changedAt;
   if(elapsed-r.changedAt<120000&&!notified.has(key)){
    toast((masked()?'입실 요청':r.name+'님')+' · '+label(r));alertStaff(key,'안내데스크에서 입실 안내에 답신했습니다.');
   }
   if(r.status==='moving'&&threshold(r.changedAt+times[3])&&!notified.has('arrival'+id)){
    toast('안내한 환자의 도착 여부를 확인해 주세요.');alertStaff('arrival'+id,'환자 도착 여부를 확인해 주세요.');
   }
  }
 }
 const sig=JSON.stringify([online(),masked(),statuses]);
 if(sig!==signature||force){signature=sig;draw();if(modal?.open)history();changed()}
 if(Number.isFinite(wait))timer=setTimeout(tick,Math.min(Math.max(50,wait+5),2147483600));
}
function accept(s,stream){
 if(!stream||stream!==cfg?.stream||cfg.source.readyState!==1||!Array.isArray(s?.rows)||!Number.isFinite(s.revision)||!Number.isFinite(s.now))return;
 const handshake=!!s.view&&s.view!==cfg.view;
 // RESTORE rotates a live desk's view without closing EventSource. On a
 // reconnect the first SSE or GET can also identify a restore missed while
 // offline. A fresh page has no prior snapshot and keeps normal chime dedup.
 const restored=desk()&&snapshot&&Number.isSafeInteger(s.restoreRevision)&&s.restoreRevision>snapshot.revision&&s.restoreRevision<=s.revision;
 if((handshake&&cfg.view)||restored){
  stream=beginStream(cfg,true);
  cfg.writes=new Set();cfg.restoreRevision=restored?s.restoreRevision:s.revision;
  notified.clear();played189.clear();noted189.clear();
  expanded='';card?.remove();card=null;notice?.remove();
 }
 if(handshake){cfg.view=s.view;cfg.badge=s.badge}
 const first=!stream.ready;
 // A GET can race the desk's first SSE packet. Preserve the view token
 // without rolling back receipts, replies or ownership from a newer packet.
 if(snapshot&&(snapshot.revision>s.revision||!first&&snapshot.revision===s.revision&&
   (snapshot.now>s.now||snapshot.now===s.now&&snapshot.sequence>s.sequence))){
  if(handshake&&!first)tick(true);
  return;
 }
 stream.ready=true;clearTimeout(stream.retry);
 const same=snapshot&&!first&&!handshake&&!restored&&snapshot.online===s.online&&snapshot.multipleDesks===s.multipleDesks;
 if(same&&JSON.stringify(s.rows)===JSON.stringify(snapshot.rows)&&JSON.stringify(s.beds)===JSON.stringify(snapshot.beds)&&JSON.stringify(s.history)===JSON.stringify(snapshot.history)){
  snapshot=s;return;
 }
 try{window.RF187?.timing(snapshot,s)}catch{}
 index.clear();for(const r of s.rows)index.set(r.queueId,r);
 snapshot=s;offset=s.now-Date.now();tick(true);
}
async function sync(){
 const c=cfg,stream=c?.stream;
 if(!stream||c.source.readyState!==1)return;
 if(stream.read)return stream.read;
 stream.read=c.api(route+'?station='+c.station).then(s=>accept(s,stream)).catch(err=>{
  if(stream===cfg?.stream&&[401,403].includes(err.status))stop();
 }).finally(()=>{stream.read=null});
 return stream.read;
}
async function send(action,queueId,options={}){
 const c=cfg,stream=c?.stream;
 if(!connected()||!snapshot)throw Error('호출 연결을 확인하고 다시 시도하세요.');
 const row=find(queueId);if(!row)throw Error('대기 목록이 변경되었습니다. 다시 확인하세요.');
 if(action==='call'&&!online())throw Error('안내데스크 수신 PC가 연결되지 않았습니다.');
 if(action!=='received'&&masked())throw Error('환자명 가림을 먼저 해제하세요.');
 const active=action==='received'?stream.receipts:c.writes;
 if(active.has(queueId))throw Error('처리 중인 요청입니다.');
 active.add(queueId);
 try{
  const result=await c.api(route,{...options,station:c.station,view:c.view,device,queueId,calledAt:options.calledAt??at(row),action});
  if(stream!==cfg?.stream||!connected())throw Error('로그인 또는 수신 연결이 변경되었습니다.');
  accept(result,stream);if(action==='call')stage189('sent');return result;
 }catch(err){
  if(stream===cfg?.stream&&action!=='received')void sync();
  if(!err.status&&action!=='received')throw Error('요청 결과를 확인할 수 없습니다. 다시 누르기 전에 입실 요청 내역을 확인하세요.');
  throw err;
 }finally{active.delete(queueId)}
}
function disconnect(c){
 if(c!==cfg)return;
 clearTimeout(c.stream?.retry);
 c.stream=null;c.view=c.badge=undefined;
 pending.forEach(clearTimeout);pending.clear();
}
function beginStream(c,ready=false){
 disconnect(c);
 return c.stream={ready,receipts:new Set()};
}
function opened(c){
 if(c!==cfg)return;
 const stream=beginStream(c);
 // EventSource handles transport reconnects. If the first packet is lost,
 // only retry an idempotent snapshot read, never the patient's request.
 const delays=[400,1200,3000];
 function retry(i){
  if(stream!==cfg?.stream||stream.ready||i>=delays.length)return;
  stream.retry=setTimeout(async()=>{
   if(stream!==cfg?.stream||stream.ready)return;
   await sync();retry(i+1);
  },delays[i]);
 }
 retry(0);
}
function stop(){
 try{window.RF187?.stop()}catch{}
 index.clear();unresolved=true;
 if(cfg)disconnect(cfg);
 if(cfg?.dedicated)cfg.source.close();
 cfg=null;snapshot=null;signature='';clearTimeout(timer);notified.clear();played189.clear();noted189.clear();expanded='';card?.remove();card=null;notice?.remove();modal?.remove();modal=null;
}
function connect(opts){
 stop();if(!['therapy','frontdesk'].includes(opts.station))return;
 device=store('rf186:device')||(crypto.randomUUID?crypto.randomUUID():Array.from(crypto.getRandomValues(new Uint32Array(4))).join('-'));store('rf186:device',device);
 const dedicated=!opts.source;
 const source=opts.source||new EventSource('/api/events?station='+opts.station+'&admission186=1&admissionOnly=1&diag187=1');
 const c=cfg={...opts,source,dedicated,writes:new Set(),stream:null};
 try{window.RF187?.connect(c,device)}catch{}
 source.addEventListener('admission186',e=>{if(c!==cfg)return;try{accept(JSON.parse(e.data),c.stream)}catch{void sync()}});
 source.addEventListener('error',()=>{if(c===cfg){disconnect(c);tick(true)}});
 source.addEventListener('open',()=>opened(c));
 if(source.readyState===1)opened(c);
}
function privacy(){try{window.RF187?.refresh()}catch{}modal?.remove();modal=null;notice?.remove();tick(true)}
doc.addEventListener('visibilitychange',()=>{if(!doc.hidden&&cfg)tick()});
window.addEventListener('fix67-auth-required',stop);
async function callRow(r,bedId){
 if(!r||!online())throw Error('안내데스크 수신 PC를 확인하세요.');
 if(r.duplicate&&!confirm('동명이인 · '+person(r)+'님이 맞습니까?'))return false;
 if(r.held&&!confirm(person(r)+'님에게 대기 사유가 있습니다. 상태를 확인한 뒤 안내데스크에 요청할까요?'))return false;
 if(r.automatic&&!confirm(person(r)+'님의 내원을 확인했습니까?'))return false;
 await send('call',r.queueId,{chart:r.chart,calledAt:r.calledAt,bedId,confirmName:!!r.duplicate,confirmHold:!!r.held,confirmArrival:!!r.automatic});
 return true;
}
window.RF186={audio:()=>audio,callRow,connect,stop,send,find,rows,beds:()=>snapshot?.beds||[],history,label,online,privacy,sync,station:()=>cfg?.station};
})();
