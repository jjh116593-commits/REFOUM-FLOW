// REFOUM_OFFICE_FIX9
const OFFICE_LINKS = [
  ['레코드', '평가 · 치료 차팅', 'https://refoum-chart-cloud.joju93.chatgpt.site'],
  ['커넥트', '도입 · 설치 지원', 'https://refoum.joju93.chatgpt.site/connect'],
  ['페이퍼', '안내문 · 홍보물', 'https://refoum-studio.joju93.chatgpt.site'],
  ['통합 허브', '서비스 · 다운로드', 'https://refoum.joju93.chatgpt.site']
];
const OFFICE_DESK_THEME = 'refoum-frontdesk-style-v1';
const OFFICE_LINK_MODE = 'refoum-service-menu-v1';

function officePref(key, option, fallback) {
  try { return deviceStorage.getItem(key) === option ? option : fallback; }
  catch { return fallback; }
}

function applyDeskLook() {
  const panel = $('#frontdeskSurface');
  if (!panel) return;
  const style = officePref(OFFICE_DESK_THEME, 'radiology', 'standard');
  panel.dataset.deskLook = style;
  const select = panel.querySelector('#fdDeskLook');
  if (select) select.value = style;
  if (style === 'radiology') {
    const dark = document.documentElement.dataset.theme === 'dark';
    const tokens = A.tokens(A.preset('radiology', {...appearance, mode: dark ? 'dark' : 'light'}));
    for (const [name, value] of Object.entries(tokens.vars)) panel.style.setProperty(name, value);
  } else {
    for (const name of Object.keys(A.tokens(appearance).vars)) panel.style.removeProperty(name);
  }
}

document.addEventListener('change', event => {
  if (event.target.id !== 'fdDeskLook') return;
  try { deviceStorage.setItem(OFFICE_DESK_THEME, event.target.value === 'radiology' ? 'radiology' : 'standard'); }
  catch { toast('이 PC에 디자인 선택을 저장하지 못했습니다.', true); }
  applyDeskLook();
});

function openOfficeLinks(opener) {
  if (authenticatedMode() && !currentUser) return;
  const current = $('#refoumServiceChooser');
  if (current?.open) return;
  current?.remove();
  const dialog = document.createElement('dialog');
  dialog.id = 'refoumServiceChooser';
  dialog.className = 'office-service-chooser';
  dialog.setAttribute('aria-labelledby', 'refoumServiceTitle');
  dialog.innerHTML = `<header><h2 id="refoumServiceTitle">리포움 서비스</h2><button type="button" class="btn" data-office-close autofocus>닫기</button></header>
    <label class="office-service-layout">메뉴 표시 방식<select aria-label="메뉴 표시 방식">
      <option value="popup">팝업</option><option value="sidebar">오른쪽 사이드바</option>
    </select></label>
    <div class="office-service-list">${OFFICE_LINKS.map(([title, desc, url]) => `
      <article><div><strong>${title}</strong><small>${desc}</small></div>
        <a class="btn" href="${url}" target="_blank" rel="noopener noreferrer">새 탭 ↗</a>
      </article>`).join('')}</div>`;
  dialog.querySelector('[data-office-close]').addEventListener('click', () => dialog.close());
  const mode = dialog.querySelector('select');
  mode.value = officePref(OFFICE_LINK_MODE, 'sidebar', 'popup');
  dialog.dataset.layout = mode.value;
  mode.addEventListener('change', () => {
    dialog.dataset.layout = mode.value;
    try { deviceStorage.setItem(OFFICE_LINK_MODE, mode.value); } catch {}
  });
  dialog.addEventListener('close', () => {
    dialog.remove();
    if (opener?.isConnected) opener.focus({preventScroll:true});
  }, {once:true});
  document.body.append(dialog);
  dialog.showModal();
}

