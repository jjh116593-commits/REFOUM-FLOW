// REFOUM_BED_JOURNAL_FIX13
function bedQuickButton(b,action,label,symbol){
 return `<button type="button" class="btn soft" data-action="bed-quick-${action}" data-id="${esc(b.id)}" data-visit="${esc(b.visitId||'')}">${icon(symbol)}${label}</button>`;
}
function showBedQuick(bedId,ending=false){
 if(!userCan('view'))throw Error('조회 권한이 필요합니다.');
 if(clientDirty)throw Error('작성 중인 내용을 먼저 저장하세요.');
 const b=state.beds.find(row=>row.id===bedId);
 if(!b)return;
 const editable=userCan('edit')&&!largeView,occupied=!!b.visitId;
 const controls=editable?(ending&&occupied
  ?bedQuickButton(b,'end','치료 종료 선택','stop')+bedQuickButton(b,'discharge','퇴실 확인','logout')
  :occupied
   ?bedQuickButton(b,'add','치료 추가','plus')+bedQuickButton(b,'staff','담당자 설정','users')+bedQuickButton(b,'move','베드 이동','bed')+bedQuickButton(b,'end','치료 종료 선택','stop')+bedQuickButton(b,'discharge','퇴실 확인','logout')
   :bedQuickButton(b,'state','베드 사용 상태 변경','settings')+bedQuickButton(b,'staff','담당자 설정','users')+((b.readiness||'ready')==='ready'?bedQuickButton(b,'admit','환자 등록','plus')+bedQuickButton(b,'queue','다음 환자 배정','users'):'')):'';
 openModal(bedTitle(b)+(ending?' · 종료 및 퇴실':' · 베드 사용 상태'),
  `<p class="notice">${esc(bedStatus(b)[1])}${!occupied&&b.readinessNote?' · '+esc(b.readinessNote):''}</p><div class="bed-quick-grid">${occupied?work19BedTools(b):''}${controls}${bedQuickButton(b,'jump','베드로 이동','bed')}</div>`,'bed-quick');
}
function bedQuickAction(a,el){
 if(!a.startsWith('bed-quick-'))return false;
 const id=el.dataset.id;
 if(a==='bed-quick-menu'){showBedQuick(id);return true;}
 if(!userCan('view')||clientDirty)throw Error('현재 화면에서 베드를 변경할 수 없습니다.');
 const b=state.beds.find(row=>row.id===id);
 if(!b||(b.visitId||'')!==el.dataset.visit)throw Error('베드의 환자가 바뀌었습니다. 다시 선택하세요.');
 if(a==='bed-quick-jump'){closeModal();jumpBedStatus(id);return true;}
 if(largeView||!userCan('edit'))throw Error('베드 수정 권한이 필요합니다.');
 switch(a){
 case 'bed-quick-state':showBedState(id);break;
 case 'bed-quick-staff':showAssignment(id);break;
 case 'bed-quick-admit':showPopupAdmission(id);break;
 case 'bed-quick-queue':showFlowNextPatient(id);break;
 case 'bed-quick-add':showAddTherapy(id);break;
 case 'bed-quick-discharge':showDischarge(id,b.visitId);break;
 case 'bed-quick-move':showTransfer(id);break;
 case 'bed-quick-end':{
  const rows=getBedRows(b).filter(t=>['running','paused'].includes(t.status));
  openModal(bedTitle(b)+' · 종료할 치료 선택',`<p class="notice">조기 종료는 사유를 남겨 중도종료로 기록합니다. 환자와 장비 상태를 확인하세요.</p><div class="bed-quick-grid">${rows.map(t=>`<button class="btn soft" data-action="bed-quick-stop" data-id="${esc(b.id)}" data-visit="${esc(b.visitId)}" data-session="${esc(t.id)}">${esc(t.label)} · ${esc(E.sessionStatus(t))}</button>`).join('')||'<p>진행 중이거나 일시정지된 치료가 없습니다.</p>'}</div>`,'bed-quick-end');
  break;
 }
 case 'bed-quick-stop':{
  const t=getBedRows(b).find(t=>t.id===el.dataset.session&&['running','paused'].includes(t.status));
  if(!t)throw Error('치료 상태가 변경되었습니다.');
  showStop(t.id);break;
 }
 default:return false;
 }
 return true;
}
function openBedStatus(id){
 const b=state.beds.find(b=>b.id===id);
 if(!b||!userCan('view'))return;
 if(clientDirty)throw Error('작성 중인 내용을 먼저 저장하세요.');
 if(!b.visitId&&userCan('edit')&&!largeView)showBedState(id);
 else showBedQuick(id);
}
document.addEventListener('dblclick',e=>{
 const el=e.target.closest?.('[data-bed-status]');
 if(!el)return;
 e.preventDefault();try{openBedStatus(el.dataset.bedStatus);}catch(err){fail(err);}
});
document.addEventListener('keydown',e=>{
 const el=e.target.closest?.('[data-bed-status]');
 if(!el||!['Enter',' '].includes(e.key))return;
 e.preventDefault();try{openBedStatus(el.dataset.bedStatus);}catch(err){fail(err);}
});
function openBedSummaryMenu(event){
 const item=event.target.closest?.('#bedStatusStrip .bed-status-item');
 if(!item)return;
 event.preventDefault();
 if(work19Away)return;
 try{showBedQuick(item.dataset.id);}catch(err){fail(err);}
}
document.addEventListener('contextmenu',openBedSummaryMenu);
document.addEventListener('keydown',event=>{
 if(event.key==='ContextMenu'||event.shiftKey&&event.key==='F10')openBedSummaryMenu(event);
});

