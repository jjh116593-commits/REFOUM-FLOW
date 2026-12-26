// v1.9.9 ephemeral queue call. Staff-only over the existing authenticated SSE channel.
let queueCallVoiceEnabled=false,queueCallDesktopEnabled=false,callVolume=100;
const CALL_VOICE_KEY='pt-board-call-voice-v1935';
const CALL_DESKTOP_KEY='pt-board-call-desktop-v1924';
const queueCallNotifications=new Map();
const CALL_VOLUME_KEY='pt-board-call-volume-v1915';
function normalizedCallVolume(value){const n=Number(value);return Number.isFinite(n)?Math.max(0,Math.min(100,n)):100;}
const callBell=typeof PTCallAudio!=='undefined'?new PTCallAudio.Player(()=>{const AC=window.AudioContext||window.webkitAudioContext;if(!AC)throw Error('이 브라우저에서는 호출벨을 재생할 수 없습니다.');return new AC();}):null;

let callTonePreset='rise',callToneLevel=55,callSpeechLevel=100;
try{const audio=JSON.parse(deviceStorage.getItem('refoum-call-mix-v1')||'{}');if(['rise','soft','ding'].includes(audio.preset))callTonePreset=audio.preset;if(Number.isFinite(audio.tone))callToneLevel=Math.min(100,Math.max(0,audio.tone));if(Number.isFinite(audio.speech))callSpeechLevel=Math.min(100,Math.max(0,audio.speech));}catch{}
// Prime the authorized AudioContext once. The shared player's setPreset()
 // deliberately clears the sample buffer, so only call it on a real change.
function prepareCallBell189(player,key){
 if(!player)return;
 if(player.preset!==key)player.setPreset?.(key);
 if(!player.context||player.buffer||typeof PTCallAudio.samples!=='function')return;
 const data=PTCallAudio.samples(22050,key),buffer=player.context.createBuffer(1,data.length,22050);
 buffer.getChannelData(0).set(data);player.buffer=buffer;
}
function applyCallMix(){prepareCallBell189(callBell,callTonePreset);const speechActive=callSpeechLevel>0&&!!window.speechSynthesis&&typeof SpeechSynthesisUtterance!=='undefined';callBell?.configure(callVolume*callToneLevel/100*(speechActive ? 0.45:1));}

