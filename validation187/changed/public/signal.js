'use strict';
const $=id=>document.getElementById(id),templates={xray:'{name}님 물리치료 대기 중입니다.',carm:'{name}님 옷 갈아입고 대기해 주세요.',return:'{name}님 물리치료실로 들어오세요.'};
let cloudEdition=null,busy=false,sending=false,offset=0,last=null,lastSuccess=0,privacy=true,audio=false,signalSoundWanted=false,presenceChoice=null,lastPresence=0,userKey='',configVersion='',closed=new Set();const viewClient=crypto.randomUUID(),client=crypto.randomUUID(),events=new Map(),spoken=new Set();let inboxSignature='';
const store={get(k){try{return localStorage.getItem(k)}catch{return null}},set(k,v){try{localStorage.setItem(k,v)}catch{}}};
privacy=store.get('refoum-signal-privacy')!=='off';let signalStation=store.get('refoum-signal-station')||'therapy';if(!['therapy','manual','frontdesk','radiology'].includes(signalStation))signalStation='therapy';
const device=(()=>{let v=store.get('refoum-signal-device');if(!/^[a-f0-9-]{36}$/i.test(v||'')){v=crypto.randomUUID();store.set('refoum-signal-device',v)}return v})();
function el(tag,text){const n=document.createElement(tag);n.textContent=text;return n;}
function masked(s){return privacy?String(s).replace(/[\p{L}\p{N}]/gu,'○'):String(s);}
function message(e){const d=e.data;if(e.type==='treatment-end')return window.PTCallReply.treatment(d,privacy);if(privacy)return d.maskedMessage||'환자 호출이 도착했습니다. 상세는 환자명 가림을 해제하고 확인하세요.';return window.PTCallReply.noticeMessage(d,false,e.type);}
async function api(path,body){const r=await fetch(path,{cache:'no-store',signal:AbortSignal.timeout(12000),method:body?'POST':'GET',headers:body?{'Content-Type':'application/json','X-Care-Version':configVersion}:{},...(body?{body:JSON.stringify(body)}:{})});const d=await r.json();if(!r.ok)throw Object.assign(Error(d.error||'요청을 처리하지 못했습니다.'),{status:r.status});return d;}
function canCall(){return !!last?.capabilities?.call&&Date.now()-lastSuccess<15000;}
function updateControls(){$('send').disabled=sending||!canCall();$('presence').disabled=!last?.capabilities?.presence||Date.now()-lastSuccess>=15000;for(const b of $('inbox').querySelectorAll('[data-response]'))b.disabled=!canCall();$('privacy').textContent='환자명 가림 '+(privacy?'ON':'OFF');$('privacy').setAttribute('aria-pressed',String(privacy));}
const quickLayout=PTQuickLayout.setup(document),quickChanges=PTQuickLayout.tracker();
// A live board can finish refreshing before the single-row GET returns.
// Never overwrite a live row or acknowledge a different visit/work key.
async function dockApi187(path,body){
 const d=await api(path,body);
 if(body||d.conflict||!path.startsWith('/api/signal/dock-work?')||!last||!d.row)return d;
 const q=new URLSearchParams(path.split('?')[1]);
 const fresh=last.revision>d.revision||last.revision===d.revision&&last.serverAt>d.serverAt;
 if(fresh&&q.get('kind')===d.kind&&q.get('id')===d.id&&(last.work?.serial||0)>=d.workSerial){
  const rows=d.kind==='bed'?last.beds:last.quick?.queues;
  const r=rows?.find(x=>x.id===d.id);
  if(r&&(r.visitId||'')===q.get('visit')&&(r.workKey||'')===q.get('key')){
   return {...d,row:r,revision:last.revision,serverAt:last.serverAt,workSerial:last.work?.serial||0};
  }
 }
 return d;
}
const dockWork=PTDockWork.setup({getBoard:()=>Date.now()-lastSuccess<15000&&!$('error').textContent?last:null,getUser:()=>userKey,privateMode:()=>privacy,api:dockApi187,refresh,paint:render});
async function refresh(){if(busy)return;busy=true;try{const d=await api('/api/radiology/board?quick=1');if(!lastSuccess||Date.now()-lastSuccess>=15000||d.sync?.active&&!d.sync?.lastSeen)quickChanges.reset();last=d;if(d.capabilities)d.capabilities.presence=false;configVersion=d.version;offset=d.serverAt-Date.now();lastSuccess=Date.now();$('login').hidden=true;$('cloudAccess').hidden=true;$('error').textContent='';$('home').href='/';const lag=d.sync?.active?(d.sync.lastSeen?' · 자료 수신 '+new Date(d.sync.lastSeen).toLocaleString('ko-KR'):' · 자료 수신 대기'):'';$('status').textContent=(d.sync?.active?'클라우드 조회 전용':'서버 연결됨 · 3초 간격 갱신')+lag+' · 화면 확인 '+new Date(lastSuccess).toLocaleTimeString('ko-KR');$('readOnly').hidden=!d.readOnlyReason;$('readOnly').textContent=d.readOnlyReason?d.readOnlyReason+' · 호출·응답·자리 상태 변경은 내부망에서 진행하세요.':'';$('presenceStatus').textContent=d.presence?.unavailable?'자리 상태는 내부망에서 확인하세요.':d.presence?.devices?.length?'담당자: '+d.presence.devices.map(x=>x.label).join(' / '):'담당자 상태 등록 전';if(!userKey){const me=await api('/api/me');userKey=me.id;signalSoundWanted=store.get('refoum-signal-wants-sound:'+userKey)==='true';paintSignalSound();if($('quickWorkDefault'))$('quickWorkDefault').value=quickDefault();try{closed=new Set(JSON.parse(store.get('refoum-signal-closed:'+userKey)||'[]'))}catch{closed=new Set()}}quickLayout.account(userKey);quickChanges.update(d.beds,d.quick?.queues);render();if(d.capabilities?.receive){connectSignalEvents();await pollCalls();}else{closeSignalEvents();$('inbox').textContent='호출·답신은 병원 내부망에서 확인하세요.';$('inboxCount').textContent='—';}if(presenceChoice&&d.capabilities?.presence&&Date.now()-lastPresence>15000)await publishPresence();}catch(e){quickChanges.reset();quickLayout.offline();dockWork.reset();$('quickWorkspace').querySelectorAll('.quick-changed').forEach(card=>card.classList.remove('quick-changed'));$('error').textContent=e.message+' · 마지막 화면은 최신 상태가 아닐 수 있습니다.';if(e.status===401||e.status===403){$('login').hidden=cloudEdition!==false;$('cloudAccess').hidden=cloudEdition!==true;}if(e.status===401||e.status===403){closeSignalEvents();releaseSignalLease();last=null;events.clear();$('beds').replaceChildren();$('quickWorkQueueCards')?.replaceChildren();$('quickWorkDetail')?.close();quickControls?.close();$('inbox').replaceChildren();userKey='';pendingAnnouncement=null;checkAnnouncement.hidden=true;composingReply=false;closed.clear();audio=false;signalSoundWanted=false;stopSignalAudio();paintSignalSound();if('speechSynthesis'in window)window.speechSynthesis.cancel();}}finally{busy=false;updateControls();}}
function render(){if(!last)return;dockWork.bar();openDockWorkLink();const current=Date.now()-lastSuccess<15000&&!$('error').textContent;if(current)quickLayout.metrics(last.beds,last.quick?.queues||[],Date.now()+offset);else quickLayout.offline();if(typeof PTQuickWork!=='undefined'&&quickControls?.held()){renderInbox();updatePreview();updateControls();return;}const list=$('beds'),focused=document.activeElement?.dataset?.quickCard;list.replaceChildren();const terms=($('finishFilter')?.value||'').toLowerCase().split(',').map(q=>q.trim()).filter(Boolean);const labels={ready:'미시작',running:'진행 중',paused:'일시정지',completed:'종료',stopped:'중단',cancelled:'취소'};for(const b of last.beds){if(!dockWork.visible(b))continue;if(terms.length&&!terms.some(q=>(b.label+' '+(privacy?'':b.name)).toLowerCase().includes(q)))continue;const card=el('article','');card.className='bed'+(b.visitId?' active':'');tagQuickCard(card,'bed',b);card.classList.toggle('quick-changed',current&&quickChanges.marked('bed',b.id));const title=el('strong',b.label);title.title=b.label;card.append(title);
 if(b.visitId){const active=b.therapies.some(t=>t.status==='running'),paused=b.therapies.some(t=>t.status==='paused');const state=el('span',b.away?'자리 비움':active?'치료 중':paused?'일시정지':'입실');state.className='quick-bed-state';card.append(state);}
 const p=el('p',b.visitId?masked(b.name):b.readiness==='cleaning'?'정리 필요':b.readiness==='maintenance'?'점검 중':'비어 있음');p.className='patient';p.title=p.textContent;card.append(p);if(b.visitId){const finish=PTRoomWorkspace.finish(b,Date.now()+offset,Date.now()-lastSuccess>=15000);finish.classList.add('quick-bed-finish');card.append(finish);if(b.staffName){const staff=el('p',b.staffName);staff.className='quick-bed-staff';staff.title=b.staffName;card.append(staff);}const select=el('button','호출 이름 선택');select.type='button';select.disabled=privacy;select.dataset.quickTip='이름을 호출 입력칸에 넣습니다.';select.onclick=()=>{$('callName').value=b.name;updatePreview();$('callName').focus()};card.append(select);}if(b.away)card.append(el('p','자리 비움 · '+b.away.reason));for(const t of b.therapies){let status=labels[t.status]||t.status;if(t.mode!=='check'&&t.status==='running'){const seconds=Math.max(0,Math.ceil((t.deadlineAt-Date.now()-offset)/1000));status=Math.floor(seconds/60)+':'+String(seconds%60).padStart(2,'0');}const row=el('div',t.label+' · '+status);row.title=row.textContent;row.className='treatment'+(['running','paused'].includes(t.status)?' quick-treatment-current':'');card.append(row);}dockWork.annotate(card,b);list.append(card);}renderQuickQueue(terms);if(quickDetailTarget&&!quickRow(quickDetailTarget))$('quickWorkDetail')?.close();if(focused)[...document.querySelectorAll('[data-quick-card]')].find(x=>x.dataset.quickCard===focused)?.focus({preventScroll:true});renderInbox();updatePreview();updateControls();}
