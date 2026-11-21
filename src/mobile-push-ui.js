// Server Web Push is independent of page timers. No patient data is cached.
let mobileModalEpoch=0,mobileTesting=false;
let mobileAccountProfile=null;
const mobilePushTypes=[['treatment','치료 종료',15,'view'],['waiting','대기환자 호출',10,'call'],['staff','직원 호출',10,'call'],['message','직원 메시지',120,'message'],['urgent','긴급 업무 요청',30,'message'],['notice','일반 안내',720,'view']];
function mobileTypeControls(p,managed=false){
 return mobilePushTypes.map(([key,label,minutes,permission])=>{
  const allow=typeof userCan==='function'?userCan(permission):true;
  const row=p.types?.[key]||{enabled:key==='treatment'?p.treatments:key==='waiting'||key==='staff'?p.calls:false,important:key==='treatment',minutes};
  const checked=k=>row[k]?'checked':'';
  return `<fieldset class="mobile-push-card" data-push-type="${key}" ${allow?'':'disabled'}><legend>${label}</legend>
   ${managed?'':`<label><input type="checkbox" data-push-field="enabled" ${checked('enabled')}> 받기</label>`}
   <label>소리<select data-push-field="quiet"><option value="off">기기 기본</option><option value="on" ${row.quiet?'selected':''}>조용한 알림</option></select></label>
   <label><input type="checkbox" data-push-field="vibrate" ${checked('vibrate')}> 진동 요청</label>
   <label><input type="checkbox" data-push-field="important" ${checked('important')}> 중요 표시</label>
   <label>유효시간 (분)<input type="number" data-push-field="minutes" min="1" max="1440" step="1" value="${row.minutes}" inputmode="numeric"></label>
   ${allow?'':'<small>이 계정에 필요한 권한이 없습니다.</small>'}</fieldset>`;
 }).join('');
}
function mobileTypeValues(){
 return Object.fromEntries([...document.querySelectorAll('[data-push-type]')].map(el=>{
  const field=name=>el.querySelector('[data-push-field="'+name+'"]');
  return [el.dataset.pushType,{enabled:!el.disabled&&(field('enabled')?.checked??false),quiet:field('quiet').value==='on',
   vibrate:field('vibrate').checked,important:field('important').checked,minutes:Number(field('minutes').value)}];
 }));
}
function mobileDiagnostics(sub,status,supported,lastResult){
 const permission=typeof Notification==='undefined'?'unknown':Notification.permission;
 const device=status.device||{},test=device.lastTest;
 let key='미확인';
 if(supported&&!sub)key='구독 없음';
 if(sub&&sub.options?.applicationServerKey&&status.publicKey){
  try{
   const saved=new Uint8Array(sub.options.applicationServerKey),current=base64Bytes(status.publicKey);
   key=saved.length===current.length&&saved.every((n,i)=>n===current[i])?'구독 키 일치':'서버 키 변경 · 수신 시작을 다시 누르세요.';
  }catch{key='구독 키 확인 필요';}
 }else if(sub)key='브라우저 구독 있음 · 키 미확인';
 const fmt=at=>at?new Date(at).toLocaleString('ko-KR'):'기록 없음';
 const entries=[
  ['알림 권한',({granted:'허용됨',denied:'차단됨 · 기기의 사이트 알림 권한을 켜세요.',default:'미허용 · 이 기기 수신 시작을 눌러 허용하세요.'})[permission]||'지원 여부 또는 권한 미확인'],
  ['기기 등록',device.active?'등록됨 · 수신 기간 내':device.registered?'등록됨 · 수신 꺼짐 또는 기간 만료':'이 계정으로 등록되지 않음'],
  ['푸시 구독',key],
  ['마지막 서버 연결',status.checkedAt?'응답 확인 · '+fmt(status.checkedAt):'확인 필요'],
  ['마지막 전송',lastResult?lastResult+' · '+fmt(device.lastResult?.at):'전송 기록 없음'],
  ['테스트 푸시',test?.openedAt?'이 기기에서 알림 열기 확인 · '+fmt(test.openedAt):test?.result==='accepted'?'푸시 서비스 접수 · 기기 수신 확인 필요':test?.result==='queued'?'서버 대기 · 상태를 새로고침하세요.':test?'발송 또는 수신 확인 필요 · 연결을 확인하고 다시 테스트하세요.':'테스트 기록 없음']
 ];
 return `<details class="mobile-push-advanced" open><summary>푸시 상태 점검</summary><dl class="mobile-diagnostics">${entries.map(([label,value])=>`<div><dt>${label}</dt><dd>${esc(value)}</dd></div>`).join('')}</dl></details>`;
}
function mobileProfileForm(profile,p){
 const rules=profile||{scope:'station',workOnly:false,from:'09:00',to:'18:00'};
 return `<form id="mobilePushProfile" class="mobile-push-card">
  <label>수신 범위<select name="scope">${[['station','기기에 설정한 부서'],['mine','내 담당 환자 중심'],['all','전체 부서']].map(([key,title])=>`<option value="${key}" ${rules.scope===key?'selected':''}>${title}</option>`).join('')}</select></label>
  <div class="mobile-push-type-grid">${mobilePushTypes.map(([key,title,,perm])=>{
   const allow=typeof userCan==='function'?userCan(perm):true;
   const on=profile?.enabled[key]??(p.types?.[key]?.enabled??(key==='treatment'?p.treatments:['staff','waiting'].includes(key)&&p.calls));
   return `<label><input type="checkbox" name="${key}" ${allow&&on?'checked':''} ${allow?'':'disabled'}> ${title}</label>`;
  }).join('')}</div>
  <label><input type="checkbox" name="workOnly" ${rules.workOnly?'checked':''}> 설정한 근무시간에만 푸시 (한국시간)</label>
  <div class="mobile-push-type-grid"><label>시작<input type="time" name="from" value="${rules.from}" required></label><label>종료<input type="time" name="to" value="${rules.to}" required></label></div>
  <p class="small">계정에서 유형과 범위를 정합니다. 이 기기의 잠금화면·소리·진동은 아래에서 설정하세요. 담당자가 배정되지 않은 환자 호출은 내 담당 수신에서 제외됩니다.</p>
  <button class="btn primary" type="submit">직원 계정 설정 저장</button></form>`;
}
async function saveMobileProfile(f){
 const data=new FormData(f),button=f.querySelector('button');
 if(button.disabled)return;
 button.disabled=true;
 try{
  await api('/api/push/profile',{method:'POST',body:JSON.stringify({scope:data.get('scope'),workOnly:data.has('workOnly'),from:data.get('from'),to:data.get('to'),
   enabled:Object.fromEntries(mobilePushTypes.map(([key])=>[key,data.has(key)]))})});
  toast('직원 계정 설정을 저장했습니다.');await showLocalMobile();
 }finally{button.disabled=false;}
}
async function mobileSubscription(){const r=await navigator.serviceWorker?.getRegistration();return await r?.pushManager?.getSubscription();}
async function showLocalMobile(){
 const epoch=++mobileModalEpoch,session=sessionEpoch;
 openModal('모바일 푸시 · iOS/Android','<p role="status">알림 연결 상태 확인 중…</p>','mobile');
 try{const sub=await mobileSubscription(),status=await api('/api/push/status',{method:'POST',body:JSON.stringify({endpoint:sub?.endpoint||''})});if(epoch!==mobileModalEpoch||session!==sessionEpoch||modalKind!=='mobile')return;
 config.pushEnabled=status.enabled;config.vapidPublicKey=status.publicKey;
 mobileAccountProfile=status.profile||null;
 const p=status.device?.prefs||{calls:true,treatments:true,station:typeof queueCallStation==='string'?queueCallStation:'therapy',hours:12};
 const ios=/iPhone|iPad|iPod/.test(navigator.userAgent)||(navigator.platform==='MacIntel'&&navigator.maxTouchPoints>1),home=matchMedia('(display-mode: standalone)').matches||navigator.standalone===true;
 const supported=window.isSecureContext&&'serviceWorker'in navigator&&'PushManager'in window&&'Notification'in window&&(!ios||home),active=status.device?.active;
 const result={accepted:'푸시 서비스 접수 완료 (실제 화면 도착 여부는 기기에서 확인)',expired:'구독 만료 · 다시 등록 필요','auth-error':'서버 푸시 인증 실패','send-error':'전송 실패 · 인터넷 연결 확인','delivery-unknown':'푸시 서비스 접수 여부를 확인할 수 없습니다'}[status.device?.lastResult?.status];
 openModal('모바일 푸시 · iOS/Android',`<div class="notice ${active?'':'amber'}"><strong>${active?'이 기기 수신 중':status.enabled?'서버 준비 완료 · 이 기기 수신을 시작하세요':'서버 모바일 푸시 꺼짐'}</strong>${active?'<br>수신 종료: '+esc(new Date(status.device.until).toLocaleString('ko-KR')):''}${result?'<br>최근 전송: '+esc(result):''}${status.error?'<br>'+esc(status.error):''}</div>
 <p>${ios?'아이폰: <strong>Safari → 공유 → 홈 화면에 추가 → 추가한 앱으로 실행</strong>한 뒤 수신을 시작하세요. iOS 16.4 이상이 필요합니다.':'안드로이드: <strong>Chrome에서 현황판 열기 → 이 기기 수신 시작 → 알림 허용</strong> 순서로 등록하세요. Chrome 메뉴의 홈 화면에 추가 또는 앱 설치는 선택 사항입니다. 카카오톡 등의 앱 내부 브라우저에서는 Chrome으로 다시 열어주세요.'}<br>두 기기 모두 인증서 경고 없는 HTTPS 연결이 필요합니다.</p>
 ${mobileDiagnostics(sub,status,supported,result)}
 <details class="mobile-push-advanced"><summary>직원 계정 설정 · 모든 등록 기기에 적용</summary>${mobileProfileForm(mobileAccountProfile,p)}</details>
 <div class="mobile-push-settings">
 <label>이 기기의 잠금화면·알림센터 정보<select id="mpPrivacy"><option value="protected">보호 표시</option><option value="detailed" ${p.preview===true?'selected':''}>상세 표시</option></select></label>
 <label for="mpStation">이 기기의 수신 장소<select id="mpStation">${[['therapy',stationName('therapy')],['frontdesk','안내데스크'],['manual',stationName('manual')],['radiology','방사선실']].map(([id,label])=>`<option value="${id}" ${p.station===id?'selected':''}>${esc(label)}</option>`).join('')}</select></label>
 </div>
 <details class="mobile-push-advanced"><summary>알림 종류별 수신 · 소리 · 유효시간</summary>
 <p class="small">조용한 알림은 지원 브라우저에서 소리와 진동을 끕니다. 진동·중요 표시는 지원 범위에서 요청하며, 최종 소리와 노출은 기기 설정을 따릅니다. PC와 SIGNAL 설정은 별도입니다.</p>
 <div class="mobile-push-settings">${mobileTypeControls(p,!!mobileAccountProfile)}</div></details>
 <div class="field"><label for="mpHours">지금부터 수신할 시간</label><select id="mpHours">${[1,2,4,8,12].map(n=>`<option value="${n}" ${p.hours===n?'selected':''}>${n}시간</option>`).join('')}</select></div>
 <p class="small">치료 종료는 선택 구역의 베드에 한하며 안내데스크는 전체 구역입니다. 담당자 범위: ${workPrefs.scope==='mine'?'내 담당 치료':'전체 치료'} (담당자 · 알림 분담 메뉴에서 변경). 수신 시작을 다시 누르면 선택한 시간으로 연장됩니다. 시간이 지나면 자동 중지됩니다.</p>
 <div class="backup-grid"><button class="btn" data-action="mobile-inbox">모바일 알림함</button><button class="btn primary" data-action="subscribe-push" ${!status.enabled||!supported?'disabled':''}>${active?'설정 적용 · 수신 연장':'이 기기 수신 시작'}</button><button class="btn" data-action="unsubscribe-push" ${!sub?'disabled':''}>이 기기 수신 끄기</button><button class="btn" data-action="mobile-test-push" ${!active?'disabled':''}>5초 후 잠금화면 테스트</button><button class="btn" data-action="mobile-refresh">상태 새로고침</button></div>
 ${!supported?'<div class="notice amber">현재 환경에서 푸시 등록을 사용할 수 없습니다. HTTPS·지원 브라우저·홈 화면 실행 여부를 확인하세요.</div>':''}
 ${!ios?'<p class="small">안드로이드에서 알림이 오지 않으면 Chrome의 이 사이트 알림 권한, 기기 설정의 Chrome 알림·잠금화면 표시, 배터리 및 백그라운드 제한을 확인하세요. 브라우저 강제 종료 상태에서는 정상 수신이 제한될 수 있습니다.</p>':''}
 ${ios&&!home?'<div class="notice amber">현재 Safari 탭에서는 등록할 수 없습니다. 홈 화면에 추가한 REFOUM 앱을 열어주세요.</div>':''}
 <p>보호 표시는 환자·치료 정보를 기기로 보내지 않습니다. 직원 전용 기기에서 상세 표시를 선택하면 확인된 환자명·치료명·베드 번호·호출 문구가 잠금화면과 알림 기록에 남을 수 있습니다. 인터넷 연결과 서버 실행이 필요하며, 외부에서는 알림을 받아도 내부 현황판은 열리지 않을 수 있습니다. 무음·집중 모드·통신 상태에 따라 소리나 도착이 제한됩니다.</p>
 ${currentUser?.role==='owner'?`<details><summary>관리자 · 서버 모바일 푸시 설정</summary><p>Apple 등 푸시 서비스로 알림을 전송합니다. 기존 서버의 외부 공개나 인증서 설정 변경은 하지 않습니다.</p><div class="field"><label for="mpEmail">관리자 연락 이메일 (푸시 발신자 정보)</label><input id="mpEmail" type="email" autocomplete="email" placeholder="관리자 이메일"></div><div class="backup-grid"><button class="btn" data-action="mobile-server-enable">서버 푸시 켜기</button><button class="btn danger" data-action="mobile-server-disable">서버 전체 푸시 끄기</button></div></details>`:''}`,'mobile');
 }catch(e){if(epoch===mobileModalEpoch&&session===sessionEpoch&&modalKind==='mobile')openModal('모바일 푸시 · iOS/Android',`<p>${esc(e.message)}</p><button class="btn" data-action="mobile-refresh">다시 확인</button>`,'mobile');}
}
async function configureLocalMobile(enabled){const email=$('#mpEmail')?.value.trim()||'';await api('/api/push/configure',{method:'POST',body:JSON.stringify({enabled,email})});await showLocalMobile();}
async function subscribeLocalMobile(){
 if(!config.pushEnabled)throw Error('관리자가 서버 푸시를 먼저 켜야 합니다.');
 const types=mobileTypeValues();
 if(!mobileAccountProfile&&!Object.values(types).some(x=>x.enabled))throw Error('받을 알림을 하나 이상 선택하세요.');
 if(Object.values(types).some(x=>!Number.isInteger(x.minutes)||x.minutes<1||x.minutes>1440))throw Error('알림 유효시간은 1~1440분으로 설정하세요.');
 const preferences={previewVersion:2,preview:$('#mpPrivacy').value==='detailed',calls:types.waiting.enabled||types.staff.enabled,
  treatments:types.treatment.enabled,types,station:$('#mpStation').value,hours:Number($('#mpHours').value)};
 // Permission request must remain directly in the button gesture on iOS.
 const permission=await Notification.requestPermission();if(permission!=='granted')throw Error('기기 및 브라우저 설정에서 REFOUM 알림을 허용하세요.');
 await navigator.serviceWorker.register('./sw.js');const r=await navigator.serviceWorker.ready;
 let sub=await r.pushManager.getSubscription();if(sub){const key=sub.options?.applicationServerKey;const want=base64Bytes(config.vapidPublicKey);if(key&&(key.byteLength!==want.length||!new Uint8Array(key).every((x,i)=>x===want[i]))){await sub.unsubscribe();sub=null;}}
 sub||=await r.pushManager.subscribe({userVisibleOnly:true,applicationServerKey:base64Bytes(config.vapidPublicKey)});
 await api('/api/push/subscribe',{method:'POST',body:JSON.stringify({subscription:sub.toJSON(),preferences,routing:{scope:workPrefs.scope,includeUnassigned:workPrefs.includeUnassigned}})});
 toast('수신이 시작됐습니다. 잠금화면 테스트로 확인하세요.');await showLocalMobile();
}
async function testLocalMobile(){
 if(mobileTesting)return;
 mobileTesting=true;
 try{
  const sub=await mobileSubscription();if(!sub)throw Error('먼저 이 기기의 수신을 시작하세요.');
  await api('/api/push/test',{method:'POST',body:JSON.stringify({endpoint:sub.endpoint})});
  toast('5초 후 테스트를 전송합니다. 지금 휴대폰을 잠그세요.');
 }finally{mobileTesting=false;}
}


