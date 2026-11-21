// Compact interactive overview; audited commands are shared with the detailed view.
function referenceTreatmentName(t){const labels={'재활저출력레이저':'레이저','이온도입치료':'이온','견인치료':'견인','파라핀치료':'파라핀','표층열치료':'표층','심층열치료':'심층','체외충격파':'ESWT','체외충격파치료':'ESWT','신장분사치료':'신분','도수치료':'도수','간섭파치료':'간섭','이온치료':'이온','레이저치료':'레이저','전기치료':'전기','운동치료':'운동'};return labels[t.label]||t.label;}
function referenceTimerHTML(b){
 const rows=getBedRows(b),alert=state.alerts.find(a=>a.visitId===b.visitId&&!a.ackAt);
 if(alert)return `<button class="reference-time alarm" data-action="alerts" aria-label="${esc(bedTitle(b))} 종료 확인 필요">종료 확인</button>`;
 const running=rows.filter(t=>C.trackingMode(t)==='timer'&&t.status==='running').sort((a,z)=>C.remaining(a,now())-C.remaining(z,now()));
 const paused=rows.find(t=>C.trackingMode(t)==='timer'&&t.status==='paused'),ready=rows.find(t=>t.therapyId==='heat'&&C.trackingMode(t)==='timer'&&t.status==='ready')||rows.find(t=>C.trackingMode(t)==='timer'&&t.status==='ready'),t=running[0]||paused||ready;
 if(t)return `<div class="reference-timer"><button class="timer reference-time ${t.status}" data-action="reference-treatment" ${sessionAttrs(t)} aria-label="${esc(t.label)} ${t.status==='ready'?'준비 · 눌러 시작':running.length?'진행 중 · 치료 조작':'정지 · 눌러 재개'}"><span class="reference-time-label" data-remain="${esc(t.id)}">${fmt(C.remaining(t,now()))}</span><span class="flow-timer-progress" aria-hidden="true" style="--progress:${Math.max(0,Math.min(100,100-C.remaining(t,now())/Math.max(1,t.plannedSec*1000)*100))}%"></span></button><small>${esc(referenceTreatmentName(t))} · ${t.status==='ready'?'준비':running.length?'진행 중':'정지'}</small></div>`;
 const label=bedStatus(b)[1];return `<button class="reference-time idle" data-action="select-bed" data-id="${esc(b.id)}">${esc(label)}</button>`;
}
function referenceChip(t){
 const v=state.visits.find(v=>v.id===t.visitId),free=!!(v?.isFree||t.isFree),manual=C.trackingMode(t)==='check';
 const status=manual?(C.checked(t)?'✓ 완료':'□ 미체크'):t.status==='running'?'▶ 진행':t.status==='paused'?'Ⅱ 정지':t.status==='completed'?'✓ 시간 종료':t.status==='stopped'?'■ 중도 종료':'▷ 시작';
 const title=t.label+' · '+status+(free?' · Free':'')+(t.serviceDetails?' · '+C.services.description(t):'');
 const mark=manual?(C.checked(t)?'✓':'□'):t.status==='running'?'▶':t.status==='paused'?'Ⅱ':t.status==='ready'?'▷':status;
 const activeTimer=!manual&&['ready','running','paused'].includes(t.status);
 return `<div class="reference-chip-item"><button class="reference-chip ${manual&&C.checked(t)?'is-checked':''}" style="--chip-color:${esc(t.color||'#2877b2')};${therapySurface(t)}" data-action="reference-treatment" ${sessionAttrs(t)} title="${esc(title)} · 클릭하여 ${manual?(C.checked(t)?'체크 정정':'시행 체크'):'치료 조작'}" aria-label="${esc(title)}" ${manual?`aria-pressed="${C.checked(t)}"`:''}>${therapyVisualFor(t).iconImage?therapyTile(t):''}<span>${esc(typeof displayPrefs!=='undefined'&&displayPrefs.therapyView==='compact'?referenceTreatmentName(t):t.label)}</span><small class="reference-chip-state">${esc(mark)}</small>${activeTimer?`<span class="reference-chip-clock timer ${t.status}"><span data-remain="${esc(t.id)}">${fmt(C.remaining(t,now()))}</span></span>`:''}${free?'<small aria-label="Free 적용">F</small>':''}</button>${!manual&&['running','paused'].includes(t.status)?`<button class="reference-quick-stop" data-action="stop" data-id="${esc(t.id)}" aria-label="${esc(t.label)} 치료 종료" title="치료 종료 · 사유 기록">■</button>`:''}</div>`;
}
function referenceNotesButton(b,p){const has=!!(p?.clinicalMemo||b.note);return `<button class="reference-note-button ${has?'has-note':''}" data-action="reference-notes" data-id="${esc(b.id)}" aria-label="${esc(bedTitle(b))} 특이사항 및 메모 ${has?'있음':'작성'}" title="특이사항·메모 작성 / 확인 / 수정 / 삭제">${icon('edit')}메모${has?' ●':''}</button>`;}
function referenceBedContent(b){
 const p=state.patients.find(p=>p.id===b.patientId),v=state.visits.find(v=>v.id===b.visitId),rows=getBedRows(b),[color,status]=bedStatus(b);
 const free=!!v?.isFree||rows.some(t=>t.isFree),partial=!v?.isFree&&rows.some(t=>t.isFree);
 return `<header class="reference-bed-head"><button class="grip reference-grip" data-drag="${esc(b.id)}" aria-label="${esc(bedTitle(b))} 이동 손잡이">${icon('grip')}</button><span class="reference-dot ${color}" aria-hidden="true"></span><button class="reference-number" data-action="select-bed" data-id="${esc(b.id)}">${esc(bedTitle(b))}</button><span class="reference-status pill ${color}" data-bed-status="${esc(b.id)}" data-readiness="${esc(b.readiness||'ready')}" role="button" tabindex="0" title="더블클릭하여 베드 사용 상태 열기">${esc(status)}</span>${p?`<div data-reference-timer="${esc(b.id)}">${referenceTimerHTML(b)}</div>`:''}<button class="reference-edit" data-action="select-bed" data-id="${esc(b.id)}" aria-label="${esc(bedTitle(b))} 상세 및 수정">${icon('edit')}</button></header>${p?`<div class="reference-patient-row"><button class="reference-patient" data-action="select-bed" data-id="${esc(b.id)}" aria-label="${esc(bedTitle(b))} ${esc(displayName(p.name))} 상세"><span class="reference-avatar">${icon('user')}</span><span class="reference-patient-copy"><strong title="${esc(displayName(p.name))}">${esc(displayName(p.name))}</strong><span class="reference-chart" title="차트번호 ${esc(displayChart(p.chart))}">차트 ${esc(displayChart(p.chart))}</span></span></button><button type="button" class="reference-body body-edit-link fit-line" data-fit-min="1" data-action="edit-body-popup" data-id="${esc(b.id)}" title="치료 부위 수정">${esc(b.body||'치료 부위 입력')}</button><div class="reference-patient-meta" aria-label="보험·선행치료·Free·메모">${policyBedBadges(p.id)}<button class="free-mini ${free?'active':''}" data-action="fit-free" data-id="${esc(b.id)}" aria-pressed="${free}" aria-label="${partial?'일부 치료 Free':free?'전체 Free':'Free 미적용'} · 치료별 설정 열기"><b>F</b></button>${referenceNotesButton(b,p)}${handoverBadge(p,v)}</div></div><div class="reference-bed-bottom"><div class="reference-chips" tabindex="0" role="region" aria-label="${esc(bedTitle(b))} 치료 ${rows.length}개 · 치료명을 눌러 시작 또는 체크">${rows.map(t=>referenceChip(t)+(typeof fix34TreatmentBody==='function'?fix34TreatmentBody(t):'')).join('')}${!rows.length?`<button class="reference-more" data-action="add-treatment" data-id="${esc(b.id)}">+ 치료</button>`:''}</div></div>`:`<div class="reference-empty">${cleaningBedIcon(b,'reference-avatar')}<button class="btn soft" data-action="${(b.readiness||'ready')==='ready'?'popup-admit':'bed-state'}" data-id="${esc(b.id)}">${(b.readiness||'ready')==='ready'?'+ 환자 등록':esc(status)}</button>${(b.readiness||'ready')==='ready'?`<button type="button" class="btn reference-patient-list" data-action="patients" data-bed="${esc(b.id)}" aria-label="${esc(bedTitle(b))} 환자 목록에서 선택">${icon('users')}환자 목록</button><button class="btn" data-action="flow-next-patient" data-id="${esc(b.id)}">다음 환자 배정</button>`:''}</div>`}`;
}
function renderReferenceBeds(){
 for(const card of $$('#board > .bed-card')){const b=state.beds.find(b=>b.id===card.dataset.bed);if(b){card.classList.add('reference-card');card.innerHTML=referenceBedContent(b);const list=card.querySelector?.('.reference-chips');if(list&&typeof fitEightScroll!=='undefined')list.scrollTop=fitEightScroll.get(b.id+'|'+b.visitId)||0;}}
 paintAwayUI();if(typeof work19PaintEta==='function')work19PaintEta();queueFitEightSizing();
}
function updateReferenceTimers(){if(!fitEightActive())return;for(const el of $$('[data-reference-timer]')){const b=state.beds.find(b=>b.id===el.dataset.referenceTimer);if(b&&el.dataset.referenceRevision!==String(state.revision)){el.innerHTML=referenceTimerHTML(b);el.dataset.referenceRevision=String(state.revision);}}}
function showReferenceFree(id){const b=state.beds.find(b=>b.id===id);if(!b?.visitId)return;openModal(bedTitle(b)+' · 치료별 Free',`<p>환자명 옆 색상이 강조된 F는 Free 치료가 있다는 뜻입니다. 아래에서 대상 치료를 구분하세요.</p>${servicePanelHTML(b)}<div class="reference-free-list">${getBedRows(b).map(t=>`<div><span>${esc(t.label)}</span>${compactFreeButton(t)}</div>`).join('')||'<p>등록된 치료가 없습니다.</p>'}</div>`,'reference-free');}

