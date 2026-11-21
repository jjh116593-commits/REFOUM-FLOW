'use strict';
const $=id=>document.getElementById(id),templates={xray:'{name}님 물리치료 대기 중입니다.',carm:'{name}님 옷 갈아입고 대기해 주세요.',return:'{name}님 물리치료실로 들어오세요.'};
let cloudEdition=null,busy=false,sending=false,offset=0,last=null,lastSuccess=0,privacy=true,audio=false,presenceChoice=null,lastPresence=0,userKey='',configVersion='',closed=new Set();const viewClient=crypto.randomUUID(),client=crypto.randomUUID(),events=new Map(),spoken=new Set();let inboxSignature='';
const store={get(k){try{return localStorage.getItem(k)}catch{return null}},set(k,v){try{localStorage.setItem(k,v)}catch{}}};
privacy=store.get('refoum-signal-privacy')!=='off';let signalStation=store.get('refoum-signal-station')||'therapy';if(!['therapy','manual','frontdesk','radiology'].includes(signalStation))signalStation='therapy';
const device=(()=>{let v=store.get('refoum-signal-device');if(!/^[a-f0-9-]{36}$/i.test(v||'')){v=crypto.randomUUID();store.set('refoum-signal-device',v)}return v})();
function el(tag,text){const n=document.createElement(tag);n.textContent=text;return n;}
function masked(s){return privacy?String(s).replace(/[\p{L}\p{N}]/gu,'○'):String(s);}
function message(e){const d=e.data;if(e.type==='treatment-end')return window.PTCallReply.treatment(d,privacy);if(privacy)return d.maskedMessage||'환자 호출이 도착했습니다. 상세는 환자명 가림을 해제하고 확인하세요.';return d.message||d.text||(d.name?d.name+'님 대기 중입니다.':'환자 호출을 확인하세요.');}
async function api(path,body){const r=await fetch(path,{cache:'no-store',method:body?'POST':'GET',headers:body?{'Content-Type':'application/json','X-Care-Version':configVersion}:{},...(body?{body:JSON.stringify(body)}:{})});const d=await r.json();if(!r.ok)throw Object.assign(Error(d.error||'요청을 처리하지 못했습니다.'),{status:r.status});return d;}
function canCall(){return !!last?.capabilities?.call&&Date.now()-lastSuccess<15000;}
function updateControls(){$('send').disabled=sending||!canCall();$('presence').disabled=!last?.capabilities?.presence||Date.now()-lastSuccess>=15000;for(const b of $('inbox').querySelectorAll('[data-response]'))b.disabled=!canCall();$('privacy').textContent='환자명 가림 '+(privacy?'ON':'OFF');$('privacy').setAttribute('aria-pressed',String(privacy));}
const quickLayout=PTQuickLayout.setup(document),quickChanges=PTQuickLayout.tracker();
const dockWork=PTDockWork.setup({getBoard:()=>Date.now()-lastSuccess<15000&&!$('error').textContent?last:null,getUser:()=>userKey,privateMode:()=>privacy,api,refresh,paint:render});
async function refresh(){if(busy)return;busy=true;try{const d=await api('/api/radiology/board?quick=1');if(!lastSuccess||Date.now()-lastSuccess>=15000||d.sync?.active&&!d.sync?.lastSeen)quickChanges.reset();last=d;if(d.capabilities)d.capabilities.presence=false;configVersion=d.version;offset=d.serverAt-Date.now();lastSuccess=Date.now();$('login').hidden=true;$('cloudAccess').hidden=true;$('error').textContent='';$('home').href='/';const lag=d.sync?.active?(d.sync.lastSeen?' · 자료 수신 '+new Date(d.sync.lastSeen).toLocaleString('ko-KR'):' · 자료 수신 대기'):'';$('status').textContent=(d.sync?.active?'클라우드 조회 전용':'서버 연결됨 · 3초 간격 갱신')+lag+' · 화면 확인 '+new Date(lastSuccess).toLocaleTimeString('ko-KR');$('readOnly').hidden=!d.readOnlyReason;$('readOnly').textContent=d.readOnlyReason?d.readOnlyReason+' · 호출·응답·자리 상태 변경은 내부망에서 진행하세요.':'';$('presenceStatus').textContent=d.presence?.unavailable?'자리 상태는 내부망에서 확인하세요.':d.presence?.devices?.length?'담당자: '+d.presence.devices.map(x=>x.label).join(' / '):'담당자 상태 등록 전';if(!userKey){const me=await api('/api/me');userKey=me.id;if($('quickWorkDefault'))$('quickWorkDefault').value=quickDefault();try{closed=new Set(JSON.parse(store.get('refoum-signal-closed:'+userKey)||'[]'))}catch{closed=new Set()}}quickLayout.account(userKey);quickChanges.update(d.beds,d.quick?.queues);render();if(d.capabilities?.receive){connectSignalEvents();await pollCalls();}else{closeSignalEvents();$('inbox').textContent='호출·답신은 병원 내부망에서 확인하세요.';$('inboxCount').textContent='—';}if(presenceChoice&&d.capabilities?.presence&&Date.now()-lastPresence>15000)await publishPresence();}catch(e){quickChanges.reset();quickLayout.offline();dockWork.reset();$('quickWorkspace').querySelectorAll('.quick-changed').forEach(card=>card.classList.remove('quick-changed'));$('error').textContent=e.message+' · 마지막 화면은 최신 상태가 아닐 수 있습니다.';if(e.status===401||e.status===403){$('login').hidden=cloudEdition!==false;$('cloudAccess').hidden=cloudEdition!==true;}if(e.status===401||e.status===403){closeSignalEvents();releaseSignalLease();last=null;events.clear();$('beds').replaceChildren();$('quickWorkQueueCards')?.replaceChildren();$('quickWorkDetail')?.close();quickControls?.close();$('inbox').replaceChildren();userKey='';closed.clear();audio=false;signalBell?.stop();$('audio').textContent='호출 소리 OFF';if('speechSynthesis'in window)window.speechSynthesis.cancel();}}finally{busy=false;updateControls();}}
function render(){if(!last)return;dockWork.bar();openDockWorkLink();const current=Date.now()-lastSuccess<15000&&!$('error').textContent;if(current)quickLayout.metrics(last.beds,last.quick?.queues||[],Date.now()+offset);else quickLayout.offline();if(typeof PTQuickWork!=='undefined'&&quickControls?.held()){renderInbox();updatePreview();updateControls();return;}const list=$('beds'),focused=document.activeElement?.dataset?.quickCard;list.replaceChildren();const terms=($('finishFilter')?.value||'').toLowerCase().split(',').map(q=>q.trim()).filter(Boolean);const labels={ready:'미시작',running:'진행 중',paused:'일시정지',completed:'종료',stopped:'중단',cancelled:'취소'};for(const b of last.beds){if(!dockWork.visible(b))continue;if(terms.length&&!terms.some(q=>(b.label+' '+(privacy?'':b.name)).toLowerCase().includes(q)))continue;const card=el('article','');card.className='bed'+(b.visitId?' active':'');tagQuickCard(card,'bed',b);card.classList.toggle('quick-changed',current&&quickChanges.marked('bed',b.id));const title=el('strong',b.label);title.title=b.label;card.append(title);
 if(b.visitId){const active=b.therapies.some(t=>t.status==='running'),paused=b.therapies.some(t=>t.status==='paused');const state=el('span',b.away?'자리 비움':active?'치료 중':paused?'일시정지':'입실');state.className='quick-bed-state';card.append(state);}
 const p=el('p',b.visitId?masked(b.name):b.readiness==='cleaning'?'정리 필요':b.readiness==='maintenance'?'점검 중':'비어 있음');p.className='patient';p.title=p.textContent;card.append(p);if(b.visitId){const finish=PTRoomWorkspace.finish(b,Date.now()+offset,Date.now()-lastSuccess>=15000);finish.classList.add('quick-bed-finish');card.append(finish);if(b.staffName){const staff=el('p',b.staffName);staff.className='quick-bed-staff';staff.title=b.staffName;card.append(staff);}const select=el('button','호출 이름 선택');select.type='button';select.disabled=privacy;select.dataset.quickTip='이름을 호출 입력칸에 넣습니다.';select.onclick=()=>{$('callName').value=b.name;updatePreview();$('callName').focus()};card.append(select);}if(b.away)card.append(el('p','자리 비움 · '+b.away.reason));for(const t of b.therapies){let status=labels[t.status]||t.status;if(t.mode!=='check'&&t.status==='running'){const seconds=Math.max(0,Math.ceil((t.deadlineAt-Date.now()-offset)/1000));status=Math.floor(seconds/60)+':'+String(seconds%60).padStart(2,'0');}const row=el('div',t.label+' · '+status);row.title=row.textContent;row.className='treatment'+(['running','paused'].includes(t.status)?' quick-treatment-current':'');card.append(row);}dockWork.annotate(card,b);list.append(card);}renderQuickQueue(terms);if(quickDetailTarget&&!quickRow(quickDetailTarget))$('quickWorkDetail')?.close();if(focused)[...document.querySelectorAll('[data-quick-card]')].find(x=>x.dataset.quickCard===focused)?.focus({preventScroll:true});renderInbox();updatePreview();updateControls();}
