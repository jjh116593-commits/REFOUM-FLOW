'use strict';
const $=id=>document.getElementById(id),templates={xray:'{name}님 물리치료 대기 중입니다.',carm:'{name}님 옷 갈아입고 대기해 주세요.',return:'{name}님 물리치료실로 들어오세요.'};
let cloudEdition=null,busy=false,sending=false,offset=0,last=null,lastSuccess=0,privacy=true,audio=false,presenceChoice=null,lastPresence=0,userKey='',configVersion='',closed=new Set();const client=crypto.randomUUID(),events=new Map(),spoken=new Set();let inboxSignature='';
const store={get(k){try{return localStorage.getItem(k)}catch{return null}},set(k,v){try{localStorage.setItem(k,v)}catch{}}};
window.PTCallReply?.configureView?.(()=>userKey,{getItem:k=>store.get(k),setItem:(k,v)=>store.set(k,v)});
privacy=store.get('refoum-reception-privacy')!=='off';
const device=(()=>{let v=store.get('refoum-reception-device');if(!/^[a-f0-9-]{36}$/i.test(v||'')){v=crypto.randomUUID();store.set('refoum-reception-device',v)}return v})();
function el(tag,text){const n=document.createElement(tag);n.textContent=text;return n;}
function masked(s){return privacy?String(s).replace(/[\p{L}\p{N}]/gu,'○'):String(s);}
function message(e){return e.type==='treatment-end'?window.PTCallReply.treatment(e.data,privacy):window.PTCallReply.noticeMessage(e.data,privacy,e.type);}
async function api(path,body){const r=await fetch(path,{cache:'no-store',signal:AbortSignal.timeout(12000),method:body?'POST':'GET',headers:body?{'Content-Type':'application/json','X-Care-Version':configVersion}:{},...(body?{body:JSON.stringify(body)}:{})});let d;try{d=await r.json();}catch{throw Object.assign(Error('서버 응답을 읽을 수 없습니다.'),{status:r.ok?502:r.status});}if(!r.ok)throw Object.assign(Error(d.error||'요청을 처리하지 못했습니다.'),{status:r.status});return d;}
function canCall(){return !!last?.capabilities?.call&&Date.now()-lastSuccess<15000;}
function updateControls(){$('send').disabled=sending||!canCall();$('presence').disabled=!last?.capabilities?.presence||Date.now()-lastSuccess>=15000;for(const b of $('inbox').querySelectorAll('[data-response]'))b.disabled=!canCall();$('privacy').textContent='환자명 가림 '+(privacy?'ON':'OFF');$('privacy').setAttribute('aria-pressed',String(privacy));}
async function refresh(){if(busy)return;busy=true;try{const d=await api('/api/radiology/board');last=d;PTRoomWorkspace.update(d.staffGuide,api,refresh);if(d.capabilities)d.capabilities.presence=false;configVersion=d.version;offset=d.serverAt-Date.now();lastSuccess=Date.now();$('login').hidden=true;$('cloudAccess').hidden=true;$('error').textContent='';$('home').href='/radiology.html';const lag=d.sync?.active?(d.sync.lastSeen?' · 자료 수신 '+new Date(d.sync.lastSeen).toLocaleString('ko-KR'):' · 자료 수신 대기'):'';$('status').textContent=(d.sync?.active?'클라우드 조회 전용':'서버 연결됨 · 5초 간격 갱신')+lag+' · 화면 확인 '+new Date(lastSuccess).toLocaleTimeString('ko-KR');$('readOnly').hidden=!d.readOnlyReason;$('readOnly').textContent=d.readOnlyReason?d.readOnlyReason+' · 호출·응답·자리 상태 변경은 내부망에서 진행하세요.':'';$('presenceStatus').textContent=d.presence?.unavailable?'자리 상태는 내부망에서 확인하세요.':d.presence?.devices?.length?'담당자: '+d.presence.devices.map(x=>x.label).join(' / '):'담당자 상태 등록 전';if(!userKey){const me=await api('/api/me');userKey=me.id;if(me.role==='owner'||me.permissions?.includes('message'))startDeskMessages();try{closed=new Set(JSON.parse(store.get('refoum-reception-closed:'+userKey)||'[]'))}catch{closed=new Set()}}render();if(d.capabilities?.receive){if(window.RF186&&!RF186.station())RF186.connect({station:'frontdesk',source:deskMessages,api,mask:()=>privacy,sound:()=>audio?1:0});await pollCalls();}else{$('inbox').textContent='호출·답신은 병원 내부망에서 확인하세요.';$('inboxCount').textContent='—';}if(presenceChoice&&d.capabilities?.presence&&Date.now()-lastPresence>15000)await publishPresence();}catch(e){PTRoomWorkspace.update(null,api,refresh);$('error').textContent=e.message+' · 마지막 화면은 최신 상태가 아닐 수 있습니다.';if(e.status===401||e.status===403){$('login').hidden=cloudEdition!==false;$('cloudAccess').hidden=cloudEdition!==true;}if(e.status===401||e.status===403){last=null;stopDeskMessages();events.clear();$('beds').replaceChildren();$('inbox').replaceChildren();userKey='';pendingAnnouncement=null;checkAnnouncement.hidden=true;composingReply=false;closed.clear();audio=false;$('audio').textContent='호출 소리 OFF';if('speechSynthesis'in window)window.speechSynthesis.cancel();}PTRoomWorkspace.support($('error'),e);}finally{busy=false;updateControls();}}
function render(){if(!last)return;const list=$('beds');list.replaceChildren();const terms=($('finishFilter')?.value||'').toLowerCase().split(',').map(q=>q.trim()).filter(Boolean);const labels={ready:'미시작',running:'진행 중',paused:'일시정지',completed:'종료',stopped:'중단',cancelled:'취소'};for(const b of last.beds.filter(b=>['therapy','manual'].includes(b.station))){if(terms.length&&!terms.some(q=>(b.label+' '+(privacy?'':b.name)).toLowerCase().includes(q)))continue;const card=el('article','');card.className='bed'+(b.visitId?' active':'');card.append(el('strong',b.label));const p=el('p',b.visitId?masked(b.name):b.readiness==='cleaning'?'정리 필요':b.readiness==='maintenance'?'점검 중':'비어 있음');p.className='patient';card.append(p);if(b.visitId)card.append(PTRoomWorkspace.finish(b,Date.now()+offset,Date.now()-lastSuccess>=15000));if(b.away)card.append(el('p','자리 비움 · '+b.away.reason));for(const t of b.therapies){let status=labels[t.status]||t.status;if(t.mode!=='check'&&t.status==='running'){const seconds=Math.max(0,Math.ceil((t.deadlineAt-Date.now()-offset)/1000));status=Math.floor(seconds/60)+':'+String(seconds%60).padStart(2,'0');}const row=el('div',t.label+' · '+status);row.className='treatment';card.append(row);}list.append(card);}renderInbox();updatePreview();updateControls();}
async function pollCalls(){const d=await api('/api/calls/pending?station=frontdesk&client='+encodeURIComponent(client));const active=new Set();for(const e of d.events||[]){if(!e.data?.id)continue;active.add(e.data.id);events.set(e.data.id,e);if(audio&&!(e.type==='call-response'&&e.data.status!=='reply')&&!spoken.has(e.data.id)&&!closed.has(e.data.id)){spoken.add(e.data.id);speak(message(e));}}for(const [id,e] of events)if(e.type!=='call-response'&&!active.has(id))events.delete(id);while(events.size>200)events.delete(events.keys().next().value);renderInbox();}
window.refoumRoomReplyManagement=(extra=[])=>{
 if(!userKey||!last?.capabilities?.receive)return false;
 window.PTCallReply.operations({station:signalStation,api,mask:privacy,legacy:[...Object.values(templates).map(text=>text.replace('{name}','환자분')),...extra]});
 return true;
};
let replyContext='';
let composingReply=false;
$('inbox').addEventListener('compositionstart',()=>{composingReply=true;});
$('inbox').addEventListener('compositionend',()=>{composingReply=false;queueMicrotask(renderInbox);});
function renderInbox(){
 const root=$('inbox'),station='frontdesk',actor=userKey;
 const signature=JSON.stringify([...events.values()].map(e=>[e.data.id,e.data.status,e.data.message,e.data.text]))+privacy+canCall()+[...closed].join(',');
 const context=JSON.stringify([station,actor,privacy]);
 if(replyContext===context&&(composingReply||signature===inboxSignature))return;
 const drafts=new Map();let focusedId,selection;
 if(replyContext===context){
  for(const card of root.querySelectorAll('[data-call-id]')){
   const input=card.querySelector('textarea');
   if(input){drafts.set(card.dataset.callId,window.PTCallReply.snapshot(card.querySelector('.call-notice-actions'))||input.value);if(input===document.activeElement){focusedId=card.dataset.callId;selection=[input.selectionStart,input.selectionEnd,input.selectionDirection];}}
  }
 }
 replyContext=context;
 inboxSignature=signature;root.replaceChildren();
 const rows=[...events.values()].filter(e=>!closed.has(e.data.id)&&!(e.type==='call-response'&&e.data.status!=='reply')).sort((a,b)=>b.data.at-a.data.at);
 $('inboxCount').textContent=String(rows.length);
 if(!rows.length)root.append(el('p','새 호출·답신이 없습니다.'));
 const toolbar=el('div','');toolbar.className='reply-ops-actions';
 if(actor&&last?.capabilities?.receive){
  const manage=el('button','답신 관리·기록');
  manage.onclick=()=>window.refoumRoomReplyManagement();
  toolbar.append(manage);
 }
 function mark(id,action){if(actor===userKey&&station===signalStation)return window.PTCallReply.track(api,station,id,action);}
 if(rows.length>1){const all=el('button','모두 닫기');all.onclick=()=>{for(const e of rows){closeEvent(e.data.id);if(e.type!=='treatment-end')void mark(e.data.id,'closed')?.catch(()=>{});}};toolbar.append(all);}
 root.append(toolbar);
 for(const e of rows){
  const card=el('article','');card.className='call-card call-notice'+(e.type==='treatment-end'?' treatment-notice':'');card.dataset.callId=e.data.id;
  window.PTCallReply.header(card,{sourceStation:e.data.sourceStation,at:e.data.at,message:message(e),
   title:e.type==='treatment-end'?'치료 종료 알림':e.type==='call-response'?'업무 답신':'수신 호출'});
  const actions=el('div','');actions.className='call-actions call-notice-actions';
  if(['queue-call','desk-call'].includes(e.type)&&!e.data.responseOnly){
   const replay=el('button','다시 듣기');replay.type='button';
   replay.onclick=()=>{if(!canCall()||actor!==userKey||!window.speechSynthesis)return;
    const voice=new SpeechSynthesisUtterance(message(e));voice.lang='ko-KR';
    voice.volume=Number($('signalSpeechVolume')?.value??100)/100;window.speechSynthesis.speak(voice);};
   card.append(replay);
  }
  const ref=e.data.responseOnly?null:e.type==='queue-call'?{queueId:e.data.queueId,calledAt:e.data.at}:e.type==='desk-call'?{callId:e.data.id,calledAt:e.data.at}:null;
  card.append(actions);
  window.PTCallReply.mount(actions,{id:e.data.id,ref,sourceStation:e.data.sourceStation,canReplySender:e.data.canReplySender,mode:station,draft:drafts.get(e.data.id),close:closeEvent,
   mark:e.type==='treatment-end'?null:action=>mark(e.data.id,action),
   manage:()=>window.refoumRoomReplyManagement(),loadPhrases:ref?()=>api('/api/reply-operations?station='+encodeURIComponent(station)):null,
   ack:e.type==='treatment-end'?()=>api('/api/treatment-notices/ack',{station,ids:[e.data.id]}):null,
   error:text=>{$('error').textContent=text;},
   canSend:()=>actor===userKey&&station==='frontdesk'&&canCall(),
   send:payload=>api(payload.replyScope==='sender'?'/api/queue/respond-origin':'/api/queue/respond',{...payload,station}),result:text=>{$('callResult').textContent=text;}});
  root.append(card);if(focusedId===e.data.id){const input=card.querySelector('textarea');if(input){input.focus({preventScroll:true});if(selection)input.setSelectionRange(...selection);}}
 }
}
function closeEvent(id){closed.add(id);while(closed.size>500)closed.delete(closed.values().next().value);if(userKey)store.set('refoum-reception-closed:'+userKey,JSON.stringify([...closed]));renderInbox();}
function speak(text){if(PTRoomWorkspace.isAway())return;if(!('speechSynthesis'in window))return;const u=new SpeechSynthesisUtterance(text);u.lang='ko-KR';u.volume=1;window.speechSynthesis.speak(u);}
function loadTemplate(){const kind=$('callKind').value;$('callTemplate').value=store.get('refoum-reception-template:'+kind)||templates[kind];updatePreview();}
function updatePreview(){$('callPreview').textContent=$('callTemplate').value.replace('{name}',privacy?'환자분':$('callName').value.trim()||'환자');}
async function publishPresence(){if(!last?.capabilities?.presence||!presenceChoice)return;await api('/api/radiology/status',{device,status:presenceChoice});lastPresence=Date.now();}
$('refresh').onclick=()=>refresh();$('privacy').onclick=()=>{privacy=!privacy;window.RF186?.privacy();store.set('refoum-reception-privacy',privacy?'on':'off');if('speechSynthesis'in window)window.speechSynthesis.cancel();render()};$('audio').onclick=()=>{audio=!audio;$('audio').textContent='호출 소리 '+(audio?'ON':'OFF');$('audio').setAttribute('aria-pressed',String(audio));if(audio){for(const id of events.keys())spoken.add(id);speak('안내데스크 호출 소리를 켰습니다.')}else if('speechSynthesis'in window)window.speechSynthesis.cancel()};
$('presence').onchange=async()=>{const previous=presenceChoice;presenceChoice=$('presence').value;try{await publishPresence();await refresh()}catch(e){presenceChoice=previous;$('presence').value=previous||'available';$('error').textContent=e.message}};
$('callKind').onchange=loadTemplate;for(const id of ['callName','callTemplate'])$(id).oninput=updatePreview;
let pendingAnnouncement=null;
const checkAnnouncement=el('button','전송 결과 확인');checkAnnouncement.type='button';checkAnnouncement.hidden=true;
$('callForm').append(checkAnnouncement);
checkAnnouncement.onclick=async()=>{
 const pending=pendingAnnouncement;
 if(!pending||pending.actor!==userKey||!canCall())return;
 try{const result=await api('/api/desk/call-receipt?id='+encodeURIComponent(pending.body.requestId));
  if(pending!==pendingAnnouncement||pending.actor!==userKey)return;
  if(result.found){pendingAnnouncement=null;checkAnnouncement.hidden=true;
   $('callResult').textContent='호출 저장 확인 · '+new Date(result.at).toLocaleTimeString('ko-KR');}
  else {const [name,template,kind,target]=JSON.parse(pending.intent);$('callName').value=name;$('callKind').value=kind;$('callTemplate').value=template;$('callTarget').value=target;updatePreview();$('callResult').textContent='저장 기록이 아직 없습니다. 원래 입력을 복원했습니다.';}
 }catch(error){$('error').textContent=error.message;}
};
$('callForm').onsubmit=async e=>{e.preventDefault();if(sending||!canCall())return;const kind=$('callKind').value,template=$('callTemplate').value.trim(),name=$('callName').value.normalize('NFC').trim();if(!name||template.split('{name}').length!==2||/[<>\r\n\x00-\x1f]/.test(template)){$('error').textContent='환자 이름과 {name}이 한 번 포함된 호출 문구를 확인하세요.';return}sending=true;updateControls();try{const actor=userKey;const intent=JSON.stringify([name,template,kind,$('callTarget').value,'frontdesk']);
 if(pendingAnnouncement?.actor!==userKey)pendingAnnouncement=null;
 if(pendingAnnouncement&&pendingAnnouncement.intent!==intent){$('error').textContent='이전 호출의 전송 결과를 먼저 확인하세요.';return;}
 if(!pendingAnnouncement){const match=await api('/api/desk/patient-match',{name,quick:true,chat:true});
 const {selectCallPatient}=await import('/fix67/transport.js');
 const identity=await selectCallPatient(name,match);
 if(!identity||actor!==userKey||!canCall())return;
 const {resolvedName,...ref}=identity;
 pendingAnnouncement={actor:userKey,intent,body:{requestId:crypto.randomUUID(),...ref,name:resolvedName,template,kind,targetStation:$('callTarget').value,sourceMode:'frontdesk',callKind:'patient'}};}
 const {sendPatientCall}=await import('/fix67/transport.js'),pending=pendingAnnouncement;
 const result=await sendPatientCall(body=>api('/api/desk/announce',body),id=>api('/api/desk/call-receipt?id='+encodeURIComponent(id)),pending.body,()=>pending===pendingAnnouncement&&actor===userKey);pendingAnnouncement=null;checkAnnouncement.hidden=true;store.set('refoum-reception-template:'+kind,template);$('callResult').textContent=result.replayed?'호출 저장을 확인했습니다.':result.delivered>0?'서버 전송 완료 · 수신 연결 '+result.delivered+'개. 실제 읽음·음성 재생 확인 전입니다.':'호출 저장 완료 · 수신 연결 대기 중입니다. 상대 PC의 접속과 수신 장소를 확인하세요.';}catch(err){if(!err.callOutcomeUnknown&&err.status>=400&&err.status<500&&err.status!==408)pendingAnnouncement=null;
 checkAnnouncement.hidden=!pendingAnnouncement;$('error').textContent=err.status?err.message:'전송 결과 확인이 필요합니다. 이미 전달됐을 수 있으므로 상대 PC를 확인한 뒤 다시 호출하세요.'}finally{sending=false;updateControls()}};