// v1.9.86: one-line summaries with per-device display preferences.
const bedSummaryExpanded=new Set();
function bedSummaryModel(rows){
 const active=rows.filter(t=>!['removed','cancelled'].includes(t.status));
 const done=t=>C.trackingMode(t)==='check'?C.checked(t):t.status==='completed';
 const running=active.filter(t=>C.trackingMode(t)==='timer'&&t.status==='running');
 const paused=active.filter(t=>C.trackingMode(t)==='timer'&&t.status==='paused');
 const last=active.filter(t=>C.checked(t)).sort((a,b)=>b.manualCompletedAt-a.manualCompletedAt)[0]||null;
 return {active,running,paused,last,remaining:active.filter(t=>!done(t)),allDone:active.length>0&&active.every(done)};
}
function bedSummaryHTML(b,interactive=false){
 const model=bedSummaryModel(getBedRows(b)),mode=displayPrefs.bedSummary||'both';
 let current='치료 시작 전';const timers=model.running.length?model.running:model.paused;
 if(timers.length){const t=timers[0];current=`<span>${esc(referenceTreatmentName(t))}${model.running.length?'':' · 정지'}</span> <b data-remain="${esc(t.id)}">${fmt(C.remaining(t,now()))}</b>${timers.length>1?`<span title="${esc(timers.map(t=>t.label).join(' · '))}"> 외 ${timers.length-1}</span>`:''}`;}
 else if(model.allDone)current='치료 완료 · 퇴실 확인';
 else if(model.last)current='최근 체크 · '+esc(referenceTreatmentName(model.last))+' ✓';
 else if(!model.active.length)current='치료 미등록';
 else if(model.active.some(t=>t.status==='stopped'))current='중도 종료 · 확인 필요';
 const remaining=model.remaining.filter(t=>mode!=='both'||!timers.includes(t));
 const icons=remaining.map(t=>{const label=t.label+' · '+(t.status==='stopped'?'중도 종료 · 확인 필요':t.status==='running'?'진행 중':t.status==='paused'?'일시정지':'미완료');return interactive?`<button type="button" class="bed-summary-icon" data-action="reference-treatment" ${sessionAttrs(t)} title="${esc(label)} · 눌러 치료 조작" aria-label="${esc(label)} · 눌러 치료 조작">${therapyTile(t)}</button>`:`<span class="bed-summary-icon ${t.status==='stopped'?'needs-review':''}" title="${esc(label)}" aria-label="${esc(label)}" role="img">${therapyTile(t)}</span>`;}).join('');
 return `<div class="bed-summary-line" data-mode="${esc(mode)}" aria-label="${esc(bedTitle(b))} 치료 요약">${mode!=='remaining'?`<span class="bed-summary-current">${current}</span>`:''}${mode!=='current'?`<span class="bed-summary-rest"><small>남음</small>${icons||`<span>${model.allDone?'완료':timers.length&&mode==='both'?'진행 치료 외 없음':!model.active.length?'미등록':'없음'}</span>`}</span>`:''}</div>`;
}
function orderedStatusBeds(){
 const beds=orderedAreaBeds().slice(),mode=displayPrefs.bedStripSort||'running';
 if(mode==='bed')return beds;
 const rank=b=>!b.visitId?2:mode==='running'&&getBedRows(b).some(t=>t.status==='running')?0:1;
 return beds.sort((a,b)=>rank(a)-rank(b));
}
function bedStatusPreview(b){
 if(!b.visitId)return bedTitle(b)+' · '+bedStatus(b)[1];
 const p=state.patients.find(p=>p.id===b.patientId);
 return bedTitle(b)+' · '+displayName(p?.name||'환자')+' · '+(workPrefs.privacy?'치료 부위 숨김':b.body||'치료 부위 미입력');
}
function renderBedStatusStrip(){
 let strip=$('#bedStatusStrip');const heading=$('#boardArea .board-heading');if(!heading)return;
 if(!strip){strip=document.createElement('section');strip.id='bedStatusStrip';strip.setAttribute('aria-label','전체 베드 치료 현황');heading.before(strip);}
 const mode=displayPrefs.bedSummary||'both';strip.hidden=mode==='off';if(strip.hidden)return;
 strip.dataset.rows=String(displayPrefs.bedStripRows||1);
 const beds=orderedStatusBeds();
 const signature=JSON.stringify([state.revision,mode,typeof fix34Simple==='function'&&fix34Simple(),workPrefs.privacy,displayPrefs.bedStripSort,displayPrefs.bedStripRows,beds.map(b=>b.id)]);
 if(strip.dataset.signature===signature)return;const scroll=strip.querySelector('.bed-status-track')?.scrollLeft||0;
 strip.innerHTML=`<span class="bed-status-caption" aria-label="베드 현황 요약">베드<br>현황<br>요약</span><div class="bed-status-track" tabindex="0" aria-label="좌우로 스크롤하여 전체 베드 확인">${beds.map(b=>`<div class="bed-status-entry"><button type="button" class="bed-status-item ${b.visitId?'is-occupied':''}" data-action="bed-status-jump" data-readiness="${esc(b.readiness||'ready')}" data-id="${esc(b.id)}" title="${esc(bedStatusPreview(b))}" aria-label="${esc(bedStatusPreview(b))} · 베드로 이동, 우클릭 빠른 메뉴"><strong>${esc(bedTitle(b))}</strong>${b.visitId?bedSummaryHTML(b)+work19EtaMarkup(b.visitId):`<span class="bed-status-empty">${esc(bedStatus(b)[1])}</span>`}</button></div>`).join('')}</div>`;
 strip.dataset.signature=signature;strip.querySelector('.bed-status-track').scrollLeft=scroll;
}
function bedCardMemoHTML(b){
 const p=state.patients.find(p=>p.id===b.patientId),v=state.visits.find(v=>v.id===b.visitId);
 const note=[b.note||v?.note,p?.clinicalMemo].filter(Boolean).join(' · ').replace(/\s+/g,' ').trim();
 const text=workPrefs.privacy?(note?'메모 있음 · 눌러 확인':'한 줄 메모 추가'):(note||'한 줄 메모 추가');
 return `<button type="button" class="bed-inline-memo ${note?'has-note':''}" data-action="reference-notes" data-id="${esc(b.id)}" title="${esc(text)}"><span aria-hidden="true">${icon('edit')}</span><span>${esc(text)}</span></button>${flowMemoTagsHTML(b)}`;
}
function decorateBedSummaries(){
 renderBedStatusStrip();paintBedJump();
 for(const card of $$('#board > .bed-card')){
  const b=state.beds.find(b=>b.id===card.dataset.bed);if(!b?.visitId)continue;
  const list=card.querySelector('.reference-bed-bottom')||card.querySelector('.therapy-stack');if(!list)continue;
  if(!card.querySelector('.bed-inline-memo'))list.before(document.createRange().createContextualFragment(bedCardMemoHTML(b)));
  // R7: move existing memo controls into the right column; keep their handlers and bed context.
  const info=card.querySelector('.reference-patient-row');
  if(info)for(const detail of card.querySelectorAll('.bed-inline-memo,.flow-memo-tags'))if(detail.parentElement!==info)info.append(detail);
  const key=b.id+'|'+b.visitId,open=displayPrefs.bedSummaryCollapse!==false?bedSummaryExpanded.has(key):!bedSummaryExpanded.has(key);
  list.classList.toggle('bed-summary-collapsed',!open);list.setAttribute('aria-hidden',String(!open));list.id='bed-treatment-'+b.id;
  updateCollapsedBedSummary(card,b,list,open);
  card.querySelector('.bed-summary-toggle')?.remove();
  const button=document.createElement('button');button.type='button';button.className='bed-summary-toggle';button.dataset.action='bed-summary-toggle';button.dataset.id=b.id;button.setAttribute('aria-controls',list.id);button.setAttribute('aria-expanded',String(open));button.textContent=open?'치료 조작 접기':'치료 조작 펼치기';list.before(button);
  let summaryRow=card.querySelector('.bed-treatment-overview');
  if(!summaryRow){summaryRow=document.createElement('div');summaryRow.className='bed-treatment-overview';list.before(summaryRow);}
  const summary=card.querySelector('.bed-collapsed-summary');if(summary)summaryRow.append(summary);
  summaryRow.append(button);
  // Consolidate auxiliary tools; the inline editor remains on its own full-width row.
  let footer=card.querySelector('.bed-footer');if(!footer){footer=document.createElement('div');footer.className='bed-footer';footer.innerHTML=`${canManageStaff()?`<button class="btn small danger" data-action="delete-visit" data-id="${esc(b.visitId)}">입실 삭제</button>`:''}<button class="btn small" data-action="add-treatment" data-id="${esc(b.id)}">+ 치료</button><button class="btn small discharge-bed" data-action="discharge" data-id="${esc(b.id)}" data-visit="${esc(b.visitId)}">${icon('logout')}퇴실</button>`;card.append(footer);}
  const away=card.querySelector('.temp-away-badge');if(away){away.textContent=away.classList.contains('is-away')?'복귀 확인':'자리 비움';footer.append(away);}
  card.querySelector('.eff-bed-tools>.btn')?.remove();
  footer.querySelectorAll('[data-action="select-bed"]').forEach(e=>e.remove());
  const noteButton=footer.querySelector('[data-action="reference-notes"]');if(noteButton)noteButton.remove();
 }
}
function updateCollapsedBedSummary(card,b,list,open){
 let host=card.querySelector('.bed-collapsed-summary');
 if(open||(displayPrefs.bedSummary||'both')==='off'||!b.visitId){host?.remove();return;}
 if(!host){host=document.createElement('div');host.className='bed-collapsed-summary';const row=card.querySelector('.bed-treatment-overview');if(row)row.prepend(host);else list.before(host);}
 const signature=JSON.stringify([b.visitId,state.revision,displayPrefs.bedSummary]);
 if(host.dataset.signature!==signature){host.innerHTML=bedSummaryHTML(b,true);host.dataset.signature=signature;}
}
function updateBedSummaries(){
 renderBedStatusStrip();
 for(const card of $$('#board > .bed-card')){
  const b=state.beds.find(b=>b.id===card.dataset.bed);if(!b)continue;
  const list=card.querySelector('.reference-bed-bottom')||card.querySelector('.therapy-stack');if(!list)continue;
  updateCollapsedBedSummary(card,b,list,!list.classList.contains('bed-summary-collapsed'));
 }
}
function toggleBedSummary(id){const b=state.beds.find(b=>b.id===id);if(!b?.visitId)return;const key=b.id+'|'+b.visitId;if(bedSummaryExpanded.has(key))bedSummaryExpanded.delete(key);else bedSummaryExpanded.add(key);renderBoard();}
let bedJumpHighlightTimer,bedJumpId='';
function paintBedJump(){
 for(const card of $$('#board > :is(.bed-card,.rb-card)'))card.classList.toggle('bed-jump-highlight',card.dataset.bed===bedJumpId);
}
function jumpBedStatus(id){
 if(!userCan('view')||work19Away)return;
 const card=$$('#board > :is(.bed-card,.rb-card)').find(x=>x.dataset.bed===id&&x.getClientRects().length);
 if(!card)return;
 bedJumpId=id;paintBedJump();
 card.tabIndex=-1;card.focus({preventScroll:true});
 card.scrollIntoView({block:'center',inline:'nearest',behavior:'instant'});
 clearTimeout(bedJumpHighlightTimer);
 bedJumpHighlightTimer=setTimeout(()=>{bedJumpId='';paintBedJump();},2600);
}
document.addEventListener('click',event=>{
 const button=event.target.closest?.('#bedStatusStrip [data-action="bed-status-jump"]');
 if(!button||event.button!==0)return;
 event.preventDefault();event.stopPropagation();jumpBedStatus(button.dataset.id);
},true);