const callSpeechTimers=new Set(),callAudioJobs=[];
const CALL_AUDIO_WAIT_MS=60000;
let callBellUnlock=null;
function callBellReady(){return callBell?.enabled&&callBell.context?.state==='running';}
let callAudioBusy=false,callAudioEpoch=0;
function stopCallAudio(){callAudioEpoch++;callAudioJobs.length=0;callAudioBusy=false;for(const t of callSpeechTimers)clearTimeout(t);callSpeechTimers.clear();callBell?.stop();}
function saveCareMix(){
 if(typeof IS_TRAINING!=='undefined'&&IS_TRAINING)return;
 try{deviceStorage.setItem('rf-audio-v2:'+queueCallStation,JSON.stringify({volume:callVolume,preset:callTonePreset,tone:callToneLevel,speech:callSpeechLevel}))}catch{}
}
function restoreCareMix(){
 try{
  const p=JSON.parse(deviceStorage.getItem('rf-audio-v2:'+queueCallStation)||'null');
  if(!p)return;
  if(['rise','soft','ding'].includes(p.preset))callTonePreset=p.preset;
  if(Number.isFinite(p.volume))callVolume=normalizedCallVolume(p.volume);
  if(Number.isFinite(p.tone))callToneLevel=normalizedCallVolume(p.tone);
  if(Number.isFinite(p.speech))callSpeechLevel=normalizedCallVolume(p.speech);
 }catch{}
}
function configureCallVolume(value){callVolume=normalizedCallVolume(value);applyCallMix();saveCareMix();try{deviceStorage.setItem(CALL_VOLUME_KEY,String(callVolume));}catch{toast('호출 음량을 이 PC에 저장하지 못했습니다.',true);}const out=$('#callVolumeValue'),slider=$('#callVolume');if(out)out.textContent=callVolume+'%';if(slider)slider.value=String(callVolume);if(typeof paintWorkNav==='function')paintWorkNav();}
function callVolumeControls(){return `<div class="volume-box"><label for="callVolume">환자 호출벨 · 음성 음량 <output id="callVolumeValue">${callVolume}%</output></label><input id="callVolume" type="range" min="0" max="100" step="1" value="${callVolume}"><p class="small">전체 음량입니다. 아래에서 호출벨과 안내 음성 비율을 따로 조절하세요.</p><label>기본 제공 호출음<select id="callTonePreset">${[['rise','맑은 상승음'],['soft','부드러운 두 음'],['ding','딩동 안내음']].map(([v,l])=>`<option value="${v}" ${v===callTonePreset?'selected':''}>${l}</option>`).join('')}</select></label><label>호출벨 비율 <output id="toneMixValue">${callToneLevel}%</output><input id="callToneLevel" type="range" min="0" max="100" value="${callToneLevel}"></label><label>환자명·안내 음성 비율 <output id="speechMixValue">${callSpeechLevel}%</output><input id="callSpeechLevel" type="range" min="0" max="100" value="${callSpeechLevel}"></label><p class="small">안내 음성과 함께 울리는 벨은 자동으로 낮춥니다. 실제 크기는 운영체제와 스피커 설정에 따라 달라집니다.</p><div class="backup-grid"><button class="btn primary" type="button" data-action="work-call-max">최대 음량 · 수신 켜기</button><button class="btn" type="button" data-action="preview-call-volume">호출벨 + 음성 미리듣기</button></div></div>`;}
function speakCallText(text,preview=false,onDone=null,onStart=null){if(!window.speechSynthesis||typeof SpeechSynthesisUtterance==='undefined')return null;const p=new SpeechSynthesisUtterance(text);p.lang='ko-KR';p.volume=callVolume/100*callSpeechLevel/100;p.rate=.92;p.pitch=1;if(onDone){p.onend=onDone;p.onerror=e=>{if(!preview&&e.error!=='canceled'&&e.error!=='interrupted')callStage189('audio-error');onDone()};}if(onStart)p.onstart=onStart;window.speechSynthesis.speak(p);return p;}
function validCallJob(job){return job.preview||queueCallVoiceEnabled&&currentUser?.id===job.identity&&queueCallStation===job.station&&queueCallCanUse()&&Date.now()-job.at<=CALL_AUDIO_WAIT_MS&&(!job.id||!localClosedCall(job.id));}
function callJobText(job){return !job.initialPrivacy&&workPrefs.privacy?'환자 안내가 도착했습니다.':job.text;}
function pumpCallAudio(){
 if(callAudioBusy||!callAudioJobs.length||callBell&&!callBellReady())return;const job=callAudioJobs.shift();if(!validCallJob(job)||callVolume===0){pumpCallAudio();return;}
 callAudioBusy=true;const epoch=callAudioEpoch,owned=new Set();let done=false;
 const finish=()=>{if(done||epoch!==callAudioEpoch)return;done=true;for(const t of owned){clearTimeout(t);callSpeechTimers.delete(t);}owned.clear();callAudioBusy=false;pumpCallAudio();};
 const later=(fn,ms)=>{const t=setTimeout(()=>{owned.delete(t);callSpeechTimers.delete(t);if(epoch===callAudioEpoch)fn();},ms);owned.add(t);callSpeechTimers.add(t);};
 const voice=()=>{if(!validCallJob(job)){finish();return;}try{const phrase=callSpeechLevel>0?speakCallText(callJobText(job),job.preview,finish,()=>{if(!done&&epoch===callAudioEpoch)played189(job)}):null;if(!phrase)finish();else if(!done)later(finish,60000);}catch{finish();toast('음성 재생이 차단됐습니다. 호출 팝업을 확인하세요.',true);}};
 applyCallMix();let duration=0;try{duration=callBell?.play()||0}catch{if(!job.preview)callStage189('audio-error',job.kind)}
 if(duration){played189(job);later(voice,Math.ceil((duration+.1)*1000));}else voice();
}
function callStage189(stage,kind='desk',at){
 try{
  const ms=Number.isFinite(at)?Math.round(now()-at):null;
  window.dispatchEvent(new CustomEvent('rf189-call',{detail:{stage,kind,...(ms!==null&&ms>=0&&ms<=60000?{ms}:{})}}));
 }catch{}
}
function played189(job){
 if(job.played||job.preview||!job.id)return;
 job.played=true;callStage189('audio',job.kind,job.created);
 if(job.kind==='desk')void confirmCallArrival(job.id,true,{webDispatched:true});
}
function playCallText(text,preview=false,id=null,info={}){
 if(!preview&&!queueCallVoiceEnabled)return;
 const job={text,preview,id,kind:info.kind,created:info.created,at:Date.now(),station:queueCallStation,initialPrivacy:!!workPrefs.privacy,identity:currentUser?.id};
 if(!callBell){if(validCallJob(job)&&callVolume&&callSpeechLevel)speakCallText(callJobText(job),preview,null,()=>played189(job));return;}
 if(callAudioJobs.length>=100){toast('호출 음성이 많이 대기 중입니다. 화면의 호출 팝업을 확인하세요.',true);return;}
 if(id&&callAudioJobs.some(item=>item.id===id))return;
 callAudioJobs.push(job);
 if(callBell&&!callBellReady())paintCallDeliveryHealth('호출 소리 준비 필요 · 이 화면을 한 번 클릭하세요');
 pumpCallAudio();
}
function setMaxCallVolume(){configureCallVolume(100);if(IS_TRAINING){previewCallVolume();return;}if(!queueCallCanUse())throw Error('직원 로그인과 서버 연결을 확인하세요.');if(!queueCallVoiceEnabled)toggleQueueCallVoice();else previewCallVolume();toast('호출 음량 100% · 호출벨과 음성 수신을 켰습니다.');}
async function previewCallVolume(){if(callBell)try{await unlockCallBell();}catch(e){toast(e.message,true);return;}playCallText('환자 호출 음량 테스트입니다.',true);}
document.addEventListener('input',e=>{if(e.target.id!=='callVolume')return;stopCallAudio();configureCallVolume(e.target.value);window.speechSynthesis?.cancel();});
document.addEventListener('click',e=>{if(e.target.closest?.('[data-action="preview-call-volume"]'))void previewCallVolume().catch(e=>toast(e.message,true));});
const CARE_STATION_KEY='pt-board-station-v1910';
const DESK_TEMPLATE_KEY='pt-board-desk-template-v1910';
const CALL_PRESETS_KEY='refoum-call-presets-v119';
const QUICK_CALL_KEY='refoum-quick-call-v120';
let deskCallMode='simple';
function callWorkplace(){
 const host=globalThis.__REFOUM_UNIFIED_CONTEXT__ || globalThis.window?.__REFOUM_UNIFIED_CONTEXT__;
 if(host?.chatHost&&['therapy','frontdesk','manual','radiology'].includes(host.station))return host.station;
 return typeof frontdeskMode!=='undefined'&&frontdeskMode?'frontdesk':
  typeof manualWorkMode!=='undefined'&&manualWorkMode?'manual':'therapy';
}
const CALL_WORKPLACE_LABELS={therapy:'물리치료실',manual:'도수치료실',frontdesk:'안내데스크',radiology:'방사선실'};
function defaultWorkplaceTemplate(part){
 return {therapy:ANNOUNCEMENT_PRESETS.admission,manual:'{name}님 도수치료실로 들어오세요.',
  frontdesk:ANNOUNCEMENT_PRESETS.therapy,radiology:'{name}님 방사선실로 들어오세요.'}[part];
}
function readWorkplaceCalls(){
 try{const p=JSON.parse(deviceStorage.getItem(QUICK_CALL_KEY)||'{}');if(p&&typeof p==='object'&&!Array.isArray(p))return p;}catch{}
 return {};
}
function quickCallDefaults(part=callWorkplace()){
 const saved=readWorkplaceCalls()[part];
 const target=part==='frontdesk'?'therapy':'frontdesk';
 return {template:validDeskTemplate(saved?.template)?saved.template:defaultWorkplaceTemplate(part),
  targetStation:Object.hasOwn(CALL_WORKPLACE_LABELS,saved?.targetStation)&&saved.targetStation!==queueCallStation?saved.targetStation:
  target!==queueCallStation?target:['frontdesk','therapy','manual'].find(x=>x!==queueCallStation&&x!==part)||'manual',
  mode:saved?.mode==='detail'?'detail':'simple'};
}
function callVisibilitySettings(){
 return `<section class="screen-settings-group"><h3>화면 표시 · 호출</h3><label class="checkbox-line"><input type="checkbox" id="hideBoardBranding" ${workspacePreference('refoum-hide-board-brand')==='yes'?'checked':''}>현황판 상단 병원 로고 · 리포움 이름 숨기기</label><label>베드 아이콘<select id="workspaceBedIcon">${screenOptions(workspacePreference('refoum-bed-icon')||'standard',[['standard','기본 베드'],['cushion','쿠션 베드'],['table','치료 테이블'],['recliner','리클라이너']])}</select></label><label class="checkbox-line"><input type="checkbox" id="hideMainCallShortcut" ${mainCallShortcutHidden()?'checked':''}>메인 화면의 환자 호출 바로가기 숨기기</label><button type="button" class="btn" data-action="work-call-defaults">파트별 기본 호출 문구</button></section>`;
}
function mainCallShortcutHidden(){try{return deviceStorage.getItem('refoum-main-call-hidden')==='yes';}catch{return false;}}
function showWorkplaceCallDefaults(part=callWorkplace()){
 const saved=quickCallDefaults(part);
 openModal('파트별 기본 호출 문구',`<div class="screen-settings-group"><label>업무 파트<select id="workplaceCallPart">${screenOptions(part,Object.entries(CALL_WORKPLACE_LABELS))}</select></label>
 <label>기본 문구<textarea id="workplaceCallText" rows="3" maxlength="120">${esc(saved.template)}</textarea></label>
 <p class="small">문구만 입력하면 앞에 환자 이름과 ‘님’이 붙습니다. 이 PC의 브라우저에 파트별로 저장됩니다.</p>
 <div class="flex"><button class="btn primary" type="button" data-action="work-call-defaults-save">저장</button><button class="btn" type="button" data-action="work-call-defaults-reset">기본 문구 복원</button></div></div>`,'work-call-defaults');
 $('#workplaceCallPart').addEventListener('change',e=>showWorkplaceCallDefaults(e.target.value));
}
function updateWorkplaceCallDefaults(reset){
 const part=$('#workplaceCallPart').value,template=namedDeskTemplate($('#workplaceCallText').value);
 if(!Object.hasOwn(CALL_WORKPLACE_LABELS,part)||!reset&&!validDeskTemplate(template))throw Error('문구에 {name}을 한 번 넣고 120자 이내로 입력하세요.');
 const all=readWorkplaceCalls();
 if(reset&&all[part])delete all[part].template;
 if(!reset)all[part]={...all[part],template};
 deviceStorage.setItem(QUICK_CALL_KEY,JSON.stringify(all));
 showWorkplaceCallDefaults(part);if(typeof paintFrontdesk==='function')paintFrontdesk(true);
 toast(reset?'기본 문구를 복원했습니다.':'기본 호출 문구를 저장했습니다.');
}
function setDeskCallMode(mode){
 deskCallMode=mode==='detail'?'detail':'simple';const form=$('#deskCallForm');if(!form)return;
 form.dataset.callMode=deskCallMode;
 form.querySelectorAll('[data-call-detail]').forEach(el=>el.hidden=deskCallMode==='simple');
 form.querySelectorAll('[data-action="saved-call-mode"]').forEach(el=>el.setAttribute('aria-pressed',String(el.dataset.mode===deskCallMode)));
 if(deskCallMode==='simple')$('#deskStaffMessage').value='';
 $('#sendDeskCall').textContent=deskCallMode==='simple'?'호출 · 대기등록':'확인 · 음성 안내 보내기';
 updateDeskCallPreview();
}
function saveQuickCallDefaults(){
 const template=$('#deskCallTemplate').value.trim(),targetStation=$('#deskCallTarget').value;
 if(!validDeskTemplate(template)||!['therapy','frontdesk','manual','radiology'].includes(targetStation)||targetStation===queueCallStation)throw Error('문구와 수신 장소를 확인하세요.');
 let all={};try{all=JSON.parse(deviceStorage.getItem(QUICK_CALL_KEY)||'{}');}catch{}
 if(!all||typeof all!=='object'||Array.isArray(all))all={};
 all[callWorkplace()]={template,targetStation,mode:'simple'};deviceStorage.setItem(QUICK_CALL_KEY,JSON.stringify(all));setDeskCallMode('simple');toast('기본 호출을 저장했습니다. 다음부터 이름만 입력하세요.');
}
function savedCallPresets(){
 const defaults=[{id:'iv',label:'수액 + 물리치료',template:'{name}님 수액과 물리치료 있습니다.'},{id:'eswt',label:'체외충격파 대기',template:'{name}님 체외충격파 대기 중입니다.'},{id:'mt',label:'도수 + 물리치료',template:'{name}님 도수치료랑 물리치료 있습니다.'}];
 try{const all=JSON.parse(deviceStorage.getItem(CALL_PRESETS_KEY)||'{}'),rows=all[queueCallStation];return Array.isArray(rows)?rows.filter(x=>x&&typeof x.id==='string'&&typeof x.label==='string'&&x.label.length<=24&&validDeskTemplate(x.template)).slice(0,20):defaults;}catch{return defaults;}
}
function writeCallPresets(rows){
 let all={};try{all=JSON.parse(deviceStorage.getItem(CALL_PRESETS_KEY)||'{}');}catch{}
 if(!all||typeof all!=='object'||Array.isArray(all))all={};
 all[queueCallStation]=rows;deviceStorage.setItem(CALL_PRESETS_KEY,JSON.stringify(all));
}
function paintSavedCallPresets(){
 const host=$('#savedCallPresets');if(!host)return;
 host.innerHTML=savedCallPresets().map(x=>`<button type="button" class="btn small soft" data-action="saved-call-use" data-id="${esc(x.id)}">${esc(x.label)}</button>`).join('')||'<span class="small">저장된 문구가 없습니다. 아래에서 추가하세요.</span>';
}
let editingCallPreset=null;
function savedCallAction(action,el){
 if(!action.startsWith('saved-call-'))return false;
 if(action==='saved-call-mode'){setDeskCallMode(el.dataset.mode);return true;}
 if(action==='saved-call-default'){saveQuickCallDefaults();return true;}
 if(action==='saved-call-use'){
  const row=savedCallPresets().find(x=>x.id===el.dataset.id);if(!row)return true;
  editingCallPreset=row.id;$('#callPresetLabel').value=row.label;$('#deskCallTemplate').value=row.template;$('#deskStaffMessage').value='';updateDeskCallPreview();
 }else if(action==='saved-call-new'){
  setDeskCallMode('detail');
  editingCallPreset=null;$('#callPresetLabel').value='';$('#deskCallTemplate').value='{name}님 ';$('#deskStaffMessage').value='';updateDeskCallPreview();$('#callPresetLabel').focus();
 }else if(action==='saved-call-save'){
  const label=$('#callPresetLabel').value.trim();let template=$('#deskCallTemplate').value.trim();
  if(!template.includes('{name}'))template='{name}님 '+template;
  if(!label||label.length>24||/[<>\u0000-\u001f\u007f]/.test(label))throw Error('문구 이름을 1~24자로 입력하세요.');
  if(!validDeskTemplate(template))throw Error('문구는 {name}을 한 번 포함하며 120자 이내여야 합니다.');
  const rows=savedCallPresets(),index=rows.findIndex(x=>x.id===editingCallPreset);
  if(index<0&&rows.length>=20)throw Error('모드별 문구는 최대 20개까지 저장할 수 있습니다.');
  const row={id:index<0?crypto.randomUUID():rows[index].id,label,template};if(index<0)rows.push(row);else rows[index]=row;
  writeCallPresets(rows);editingCallPreset=row.id;$('#deskCallTemplate').value=template;paintSavedCallPresets();updateDeskCallPreview();toast('이 브라우저의 '+stationName(queueCallStation)+' 문구를 저장했습니다.');
 }else if(action==='saved-call-delete'){
  if(!editingCallPreset)throw Error('삭제할 저장 문구를 먼저 선택하세요.');
  if(!confirm('선택한 저장 문구를 삭제할까요?'))return true;
  writeCallPresets(savedCallPresets().filter(x=>x.id!==editingCallPreset));editingCallPreset=null;$('#callPresetLabel').value='';paintSavedCallPresets();
 }
 return true;
}
const ANNOUNCEMENT_PRESETS=Object.freeze({
 admission:'{name}님 물리치료실로 들어오세요.',
 polite:'{name}님, 물리치료실로 입실해 주시기 바랍니다.',
 therapy:'{name}님 물리치료 대기 중입니다.',
 xray:'{name}님 엑스레이 대기 중입니다.',
 examination:'{name}님 진료 대기 중입니다.',
 lab:'{name}님 검사실로 와주시기 바랍니다.',
 repeat:'{name}님 물리치료실로 들어오세요. 안내데스크에서 확인 부탁드립니다.'
});
let queueCallStation='therapy',deskCallTemplate='{name}님 물리치료실로 들어오세요.';
// Receiver preferences belong to this browser; logout stops playback without erasing them.
function restoreCallReceiverPrefs(){
 queueCallVoiceEnabled=false;queueCallDesktopEnabled=false;
 if(!queueCallCanUse())return;
 try{queueCallVoiceEnabled=deviceStorage.getItem(CALL_VOICE_KEY)!=='false';}catch{queueCallVoiceEnabled=true;}
 queueCallDesktopEnabled='Notification'in window&&Notification.permission==='granted';
}
function unlockCallBell(){
 if(!callBell||callBellReady())return Promise.resolve();
 if(!callBellUnlock)callBellUnlock=callBell.unlock().then(()=>{
  try{applyCallMix();window.speechSynthesis?.getVoices?.()}catch{}
  if(typeof paintWorkNav==='function')paintWorkNav();
  if(typeof paintCallDeliveryHealth==='function')paintCallDeliveryHealth();
  pumpCallAudio();
 }).finally(()=>{callBellUnlock=null;});
 return callBellUnlock;
}
function resumeSavedCallAudio(trusted=false){
 if(!queueCallVoiceEnabled||!queueCallCanUse())return;
 if(callBellReady()){pumpCallAudio();return;}
 if(trusted)void unlockCallBell().catch(()=>{});
}
// No permission prompt or test speech on restoration. Trusted gestures unlock suspended audio.
for(const event of ['pointerdown','keydown'])document.addEventListener(event,e=>{if(!e.isTrusted)return;const button=e.target?.closest?.('.queue-call-card button, [data-action="flow-dismiss-all-calls"]');if(button&&(button.matches('[data-action="flow-dismiss-all-calls"],.call-notice-close')||button.textContent.trim()==='닫기'))return;resumeSavedCallAudio(true);},{capture:true});
window.addEventListener('focus',()=>{if(queueCallCanUse()){restoreCallReceiverPrefs();if(callBellReady())pumpCallAudio();if(typeof paintWorkNav==='function')paintWorkNav();}});
function loadCallStationPrefs(){
 restoreCallReceiverPrefs();
 try{const savedVolume=deviceStorage.getItem(CALL_VOLUME_KEY);if(savedVolume!==null)callVolume=normalizedCallVolume(savedVolume);}catch{}
 try{const savedStation=deviceStorage.getItem(CARE_STATION_KEY);if(['frontdesk','therapy','manual','radiology'].includes(savedStation))queueCallStation=savedStation;
 const saved=deviceStorage.getItem(DESK_TEMPLATE_KEY);if(saved&&validDeskTemplate(saved))deskCallTemplate=saved;}catch{}
 try{if(!['frontdesk','therapy','manual','radiology'].includes(deviceStorage.getItem(CARE_STATION_KEY))){const view=typeof location==='undefined'?'':new URLSearchParams(location.search).get('view');queueCallStation=view==='manual'||deviceStorage.getItem(FRONTDESK_HOME_KEY)==='manual'?'manual':typeof frontdeskMode!=='undefined'&&frontdeskMode?'frontdesk':'therapy';}}catch{}
 if(typeof restoreCareMix==='function')restoreCareMix();applyCallMix();resumeSavedCallAudio();
}
async function setCallStation(station){
 if(!['therapy','frontdesk','manual','radiology'].includes(station))throw Error('호출 수신 장소가 올바르지 않습니다.');
 if(!queueCallCanUse()&&!IS_TRAINING)throw Error('직원 로그인과 서버 연결을 확인하세요.');
 if(busy||drag)throw Error('현재 작업이 끝난 후 수신 장소를 바꾸세요.');
 if(queueCallStation===station)return;
 stopCallAudio();window.speechSynthesis?.cancel();if(typeof saveCareMix==='function')saveCareMix();if(!IS_TRAINING)deviceStorage.setItem(CARE_STATION_KEY,station);queueCallStation=station;if(typeof restoreCareMix==='function'){restoreCareMix();applyCallMix()}
 if(!IS_TRAINING)connectEvents();paintWorkNav();renderBoard();processAlerts();
 if(modalKind==='work-call-settings')showWorkCallSettings();
 toast('이 PC 수신 장소: '+stationName(station));
}

