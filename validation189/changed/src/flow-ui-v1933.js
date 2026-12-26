// v1.9.33: one admission transaction, shared call responses and conservative estimates.
const FLOW=PTFlow;
function flowTime(at){return new Date(at+9*3600000).toISOString().slice(11,16);}
function flowEstimateText(b){const e=FLOW.estimate(state,b,now());return e.kind==='ready'?'지금 배정 가능':e.at?'약 '+e.minutes+'분 후 사용 예상 ('+flowTime(e.at)+', 정리 포함)':e.reason;}
function careBedScore(b,ids){
 const equipment=(state.equipmentUnits||[]).filter(x=>x.bedId===b.id&&!NEXT.blocked(state,x));
 return equipment.filter(x=>ids.includes(x.kind)).length;
}
function careBedOptions(q,beds,preferred=''){
 const ids=q.plannedTherapies||q.previousTreatment?.items?.map(t=>t.therapyId)||[];
 const booked=state.queue?.find(x=>x.id===q.id&&x.status==='waiting')?.admission186?.bedId;
 if(!preferred&&booked)preferred=booked;
 const reserved=new Set((state.queue||[]).filter(x=>x.id!==q.id&&x.status==='waiting'&&x.admission186?.bedId).map(x=>x.admission186.bedId));
 const sorted=beds.filter(b=>!reserved.has(b.id)).sort((a,b)=>careBedScore(b,ids)-careBedScore(a,ids));
 return sorted.map(b=>{
  const n=careBedScore(b,ids);
  return `<option value="${esc(b.id)}" ${b.id===preferred?'selected':''}>${esc(bedTitle(b))}${n?' · 등록 치료 기기 '+n+'대':''}</option>`;
 }).join('');
}
function carePrevious(form,q){
 if(workPrefs.privacy)return;
 const last=state.visits.filter(v=>v.chart===q.chart&&v.name===q.name&&v.dischargedAt).sort((a,b)=>b.admittedAt-a.admittedAt)[0];
 if(!last)return;
 const rows=state.sessions.filter(t=>t.visitId===last.id&&!['removed','cancelled'].includes(t.status));
 if(!rows.length)return;
 const box=document.createElement('details');box.className='careCompare';
 box.innerHTML=`<summary>직전 방문과 비교 · ${esc(C.day(last.admittedAt))}</summary><p>이전　${esc(rows.map(t=>t.label).join(' · '))}</p><p></p><button type="button" class="btn small">현재 선택에 이전 치료 추가</button>`;
 const choices=Array.from(form.querySelectorAll('input[name="therapy"]'));
 const refresh=()=>box.querySelector('p:last-of-type').textContent='오늘　'+(choices.filter(x=>x.checked).map(x=>state.therapies.find(t=>t.id===x.value)?.name).join(' · ')||'선택 없음');
 box.querySelector('button').onclick=()=>{
  for(const x of choices)if(rows.some(t=>t.therapyId===x.value)&&!x.disabled)x.checked=true;
  updateReceptionTherapySearch($('#flowTherapies'));form.querySelector('.checkbox-line input').checked=false;
  form.refreshChoice();toast('사용 가능한 치료만 추가했습니다. 오늘의 처방과 시간 설정을 확인하세요.');
 };
 form.querySelector('#flowTherapies').before(box);box.ontoggle=refresh;return refresh;
}
function careBatch(){
 if(workPrefs.privacy||!userCan('edit')||work19Away||clientDirty||largeView)throw Error('일괄 배정을 열 수 없습니다.');
 const rows=state.queue.filter(q=>q.status==='waiting');
 const beds=sortedMenuBeds(state.beds).filter(b=>!b.visitId&&(b.readiness||'ready')==='ready');
 if(!beds.length)throw Error('사용 가능한 베드가 없습니다.');
 openModal('일괄 배정 · 입실 확인',`<form id="careBatch" data-revision="${state.revision}">
 <p class="small">배정할 환자만 베드를 선택하세요. 등록한 치료는 시작하지 않습니다. 환자별로 순서대로 저장하며, 충돌 시 이후 배정을 중지합니다.</p>
 ${rows.map(q=>{
  const planned=(q.plannedTherapies||[]).map(id=>state.therapies.find(t=>t.id===id&&t.active));
  const locked=!q.chart||q.away||q.identityStatus==='unresolved'||q.waitReason||(!q.plannedTherapies&&q.previousTreatment)||planned.some(t=>!t)||state.appointments.some(a=>a.queueId===q.id&&a.sheetTreatment?.freeState==='pending');
  return `<div class="careAssign"><div><b>${esc(q.name)} · ${esc(q.chart)}</b> ${esc(q.body)}<small>${esc(q.waitReason||planned.map(t=>t?.name||'치료 확인').join(' · ')||'환자만 입실')}</small></div>
   ${locked?'<span>개별 확인 필요</span>':`<select aria-label="${esc(q.name)} ${esc(q.chart)} 배정" data-queue="${esc(q.id)}"><option value="">배정 안 함</option>${careBedOptions(q,beds)}</select>`}</div>`;
 }).join('')}
 <label class="checkbox-line"><input type="checkbox" required>대상 환자와 각 베드, 치료를 확인했습니다.</label>
 <output role="status"></output><button class="btn primary full">선택한 환자 배정</button></form>`,'care-batch',true);
 const form=$('#careBatch');
 if(authenticatedMode()&&userCan('call'))window.RfCare180?.watchAdmission(form);
 form.onchange=e=>{
  if(e.target.tagName!=='SELECT')return;
  form.querySelector('[type=checkbox]').checked=false;
  const used=new Set([...form.querySelectorAll('select')].map(x=>x.value).filter(Boolean));
  for(const x of form.querySelectorAll('select'))for(const option of x.options)option.disabled=option.value!==x.value&&used.has(option.value);
 };
}
async function submitCareBatch(f){
 if(f.dataset.busy)return;
 const chosen=Array.from(f.querySelectorAll('select')).filter(x=>x.value).map(x=>[x.dataset.queue,x.value]);
 if(!chosen.length||new Set(chosen.map(x=>x[1])).size!==chosen.length)throw Error('환자마다 다른 베드를 선택하세요.');
 let revision=Number(f.dataset.revision),completed=0;
 const epoch=sessionEpoch;
 f.dataset.busy='true';for(const el of f.elements)el.disabled=true;
 const out=f.querySelector('output');
 try{
  for(const [id,bedId] of chosen){
   if(!f.isConnected||!$('#modal').open||work19Away||epoch!==sessionEpoch||workPrefs.privacy||!userCan('edit')||state.revision!==revision)throw Error('화면이나 현황이 바뀌었습니다.');
   const q=state.queue.find(x=>x.id===id&&x.status==='waiting'&&!x.away&&!x.waitReason&&x.identityStatus!=='unresolved'&&x.chart);
   if(!q||state.appointments.some(a=>a.queueId===id&&a.sheetTreatment?.freeState==='pending'))throw Error('대기 정보 확인 필요');
   const therapies=(q.plannedTherapies||[]).map(therapyId=>({therapyId}));
   await dispatch({type:'ADMIT',expectedRevision:revision,queueId:id,bedId,name:q.name,chart:q.chart,body:q.body,note:q.note,therapies},{quiet:true});
   completed++;revision++;
   out.textContent=completed+'명 저장 확인';
  }
  if(f.isConnected&&$('#modal').open)closeModal();
  toast(completed+'명 배정을 완료했습니다.');
 }catch(e){out.textContent=completed+'명 저장 확인 후 중지 · '+e.message+' 배정 현황을 다시 확인하세요.';toast(out.textContent,true)}
}