async function pollCalls(){const station=signalStation,account=userKey;const d=await api('/api/calls/pending?station='+encodeURIComponent(signalStation)+'&client='+encodeURIComponent(viewClient));if(station!==signalStation||account!==userKey)return;const active=new Set();for(const e of d.events||[]){if(!e.data?.id)continue;active.add(e.data.id);events.set(e.data.id,e);if(audio&&!(e.type==='call-response'&&e.data.status!=='reply')&&!spoken.has(e.data.id)&&!closed.has(e.data.id)){spoken.add(e.data.id);signalSound(message(e),e.data.id,e.type==='treatment-end');}}for(const [id,e] of events)if(e.type!=='call-response'&&e.type!=='treatment-end'&&!active.has(id))events.delete(id);while(events.size>200)events.delete(events.keys().next().value);await pollSignalTreatments();renderInbox();}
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
 const root=$('inbox'),station=signalStation,actor=userKey;
 const signature=JSON.stringify([...events.values()].map(e=>[e.data.id,e.data.status,e.data.message,e.data.text]))+privacy+canCall()+[...closed].join(',');
 const context=JSON.stringify([station,actor,privacy,canCall()]);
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
   loadPhrases:ref?()=>api('/api/reply-operations?station='+encodeURIComponent(station)):null,
   ack:e.type==='treatment-end'?()=>api('/api/treatment-notices/ack',{station,ids:[e.data.id]}):null,
   error:text=>{$('error').textContent=text;},
   canSend:()=>actor===userKey&&station===signalStation&&canCall(),
   send:payload=>api(payload.replyScope==='sender'?'/api/queue/respond-origin':'/api/queue/respond',{...payload,station}),result:text=>{$('callResult').textContent=text;}});
  root.append(card);if(focusedId===e.data.id){const input=card.querySelector('textarea');if(input){input.focus({preventScroll:true});if(selection)input.setSelectionRange(...selection);}}
 }
}
function closeEvent(id){closed.add(id);while(closed.size>500)closed.delete(closed.values().next().value);if(userKey)store.set('refoum-signal-closed:'+userKey,JSON.stringify([...closed]));renderInbox();}
function speakLegacy(text){if(!('speechSynthesis'in window))return;const u=new SpeechSynthesisUtterance(text);u.lang='ko-KR';u.volume=1;window.speechSynthesis.speak(u);}
function loadTemplate(){const kind=$('callKind').value;$('callTemplate').value=store.get('refoum-signal-template:'+kind)||templates[kind];updatePreview();}
function updatePreview(){$('callPreview').textContent=$('callTemplate').value.replace('{name}',privacy?'환자분':$('callName').value.trim()||'환자');}
async function publishPresence(){if(!last?.capabilities?.presence||!presenceChoice)return;await api('/api/radiology/status',{device,status:presenceChoice});lastPresence=Date.now();}
$('refresh').onclick=()=>refresh();$('privacy').onclick=()=>{stopSignalAudio();privacy=!privacy;window.RF186?.privacy();quickControls?.close();$('quickWorkDetail')?.close();dockWork.reset();store.set('refoum-signal-privacy',privacy?'on':'off');if('speechSynthesis'in window)window.speechSynthesis.cancel();render()};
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
$('callForm').onsubmit=async e=>{e.preventDefault();if(sending||!canCall())return;const kind=$('callKind').value,template=$('callTemplate').value.trim(),name=$('callName').value.normalize('NFC').trim();if(!name||template.split('{name}').length!==2||/[<>\r\n\x00-\x1f]/.test(template)){$('error').textContent='환자 이름과 {name}이 한 번 포함된 호출 문구를 확인하세요.';return}sending=true;updateControls();try{const actor=userKey;const intent=JSON.stringify([name,template,kind,$('callTarget').value,signalStation]);
 if(pendingAnnouncement?.actor!==userKey)pendingAnnouncement=null;
 if(pendingAnnouncement&&pendingAnnouncement.intent!==intent){$('error').textContent='이전 호출의 전송 결과를 먼저 확인하세요.';return;}
 if(!pendingAnnouncement){const match=await api('/api/desk/patient-match',{name});
 const {selectCallPatient}=await import('/fix67/transport.js');
 const identity=await selectCallPatient(name,match);
 if(!identity||actor!==userKey||!canCall())return;
 const {resolvedName,...ref}=identity;
 pendingAnnouncement={actor:userKey,intent,body:{requestId:crypto.randomUUID(),...ref,name:resolvedName,template,kind,targetStation:$('callTarget').value,sourceMode:signalStation,callKind:'patient'}};}
 const {sendPatientCall}=await import('/fix67/transport.js'),pending=pendingAnnouncement;
 const result=await sendPatientCall(body=>api('/api/desk/announce',body),id=>api('/api/desk/call-receipt?id='+encodeURIComponent(id)),pending.body,()=>pending===pendingAnnouncement&&actor===userKey);pendingAnnouncement=null;checkAnnouncement.hidden=true;store.set('refoum-signal-template:'+kind,template);$('callResult').textContent=result.replayed?'호출 저장을 확인했습니다.':result.delivered>0?'서버 전송 완료 · 수신 연결 '+result.delivered+'개. 실제 읽음·음성 재생 확인 전입니다.':'호출 저장 완료 · 수신 연결 대기 중입니다. 상대 PC의 접속과 수신 장소를 확인하세요.';}catch(err){if(err.status>=400&&err.status<500&&![408,429].includes(err.status))pendingAnnouncement=null;
 checkAnnouncement.hidden=!pendingAnnouncement;$('error').textContent=err.status?err.message:'전송 결과 확인이 필요합니다. 이미 전달됐을 수 있으므로 상대 PC를 확인한 뒤 다시 호출하세요.'}finally{sending=false;updateControls()}};
