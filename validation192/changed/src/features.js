// v1.0 workflow controls. Bundled inside app.js's closure; no globals or network libraries.
function planSummary(b){const rows=state.sessions.filter(t=>t.visitId===b.visitId&&t.status!=='removed'),pending=state.alerts.filter(a=>a.visitId===b.visitId&&!a.ackAt).length,ready=rows.filter(t=>t.status==='ready').length;return `<strong>오늘 예정 ${rows.length}개</strong><span>미시작·미체크 <b>${ready}</b> · 종료 미확인 <b>${pending}</b></span><small>타이머 종료 확인과 직접 시행 / 체크를 구분합니다.</small>`;}
function showStop(id){const t=state.sessions.find(t=>t.id===id);if(!t)return;openModal(t.status==='ready'?'미시행 사유 기록':'중도종료 사유 기록',`<form id="stopForm" data-id="${esc(id)}" data-revision="${state.revision}"><div class="notice">${esc(t.label)} · ${t.status==='ready'?'아직 시작하지 않은 치료':'실제 진행 '+fmt(C.elapsed(t,now()))}<br>기록을 삭제하지 않고 미시행·중도종료로 보존합니다.</div><div class="field"><label for="stopReason">사유 (필수)</label><input id="stopReason" required maxlength="200" placeholder="예: 환자 요청, 당일 치료 지시 변경"></div><div class="notice amber">앱 버튼으로 실제 치료 장비가 꺼지지는 않습니다. 환자와 장비 상태를 직접 확인하세요.</div><button class="btn danger full" type="submit">사유 기록 후 종료</button></form>`,'stop');}
function showDischarge(bedId=selected,expectedVisit){const b=state.beds.find(x=>x.id===bedId);if(!b?.visitId){toast('이미 퇴실했거나 비어 있는 베드입니다.',true);return;}if(expectedVisit&&expectedVisit!==b.visitId)throw Error('환자가 변경되었습니다.');const p=state.patients.find(x=>x.id===b.patientId),rows=getBedRows(b),ready=rows.filter(t=>t.status==='ready'),active=rows.filter(t=>['running','paused'].includes(t.status)),alarms=state.alerts.filter(a=>a.visitId===b.visitId&&!a.ackAt),blocked=active.length||alarms.length;
openModal(bedTitle(b)+' · 퇴실 확인',`${work19VisitTools(state.visits.find(v=>v.id===b.visitId))}<form id="dischargeForm" data-bed="${esc(b.id)}" data-visit="${esc(b.visitId)}" data-revision="${state.revision}"><div class="discharge-identity"><strong>${esc(displayName(p?.name||''))}</strong><span>차트 ${esc(displayChart(p?.chart||''))}</span><small>${esc(b.body||'')}</small></div>${rows.map(t=>`<div class="review-row"><strong>${esc(t.label)}</strong>${statusPill(t)}<small>${esc(t.skipReason||t.stopReason||'')}</small></div>`).join('')}<div class="notice ${blocked?'amber':''}">진행·일시정지 ${active.length}개 · 종료 알림 미확인 ${alarms.length}개 · 미체크 ${ready.length}개<br>중도종료된 치료는 그 자체로 퇴실을 막지 않습니다.</div><label class="checkbox-line"><input id="forceDischarge" type="checkbox">미확인 항목을 남기고 강제 퇴실</label><p class="small">강제 퇴실 시 진행 타이머는 중도종료, 미체크 항목은 시행 여부 미확인으로 보존합니다. 실제 시행 완료로 바꾸지 않습니다. 해당 환자의 종료 알림은 퇴실 확인으로 처리합니다.</p><label for="dischargeReason">퇴실 사유${ready.length?' (필수)':''}<input id="dischargeReason" maxlength="200" ${ready.length?'required':''} placeholder="예: 실제 치료 종료, 앱 타이머 정리 누락"></label><label class="checkbox-line"><input id="dischargeConfirmed" type="checkbox" required>환자·실제 치료 장비와 당일 치료 내용을 확인했습니다.</label><div class="modal-footer"><button type="button" class="btn" data-action="close-modal">취소</button><button id="dischargeSave" type="submit" class="btn primary" ${blocked?'disabled':''}>퇴실 · 기록 보존</button></div></form>`,'discharge');$('#forceDischarge').addEventListener('change',e=>{$('#dischargeReason').required=e.target.checked||!!ready.length;$('#dischargeSave').disabled=!!blocked&&!e.target.checked;$('#dischargeSave').textContent=e.target.checked?'사유 기록 후 강제 퇴실':'퇴실 · 기록 보존';});}

function showTransfer(id=selected){
 if(!userCan('edit')||largeView)throw Error('베드 이동 권한이 필요합니다.');
 if(clientDirty)throw Error('작성 중인 내용을 먼저 저장하거나 취소하세요.');
 const b=state.beds.find(x=>x.id===id);if(!b?.visitId){toast('이동할 환자가 없습니다.',true);return;}
 const p=state.patients.find(p=>p.id===b.patientId),beds=sortedMenuBeds(state.beds),available=beds.filter(x=>x.id!==b.id&&!x.visitId&&(x.readiness||'ready')==='ready'),rows=state.sessions.filter(t=>t.visitId===b.visitId&&!['removed','cancelled'].includes(t.status));
 const reason=x=>x.id===b.id?'현재 베드':x.visitId?'사용 중':x.readiness==='maintenance'?'사용 중지 · 점검':x.readiness==='cleaning'?'정리 필요':'사용 가능';
 openModal('베드 이동',`<form id="transferForm" data-bed="${esc(b.id)}" data-visit="${esc(b.visitId)}" data-revision="${state.revision}"><h3>${esc(displayName(p?.name))} · ${esc(bedTitle(b))}</h3><div class="notice">처방·진행 상태·타이머 종료 시각·담당자를 유지하며 미확인 종료 알림은 새 베드로 이동합니다.</div><div class="field"><label for="transferTarget">이동할 베드 선택</label><select id="transferTarget" class="flow-prominent-select" required><option value="">대상 베드를 선택하세요</option>${beds.map(x=>`<option value="${esc(x.id)}" ${!available.includes(x)?'disabled':''}>${esc(bedTitle(x))} · ${reason(x)} · ${esc(stationName(C.bedArea(x)))}</option>`).join('')}</select></div><details><summary>치료·담당 정보 확인</summary><div class="notice">이동할 환자 담당: <strong>${esc(C.staffName(state,b.staffId)||'미배정')}</strong><br>${rows.map(t=>`${esc(t.label)} · ${esc(E.sessionStatus(t))}${t.status==='running'?' · 남은 '+fmt(C.remaining(t,now())):''}`).join('<br>')||'등록된 치료 없음'}</div></details><div class="field"><label for="transferReason">이동 메모 (선택)</label><input id="transferReason" maxlength="200"></div><div class="notice amber">기존 베드는 정리 필요로 바뀝니다. 도착 베드의 기본 담당은 위 환자 담당으로 바뀝니다. 확인을 마친 과거 치료 기록은 원래 베드에 보존합니다.</div><label><input id="transferPhysical" type="checkbox" required> 환자·도착 베드·실제 장비 연결을 확인했습니다.</label><div class="modal-footer"><button type="button" class="btn" data-action="close-modal">취소</button><button class="btn primary" type="submit" ${available.length?'':'disabled'}>베드 이동</button></div></form>`,'transfer');
}