// v1.9.111: focused body editing and shared, bounded therapy artwork.
let bodyPopupDraft=null,visualDraft=null,visualDraftEpoch=0,visualBusy=false;
function showBodyPopup(el){
 if(!userCan('edit'))throw Error('수정 권한이 필요합니다.');
 if(clientDirty||effInline)throw Error('작성 중인 내용을 먼저 저장하거나 취소하세요.');
 const b=el.dataset.entity==='queue'?null:state.beds.find(x=>x.id===el.dataset.id);
 const entity=b?'visit':'queue',id=b?.visitId||el.dataset.id,x=EF.entity(state,entity,id);
 if(!x||(entity==='queue'&&x.status!=='waiting'))throw Error('환자 상태가 변경되었습니다.');
 bodyPopupDraft={entity,id,bedId:b?.id,base:x.body||''};
 openModal('치료 부위 수정',`<form id="bodyPopupForm"><p>${esc(displayName(x.name))} · 차트 ${esc(displayChart(x.chart))}</p><label for="bodyEditValue">오늘 치료 부위</label><input id="bodyEditValue" name="body" maxlength="150" value="${esc(x.body||'')}" autocomplete="off" placeholder="예: 우측 어깨, 허리"><p class="small muted">저장하면 대기 또는 현재 방문과 미시작 치료에 적용됩니다. 진행·종료된 치료 기록은 유지됩니다.</p><p class="body-popup-error" role="alert"></p><div class="modal-footer"><button type="button" class="btn" data-action="close-modal">취소</button><button class="btn primary" type="submit">부위 저장</button></div></form>`,'body-popup');$('#bodyEditValue').focus();
}
function therapyVisualFor(item){const v=state?.therapies?.find(t=>t.id===(item.therapyId||item.id))?.visual||{};return {iconImage:safeTherapyImage(v.iconImage),backgroundImage:safeTherapyImage(v.backgroundImage),opacity:Math.min(.25,Math.max(0,Number(v.opacity)||0))};}
function safeTherapyImage(s){return typeof s==='string'&&s.length<=90000&&/^data:image\/(png|webp);base64,[A-Za-z0-9+/]+=*$/.test(s)?s:'';}
function therapySurface(t){const v=therapyVisualFor(t);return v.backgroundImage?`--therapy-art:url('${v.backgroundImage}');--therapy-art-opacity:${v.opacity};`:'';}
function showTherapyVisual(id){
 if(!canManageStaff())throw Error('관리자 권한이 필요합니다.');
 const t=state.therapies.find(t=>t.id===id);if(!t)throw Error('치료 항목이 없습니다.');
 visualDraft={...therapyVisualFor(t),id,revision:state.revision};visualDraftEpoch++;visualBusy=false;
 openModal(t.name+' · 아이콘과 배경',`<form id="therapyVisualForm"><p>모든 직원 화면에 적용되는 표시 설정입니다. 치료 기록과 상태색은 유지됩니다.</p><div class="visual-upload-grid"><section><label for="therapyIconFile">치료 아이콘</label><input id="therapyIconFile" type="file" accept="image/png,image/jpeg,image/webp" data-visual-upload="iconImage"><p class="small">권장 128×128px · 비율 유지, 전체 이미지 맞춤</p><button type="button" class="btn small" data-action="visual-reset" data-field="iconImage">기본 글자 아이콘</button></section><section><label for="therapyBackgroundFile">치료 카드 배경</label><input id="therapyBackgroundFile" type="file" accept="image/png,image/jpeg,image/webp" data-visual-upload="backgroundImage"><p class="small">권장 512×128px (4:1) · 다른 비율은 중앙 잘라 맞춤</p><button type="button" class="btn small" data-action="visual-reset" data-field="backgroundImage">배경 이미지 제거</button></section></div><label for="therapyArtOpacity">배경 농도 <output id="therapyArtPercent"></output></label><input id="therapyArtOpacity" type="range" min="0" max="25" step="1" value="${Math.round(visualDraft.opacity*100)}"><p class="small">0%는 숨김 · 글자·타이머·완료 표시는 투명해지지 않습니다. PNG/JPG/WebP 최대 5MB, 저장 전 자동 축소합니다.</p><div id="therapyArtPreview" class="therapy-art-preview"></div><p id="therapyArtError" role="alert"></p><div class="modal-footer"><button type="button" class="btn" data-action="close-modal">취소</button><button class="btn primary" id="therapyArtSave">설정 저장</button></div></form>`,'therapy-visual');paintVisualPreview();
}
function paintVisualPreview(){if(!visualDraft||!$('#therapyArtPreview'))return;const v=visualDraft;$('#therapyArtPercent').textContent=Math.round(v.opacity*100)+'%';$('#therapyArtPreview').style.setProperty('--therapy-art',v.backgroundImage?`url('${v.backgroundImage}')`:'none');$('#therapyArtPreview').style.setProperty('--therapy-art-opacity',v.opacity);$('#therapyArtPreview').innerHTML=`<span class="therapy-icon therapy-letter">${v.iconImage?`<img src="${esc(v.iconImage)}" alt="미리보기">`:'치'}</span><strong>치료명</strong><b>12:30</b><span>✓ 완료</span>`;}
async function readTherapyArtwork(file,key){
 if(!file||!['image/png','image/jpeg','image/webp'].includes(file.type)||file.size>5*1024*1024)throw Error('5MB 이하 PNG/JPG/WebP 이미지를 선택하세요.');
 const url=URL.createObjectURL(file),img=new Image();try{await new Promise((resolve,reject)=>{img.onload=resolve;img.onerror=()=>reject(Error('이미지를 읽을 수 없습니다.'));img.src=url;});if(img.naturalWidth*img.naturalHeight>24000000)throw Error('2400만 화소 이하 이미지를 사용하세요.');const c=document.createElement('canvas');c.width=key==='iconImage'?128:512;c.height=128;const ctx=c.getContext('2d'),scale=(key==='iconImage'?Math.min:Math.max)(c.width/img.naturalWidth,c.height/img.naturalHeight),w=img.naturalWidth*scale,h=img.naturalHeight*scale;ctx.drawImage(img,(c.width-w)/2,(c.height-h)/2,w,h);const data=c.toDataURL('image/webp',.78);if(!safeTherapyImage(data))throw Error('변환 용량이 큽니다. 더 단순한 이미지를 사용하세요.');return data;}finally{URL.revokeObjectURL(url);}
}
document.addEventListener('change',async e=>{const key=e.target.dataset?.visualUpload;if(!key||!visualDraft)return;const epoch=++visualDraftEpoch,draft=visualDraft;visualBusy=true;$('#therapyArtSave').disabled=true;try{const image=await readTherapyArtwork(e.target.files[0],key);if(epoch!==visualDraftEpoch||draft!==visualDraft||modalKind!=='therapy-visual')return;draft[key]=image;if(key==='backgroundImage'&&!draft.opacity)draft.opacity=.12;$('#therapyArtOpacity').value=Math.round(draft.opacity*100);$('#therapyArtError').textContent='';clientDirty=true;paintVisualPreview();}catch(err){if(epoch===visualDraftEpoch&&$('#therapyArtError'))$('#therapyArtError').textContent=err.message;}finally{if(epoch===visualDraftEpoch){visualBusy=false;if($('#therapyArtSave'))$('#therapyArtSave').disabled=false;}}});
document.addEventListener('input',e=>{if(e.target.id==='therapyArtOpacity'&&visualDraft){visualDraft.opacity=Number(e.target.value)/100;clientDirty=true;paintVisualPreview();}if(e.target.id==='bodyEditValue')clientDirty=true;});
async function submitVisualOrBody(f){
 if(f.id==='bodyPopupForm'){const d=bodyPopupDraft;if(!d)return true;try{await dispatch({type:'EFF_EDIT',entity:d.entity,id:d.id,bedId:d.bedId,base:{body:d.base},values:{body:f.elements.body.value}});clientDirty=false;closeModal();render();toast('치료 부위를 저장했습니다.');}catch(e){f.querySelector('.body-popup-error').textContent=e.message+(e.fieldConflict?' 현재 부위: '+e.fieldConflict.current+' · 내 입력은 유지됩니다. 취소 후 다시 열어 최신 값을 확인하세요.':'');}return true;}
 if(f.id==='therapyVisualForm'){if(visualBusy)throw Error('이미지 변환 중입니다.');const d=visualDraft,t=state.therapies.find(t=>t.id===d.id);if(!t)throw Error('치료 항목이 변경되었습니다.');await dispatch({type:'SAVE_THERAPY',therapyId:t.id,expectedRevision:d.revision,name:t.name,icon:t.icon,color:t.color,seconds:t.seconds,defaultMode:C.catalogMode(t),visual:{iconImage:d.iconImage,backgroundImage:d.backgroundImage,opacity:d.opacity}});clientDirty=false;showTherapies();render();toast('아이콘과 배경을 저장했습니다.');return true;}
 return false;
}