$('login').onsubmit=async e=>{e.preventDefault();try{await api('/api/auth/login',{email:$('user').value,password:$('password').value});$('password').value='';await refresh()}catch(err){$('password').value='';$('error').textContent=err.message}};
async function start(){try{const cfg=await api('/api/config');cloudEdition=cfg.cloudEdition===true||cfg.mode==='cloud';await refresh();}catch(err){$('error').textContent=err.message;}}loadTemplate();start();setInterval(()=>{if(cloudEdition!==null)refresh();else start()},3000);setInterval(()=>{render();updateControls()},1000);

// Dedicated Mac/web Signal workspace. No patient state is written by background polling.
const signalBell=new PTCallAudio.Player(()=>new (window.AudioContext||window.webkitAudioContext)());let signalAudioChain=Promise.resolve();
let signalPhrases=[];const defaultSignalPhrases=[['대기','{name}님 물리치료 대기 중입니다.','therapy'],['입실','{name}님 치료실로 들어오세요.','therapy'],['환복','{name}님 옷 갈아입고 대기해 주세요.','frontdesk'],['복귀','{name}님 치료가 끝나 안내데스크로 이동합니다.','frontdesk']];
function signalLevel(id,fallback){const n=Number(store.get(id));return store.get(id)===null?fallback:Math.min(100,Math.max(0,Number.isFinite(n)?n:fallback));}
function signalAudioSettings(treatment=false){const speechActive=!treatment&&Number($('signalSpeechVolume').value)>0&&!!window.speechSynthesis&&typeof SpeechSynthesisUtterance!=='undefined';signalBell.setPreset($('signalTone').value);signalBell.configure(Number($('signalToneVolume').value)*(speechActive ? 0.45 : 1));}
$('signalTone').value=store.get('refoum-signal-tone')||'rise';$('signalToneVolume').value=signalLevel('refoum-signal-tone-volume',55);$('signalSpeechVolume').value=signalLevel('refoum-signal-speech-volume',100);signalAudioSettings();
function signalLeaseKey(account=userKey,station=signalStation){return 'refoum-web-signal-receiver:'+account+':'+station;}
function signalLease(){try{if(audio&&userKey&&last?.capabilities?.receive&&Date.now()-lastSuccess<15000&&signalBell.context?.state==='running'&&(Number($('signalToneVolume').value)>0||Number($('signalSpeechVolume').value)>0&&!!window.speechSynthesis)){const key=signalLeaseKey(),other=JSON.parse(store.get(key)||'null');if(!other||other.owner===client||Date.now()-other.at>=8000)store.set(key,JSON.stringify({owner:client,at:Date.now()}));}else releaseSignalLease();}catch{}}
function releaseSignalLease(){try{const k=signalLeaseKey(),v=JSON.parse(store.get(k)||'null');if(v?.owner===client)localStorage.removeItem(k);}catch{}}
window.addEventListener('pagehide',()=>{releaseSignalLease();stopSignalAudio()});setInterval(signalLease,2000);
async function signalReceipt(id,audioOk){if(!id)return;try{await api('/api/calls/received',{client,station:signalStation,ids:[id],receiverDevice:device,audioOk})}catch(e){$('error').textContent='호출 수신은 표시됐지만 수신 확인 저장을 재확인해야 합니다. '+e.message;}}
let audioEpoch=0,finishSpeech=null;
function stopSignalAudio(){
 audioEpoch++;
 signalBell.stop();
 if(finishSpeech)finishSpeech(false);
 window.speechSynthesis?.cancel();
}
function signalSound(text,id,treatment=false,preview=false){
 const epoch=audioEpoch,account=userKey,station=signalStation;
 const active=()=>epoch===audioEpoch&&account===userKey&&station===signalStation&&(preview||audio)&&(!id||!closed.has(id));
 signalAudioChain=signalAudioChain.catch(()=>{}).then(async()=>{
  if(!active())return;
  try{
   const other=JSON.parse(store.get(signalLeaseKey(account,station))||'null');
   if(!preview&&other&&other.owner!==client&&Date.now()-other.at<8000)return;
   await signalBell.unlock();
   if(!active())return;
   signalAudioSettings(treatment);
   const seconds=signalBell.play();
   if(seconds)await new Promise(resolve=>setTimeout(resolve,(seconds+.1)*1000));
   if(!active())return;
   const volume=Number($('signalSpeechVolume').value)/100;
   if(!volume||!window.speechSynthesis||typeof SpeechSynthesisUtterance==='undefined'){
    if(!treatment)await signalReceipt(id,seconds>0);
    return;
   }
   await new Promise(resolve=>{
    const utterance=new SpeechSynthesisUtterance(text);
    utterance.lang='ko-KR';utterance.volume=volume;utterance.rate=.92;
    const finish=ok=>{
     if(finishSpeech!==finish)return;
     finishSpeech=null;clearTimeout(timer);
     if(active()&&!treatment)void signalReceipt(id,ok||seconds>0);
     resolve();
    };
    const timer=setTimeout(()=>{if(finishSpeech===finish){finish(false);window.speechSynthesis.cancel();}},60000);
    finishSpeech=finish;utterance.onend=()=>finish(true);utterance.onerror=()=>finish(false);
    try{window.speechSynthesis.speak(utterance);}catch(error){$('error').textContent='호출 음성 재생 실패 · '+error.message;finish(false);}
   });
  }catch(error){
   if(!active())return;
   $('error').textContent='호출 음성 재생 실패 · '+error.message;
   if(!treatment)await signalReceipt(id,false);
  }
 });
 return signalAudioChain;
}
async function pollSignalTreatments(){if(!['therapy','manual'].includes(signalStation))return;const station=signalStation,account=userKey;try{const d=await api('/api/treatment-notices?station='+station);if(station!==signalStation||account!==userKey)return;const active=new Set();for(const e of d.events||[]){if(!e.data?.id)continue;active.add(e.data.id);const item={...e,type:'treatment-end'};events.set(e.data.id,item);if(audio&&!(e.type==='call-response'&&e.data.status!=='reply')&&!spoken.has(e.data.id)&&!closed.has(e.data.id)){spoken.add(e.data.id);signalSound(message(item),e.data.id,true);}}for(const [id,e]of events)if(e.type==='treatment-end'&&!active.has(id))events.delete(id);}catch(e){$('error').textContent='치료 종료 알림 연결 확인 필요 · '+e.message;}}
$('signalStation').value=signalStation;$('signalStation').onchange=()=>{stopSignalAudio();releaseSignalLease();signalStation=$('signalStation').value;store.set('refoum-signal-station',signalStation);events.clear();spoken.clear();inboxSignature='';last=null;lastSuccess=0;quickChanges.reset();quickLayout.offline();dockWork.reset();window.speechSynthesis?.cancel();signalBell.stop();updateControls();void refresh()};
function paintSignalSound(){const button=$('audio');button.textContent=audio?'호출 소리 ON':signalSoundWanted?'호출 소리 켜기 · 일시 중지':'호출 소리 켜기';button.setAttribute('aria-pressed',String(audio));}
let signalUnlock=null,signalRestoreAt=Date.now();
function saveSignalSound(wanted){signalSoundWanted=wanted;if(userKey)store.set('refoum-signal-wants-sound:'+userKey,String(wanted));paintSignalSound();}
function activateSignalSound(manual=false){
 if(audio||!userKey||!last?.capabilities?.receive||!manual&&!signalSoundWanted)return;
 if(signalUnlock)return signalUnlock;
 const account=userKey,station=signalStation;
 signalUnlock=signalBell.unlock().then(()=>{
  if(!signalSoundWanted||account!==userKey||station!==signalStation)return;
  audio=true;paintSignalSound();signalAudioSettings();signalLease();
  const at=Date.now(),pending=[...events.values()].filter(e=>Number.isFinite(e.data?.at)&&e.data.at>=signalRestoreAt&&at-e.data.at<=60000);
  if(!pending.length&&manual){for(const id of events.keys())spoken.add(id);signalSound('시그널 호출 소리를 켰습니다.');}
  else for(const e of pending){if(!spoken.has(e.data.id)&&!closed.has(e.data.id)&&!(e.type==='call-response'&&e.data.status!=='reply')){spoken.add(e.data.id);signalSound(message(e),e.data.id,e.type==='treatment-end');}}
 }).catch(e=>{audio=false;paintSignalSound();$('error').textContent=e.message;}).finally(()=>{signalUnlock=null;});
 return signalUnlock;
}
$('audio').onclick=()=>{if(audio){audio=false;saveSignalSound(false);releaseSignalLease();stopSignalAudio();}else{saveSignalSound(true);void activateSignalSound(true);}};
for(const event of ['pointerdown','keydown'])document.addEventListener(event,e=>{if(e.isTrusted&&!e.target.closest?.('#audio'))void activateSignalSound();},{capture:true});
window.addEventListener('pageshow',()=>paintSignalSound());
function validSignalPhrases(rows){if(!Array.isArray(rows)||rows.length>12||rows.length<1)throw Error('문구 버튼은 1~12개입니다.');return rows.map(row=>{if(!Array.isArray(row)||row.length!==3)throw Error('표시 | 문구 | 구역 형식을 확인하세요.');const [label,text,target]=row.map(x=>String(x).trim()),count=typeof Intl.Segmenter==='function'?[...new Intl.Segmenter('ko',{granularity:'grapheme'}).segment(label)].length:Array.from(label).length;if(count<1||count>3||/[<>\r\n]/.test(label)||text.length>120||text.split('{name}').length!==2||/[<>\r\n\x00-\x1f]/.test(text)||!['therapy','manual','frontdesk','radiology'].includes(target))throw Error('표시는 1~3글자·아이콘, 문구는 {name} 한 번, 올바른 구역을 입력하세요.');return [label,text,target]});}
function paintSignalPhrases(){const root=$('signalQuickButtons');root.replaceChildren();for(const [label,template,target]of signalPhrases){const b=el('button',label);b.type='button';b.title=template+' → '+target;b.setAttribute('aria-label',label+' · '+template);b.onclick=()=>{if(!canCall()){$('error').textContent='로그인과 최신 연결을 확인하세요.';return;}if(!$('callName').value.trim()){$('callName').focus();$('error').textContent='호출할 환자 이름을 먼저 확인하세요.';return;}$('callTemplate').value=template;$('callTarget').value=target;$('callKind').value='xray';updatePreview();$('callForm').requestSubmit();};root.append(b);}}
try{signalPhrases=validSignalPhrases(JSON.parse(store.get('refoum-signal-phrases')||'null'))}catch{signalPhrases=defaultSignalPhrases;}$('signalPhraseConfig').value=signalPhrases.map(row=>row.join(' | ')).join('\n');paintSignalPhrases();
$('saveSignalSettings').onclick=()=>{try{signalPhrases=validSignalPhrases($('signalPhraseConfig').value.split(/\r?\n/).filter(x=>x.trim()).map(x=>x.split('|')));store.set('refoum-signal-phrases',JSON.stringify(signalPhrases));store.set('refoum-signal-tone',$('signalTone').value);store.set('refoum-signal-tone-volume',$('signalToneVolume').value);store.set('refoum-signal-speech-volume',$('signalSpeechVolume').value);signalAudioSettings();paintSignalPhrases();$('callResult').textContent='문구·소리 설정을 이 기기에 저장했습니다.';}catch(e){$('error').textContent=e.message}};
$('signalAudioTest').onclick=async()=>{const button=$('signalAudioTest');button.disabled=true;try{await signalSound('가상 환자님 물리치료실로 들어오세요.',null,false,true);}finally{button.disabled=false;}};