function showBedState(id){const b=state.beds.find(x=>x.id===id);if(!b||b.visitId)return;openModal(b.number+'번 베드 사용 상태',`<form id="bedStateForm" data-bed="${esc(id)}" data-revision="${state.revision}"><div class="field"><label for="readiness">사용 상태</label><select id="readiness">${[['ready','사용 가능'],['cleaning','정리 필요'],['maintenance','사용 중지 / 점검 중']].map(([v,l])=>`<option value="${v}" ${(b.readiness||'ready')===v?'selected':''}>${l}</option>`).join('')}</select></div><div class="field"><label for="readinessReason">메모 (사용 중지 시 필수)</label><input id="readinessReason" maxlength="200" value="${esc(b.readinessNote||'')}"></div><button type="submit" class="btn primary full">상태 저장</button></form>`,'bed-state');}
function templateItems(x){return x.items.map(i=>{const th=state.therapies.find(t=>t.id===i.therapyId);return esc(th?.name||'삭제된 항목')+' '+((i.trackingMode??C.catalogMode(th))==='check'?'/ 체크':fmt(i.seconds*1000))+(!th?.active?' (사용 중지)':'');}).join(' · ');}
function showTemplates(){const b=state.beds.find(x=>x.id===selected);openModal('치료 프리셋',`<div class="notice">환자 등록에서 프리셋 이름을 검색하면 소속 치료를 한 번에 찾을 수 있습니다. 짧은 이름(예: A)을 쓰거나, 구분되는 이름을 정하세요. 질환에 대한 치료 권고가 아니며, 당일 치료 지시를 확인한 뒤 적용하세요. <strong>타이머는 자동 시작하지 않습니다.</strong></div>${canManageStaff()?'<button class="btn primary" data-action="new-template">+ 새 치료 프리셋</button>':''}${(state.templates||[]).filter(x=>x.active).map(x=>`<div class="template-card"><strong>${esc(x.name)}</strong><p>${templateItems(x)}</p><div class="flex">${b?.visitId?`<button class="btn soft" data-action="preview-template" data-id="${esc(x.id)}">${b.number}번 환자에게 적용</button>`:''}${canManageStaff()?`<button class="btn small" data-action="edit-template" data-id="${esc(x.id)}">수정</button><button class="text-btn" data-action="archive-template" data-id="${esc(x.id)}">사용 중지</button>`:''}</div></div>`).join('')||'<div class="no-data">저장된 치료 프리셋이 없습니다. 자주 쓰는 구성을 등록하세요.</div>'}`,'templates');}
function editTemplate(id){if(!canManageStaff())throw Error('프리셋 관리는 관리자만 가능합니다.');popup7EditPreset(id);}