// REFOUM_MOBILE_INBOX_V1
// Use the authenticated board state. The inbox is independent of push permission and PC sound settings.
function mobileInboxRows(board, station, canCall, route, at) {
 const since = at - 86400000;
 const calls = canCall ? [
  ...(board.deskCallStatuses || [])
   .filter(c => c.status === 'pending' && !c.signalInformation && c.targetStation === station && c.at > since)
   .map(c => ({type:'desk', id:c.id, at:c.at, label:c.callText || '새 호출'})),
  ...board.queue
   .filter(q => q.status === 'waiting' && !q.away && !q.callResponse && (q.callStation || 'therapy') === station && q.lastCalledAt > since)
   .map(q => ({type:'queue', id:q.id, at:q.lastCalledAt, label:q.name + '님 입실 대기'}))
 ] : [];
 const treatments = board.alerts
  .filter(a => !a.ackAt && C.shouldNotify(board,a,route) && (station === 'frontdesk' || C.bedArea(C.alertBed(board,a)) === station))
  .map(a => ({type:'treatment', id:a.id, at:a.at, bedId:C.alertBed(board,a)?.id, label:C.alertBedLabel(board,a) + ' · 치료 설정 시간 종료'}));
 return [...calls,...treatments].sort((a,b) => b.at - a.at);
}
function mobileInboxAllowed() {
 return config.mode === 'local-secure' && !IS_TRAINING && !!currentUser && userCan('view');
}
function paintMobileInbox() {
 if (modalKind !== 'mobile-inbox' || !mobileInboxAllowed()) return;
 const box = $('#mobileInboxRows');
 if (!box) return;
 const rows = mobileInboxRows(state,$('#mobileInboxStation').value,userCan('call'),deviceRoute(),now());
 const html = (online ? '' : '<p role="status">서버 연결이 끊겼습니다. 마지막으로 받은 정보입니다.</p>') +
  (rows.length ? rows.slice(0,50).map(row => {
   const treatment = row.type === 'treatment';
   const button = treatment
    ? (row.bedId ? `<button class="btn" data-action="closing-bed" data-id="${esc(row.bedId)}">베드 열기</button>` : '')
    : `<button class="btn" data-action="mobile-inbox-call" data-type="${row.type}" data-id="${esc(row.id)}" data-called="${row.at}" ${online?'':'disabled'}>호출 열기</button>`;
   const label = workPrefs.privacy && !treatment ? '환자 호출 · 이름 숨김' : row.label;
   return `<article class="notice"><strong>${esc(label)}</strong><p>${esc(time(row.at))}</p>${button}</article>`;
  }).join('') : '<p>선택한 구역에 미처리 알림이 없습니다.</p>') +
  (rows.length > 50 ? '<p>최근 50건을 표시합니다.</p>' : '');
 if (box.innerHTML !== html) box.innerHTML = html;
}
function showMobilePendingInbox() {
 if (!mobileInboxAllowed()) throw Error('병원 Flow 서버에 직원 계정으로 로그인하세요.');
 openModal('모바일 알림함',`<p>선택 구역의 미처리 호출과 치료 종료를 확인합니다.</p>
 <div class="field"><label for="mobileInboxStation">확인할 구역</label>
 <select id="mobileInboxStation">${['therapy','manual','frontdesk'].map(station=>`<option value="${station}" ${queueCallStation===station?'selected':''}>${esc(stationName(station))}</option>`).join('')}</select></div>
 <div class="backup-grid"><button class="btn" data-action="mobile-inbox">최근 알림 내역</button><button class="btn" data-action="mobile-inbox-refresh">새로고침</button><button class="btn" data-action="mobile">잠금화면 알림 설정</button></div>
 <div id="mobileInboxRows"></div>`,'mobile-inbox');
 $('#mobileInboxStation').addEventListener('change',paintMobileInbox);
 paintMobileInbox();
}
async function openMobileInboxCall(el) {
 const session = sessionEpoch;
 const station = $('#mobileInboxStation')?.value;
 await refresh();
 if (session !== sessionEpoch || modalKind !== 'mobile-inbox' || !mobileInboxAllowed() || !userCan('call') || !online || station !== $('#mobileInboxStation')?.value) return;
 const row = mobileInboxRows(state,station,true,deviceRoute(),now())
  .find(r => r.type === el.dataset.type && r.id === el.dataset.id && r.at === Number(el.dataset.called));
 if (!row) throw Error('호출이 이미 처리되었거나 변경되었습니다.');
 showMobileCall(row);
}