function showFlowAdmission(id,preferred=''){
 const masked=typeof workPrefs==='undefined'||workPrefs.privacy;
 const q=state.queue.find(q=>q.id===id&&q.status==='waiting'&&!q.away);if(!q)throw Error('대기 환자가 변경되었습니다.');const booked=state.appointments.find(a=>a.queueId===q.id);if(booked?.sheetTreatment?.freeState==='pending'){showAppointmentFree(booked,'admit');return;}if(q.identityStatus==='unresolved'){showQueueIdentity(q.id);return;}const beds=sortedMenuBeds(state.beds).filter(b=>!b.visitId&&(b.readiness||'ready')==='ready');
 openModal('베드 배정 · 치료 등록',`<form id="flowAdmitForm" data-queue="${esc(q.id)}" data-revision="${state.revision}"><header class="carePatient"><strong>${esc(displayName(q.name))} · 차트 ${esc(displayChart(q.chart))}</strong>${!masked&&q.body?`<span>${esc(q.body)}</span>`:''}${q.waitReason?`<small>대기 사유 · ${masked?'가림':esc(q.waitReason)}</small>`:''}</header><div class="carePicker">${identityBadge(q.chart,q.name)}<label>사용 가능 베드<select name="bedId" required><option value="">베드 선택</option>${beds.length?careBedOptions(q,beds,preferred):'<option value="">사용 가능한 베드 없음</option>'}</select></label>${booked?sheetBadge(booked):''}<div class="form-two"><label>치료 부위<input id="flowAdmitBody" name="body" maxlength="150" value="${esc(q.body||'')}" autocomplete="off"><span id="flowBodyMatches" class="admit-suggestions" aria-live="polite"></span></label><label>이번 방문 메모<input name="note" maxlength="500" value="${esc(q.note||'')}"></label></div><label>치료 묶음으로 선택 채우기<select id="flowTemplate"><option value="">직접 선택</option>${state.templates.filter(t=>t.active).map(t=>`<option value="${esc(t.id)}">${esc(t.name)}</option>`).join('')}</select></label>${therapyPicker('flowTherapies','오늘 입실 치료','therapy',true)}<p class="small">선택한 치료를 미시작·미체크 상태로 함께 등록합니다. 선택하지 않으면 환자만 입실합니다.</p></div><footer class="careCommit"><output class="careChoice" aria-live="polite"></output><label class="checkbox-line"><input type="checkbox" required>환자·베드·오늘의 치료 구성을 확인했습니다.</label><button class="btn primary full" ${beds.length&&userCan('edit')?'':'disabled'}>배정 · 선택 치료 등록</button><button type="button" class="btn small" data-action="office-admit-reload">최신 상태 불러오기</button></footer></form>`,'flow-admit',true);
 if(q.previousTreatment&&!Array.isArray(q.plannedTherapies)){const form=$('#flowAdmitForm');(form.querySelector('.carePicker')?.insertAdjacentHTML?form.querySelector('.carePicker'):form).insertAdjacentHTML('afterbegin',`<div class="notice">${esc(E.timestamp(q.previousTreatment.at))} 방문 치료를 미리 선택했습니다. 오늘 치료에 맞게 변경하거나 체크를 해제하세요. 사용 중지된 치료는 제외됩니다.</div>`);for(const x of form.querySelectorAll('input[name="therapy"]')){const item=q.previousTreatment.items.find(t=>t.therapyId===x.value);if(!item)continue;x.checked=true;x.dataset.seconds=item.seconds;x.dataset.mode=item.trackingMode;form.querySelector('[data-flow-item="'+CSS.escape(x.value)+'"]').textContent=item.trackingMode==='check'?'체크':item.seconds/60+'분';}}
 if(Array.isArray(q.plannedTherapies)){for(const x of $('#flowAdmitForm').querySelectorAll('input[name="therapy"]')){const th=state.therapies.find(t=>t.id===x.value);x.checked=q.plannedTherapies.includes(x.value);x.dataset.seconds=th.seconds;x.dataset.mode=C.catalogMode(th);$('#flowAdmitForm').querySelector('[data-flow-item="'+CSS.escape(x.value)+'"]').textContent=C.catalogMode(th)==='check'?'체크':th.seconds/60+'분';}}
 updateReceptionTherapySearch($('#flowTherapies'));if(typeof work19ArrivalForm==='function')work19ArrivalForm($('#flowAdmitForm'));
 const form=$('#flowAdmitForm');
 if(!form?.elements)return;
 const foot=form.querySelector('.careCommit');
 if(!masked&&window.RfCare180&&authenticatedMode()&&userCan('call')){
  window.RfCare180.watchAdmission(form);
 }
 const draft=form.querySelector('[data-action="work19-draft-save"]');
 if(draft)foot.append(draft);
 const compare=carePrevious(form,q);
 const summary=()=>{
  compare?.();
  const bed=form.elements.bedId.selectedOptions[0]?.textContent;
  const count=form.querySelectorAll('[name="therapy"]:checked').length;
  foot.querySelector('output').textContent=(bed||'베드 선택')+' · '+(count?'치료 '+count+'개':'환자만 입실');
 };
 form.addEventListener('change',e=>{
  if(!e.target.closest('.careCommit'))form.querySelector('.checkbox-line input').checked=false;
  queueMicrotask(summary);
 });
 form.addEventListener('input',e=>{if(e.target.closest('.carePicker'))form.querySelector('.checkbox-line input').checked=false;});
 form.refreshChoice=summary;summary();
 if(typeof rememberAdmissionSnapshot==='function')rememberAdmissionSnapshot($('#flowAdmitForm'),q,beds);
}
function showFlowEstimates(bedId){const b=state.beds.find(b=>b.id===bedId&&b.visitId);if(!b)throw Error('입실 베드를 선택하세요.');const rows=state.sessions.filter(t=>t.visitId===b.visitId&&t.trackingMode==='check'&&t.status==='ready');openModal(bedTitle(b)+' · 체크 치료 예상 종료',`<p>한국 시간 기준입니다. 예상 시각을 저장해도 시행 체크·실제 종료 기록은 바뀌지 않습니다.</p>${rows.map(t=>`<form class="flow-estimate-form" data-session="${esc(t.id)}" data-visit="${esc(b.visitId)}" data-revision="${state.revision}"><strong>${esc(t.label)}</strong><label>예상 종료 시각<input type="time" name="endTime" value="${t.estimatedEndAt?flowTime(t.estimatedEndAt):''}"></label><label>날짜<select name="day"><option value="0" ${!t.estimatedEndAt||C.day(t.estimatedEndAt)===C.day(now())?'selected':''}>오늘</option><option value="1" ${t.estimatedEndAt&&C.day(t.estimatedEndAt)!==C.day(now())?'selected':''}>내일</option></select></label><button class="btn small primary">저장</button><button type="button" class="btn small" data-action="flow-clear-estimate" data-id="${esc(t.id)}" data-visit="${esc(b.visitId)}" data-revision="${state.revision}">해제</button>${t.estimatedEndAt?`<small>입력된 예상: ${esc(E.timestamp(t.estimatedEndAt))}${t.estimatedEndAt<=now()?' · 예상 시각 지남':''}</small>`:''}</form>`).join('')||'<p>예상 종료를 입력할 미체크 치료가 없습니다.</p>'}`,'flow-estimates',true);}
function flowReplyButton(id,at,kind){
 return `<button type="button" class="btn small" data-action="flow-work-reply" data-id="${esc(id)}" data-called="${at}" data-kind="${kind}">답신 보내기</button>`;
}
function flowCallButtons(q){
 if(q.away)return '<strong>임시 이탈 · '+esc(q.away.reason)+'</strong>';
 if(!q.lastCalledAt)return '';
 const canReply=(q.callStation||'therapy')===queueCallStation&&userCan('call')&&!q.workReplied;
 return `<div class="flow-call-response"><strong>${esc(q.workReplied?'업무 답신 전송':FLOW.callLabel(q)+FLOW.responseLabel(state,q.callResponse))}</strong>${canReply?flowReplyButton(q.id,q.lastCalledAt,'queue'):''}</div>`;
}
function showFlowCalls(){const rows=state.queue.filter(q=>q.status==='waiting'&&q.lastCalledAt);openModal('호출 수신 · 처리 상태',`<button type="button" class="btn" data-action="reply-operations">답신 관리·기록</button><div id="flowCallRows">${flowCallsHTML(rows)}</div>`,'flow-calls',true);}
function flowDeskCallsHTML(){
 return (state.deskCallStatuses||[]).filter(x=>now()-x.at<86400000).slice().reverse().map(x=>`<article class="next-task"><div><strong>맞춤 호출 · ${esc(time(x.at))}</strong>${x.callText?`<p>${esc(workPrefs.privacy?'환자 안내':x.callText)}</p>`:''}<p>대상: ${esc(stationName(x.targetStation))} · ${esc(x.workReplied?'업무 답신 전송':FLOW.CALL_LABELS[x.status]+FLOW.responseLabel(state,x))}</p>${userCan('call')&&x.targetStation===queueCallStation&&!x.workReplied&&!x.signalInformation?flowReplyButton(x.id,x.at,'desk'):''}</div></article>`).join('');
}
function flowCallsHTML(rows){const queue=rows.map(q=>`<article class="next-task"><div><strong>${esc(displayName(q.name))}</strong><p>${esc(time(q.lastCalledAt))} 호출 · ${esc(FLOW.callLabel(q)+FLOW.responseLabel(state,q.callResponse))}${q.callResponse?' · 응답 '+esc(time(q.callResponse.at)):''}</p>${flowCallButtons(q)}</div><button class="btn small" data-action="assign-queue" data-id="${esc(q.id)}" ${userCan('edit')?'':'disabled'}>배정</button></article>`).join('');return queue+flowDeskCallsHTML()||'<p class="no-data">처리 중인 호출이 없습니다.</p>';}
function showFlowAvailability(){openModal('베드 상세 현황',`<div id="flowAvailabilityRows"></div><button class="btn small" data-action="flow-settings">정리 예상 시간 설정</button>`,'flow-availability',true);paintFlowAvailability();}
function paintFlowAvailability(){popup7BedDetail();}
function showFlowNextPatient(bedId){const b=state.beds.find(b=>b.id===bedId);if(!b||b.visitId||(b.readiness||'ready')!=='ready')throw Error('사용 가능 베드를 다시 확인하세요.');const rows=state.queue.filter(q=>q.status==='waiting'&&!q.away).sort((a,b)=>(a.careSort??a.createdAt)-(b.careSort??b.createdAt));openModal(bedTitle(b)+' · 다음 환자 선택',`<p>현재 대기 순서입니다. 실제 내원·치료 조건을 확인하고 선택하세요.</p>${bedRequest186(b)}${rows.map(q=>`<article class="next-task"><div><strong>${esc(displayName(q.name))}</strong><p>차트 ${esc(displayChart(q.chart))} · ${Math.floor((now()-q.createdAt)/60000)}분 대기</p>${requestState186(q)}</div><button class="btn primary small" data-action="flow-admit" data-id="${esc(q.id)}" data-bed="${esc(bedId)}">배정 · 치료 선택</button></article>`).join('')||'<p>입실 대기 환자가 없습니다.</p>'}`,'flow-next',true);}
function paintFlow(){
 if(!booted||authenticatedMode()&&(!currentUser||!userCan('view')))return;
 const taskButton=$('#workNavSurface [data-action="next-tasks"]');if(taskButton){const label='처리할 일 - 우선 순위';if(taskButton.textContent!==label)taskButton.textContent=label;}
 if(modalKind==='flow-calls'){const el=$('#flowCallRows'),html=flowCallsHTML(state.queue.filter(q=>q.status==='waiting'&&q.lastCalledAt));if(el&&el.innerHTML!==html)el.innerHTML=html;}
 if(modalKind==='flow-availability')paintFlowAvailability();if(modalKind==='next-tasks')paintNextTasks();
 for(const card of $$('#board > .bed-card')){const b=state.beds.find(b=>b.id===card.dataset.bed);if(!b)continue;let bar=card.querySelector('.flow-bed-tools');if(!bar){bar=document.createElement('div');bar.className='flow-bed-tools';card.append(bar);}const html=b.visitId?`<button class="text-btn" data-action="flow-estimates" data-id="${esc(b.id)}">${esc(flowEstimateText(b))} · 예상 입력</button>`:'';if(bar.innerHTML!==html)bar.innerHTML=html;}
 const slot=$('#detailPanel .next-panel-tools'),b=state.beds.find(b=>b.id===selected);if(slot&&b?.visitId&&!slot.querySelector('[data-action="flow-estimates"]'))slot.insertAdjacentHTML('beforeend',`<button class="btn small" data-action="flow-estimates" data-id="${esc(b.id)}">체크 예상 종료</button>`);
}
async function flowAction(a,el){
 if(a==='flow-open-bed'||a==='next-task-open'&&frontdeskMode&&!['queue','wait','call','estimate'].includes(el.dataset.kind)){closeModal();await new Promise(r=>requestAnimationFrame(r));if(frontdeskMode||nextReceptionMode)await switchWorkMode('board');if(a==='flow-open-bed'){selectBed(el.dataset.id);return true;}}
 if(a==='assign-queue'||a==='flow-admit'){showFlowAdmission(el.dataset.id,el.dataset.bed);return true;}
 if(a==='flow-estimates'){showFlowEstimates(el.dataset.id);return true;}
 if(a==='flow-availability'){showFlowAvailability();return true;}
 if(a==='reply-operations'){openReplyOperations();return true;}
 if(a==='flow-calls'){showFlowCalls();return true;}
 if(a==='flow-next-patient'){showFlowNextPatient(el.dataset.id);return true;}
 if(a==='ready-bed'){await dispatch({type:'SET_BED_READY',bedId:el.dataset.id,readiness:'ready'});showFlowNextPatient(el.dataset.id);return true;}
 if(a==='flow-work-reply'){
  const id=el.dataset.id,calledAt=Number(el.dataset.called),desk=el.dataset.kind==='desk',station=queueCallStation,mode=flowReplyMode(),actor=currentUser?.id;
  const original=desk?state.deskCallStatuses?.find(x=>x.id===id&&x.at===calledAt):state.queue.find(x=>x.id===id&&x.lastCalledAt===calledAt);
  if(!original)throw Error('답신할 호출을 다시 확인하세요.');
  openModal('업무 답신','<div id="flowReplyDialog" class="queue-call-confirm-row call-notice-actions"></div>','work-reply');
  const presets=savedCallPresets().map(p=>p.template.replace('{name}','환자분'));
  window.PTCallReply.mount($('#flowReplyDialog'),{mode,getMode:flowReplyMode,id:desk?id:'queue:'+id+':'+calledAt,ref:desk?{callId:id,calledAt}:{queueId:id,calledAt},presets,loadPhrases:currentMode=>flowReplyApi('/api/reply-operations?station='+encodeURIComponent(currentMode||station)).then(data=>data),
   close:()=>closeModal(),canSend:()=>actor===currentUser?.id&&station===queueCallStation&&queueCallCanUse()&&userCan('call')&&userCan('view'),
   send:payload=>api('/api/queue/respond',{method:'POST',body:JSON.stringify({...payload,station})}),result:toast});
  return true;
 }
 if(a==='flow-clear-estimate'){await dispatch({type:'SET_CHECK_ESTIMATE',sessionId:el.dataset.id,visitId:el.dataset.visit,expectedRevision:Number(el.dataset.revision),estimatedEndAt:null});const b=state.beds.find(b=>b.visitId===el.dataset.visit);if(b)showFlowEstimates(b.id);return true;}
 if(a==='flow-settings'){openModal('업무 편의 설정',`<form id="flowSettingsForm" data-revision="${state.revision}"><label>베드 정리 예상 시간 (분)<input name="minutes" type="number" min="0" max="30" value="${FLOW.settings(state).cleaningMinutes}" required ${canManageStaff()?'':'disabled'}></label><p>예상 가용 시간 계산에만 사용합니다. 정리 완료는 직원이 직접 확인합니다.</p><button class="btn primary" ${canManageStaff()?'':'disabled'}>저장</button></form>`,'flow-settings');return true;}
 if(a==='ai-beta'||a==='ai-input'||a==='ai-search'||a==='ai-analysis'){await showFlowAI(a);return true;}
 if(a==='ai-apply'){const p=flowAIDraft;if(!p||p.epoch!==sessionEpoch||state.settings.aiBeta?.input!==true)throw Error('AI 제안을 다시 생성하세요.');await dispatch({...p.command,expectedRevision:p.revision});flowAIDraft=null;closeModal();toast('확인한 메모를 추가했습니다.');return true;}
 if(a==='ai-voice'){startFlowVoice();return true;}
 return false;
}
async function flowSubmit(f){
 if(f.id==='careBatch'){await submitCareBatch(f);return true;}
 if(f.id==='flowAdmitForm'){const q=state.queue.find(q=>q.id===f.dataset.queue&&q.status==='waiting'&&!q.away);if(!q)throw Error('대기 환자가 변경되었습니다.');const d=new FormData(f);const therapies=[...f.querySelectorAll('input[name="therapy"]:checked')].map(x=>({therapyId:x.value,seconds:Number(x.dataset.seconds),trackingMode:x.dataset.mode}));try{await dispatch({type:'ADMIT',expectedRevision:Number(f.dataset.revision),queueId:q.id,bedId:d.get('bedId'),chart:q.chart,name:q.name,body:d.get('body'),note:d.get('note'),therapies});}catch(error){
 const refresh=f.querySelector('[data-action="office-admit-reload"]');
 if(!refresh||error.notSent||error.staleSession||[401,403,423,426].includes(error.status))throw error;
 try{await reloadQuickAdmission(refresh);}catch{throw error;}
 const current188=$('#flowAdmitForm');
 if(error.conflictReason==='bed_taken'&&current188&&current188!==f&&current188.dataset.queue===f.dataset.queue)window.RFRecovery188?.otherBeds(current188);
 toast(error.message,true,error.conflictReason==='bed_taken'?'bed189-'+f.dataset.queue:'');return true;
 }for(const err of document.querySelectorAll('#toasts [data-rf-group]'))if(err.dataset.rfGroup==='bed189-'+f.dataset.queue)err.remove();
 closeModal();selectBed(d.get('bedId'),false);toast('환자 배정과 치료 등록을 완료했습니다.');return true;}
 if(f.classList.contains('flow-estimate-form')){const d=new FormData(f),v=d.get('endTime');if(!/^\d{2}:\d{2}$/.test(v))throw Error('예상 종료 시각을 입력하세요.');const date=C.day(now()+Number(d.get('day'))*86400000),at=Date.parse(date+'T'+v+':00+09:00');await dispatch({type:'SET_CHECK_ESTIMATE',sessionId:f.dataset.session,visitId:f.dataset.visit,expectedRevision:Number(f.dataset.revision),estimatedEndAt:at});const b=state.beds.find(b=>b.visitId===f.dataset.visit);if(b)showFlowEstimates(b.id);toast('예상 종료 시각을 저장했습니다.');return true;}
 if(f.id==='flowSettingsForm'){await dispatch({type:'SET_FLOW_SETTINGS',expectedRevision:Number(f.dataset.revision),cleaningMinutes:Number(new FormData(f).get('minutes'))});closeModal();return true;}
 if(f.id==='aiBetaForm'){const d=new FormData(f);await dispatch({type:'SET_AI_BETA',expectedRevision:Number(f.dataset.revision),flags:Object.fromEntries(['input','search','analysis','translation'].map(k=>[k,d.has(k)]))});await showFlowAI('ai-beta');return true;}
 if(f.id==='flowAIForm'){await runFlowAI(f);return true;}return false;
}
document.addEventListener('change',e=>{if(e.target.id!=='flowTemplate')return;const template=state.templates.find(t=>t.id===e.target.value&&t.active),form=$('#flowAdmitForm');if(!form)return;for(const x of form.querySelectorAll('input[name="therapy"]')){const th=state.therapies.find(t=>t.id===x.value),item=template?.items.find(t=>t.therapyId===x.value);x.checked=!!item;x.dataset.seconds=item?.seconds??th.seconds;x.dataset.mode=item?.trackingMode??C.catalogMode(th);[...form.querySelectorAll('[data-flow-item]')].find(el=>el.dataset.flowItem===x.value)?.replaceChildren(document.createTextNode(x.dataset.mode==='check'?'체크':Number(x.dataset.seconds)/60+'분'));}updateReceptionTherapySearch($('#flowTherapies'));});
let flowAIDraft=null,flowVoice=null,flowAIRequest=0;
async function showFlowAI(action){flowAIRequest++;flowAIDraft=null;const flags=state.settings.aiBeta||{},kind=action.replace('ai-','');let status={ready:false};if(!IS_TRAINING&&authenticatedMode())status=await api('/api/ai/status');
 if(kind==='beta'){openModal('AI 베타 · 개별 켜기/끄기',`<p>서버 연결: <strong>${status.ready?'설정됨 · 실행 시 응답 확인':'미설정'}</strong></p><p>외부 AI에 입력 문장 또는 식별정보 없는 집계 수치를 전송합니다. 이름·차트번호는 입력하지 마세요. API 키는 서버에만 보관합니다.</p><form id="aiBetaForm" data-revision="${state.revision}">${[['input','9. 문장·음성 업무 입력'],['search','11. 자연어 현황 검색'],['analysis','12. 업무 지연 분석'],['translation','환자 안내 자유 문장 번역']].map(([k,l])=>`<label class="checkbox-line"><input type="checkbox" name="${k}" ${flags[k]?'checked':''} ${canManageStaff()?'':'disabled'}>${l}</label>`).join('')}<button class="btn primary" ${canManageStaff()?'':'disabled'}>설정 저장</button></form><p class="small">기본값 모두 꺼짐. 관리자가 병원 전체 기능을 설정합니다. 사용하려면 서버에 PT_AI_ENABLED=true, OPENAI_API_KEY, PT_AI_MODEL을 설정하고 재시작하세요. 연동 방법은 패치의 AI_BETA_SETUP.txt에 있습니다.</p>`,'ai-beta');return;}
 if(!flags[kind])throw Error('AI 베타 설정에서 이 기능을 먼저 켜세요.');if(!status.ready)throw Error('AI 서버 연결이 설정되지 않았습니다. AI 베타 설정과 패치 안내를 확인하세요.');if(kind==='input'&&!userCan('edit'))throw Error('기록 변경 권한이 필요합니다.');
 openModal(({input:'문장·음성 업무 입력',search:'자연어 현황 검색',analysis:'업무 지연 분석'})[kind]+' · 베타',`<form id="flowAIForm" data-kind="${kind}"><p>${kind==='input'?'현재 베드의 메모 추가를 지원합니다. 예: “3번 베드 메모에 보호자 동행 필요 추가”. 해석 결과를 확인하고 적용합니다.':kind==='search'?'예: “20분 넘게 기다리는 환자”, “10분 안에 사용 가능한 베드”, “현재 빈 베드”.':'최근 7일의 시간대별 대기·체류 집계를 분석합니다. 실제 원인을 확정하지 않습니다.'}</p>${kind!=='analysis'?`<label>요청 문장<textarea id="flowAIText" maxlength="500" required rows="3" placeholder="환자 이름·차트번호 없이 입력하세요"></textarea></label>${kind==='input'?'<button class="btn small" type="button" data-action="ai-voice">음성으로 입력</button><p class="small">브라우저 음성 인식은 외부 서비스로 음성을 전송할 수 있습니다. 버튼을 누르면 동의 안내 후 시작합니다.</p>':''}`:''}<label class="checkbox-line"><input type="checkbox" required>전송 내용을 확인했습니다. 외부 AI 처리를 요청합니다.</label><button class="btn primary" type="submit">${kind==='analysis'?'집계 분석':'AI 해석'}</button></form><div id="flowAIResult" role="status"></div>`,'flow-ai',true);
}
async function runFlowAI(f){const request=++flowAIRequest,epoch=sessionEpoch,kind=f.dataset.kind,btn=f.querySelector('button[type="submit"]'),revision=state.revision;flowAIDraft=null;btn.disabled=true;$('#flowAIResult').textContent='처리 중…';try{const r=await api('/api/ai/run',{method:'POST',body:JSON.stringify({kind,text:$('#flowAIText')?.value||'',consent:true})});if(request!==flowAIRequest||epoch!==sessionEpoch||modalKind!=='flow-ai'||!state.settings.aiBeta?.[kind])return;const el=$('#flowAIResult');
 if(kind==='input'){const b=state.beds.find(b=>b.number===r.result.bedNumber&&b.visitId);if(r.result.action!=='append_note'||!b||!r.result.note?.trim())throw Error('대상 베드 또는 지원하는 메모 추가 요청을 확인하세요.');if(revision!==state.revision)throw Error('현황이 변경되었습니다. 요청을 다시 확인하세요.');flowAIDraft={epoch,revision,command:{type:'APPEND_FLOW_NOTE',bedId:b.id,visitId:b.visitId,note:r.result.note}};const p=state.patients.find(p=>p.id===b.patientId);el.innerHTML=`<h3>적용 전 확인</h3><p>${esc(bedTitle(b))} · ${esc(displayName(p?.name||''))}</p><p>추가할 메모: ${esc(r.result.note)}</p><button class="btn primary" data-action="ai-apply">확인 · 메모 추가</button>`;
 }else if(kind==='search'){const result=r.result;let rows=[];if(result.action==='wait_over')rows=state.queue.filter(q=>q.status==='waiting'&&now()-q.createdAt>=result.minutes*60000).map(q=>`<p>${esc(displayName(q.name))} · ${Math.floor((now()-q.createdAt)/60000)}분 대기 <button class="btn small" data-action="assign-queue" data-id="${esc(q.id)}">배정 보기</button></p>`);else if(['free_beds','available_within'].includes(result.action))rows=state.beds.filter(b=>{const e=FLOW.estimate(state,b,now());return result.action==='free_beds'?e.kind==='ready':e.at!==null&&e.minutes<=result.minutes;}).map(b=>`<p>${esc(bedTitle(b))} · ${esc(flowEstimateText(b))} <button class="btn small" data-action="flow-open-bed" data-id="${esc(b.id)}">베드 보기</button></p>`);else throw Error('지원 범위: 대기 시간 초과·빈 베드·예상 가용 시간 검색입니다.');el.innerHTML=`<p>해석: ${esc(({wait_over:'대기 시간 이상',free_beds:'사용 가능한 빈 베드',available_within:'예상 가용 시간 이내'})[result.action])}${result.action==='free_beds'?'':' · '+result.minutes+'분'} · 검색 시각 ${esc(time(now()))}</p>${rows.join('')||'<p>해당 항목 없음</p>'}`;
 }else{el.innerHTML=`<h3>AI 분석 · 검토용</h3><p style="white-space:pre-wrap">${esc(r.result.summary)}</p><details open><summary>계산 근거 (${r.metrics.days}일, 한국 시간)</summary><div class="flow-table-wrap"><table><thead><tr><th>시간대</th><th>등록</th><th>입실</th><th>평균 대기(분)</th><th>완료 방문</th><th>평균 체류(분)</th></tr></thead><tbody>${r.metrics.rows.map(x=>`<tr><td>${esc(x.period)}</td><td>${x.arrivals}</td><td>${x.admitted}</td><td>${x.meanWait??'—'}</td><td>${x.completedVisits}</td><td>${x.meanStay??'—'}</td></tr>`).join('')}</tbody></table></div><p>${esc(r.metrics.limitations)}</p></details>`;}
 }catch(e){if(request===flowAIRequest&&epoch===sessionEpoch&&modalKind==='flow-ai')$('#flowAIResult').textContent=e.message;}finally{if(btn.isConnected)btn.disabled=false;}}
function startFlowVoice(){const SR=window.SpeechRecognition||window.webkitSpeechRecognition;if(!SR)throw Error('이 브라우저는 음성 인식을 지원하지 않습니다. 문장으로 입력하세요.');if(!confirm('브라우저 음성 인식 서비스에 음성이 전송될 수 있습니다. 환자 이름·차트번호 없이 말해주세요. 시작할까요?'))return;flowVoice?.abort();const epoch=sessionEpoch;flowVoice=new SR();flowVoice.lang='ko-KR';flowVoice.continuous=false;flowVoice.interimResults=false;flowVoice.onresult=e=>{if(epoch===sessionEpoch&&modalKind==='flow-ai'&&state.settings.aiBeta?.input&&$('#flowAIText')){$('#flowAIText').value=e.results[0][0].transcript.slice(0,500);$('#flowAIText').dispatchEvent(new Event('input',{bubbles:true}));}};flowVoice.onerror=()=>toast('음성 인식을 완료하지 못했습니다. 문장으로 입력하세요.',true);flowVoice.start();}