function previewTemplate(id){const x=(state.templates||[]).find(t=>t.id===id&&t.active),b=state.beds.find(x=>x.id===selected);if(!x||!b?.visitId)return;openModal('프리셋 적용 전 확인',`<form id="applyTemplateForm" data-id="${esc(id)}" data-bed="${esc(b.id)}" data-visit="${esc(b.visitId)}" data-version="${x.updatedAt}" data-revision="${state.revision}"><h3>${b.number}번 베드 · ${esc(x.name)}</h3><div class="notice">${templateItems(x)}<br>현재 방문에 이미 있는 치료는 중복 추가하지 않습니다.</div><label class="checkbox-line"><input type="checkbox" required>당일 치료 지시와 위 구성을 확인했습니다.</label><button type="submit" class="btn primary full">대기 상태로 치료 추가</button></form>`,'template-preview');}
const QUEUE_ENTRY_VIEW_KEY='refoum-queue-entry-view';
function queueEntryView(){
 try{return deviceStorage.getItem(QUEUE_ENTRY_VIEW_KEY)==='sidebar'?'sidebar':'popup';}
 catch{return 'popup';}
}
function showQueue(usePreference=true){

 const entry=`<details class="queue-entry-section" open><summary>대기 환자 등록</summary><div class="queue-entry-preference"><label for="queueEntryView">기본 등록 방식</label><select id="queueEntryView"><option value="popup">팝업</option><option value="sidebar" ${queueEntryView()==='sidebar'?'selected':''}>오른쪽 사이드바</option></select></div><section class="queue-patient-search"><div class="queue-search-heading"><label for="queuePatientQuery">기존 환자 검색</label>${effButton('scan','바코드 · QR')}</div><div class="patient-history-search"><input id="queuePatientQuery" maxlength="50" placeholder="차트번호 · 이름 · 이름 초성" autocomplete="off"><button type="button" class="btn soft" data-action="queue-patient-search">검색</button></div><p class="small">동명이인은 차트번호를 확인하세요. 신규 환자는 아래에 직접 입력하세요.</p><div id="queuePatientResults" aria-live="polite"></div></section><form id="queueForm"><p id="queuePatientSelected" class="small" aria-live="polite"></p><div class="form-two"><div class="field"><label for="queueChart">차트번호</label><input id="queueChart" required maxlength="40"></div><div class="field"><label for="queueName">이름</label><input id="queueName" required maxlength="50" autocomplete="off" placeholder="이름 또는 초성으로 기존 환자 찾기"></div></div><div class="form-two queue-detail-fields"><div class="field"><label for="queueBody">치료 부위</label><input id="queueBody" maxlength="150" placeholder="예: 목, 허리, ㅇㄲ" autocomplete="off"><div id="queueBodyMatches" aria-live="polite"></div></div><div class="field"><label for="queueNote">대기 메모</label><input id="queueNote" maxlength="200" placeholder="예: 다음 예약 확인"></div></div>${receptionTherapyPicker(true)}${afterRegisterHTML()}<div class="queue-entry-actions"><button class="btn primary" type="submit">${icon('plus')}대기 등록 · 다음 동작</button></div></form></details>`;
 const list=(state.queue||[]).filter(q=>q.status==='waiting');const html=`${work19Button('restores','취소한 대기 복구')}<div class="queue-intro"><span class="queue-intro-icon" aria-hidden="true">${icon('users')}</span><div><strong>입실 대기 <span>${list.length}명</span></strong><p>기존 환자를 검색하거나 새 환자를 등록하세요. 대기·입실 중인 환자는 중복 등록되지 않습니다.</p></div></div>${entry}<div class="queue-import-actions" aria-label="여러 환자 등록"><button type="button" class="btn" data-action="batch-queue">${icon('users')}여러 환자 일괄 등록</button><button type="button" class="btn" data-action="appointments">${icon('upload')}예약표 가져오기</button></div><p class="queue-assignment-help">${icon('info')}등록 후 사용 가능한 베드에 배정하세요. 이전 치료는 참고용이며 오늘 치료를 확인해야 합니다.</p>${list.map(q=>`<div class="queue-row" data-queue-gesture="${esc(q.id)}" tabindex="0" title="더블 클릭: 배정 · 우클릭: 대기 삭제"><div class="grow"><strong>${esc(displayName(q.name))}${activeNamesakeChart(q)?' · '+esc(displayChart(q.chart)):''}</strong>${identityBadge(q.chart,q.name)} <span class="small">#${esc(displayChart(q.chart))}</span><p>${esc(q.body||'부위 미입력')} · 대기 ${Math.floor(Math.max(0,now()-q.createdAt)/60000)}분</p>${effQueueTools(q)}${awayButton(q)}${requestState186(q)}${admitUI186()&&admitTherapy186()?admissionButton186(q):''}${flowCallButtons(q)}${q.plannedTherapies?.length?`<p class="small">예정 치료 · ${esc(q.plannedTherapies.map(id=>state.therapies.find(t=>t.id===id)?.name).filter(Boolean).join(' · '))}</p>`:''}${!workPrefs.privacy&&q.note?`<p>${esc(q.note)}</p>`:''}</div><button class="btn soft small" data-action="assign-queue" data-id="${esc(q.id)}" ${q.away?'disabled':''}>베드 배정</button><button class="text-btn" data-action="delete-queue" data-id="${esc(q.id)}">삭제</button></div>`).join('')||'<div class="no-data">대기 환자가 없습니다.</div>'}`;
 if($('#detailPanel').dataset.queueEntry)closePanel();
 if(usePreference&&userCan('edit')&&queueEntryView()==='sidebar'){
  if($('#modal').open)closeModal();
  if($('#modalBody #queueForm'))$('#modalBody').replaceChildren();
  const panel=$('#detailPanel');
  panel.innerHTML=`<div class="panel-header"><h2>대기 환자 등록</h2><button class="btn icon-only panel-close" data-action="close-panel" aria-label="등록 닫기">${icon('x')}</button></div><div class="panel-body">${work19Button('restores','취소한 대기 복구')}${entry}</div>`;
  panel.dataset.queueEntry='true';
  panel.classList.add('mobile-open');
  $('#panelOverlay').classList.add('open');
  openDrawerA11y();
  drawIcons(panel);
 }else{
  openModal('입실 대기 · 베드 배정',html,'queue');
 }
 work19ArrivalForm($('#queueForm'));
}
function assignQueue(id,preferredBedId=''){showFlowAdmission(id,preferredBedId);}
async function showHealth(){const epoch=sessionEpoch;diagnostics=null;let persisted=null,storageBytes=null,networkError='';if(config.mode!=='local'){try{diagnostics=await api('/api/diagnostics');}catch(e){networkError=e.message;}}else{try{persisted=await navigator.storage?.persisted();storageBytes=await navigator.storage?.estimate();}catch{}}
 if(epoch!==sessionEpoch||authenticatedMode()&&!currentUser)return;
 const worker=diagnostics?.workerLastSeen,ok=worker&&now()-worker<30000;openModal('저장 · 알람 · 서버 점검',`<div class="health-grid"><div><small>저장 방식</small><strong>${config.mode==='local'?'브라우저 로컬':config.mode==='local-secure'?'로그인 · 암호화 서버':config.mode==='cloud'?'Supabase 서버':'공유 시험 서버'}</strong></div><div><small>최근 저장 오류</small><strong>${storageFailure?'있음':'없음'}</strong></div><div><small>이 화면의 마지막 저장 확인</small><strong>${lastSync?time(lastSync):'확인 필요'}</strong></div><div><small>서버 종료 감시</small><strong>${config.mode==='local'?'페이지가 켜진 동안만':ok?'응답 정상':'확인 필요'}</strong></div><div><small>오디오 재생</small><strong>${soundEnabled&&alarmPlayer.context?.state==='running'?'활성화됨':'소리 켜기 필요'}</strong></div><div><small>알람 볼륨</small><strong>${alarmPrefs.volume}%</strong></div><div><small>서버 자동 백업</small><strong>${diagnostics?.lastBackupAt?E.timestamp(diagnostics.lastBackupAt):config.mode==='local'?'내부 스냅샷 · 외부 백업 별도':'아직 확인되지 않음'}</strong></div><div><small>화면 켜두기</small><strong>${wakeLock?'요청 활성':'해제 또는 미지원'}</strong></div></div>${config.mode==='local-secure'?`<div class="notice ${diagnostics?.externalBackup?.error?'red':'amber'}"><strong>외부 자동 백업</strong><br>${diagnostics?.externalBackup?.enabled?'설정됨 · 변경 기록을 15분 간격으로 백업 · 최근 30개 보관':'미설정 · SETUP에서 별도 백업 폴더를 지정하세요.'}<br>${diagnostics?.externalBackup?.lastAt?'마지막 성공: '+esc(E.timestamp(diagnostics.externalBackup.lastAt)):'이 서버 실행 이후 성공 기록 없음'}${diagnostics?.externalBackup?.error?'<br>'+esc(diagnostics.externalBackup.error):''}<br>같은 PC의 다른 폴더만으로는 디스크 고장에 대비할 수 없습니다. ${diagnostics?.externalBackup?.enabled&&currentUser?.role==='owner'?'<button class="btn small" data-action="external-backup-now">지금 외부 백업</button>':''}</div>`:''}${storageFailure||networkError||diagnostics?.backupError?`<div class="notice red">${esc(storageFailure||networkError||diagnostics.backupError)}</div>`:''}<div class="notice amber">재생 활성화는 실제 스피커 소리까지 확인했다는 뜻이 아닙니다. 아래 테스트를 직접 들어보세요. PC 절전·전원 차단·네트워크 장애 시 알림 전달을 보장하지 않습니다.</div><div class="backup-grid"><button class="btn primary" data-action="readiness">운영 준비 점검 · 결과 저장</button><button class="btn primary" data-action="test-alarm">5초 반복 알람 테스트</button><button class="btn" data-action="wake-lock">화면 켜두기 ${wakeLock?'해제':'요청'}</button><button class="btn" data-action="encrypted-backup">암호화 외부 백업</button>${config.mode==='local'?'<button class="btn" data-action="persistent-storage">저장소 보존 요청</button>':'<button class="btn" data-action="health">서버 상태 다시 확인</button>'}</div>${config.mode==='local'?`<p class="small">브라우저 저장소 보존 허용: ${persisted===true?'예':persisted===false?'아니요':'확인 불가'} · 사용량 ${storageBytes?Math.round(storageBytes.usage/1024)+'KB':'확인 불가'}. 보존 요청은 브라우저 데이터 삭제를 막거나 외부 백업을 만드는 기능이 아닙니다.</p>`:''}${diagnostics?.accounts?`<details><summary>로그인 계정 · 담당자 연결 ID</summary>${diagnostics.accounts.map(u=>`<p><strong>${esc(u.username)}</strong> (${esc(u.role)})<br><code>${esc(u.id)}</code></p>`).join('')}</details>`:''}`,'health',true);}