async function pollCalls(){const d=await api('/api/calls/pending?station='+encodeURIComponent(signalStation)+'&client='+encodeURIComponent(viewClient));const active=new Set();for(const e of d.events||[]){if(!e.data?.id)continue;active.add(e.data.id);events.set(e.data.id,e);if(audio&&!(e.type==='call-response'&&e.data.status==='acknowledged')&&!spoken.has(e.data.id)&&!closed.has(e.data.id)){spoken.add(e.data.id);signalSound(message(e),e.data.id,e.type==='treatment-end');}}for(const [id,e] of events)if(e.type!=='call-response'&&e.type!=='treatment-end'&&!active.has(id))events.delete(id);while(events.size>200)events.delete(events.keys().next().value);await pollSignalTreatments();renderInbox();}
window.refoumRoomReplyManagement=(extra=[])=>{
 if(!userKey||!last?.capabilities?.receive)return false;
 window.PTCallReply.operations({station:signalStation,api,mask:privacy,legacy:[...Object.values(templates).map(text=>text.replace('{name}','환자분')),...extra]});
 return true;
};
let replyContext='';
function renderInbox(){
 const root=$('inbox'),station=signalStation,actor=userKey;
 const signature=JSON.stringify([...events.values()].map(e=>[e.data.id,e.data.status,e.data.message,e.data.text]))+privacy+canCall()+[...closed].join(',');
 const context=JSON.stringify([station,actor,privacy,canCall()]);
 if(signature===inboxSignature&&replyContext===context)return;
 const drafts=new Map();let focusedId;
 if(replyContext===context){
  for(const card of root.querySelectorAll('[data-call-id]')){
   const input=card.querySelector('textarea');
   if(input){drafts.set(card.dataset.callId,window.PTCallReply.snapshot(card.querySelector('.call-notice-actions'))||input.value);if(input===document.activeElement)focusedId=card.dataset.callId;}
  }
 }
 replyContext=context;
 inboxSignature=signature;root.replaceChildren();
 const rows=[...events.values()].filter(e=>!closed.has(e.data.id)&&!(e.type==='call-response'&&e.data.status==='acknowledged')).sort((a,b)=>b.data.at-a.data.at);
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
  const ref=e.data.responseOnly?null:e.type==='queue-call'?{queueId:e.data.queueId,calledAt:e.data.at}:e.type==='desk-call'?{callId:e.data.id,calledAt:e.data.at}:null;
  card.append(actions);
  window.PTCallReply.mount(actions,{id:e.data.id,ref,mode:station,draft:drafts.get(e.data.id),close:closeEvent,
   mark:e.type==='treatment-end'?null:action=>mark(e.data.id,action),
   loadPhrases:ref?()=>api('/api/reply-operations?station='+encodeURIComponent(station)):null,
   ack:e.type==='treatment-end'?()=>api('/api/treatment-notices/ack',{station,ids:[e.data.id]}):null,
   error:text=>{$('error').textContent=text;},
   canSend:()=>actor===userKey&&station===signalStation&&canCall(),
   send:payload=>api('/api/queue/respond',{...payload,station}),result:text=>{$('callResult').textContent=text;}});
  root.append(card);if(focusedId===e.data.id)card.querySelector('textarea')?.focus({preventScroll:true});
 }
}
function closeEvent(id){closed.add(id);while(closed.size>500)closed.delete(closed.values().next().value);if(userKey)store.set('refoum-signal-closed:'+userKey,JSON.stringify([...closed]));renderInbox();}
function speakLegacy(text){if(!('speechSynthesis'in window))return;const u=new SpeechSynthesisUtterance(text);u.lang='ko-KR';u.volume=1;window.speechSynthesis.speak(u);}
function loadTemplate(){const kind=$('callKind').value;$('callTemplate').value=store.get('refoum-signal-template:'+kind)||templates[kind];updatePreview();}
function updatePreview(){$('callPreview').textContent=$('callTemplate').value.replace('{name}',privacy?'환자분':$('callName').value.trim()||'환자');}
async function publishPresence(){if(!last?.capabilities?.presence||!presenceChoice)return;await api('/api/radiology/status',{device,status:presenceChoice});lastPresence=Date.now();}
$('refresh').onclick=()=>refresh();$('privacy').onclick=()=>{privacy=!privacy;quickControls?.close();$('quickWorkDetail')?.close();dockWork.reset();store.set('refoum-signal-privacy',privacy?'on':'off');if('speechSynthesis'in window)window.speechSynthesis.cancel();render()};$('audio').onclick=()=>{audio=!audio;$('audio').textContent='호출 소리 '+(audio?'ON':'OFF');$('audio').setAttribute('aria-pressed',String(audio));if(audio){for(const id of events.keys())spoken.add(id);signalSound('시그널 호출 소리를 켰습니다.')}else if('speechSynthesis'in window)window.speechSynthesis.cancel()};
$('presence').onchange=async()=>{const previous=presenceChoice;presenceChoice=$('presence').value;try{await publishPresence();await refresh()}catch(e){presenceChoice=previous;$('presence').value=previous||'available';$('error').textContent=e.message}};
$('callKind').onchange=loadTemplate;for(const id of ['callName','callTemplate'])$(id).oninput=updatePreview;
$('callForm').onsubmit=async e=>{e.preventDefault();if(sending||!canCall())return;const kind=$('callKind').value,template=$('callTemplate').value.trim(),name=$('callName').value.normalize('NFC').trim();if(!name||template.split('{name}').length!==2||/[<>\r\n\x00-\x1f]/.test(template)){$('error').textContent='환자 이름과 {name}이 한 번 포함된 호출 문구를 확인하세요.';return}sending=true;updateControls();try{let spokenName=name;if(/^\d+$/.test(name)){
 const match=await api('/api/desk/patient-match',{name});
 if(!match.resolvedName)throw Error('차트번호를 확인하세요.');
 if(!confirm(match.resolvedName+' 환자를 호출할까요?'))return;
 spokenName=match.resolvedName;
 }const result=await api('/api/desk/announce',{name:spokenName,template,kind,targetStation:$('callTarget').value,sourceMode:signalStation,callKind:'general'});store.set('refoum-signal-template:'+kind,template);$('callResult').textContent=result.delivered>0?'서버 전송 완료 · 수신 연결 '+result.delivered+'개. 실제 읽음·음성 재생 확인 전입니다.':'호출 저장 완료 · 수신 연결 대기 중입니다. 상대 PC의 접속과 수신 장소를 확인하세요.';}catch(err){$('error').textContent=err.status?err.message:'전송 결과 확인이 필요합니다. 이미 전달됐을 수 있으므로 상대 PC를 확인한 뒤 다시 호출하세요.'}finally{sending=false;updateControls()}};