let signalEvents=null,signalEventKey='';
function closeSignalEvents(){window.RF186?.stop();signalEvents?.close();signalEvents=null;signalEventKey='';}
function connectSignalEvents(){const key=userKey+':'+signalStation;if(signalEvents&&signalEventKey===key)return;closeSignalEvents();signalEventKey=key;signalEvents=new EventSource('/api/events?station='+encodeURIComponent(signalStation)+(window.RF186?'&admission186=1&diag187=1':''));window.RF186?.connect({station:signalStation,source:signalEvents,api,mask:()=>privacy,sound:()=>audio?Number($('signalToneVolume')?.value||0)/100:0});for(const type of ['queue-call','desk-call','call-response','treatment-end'])signalEvents.addEventListener(type,event=>{try{const data=JSON.parse(event.data);if(!data?.id||type==='call-response'&&data.status!=='reply'||closed.has(data.id))return;const item={type,data};events.set(data.id,item);if(audio&&!spoken.has(data.id)){spoken.add(data.id);signalSound(message(item),data.id,type==='treatment-end');}renderInbox();}catch{void refresh()}});signalEvents.addEventListener('update',()=>refresh());signalEvents.addEventListener('maintenance',()=>{lastSuccess=0;updateControls();$('error').textContent='서버 업데이트 상태를 확인 중입니다. 변경 작업은 잠시 기다려 주세요.';});signalEvents.onopen=()=>refresh();signalEvents.onerror=()=>{$('status').textContent='실시간 연결 재시도 중 · 누락 호출 조회 유지';};}
window.addEventListener('pagehide',closeSignalEvents);

