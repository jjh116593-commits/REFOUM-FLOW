// REFOUM_WORKFLOW_FIX19
let work19Draft=null,work19Pin=null,work19Away=false,work19Fault=null,work19ReturnFocus=null;
const work19Names={ADMIT:'입실',QUEUE_ADD:'대기 등록',QUEUE_CANCEL:'대기 취소',RESTORE_CANCELLED_QUEUE:'대기 복구',ADD_SESSION:'치료 추가',REMOVE_SESSION:'치료 삭제',CHANGE_PENDING_ORDER:'처방 변경',MARK_DONE:'시행 확인',STOP:'중도 종료',CHECK:'시행 확인',CHECK_COMPLETE:'시행 확인',DISCHARGE:'퇴실',SWAP_ACTIVE_BEDS:'베드 맞교환',SET_ACTUAL_CHECK_TIME:'시행 시각 기록',BODY:'치료 부위 수정',START:'치료 시작',TRANSFER_VISIT:'베드 이동'};
function work19Button(action,label,id=''){return `<button class="btn small" type="button" data-action="work19-${action}" data-id="${esc(id)}">${label}</button>`;}
function work19Actor(){return currentUser?.id||(IS_TRAINING?'training-staff':'local');}
function work19Clear(){
 work19Draft=null;work19Pin=null;work19Away=false;work19Fault=null;work19ReturnFocus=null;
 $('#work19Pin')?.remove();$('#work19Away')?.remove();document.body.classList.remove('work19-locked');
}
function work19Eta(visitId){
 const v=state.visits.find(x=>x.id===visitId);
 if(!v||v.dischargedAt)return '퇴실 완료';
 if(v.away)return '자리 비움 · 복귀 확인 필요';
 if(authenticatedMode()&&(!online||Date.now()-lastSync>20000))return '연결 지연 · 마지막 상태 확인 필요';
 const e=FLOW.treatmentFinish(state.sessions.filter(t=>t.visitId===visitId),now());
 if(e.kind==='estimated')return (fix34Simple()?'':flowTime(e.at)+' · ')+'약 '+Math.ceil(e.remainingMs/60000)+'분 남음';
 if(e.kind==='overdue')return fix34Simple()?'예정시간 경과':e.reason+' ('+flowTime(e.at)+')';
 if(e.kind==='planned')return '미시작 · 설정 '+Math.ceil(e.remainingMs/60000)+'분';
 return e.reason;
}
function work19EtaMarkup(visitId){
 return visitId?`<p class="bed-finish">${fix34Simple()?'':'<span>치료 종료 예정</span>'}<strong data-work19-eta="${esc(visitId)}">${esc(work19Eta(visitId))}</strong></p>`:'';
}
function paintGlassBedEta(){
 const panel=$('#flowGlassEta');
 if(!panel)return;
 const visible=document.documentElement.classList.contains('liquid-beta')&&userCan('view')&&layout==='grid'&&!frontdeskMode&&!work19Away;
 if(!visible){if(!panel.hidden){panel.hidden=true;panel.replaceChildren();}return;}
 const occupied=orderedAreaBeds().filter(b=>b.visitId);
 if(panel.hidden||!panel.firstChild){
  panel.innerHTML='<div class="flow-glass-eta-title"><strong>치료 종료 예정</strong><span></span><button type="button" class="btn small" data-action="work19-finish">전체 보기</button></div><ul class="flow-glass-eta-items" aria-label="현재 베드별 치료 종료 예정"></ul>';
  panel.hidden=false;
 }
 const summary=occupied.length?'입실 '+occupied.length+'베드':'입실 중인 환자 없음';
 if(panel.querySelector('span').textContent!==summary)panel.querySelector('span').textContent=summary;
 // At larger sites avoid duplicate long lists: the existing full panel stays accessible.
 const rows=state.beds.length<=8?occupied.slice(0,4).map(b=>'<li><b>'+esc(bedTitle(b))+'</b><span>'+esc(work19Eta(b.visitId))+'</span></li>').join(''):'';
 const list=panel.querySelector('ul');if(list.innerHTML!==rows)list.innerHTML=rows;list.hidden=!rows;
}
if(typeof window!=='undefined')window.addEventListener('refoum-liquid-layout',()=>{if(booted&&state)paintGlassBedEta();});
function work19PaintEta(){
 if(!state)return;
 paintGlassBedEta();
 for(const card of $$('#board > .bed-card,#manualWorkspace .manual-bed-card')){
  const bed=state.beds.find(row=>row.id===card.dataset.bed),visitId=bed?.visitId;
  const old=card.querySelector('.bed-finish');
  if(old?.querySelector('[data-work19-eta]')?.dataset.work19Eta===visitId)continue;
  old?.remove();
  if(visitId)(card.querySelector('.reference-bed-head,.bed-top,header')||card.firstElementChild)?.insertAdjacentHTML('afterend',work19EtaMarkup(visitId));
 }
 for(const el of $$('[data-work19-eta]')){
  const value=work19Eta(el.dataset.work19Eta);
  if(el.textContent!==value)el.textContent=value;
 }
 if(work19Pin&&!work19Away){
  const panel=$('#work19Pin'),b=state.beds.find(b=>b.visitId===work19Pin);
  if(!b){work19Pin=null;panel?.remove();return;}
  if(panel){
   panel.querySelector('strong').textContent=bedTitle(b)+' · '+work19Eta(b.visitId);
   const timers=state.sessions.filter(t=>t.visitId===b.visitId&&t.status==='running');
   panel.querySelector('p').textContent=timers.map(t=>t.label+' '+fmt(C.remaining(t,now()))).join(' · ');
  }
 }
}
function work27FinishSearch(){
 const field=$('#work27FinishQuery'),host=$('#work27FinishRows');
 if(!field||!host)return;
 const terms=field.value.normalize('NFC').toLowerCase().split(/[,，]/).map(x=>x.trim()).filter(Boolean);
 host.innerHTML=orderedAreaBeds().filter(b=>b.visitId).map(b=>{
  const patient=state.patients.find(p=>p.id===b.patientId),label=bedTitle(b);
  const text=label+' '+(workPrefs.privacy?'':patient?.name||'');
  if(terms.length&&!terms.some(q=>text.normalize('NFC').toLowerCase().includes(q)))return '';
  return `<article class="work19-row"><strong>${esc(label)} · ${esc(displayName(patient?.name||'환자'))}</strong>${work19EtaMarkup(b.visitId)}${work19Button('pin','타이머 고정',b.visitId)}</article>`;
 }).join('')||'<p>조건에 맞는 입실 환자가 없습니다.</p>';
}
function work19PinBed(visitId){
 work19Pin=visitId;$('#work19Pin')?.remove();
 const el=document.createElement('aside');el.id='work19Pin';
 el.innerHTML='<strong></strong><p></p>'+work19Button('pin-close','고정 닫기');
 document.body.append(el);work19PaintEta();
}
function work19PatientVisit(id){
 const v=state.visits.find(x=>x.id===id),p=v&&state.patients.find(x=>x.id===v.patientId);
 if(!v||!p)throw Error('환자와 방문을 다시 확인하세요.');return {v,p};
}
function work19VisitTools(v){
 return `<div class="work19-actions">${work19Button('memo','다음 방문 메모',v.id)}${work19Button('actual','시행 시각 정정',v.id)}${!v.dischargedAt?work19Button('desk','안내데스크 메시지',v.id):''}</div>`;
}
function work19BedTools(b){
 return `<div class="work19-actions">${work19EtaMarkup(b.visitId)}${work19Button('pin','타이머 고정',b.visitId)}${work19Button('desk','안내데스크 메시지',b.visitId)}${work19Button('orders','처방 변경·삭제',b.id)}${work19Button('swap','베드 맞교환',b.id)}</div>`;
}
function work19ArrivalForm(form){
 if(!form||form.querySelector('[data-work19-arrival]'))return;
 const box=document.createElement('section');box.dataset.work19Arrival='';
 (form.querySelector('.carePicker')||form).prepend(box);
 const chart=form.querySelector('#chartInput,#popupChart,#queueChart,[name="chart"]');
 const visit=state.queue.find(q=>q.id===form.dataset.queue);
 const paint=()=>{
  const value=chart?.value.trim()||visit?.chart||'';
  const p=state.patients.find(p=>p.chart===value);
  if(!p){box.replaceChildren();return;}
  const start=now()-30*86400000,visits=state.visits.filter(v=>v.patientId===p.id&&v.admittedAt<=now()).sort((a,b)=>b.admittedAt-a.admittedAt);
  box.innerHTML=`<p class="small">최근 30일 ${visits.filter(v=>v.admittedAt>=start).length}회 · 마지막 방문 ${visits.length?esc(C.day(visits[0].admittedAt)):'기록 없음'}</p>`;
  const memo=p.nextVisitMemo;
  if(memo&&!memo.ackAt&&!state.beds.some(b=>b.patientId===p.id))box.insertAdjacentHTML('beforeend',`<div class="notice"><strong>다음 방문 메모</strong><p>${esc(workPrefs.privacy?'환자명 가림 모드 · 메모 내용 숨김':memo.text)}</p>${!workPrefs.privacy&&userCan('edit')?work19Button('memo-ack','확인 완료',memo.id):''}</div>`);
 };
 form.work19PaintArrival=paint;chart?.addEventListener('input',paint);chart?.addEventListener('change',paint);paint();
 form.insertAdjacentHTML('beforeend',work19Button('draft-save','등록 잠시 접기'));
}
function work19CaptureDraft(){
 const f=$('#modal[open] :is(#popupAdmitForm,#flowAdmitForm,#queueForm)')||$('#detailPanel.mobile-open :is(#admitForm,#queueForm)');
 if(!f)throw Error('작성 중인 환자 등록을 찾지 못했습니다.');
 const fields=[...f.querySelectorAll('input:not([type="hidden"]),textarea,select')].filter(x=>x.id||x.name).map(x=>({key:x.id||x.name,value:x.value,checked:x.checked,type:x.type,seconds:x.dataset.seconds,mode:x.dataset.mode}));
 work19Draft={actor:work19Actor(),form:f.id,bed:f.dataset.bed||selected,queue:f.dataset.queue,patient:f.dataset.patientId,fields};
 if(f.closest('#modal'))closeModal();else{closePanel();f.dataset.edited='false';renderPanel(true);}
 work19PaintShortcuts();toast('등록 초안을 이 창에 접어두었습니다.');
}
function work19RestoreDraft(){
 const d=work19Draft;
 if(!d||d.actor!==work19Actor())throw Error('접어둔 등록 초안이 없습니다.');
 if(d.form==='queueForm')showQueue();
 else if(d.queue)showFlowAdmission(d.queue,d.bed);
 else{
  const b=state.beds.find(b=>b.id===d.bed&&!b.visitId&&(b.readiness||'ready')==='ready');
  if(!b)throw Error('초안의 베드가 변경됐습니다. 기존 환자 상태를 확인하세요.');
  if(d.form==='admitForm')selectBed(b.id,true);else showPopupAdmission(b.id);
 }
 const f=document.getElementById(d.form);if(!f)throw Error('등록 화면을 다시 확인하세요.');
 for(const x of f.querySelectorAll('input,textarea,select')){
  if(x.type==='hidden')continue;
  const match=d.fields.find(i=>i.key===(x.id||x.name)&&(x.type!=='checkbox'&&x.type!=='radio'||i.value===x.value));
  if(!match)continue;
  if(x.type==='checkbox'||x.type==='radio')x.checked=match.checked;else if(x.type!=='search')x.value=match.value;
  if(match.seconds!==undefined)x.dataset.seconds=match.seconds;if(match.mode!==undefined)x.dataset.mode=match.mode;
 }
 if(d.patient)f.dataset.patientId=d.patient;
 f.dataset.edited='true';
 f.querySelector('#chartInput,#popupChart,#queueChart,[name="chart"]')?.dispatchEvent(new Event('change',{bubbles:true}));
 for(const box of f.querySelectorAll('.fix13-picker'))updateReceptionTherapySearch(box);f.refreshChoice?.();
 work19Draft=null;work19PaintShortcuts();
}
function work19Compare(){
 const today=C.day(now()),right=C.validDate(reportDate)&&reportDate<=today?reportDate:today;
 const range=modalKind==='report'&&reportMode==='journal'?journalRange():null;
 const hasRange=range&&range.from<range.to&&range.to<=today;
 const before=hasRange?range.from:new Date(Date.parse(right+'T00:00:00Z')-86400000).toISOString().slice(0,10);
 const after=hasRange?range.to:right;
 openModal('두 날짜 일일 기록 비교',`<div class="r8-compare-controls"><label>왼쪽<input type="date" id="work19DateA" value="${before}" max="${today}"></label><label>오른쪽<input type="date" id="work19DateB" value="${after}" max="${today}"></label><div class="r8-compare-tools"><label>기준<select id="work19Basis">${screenOptions(displayPrefs.dailyPatientBasis||'registered',[['registered','등록 기준'],['performed','시행 기준']])}</select></label><button type="button" class="btn small" data-action="report">일일 일지로</button><label>표시<select id="r8CompareFit"><option value="fit">전체 열 맞춤</option><option value="original">원본 크기</option></select></label></div></div><div id="work19Compare"></div>`,'work19-compare',true);work19PaintCompare();workspace8CompareMeasure();
}
function work19PaintCompare(){
 const host=$('#work19Compare');if(!host)return;
 const a=$('#work19DateA').value,b=$('#work19DateB').value;if(!C.validDate(a)||!C.validDate(b)||a>C.day(now())||b>C.day(now())){
  host.textContent='조회할 두 날짜를 선택하세요.';return;
 }
 const basis=$('#work19Basis').value,days=[a,b].map(d=>J.build(state,d,d,now(),{privacy:workPrefs.privacy}));
 const [x,y]=days.map(d=>dailyJournalPatientCounts(d,basis));
 const fit=$('#r8CompareFit')?.value!=='original';host.dataset.fit=fit?'yes':'no';host.style.setProperty('--r8-compare-min',Math.max(...days.map(d=>PTLayout8.compareMinimum(d.columns)))+'px');
 host.innerHTML=`<table class="data-table"><thead><tr><th>항목</th><th>${esc(a)}</th><th>${esc(b)}</th><th>차이 (오른쪽 − 왼쪽)</th></tr></thead><tbody>${Object.entries(P.DAILY_PATIENT_LABELS).map(([k,label])=>`<tr><th>${label}</th><td>${x[k]}명</td><td>${y[k]}명</td><td>${y[k]>x[k]?'+':''}${y[k]-x[k]}명</td></tr>`).join('')}</tbody></table><div class="r8-compare-grid">${days.map(d=>`<section><h3 class="r8-compare-date">${esc(d.from)}</h3><div class="r8-table-host">${journalTable(d,{fit})}</div>${legacyJournalHTML(d.from,d.to,d.privacy)}</section>`).join('')}</div>
 <p class="small">전체 열을 보존합니다. 좁은 화면은 상하 배치합니다. 원본 크기는 가로 스크롤을 사용할 수 있습니다.</p>`;workspace8CompareMeasure();
}
function work19Form(title,kind,attrs,content){
 openModal(title,`<form id="work19Form" data-kind="${kind}" ${Object.entries(attrs).map(([key,val])=>`data-${key}="${esc(val)}"`).join(' ')}>${content}<button class="btn primary" type="submit">저장 · 확인</button></form>`,'work19-form');
}
function work19Reason(){return '<label>사유<input name="reason" maxlength="200" required></label>';}
function work19Actual(id){
 const {v}=work19PatientVisit(id),rows=state.sessions.filter(t=>t.visitId===v.id&&C.checked(t));
 openModal('수동 시행 시각 기록',rows.map(t=>`<article class="work19-row"><span>${esc(t.label)} · 확인 저장 ${flowTime(t.manualCompletedAt)}${t.actualCheck?.forCheckAt===t.manualCompletedAt?' · 실제 '+flowTime(t.actualCheck.at):''}</span>${work19Button('actual-edit','실제 시각 입력',t.id)}</article>`).join('')||'<p>수동 시행 확인이 기록된 치료가 없습니다.</p>','work19-actual');
}
function work19FaultCapture(e){
 work19Fault={at:new Date().toISOString(),code:Number.isSafeInteger(e?.status)?'HTTP '+e.status:e?.staleSession?'SESSION_CHANGED':'WORKFLOW_ERROR',online:!!online,mode:config.mode};
}
async function work19Action(a,el){
 if(!a.startsWith('work19-'))return false;
 const op=a.slice(7),id=el.dataset.id;
 if(op==='support'){
  if(!el.closest('#connectionAlert,.fd-result.error'))return true;
  const f=work19Fault;
  const kind={storage:'저장 실패',connection:'서버 연결 지연',call:'호출 오류'}[id];
  if(!kind)return true;
  await copyText(`RE:FOUM Flow 1.9.132 / Fix30\nUTC ${new Date().toISOString()}\n${kind}${f?.code.startsWith('HTTP ')?' · '+f.code:''}\n연결: ${online?'연결':'미연결'} · ${config.mode}`,'지원용 정보를 복사했습니다.');return true;
 }
 if(!userCan('view'))throw Error('조회 권한이 필요합니다.');
 if(work19Away)return true;
 if(op==='finish'){
  openModal('치료 종료 예정',`<label>환자명 또는 베드<input id="work27FinishQuery" placeholder="여러 명은 쉼표로 구분" autocomplete="off"></label><div id="work27FinishRows"></div>`,'work27-finish');
  work27FinishSearch();$('#work27FinishQuery')?.focus();
 }else if(op==='pin'){if(modalKind==='work27-finish')closeModal();work19PinBed(id);}
 else if(op==='pin-close'){work19Pin=null;$('#work19Pin')?.remove();}
 else if(op==='compare'){if(el.closest('#workNavSurface'))setWorkSidebarOpen(false);work19Compare();}
 else if(op==='draft-save'){if(work19Draft&&!confirm('기존 초안을 이번 입력으로 바꿀까요?'))return true;work19CaptureDraft();}
 else if(op==='draft-open')work19RestoreDraft();
 else if(op==='away')work19ConfirmAway(el);
 else if(op==='away-start')work19ShowAway();
 else if(op==='rules')work19ShowRules();
 else if(op==='rules-edit'){
  if(!canManageStaff()||!userCan('edit'))throw Error('관리자만 수정할 수 있습니다.');
  work19Form('일일 근무 안내 편집','rules',{revision:state.revision},`<p class="small">한 줄에 한 항목씩 입력하세요. 순서대로 체크리스트에 표시됩니다.</p><label>체크리스트 항목<textarea name="message" maxlength="4000" rows="9">${esc(state.settings.dailyStaffRules?.text||'')}</textarea></label>`);
 }else if(op==='memo'){
  const {v,p}=work19PatientVisit(id);
  work19Form('다음 방문에 한 번만 표시','memo',{visit:v.id,patient:p.id,memo:p.nextVisitMemo?.id||''},`<label>메모<textarea name="message" maxlength="300" required>${esc(!p.nextVisitMemo?.ackAt?p.nextVisitMemo?.text||'':'')}</textarea></label>`);
 }else if(op==='memo-ack'){
  const p=state.patients.find(p=>p.nextVisitMemo?.id===id);
  if(!p?.nextVisitMemo||p.nextVisitMemo.ackAt)throw Error('이미 확인한 메모입니다.');
  const button=el;await dispatch({type:'ACK_NEXT_VISIT_MEMO',patientId:p.id,memoId:id});
  const area=button.closest('[data-work19-arrival]');if(area)area.querySelector('.notice')?.remove();
 }else if(op==='desk'){
  if(!userCan('message'))throw Error('직원 메시지 권한이 필요합니다.');
  const {v,p}=work19PatientVisit(id);if(v.dischargedAt)throw Error('이미 퇴실했습니다.');
  const directory=await api('/api/staff/directory');
  work19Form('안내데스크에 메시지','desk',{visit:v.id,patient:p.id},`<p>${esc(displayName(p.name))}</p><label>수신<select name="target"><option value="station:frontdesk">연결된 안내데스크</option>${(directory.accounts||[]).filter(u=>u.id!==currentUser?.id).map(u=>`<option value="${esc(u.id)}">${esc(u.username)}</option>`).join('')}</select></label><label>용건<textarea name="message" rows="4" maxlength="400" required placeholder="예: 진료확인서 준비 부탁드립니다."></textarea></label>`);
 }else if(op==='actual')work19Actual(id);
 else if(op==='actual-edit'){
  const t=state.sessions.find(t=>t.id===id&&C.checked(t));if(!t)throw Error('시행 확인이 바뀌었습니다.');
  const when=new Date((t.actualCheck?.at||t.manualCompletedAt)+32400000).toISOString().slice(0,16);
  work19Form('실제 시행 시각 · 한국시간','actual',{session:t.id,visit:t.visitId,actual:t.actualCheck?.at??'',check:t.manualCompletedAt},`<label>실제 시각<input type="datetime-local" name="time" value="${when}" required></label>`+work19Reason());
 }else if(op==='restores'){
  const rows=state.queue.filter(q=>q.status==='cancelled'&&q.endedAt&&C.day(q.endedAt)===C.day(now()));
  openModal('오늘 취소한 대기 복구',rows.map(q=>`<article class="work19-row"><span>${esc(displayName(q.name))} · ${esc(displayChart(q.chart))} · ${flowTime(q.endedAt)}</span>${q.chart?work19Button('restore', '복구',q.id):'차트 확인 필요'}</article>`).join('')||'<p>오늘 취소한 대기가 없습니다.</p>','work19-restores');
 }else if(op==='restore'){
  const q=state.queue.find(q=>q.id===id&&q.status==='cancelled');if(!q)throw Error('대기 상태를 다시 확인하세요.');
  const treatments=(q.plannedTherapies||[]).map(id=>state.therapies.find(t=>t.id===id)?.name||id).join(' · ');
  work19Form('대기 복구','restore',{queue:id},`<p>${esc(displayName(q.name))} · ${esc(displayChart(q.chart))}</p><p>${esc(treatments)}${q.note&&!workPrefs.privacy?' · '+esc(q.note):''}</p>`+work19Reason());
 }else if(op==='recent'){
  const rows=state.audit.filter(r=>r.actor===work19Actor()&&work19Names[r.type]).slice(-30).reverse();
  openModal('내 최근 작업',rows.map(r=>`<article class="work19-row"><strong>${esc(work19Names[r.type])}</strong><span>${esc(E.timestamp(r.at))}</span>${(r.visitRef||r.queueRef||r.ref)?work19Button('recent-open','기록 열기',r.visitRef||r.queueRef||r.ref):''}</article>`).join('')||'<p>최근 저장 작업이 없습니다.</p>','work19-recent');
 }else if(op==='recent-open'){
  const v=state.visits.find(v=>v.id===id)||state.visits.find(v=>v.id===state.sessions.find(t=>t.id===id)?.visitId);
  if(v){openReportPatient(v.patientId,v.id,C.day(v.admittedAt));}
  else if(state.beds.some(b=>b.id===id)){closeModal();selectBed(id,true);}
  else if(state.queue.some(q=>q.id===id))showQueue();else throw Error('연결된 기록이 이동했거나 더 이상 표시되지 않습니다.');
 }else if(op==='swap'){
  const b=state.beds.find(b=>b.id===id&&b.visitId);if(!b)throw Error('입실 환자를 다시 선택하세요.');
  const opts=sortedMenuBeds(state.beds).filter(x=>x.visitId&&x.id!==id).map(x=>`<option value="${esc(x.id)}" data-visit="${esc(x.visitId)}" ${el.dataset.other===x.id?'selected':''}>${esc(bedTitle(x))} · ${esc(displayName(state.patients.find(p=>p.id===x.patientId)?.name||''))}</option>`);
  if(!opts.length)throw Error('다른 사용 중인 베드가 없습니다.');
  work19Form('사용 중인 두 베드 맞교환','swap',{bed:id,visit:b.visitId,revision:state.revision},`<p>${esc(bedTitle(b))} · ${esc(displayName(state.patients.find(p=>p.id===b.patientId)?.name||''))}</p><label>맞교환 베드<select name="other">${opts.join('')}</select></label>`+work19Reason()+'<label><input name="confirmed" type="checkbox" required>두 환자의 이동과 실제 기기 연결을 확인했습니다.</label>');
 }else if(op==='orders'){
  const b=state.beds.find(x=>x.id===id&&x.visitId);if(!b||!userCan('edit'))throw Error('입실 환자와 수정 권한을 확인하세요.');
  const rows=getBedRows(b).filter(t=>!['removed','cancelled'].includes(t.status));
  openModal('입실 중 처방 변경·삭제',work19Button('order-add','치료 추가',b.id)+rows.map(t=>`<article class="work19-row"><span>${esc(t.label)} · ${esc(E.sessionStatus(t))}</span>${t.status==='ready'?work19Button('order-edit','변경',t.id)+(canRemoveSession(t)?work19Button('order-remove','삭제',t.id):''):['running','paused'].includes(t.status)?work19Button('order-stop','중도 종료',t.id)+(canRemoveSession(t)?work19Button('order-remove','잘못 시작한 치료 삭제',t.id):''):t.status==='stopped'&&canRemoveSession(t)?work19Button('order-remove','중도 종료 항목 삭제',t.id):C.checked(t)?work19Button('actual-edit','실제 시행 시각',t.id):'시행 기록 보존'}</article>`).join(''),'work19-orders');
 }else if(op==='order-add')showAddTherapy(id);
 else if(op==='order-stop')showStop(id);
 else if(op==='order-edit'){
  const t=state.sessions.find(t=>t.id===id&&t.status==='ready');if(!t)throw Error('치료 상태가 바뀌었습니다.');
  const choices=state.therapies.filter(x=>x.active&&x.id!==t.therapyId).map(x=>`<option value="${esc(x.id)}">${esc(x.name)}</option>`).join('');
  work19Form('미시행 치료 변경','order',{session:t.id,visit:t.visitId,revision:state.revision},`<p>기존 ${esc(t.label)}</p><label>변경할 치료<select name="therapy" required>${choices}</select></label>`+work19Reason());
 }
 else if(op==='order-remove')showRemoveSession(id);
 else return false;
 return true;
}
async function work19Submit(form){
 if(form.id!=='work19Form')return false;
 const d=form.dataset,f=new FormData(form),reason=f.get('reason'),message=f.get('message');
 let command;
 switch(d.kind){
 case 'rules':command={type:'SET_DAILY_STAFF_RULES',content:message,expectedRevision:Number(d.revision)};break;
 case 'memo':command={type:'SET_NEXT_VISIT_MEMO',visitId:d.visit,patientId:d.patient,expectedMemoId:d.memo||null,message};break;
 case 'restore':command={type:'RESTORE_CANCELLED_QUEUE',queueId:d.queue,reason};break;
 case 'actual':command={type:'SET_ACTUAL_CHECK_TIME',sessionId:d.session,visitId:d.visit,expectedCheckAt:Number(d.check),expectedActualAt:d.actual?Number(d.actual):null,actualAt:Date.parse(f.get('time')+'+09:00'),reason};break;
 case 'order':command={type:'CHANGE_PENDING_ORDER',sessionId:d.session,visitId:d.visit,expectedRevision:Number(d.revision),therapyId:f.get('therapy'),reason};break;
 case 'swap':command={type:'SWAP_ACTIVE_BEDS',bedId:d.bed,visitId:d.visit,otherBedId:f.get('other'),otherVisitId:form.elements.other.selectedOptions[0].dataset.visit,expectedRevision:Number(d.revision),reason,confirmed:f.has('confirmed')};break;
 case 'desk':{
  const {v,p}=work19PatientVisit(d.visit);if(v.dischargedAt||p.id!==d.patient)throw Error('환자 상태를 다시 확인하세요.');
  const req={target:f.get('target'),patientId:p.id,message:p.name+'님 · '+String(message||'').trim()};
  if(!String(message||'').trim())throw Error('용건을 입력하세요.');
  const signature=JSON.stringify(req);if(form.work19MessageSignature!==signature){form.work19MessageSignature=signature;form.work19MessageId=requestNonce();}
 const res=await api('/api/staff/message',{method:'POST',body:JSON.stringify({...req,requestId:form.work19MessageId})});
  closeModal();toast(res.delivered?'안내데스크 메시지를 보냈습니다.':'수신 계정에 저장했습니다. 연결하면 확인할 수 있습니다.');return true;
 }
 default:return false;
 }
 await dispatch(command);closeModal();toast('저장했습니다.');return true;
}
function work19PaintShortcuts(){
 const allowed=!!state&&userCan('view')&&(!authenticatedMode()||!!currentUser);
 const personal=$('.work-personal-tools'),guide=$('#dailyStaffGuide'),logo=$('#workAwayLogo');
 if(personal){personal.hidden=!allowed;personal.querySelector('[data-action="work19-draft-open"]').disabled=!work19Draft||work19Draft.actor!==work19Actor();}
 if(guide)guide.hidden=!allowed;
 if(logo)logo.disabled=!allowed;
}
function work19ShowRules(){
 const rules=state.settings.dailyStaffRules,items=(rules?.text||'').split(/\r?\n/).map(line=>line.trim()).filter(Boolean);
 const key='refoum-daily-checklist:'+work19Actor()+':'+C.day(now())+':'+(rules?.at||0);
 let checked=[];
 try{const saved=JSON.parse(deviceStorage.getItem(key)||'[]');if(Array.isArray(saved))checked=saved;}catch{}
 openModal('일일 근무 안내',`<p class="small">체크 상태는 이 기기의 현재 계정에서 오늘만 표시됩니다.</p><div id="workDailyChecklist">${items.map((item,i)=>`<label class="work-daily-item"><input type="checkbox" ${checked.includes(i)?'checked':''}><span>${esc(item)}</span></label>`).join('')||'<p>등록된 체크리스트 항목이 없습니다.</p>'}</div>${canManageStaff()&&userCan('edit')?work19Button('rules-edit','체크리스트 편집'):''}`,'work19-rules');
 const list=$('#workDailyChecklist');
 list.addEventListener('change',()=>{
  try{deviceStorage.setItem(key,JSON.stringify([...list.querySelectorAll('input')].flatMap((box,i)=>box.checked?[i]:[])));}
  catch{toast('이 기기에 체크 상태를 저장하지 못했습니다.',true);}
 });
}
function work19ConfirmAway(opener){
 if(clientDirty||hasFrontdeskCallDraft())throw Error('작성 중인 내용을 먼저 저장하거나 접어두세요.');
 work19ReturnFocus=opener;
 openModal('자리비움을 시작할까요?',`<p>이 화면에서 환자 정보를 가립니다. 돌아오면 복귀 버튼으로 화면을 다시 열 수 있습니다.</p><div class="modal-actions">${work19Button('away-start','자리비움 시작')}<button type="button" class="btn" data-action="close-modal">취소</button></div>`,'work19-away-confirm');
}
function work19ShowAway(){
 if(work19Away||!userCan('view'))return;
 if(clientDirty||hasFrontdeskCallDraft())throw Error('작성 중인 내용을 먼저 저장하거나 접어두세요.');
 closeModal();if($('#alarmModal')?.open)$('#alarmModal').close();
 const panel=document.createElement('dialog');panel.id='work19Away';panel.setAttribute('aria-label','자리비움');
 panel.innerHTML='<strong>자리비움</strong><p id="work19AwayCount"></p><button type="button" class="btn primary">복귀 · 자리비움 해제</button>';
 panel.addEventListener('cancel',event=>event.preventDefault());
 const resume=()=>{
  if($('#work19Away')!==panel)return;
  work19Away=false;panel.remove();document.body.classList.remove('work19-locked');globalThis.RF186?.privacy();
  const opener=work19ReturnFocus;work19ReturnFocus=null;
  if(opener?.isConnected)opener.focus();
  processAlerts();
 };
 panel.querySelector('button').addEventListener('click',()=>{panel.close();resume();});
 panel.addEventListener('close',resume,{once:true});
 document.body.append(panel);
 try{panel.showModal();}catch(error){panel.remove();throw error;}
 work19Away=true;document.body.classList.add('work19-locked');globalThis.RF186?.privacy();
 alarmPlayer.setPending(false);work19AwayPaint();panel.querySelector('button').focus();
}
function work19AwayPaint(){const el=$('#work19AwayCount');if(el)el.textContent='미확인 종료 '+relevantAlerts().length+'건 · 호출 '+document.querySelectorAll('.queue-call-card').length+'건';}
document.addEventListener('input',e=>{
 if(e.target.id==='work27FinishQuery')work27FinishSearch();
 if(['work19DateA','work19DateB','work19Basis'].includes(e.target.id))work19PaintCompare();
});
setInterval(()=>{if(!booted||!state)return;if(work19Away)work19AwayPaint();else work19PaintEta();},1000);
