// Compact board uses the same audited treatment commands as the detailed board.
function referenceTreatmentControls(t){
 const manual=C.trackingMode(t)==='check',done=C.checked(t),editable=userCan('edit');
 if(manual)return `<button class="btn ${done?'':'primary'}" data-action="reference-treatment" ${sessionAttrs(t)} ${editable?'':'disabled'}>${done?'시행 체크 정정':'실제 시행 확인 ✓'}</button><button class="btn" data-action="check-detail" data-id="${esc(t.id)}">체크 기록</button>`;
 return `<div class="reference-treatment-controls">${['ready','paused'].includes(t.status)?`<button class="btn primary" data-action="reference-run" ${sessionAttrs(t)} data-status="${t.status}" ${editable?'':'disabled'}>${icon('play')}${t.status==='paused'?'재개':'치료 시작'}</button>`:''}${t.status==='running'?`<button class="btn" data-action="reference-pause" ${sessionAttrs(t)} ${editable?'':'disabled'}>${icon('pause')}일시정지</button>`:''}${['running','paused'].includes(t.status)?`<button class="btn danger" data-action="stop" data-id="${esc(t.id)}" ${editable?'':'disabled'}>${icon('stop')}치료 종료</button>`:''}<button class="btn" data-action="timer" data-id="${esc(t.id)}">시간·기록 설정</button>${t.status==='completed'?'<button class="btn danger" data-action="alerts">종료 알림 확인</button>':''}</div>`;
}
function showReferenceTreatment(id){
 const t=state.sessions.find(t=>t.id===id);if(!t)return;
 openModal(t.label+' · 치료 조작',`<h3>${esc(bedTitle(state.beds.find(b=>b.id===t.bedId)||{number:t.bedNumber}))} · ${esc(t.label)}</h3><p>${esc(E.sessionStatus(t))}</p>${C.trackingMode(t)==='timer'?`<div class="reference-live-time timer ${t.status}"><span data-remain="${esc(t.id)}">${fmt(C.remaining(t,now()))}</span></div>`:''}${referenceTreatmentControls(t)}${t.serviceDetails?serviceButton(t):''}<p class="small">종료 전 환자와 실제 장비 상태를 확인하세요. 중도종료·체크 정정 사유는 기존 기록에 남깁니다.</p>`,'reference-treatment');
}
function referenceCurrentSession(el){const t=state.sessions.find(t=>t.id===el.dataset.id);if(!t||t.visitId!==el.dataset.visit||!state.visits.some(v=>v.id===t.visitId&&!v.dischargedAt))throw Error('환자 또는 치료가 변경되었습니다. 다시 선택하세요.');if(Number(el.dataset.revision)!==state.revision)throw Error('화면이 변경되었습니다. 최신 치료 상태에서 다시 눌러주세요.');return t;}
async function referenceAction(a,el){
 if(a==='reference-notes'){showReferenceNotes(el.dataset.id);return true;}
 if(a==='reference-notes-clear'){const input=$('#'+(el.dataset.scope==='visit'?'referenceVisitNote':'referencePatientMemo'));if(input){input.value='';input.focus();}return true;}
 if(a==='reference-treatment'){
  const t=state.sessions.find(t=>t.id===el.dataset.id);if(!t)return true;
  if(!userCan('edit')){C.trackingMode(t)==='check'?showCheckDetail(t.id):showReferenceTreatment(t.id);return true;}
  referenceCurrentSession(el);
  if(C.trackingMode(t)==='check'){
   if(t.status==='ready'){await action('perform-check',el);if(modalKind==='reference-treatment')showReferenceTreatment(t.id);}
   else if(C.checked(t))showUndoCheck(t.id);else showCheckDetail(t.id);
  }else if(['ready','paused'].includes(t.status)){await referenceAction('reference-run',el);}
  else showReferenceTreatment(t.id);
  return true;
 }
 if(a==='reference-run'||a==='reference-pause'){
  const t=referenceCurrentSession(el);if(!userCan('edit'))throw Error('치료 수정 권한이 필요합니다.');
  if(a==='reference-run'&&!['ready','paused'].includes(t.status)||a==='reference-pause'&&t.status!=='running')throw Error('치료 상태가 변경되었습니다. 다시 확인하세요.');
  if(t.serviceDetails){try{C.services.assertReady(t);}catch(e){showServiceDetails(t.id);toast(e.message,true);return true;}}
  await dispatch({type:a==='reference-run'?'START':'PAUSE',sessionId:t.id,expectedRevision:Number(el.dataset.revision)});
  if(modalKind==='reference-treatment')showReferenceTreatment(t.id);
  toast(a==='reference-run'?'치료 타이머를 시작했습니다.':'치료를 일시정지했습니다.');return true;
 }
 return false;
}
function showReferenceNotes(id){
 const b=state.beds.find(b=>b.id===id),p=state.patients.find(p=>p.id===b?.patientId);if(!b?.visitId||!p)return;
 const editable=userCan('edit');
 openModal(bedTitle(b)+' · 특이사항 / 메모',`<form id="referenceNotesForm" data-bed="${esc(b.id)}" data-patient="${esc(p.id)}" data-visit="${esc(b.visitId)}" data-revision="${state.revision}" data-before-memo="${esc(p.clinicalMemo||'')}" data-before-note="${esc(b.note||'')}"><h3>${esc(displayName(p.name))}</h3><div class="field"><label for="referencePatientMemo">환자 공통 특이사항 · 다음 방문에도 유지 (1,000자)</label><textarea id="referencePatientMemo" maxlength="1000" rows="4" ${editable?'':'readonly'}>${esc(p.clinicalMemo||'')}</textarea>${editable?'<button type="button" class="btn small" data-action="reference-notes-clear" data-scope="patient">공통 특이사항 비우기</button>':''}</div><div class="field"><label for="referenceVisitNote">이번 방문 메모 (500자)</label><textarea id="referenceVisitNote" maxlength="500" rows="3" ${editable?'':'readonly'}>${esc(b.note||'')}</textarea>${editable?'<button type="button" class="btn small" data-action="reference-notes-clear" data-scope="visit">방문 메모 비우기</button>':''}</div>${editable?flowMemoTools():''}<p class="small">비우기 후 저장하면 현재 메모에서 삭제됩니다. 이전 내용과 변경 이력은 보존합니다. 공통 특이사항은 다음 입실에도 표시되며 이번 방문 메모는 해당 방문에만 저장됩니다.</p><div class="modal-footer"><button type="button" class="btn" data-action="close-modal">닫기</button>${editable?'<button type="submit" class="btn primary">메모 저장</button>':''}</div><details><summary>최근 메모 변경 ${p.memoChanges?.length||0}건</summary>${(p.memoChanges||[]).slice(-20).reverse().map(e=>`<article class="change-entry"><strong>${esc(E.timestamp(e.at))} · ${esc(E.actorName(state,e.actor))}</strong><p>공통: ${esc(e.after.patientMemo||'(없음)')}<br>방문: ${esc(e.after.visitNote||'(없음)')}</p></article>`).join('')}</details></form>`,'reference-notes');
}
async function referenceSubmit(f){if(f.id!=='referenceNotesForm')return false;try{await dispatch({type:'EFF_NOTES',expectedPatientMemo:f.dataset.beforeMemo,expectedVisitNote:f.dataset.beforeNote,bedId:f.dataset.bed,patientId:f.dataset.patient,visitId:f.dataset.visit,expectedRevision:Number(f.dataset.revision),patientMemo:$('#referencePatientMemo').value,visitNote:$('#referenceVisitNote').value});closeModal();renderPanel(true);toast('특이사항과 방문 메모를 저장했습니다.');}catch(e){effConflictForm(f,e);if(!e.fieldConflict)throw e;}return true;}