$('finishFilter')?.addEventListener('input',()=>{quickControls?.close();render();});


function quickDefault(){const value=store.get('refoum-signal-quick-action:'+userKey);return typeof PTQuickWork!=='undefined'&&PTQuickWork.defaults.includes(value)?value:'detail';}
function tagQuickCard(card,kind,row){
 card.tabIndex=0;card.dataset.quickCard=kind+':'+row.id;card.dataset.kind=kind;card.dataset.id=row.id;card.dataset.visit=row.visitId||'';
 card.setAttribute('aria-label',(row.label||'입실 대기')+(row.name&&!privacy?' · '+row.name:''));
}
function renderQuickQueue(terms){
 const section=$('quickWorkQueue'),list=$('quickWorkQueueCards');
 if(!section||!list)return;
 const queue=last?.quick?.queues||[];section.hidden=!queue.some(dockWork.visible);$('quickEmptyQueue').hidden=!section.hidden||!!$('error').textContent;list.replaceChildren();
 for(const [index,row] of queue.entries()){
  if(!dockWork.visible(row))continue;
  if(terms.length&&(privacy||!terms.some(q=>(row.name+' '+row.chart).toLowerCase().includes(q))))continue;
  const card=el('article','');card.className='bed';tagQuickCard(card,'queue',row);card.classList.toggle('quick-changed',quickChanges.marked('queue',row.id));
  const position=index+1;
  const minutes=row.createdAt?Math.max(0,Math.floor((Date.now()+offset-Number(row.createdAt))/60000)):null;
  if(minutes!==null&&minutes>=(row.waitWarningMinutes||20))card.classList.add('quick-wait-long');
  const state=row.away?'자리 비움':row.response==='ready'?'입실 가능':row.response==='hold'?'보류':'대기';
  const waiting=minutes!==null&&Number.isFinite(minutes)?minutes+'분 · '+state:state;
  card.append(el('strong',position+' · '+(privacy?'대기 환자':row.name)),el('p',row.plannedTreatmentLabel||'입실 대기'),el('time',waiting));
  dockWork.annotate(card,row);
  const r=window.RF186?.find(row.id);
  if(r&&!privacy&&signalStation==='therapy'&&canCall()){
   const b=el('button',r.status==='sent'?'요청 취소':r.status==='back'?'지금 호출':r.status==='moving'?'환자 이동 중':r.status==='away'?RF186.label(r):'호출');
   b.type='button';b.disabled=r.status==='moving'||r.status==='away'||r.blocked&&!r.automatic;
   b.onclick=async e=>{e.stopPropagation();b.disabled=true;try{
    if(r.status==='sent')await RF186.send('cancel',r.queueId,{calledAt:r.calledAt});
    else await RF186.callRow(r);
   }catch(err){$('callResult').textContent=err.message}finally{b.disabled=false}};
   if(r.status==='sent')card.append(el('small',RF186.label(r)));
   card.append(b);
  }
  list.append(card);
 }
}
document.addEventListener('rf186change',()=>{if(last&&signalStation==='therapy')renderQuickQueue(($('finishFilter')?.value||'').toLowerCase().split(/\s+/).filter(Boolean))});
function quickRow(card){
 const {kind,id,visit}=card.dataset;
 return kind==='bed'?last?.beds.find(b=>b.id===id&&(b.visitId||'')===visit):last?.quick?.queues.find(q=>q.id===id&&q.status==='waiting');
}
function quickOptions(card){
 const row=quickRow(card),kind=card.dataset.kind,view=!!userKey&&Date.now()-lastSuccess<15000&&!$('error').textContent;
 const work=view?dockWork.actions(kind,row,last?.work,privacy):[];
 return [...PTQuickWork.available(kind,row,{view,edit:!!last?.quick?.edit,message:!!last?.quick?.message}).filter(a=>a!=='memo'||!work.includes('work-memo')),...work];
}
let quickDetailTarget=null,quickDetailEpoch=0;
async function chooseQuick(card,action){
 const row=quickRow(card),choices=quickOptions(card);
 if(action==='default'){const d=quickDefault(),resolved=d==='memo'&&choices.includes('work-memo')?'work-memo':d;action=choices.includes(resolved)?resolved:'detail';}
 if(!row||!choices.includes(action))return;
 const {kind,id,visit}=card.dataset;
 if(action.startsWith('work-')){await dockWork.open(kind,row,action);return;}
 if(action==='detail'){
  const dialog=$('quickWorkDetail'),heading=$('quickWorkDetailTitle'),body=$('quickWorkDetailBody'),actor=userKey,epoch=++quickDetailEpoch;
  quickDetailTarget=card;
  heading.textContent=kind==='bed'?row.label+' · 상세':'입실 대기 상세';
  body.textContent=(privacy?'환자 정보 가림':row.name||'비어 있음')+(row.plannedTreatmentLabel?'\n예정 치료 · '+row.plannedTreatmentLabel:'');
  if(kind==='bed'&&row.therapies?.length)body.textContent+='\n'+row.therapies.map(t=>t.label).join(' · ');
  $('dockWorkTools').hidden=!last?.work?.enabled;
  $('dockWorkTools').onclick=()=>{dialog.close();dockWork.open(kind,row,'work-tools');};
  if(!dialog.open)dialog.showModal();
  if(!privacy&&(visit||kind==='queue')&&last?.quick&&last?.capabilities?.receive){
   const params=new URLSearchParams({kind,id,visit});
   try{const result=await api('/api/signal/dock-detail?'+params);if(epoch===quickDetailEpoch&&userKey===actor&&dialog.open&&quickRow(card)&&!privacy)body.textContent+='\n담당자 · '+(result.staff||'미지정')+'\n메모 · '+(result.note||'없음');}
   catch(e){if(epoch===quickDetailEpoch&&dialog.open&&userKey===actor)body.textContent=e.status===409?'환자 상태가 변경되었습니다. 다시 선택하세요.':'상세를 갱신하지 못했습니다.';}
  }
  return;
 }
 const params=new URLSearchParams({quickWork:action,kind,id,visit});
 window.open('/?'+params,'_blank','noopener');
}
const quickControls=$('finishFilter')&&document.querySelector?.('.signal-beds')&&typeof PTQuickWork!=='undefined'?
 PTQuickWork.setup({container:document.querySelector('.signal-beds'),search:$('finishFilter'),choose:chooseQuick,getOptions:quickOptions}):null;