function showEncryptedBackup(){if(!crypto.subtle)throw Error('이 브라우저에서는 암호화 백업을 사용할 수 없습니다. HTTPS/localhost 또는 지원 브라우저로 실행하세요.');openModal('비밀번호로 암호화한 전체 백업',`<form id="encryptBackupForm"><div class="notice">이름·차트번호·치료 이력을 포함한 전체 기록을 AES-GCM으로 암호화합니다. 서버 로그인 비밀번호와 다르게 정해도 됩니다. <strong>백업 비밀번호를 잊으면 복원할 수 없습니다.</strong></div><div class="field"><label for="backupPassword">백업 비밀번호 (12자 이상)</label><input id="backupPassword" type="password" minlength="12" maxlength="256" required autocomplete="new-password"></div><div class="field"><label for="backupPasswordAgain">비밀번호 확인</label><input id="backupPasswordAgain" type="password" required autocomplete="new-password"></div><button type="submit" class="btn primary full">암호화 백업 파일 생성</button></form>`,'encrypt-backup');}
const toB64=bytes=>{let s='';for(const x of bytes)s+=String.fromCharCode(x);return btoa(s);};
async function backupKey(password,salt){const raw=await crypto.subtle.importKey('raw',new TextEncoder().encode(password),'PBKDF2',false,['deriveKey']);return crypto.subtle.deriveKey({name:'PBKDF2',salt,iterations:250000,hash:'SHA-256'},raw,{name:'AES-GCM',length:256},false,['encrypt','decrypt']);}
async function encryptedBackup(password){const epoch=sessionEpoch;const snapshot=C.copy(state),salt=crypto.getRandomValues(new Uint8Array(16)),iv=crypto.getRandomValues(new Uint8Array(12)),key=await backupKey(password,salt),data=await crypto.subtle.encrypt({name:'AES-GCM',iv},key,new TextEncoder().encode(JSON.stringify({app:'PT-CARE-BOARD',exportedAt:new Date().toISOString(),state:snapshot})));if(epoch!==sessionEpoch)throw Error('로그인 상태가 바뀌어 백업 생성을 취소했습니다.');download(new Blob([JSON.stringify({app:'PT-CARE-BOARD-ENCRYPTED',version:1,kdf:'PBKDF2-SHA256',iterations:250000,salt:toB64(salt),iv:toB64(iv),data:toB64(new Uint8Array(data))})],{type:'application/json'}),'치료실_암호화백업_'+C.day()+'.json');closeModal();toast('암호화 백업 파일을 만들었습니다. 별도 장소에 보관하세요.');}
let encryptedCandidate=null;
async function previewBackup(file){if(file.size>128*1024*1024)throw Error('백업 파일은 128MB 이하여야 합니다.');const parsed=JSON.parse(await file.text());if(parsed.app==='PT-CARE-BOARD-ENCRYPTED'){if(parsed.version!==1||parsed.iterations!==250000||parsed.kdf!=='PBKDF2-SHA256')throw Error('지원하지 않는 암호화 백업 형식입니다.');encryptedCandidate=parsed;openModal('암호화 백업 잠금 해제',`<form id="decryptBackupForm"><div class="field"><label for="restorePassword">백업 비밀번호</label><input id="restorePassword" type="password" required maxlength="256"></div><button class="btn primary full" type="submit">해제 후 복원 내용 미리보기</button></form>`,'decrypt-backup');return;}showBackupPreview(parsed);}
function showBackupPreview(parsed){if(parsed.app!=='PT-CARE-BOARD')throw Error('이 앱의 전체 백업을 선택하세요.');C.validate(parsed.state);backupCandidate={state:C.copy(parsed.state),revision:state.revision};const n=parsed.state;openModal('복원 전 미리보기',`<form id="restoreForm"><div class="health-grid"><div><small>현재 환자 / 치료 기록</small><strong>${state.patients.length}명 / ${state.sessions.length}건</strong></div><div><small>복원할 환자 / 치료 기록</small><strong>${n.patients.length}명 / ${n.sessions.length}건</strong></div><div><small>복원할 병원명</small><strong>${esc(n.settings.clinicName)}</strong></div><div><small>진행·일시정지 타이머</small><strong>${n.sessions.filter(t=>['running','paused'].includes(t.status)).length}개</strong></div></div><div class="notice red">현재 전체 기록을 교체합니다. 먼저 외부 백업을 보관하세요. 교체 전 상태는 내부 스냅샷에도 보관합니다. 과거 백업의 종료 예정 시각이 지났다면 복원 직후 종료 알람이 발생할 수 있습니다.</div><button type="button" class="btn full" data-action="encrypted-backup">현재 기록부터 암호화 백업</button><div class="field"><label for="restoreWord">진행하려면 ‘복원’ 입력</label><input id="restoreWord" required autocomplete="off"></div><button type="submit" class="btn danger full">검증된 백업으로 교체</button></form>`,'restore-preview');}
async function v1Action(a,el){const id=el.dataset.id;
 if(await integrationSevenAction(a,el))return true;
 switch(a){
 case 'templates':showTemplates();break;
 case 'new-template':editTemplate();break;
 case 'edit-template':editTemplate(id);break;
 case 'archive-template':if(confirm('이 프리셋을 사용 중지할까요? 치료 기록은 유지됩니다.')){await dispatch({type:'ARCHIVE_TEMPLATE',templateId:id});showTemplates();}break;
 case 'preview-template':previewTemplate(id);break;
 case 'transfer':showTransfer();break;
 case 'bed-state':showBedState(id);break;
 case 'ready-bed':if(confirm('베드·장비 정리와 사용 가능 상태를 확인했나요?')){await dispatch({type:'SET_BED_READY',bedId:id,readiness:'ready'});renderPanel(true);}break;
 case 'queue':showQueue(true);break;
 case 'queue-pick-body':{
  const input=$('#queueBody'),parts=input.value.split(',');
  parts[parts.length-1]=el.dataset.value;
  input.value=parts.map(value=>value.trim()).filter(Boolean).join(', ');
  $('#queueBodyMatches').replaceChildren();input.focus();break;
 }
 case 'queue-patient-search':searchQueuePatients();break;
 case 'queue-patient-pick':pickQueuePatient(id);break;
 case 'assign-queue':assignQueue(id);break;
 case 'cancel-queue':{const reason=prompt('대기 취소 사유를 입력하세요.');if(reason!==null){await dispatch({type:'QUEUE_CANCEL',queueId:id,reason});showQueue(false);
 const q=state.queue.find(row=>row.id===id);
 if(q?.chart&&q.identityStatus!=='unresolved'){
  const undo=document.createElement('button');undo.className='btn';undo.type='button';undo.dataset.action='undo-queue-cancel';undo.dataset.id=id;undo.textContent='방금 취소한 대기 되돌리기';
  $('#modalBody').prepend(undo);setTimeout(()=>undo.remove(),15000);
 }
 }break;}
 case 'undo-queue-cancel':{
  const row=state.queue.find(q=>q.id===id&&q.status==='cancelled');if(!row)throw Error('대기 상태가 변경되었습니다.');
  const current=state.queue.find(q=>q.status==='waiting'&&q.chart===row.chart);
  if(current&&current.name===row.name){showQueue(false);const item=Array.from(document.querySelectorAll('[data-queue-gesture]')).find(e=>e.dataset.queueGesture===current.id);item?.scrollIntoView({block:'center'});item?.focus();toast('같은 환자가 이미 대기 중입니다.');break;}
  await dispatch({type:'RESTORE_CANCELLED_QUEUE',queueId:id,keepArrival:true,reason:'직전 대기 취소 되돌리기'});showQueue(false);break;
 }
 case 'health':await showHealth();break;
 case 'external-backup-now':await api('/api/backup-now',{method:'POST',body:'{}'});await showHealth();toast('외부 백업을 저장하고 다시 읽어 확인했습니다.');break;
 case 'readiness':await showReadiness();break;
 case 'encrypted-backup':showEncryptedBackup();break;
 case 'persistent-storage':if(!navigator.storage?.persist)throw Error('저장소 보존 요청을 지원하지 않는 환경입니다.');toast(await navigator.storage.persist()?'브라우저가 저장소 보존을 허용했습니다. 외부 백업은 별도로 필요합니다.':'브라우저가 보존을 허용하지 않았습니다. 서버 실행판 또는 외부 백업을 이용하세요.');await showHealth();break;
 case 'large-view':largeView=!largeView;if(largeView){layout='grid';closePanel();closeModal();}document.body.classList.toggle('large-view',largeView);$('#largeViewButton').textContent=largeView?'큰 화면 종료':'큰 화면';renderBoard();toast(largeView?'조회 중심 큰 화면입니다. 치료 조작은 큰 화면을 종료한 뒤 가능합니다.':'일반 업무 화면으로 돌아왔습니다.');break;
 default:return false;
 }return true;
}
async function v1Submit(f){const rev=Number(f.dataset.revision);
 switch(f.id){
 case 'readinessForm':saveReadiness();break;
 case 'stopForm':await dispatch({type:'STOP',sessionId:f.dataset.id,reason:$('#stopReason').value,expectedRevision:rev});closeModal();break;
 case 'dischargeForm':await dispatch({type:'DISCHARGE',bedId:f.dataset.bed,visitId:f.dataset.visit,reason:$('#dischargeReason').value,force:$('#forceDischarge').checked,confirmed:$('#dischargeConfirmed').checked,expectedRevision:rev});closeModal();closePanel();renderPanel(true);toast('퇴실 기록을 저장했습니다. 베드 정리 후 사용 가능으로 바꾸세요.');break;
 case 'transferForm':{if(f.dataset.saving==='true')return true;const target=$('#transferTarget').value;if(!target||!$('#transferPhysical').checked)throw Error('대상 베드와 실제 장비 연결 확인란을 확인하세요.');f.dataset.saving='true';const save=f.querySelector('[type=submit]');save.disabled=true;try{await dispatch({type:'TRANSFER_VISIT',bedId:f.dataset.bed,visitId:f.dataset.visit,toBedId:target,reason:$('#transferReason').value,expectedRevision:rev});closeModal();selectBed(target,false);requestAnimationFrame(()=>{const card=document.querySelector('[data-bed="'+CSS.escape(target)+'"]');card?.scrollIntoView({block:'nearest'});card?.querySelector('.rb-bed-name,.bed-number,.reference-number')?.focus({preventScroll:true});});toast('환자를 이동했습니다. 남은 시간과 담당자를 유지했습니다.');}finally{if(f.isConnected){f.dataset.saving='false';save.disabled=false;}}break;}
 case 'bedStateForm':await dispatch({type:'SET_BED_READY',bedId:f.dataset.bed,readiness:$('#readiness').value,reason:$('#readinessReason').value,expectedRevision:rev});closeModal();renderPanel(true);break;
 case 'templateForm':{const items=$$('.bundle-check:checked').map(x=>({therapyId:x.value,seconds:Math.round(Number($('[data-bundle-time="'+CSS.escape(x.value)+'"]').value)*60),...(x.closest('[data-p7-mode]')?{trackingMode:x.closest('[data-p7-mode]').dataset.p7Mode}:{})}));await dispatch({type:'SAVE_TEMPLATE',templateId:f.dataset.id||undefined,name:$('#templateName').value,items,expectedRevision:rev});showTemplates();break;}
 case 'applyTemplateForm':await dispatch({type:'APPLY_TEMPLATE',bedId:f.dataset.bed,visitId:f.dataset.visit,templateId:f.dataset.id,templateUpdatedAt:Number(f.dataset.version),expectedRevision:rev});closeModal();renderPanel(true);toast('프리셋을 대기 상태로 추가했습니다. 타이머는 시작하고 체크 항목은 실제 시행 후 / 표시하세요.');break;
 case 'queueForm':{const beforeIds=new Set((state.queue||[]).map(q=>q.id)),chart=$('#queueChart').value.trim();await dispatch({type:'QUEUE_ADD',expectedPatientId:f.dataset.patientId||undefined,chart:$('#queueChart').value,name:$('#queueName').value,body:$('#queueBody').value,note:$('#queueNote').value,plannedTherapies:[...f.querySelectorAll('#receptionTherapies input:checked')].map(input=>input.value)});const added=(state.queue||[]).find(q=>!beforeIds.has(q.id)&&q.status==='waiting'&&q.chart===chart);try{if(f.closest('#detailPanel'))closePanel();await afterQueueRegistered(added);}catch(err){showQueue();toast("등록은 완료됐습니다. 다음 작업을 열지 못했습니다: "+err.message,true);}break;}
 case 'queueAssignForm':{const q=(state.queue||[]).find(x=>x.id===f.dataset.id),bedId=$('#queueBed').value;if(!q)throw Error('대기 환자 정보가 없습니다.');await dispatch({type:'ADMIT',queueId:q.id,bedId,chart:q.chart,name:q.name,body:q.body,note:q.note,expectedRevision:rev});closeModal();selectBed(bedId);break;}
 case 'encryptBackupForm':{const pw=$('#backupPassword').value;if(pw.length<12||pw.length>256||pw!==$('#backupPasswordAgain').value)throw Error('12자 이상 비밀번호와 확인값을 일치시켜 주세요.');const btn=f.querySelector('button');btn.disabled=true;try{await encryptedBackup(pw);}finally{btn.disabled=false;}break;}
 case 'decryptBackupForm':{const e=encryptedCandidate;if(!e||!crypto.subtle)throw Error('이 환경에서 암호화 백업을 해제할 수 없습니다.');try{const key=await backupKey($('#restorePassword').value,base64Bytes(e.salt)),raw=await crypto.subtle.decrypt({name:'AES-GCM',iv:base64Bytes(e.iv)},key,base64Bytes(e.data));showBackupPreview(JSON.parse(new TextDecoder().decode(raw)));encryptedCandidate=null;}catch{throw Error('비밀번호가 다르거나 암호화 백업이 손상되었습니다.');}break;}
 case 'restoreForm':{if($('#restoreWord').value!=='복원'||!backupCandidate)throw Error('복원 확인 문구를 입력하세요.');if(backupCandidate.revision!==state.revision)throw Error('미리보기 후 데이터가 변경되었습니다. 백업 파일을 다시 선택하세요.');const next=C.copy(backupCandidate.state);if(config.mode==='local'){next.revision=state.revision+1;await dbReplace(next,backupCandidate.revision);applyState(next);broadcast?.postMessage({revision:next.revision});}else{const res=await api('/api/restore',{method:'POST',body:JSON.stringify({confirmed:true,state:next,revision:state.revision})});applyState(res.state);}backupCandidate=null;closeModal();lastSync=Date.now();storageFailure='';toast('백업을 복원했습니다. 환자 수와 종료 알람을 확인하세요.');break;}
 default:return false;
 }return true;
}

