(function(){'use strict';
if(window.top!==window)return;
const context=window.__REFOUM_UNIFIED_CONTEXT__;
if(!context||!window.chrome||!window.chrome.webview)return;
const host=window.chrome.webview,dirty=new Set();let manualAlarm=false;
function post(action){host.postMessage(action);}
function store(key,value){try{localStorage.setItem(key,value);}catch{}}
store('refoum-native-device',context.device);
function privacyPreference(value){try{const prefs=JSON.parse(localStorage.getItem('pt-board-work-v3')||'{}');prefs.privacy=!!value;store('pt-board-work-v3',JSON.stringify(prefs));}catch{}store('refoum-radio-privacy',value?'on':'off');}
privacyPreference(context.privacy);
window.refoumUnifiedPrivacy=function(value){context.privacy=!!value;const button=document.getElementById('privacyButton')||document.getElementById('privacy');if(button&&button.getAttribute('aria-pressed')!==String(!!value))button.click();privacyPreference(value);};
store('pt-board-call-voice-v1935','false');store('pt-board-call-desktop-v1924','false');store('pt-board-desktop-v12','{"enabled":false}');
try{const alarm=JSON.parse(localStorage.getItem('pt-board-alarm-v12')||'{}');alarm.volume=0;store('pt-board-alarm-v12',JSON.stringify(alarm));}catch{store('pt-board-alarm-v12','{"volume":0}');}
function targetId(value){return typeof value==='string'&&value.length>0&&value.length<=250&&!/[\x00-\x1f]/.test(value);}
function canNavigate(){for(const node of dirty)if(!node.isConnected||node.disabled)dirty.delete(node);return dirty.size===0&&!document.querySelector('dialog[open] form');}
window.refoumUnifiedCanNavigate=canNavigate;
window.refoumUnifiedNavigate=function(target){
 if(!canNavigate())return {ok:false,reason:'dirty'};
 if(target.quickWork){if(typeof window.refoumQuickWorkTarget!=='function'||typeof booted==='undefined'||!booted)return {ok:false,reason:'loading'};void window.refoumQuickWorkTarget(target.quickWork).catch(error=>toast(error.message,true));return {ok:true};}
 if(['today-bookings','sheet-manage'].includes(target.bookingPanel)){
  if(typeof booted==='undefined'||!booted)return {ok:false,reason:'loading'};
  if(typeof showTodayBookings!=='function'||!userCan('view'))return {ok:false,reason:'missing'};
  if(target.bookingPanel==='today-bookings')showTodayBookings();else showSheetManagement();
  return {ok:true};
 }
 if(target.replyManagement===true){
  const phrases=Array.isArray(target.legacyReplyPhrases)?target.legacyReplyPhrases.filter(x=>typeof x==='string'&&x.length<=200).slice(0,12):[];
  if(typeof window.openReplyOperations==='function'&&document.querySelector('#workNavSurface [data-action="reply-operations"]')){window.openReplyOperations(false,phrases);return {ok:true};}
  if(typeof window.refoumRoomReplyManagement==='function'&&window.refoumRoomReplyManagement(phrases))return {ok:true};
  return {ok:false,reason:'loading'};
 }
 if(target.recordReview===true){
  if(!document.querySelector('#workNavSurface [data-action="record-export"]'))return {ok:false,reason:'missing'};
  window.open('/record-export','_blank','noopener');
  return {ok:true};
 }
 if(target.bedId&&targetId(target.bedId)){const button=[...document.querySelectorAll('[data-action="select-bed"]')].find(x=>x.dataset.id===target.bedId);if(!button)return {ok:false,reason:'missing'};button.click();button.scrollIntoView({block:'center'});return {ok:true};}
 if(target.queueId&&targetId(target.queueId)){const button=document.querySelector('#workNavSurface [data-action="queue"]');if(!button)return {ok:false,reason:'missing'};button.click();return {ok:true};}
 if(target.mode){const button=[...document.querySelectorAll('[data-action="work-mode"]')].find(x=>x.dataset.mode===target.mode);if(!button)return {ok:false,reason:'missing'};button.click();return {ok:true};}
 return {ok:false,reason:'missing'};
};
document.addEventListener('input',e=>{if(e.target.matches('input,textarea,select')&&!['fdQuickName','deskCallName','callName'].includes(e.target.id))dirty.add(e.target);},true);
document.addEventListener('change',e=>{if(e.isTrusted&&e.target.id==='displayPrivacy'){e.preventDefault();e.stopImmediatePropagation();post(e.target.checked?'privacy-on':'privacy-off');return;}if(e.target.matches('input,textarea,select')&&e.target.closest('form'))dirty.add(e.target);},true);
document.addEventListener('submit',e=>{if(e.target.id==='loginForm'){e.preventDefault();e.stopImmediatePropagation();post('settings');}},true);
const nativeSettings=new Set(['work-call-settings','work-call-max','toggle-call-voice','enable-call-desktop','preview-call-volume','sound','alarm-settings','alarm-settings-from-alert','desktop-settings']);
document.addEventListener('click',e=>{const button=e.target.closest('[data-action]');if(!button)return;const action=button.dataset.action;if(e.isTrusted&&action==='toggle-privacy'){e.preventDefault();e.stopImmediatePropagation();post('privacy-toggle');return;}if(action==='logout'||nativeSettings.has(action)){e.preventDefault();e.stopImmediatePropagation();post(action==='logout'?'logout':'sound-settings');return;}if(action==='alerts')manualAlarm=true;},true);
function apply(){
 if(!document.getElementById('refoumUnifiedStyle')){const style=document.createElement('style');style.id='refoumUnifiedStyle';style.textContent='#queueCallNotices{display:none!important}[data-action="work-call-max"]{display:none!important}';document.head.append(style);}
 const login=document.querySelector('#loginForm');if(login&&!login.dataset.unified){login.dataset.unified='true';login.replaceChildren();const p=document.createElement('p');p.textContent='통합 앱의 연결 설정에서 한 번 로그인하면 전체 화면과 미니창이 함께 연결됩니다.';const button=document.createElement('button');button.type='button';button.className='btn primary';button.textContent='통합 로그인 열기';button.onclick=()=>post('settings');login.append(p,button);}
 const alarm=document.querySelector('#alarmModal');if(alarm&&alarm.open&&!manualAlarm)alarm.close();if(alarm&&!alarm.open)manualAlarm=false;
}
let queued=false;function schedule(){if(queued)return;queued=true;queueMicrotask(()=>{queued=false;apply();});}
document.addEventListener('DOMContentLoaded',()=>{apply();new MutationObserver(schedule).observe(document.body,{subtree:true,childList:true,attributes:true,attributeFilter:['open']});});
})();