$('login').onsubmit=async e=>{e.preventDefault();try{await api('/api/auth/login',{email:$('user').value,password:$('password').value});$('password').value='';await refresh()}catch(err){$('password').value='';$('error').textContent=err.message}};
async function start(){try{const cfg=await api('/api/config');cloudEdition=cfg.cloudEdition===true||cfg.mode==='cloud';await refresh();}catch(err){$('error').textContent=err.message;}}loadTemplate();start();setInterval(()=>{if(cloudEdition!==null)refresh();else start()},3000);setInterval(()=>{render();updateControls()},1000);

// Dedicated Mac/web Signal workspace. No patient state is written by background polling.
const signalBell=new PTCallAudio.Player(()=>new (window.AudioContext||window.webkitAudioContext)());let signalAudioChain=Promise.resolve();
let signalPhrases=[];const defaultSignalPhrases=[['대기','{name}님 물리치료 대기 중입니다.','therapy'],['입실','{name}님 치료실로 들어오세요.','therapy'],['환복','{name}님 옷 갈아입고 대기해 주세요.','frontdesk'],['복귀','{name}님 치료가 끝나 안내데스크로 이동합니다.','frontdesk']];
function signalLevel(id,fallback){const n=Number(store.get(id));return store.get(id)===null?fallback:Math.min(100,Math.max(0,Number.isFinite(n)?n:fallback));}
function signalAudioSettings(){signalBell.setPreset($('signalTone').value);signalBell.configure(Number($('signalToneVolume').value));}
$('signalTone').value=store.get('refoum-signal-tone')||'rise';$('signalToneVolume').value=signalLevel('refoum-signal-tone-volume',55);$('signalSpeechVolume').value=signalLevel('refoum-signal-speech-volume',100);signalAudioSettings();
function signalLease(){try{if(audio&&userKey){const key='refoum-web-signal-receiver:'+userKey,other=JSON.parse(store.get(key)||'null');if(!other||other.owner===client||Date.now()-other.at>=8000)store.set(key,JSON.stringify({owner:client,at:Date.now()}));}}catch{}}
function releaseSignalLease(){try{const k='refoum-web-signal-receiver:'+userKey,v=JSON.parse(store.get(k)||'null');if(v?.owner===client)localStorage.removeItem(k);}catch{}}
window.addEventListener('pagehide',()=>{releaseSignalLease();signalBell.stop();window.speechSynthesis?.cancel()});setInterval(signalLease,2000);
async function signalReceipt(id,audioOk){if(!id)return;try{await api('/api/calls/received',{client,station:signalStation,ids:[id],receiverDevice:device,audioOk})}catch(e){$('error').textContent='호출 수신은 표시됐지만 수신 확인 저장을 재확인해야 합니다. '+e.message;}}
function signalSound(text,id,treatment=false){signalAudioChain=signalAudioChain.catch(()=>{}).then(async()=>{if(!audio)return;try{const other=JSON.parse(store.get('refoum-web-signal-receiver:'+userKey)||'null');if(other&&other.owner!==client&&Date.now()-other.at<8000)return;await signalBell.unlock();signalAudioSettings();const seconds=signalBell.play();if(seconds)await new Promise(r=>setTimeout(r,(seconds+.1)*1000));if(!audio)return;if(!('speechSynthesis'in window)){if(!treatment)await signalReceipt(id,false);return;}await new Promise(resolve=>{const utterance=new SpeechSynthesisUtterance(text);utterance.lang='ko-KR';utterance.volume=Number($('signalSpeechVolume').value)/100;utterance.rate=.92;let done=false;const finish=ok=>{if(done)return;done=true;clearTimeout(timer);if(!treatment)void signalReceipt(id,ok);resolve()};utterance.onend=()=>finish(true);utterance.onerror=()=>finish(false);const timer=setTimeout(()=>finish(false),60000);window.speechSynthesis.speak(utterance);});}catch(e){$('error').textContent='소리 재생을 활성화하고 스피커를 확인하세요. '+e.message;if(!treatment)await signalReceipt(id,false);}});return signalAudioChain;}
async function pollSignalTreatments(){if(!['therapy','manual'].includes(signalStation))return;try{const d=await api('/api/treatment-notices?station='+signalStation),active=new Set();for(const e of d.events||[]){if(!e.data?.id)continue;active.add(e.data.id);const item={...e,type:'treatment-end'};events.set(e.data.id,item);if(audio&&!(e.type==='call-response'&&e.data.status==='acknowledged')&&!spoken.has(e.data.id)&&!closed.has(e.data.id)){spoken.add(e.data.id);signalSound(message(item),e.data.id,true);}}for(const [id,e]of events)if(e.type==='treatment-end'&&!active.has(id))events.delete(id);}catch(e){$('error').textContent='치료 종료 알림 연결 확인 필요 · '+e.message;}}
$('signalStation').value=signalStation;$('signalStation').onchange=()=>{releaseSignalLease();signalStation=$('signalStation').value;store.set('refoum-signal-station',signalStation);events.clear();spoken.clear();inboxSignature='';last=null;lastSuccess=0;quickChanges.reset();quickLayout.offline();dockWork.reset();window.speechSynthesis?.cancel();signalBell.stop();updateControls();void refresh()};
const oldAudioClick=$('audio').onclick;$('audio').onclick=async()=>{try{if(!audio){await signalBell.unlock();signalAudioSettings();}oldAudioClick();if(audio)signalLease();else{releaseSignalLease();signalBell.stop();}}catch(e){audio=false;$('audio').textContent='호출 소리 켜기';$('error').textContent=e.message;}};
function validSignalPhrases(rows){if(!Array.isArray(rows)||rows.length>12||rows.length<1)throw Error('문구 버튼은 1~12개입니다.');return rows.map(row=>{if(!Array.isArray(row)||row.length!==3)throw Error('표시 | 문구 | 구역 형식을 확인하세요.');const [label,text,target]=row.map(x=>String(x).trim()),count=typeof Intl.Segmenter==='function'?[...new Intl.Segmenter('ko',{granularity:'grapheme'}).segment(label)].length:Array.from(label).length;if(count<1||count>3||/[<>\r\n]/.test(label)||text.length>120||text.split('{name}').length!==2||/[<>\r\n\x00-\x1f]/.test(text)||!['therapy','manual','frontdesk','radiology'].includes(target))throw Error('표시는 1~3글자·아이콘, 문구는 {name} 한 번, 올바른 구역을 입력하세요.');return [label,text,target]});}
function paintSignalPhrases(){const root=$('signalQuickButtons');root.replaceChildren();for(const [label,template,target]of signalPhrases){const b=el('button',label);b.type='button';b.title=template+' → '+target;b.setAttribute('aria-label',label+' · '+template);b.onclick=()=>{if(!canCall()){$('error').textContent='로그인과 최신 연결을 확인하세요.';return;}if(!$('callName').value.trim()){$('callName').focus();$('error').textContent='호출할 환자 이름을 먼저 확인하세요.';return;}$('callTemplate').value=template;$('callTarget').value=target;$('callKind').value='xray';updatePreview();$('callForm').requestSubmit();};root.append(b);}}
try{signalPhrases=validSignalPhrases(JSON.parse(store.get('refoum-signal-phrases')||'null'))}catch{signalPhrases=defaultSignalPhrases;}$('signalPhraseConfig').value=signalPhrases.map(row=>row.join(' | ')).join('\n');paintSignalPhrases();
$('saveSignalSettings').onclick=()=>{try{signalPhrases=validSignalPhrases($('signalPhraseConfig').value.split(/\r?\n/).filter(x=>x.trim()).map(x=>x.split('|')));store.set('refoum-signal-phrases',JSON.stringify(signalPhrases));store.set('refoum-signal-tone',$('signalTone').value);store.set('refoum-signal-tone-volume',$('signalToneVolume').value);store.set('refoum-signal-speech-volume',$('signalSpeechVolume').value);signalAudioSettings();paintSignalPhrases();$('callResult').textContent='문구·소리 설정을 이 기기에 저장했습니다.';}catch(e){$('error').textContent=e.message}};
$('signalAudioTest').onclick=async()=>{try{await signalBell.unlock();const wasAudio=audio;audio=true;await signalSound('가상 환자 이름과 호출 문구 음량 시험입니다.');audio=wasAudio;}catch(e){$('error').textContent=e.message}};