$('login').onsubmit=async e=>{e.preventDefault();try{await api('/api/auth/login',{email:$('user').value,password:$('password').value});$('password').value='';await refresh()}catch(err){$('password').value='';$('error').textContent=err.message}};
async function start(){try{const cfg=await api('/api/config');cloudEdition=cfg.cloudEdition===true||cfg.mode==='cloud';await refresh();}catch(err){$('error').textContent=err.message;}}loadTemplate();start();setInterval(()=>{if(cloudEdition!==null)refresh();else start()},5000);setInterval(()=>{render();updateControls()},1000);

$('finishFilter')?.addEventListener('input',render);

let deskMessages=null,deskMessageDialog=null;
const signalStation='frontdesk',deskMessagesPending=[];
function startDeskMessages(){
 if(deskMessages||window.chrome?.webview)return;
 deskMessages=new EventSource('/api/events?station=frontdesk&admission186=1&diag187=1');
 deskMessages.addEventListener('staff-message',event=>{
  try{const row=JSON.parse(event.data);if(!row.id||deskMessageDialog?.dataset.message===row.id||deskMessagesPending.some(x=>x.id===row.id))return;deskMessagesPending.push(row);openDeskMessage();}catch{}
 });
}
function stopDeskMessages(){window.RF186?.stop();
 deskMessages?.close();deskMessages=null;deskMessagesPending.length=0;
 if(deskMessageDialog?.open)deskMessageDialog.close();
}
function openDeskMessage(){
 if(deskMessageDialog?.open||!deskMessagesPending.length)return;
 const row=deskMessagesPending.shift(),dialog=document.createElement('dialog');
 deskMessageDialog=dialog;dialog.dataset.message=row.id;
 dialog.append(el('h2','안내데스크 업무 메시지'),el('p',privacy?'업무 메시지 도착 · 본문 가림':row.message));
 const button=el('button','읽음 확인');button.type='button';dialog.append(button);
 button.onclick=async()=>{button.disabled=true;try{await api('/api/staff/message/read',{id:row.id});dialog.close();}catch(error){button.textContent=error.message;button.disabled=false;}};
 dialog.addEventListener('close',()=>{dialog.remove();deskMessageDialog=null;openDeskMessage();},{once:true});
 document.body.append(dialog);dialog.showModal();
}
window.addEventListener('pagehide',stopDeskMessages);

(()=>{const filter=document.getElementById('finishFilter');if(!filter)return;const b=document.createElement('button');b.type='button';b.textContent='종료 표시 전환';b.onclick=()=>{const k='refoum-finish-simple';localStorage.setItem(k,localStorage.getItem(k)==='yes'?'no':'yes');render();};filter.after(b);})();