// v1.9.140: number gestures open the existing, server-validated transfer flow.
const bed139Selector='.bed-number[data-action="select-bed"],.rb-bed-name[data-action="select-bed"],.reference-number[data-action="select-bed"]';
let bed139Click=null;
function bed139Snapshot(el){const b=state.beds.find(b=>b.id===el.dataset.id);return b?{id:b.id,visit:b.visitId,epoch:sessionEpoch}:null;}
function bed139Valid(x){return x&&x.epoch===sessionEpoch&&state.beds.some(b=>b.id===x.id&&b.visitId===x.visit);}
function bed139Transfer(x){if(!bed139Valid(x))throw Error('환자가 변경되었습니다. 베드를 다시 확인하세요.');showTransfer(x.id);}
document.addEventListener('click',e=>{
 const el=e.target.closest?.(bed139Selector);if(!el||e.detail===0||r9Prefs.bedNumberAction==='detail'||largeView||!userCan('edit')||!state.beds.find(b=>b.id===el.dataset.id)?.visitId)return;
 e.preventDefault();e.stopImmediatePropagation();clearTimeout(bed139Click);if(e.detail>1)return;
 const x=bed139Snapshot(el);bed139Click=setTimeout(()=>{if(bed139Valid(x)&&!$('#modal')?.open)selectBed(x.id);},480);
},true);
document.addEventListener('dblclick',e=>{const el=e.target.closest?.(bed139Selector);if(!el||r9Prefs.bedNumberAction==='detail'||largeView||!userCan('edit'))return;e.preventDefault();e.stopImmediatePropagation();clearTimeout(bed139Click);try{bed139Transfer(bed139Snapshot(el));}catch(err){fail(err);}},true);
function bed139Context(e){const el=e.target.closest?.(bed139Selector);if(!el)return;e.preventDefault();e.stopImmediatePropagation();clearTimeout(bed139Click);try{const b=state.beds.find(b=>b.id===el.dataset.id);if(b?.visitId&&userCan('edit')&&!largeView){const x=bed139Snapshot(el);openModal('베드 이동',`<p>${esc(bedTitle(b))}</p><button type="button" class="btn primary" data-action="bed-quick-move" data-id="${esc(x.id)}" data-visit="${esc(x.visit)}">베드 이동</button><p class="small">대상 베드와 실제 장비 연결을 확인한 뒤 이동합니다.</p>`,'bed-move-menu');}else showBedQuick(el.dataset.id);}catch(err){fail(err);}}
document.addEventListener('contextmenu',bed139Context,true);
document.addEventListener('keydown',e=>{if(e.key==='ContextMenu'||e.key==='F10'&&e.shiftKey)bed139Context(e);},true);
