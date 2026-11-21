// REFOUM_QUICK_WORK_FIX8
(function () {
  const rowSelector = '[data-queue-drag], [data-queue-gesture]';
  const interactive = 'button, input, select, textarea, a, summary, [contenteditable], [role="button"]';
  let menu, opener;
  function closeMenu(restoreFocus = false) {
    if (!menu) return;
    menu.remove();
    menu = null;
    if (restoreFocus && opener?.isConnected) opener.focus();
    opener = null;
  }
  function findQueue(row) {
    if (!state || !userCan('edit') || maintenanceStatus.active || largeView || frontdeskMode) return null;
    const id = row.dataset.queueGesture || row.dataset.queueDrag;
    return state.queue.find(item => item.id === id && item.status === 'waiting');
  }
  function openAdmission(row) {
    closeMenu();
    const queue = findQueue(row);
    if (!queue) return;
    try { assignQueue(queue.id); } catch (error) { toast(error.message, true); }
  }
  function openQueueMenu(row, x, y) {
    closeMenu();
    const queue = findQueue(row);
    if (!queue) return false;
    opener = row;
    menu = document.createElement('div');
    menu.className = 'refoum-queue-menu';
    menu.setAttribute('aria-label', '대기 환자 작업');
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'btn danger';
    button.textContent = '대기 삭제…';
    button.onclick = () => {
      closeMenu();
      if (!findQueue(row)) return;
      try { showRecordDelete('queue', queue.id); } catch (error) { toast(error.message, true); }
    };
    menu.append(button);
    (row.closest('dialog[open]') || document.body).append(menu);
    const bounds = menu.getBoundingClientRect();
    menu.style.left = Math.max(4, Math.min(x, innerWidth - bounds.width - 4)) + 'px';
    menu.style.top = Math.max(4, Math.min(y, innerHeight - bounds.height - 4)) + 'px';
    button.focus();
    return true;
  }
  document.addEventListener('dblclick', event => {
    const row = event.target.closest(rowSelector);
    if (row && !event.target.closest(interactive)) openAdmission(row);
  });
  document.addEventListener('contextmenu', event => {
    const row = event.target.closest(rowSelector);
    if (row && !event.target.closest(interactive) && openQueueMenu(row, event.clientX, event.clientY)) event.preventDefault();
  });
  document.addEventListener('keydown', event => {
    if (event.key === 'Escape' && menu) {
      event.preventDefault();
      event.stopImmediatePropagation();
      closeMenu(true);
      return;
    }
    if (!event.target.matches(rowSelector)) return;
    if (event.key === 'Enter' && !event.repeat) {
      event.preventDefault();
      openAdmission(event.target);
    } else if (event.key === 'ContextMenu' || event.shiftKey && event.key === 'F10') {
      const bounds = event.target.getBoundingClientRect();
      if (openQueueMenu(event.target, bounds.left + 12, bounds.top + 12)) event.preventDefault();
    }
  }, true);
  document.addEventListener('pointerdown', event => {
    if (menu && !menu.contains(event.target)) closeMenu();
  }, true);
  document.addEventListener('scroll', () => closeMenu(), true);
  document.addEventListener('close', () => closeMenu(), true);
  window.addEventListener('resize', () => closeMenu());

  window.refoumOpenFlowSettings = function () {
    if (!booted || !state || !userCan('view') || largeView || clientDirty) return false;
    if (document.querySelector('#modal[open]')) return false;
    openModal('플로우 설정', `<div class="refoum-settings-actions">
      <button class="btn primary" data-action="display-settings">화면 배치 · 글자 크기</button>
      <button class="btn" data-action="appearance">색상 · 테마</button>
      <button class="btn" data-action="work-mini-settings">상단 미니 메뉴</button>
      ${canManageStaff() ? '<button class="btn" data-action="clinic">기관 정보</button>' : ''}
      </div>`, 'unified-flow-settings');
    return true;
  };
})();