// Device acceptance log: no patient identities, account secrets, or clinical records.
const readinessKey='pt-board-readiness-v101';
let readinessDraft=null;
const readinessItems=[
 ['workflow','가상 환자로 등록 → 시간 변경 → 종료 확인 → 퇴실 → 정리 완료를 직접 시험했습니다.'],
 ['speaker','이 PC의 실제 스피커에서 반복음을 들었고, 창 닫기와 종료 확인의 차이를 시험했습니다.'],
 ['restart','서버/브라우저를 재시작한 뒤 기록과 타이머가 보존되는 것을 확인했습니다.'],
 ['backup','암호화 백업을 별도 장소에 보관하고 VERIFY_BACKUP으로 복원 시험했습니다.'],
 ['power','진료 중 서버·현황판 유지와 PC 절전/전원 설정을 확인했습니다.'],
 ['approval','기관의 계정 권한·보관·개인정보·장비 확인 담당자가 사용 조건을 검토했습니다.'],
 ['second-device','두 번째 PC에서 같은 서버 주소로 로그인해 변경 공유와 연결 복구를 시험했습니다.'],
 ['phone','휴대폰 잠금화면 푸시를 실제로 받아 보고 알림 지연 가능성을 확인했습니다.']
];
function readAcceptance(){try{return JSON.parse(deviceStorage.getItem(readinessKey)||'null');}catch{return null;}}
function captureReadiness(){const f=$('#readinessForm');if(!f)return;readinessDraft={scope:$('#readinessScope').value,checks:Object.fromEntries(readinessItems.map(([k])=>[k,!!$('#ready-'+k)?.checked]))};}
async function showReadiness(){
 let d=null,error='';const epoch=sessionEpoch;
 if(config.mode!=='local'){try{d=await api('/api/diagnostics');}catch(e){error=e.message;}}
 if(epoch!==sessionEpoch||authenticatedMode()&&!currentUser)return;
 const previous=readAcceptance();const draft=readinessDraft||(previous?.version===RELEASE_VERSION&&C.day(new Date(previous.checkedAt).getTime())===C.day()?previous.manual:{scope:'single',checks:{}});
 const rows=[
  ['실행 모드',config.mode==='local-secure'||config.mode==='cloud',config.mode==='local-secure'?'로그인·암호화 서버':config.mode==='cloud'?'클라우드 연결 · 기관 검증 별도':'로컬/공유 데모 · 실환자 운영 판정 아님'],
  ['서버 연결·종료 감시',!!d?.workerLastSeen&&Date.now()-d.workerLastSeen<30000&&!error,d?.workerLastSeen?'최근 응답 확인':'서버 감시 미확인'],
  ['최근 저장 오류',!storageFailure,storageFailure||'현재 화면에 기록된 오류 없음'],
  ['소리 재생·볼륨',soundEnabled&&alarmPlayer.context?.state==='running'&&alarmPrefs.volume>0,'재생 '+(soundEnabled?'활성화':'비활성')+' / 볼륨 '+alarmPrefs.volume+'% · 실제 청취는 아래 직접 확인'],
  ['외부 자동 백업',!!d?.externalBackup?.lastAt&&!d?.externalBackup?.error,d?.externalBackup?.error||(d?.externalBackup?.lastAt?E.timestamp(d.externalBackup.lastAt):'미설정 또는 이 서버 실행 이후 성공 미확인')],
  ['내부 자동 백업',!!d?.lastBackupAt&&!d.backupError,d?.backupError|| (d?.lastBackupAt?E.timestamp(d.lastBackupAt)+' · 외부 백업은 별도':'아직 확인되지 않음')]
 ];
 openModal('운영 준비 점검 · 이 기기',`<div class="notice">자동 조회 결과와 <strong>직접 확인</strong>을 구분해 기록합니다. 체크를 저장해도 설치·휴대폰 연결·백업 일정이 자동 설정되거나 실사용 승인으로 처리되지 않습니다.</div><h3>지금 조회한 상태</h3>${rows.map(([label,ok,detail])=>`<div class="review-row"><strong>${esc(label)}</strong><span class="pill ${ok?'green':'amber'}">${ok?'조건 확인':'추가 확인'}</span><small>${esc(detail)}</small></div>`).join('')}${error?'<div class="notice red">'+esc(error)+'</div>':''}<form id="readinessForm"><div class="field"><label for="readinessScope">실제로 사용할 범위</label><select id="readinessScope">${[['single','한 대의 PC'],['multi','두 대 이상 PC'],['mobile','두 대 이상 PC + 휴대폰 푸시']].map(([v,l])=>`<option value="${v}" ${draft.scope===v?'selected':''}>${l}</option>`).join('')}</select></div><h3>병원 PC에서 직접 확인한 항목만 체크</h3>${readinessItems.map(([k,label],i)=>`<label class="checkbox-line readiness-check" data-optional="${i<6?'none':i===6?'multi':'mobile'}"><input type="checkbox" id="ready-${k}" ${draft.checks?.[k]?'checked':''}>${esc(label)}</label>`).join('')}<p class="small">두 번째 PC·휴대폰은 선택한 사용 범위에 해당할 때만 완료 항목에 포함합니다. 부분 점검도 저장됩니다. 버전 또는 날짜가 바뀌면 다시 확인하세요.</p><div class="backup-grid"><button class="btn primary" type="submit">점검 결과 저장 · JSON 받기</button><button class="btn" type="button" data-action="health">알람·저장 상태 점검으로 이동</button></div></form>${previous?`<div class="notice">이 기기의 이전 점검: ${esc(E.timestamp(new Date(previous.checkedAt).getTime()))} · v${esc(previous.version)} · ${Number(previous.confirmed)||0}/${Number(previous.required)||0}개 직접 확인<br>이전 기록은 현재 상태를 보증하지 않습니다.</div>`:''}<p class="small">점검 기록은 이 브라우저에 저장하며 내려받는 JSON에는 환자 이름·차트번호·비밀번호가 없습니다. 브라우저 저장소 삭제 시 기록도 사라질 수 있습니다.</p>`,'readiness',true);
 $('#readinessForm').dataset.auto=JSON.stringify(rows.map(([label,ok])=>({label,ok:!!ok})));
}
function saveReadiness(){captureReadiness();const scope=readinessDraft.scope,required=scope==='mobile'?8:scope==='multi'?7:6;
 const auto=JSON.parse($('#readinessForm').dataset.auto||'[]');const report={app:'PT-CARE-BOARD-READINESS',version:RELEASE_VERSION,checkedAt:new Date().toISOString(),mode:config.mode,manual:readinessDraft,required,confirmed:readinessItems.slice(0,required).filter(([k])=>readinessDraft.checks[k]).length,automatic:auto,notice:'직접 확인한 항목의 기기별 점검 기록이며 기관 운영 승인·보안 인증이 아닙니다.'};
 try{deviceStorage.setItem(readinessKey,JSON.stringify(report));}catch{toast('기기 내 저장 실패: 내려받는 JSON을 별도로 보관하세요.',true);}
 download(new Blob([JSON.stringify(report,null,2)],{type:'application/json'}),'운영준비점검_'+C.day()+'.json');toast('직접 확인 '+report.confirmed+'/'+required+'개를 기록했습니다. 미확인 항목을 완료로 처리하지 않았습니다.');
}