const admissionSnapshots = new WeakMap();
function rememberAdmissionSnapshot(form, queue, beds) {
  admissionSnapshots.set(form,{queue:structuredClone(queue),beds:new Map(beds.map(b=>[b.id,{visitId:b.visitId,readiness:b.readiness}]))});
}
async function reloadQuickAdmission(button) {
  const form = button.closest('#flowAdmitForm');
  if (!form || button.disabled || busy) return;
  const initial = admissionSnapshots.get(form);
  const before = initial?.queue;
  const bedId = form.elements.bedId?.value;
  const beforeBed = initial?.beds.get(bedId);
  const draft={body:form.elements.body.value,note:form.elements.note.value,
    bundle:form.querySelector('#flowTemplate').value,
    picks:new Map([...form.querySelectorAll('input[name="therapy"]:checked')].map(x=>[x.value,{seconds:x.dataset.seconds,mode:x.dataset.mode}]))};
  button.disabled = true;
  try {
    if (config.mode === 'local' && !IS_TRAINING) {
      const latest = await dbGet('board', 'current');
      if (form.isConnected && latest && latest.revision >= state.revision) applyState(latest);
    }
    else if (!IS_TRAINING) {
      const latest = await api('/api/state');
      if (!form.isConnected || modalKind !== 'flow-admit') return;
      syncClock(latest.serverTime);
      if (latest.state.revision >= state.revision) applyState(latest.state);
    }
    if (!form.isConnected || modalKind !== 'flow-admit') return;
    const after = state.queue.find(row => row.id === form.dataset.queue);
    if (!after || after.status !== 'waiting' || after.away) {
      const message = after?.status === 'admitted' ? '이미 베드에 배정된 환자입니다. 입실 현황을 확인하세요.' : '대기 상태가 변경되어 배정할 수 없습니다.';
      form.querySelector('button.primary').disabled = true;
      toast(message, true);
      return;
    }
    const afterBed = state.beds.find(bed => bed.id === bedId);
    const changes = [];
    if (beforeBed && (!afterBed || afterBed.visitId || (afterBed.readiness||'ready')!=='ready')) changes.push('선택 베드 사용 상태');
    if (before && (before.chart !== after.chart || before.name !== after.name)) changes.push('환자 식별 정보');
    if (before && (before.body !== after.body || before.note !== after.note)) changes.push('치료 부위·메모');
    if (before && JSON.stringify(before.plannedTherapies ?? before.previousTreatment) !== JSON.stringify(after.plannedTherapies ?? after.previousTreatment)) changes.push('예정 치료');
    const lostBed=changes.includes('선택 베드 사용 상태');
    const same=before&&['chart','name','identityStatus','identityPatientId'].every(key=>before[key]===after[key]);
    showFlowAdmission(after.id,lostBed?'':bedId);
    const next = $('#flowAdmitForm');
    if (next) {
      if(lostBed)next.elements.bedId.value='';
      if(same){
        next.elements.body.value=draft.body;next.elements.note.value=draft.note;
        next.querySelector('#flowTemplate').value=draft.bundle;
        const choices=[...next.querySelectorAll('input[name="therapy"]')];
        for(const check of choices){
          const value=draft.picks.get(check.value);
          check.checked=!!value;
          if(!value)continue;
          check.dataset.seconds=value.seconds;check.dataset.mode=value.mode;
          const text=check.closest('label')?.querySelector('[data-flow-item]');
          if(text)text.textContent=value.mode==='check'?'체크':Number(value.seconds)/60+'분';
        }
        if([...draft.picks.keys()].some(id=>!choices.some(check=>check.value===id)))changes.push('사용 중지 치료 선택 해제');
        updateReceptionTherapySearch(next.querySelector('.fix13-picker'));next.refreshChoice?.();
      }
      const status = document.createElement('p');
      status.className = 'notice';
      status.setAttribute('role','status');
      status.textContent=(lostBed?'선택한 베드를 사용할 수 없습니다. 다른 베드를 선택하세요. ':'')+(same?'작성한 내용을 유지했습니다. ':'환자 정보가 바뀌어 입력을 다시 확인하세요. ')+changes.join(' · ');
      next.prepend(status);
    }
  } finally {
    button.disabled = false;
  }
}