function namedDeskTemplate(value){
 const text=String(value||'').trim();
 return text&&!text.includes('{name}')?'{name}님 '+text:text;
}
function validDeskTemplate(value){return typeof value==='string'&&value.length>=9&&value.length<=120&&value.includes('{name}')&&value.split('{name}').length===2&&!/[<>\u0000-\u001f\u007f]/.test(value);}

const queueCallSeen=new Set();
function queueCallCanUse(){return !IS_TRAINING&&['local-secure','cloud'].includes(config.mode)&&!!currentUser;}
function queueCallControls(full=false){
 if(IS_TRAINING)return '<span class="queue-call-description">교육 화면 · 호출은 실제 기기로 전송되지 않습니다.</span>';
 if(!queueCallCanUse())return '<span class="queue-call-description">직원 로그인·HTTPS 연결 후 다른 PC로 호출할 수 있습니다.</span>';
 return `<div class="call-station-picker"><span>이 PC 수신 장소</span><button type="button" class="btn small ${queueCallStation==='therapy'?'primary':'soft'}" data-action="call-station" data-station="therapy" aria-pressed="${queueCallStation==='therapy'}">${esc(stationName('therapy'))}</button><button type="button" class="btn small ${queueCallStation==='frontdesk'?'primary':'soft'}" data-action="call-station" data-station="frontdesk" aria-pressed="${queueCallStation==='frontdesk'}">안내데스크 · 접수부</button><button type="button" class="btn small ${queueCallStation==='manual'?'primary':'soft'}" data-action="call-station" data-station="manual" aria-pressed="${queueCallStation==='manual'}">${esc(stationName('manual'))}</button></div>${full?`<div class="call-receiver-buttons"><button class="btn small ${queueCallVoiceEnabled?'primary':'soft'}" data-action="toggle-call-voice" aria-pressed="${queueCallVoiceEnabled}">${icon(queueCallVoiceEnabled?'volume':'mute')}${queueCallVoiceEnabled?'호출벨·음성 켜짐':'이 PC 호출 소리 켜기'}</button><button class="btn small" data-action="enable-call-desktop" ${queueCallDesktopEnabled?'disabled':''}>${icon('bell')}${queueCallDesktopEnabled?'바탕화면 알림 켜짐':'바탕화면 팝업 허용'}</button></div>`:''}<span class="queue-call-description">${queueCallStation==='frontdesk'?'이 PC를 대상으로 지정한 직원 안내를 수신합니다.':'접수부 대기 알림과 이 PC를 대상으로 지정한 맞춤 안내를 수신합니다.'} · 직원이 로그인한 PC에서만 표시</span>`;
}
async function callWaitingPatient(queueId,bedId=''){
 if(!userCan('call'))throw Error('환자 호출 권한이 없습니다.');
 if(callWorkplace()==='therapy'){
  const q=state.queue.find(x=>x.id===queueId&&x.status==='waiting');
  if(!q)throw Error('대기 환자를 다시 확인하세요.');
  if(!window.RF186)throw Error('입실 요청을 불러오지 못했습니다. 화면을 새로고침하세요.');
  return admissionSend186('call',q,bedId);
 }
 if(!queueCallCanUse())throw Error('다른 PC 환자 호출은 직원이 로그인한 HTTPS 서버에서만 사용할 수 있습니다.');
 const q=(state.queue||[]).find(q=>q.id===queueId&&q.status==='waiting');if(!q)throw Error('대기 환자를 다시 확인하세요.');
 if(!q.chart)throw Error('대기 환자의 차트번호를 먼저 확인하세요.');
 if(!confirm(displayName(q.name)+' · 차트 '+displayChart(q.chart)+' 확인 후 호출할까요?'))return;
 const target=queueCallStation==='manual'?'manual':'therapy';const targetStation=typeof fix34Destination==='function'?await fix34Destination(target):target;if(!targetStation)return;
 await api('/api/queue/call',{method:'POST',body:JSON.stringify({queueId,queueChart:q.chart,targetStation,sourceStation:queueCallStation})});toast('호출 요청을 전달했습니다. 다른 PC에서 수신 설정을 확인하세요.');
}
function toggleQueueCallVoice(){
 if(!queueCallCanUse())throw Error('직원 로그인과 HTTPS 연결을 확인하세요.');
 if(queueCallVoiceEnabled){queueCallVoiceEnabled=false;stopCallAudio();window.speechSynthesis?.cancel();toast('이 PC의 환자 호출 음성을 껐습니다. 화면 팝업은 계속 표시됩니다.');}
 else {
  if((!('speechSynthesis'in window)||typeof SpeechSynthesisUtterance==='undefined')&&!callBell)throw Error('이 브라우저는 한국어 음성 읽기를 지원하지 않습니다. 화면 팝업을 이용하세요.');
  queueCallVoiceEnabled=true;applyCallMix();if(callBell)void unlockCallBell().then(()=>{if(queueCallVoiceEnabled)playCallText('환자 호출벨과 음성 수신이 켜졌습니다.');}).catch(e=>{speakCallText('환자 호출 음성이 켜졌습니다.');toast(e.message,true);});else speakCallText('환자 호출 음성이 켜졌습니다.');
  toast('이 PC에서 '+stationName(queueCallStation)+' 맞춤 안내 음성을 수신합니다. 음량을 실제로 확인하세요.');
 }
 try{deviceStorage.setItem(CALL_VOICE_KEY,String(queueCallVoiceEnabled));}catch{toast('호출 소리 설정을 이 PC에 저장하지 못했습니다.',true);}
 renderWaitingDock();if(typeof paintWorkNav==='function')paintWorkNav();
}
async function enableQueueCallDesktop(){
 if(!queueCallCanUse())throw Error('직원 로그인과 HTTPS 연결을 확인하세요.');
 if(!('Notification'in window)||!window.isSecureContext)throw Error('바탕화면 알림은 신뢰된 HTTPS와 알림 지원 브라우저에서 사용할 수 있습니다.');
 const p=await Notification.requestPermission();if(p!=='granted')throw Error('Windows 또는 브라우저에서 알림이 허용되지 않았습니다.');queueCallDesktopEnabled=true;try{deviceStorage.setItem(CALL_DESKTOP_KEY,'true');}catch{}renderWaitingDock();if(typeof paintWorkNav==='function')paintWorkNav();toast('이 PC의 환자 호출 바탕화면 팝업을 허용했습니다.');
}
function paintCallDismissAll(){
 const root=$('#queueCallNotices');if(!root)return;
 let toolbar=root.querySelector('.queue-bulk-actions');
 const count=root.querySelectorAll('.queue-call-card').length;
 if(count<2){toolbar?.remove();return;}
 if(!toolbar){
  toolbar=document.createElement('div');toolbar.className='queue-bulk-actions';
  toolbar.innerHTML='<button type="button" class="btn small" data-action="flow-dismiss-all-calls">모두 닫기</button>';
  root.prepend(toolbar);
 }
}
function localClosedCall(id,save=false){
 try{
  const key='refoum-closed-calls:'+currentUser?.id+':'+queueCallStation;
  const rows=(JSON.parse(deviceStorage.getItem(key)||'[]')).filter(x=>Date.now()-x.at<86400000);
  if(save){if(!rows.some(x=>x.id===id))rows.push({id,at:Date.now()});deviceStorage.setItem(key,JSON.stringify(rows.slice(-500)));}
  return rows.some(x=>x.id===id);
 }catch{return false;}
}
function closeQueueCallCard(id){
 localClosedCall(id,true);
 document.querySelectorAll('.queue-call-card').forEach(el=>{if(el.dataset.callId===id)el.remove();});
 try{queueCallNotifications.get(id)?.close();}catch{}queueCallNotifications.delete(id);
 paintCallDismissAll();
 if(!document.querySelector('.queue-call-card')){stopCallAudio();window.speechSynthesis?.cancel();}
}
function clearQueueCallNotices(){
 document.querySelector('#queueCallNotices')?.replaceChildren();
 for(const n of queueCallNotifications.values())try{n.close();}catch{}
 queueCallNotifications.clear();
}
function redactQueueCallNotices(){
 document.querySelectorAll('.queue-call-card .call-notice-message').forEach(el=>{el.textContent='환자 안내가 도착했습니다. (환자명 가림)';});
 for(const n of queueCallNotifications.values())try{n.close();}catch{}
 queueCallNotifications.clear();
}
function showQueueCallNotice(id,title,message,data={},ref=null){
 const root=$('#queueCallNotices');if(!root)return false;
 const card=document.createElement('section');card.className='queue-call-card call-notice';card.dataset.callId=id;
 card.setAttribute('aria-label',title);
 if(!window.PTCallReply?.header||!window.PTCallReply?.mount){toast('호출 화면을 불러오지 못했습니다. 다시 연결하면 복구됩니다.',true);return false;}
 window.PTCallReply.header(card,{sourceStation:data.sourceStation,at:data.at,title,message});
 if(!data.responseOnly&&(title==='대기 환자 호출'||title==='맞춤 안내')){
  const replay=document.createElement('button');replay.type='button';replay.className='btn small';replay.textContent='다시 듣기';
  replay.addEventListener('click',()=>{if(queueCallCanUse()){resumeSavedCallAudio();void unlockCallBell().then(()=>playCallText(workPrefs.privacy?'환자 안내가 도착했습니다.':message,true)).catch(e=>toast(e.message,true));}});
  card.append(replay);
 }
 const actions=document.createElement('div');actions.className='queue-call-confirm-row call-notice-actions';card.append(actions);
 mountFlowCallReply(card,{...data,id},ref);
 root.append(card);paintCallDismissAll(); // Keep every unacknowledged call, oldest first, without replacing another modal.
 if(queueCallDesktopEnabled&&'Notification'in window&&Notification.permission==='granted'){
  try{
   const n=new Notification(title,{body:message,tag:id,icon:'./icon-192.png',requireInteraction:true,silent:true});
   queueCallNotifications.set(id,n);
   n.onclick=()=>{window.focus();card.scrollIntoView({block:'nearest'});(card.querySelector('input')||card.querySelector('button'))?.focus();};
   n.onclose=()=>{if(queueCallNotifications.get(id)===n)queueCallNotifications.delete(id);};
  }catch{toast('바탕화면 알림을 표시하지 못했습니다. 현황판 호출 팝업을 확인하세요.',true);}
 }
 return true;
}
window.addEventListener('pagehide',()=>{stopCallAudio();clearQueueCallNotices();window.speechSynthesis?.cancel();});
function queueCallSpeech(text,id,skipNative=false,info={}){try{const lease=JSON.parse(deviceStorage.getItem('refoum-web-signal-receiver:'+currentUser?.id+':'+queueCallStation)||'null');if(lease&&Date.now()-lease.at<8000)return;}catch{}
 if(id&&!skipNative&&deviceStorage.getItem('refoum-native-device')){void nativeOrWebSpeech(text,id,info);return;}
 if(!queueCallVoiceEnabled)return;
 try{playCallText(text,false,id,info);}catch{toast('호출 소리 재생이 차단됐습니다. 상단 호출 소리 켜기와 스피커를 확인하세요.',true);}
}

