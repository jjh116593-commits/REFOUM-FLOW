// v1.9.25 UI shares existing server commands, identity, timers and privacy rules.
const NEXT=PTWorkNext;
// Legacy mode retired; retained false flag for shared call guards.
let nextReceptionMode=false;
let nextTagDay='';
let nextTaskScope='all',nextTaskKind='all',nextTaskAgeSort=false,nextLastPaint=0;
function nextActor(){return IS_TRAINING?'training-staff':authenticatedMode()?currentUser?.id||'':myStaff()?'local:'+myStaff().id:'local';}
function nextNear(t,at=now()){return NEXT.near(state,t,at);}
function nextTagsHTML(p,bedId,compact=false){const tags=NEXT.activeTags(p,now());return `<button class="next-tag-button ${tags.length?'has-tags':''}" data-action="next-tags" data-id="${esc(p.id)}" data-bed="${esc(bedId||'')}" title="${esc(tags.length?tags.map(t=>t.label).join(' · '):'고정 주의 태그 추가')}" aria-label="고정 주의 태그 ${tags.length}개">${tags.length?tags.slice(0,compact?2:3).map(t=>`<span>⚠ ${t.date?'오늘 · ':''}${esc(t.label)}</span>`).join('')+(tags.length>(compact?2:3)?' +'+(tags.length-(compact?2:3)):''):'⚠ 주의 태그'}</button>`;}
function decorateNextBeds(){
 for(const card of $$('#board > .bed-card')){card.querySelector('.next-tag-button')?.remove();const b=state.beds.find(x=>x.id===card.dataset.bed),p=state.patients.find(x=>x.id===b?.patientId);if(!p)continue;const slot=card.querySelector('.reference-patient-meta')||card.querySelector('.patient-name')||card.querySelector('.bed-top');if(slot)slot.insertAdjacentHTML('beforeend',nextTagsHTML(p,b.id,true));}
}
function decorateNextPanel(){const b=state.beds.find(x=>x.id===selected),p=state.patients.find(x=>x.id===b?.patientId),slot=$('#detailPanel .panel-body');if(!slot||!p)return;slot.querySelector('.next-panel-tools')?.remove();slot.insertAdjacentHTML('afterbegin',`<div class="next-panel-tools">${nextTagsHTML(p,b.id)}<button class="btn small" data-action="transfer" data-id="${esc(b.id)}">베드 이동</button></div>`);}
function paintNext(){
 if(!booted)return;const tagDay=C.day(now());if(nextTagDay!==tagDay){nextTagDay=tagDay;decorateNextBeds();}paintEquipment();if(typeof paintFlow==='function')paintFlow();if(typeof paintWorkNav==='function')paintWorkNav();if(typeof frontdeskMode!=='undefined'&&frontdeskMode){paintFrontdesk();return;}const allowed=!authenticatedMode()||currentUser&&userCan('view');
 if(!allowed){$('#nextReceptionSurface')?.remove();document.body.classList.remove('next-reception-mode');return;}

 const tasks=NEXT.tasks(state,now());if($('#nextTaskCount'))$('#nextTaskCount').textContent=tasks.length;
 const near=state.sessions.filter(t=>state.beds.some(b=>b.visitId===t.visitId)&&nextNear(t)).sort((a,b)=>a.deadlineAt-b.deadlineAt);
 const strip=$('#nextNearStrip');if(strip){strip.hidden=!near.length;strip.innerHTML=near.length?`<strong>곧 종료</strong>${near.map(t=>`<button class="btn small" data-action="select-bed" data-id="${esc(t.bedId)}">${esc(bedTitle(state.beds.find(b=>b.id===t.bedId)||{number:t.bedNumber}))} · ${esc(t.label)} <b>${fmt(C.remaining(t,now()))}</b></button>`).join('')}`:'';}
 if(modalKind==='next-tasks')paintNextTasks();
 for(const el of $$('[data-action="next-undo"]'))el.disabled=!userCan('edit')||!NEXT.undoStatus(state,nextActor(),now()).ok;
}
function nextTaskRows(){let list=NEXT.tasks(state,now(),nextTaskScope==='mine'?deviceRouteForTasks():{scope:'all'});if(nextTaskKind!=='all')list=list.filter(x=>x.kind===nextTaskKind);if(nextTaskAgeSort)list.sort((a,b)=>(a.at??Infinity)-(b.at??Infinity)||a.priority-b.priority);return list;}
function deviceRouteForTasks(){return {scope:'mine',staffId:myStaff()?.id||'no-assignment',includeUnassigned:workPrefs.includeUnassigned};}
function paintNextTasks(){const el=$('#nextTaskRows');if(!el)return;const list=nextTaskRows();el.innerHTML=list.map(t=>{const b=state.beds.find(b=>b.id===t.bedId),p=state.patients.find(p=>p.id===b?.patientId);return `<article class="next-task"><div><strong>${t.bedNumber?esc(bedTitle(b||{number:t.bedNumber}))+' · ':''}${esc(t.title)}</strong><p>${esc(displayName(p?.name||t.name||''))}${t.automatic?' · 예약 자동 대기 · 내원 확인 필요':''} · ${t.at?Math.max(0,Math.floor((now()-t.at)/60000))+'분 경과':'경과 시간 미기록'} · ${esc(C.staffName(state,t.staffId)||'미배정')}</p></div><button class="btn small" data-action="next-task-open" data-kind="${esc(t.kind)}" data-id="${esc(t.bedId||t.queueId||'')}">확인하기</button></article>`;}).join('')||'<p class="no-data">이 조건에 해당하는 업무가 없습니다.</p>';if($('#nextTaskTotal'))$('#nextTaskTotal').textContent=list.length;}
function showNextTasks(){
 openModal('치료실 업무 목록',`<p>현재 기록에서 자동으로 모읍니다. 확인하기는 대상 화면을 열며 치료를 자동 시작·종료하지 않습니다.</p><div class="next-task-filters"><label>담당<select id="nextTaskScope"><option value="all">전체</option><option value="mine" ${nextTaskScope==='mine'?'selected':''}>내 담당 + 수신 설정의 미배정</option></select></label><label>업무<select id="nextTaskKind"><option value="all">전체</option>${[['call','호출 응답'],['wait','장시간 대기'],['estimate','예상 종료 초과'],['alert','종료 확인'],['queue','대기 배정'],['ready','미시작·미체크'],['paused','일시정지'],['discharge','퇴실 확인'],['clean','정리 확인']].map(([v,l])=>`<option value="${v}" ${nextTaskKind===v?'selected':''}>${l}</option>`).join('')}</select></label><label>정렬<select id="nextTaskSort"><option value="priority">업무 우선 · 오래된 순</option><option value="age" ${nextTaskAgeSort?'selected':''}>오래된 순</option></select></label></div><p><strong id="nextTaskTotal">0</strong>건 · 실시간 갱신</p><div id="nextTaskRows" class="next-task-list"></div>`,'next-tasks');paintNextTasks();
}
function showNextTags(id){const p=state.patients.find(x=>x.id===id);if(!p)return;const editable=userCan('edit'),tags=NEXT.activeTags(p,now());openModal('환자 주의사항',`<form id="nextTagsForm" data-patient="${esc(p.id)}" data-revision="${state.revision}"><h3>${esc(displayName(p.name))}</h3><div class="field"><label for="nextTagScope">적용 기간</label><select id="nextTagScope"><option value="permanent">계속 유지 · 다음 방문에도 표시</option value="today">오늘만 · 날짜가 바뀌면 표시 해제</option></select></div><label for="nextTagInput">주의사항 · 한 줄에 하나씩, 기간별 최대 8개</label><textarea id="nextTagInput" rows="4" maxlength="247" ${editable?'':'readonly'}>${esc(tags.filter(t=>!t.date).map(t=>t.label).join('\n'))}</textarea>${editable?`<div class="chips">${['온열 민감','청력 저하','이동 보조 필요','체위 변경 도움','낙상 주의'].map(t=>`<button type="button" class="chip" data-action="next-tag-preset" data-value="${esc(t)}">${esc(t)}</button>`).join('')}</div><p class="small">선택한 기간의 주의사항만 저장합니다. 해제한 내용과 지난 날짜 기록은 이력으로 보존합니다.</p><button class="btn primary full">주의사항 저장</button>`:''}<details><summary>최근 주의사항 이력</summary>${(p.attentionTags||[]).slice(-20).reverse().map(t=>`<p>${esc(t.label)} · ${t.date?esc(t.date)+' 당일':'계속 유지'} · ${t.closedAt?'해제':'등록 '+esc(E.timestamp(t.at))}</p>`).join('')||'<p>기록 없음</p>'}</details></form>`,'next-tags');}

