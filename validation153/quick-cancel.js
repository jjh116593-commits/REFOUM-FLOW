  if (!api.preview && typeof api.cancelSent === 'function') {
    const open = button('호출 취소', async () => {
      if (dialog.open || open.disabled) return;
      open.disabled = true;
      try {
        const data = await api.board();
        const closed = new Set((data.changes || []).filter(c => c.closed).map(c => c.id));
        const info = new Set(data.information || []);
        const rows = (data.sent || []).filter(r => {
          const id = r.callId || ('queue:'+r.queueId+':'+r.calledAt);
          return !info.has(id) && !closed.has(id);
        }).sort((a,b) => b.calledAt-a.calledAt);
        if (dialog.open) return;
        const heading = el('h2','','보낸 호출 취소');
        const list = el('div','settings-content');
        const hint = el('p','setting-error',rows.length ? '취소할 호출을 선택하세요.' : '취소할 수 있는 호출이 없습니다.');
        const close = button('닫기',()=>dialog.close(),'row-call');
        let sending = false;
        const guard = e => { if (sending) e.preventDefault(); };
        dialog.addEventListener('cancel',guard);
        dialog.addEventListener('close',()=>dialog.removeEventListener('cancel',guard),{once:true});
        for (const row of rows) {
          const stamp = new Date(row.calledAt).toLocaleTimeString('ko-KR');
          const label = stamp+' · '+(labels[row.targetStation] || '')+' · '+(privacy?'환자 호출':row.text);
          const requestId = nonce();
          const item = button(label, async () => {
            if (sending || !window.confirm(label+'\n이 호출을 취소하고 수신 구역에 알릴까요?')) return;
            sending = true; close.disabled = true;
            try {
              await api.cancelSent({op:'cancel',requestId,calledAt:row.calledAt,...(row.callId?{callId:row.callId}:{queueId:row.queueId})});
              dialog.close(); message('호출을 취소했습니다.'); void refresh();
            } catch (error) { hint.textContent = error.message; }
            finally { sending = false; close.disabled = false; }
          },'row-call');
          list.append(item);
        }
        dialog.replaceChildren(heading,hint,list,close);
        dialog.showModal();
      } catch(error) { message(error.message,true); }
      finally { open.disabled = false; }
    },'tab');
    shell.querySelector('.panel-actions').append(open);
  }