// v1.9.60: choose an existing identity before queue registration.
function queuePatientMatches(query){
 const key=receptionSearchNormalize(query);
 const exact=p=>receptionSearchNormalize(p.chart)===key||receptionSearchNormalize(p.name)===key;
 return key?state.patients.filter(p=>matchesReceptionText(p.chart,query)||matchesReceptionText(p.name,query))
 .sort((a,b)=>Number(exact(b))-Number(exact(a))||a.name.localeCompare(b.name,'ko')||a.chart.localeCompare(b.chart)):[];
}
function queuePatientUnavailable(p){return state.queue.some(q=>q.status==='waiting'&&q.chart===p.chart)?'이미 대기 중':state.beds.some(b=>b.patientId===p.id)?'이미 입실 중':'';}
function searchQueuePatients(query=$('#queuePatientQuery')?.value.trim()||''){if(!userCan('view'))throw Error('환자 조회 권한이 필요합니다.');const root=$('#queuePatientResults');if(!root)return;if(!query){root.textContent='차트번호 또는 이름을 입력하세요.';return;}const rows=queuePatientMatches(query);root.innerHTML=`<p class="small">검색 ${rows.length}명${rows.length>30?' · 앞 30명 표시, 검색어를 더 입력하세요.':''}</p>${rows.slice(0,30).map(p=>{const unavailable=queuePatientUnavailable(p);return `<div class="queue-patient-result"><div><strong>${esc(displayName(p.name))}</strong><span>차트 ${esc(displayChart(p.chart))}</span>${unavailable?`<small>${unavailable}</small>`:''}</div><button type="button" class="btn soft" data-action="queue-patient-pick" data-id="${esc(p.id)}" ${unavailable||!userCan('edit')?'disabled':''}>선택</button></div>`;}).join('')||'<p>검색 결과가 없습니다. 신규 환자는 차트번호와 이름을 직접 입력하세요.</p>'}`;}
function pickQueuePatient(id){if(!userCan('view')||!userCan('edit'))throw Error('환자 조회·등록 권한이 필요합니다.');const p=state.patients.find(p=>p.id===id);if(!p)throw Error('환자 정보가 변경되었습니다. 다시 검색하세요.');const reason=queuePatientUnavailable(p);if(reason)throw Error(reason+'인 환자입니다.');if(workPrefs.privacy&&!confirm('선택한 환자의 원본 이름과 차트번호를 등록 입력란에 표시할까요?'))return;const f=$('#queueForm');if(!f)return;$('#queueChart').value=p.chart;f.work19PaintArrival?.();$('#queueName').value=p.name;f.dataset.patientId=p.id;$('#queuePatientSelected').textContent='기존 환자를 선택했습니다. 아래 내용을 확인한 뒤 등록하세요.';clientDirty=true;void clientHeartbeat();$('#queueBody')?.focus();}
document.addEventListener('keydown',e=>{if(e.target.id==='queuePatientQuery'&&e.key==='Enter'&&!e.isComposing){e.preventDefault();try{searchQueuePatients();}catch(err){fail(err);}}});
document.addEventListener('input',e=>{if(['queueChart','queueName'].includes(e.target.id)){const f=$('#queueForm');if(f)delete f.dataset.patientId;const hint=$('#queuePatientSelected');if(hint)hint.textContent='직접 입력한 차트번호와 이름으로 등록합니다.';}});

document.addEventListener('change',e=>{
 if(e.target.id!=='queueEntryView')return;
 try{
  deviceStorage.setItem(QUEUE_ENTRY_VIEW_KEY,e.target.value==='sidebar'?'sidebar':'popup');
  toast('다음 대기 등록부터 선택한 방식으로 열립니다.');
 }catch(err){fail(err);}
});
function paintQueueSearch(input){
 if(input.id==='queueName'||input.id==='queuePatientQuery'){
  if(!userCan('view'))return;
  if(input.value.trim())searchQueuePatients(input.value.trim());
  else $('#queuePatientResults')?.replaceChildren();
 }
 if(input.id==='queueBody'){
  $('#queueBodyMatches').innerHTML=admissionBodyMatches(input.value).map(value=>
   `<button type="button" class="chip" data-action="queue-pick-body" data-value="${esc(value)}">${esc(value)}</button>`).join('');
 }
}
document.addEventListener('input',e=>{if(!e.isComposing)paintQueueSearch(e.target);});
document.addEventListener('compositionend',e=>paintQueueSearch(e.target));