function showNextUndo(){const u=NEXT.undoStatus(state,nextActor(),now());openModal('직전 작업 되돌리기',`<p>${u.record?'<strong>'+esc(u.record.label)+'</strong> · '+esc(E.timestamp(u.record.at)):esc(u.reason)}</p>${u.ok?`<p>${esc(careChange(u.record))}</p><div class="notice amber">본인의 직전 작업을 이전 상태로 복구합니다. 대상이 이후 변경되거나 10분이 지나면 실행되지 않습니다. 실제 환자·베드·장비 상태를 먼저 확인하세요.</div><button class="btn primary full" data-action="next-undo-confirm" data-id="${esc(u.record.id)}" data-revision="${state.revision}">이 작업 되돌리기</button>`:u.record?'<div class="notice amber">'+esc(u.reason)+'</div>':''}<p class="small">대상: 입실·대기 등록, 미시작 치료 추가·묶음, 베드 이동, 부위·메모·주의 태그, 베드 준비 상태. 치료 시작·시행 확인·중도종료·삭제·퇴실은 기존 정정 절차를 사용합니다.</p>`,'next-undo');}

async function nextAction(a,el){
 if(await equipmentAction(a,el))return true;
 if(a==='next-tasks'){showNextTasks();return true;}
 if(a==='next-task-open'){const kind=el.dataset.kind;closeModal();if(['queue','wait'].includes(kind))showFlowAdmission(el.dataset.id);else if(kind==='call')showFlowCalls();else if(kind==='estimate')showFlowEstimates(el.dataset.id);else if(kind==='alert'){if(el.dataset.id)selectBed(el.dataset.id);alarmViewAll=true;renderAlarm();if(!$('#alarmModal').open)$('#alarmModal').showModal();}else if(el.dataset.id)selectBed(el.dataset.id);return true;}
 if(a==='next-tags'){showNextTags(el.dataset.id);return true;}
 if(a==='next-tag-preset'){const input=$('#nextTagInput'),tags=input.value.split('\n').map(x=>x.trim()).filter(Boolean);if(!tags.includes(el.dataset.value)){if(tags.length>=8)throw Error('태그는 최대 8개입니다.');tags.push(el.dataset.value);input.value=tags.join('\n');input.dispatchEvent(new Event('input',{bubbles:true}));}return true;}
 if(a==='next-undo'){showNextUndo();return true;}
 if(a==='next-undo-confirm'){await dispatch({type:'UNDO_LAST',undoId:el.dataset.id,expectedRevision:Number(el.dataset.revision)});closeModal();renderPanel(true);toast('직전 작업을 되돌렸습니다. 복구 이력은 보존됩니다.');return true;}
 if(a==='next-near-settings'){openModal('종료 임박 표시 기준',`<form id="nextNearForm" data-revision="${state.revision}"><p>소리 없이 타이머와 곧 종료 목록을 강조합니다.</p><label>기준 시간 (분)<input id="nextNearMinutes" type="number" min="0" max="15" step="1" value="${NEXT.threshold(state)}" ${canManageStaff()?'':'disabled'}></label><p>0분: 표시 끄기 · 1~15분 · 모든 직원 화면에 공유됩니다.</p>${canManageStaff()?'<button class="btn primary full">저장</button>':'<p>관리자가 변경할 수 있습니다.</p>'}</form>`,'next-near-settings');return true;}
 return false;
}
async function nextSubmit(f){if(f.id==='equipmentCountsForm'){const counts={};for(const kind of Object.keys(NEXT.EQUIPMENT))counts[kind]=Number(f.elements[kind].value);await dispatch({type:'SET_EQUIPMENT_COUNTS',counts,expectedRevision:Number(f.dataset.revision)});closeModal();paintEquipment();return true;}if(f.id==='nextTagsForm'){await dispatch({type:$('#nextTagScope').value==='today'?'SET_TODAY_TAGS':'SET_PATIENT_TAGS',patientId:f.dataset.patient,expectedRevision:Number(f.dataset.revision),tags:$('#nextTagInput').value.split('\n').map(x=>x.trim()).filter(Boolean)});closeModal();renderBoard();renderPanel(true);toast('주의사항을 저장했습니다.');return true;}if(f.id==='nextNearForm'){await dispatch({type:'SET_CLINIC',name:state.settings.clinicName,nearEndMinutes:Number($('#nextNearMinutes').value),expectedRevision:Number(f.dataset.revision)});closeModal();paintNext();toast('종료 임박 기준을 저장했습니다.');return true;}return false;}
document.addEventListener('change',e=>{if(e.target.id==='nextTaskScope')nextTaskScope=e.target.value;else if(e.target.id==='nextTaskKind')nextTaskKind=e.target.value;else if(e.target.id==='nextTaskSort')nextTaskAgeSort=e.target.value==='age';else return;paintNextTasks();});