let signalEvents=null,signalEventKey='';
function closeSignalEvents(){signalEvents?.close();signalEvents=null;signalEventKey='';}
function connectSignalEvents(){const key=userKey+':'+signalStation;if(signalEvents&&signalEventKey===key)return;closeSignalEvents();signalEventKey=key;signalEvents=new EventSource('/api/events?station='+encodeURIComponent(signalStation));for(const type of ['queue-call','desk-call','call-response','treatment-end'])signalEvents.addEventListener(type,event=>{try{const data=JSON.parse(event.data);if(!data?.id||type==='call-response'&&data.status==='acknowledged'||closed.has(data.id))return;const item={type,data};events.set(data.id,item);if(audio&&!spoken.has(data.id)){spoken.add(data.id);signalSound(message(item),data.id,type==='treatment-end');}renderInbox();}catch{void refresh()}});signalEvents.addEventListener('update',()=>refresh());signalEvents.addEventListener('maintenance',()=>{lastSuccess=0;updateControls();$('error').textContent='서버 업데이트 상태를 확인 중입니다. 변경 작업은 잠시 기다려 주세요.';});signalEvents.onopen=()=>refresh();signalEvents.onerror=()=>{$('status').textContent='실시간 연결 재시도 중 · 누락 호출 조회 유지';};}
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
  dockWork.annotate(card,row);list.append(card);
 }
}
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