let mobileHistoryCursor=null,mobileHistoryEpoch=0;
async function loadMobileHistory(append=false){
 const epoch=++mobileHistoryEpoch,session=sessionEpoch,select=$('#mobileHistoryType'),host=$('#mobileHistoryRows'),button=$('#mobileHistoryMore');
 if(!select||!host||!button)return;
 button.disabled=true;
 if(!append){mobileHistoryCursor=null;host.textContent='알림 내역 확인 중…';}
 try{
  const sub=await mobileSubscription(),data=await api('/api/push/history',{method:'POST',body:JSON.stringify({type:select.value,before:mobileHistoryCursor,endpoint:sub?.endpoint||'',mask:!!workPrefs.privacy})});
  if(epoch!==mobileHistoryEpoch||session!==sessionEpoch||modalKind!=='mobile-history')return;
  const labels={active:'유효',expired:'만료',completed:'처리 완료',unavailable:'대상 확인 불가'};
  const html=data.rows.map(row=>`<article class="mobile-push-card mobile-history-row"><header><strong>${esc(row.title)}</strong><span>${row.read?'읽음':'미확인'} · ${esc(labels[row.status]||'확인 필요')}</span></header>
   <p>${esc(time(row.at))}${row.sourceStation?' · '+esc(stationName(row.sourceStation)):' · 발신 부서 미기록'}</p>${row.body?`<p>${esc(row.body)}</p>`:''}
   <button class="btn small" data-action="mobile-history-open" data-link="${esc(row.id)}">${row.status==='active'?'알림 열기':'상태 확인'}</button></article>`).join('');
  if(append)host.insertAdjacentHTML('beforeend',html);else host.innerHTML=html||'<p>선택한 종류의 최근 알림이 없습니다.</p>';
  mobileHistoryCursor=data.before;button.hidden=!data.before;
 }catch(e){
  if(epoch===mobileHistoryEpoch&&session===sessionEpoch&&modalKind==='mobile-history'){
   if(append)toast('이전 내역을 불러오지 못했습니다. 연결을 확인하고 다시 시도하세요.',true);
   else{host.textContent='내역을 확인하지 못했습니다. 연결과 계정 권한을 확인한 뒤 새로고침하세요.';button.hidden=true;}
  }
 }finally{if(epoch===mobileHistoryEpoch)button.disabled=false;}
}
function showMobileInbox(){
 if(!mobileInboxAllowed())throw Error('병원 Flow 서버에 직원 계정으로 로그인하세요.');
 openModal('모바일 알림 내역',`<div class="mobile-history-tools"><label>알림 종류<select id="mobileHistoryType"><option value="all">전체</option>${mobilePushTypes.map(([key,title])=>`<option value="${key}">${title}</option>`).join('')}</select></label>
  <button class="btn" data-action="mobile-history-refresh">새로고침</button><button class="btn" data-action="mobile-pending-inbox">미처리 업무</button></div>
  <p class="small">최근 7일의 푸시 발송 기록 · 한 번에 최대 25건</p><div id="mobileHistoryRows" aria-live="polite"></div><button id="mobileHistoryMore" class="btn" data-action="mobile-history-more" hidden>이전 알림 더 보기</button>`,'mobile-history');
 $('#mobileHistoryType').addEventListener('change',()=>void loadMobileHistory());
 void loadMobileHistory();
}