function announce189(data,message,kind){
 const info={kind,created:data.at};
 callStage189('display',kind,data.at);
 const muted=!queueCallVoiceEnabled||callVolume===0||!callSpeechLevel&&!callToneLevel;
 if(muted)callStage189('muted',kind);
 else if(callBell&&!callBellReady())callStage189('blocked',kind);
 void confirmCallArrival(data.id,kind==='desk');
 if(!muted)queueCallSpeech(message,data.id,false,info);
}
function receiveQueueCall(data){if(typeof nextReceptionMode!=='undefined'&&nextReceptionMode)return;
 if(!queueCallCanUse()||!data||(data.targetStation||'therapy')!==queueCallStation||typeof data.id!=='string'||queueCallSeen.has(data.id)||localClosedCall(data.id)||typeof data.name!=='string')return;
 const message=workPrefs.privacy&&!data.ticket?'대기 환자 알림이 도착했습니다.':window.PTCallReply.noticeMessage(data,false,'queue-call');
 if(!showQueueCallNotice(data.id,'대기 환자 호출',message,data,data.queueId?{queueId:data.queueId,calledAt:data.at}:null))return;queueCallSeen.add(data.id);announce189(data,message,'queue');
}

// v1.9.11 general patient announcements: name-only default, clinic-specific custom texts,
// receive on the other desk or therapy workstation group. No names stored locally.
function showDeskCall(){
 editingCallPreset=null;
 if(!queueCallCanUse()&&!IS_TRAINING)throw Error('직원 계정으로 HTTPS 병원 서버에 로그인한 뒤 안내하세요.');
 const defaults=quickCallDefaults();deskCallTemplate=defaults.template;
 const other=defaults.targetStation;
 const options=['frontdesk','therapy','manual','radiology'].filter(x=>x!==queueCallStation).map(x=>[x,stationName(x)]).map(([v,label])=>`<option value="${v}" ${v===other?'selected':''}>${esc(label)}</option>`).join('');
 openModal('맞춤 음성 안내',`<form id="deskCallForm" autocomplete="off">
  <div class="desk-call-summary"><span class="desk-call-mark">${icon('volume')}</span><div><strong>직원 PC 간 맞춤 음성 안내</strong><p>대기·베드에 없는 환자는 호출과 함께 대기에 자동 등록됩니다. 일반 직원 안내는 등록하지 않습니다.</p></div></div>
  <div class="form-two"><div class="field"><label for="deskCallName">호출할 환자 이름 (일반 안내는 생략)</label><input id="deskCallName" name="name" maxlength="40" autofocus autocomplete="off" placeholder="예: 홍길동"></div><div class="field"><label for="deskCallTarget">안내를 받을 PC</label><select id="deskCallTarget" name="targetStation">${options}</select></div></div>
  <div class="desk-call-presets" role="group" aria-label="자주 쓰는 안내 멘트"><span class="desk-call-preset-heading">빠른 안내 멘트</span><div class="desk-call-preset-grid"><button type="button" class="btn small soft" data-action="desk-template-preset" data-template="admission">물리치료 입실</button><button type="button" class="btn small soft" data-action="desk-template-preset" data-template="therapy">물리치료 대기</button><button type="button" class="btn small soft" data-action="desk-template-preset" data-template="xray">엑스레이 대기</button><button type="button" class="btn small soft" data-action="desk-template-preset" data-template="examination">진료 대기</button><button type="button" class="btn small soft" data-action="desk-template-preset" data-template="lab">검사 안내</button></div></div>
  <div class="field"><label for="deskStaffMessage">일반 직원 안내 (선택 · 입력하면 환자 호출 대신 전송)</label><textarea id="deskStaffMessage" maxlength="100" rows="2" placeholder="예: 도수치료가 끝났습니다. 물리치료 베드 준비 부탁드립니다."></textarea></div><div class="desk-call-preview"><small>받는 PC에서 재생될 안내 멘트</small><strong id="deskCallPreview"></strong></div>
  <details class="desk-call-custom"><summary>멘트 직접 편집 · 최근 사용 문구 저장</summary><div class="field"><label for="deskCallTemplate">호출 문구 (환자 이름 자동 삽입)</label><textarea id="deskCallTemplate" maxlength="120" rows="3">${esc(deskCallTemplate)}</textarea></div><div class="desk-call-preset"><button type="button" class="btn small soft" data-action="desk-template-preset" data-template="polite">정중한 안내</button><button type="button" class="btn small soft" data-action="desk-template-preset" data-template="repeat">반복 안내</button></div><p class="small">문구만 이 PC의 브라우저에 저장합니다. 환자 이름과 호출 내용은 저장하지 않습니다.</p></details>
  <div class="modal-footer"><button type="button" class="btn" data-action="close-modal">취소</button><button type="submit" class="btn primary" id="sendDeskCall">${icon('bell')} 확인 · 음성 안내 보내기</button></div>
  <div class="notice">${IS_TRAINING?'교육용 미리보기에서는 실제 호출되지 않습니다. ':''}받을 PC에서 수신 장소를 일치시켜 선택하고 <strong>이 PC 음성 수신 켜기</strong>를 눌러야 합니다. 받는 PC가 연결돼 있지 않으면 전달되지 않습니다.</div>
 </form>`,'desk-call',false);
 const section=document.createElement('section');section.className='saved-call-section';
 section.innerHTML=`<div class="between"><strong>저장 문구 · ${esc(stationName(queueCallStation))}</strong><button type="button" class="btn small" data-action="saved-call-new">새 문구</button></div><div id="savedCallPresets" class="desk-call-preset-grid"></div><div class="field"><label for="callPresetLabel">문구 이름</label><input id="callPresetLabel" maxlength="24" placeholder="예: 수액 + 물리치료"></div><p class="small">아래 안내 문구를 편집하고 저장하세요. 이름 대신 {name}을 사용합니다. 모드별 최대 20개 · 이 브라우저에 저장되며 다른 PC·브라우저와는 공유되지 않습니다.</p><div class="flex"><button type="button" class="btn small" data-action="saved-call-save">문구 저장 · 수정</button><button type="button" class="btn small" data-action="saved-call-delete">선택 문구 삭제</button></div>`;
 const custom=$('.desk-call-custom');custom.open=true;
 const form=$('#deskCallForm');form.prepend(section);
 const modes=document.createElement('div');modes.className='call-mode-tabs';modes.innerHTML='<button type="button" class="btn small" data-action="saved-call-mode" data-mode="simple">간편 모드</button><button type="button" class="btn small" data-action="saved-call-mode" data-mode="detail">상세 모드 · 기본 호출 설정</button>';section.after(modes);
 const defaultButton=document.createElement('button');defaultButton.type='button';defaultButton.className='btn small primary';defaultButton.dataset.action='saved-call-default';defaultButton.textContent='이 문구 · 수신 장소를 간편 호출 기본값으로 저장';custom.append(defaultButton);
 const detail=[custom,$('#deskStaffMessage').closest('.field'),$('#deskCallTarget').closest('.field'),form.querySelector('.desk-call-presets'),...section.querySelectorAll('.field,p,.flex')];
 detail.forEach(el=>el.dataset.callDetail='');
 const summary=form.querySelector('.desk-call-summary');summary.querySelector('strong').textContent='이름 입력 → 호출 · 대기등록';
 summary.querySelector('p').textContent='대기·베드에 없는 환자만 자동 등록합니다. 환자 이름과 차트번호를 확인한 뒤 호출합니다.';
 paintSavedCallPresets();setDeskCallMode(defaults.mode);$('#deskCallName')?.focus();
}
function updateDeskCallPreview(){
 const name=$('#deskCallName')?.value.trim()||'홍길동',template=namedDeskTemplate($('#deskCallTemplate')?.value||deskCallTemplate);
 const target=$('#deskCallPreview');if(target){const general=deskCallMode==='simple'?'':$('#deskStaffMessage')?.value.trim();target.textContent=general?'직원 안내: '+general:template.replace('{name}',name);}
}
function setDeskTemplatePreset(preset){
 const input=$('#deskCallTemplate');if(!input)return;
 const key=preset==='short'?'admission':preset;
 if(!Object.hasOwn(ANNOUNCEMENT_PRESETS,key))return;
 input.value=ANNOUNCEMENT_PRESETS[key];
 updateDeskCallPreview();
}
let deskCallRetry=null;
async function submitDeskCall(form){
 if(IS_TRAINING)throw Error('교육 화면에서는 음성 호출을 전송하지 않습니다.');
 if(!queueCallCanUse())throw Error('직원 로그인과 HTTPS 연결을 확인하세요.');
 const general=deskCallMode==='simple'?'':String($('#deskStaffMessage')?.value||'').trim();const name=general?'직원 안내':String($('#deskCallName')?.value||'').trim(),template=general?'{name}: '+general:namedDeskTemplate($('#deskCallTemplate')?.value||deskCallTemplate);
 let targetStation=String($('#deskCallTarget')?.value||'');
 if(!name||name.length>40||!/^[\p{L}\p{N} .·'-]+$/u.test(name))throw Error('환자 이름을 확인해 주세요.');
 if(!validDeskTemplate(template))throw Error('안내 문구는 {name}을 정확히 한 번 포함해야 하며 120자 이내여야 합니다.');
 if(!['therapy','frontdesk','manual','radiology'].includes(targetStation))throw Error('받는 PC 장소를 확인하세요.');
 if(targetStation===queueCallStation)throw Error('이 PC와 다른 수신 장소를 선택하세요. 같은 장소로는 안내할 수 없습니다.');
 const send=form.querySelector('[type="submit"]');if(send.disabled)return;send.disabled=true;
 try{
  if(!deskCallRetry){targetStation=await fix34Destination(targetStation);if(!targetStation)return;$('#deskCallTarget').value=targetStation;}
  const signature=JSON.stringify([name,template,targetStation,queueCallStation,!!general]);let request;
  if(deskCallRetry&&deskCallRetry.signature!==signature){
   if(!general&&deskCallRetry.body.callKind==='patient'){
    const prior=await api('/api/desk/call-receipt?id='+encodeURIComponent(deskCallRetry.body.requestId));
    if(prior.found)deskCallRetry=null;
   }
   if(deskCallRetry)throw Error('이전 호출의 환자와 문구로 전송 결과를 먼저 확인하세요.');
  }
  if(deskCallRetry){
   request=deskCallRetry.body;
   if(!general){
    const receipt=await api('/api/desk/call-receipt?id='+encodeURIComponent(request.requestId));
    if(receipt.found){deskCallRetry=null;closeModal();toast('호출 저장 확인 · '+new Date(receipt.at).toLocaleTimeString('ko-KR'));return;}
    if(!confirm('저장 기록이 아직 없습니다. 같은 호출을 다시 시도할까요?'))return;
   }
  }
  else {const identity=general?{}:await resolvePatientCallIdentity(name);if(!identity)return;const {resolvedName,...ref}=identity;request={name:resolvedName||name,template,targetStation,...ref,sourceMode:queueCallStation,callKind:general?'general':'patient',requestId:crypto.randomUUID()};deskCallRetry={signature,body:request};}
  const {sendPatientCall}=await import('/fix67/transport.js'),epoch=sessionEpoch,station=queueCallStation;
  const result=await sendPatientCall(body=>api('/api/desk/announce',{method:'POST',body:JSON.stringify(body)}),
    id=>api('/api/desk/call-receipt?id='+encodeURIComponent(id)),request,()=>epoch===sessionEpoch&&station===queueCallStation&&queueCallCanUse());deskCallRetry=null;
  if(!general&&userCan('view'))void refresh();
  if(!general){deskCallTemplate=template;try{deviceStorage.setItem(DESK_TEMPLATE_KEY,template);}catch{}}
  closeModal();
  const destinationName=stationName(targetStation);
  toast(result.replayed?'이미 처리된 호출을 확인했습니다. 중복 등록·재알림은 하지 않았습니다.':(general?'':patientCallRegistrationText(result.registration)+' · ')+(result.delivered>0?destinationName+' PC '+result.delivered+'개 연결에 호출 메시지를 보냈습니다. 실제 음성 재생 여부는 현장에서 확인하세요.':destinationName+' 수신 연결 대기 · 최근 10분 내 미응답 호출은 재접속 시 복구됩니다.'),!result.replayed&&!result.delivered);
 }catch(e){if(!e.callOutcomeUnknown&&e.status>=400&&e.status<500&&e.status!==408)deskCallRetry=null;
 if(deskCallRetry&&!general)send.textContent='전송 결과 확인';throw e;}finally{send.disabled=false;}
}
function deskCallNoticeText(data,privacy){return window.PTCallReply.noticeMessage(data,privacy,'desk-call');}
function receiveDeskCall(data){if(typeof nextReceptionMode!=='undefined'&&nextReceptionMode)return;
 if(!queueCallCanUse()||!data||data.targetStation!==queueCallStation||typeof data.id!=='string'||queueCallSeen.has(data.id)||localClosedCall(data.id)||typeof data.text!=='string')return;
 const message=deskCallNoticeText(data,workPrefs.privacy);
 if(!showQueueCallNotice(data.id,'맞춤 안내',message,data,data.responseOnly?null:{callId:data.id,calledAt:data.at}))return;queueCallSeen.add(data.id);announce189(data,message,'desk');
}

document.addEventListener('input',e=>{if(e.target.id==='deskStaffMessage')updateDeskCallPreview();});
document.addEventListener('change',e=>{if(e.target.id==='deskCallTarget')updateDeskCallPreview();});

// v1.9.58: replies are notifications, not a new call requiring another reply.
function receiveCallResponse(data){
 if(!queueCallCanUse()||!data||typeof data.id!=='string'||queueCallSeen.has(data.id)||localClosedCall(data.id)||!['acknowledged','hold','ready','waiting_ready','reply'].includes(data.status)||!['frontdesk','therapy','manual','radiology'].includes(data.sourceStation))return;
 if(data.status==='reply'){if(data.targetStation?queueCallStation!==data.targetStation:!data.callerId||currentUser?.id!==data.callerId)return;}
 else if(queueCallStation!==(data.targetStation||'frontdesk')&&(currentUser?.id!==data.callerId||queueCallStation===data.sourceStation))return;
 // Ignore legacy acknowledgement events while retaining delivery receipts.
 if(data.status!=='reply'){queueCallSeen.add(data.id);void confirmCallArrival(data.id);return;}
 
 const title=stationName(data.sourceStation)+' 답신';
 const message=window.PTCallReply.noticeMessage(data,workPrefs.privacy,'call-response');
 if(!showQueueCallNotice(data.id,title,message,data))return;queueCallSeen.add(data.id);announce189(data,message,'queue');
}

// Reconcile against persisted call state; never re-issue the sending command.
let callRecoveryBusy=false,callRecoveryLast=0,callRecoveryAttempt=0;
function paintCallDeliveryHealth(message){let el=$('#callDeliveryHealth');if(!el){const root=$('#workStatusSurface');if(!root)return;el=document.createElement('button');el.id='callDeliveryHealth';el.type='button';el.className='text-btn';el.dataset.action='work-call-settings';(root.querySelector('.work-status-line')||root).append(el);}const sound=!queueCallVoiceEnabled?'소리 꺼짐':callBell?.context?.state==='running'?'호출벨 준비됨':'소리 준비 필요 · 클릭';el.textContent=message||('호출 수신 '+(Date.now()-callRecoveryLast<20000?'연결 확인':'재연결 확인 중')+' · '+sound);}
async function confirmCallArrival(id,noticeShown=false,extra={}){if(!queueCallCanUse())return;try{return await api('/api/calls/received',{method:'POST',body:JSON.stringify({client:clientPageId,station:queueCallStation,ids:[id],...extra,...(noticeShown?{noticeShown:true}:{})})});}catch{/* Recovery retries receipts, never repeats sound for the same event. */}}
async function recoverPendingCalls(force=false){if(callRecoveryBusy||!queueCallCanUse()||!userCan('call')||!force&&Date.now()-callRecoveryAttempt<5000)return;callRecoveryAttempt=Date.now();callRecoveryBusy=true;const station=queueCallStation;try{const r=await api('/api/calls/pending?station='+encodeURIComponent(station)+'&client='+encodeURIComponent(clientPageId));if(station!==queueCallStation)return;for(const e of r.events||[]){if(queueCallSeen.has(e.data.id)){void confirmCallArrival(e.data.id,e.type==='desk-call');continue;}e.data.recovered=true;if(e.type==='queue-call')receiveQueueCall(e.data);else if(e.type==='desk-call')receiveDeskCall(e.data);else if(e.type==='call-response')receiveCallResponse(e.data);}callRecoveryLast=Date.now();paintCallDeliveryHealth();}catch{paintCallDeliveryHealth('호출 연결 확인 필요 · 복구 재시도 중');}finally{callRecoveryBusy=false;}}


async function nativeOrWebSpeech(text,id,info){
 const device=deviceStorage.getItem('refoum-native-device'),station=queueCallStation,userId=currentUser?.id,epoch=callAudioEpoch;
 const current=()=>currentUser?.id===userId&&queueCallStation===station&&epoch===callAudioEpoch&&queueCallCanUse()&&queueCallVoiceEnabled&&!localClosedCall(id);
 if(!device){queueCallSpeech(text,id,true,info);return;}
 const start=Date.now();
 let status;
 for(const afterGrace of [false,true]){
  if(afterGrace)await new Promise(r=>setTimeout(r,Math.max(0,start+4000-Date.now())));
  if(!current())return;
  if(callBell&&!callBellReady()&&!afterGrace)continue;
  status=await confirmCallArrival(id,false,{fallbackDevice:device,afterGrace});
  if(!current())return;
  if(status?.playback==='skip')return;
  if(status?.playback==='play'){
   queueCallSpeech(workPrefs.privacy?'호출 알림이 도착했습니다. 화면을 확인하세요.':text,id,true,info);return;
  }
 }
 // Unknown playback must not trigger a second broadcast.
 if(current()){paintCallDeliveryHealth('호출음 확인 필요 · 수신 팝업을 확인하세요');callStage189('audio-error',info.kind)}
}
function nativeReceiverControls(){return `<div class="notice"><strong>전용 호출 프로그램과 중복 소리 방지</strong><p>같은 PC에서 실행하는 v0.1.6 프로그램의 연결 코드를 입력하세요. 양쪽 직원 계정과 수신 장소가 같아야 합니다. 웹 팝업은 유지됩니다. 치료 종료음도 전용 프로그램의 수신·처리 상태에 따라 중복을 줄입니다. 웹 소리는 켜 두세요.</p><label for="nativeReceiverDevice">이 PC 연결 코드</label><input id="nativeReceiverDevice" value="${esc(deviceStorage.getItem('refoum-native-device')||'')}" placeholder="전용 프로그램의 연결 코드 붙여넣기" maxlength="36"><button type="button" class="btn" id="saveNativeReceiver">연결 저장 / 빈칸이면 해제</button><p>호출 후 4초 내 프로그램의 팝업·호출벨 처리 성공 응답이 없으면 웹에서 소리를 냅니다. 실제 스피커 출력까지 확인하는 기능은 아닙니다.</p></div>`;}
document.addEventListener('click',e=>{if(e.target.closest?.('#saveNativeReceiver')){const value=$('#nativeReceiverDevice').value.trim().toLowerCase();if(value&&!/^[a-f0-9-]{36}$/.test(value)){toast('전용 프로그램에 표시된 연결 코드를 확인하세요.',true);return;}if(value)deviceStorage.setItem('refoum-native-device',value);else deviceStorage.setItem('refoum-native-device','');toast(value?'이 PC 자동 중복 소리 방지를 저장했습니다.':'웹 호출 소리 즉시 재생으로 변경했습니다.');}});

document.addEventListener('change',e=>{if(!['callTonePreset','callToneLevel','callSpeechLevel'].includes(e.target.id))return;if(e.target.id==='callTonePreset')callTonePreset=e.target.value;else if(e.target.id==='callToneLevel')callToneLevel=Number(e.target.value);else callSpeechLevel=Number(e.target.value);stopCallAudio();applyCallMix();saveCareMix();try{deviceStorage.setItem('refoum-call-mix-v1',JSON.stringify({preset:callTonePreset,tone:callToneLevel,speech:callSpeechLevel}));}catch{toast('소리 설정 저장 실패',true)}const a=$('#toneMixValue'),b=$('#speechMixValue');if(a)a.textContent=callToneLevel+'%';if(b)b.textContent=callSpeechLevel+'%';});

function flowReplyApi(path,body){
 return body?api(path,{method:'POST',body:JSON.stringify(body)}):api(path);
}
function openReplyOperations(history=false,extra=[]){
 if(!queueCallCanUse()||!userCan('call')||!userCan('view'))return;
 window.PTCallReply.operations({station:queueCallStation,api:flowReplyApi,mask:workPrefs.privacy,
  legacy:[...savedCallPresets().map(p=>p.template.replace('{name}','환자분')),...extra],history});
}
function trackFlowReply(id,action,station,actor){
 if(currentUser?.id!==actor||queueCallStation!==station||!queueCallCanUse()||!userCan('view'))return;
 return window.PTCallReply.track(flowReplyApi,station,id,action);
}
function flowReplyMode(){
 if(typeof frontdeskMode!=='undefined'&&frontdeskMode)return 'frontdesk';
 if(typeof manualWorkMode!=='undefined'&&manualWorkMode)return 'manual';
 return typeof frontdeskMode!=='undefined'&&typeof manualWorkMode!=='undefined'?'therapy':null;
}
function mountFlowCallReply(card,data,ref){
 const station=queueCallStation,mode=flowReplyMode(),actor=currentUser?.id,root=card.querySelector('.queue-call-confirm-row');
 const presets=savedCallPresets().map(p=>p.template.replace('{name}','환자분'));
 window.PTCallReply.mount(root,{id:data.id,ref,sourceStation:data.sourceStation,canReplySender:data.canReplySender,presets,manage:()=>window.PTCallReply.operations({station,api:flowReplyApi,mask:workPrefs.privacy,legacy:presets}),mode,getMode:flowReplyMode,close:closeQueueCallCard,
  mark:Number.isFinite(data.at)?action=>trackFlowReply(data.id,action,station,actor):null,
  loadPhrases:ref&&window.PTCallReply.track?currentMode=>flowReplyApi('/api/reply-operations?station='+encodeURIComponent(station)).then(data=>data):null,
  canSend:()=>currentUser?.id===actor&&queueCallStation===station&&queueCallCanUse()&&userCan('view'),
  send:payload=>api(payload.replyScope==='sender'?'/api/queue/respond-origin':'/api/queue/respond',{method:'POST',body:JSON.stringify({...payload,station})}),result:toast});
}
function closeVisibleCalls(){
 for(const card of document.querySelectorAll('#queueCallNotices .queue-call-card')){
  closeQueueCallCard(card.dataset.callId);void trackFlowReply(card.dataset.callId,'closed',queueCallStation,currentUser?.id)?.catch(()=>{});
 }
 stopCallAudio();window.speechSynthesis?.cancel();
}
function workspacePreference(key){try{return deviceStorage.getItem(key)||'';}catch{return '';}}
function applyWorkspaceBranding(){document.body.classList.toggle('hide-board-brand',workspacePreference('refoum-hide-board-brand')==='yes');}
function workspaceBedIcon(){
 const paths={standard:'M4 18V6m0 8h16v6m-16-2h16M7 10h4v4H7zm4 0h6a3 3 0 0 1 3 3v1',cushion:'M3 17h18M5 17v3m14-3v3M4 15V9a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2v6M7 7v8m3-5h7',table:'M3 11h18v4H3zM6 15v5m12-5v5M6 8h5v3H6z',recliner:'M5 5l4 9h9l3 4M5 8l-2 1 4 9h13M8 18v3m10-3v3'};
 const d=paths[workspacePreference('refoum-bed-icon')]||paths.standard;
 return `<svg class="icon workspace-bed-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${d}"/></svg>`;
}

// Keep the board, queue menu and keyboard shortcut on one admission request.
// Only therapy -> frontdesk uses this protocol. Front desk waiting notices are unchanged.
const admissionBusy186=new Set(),admissionLater186=new Map();
function delayedRequest186(r){return r?.status==='back'&&admissionLater186.get(r.queueId)===r.calledAt;}
function requestLabel186(r){return delayedRequest186(r)?'나중에 호출':window.RF186.label(r);}
function laterRequest186(q){
 const r=requestRow186(q);
 return admitTherapy186()&&r?.status==='back'&&!delayedRequest186(r)?'<button type="button" class="arrival186-later" data-id="'+esc(q.id)+'" data-action="arrival-later" data-called="'+esc(String(r.calledAt))+'" title="이 화면에서 복귀 확인 후 나중에 호출">나중에</button>':'';
}
function admitTherapy186(){return queueCallStation==='therapy'&&callWorkplace()==='therapy';}
function admitUI186(){
 return typeof window!=='undefined'&&window.RF186&&queueCallCanUse()&&userCan('view')&&userCan('call')&&['therapy','frontdesk'].includes(queueCallStation);
}
function requestRow186(q){
 if(!q||!admitUI186())return null;
 const r=window.RF186.find(q.id);
 return r?.status&&r.status!=='ready'?r:null;
}
function admissionHistory186(){
 return admitUI186()?'<button type="button" class="btn soft small" data-action="arrival-history" title="입실 요청 · 답신 이력">호출 이력</button>':'';
}
function requestState186(q){
 if(!admitUI186())return '';
 const r=requestRow186(q);
 const b=r?.bedId&&state.beds.find(b=>b.id===r.bedId);
 const label=r?requestLabel186(r):q.automatic?'내원 확인 필요':'';
 if(!label)return '';
 return '<span class="arrival186-status" data-stage="'+esc(r?.status||'ready')+'" data-arrival-state="'+esc(q.id)+'">'+esc((b?bedTitle(b)+' 사전 지정 · ':'')+label)+'</span>';
}
function admissionButton186(q,bedId=''){
 const r=requestRow186(q),key=esc(q.id);
 if(!admitTherapy186()&&!r)return '';
 const desk=queueCallStation==='frontdesk';
 let label='호출',a='call-waiting',hint='안내데스크에 입실 요청',glyph='bell';
 const disabled=!q.chart||q.identityStatus==='unresolved'||q.away||r?.status==='away'||!window.RF186?.online();
 let off=disabled;
 if(desk){
  if(r.status==='away'){a='arrival-return';label='환자 복귀';hint='복귀를 물리치료실에 알리기';glyph='check';off=false;}
  else if(r.status==='sent'){a='arrival-history';label='요청 확인';hint='안내 요청 이력';glyph='history';off=false;}
  else return '';
 }else if(r?.status==='sent'){
  a='arrival-cancel';label='요청 취소';hint='안내데스크에 보낸 요청 취소';glyph='';off=false;
 }else if(r?.status==='moving'){
  if(!bedId)return '';
  a='assign-queue';label='입실 확인';hint='도착한 환자의 베드와 치료 확인';glyph='bed';off=!userCan('edit');
 }else if(r?.status==='away'||q.away){
  return '';
 }else if(r?.status==='back'&&!delayedRequest186(r)){label='지금 호출';}
 else if(q.identityStatus==='unresolved'||!q.chart){label='차트 확인';a='queue-identity';glyph='user';hint='차트번호 확인 후 호출';off=!userCan('edit');}
 else if(!window.RF186?.online()){hint='안내데스크 수신 PC가 연결되지 않았습니다.';label='데스크 미연결';glyph='';}
 else if(bedId){label='다음 환자 호출';}
 if(admissionBusy186.has(q.id)){label='전송 중';off=true;}
 return '<button type="button" class="btn small queue-call-btn arrival186-action" data-id="'+key+'" data-action="'+a+'" data-bed="'+esc(bedId)+'" data-called="'+esc(String(r?.calledAt||0))+'" title="'+esc(hint)+'" aria-label="'+esc(displayName(q.name)+'님 '+hint)+'" '+(off?'disabled':'')+'>'+(glyph?icon(glyph):'')+label+'</button>';
}
function released186(q){
 const r=requestRow186(q);
 return r?.bedId&&admitTherapy186()&&userCan('edit')?'<button type="button" data-action="arrival-release" data-id="'+esc(q.id)+'" data-called="'+esc(String(r.calledAt))+'">사전 지정 해제</button>':'';
}
function bedCandidates187(){
 const byBed=new Map();let next=null;
 for(const q of state.queue){
  if(q.status!=='waiting')continue;
  const r=window.RF186.find(q.id);
  if(r?.bedId){byBed.set(r.bedId,q);continue}
  if(q.away||q.automatic||q.waitReason||!q.chart||q.identityStatus==='unresolved')continue;
  if(r&&!['ready','cancelled'].includes(r.status)&&!delayedRequest186(r))continue;
  if(!next||(q.careSort??q.createdAt)<(next.careSort??next.createdAt))next=q;
 }
 return {byBed,next};
}
function bedRequest186(b,prepared){
 if(!admitUI186()||!admitTherapy186()||!userCan('edit')||workPrefs.privacy||largeView||b.id==='preview'||C.bedArea(b)!=='therapy'||b.visitId||(b.readiness||'ready')!=='ready')return '';
 const choices=prepared||bedCandidates187(),reserved=choices.byBed.get(b.id),q=reserved||choices.next;
 if(!q||!reserved&&!window.RF186.online())return '';
 return '<div class="arrival186-next"><span><b>'+(reserved?'사전 지정':'다음')+' · '+esc(displayName(q.name))+'</b> '+esc(displayChart(q.chart))+'</span>'+
   (reserved?'<small>'+esc(requestLabel186(requestRow186(q)))+'</small>':'')+admissionButton186(q,b.id)+'</div>';
}
async function admissionSend186(action,q,bedId='',calledAt=0){
 if(!admitUI186()||work19Away||maintenanceStatus.active||versionMismatch)throw Error('호출 권한과 서버 연결을 확인하세요.');
 const desk=action==='return';
 if(desk?queueCallStation!=='frontdesk':!admitTherapy186())throw Error('이 PC의 업무 모드와 수신 장소를 다시 확인하세요.');
 if(admissionBusy186.has(q.id))return;
 const r=requestRow186(q),options={};
 if(action==='call'){
  if(q.away||!q.chart||q.identityStatus==='unresolved'||['sent','moving','away'].includes(r?.status))throw Error('현재 대기 상태와 이전 안내 요청을 확인하세요.');
  if(!window.RF186.online())throw Error('안내데스크 PC 연결이 확인되지 않습니다. 호출을 보내지 않았습니다.');
  if(bedId){
   const b=state.beds.find(b=>b.id===bedId);
   if(!b||b.visitId||(b.readiness||'ready')!=='ready'||C.bedArea(b)!=='therapy'||!userCan('edit')||workPrefs.privacy)throw Error('현재 베드 상태를 다시 확인하세요.');
   options.bedId=b.id;
  }
  options.chart=q.chart;
  const snapshot=window.RF186.find(q.id);
  const duplicate=snapshot?.duplicate||activeNamesakeChart(q);
  const arrive=snapshot?.automatic??q.automatic;
  if(workPrefs.privacy&&(duplicate||arrive||q.waitReason))throw Error('환자명 가림을 해제한 후 환자와 대기 상태를 확인하세요.');
  if(duplicate||arrive||q.waitReason){
   const lines=[q.name+' · 차트 '+q.chart,duplicate?'동명이인입니다. 차트번호를 확인하세요.':'',arrive?'예약 환자가 실제 내원했는지 확인하세요.':'',q.waitReason?'대기 사유 · '+q.waitReason:'','환자와 상태를 확인하고 안내데스크에 요청할까요?'];
   if(!confirm(lines.filter(Boolean).join('\n')))return;
   if(duplicate)options.confirmName=true;
   if(q.waitReason)options.confirmHold=true;
   if(arrive)options.confirmArrival=true;
  }
 }else{
  if(!r||r.calledAt!==calledAt||action==='cancel'&&r.status!=='sent'||desk&&r.status!=='away'||action==='release'&&(!r.bedId||!userCan('edit')))throw Error('요청 상태가 변경됐습니다. 최신 입실 대기를 확인하세요.');
  if(action==='release'&&!confirm('해당 베드의 사전 지정만 해제할까요? 환자의 안내 요청은 유지됩니다.'))return;
 }
 const epoch=sessionEpoch;
 admissionBusy186.add(q.id);
 try{
  await window.RF186.send(action,q.id,options);
  if(epoch!==sessionEpoch)return;
  toast(({call:'안내데스크에 입실을 요청했습니다.',cancel:'안내 요청을 취소했습니다.',return:'물리치료실에 복귀를 알렸습니다.',release:'사전 지정을 해제했습니다.'})[action]);
  return true;
 }finally{
  admissionBusy186.delete(q.id);
  if(epoch===sessionEpoch)scheduleAdmissionPaint186();
 }
}
// Patch only changed fragments. Never replace live patient notes or restart timers.
function paintAdmissionLabels186(){
 if(!admitUI186()||document.hidden)return;
 for(const node of $$('[data-arrival-state]')){
  const r=window.RF186.find(node.dataset.arrivalState);
  if(!r||r.status==='ready')continue;
  const b=r.bedId&&state.beds.find(b=>b.id===r.bedId);
  const text=(b?bedTitle(b)+' 사전 지정 · ':'')+requestLabel186(r);
  if(node.textContent!==text)node.textContent=text;
 }
}
// Update only the admission state of the affected waiting entries. Membership,
// sorting and newly added entries remain under the board's normal renderer.
const admissionVisual187=new WeakMap(),admissionBed187=new WeakMap();
function paintRequests187(){
 const list=$('#queueList185');
 if(!list)return;
 const queue=new Map(state.queue.filter(q=>q.status==='waiting').map(q=>[q.id,q]));
 const scroll=list.scrollTop,canCall=window.RF186.online(),desk=queueCallStation;
 let prefs,modified=false,index=-1;
 for(const ticket of list.querySelectorAll('.waiting-ticket[data-queue-drag]')){
  index++;
  const q=queue.get(ticket.dataset.queueDrag);if(!q)continue;
  const r=requestRow186(q);
  const stamp=JSON.stringify([canCall,desk,r?.calledAt,r?.status,r?.bedId,r&&requestLabel186(r),admissionBusy186.has(q.id)]);
  if(admissionVisual187.get(ticket)===stamp)continue;
  if(ticket.querySelector('.rf-editor,:popover-open')){
   if(!ticket.rfDeferred187){
    ticket.rfDeferred187=true;
    const done=()=>{
     if(ticket.querySelector('.rf-editor,:popover-open'))return;
     observer.disconnect();ticket.removeEventListener('toggle',done,true);
     ticket.rfDeferred187=false;scheduleAdmissionPaint186();
    };
    const observer=new MutationObserver(done);observer.observe(ticket,{subtree:true,childList:true});
    ticket.addEventListener('toggle',done,true);
   }
   continue;
  }
  const template=document.createElement('template');
  template.innerHTML=waitingTicketHTML(q,index,prefs??=readMiniPrefs());
  const fresh=template.content.firstElementChild;
  // Compare normalized markup only for server-controlled fragments. The skin
  // separately decorates the card, and its elapsed time label may have ticked.
  const slice=el=>[...el.querySelectorAll('.arrival186-status,.arrival186-later,.waiting-ticket-actions [data-action="assign-queue"],.queue-call-btn,[data-action="arrival-release"]')].map(n=>n.outerHTML).join('');
  if(slice(ticket)===slice(fresh)){admissionVisual187.set(ticket,stamp);continue}
  const focused=ticket.contains(document.activeElement),action=focused&&document.activeElement.dataset.action;
  ticket.replaceWith(fresh);admissionVisual187.set(fresh,stamp);modified=true;
  if(focused){
   const button=action&&[...fresh.querySelectorAll('[data-action]')].find(n=>n.dataset.action===action&&!n.disabled);
   (button||fresh).focus({preventScroll:true});
  }
 }
 if(modified)list.scrollTop=scroll;
}
let admissionFrame186;
function scheduleAdmissionPaint186(){
 if(admissionFrame186||typeof requestAnimationFrame!=='function')return;
 admissionFrame186=requestAnimationFrame(()=>{
  admissionFrame186=null;
  if(!booted||!admitUI186()||drag||queueDragId||work19Away)return;
  for(const [id,time] of admissionLater186){const row=window.RF186.find(id);if(row?.status!=='back'||row.calledAt!==time)admissionLater186.delete(id);}
  paintRequests187();
  let choices;
  for(const slot of $$('[data-arrival-bed]')){
   const b=state.beds.find(x=>x.id===slot.dataset.arrivalBed);
   const html=b?bedRequest186(b,choices??=bedCandidates187()):'';
   if(admissionBed187.get(slot)===html)continue;
   admissionBed187.set(slot,html);
   if(!slot.childElementCount&&!html)continue;
   const t=document.createElement('template');t.innerHTML=html;
   if(slot.innerHTML!==t.innerHTML)slot.replaceChildren(t.content);
  }
  if(frontdeskMode)paintFrontdesk(true);
 });
}
if(typeof document!=='undefined')document.addEventListener?.('rf186change',scheduleAdmissionPaint186);