// v1.9.117: presentation and shortcuts reuse audited commands; no timer writes.
const FLOW_MEMO_TAGS=['예약 필요','접수 확인','전달 사항'];
let flowSyncView=null,flowSyncAt=0,flowSyncBusy=false,flowSyncPollAt=0,flowUndoOffer=null;
function flowMemoTools(){return `<div class="flow-memo-tools"><span>방문 업무 태그</span><div>${FLOW_MEMO_TAGS.map(label=>`<button class="btn small" type="button" data-action="flow-memo-preset" data-label="${label}">+ ${label}</button>`).join('')}</div><small>저장 후 베드에서 태그를 누르면 완료·다시 열기를 선택합니다. 메모와 변경 이력에 함께 보관됩니다.</small></div>`;}
function flowNoteTags(note){return FLOW_MEMO_TAGS.flatMap(label=>{const match=String(note||'').match(new RegExp('\\[( |x)\\] '+label+'(?=\\n|$)'));return match?[{label,done:match[1]==='x'}]:[];});}
function flowMemoTagsHTML(b){return `<div class="flow-memo-tags">${flowNoteTags(b.note).map(t=>`<button type="button" class="flow-task-tag ${t.done?'is-done':''}" data-action="flow-memo-toggle" data-id="${esc(b.id)}" data-visit="${esc(b.visitId)}" data-label="${t.label}" data-before="${t.done?'x':' '}" aria-pressed="${t.done}" ${userCan('edit')?'':'disabled'}>${t.done?'✓':'○'} ${workPrefs.privacy?'업무 메모':t.label}</button>`).join('')}</div>`;}
function flowWaitPresentation(q,at=now(),threshold=state.settings.waitWarningMinutes||20){const minutes=Math.max(0,Math.floor((at-q.createdAt)/60000)),away=q.away?Math.max(0,Math.floor((at-q.away.since)/60000)):0;const delayed=minutes>=threshold;return {color:q.away?'grey':delayed?'red':minutes>=Math.ceil(threshold*.75)?'amber':'grey',text:(q.automatic?'내원 확인 · ':'')+minutes+'분 경과'+(q.away?' · 자리비움 '+away+'분':delayed?' · 대기 확인':minutes>=Math.ceil(threshold*.75)?' · 지연 임박':' 대기')+(q.lastCalledAt&&!q.away?' · 호출 후 '+Math.max(0,Math.floor((at-q.lastCalledAt)/60000))+'분':'')};}
function prepareModalFooter(){
 const body=$('#modalBody');if(!body||modalKind==='login')return;
 // Move existing controls, never clone form buttons or their handlers.
 const footers=[...body.querySelectorAll('.modal-footer')];
 if(footers.length===1){const footer=footers[0];footer.classList.add('flow-sticky-footer');footer.parentElement.append(footer);}
 else if(!footers.length){const forms=[...body.querySelectorAll('form')];if(forms.length===1){const form=forms[0],buttons=[...form.querySelectorAll('button[type=submit]')];if(buttons.length===1){const button=buttons[0];if(!button.closest('details,[hidden]')){const footer=document.createElement('div');footer.className='modal-footer flow-sticky-footer';const cancel=document.createElement('button');cancel.type='button';cancel.className='btn';cancel.dataset.action='close-modal';cancel.textContent='닫기';footer.append(cancel,button);form.append(footer);}}}}
}
function offerRecentUndo(command){
 const u=NEXT.undoStatus(state,nextActor(),now());let action='',id='',label='';
 if(u.ok){action='next-undo';id=u.record.id;label='실행 취소';}
 else if(command.type==='PERFORM_CHECK'||command.type==='MARK_PERFORMED'){action='undo-check';id=command.sessionId;label='체크 정정';}
 else if(command.type==='DELETE_QUEUE'&&canManageStaff()){const d=(state.deletionArchive||[]).filter(x=>!x.restoredAt&&x.type==='DELETE_QUEUE').at(-1);if(d){action='trash-restore';id=d.id;label='삭제 복원';}}
 if(!action){flowUndoOffer=null;$('#flowUndoBar')?.remove();return;}
 flowUndoOffer={action,id,label,until:Date.now()+30000};paintFlowUndo();
}
function paintFlowUndo(){if(!flowUndoOffer||Date.now()>flowUndoOffer.until||!userCan('edit')){$('#flowUndoBar')?.remove();flowUndoOffer=null;return;}let bar=$('#flowUndoBar');if(!bar){bar=document.createElement('div');bar.id='flowUndoBar';bar.setAttribute('role','status');document.body.append(bar);}const o=flowUndoOffer;const signature=o.action+o.id;if(bar.dataset.signature!==signature){bar.innerHTML=`<span>변경 사항을 저장했습니다</span><button type="button" class="btn small" data-action="flow-recent-undo">${o.label}</button><button type="button" class="btn small" data-action="flow-dismiss-undo" aria-label="알림 닫기">×</button>`;bar.dataset.signature=signature;}}
function clearRefinementSession(){flowSyncView=null;flowSyncAt=0;flowSyncPollAt=0;flowUndoOffer=null;$('#flowUndoBar')?.remove();$('#flowSaveBadge')?.remove();}
function paintFlowRefinements(){
 paintFlowUndo();paintFlowSaveBadge();void pollFlowSync();
 for(const card of $$('#board > .bed-card')){const b=state.beds.find(x=>x.id===card.dataset.bed);if(!b)continue;const v=state.visits.find(x=>x.id===b.visitId),color=bedStatus(b)[0];card.dataset.flowState=v?.away?'away':color;const badge=card.querySelector('[data-bed-status]');if(v?.away&&badge){badge.textContent='자리 비움';badge.className='pill grey';}}
 for(const button of $$('#board [data-action="reference-treatment"],#board .manual-check-target,#board .therapy-row')){
 const id=button.dataset.id||button.querySelector('[data-id]')?.dataset.id,t=state.sessions.find(x=>x.id===id);if(!t)continue;
 const check=C.trackingMode(t)==='check',done=check?C.checked(t):t.status==='completed';button.dataset.flowTreatment=done?'done':t.status;
 if(check){if(button.tagName==='BUTTON')button.setAttribute('aria-pressed',String(done));continue;}
 let bar=button.querySelector('.flow-timer-progress');if(!bar){bar=document.createElement('span');bar.className='flow-timer-progress';bar.setAttribute('aria-hidden','true');button.append(bar);}
 const percent=Math.max(0,Math.min(100,100-C.remaining(t,now())/Math.max(1,t.plannedSec*1000)*100));bar.style.setProperty('--progress',percent+'%');button.classList.toggle('flow-near',C.nearEnd(state,t,now()));
 }
}
async function pollFlowSync(force=false){
 if(flowSyncBusy||IS_TRAINING||!currentUser||currentUser.role!=='owner'||!['local-secure','cloud'].includes(config.mode)||document.hidden||!force&&Date.now()-flowSyncPollAt<60000)return;
 const epoch=sessionEpoch;flowSyncBusy=true;flowSyncPollAt=Date.now();try{const data=await api(config.mode==='local-secure'?'/api/cloud-sync/status':'/api/sync/status');if(epoch!==sessionEpoch)return;flowSyncView=data;flowSyncAt=Date.now();}catch(e){if(epoch===sessionEpoch){flowSyncView=null;flowSyncAt=0;}}finally{flowSyncBusy=false;}paintFlowSaveBadge();
}
function flowSaveLabel(){
 if(storageFailure)return '저장 실패';if(busy)return '저장 중';if(IS_TRAINING)return '연습 화면';if(config.mode==='local')return '이 기기에 저장';if(!online||!lastSync||Date.now()-lastSync>15000)return '연결 확인';
 if(config.mode==='local-secure'&&flowSyncView&&Date.now()-flowSyncAt<90000){const s=flowSyncView;if(s.lastError||s.paused)return '서버 저장 · 전송 확인';if(s.busy)return '서버 저장 · 전송 중';if(s.configured&&Number(s.pendingChanges)>0)return '서버 저장 · 전송 대기';if(s.configured&&Number(s.localRevision)===state.revision)return '서버 저장 · 동기화됨';}
 return lastConfirmedWrite?'서버 저장됨':'서버 연결됨';
}
function paintFlowSaveBadge(){const host=$('#workStatusSurface .work-status-top');if(!host||authenticatedMode()&&!currentUser)return;let button=$('#flowSaveBadge');if(!button){button=document.createElement('button');button.id='flowSaveBadge';button.type='button';button.className='btn small';button.dataset.action='flow-save-detail';button.setAttribute('aria-live','polite');host.append(button);}const label=flowSaveLabel();if(button.textContent!==label)button.textContent=label;button.dataset.error=String(!!storageFailure||!online);button.title='저장 · 클라우드 전송 상태 확인';}
async function showFlowSaveDetail(){
 const epoch=sessionEpoch;await pollFlowSync(true);if(epoch!==sessionEpoch)return;const s=flowSyncView,local=config.mode==='local-secure';
 openModal('저장 · 동기화 상태',`<div class="flow-save-summary"><strong>${esc(flowSaveLabel())}</strong><p>마지막 서버 응답: ${lastSync?esc(E.timestamp(lastSync)):'확인 전'}</p><p>이 화면의 마지막 저장 성공: ${lastConfirmedWrite?esc(E.timestamp(lastConfirmedWrite)):'아직 없음'}</p>${storageFailure?`<p role="alert">${esc(storageFailure)}</p>`:''}</div><h3>클라우드 전송</h3>${s?`<p>${local?(s.configured?'연결 설정됨':'연결 전'):(s.active?'내부망 자료 수신 중':'내부망 미연결')}</p><p>마지막 ${local?'전송':'수신'}: ${(s.lastSuccess||s.lastSeen)?esc(E.timestamp(s.lastSuccess||s.lastSeen)):'이력 없음'}</p><p>미전송 변경: ${local?(Number.isFinite(s.pendingChanges)?s.pendingChanges+'건':'확인 불가'):'내부망 서버에서 확인'}</p>${s.lastError?'<p role="alert">'+esc(s.lastError)+'</p>':''}<small>상태 확인: ${esc(E.timestamp(flowSyncAt))} · 최대 1분 간격</small>`:'<p>전송 상태를 확인할 수 없습니다. 관리자 계정과 서버 연결을 확인하세요.</p>'}<p class="small">서버 저장과 클라우드 전송은 별도입니다. 클라우드 수신 화면에서는 내부망의 미전송 건수를 알 수 없습니다.</p><div class="modal-footer"><button class="btn" data-action="close-modal">닫기</button><button class="btn primary" data-action="flow-save-detail">다시 확인</button><a class="btn" href="${local?'/cloud-sync.html':'/sync-manage'}" target="_blank" rel="noopener">동기화 설정</a></div>`,'flow-save-detail');
}
async function refinementAction(a,el){
 if(a==='flow-save-detail'){await showFlowSaveDetail();return true;}
 if(a==='flow-dismiss-undo'){flowUndoOffer=null;paintFlowUndo();return true;}
 if(a==='flow-recent-undo'){const o=flowUndoOffer;if(!o||Date.now()>o.until)throw Error('알림이 만료되었습니다. 메뉴에서 정정·복원을 선택하세요.');if(o.action==='next-undo'){const u=NEXT.undoStatus(state,nextActor(),now());if(!u.ok||u.record.id!==o.id)throw Error('대상이 변경되었습니다. 직전 작업을 다시 확인하세요.');showNextUndo();}else if(o.action==='undo-check')showUndoCheck(o.id);else showRestore(o.id);return true;}
 if(a==='flow-memo-preset'){const input=$('#referenceVisitNote'),label=el.dataset.label;if(!input||!FLOW_MEMO_TAGS.includes(label)||!userCan('edit'))return true;if(flowNoteTags(input.value).some(t=>t.label===label))return true;const text=input.value+(input.value&&!input.value.endsWith('\n')?'\n':'')+'[ ] '+label;if(text.length>500)throw Error('방문 메모는 태그를 포함해 500자 이내로 입력하세요.');input.value=text;input.dispatchEvent(new Event('input',{bubbles:true}));input.focus();return true;}
 if(a==='flow-memo-toggle'){
 if(!userCan('edit'))throw Error('수정 권한이 필요합니다.');const b=state.beds.find(x=>x.id===el.dataset.id&&x.visitId===el.dataset.visit);if(!b)throw Error('방문이 변경되었습니다.');const v=state.visits.find(x=>x.id===b.visitId),p=state.patients.find(x=>x.id===b.patientId),label=el.dataset.label,t=flowNoteTags(b.note).find(x=>x.label===label);if(!t||String(t.done?'x':' ')!==el.dataset.before)throw Error('태그가 변경되었습니다. 최신 상태를 확인하세요.');
 const visitNote=String(b.note||'').replace(new RegExp('\\['+(t.done?'x':' ')+'\\] '+label+'(?=\\n|$)'), '['+(t.done?' ':'x')+'] '+label);
 await dispatch({type:'EFF_NOTES',bedId:b.id,patientId:p.id,visitId:v.id,expectedRevision:state.revision,expectedPatientMemo:p.clinicalMemo||'',expectedVisitNote:b.note||'',patientMemo:p.clinicalMemo||'',visitNote});toast(t.done?'업무를 다시 열었습니다.':'업무를 완료했습니다.');return true;
 }
 return false;
}