document.addEventListener('change',e=>{if(e.target.id!=='nextTagScope')return;const p=state.patients.find(p=>p.id===$('#nextTagsForm')?.dataset.patient);$('#nextTagInput').value=NEXT.activeTags(p,now()).filter(t=>e.target.value==='today'?!!t.date:!t.date).map(t=>t.label).join('\n');});
let equipmentDrag=null,equipmentPaintKey='';
function equipmentBadge(u){const name=NEXT.EQUIPMENT[u.kind]+' '+u.number;return `<button type="button" class="equipment-badge" data-action="equipment-place" data-equipment="${esc(u.id)}" draggable="${userCan('edit')}" title="${esc(name)} · 드래그로 이동${u.bedId?' · 우클릭으로 대기공간 반환':''}" aria-label="${esc(name)} ${u.bedId?'사용 중':'대기'} · 눌러 위치 변경"><span>${icon(u.kind)}</span><b>${esc(name)}</b></button>`;}
function placeEquipmentDock(){
 const dock=$('#equipmentDock'),waiting=$('#waitingDock');
 if(!dock||!waiting)return;
 if(waiting.closest('.stdChat')){
  const side=$('#sidePanelList');if(side&&dock.parentElement!==side)side.prepend(dock);
 }else if(waiting.nextElementSibling!==dock)waiting.after(dock);
}
function paintEquipment(force=false){
 const waiting=$('#waitingDock');
 if(!waiting||!booted)return;
 if(!userCan('view')||frontdeskMode){$('#equipmentDock')?.remove();equipmentPaintKey='';return;}
 const units=state.equipmentUnits||[],stopped=units.filter(u=>NEXT.blocked(state,u));
 const idle=units.filter(u=>!u.bedId&&!NEXT.blocked(state,u));
 const canUndo=NEXT.undoStatus(state,nextActor(),now()).ok;
 const signature=JSON.stringify([units,stopped,canManageStaff(),userCan('edit'),canUndo,workPrefs.equipmentCollapsed===true]);
 let dock=$('#equipmentDock');
 if(!dock){dock=document.createElement('section');dock.id='equipmentDock';dock.className='equipment-dock';waiting.after(dock);force=true;}
 placeEquipmentDock();
 if(force||equipmentPaintKey!==signature){
  equipmentPaintKey=signature;
  const expanded=workPrefs.equipmentCollapsed!==true;
  const focused=document.activeElement?.dataset.action==='equipment-toggle';
  dock.innerHTML=`<div class="equipment-heading"><button type="button" class="equipment-toggle" data-action="equipment-toggle" aria-controls="equipmentDockDetails" aria-expanded="${expanded}"><strong>치료기기 대기공간</strong><span aria-hidden="true">${expanded?'▴':'▾'}</span></button>
<small class="equipment-count">대기 ${idle.length} / 전체 ${units.length}</small></div>
   <div id="equipmentDockDetails" ${expanded?'':'hidden'}><div class="equipment-content"><div class="equipment-idle" title="드래그로 배치 · 우클릭으로 반환 · 터치로 이동" data-equipment-dock="true">
    ${idle.map(equipmentBadge).join('')||'<span class="small">'+(units.length?'배치 가능한 대기 기기가 없습니다.':'기기 대수를 설정하면 이곳에 표시됩니다.')+'</span>'}</div>
    <aside class="equipment-utilities" aria-label="사용 중지 기기와 점검"><p class="equipment-help"><span class="pointer-help">드래그로 배치 · 우클릭으로 반환</span><span class="touch-help">기기를 눌러 이동</span></p><div class="care-stopped" ${stopped.length?"":"hidden"}><small>사용 중지 ${stopped.length}대</small> ${stopped.map(equipmentBadge).join('')}</div>
    ${canManageStaff()?'<button class="btn small" data-action="equipment-settings">기기 대수 설정</button>':''}<button type="button" class="btn small" data-action="care-hub" aria-label="기기 대기 · 점검 · 오늘 치료">점검 및 치료 기록</button><button class="btn small" data-action="next-undo" ${canUndo?'':'disabled'}>실행 취소</button></aside></div>
   </div>`;
  if(focused)dock.querySelector('[data-action="equipment-toggle"]').focus({preventScroll:true});
 }
 for(const card of $$('#board > :is(.bed-card,.rb-card)')){
  const rows=units.filter(u=>u.bedId===card.dataset.bed),key=JSON.stringify([rows,userCan('edit')]);
  let slot=card.querySelector('.equipment-bed');
  if(!slot&&rows.length){slot=document.createElement('div');slot.className='equipment-bed';card.append(slot);}
  if(!slot)continue;
  if(slot.dataset.key!==key){slot.innerHTML=rows.map(equipmentBadge).join('');slot.dataset.key=key;}
  slot.hidden=!rows.length;
 }
}
async function moveEquipment(id,bedId,fromBedId,revision){await dispatch({type:'MOVE_EQUIPMENT',equipmentId:id,bedId,fromBedId,expectedRevision:revision});paintEquipment(true);}
async function equipmentAction(a,el){
 if(a==='equipment-toggle'){
  workPrefs.equipmentCollapsed=!workPrefs.equipmentCollapsed;
  persistWorkPrefs();paintEquipment();return true;
 }
 if(a==='equipment-settings'){if(!canManageStaff())throw Error('관리자만 기기 대수를 변경할 수 있습니다.');openModal('치료기기 대수 설정',`<form id="equipmentCountsForm" data-revision="${state.revision}"><p>기기 한 대가 배지 하나입니다. 같은 배지를 여러 베드에서 동시에 사용할 수 없습니다.</p>${Object.entries(NEXT.EQUIPMENT).map(([k,n])=>`<div class="field"><label>${esc(n)}<input name="${k}" type="number" min="0" max="30" step="1" required value="${(state.equipmentUnits||[]).filter(u=>u.kind===k).length}"></label></div>`).join('')}<p class="small">0대: 사용 안 함. 사용 중인 기기는 반환 후 대수를 줄이세요. 배지는 물리적 위치를 표시하며 치료 체크·타이머를 자동 변경하지 않습니다.</p><button class="btn primary full">저장</button></form>`,'equipment-settings');return true;}
 if(a==='equipment-place'){if(!userCan('edit'))throw Error('수정 권한이 필요합니다.');const u=(state.equipmentUnits||[]).find(u=>u.id===el.dataset.equipment);if(!u)return true;openModal(NEXT.EQUIPMENT[u.kind]+' '+u.number+' · 이동',`<p>현재: ${u.bedId?esc(bedTitle(state.beds.find(b=>b.id===u.bedId))):'대기공간'}</p><div class="equipment-targets">${[{id:'',label:'대기공간'},...sortedMenuBeds(state.beds).filter(b=>b.visitId).map(b=>({id:b.id,label:bedTitle(b)}))].map(b=>`<button class="btn" data-action="equipment-move" data-equipment="${esc(u.id)}" data-bed="${esc(b.id)}" data-from="${esc(u.bedId||'')}" data-revision="${state.revision}" ${(u.bedId||'')===b.id?'disabled':''}>${esc(b.label)}</button>`).join('')}</div>`,'equipment-place');return true;}
 if(a==='equipment-move'){await moveEquipment(el.dataset.equipment,el.dataset.bed||null,el.dataset.from||null,Number(el.dataset.revision));closeModal();return true;}
 return false;
}
document.addEventListener('dragstart',e=>{const el=e.target.closest('[data-equipment]');if(!el)return;if(!userCan('edit')){e.preventDefault();return;}const u=(state.equipmentUnits||[]).find(u=>u.id===el.dataset.equipment);if(!u)return;equipmentDrag={id:u.id,from:u.bedId,revision:state.revision};e.stopPropagation();e.dataTransfer.effectAllowed='move';e.dataTransfer.setData('text/plain','REFOUM-EQUIPMENT:'+u.id);},true);
document.addEventListener('dragover',e=>{if(!equipmentDrag)return;const target=e.target.closest('[data-equipment-dock],:is(.bed-card,.rb-card)[data-bed]');if(!target)return;e.preventDefault();e.stopPropagation();e.dataTransfer.dropEffect='move';});
document.addEventListener('drop',e=>{if(!equipmentDrag)return;const d=equipmentDrag;equipmentDrag=null;const target=e.target.closest('[data-equipment-dock],:is(.bed-card,.rb-card)[data-bed]');if(!target)return;e.preventDefault();e.stopPropagation();void moveEquipment(d.id,target.dataset.bed||null,d.from,d.revision).catch(e=>toast(e.message,true));},true);
document.addEventListener('dragend',()=>{equipmentDrag=null;});
document.addEventListener('contextmenu',e=>{const el=e.target.closest('[data-equipment]');if(!el||!el.closest('.bed-card,.rb-card'))return;e.preventDefault();if(!userCan('edit'))return;const u=(state.equipmentUnits||[]).find(u=>u.id===el.dataset.equipment);if(u?.bedId)void moveEquipment(u.id,null,u.bedId,state.revision).catch(e=>toast(e.message,true));});