$('quickWorkDetail')?.addEventListener('close',()=>{const old=quickDetailTarget;quickDetailTarget=null;quickDetailEpoch++;if(old)[...document.querySelectorAll('[data-quick-card]')].find(x=>x.dataset.quickCard===old.dataset.quickCard)?.focus({preventScroll:true});});
$('quickWorkHelpButton')?.addEventListener('click',()=>$('quickWorkHelp').showModal());
$('quickWorkDefault')?.addEventListener('change',e=>{if(userKey&&PTQuickWork.defaults.includes(e.target.value))store.set('refoum-signal-quick-action:'+userKey,e.target.value);});

function openDockWorkLink(){
 if(!last?.work?.enabled||!userKey)return;
 const url=new URL(location.href),p=url.searchParams,kind=p.get('dockKind'),id=p.get('dockId'),visit=p.get('dockVisit')||'';
 if(!['queue','bed'].includes(kind)||!id)return;
 for(const field of ['dockKind','dockId','dockVisit'])p.delete(field);
 history.replaceState(history.state,'',url);
 const row=(kind==='bed'?last.beds:last.quick.queues).find(r=>r.id===id&&(r.visitId||'')===visit);
 document.querySelector('.signal-beds').open=true;
 if(row)dockWork.open(kind,row,'work-tools');
 else $('dockWorkFeedback').textContent='대상이 이동하거나 종료되었습니다. 현황에서 다시 선택하세요.';
}
