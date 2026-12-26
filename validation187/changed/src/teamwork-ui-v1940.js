const TEAM=PTTeamwork;
let batchPreview=null,presenceTab=null,presenceRows=[],presenceAt=0,presenceBusy=false,presenceLastOK=0,presenceEdit=null;
function batchQueueMarkup(){
 return `<div class="batch-queue-workspace"><form id="batchQueueForm" class="batch-queue-card"><label for="batchQueueText">환자 명단</label><p class="small">한 줄에 한 명씩 최대 50명. 이름만 적거나 차트번호와 이름을 붙여넣으세요.</p><textarea id="batchQueueText" rows="7" maxlength="10000" required placeholder="가상환자A&#10;00124 가상환자B"></textarea><div class="batch-queue-actions"><button class="btn primary">등록 전 검토</button></div></form><section id="batchQueuePreview" class="batch-queue-card" aria-label="등록 전 확인"><strong>등록 전 확인</strong><p class="small">검토하면 차트와 등록 상태를 확인할 수 있습니다.</p></section></div>`;
}
function showBatchQueue(){
 if(!userCan('view')||!userCan('edit'))throw Error('환자 조회·등록 권한이 필요합니다.');
 if(!batchPreview?.pending)batchPreview=null;
 openModal('대기 환자 일괄 등록',batchQueueMarkup(),'batch-queue',true);
 if(batchPreview){
  $('#batchQueueText').value=batchPreview.raw;
  paintBatchQueue();
  const retry=$('#batchQueuePreview [data-action="batch-queue-save"]');
  retry.textContent='같은 요청으로 저장 결과 확인';
  lockBatchQueue(true);if(!batchPreview.saving)lockBatchQueue(false,true);
  retry.focus();
 }else $('#batchQueueText').focus();
}
function paintBatchQueue(){
 const d=batchPreview,review=d.review;
 const count=review.filter(r=>r.status==='등록 가능').length,held=review.filter(r=>r.error).length;
 const cards=review.map((r,i)=>{
  const checked=d.copy.has(i),record=r.chart&&!r.error&&r.status==='등록 가능'?C.recentTreatment(state,r.chart,r.name):null;
  let control='';
  if(r.status!=='등록 완료'&&!r.explicitChart&&r.candidates.length>1){
   control=`<select data-batch-match="${i}" aria-label="${i+1}행 동명이인 차트번호"><option value="">차트번호 선택</option>${r.candidates.map((p,j)=>`<option value="${j+1}" ${r.chart===p.chart?'selected':''}>${esc(displayChart(p.chart))}</option>`).join('')}</select>`;
  }else if(r.status!=='등록 완료'&&!r.explicitChart&&!r.candidates.length){
   control=`<div class="batch-chart-edit"><input id="batchChart${i}" maxlength="40" placeholder="차트번호" aria-label="${i+1}행 차트번호" value="${esc(d.entered[i]||'')}"><button class="btn small" data-action="batch-queue-chart" data-index="${i}">확인</button></div>`;
  }else if(r.chart)control=`<span class="batch-queue-chart">${esc(displayChart(r.chart))}</span>`;
  return `<div class="batch-queue-row"><div><strong>${i+1}. ${esc(displayName(r.name))}</strong><span class="batch-status" data-ready="${!r.error}">${esc(r.status)}</span></div><div>${control}${r.error&&r.error!==r.status?`<small>${esc(r.error)}</small>`:''}</div>${record?.items.length?`<label class="checkbox-line"><input type="checkbox" data-batch-copy="${i}" data-visit="${esc(record.visitId)}" ${checked?'checked':''}>이전 치료 불러오기 · ${esc(E.timestamp(record.at))}</label>`:''}</div>`;
 }).join('');
 $('#batchQueuePreview').innerHTML=`<strong>등록 전 확인</strong><p class="small" role="status">등록 가능 ${count}명 · 확인 필요 ${held}명${d.completed.size?' · 등록 완료 '+d.completed.size+'명':''}</p><div class="batch-queue-rows">${cards}</div><div class="batch-queue-actions"><button class="btn primary" data-action="batch-queue-save" ${!count?'disabled':''}>등록 가능 ${count}명 등록</button></div>`;
}
function updateBatchQueue(focus=''){
 const d=batchPreview;
 d.review=TEAM.review(state,d.rows,d.choices,d.completed);
 d.revision=state.revision;
 paintBatchQueue();
 if(focus)$(focus)?.focus();
}
function reviewBatchQueue(){
 if(batchPreview?.pending)throw Error('기존 요청의 저장 결과부터 다시 확인하세요.');
 const raw=$('#batchQueueText').value;
 if(batchPreview?.raw!==raw)batchPreview={raw,rows:TEAM.parse(raw),choices:{},entered:{},completed:new Set(),copy:new Set()};
 updateBatchQueue();
}
document.addEventListener('input',e=>{
 const el=e.target;
 if(batchPreview&&!batchPreview.pending&&typeof el.id==='string'&&/^batchChart\d+$/.test(el.id))batchPreview.entered[el.id.slice(10)]=el.value;
});
document.addEventListener('change',e=>{
 const d=batchPreview,el=e.target;
 if(!d||d.pending)return;
 if(el.dataset?.batchMatch!==undefined){
  const i=Number(el.dataset.batchMatch);
  d.choices[i]=d.review[i].candidates[Number(el.value)-1]?.chart||'';
  updateBatchQueue('[data-batch-match="'+i+'"]');
 }
 if(el.dataset?.batchCopy!==undefined){const i=Number(el.dataset.batchCopy);if(el.checked)d.copy.add(i);else d.copy.delete(i);}
});
function showEndClusters(){openModal('치료 종료 겹침 · 앞으로 3분',`<p>타이머 종료와 입력된 체크 치료 예상 시각을 기준으로 합니다. 치료 종료는 퇴실·베드 사용 가능을 뜻하지 않습니다.</p><div id="endClusterDetails"></div>`,'end-clusters',true);paintTeamwork();}
async function teamworkAction(a,el){
 if(a==='batch-queue'){showBatchQueue();return true;}
 if(a==='end-clusters'){showEndClusters();return true;}
 if(a==='batch-queue-chart'){
  const d=batchPreview,i=Number(el.dataset.index),input=$('#batchChart'+i);
  if(!d||d.pending||d.raw!==$('#batchQueueText')?.value||!input)throw Error('명단을 다시 검토하세요.');
  d.choices[i]=input.value.trim();updateBatchQueue('#batchChart'+i);return true;
 }
 if(a!=='batch-queue-save')return false;
 const d=batchPreview;
 if(!d||(!d.pending&&d.raw!==$('#batchQueueText')?.value))throw Error('입력이 변경되었습니다. 등록 전 검토를 다시 누르세요.');
 if(d.saving)return true;
 if(!d.pending){
  const dirtyChart=Object.entries(d.entered).some(([i,value])=>!d.completed.has(Number(i))&&value.trim()!==String(d.choices[i]||''));
  if(dirtyChart)throw Error('입력한 차트번호 옆 확인 버튼을 눌러 주세요.');
  const indices=[],rows=[];
  d.review.forEach((r,i)=>{
   if(r.status!=='등록 가능')return;
   const copy=$('[data-batch-copy="'+i+'"]');
   indices.push(i);rows.push({chart:r.chart,name:r.name,expectedPatientId:r.patientId,copyVisitId:copy?.checked&&!copy.disabled?copy.dataset.visit:undefined});
  });
  if(!rows.length)throw Error('등록할 수 있는 환자가 없습니다.');
  d.pending={indices,command:{type:'QUEUE_ADD_BATCH',rows,expectedRevision:d.revision},requestId:requestNonce()};
 }
 const attempt=d.pending;
 d.saving=true;
 lockBatchQueue(true);
 try{await dispatch(attempt.command,{requestId:attempt.requestId});d.pending=null;}
 catch(e){
  if(e.status||e.notSent||e.staleSession||IS_TRAINING||config.mode==='local')d.pending=null;
  if(d.pending&&el)el.textContent='같은 요청으로 저장 결과 확인';
  throw e;
 }finally{d.saving=false;lockBatchQueue(false,Boolean(d.pending));}
 for(const i of attempt.indices)d.completed.add(i);
 if(batchPreview===d){
  if(d.completed.size===d.rows.length){batchPreview=null;showQueue();}
  else updateBatchQueue();
 }
 toast(attempt.indices.length+'명을 대기에 등록했습니다.');
 return true;
}
function lockBatchQueue(saving,waiting=false){
 const draft=$('#batchQueueText');
 if(draft)draft.readOnly=saving||waiting;
 for(const control of $$('#batchQueueForm button,#batchQueuePreview :is(input,select,button)')){
  if(saving){control.dataset.batchWasDisabled=String(control.disabled);control.disabled=true;}
  else{
   const wasDisabled=control.dataset.batchWasDisabled==='true';
   control.disabled=wasDisabled||(waiting&&control.dataset.action!=='batch-queue-save');
   delete control.dataset.batchWasDisabled;
  }
 }
}
function presenceContext(el){const form=el.closest?.('form');let resources=[];if(form?.dataset.queue)resources.push('queue:'+form.dataset.queue);if(form?.dataset.bed)resources.push('bed:'+form.dataset.bed);const visit=form?.dataset.visit||el.dataset?.visit,session=state.sessions.find(t=>t.id===(form?.dataset.session||el.dataset?.id));const b=state.beds.find(b=>b.visitId&&(b.visitId===visit||b.visitId===session?.visitId));if(b)resources.push('bed:'+b.id);if(el.closest?.('#detailPanel'))resources.push('bed:'+selected);if(el.closest?.('#modalBody')&&modalKind==='add-therapy'){const id=$('#modalBody [data-action="confirm-add-therapy"]')?.dataset.id;if(id)resources.push('bed:'+id);}const patient=form?.dataset.patient||(form?.id==='editPatientForm'?form.dataset.id:null);if(patient&&state.patients.some(p=>p.id===patient))resources.push('patient:'+patient);return [...new Set(resources)].slice(0,2);}
function notePresenceActivity(e){if(!userCan('edit')||!authenticatedMode()||IS_TRAINING)return;const el=e.target;if(!el?.closest)return;const resources=presenceContext(el.closest('button')||el);if(resources.length){presenceEdit={resources,at:Date.now(),modal:modalKind||null};if(Date.now()-presenceAt>1000)presenceAt=0;}}
document.addEventListener('input',notePresenceActivity);document.addEventListener('change',notePresenceActivity);// Focusing an empty input or pressing a button is not an edit.
document.addEventListener('visibilitychange',()=>{
 if(document.hidden){clearPresenceEdit();void pollPresence();}
});
globalThis.addEventListener?.('pagehide',()=>{
 if(!presenceTab||!authenticatedMode()||!currentUser||IS_TRAINING)return;
 try{void fetch('/api/presence',{method:'POST',credentials:'same-origin',keepalive:true,headers:{'Content-Type':'application/json','X-Care-Version':RELEASE_VERSION},body:JSON.stringify({tabId:presenceTab,resources:[],station:queueCallStation})}).catch(()=>{})}catch{}
});

function clearPresenceEdit(){presenceEdit=null;presenceAt=0;}
async function pollPresence(){if(presenceBusy||Date.now()-presenceAt<5000)return;if(IS_TRAINING||!authenticatedMode()||!currentUser||!userCan('view')){presenceRows=[];presenceLastOK=0;return;}presenceAt=Date.now();presenceBusy=true;const epoch=sessionEpoch;try{presenceTab??=requestNonce();let resources=[];if(userCan('edit')&&!document.hidden&&presenceEdit&&Date.now()-presenceEdit.at<30000&&(!presenceEdit.modal||presenceEdit.modal===modalKind))resources=presenceEdit.resources.filter(r=>{const [kind,id]=r.split(':');return kind==='bed'?state.beds.some(b=>b.id===id):kind==='queue'?state.queue.some(q=>q.id===id&&q.status==='waiting'):state.patients.some(p=>p.id===id);});const r=await api('/api/presence',{method:'POST',body:JSON.stringify({tabId:presenceTab,resources,station:queueCallStation})});if(epoch===sessionEpoch){presenceRows=r.rows;presenceLastOK=Date.now();}}catch{if(epoch===sessionEpoch){presenceRows=[];presenceLastOK=0;}}finally{presenceBusy=false;}}
function presenceFor(resource){const keys=[resource];if(resource.startsWith('bed:')){const b=state.beds.find(b=>'bed:'+b.id===resource);if(b?.patientId)keys.push('patient:'+b.patientId);}return [...new Set(presenceRows.filter(r=>r.until>now()&&r.resources.some(x=>keys.includes(x))).map(r=>r.station+' · '+r.name+' 수정 중'))];}
function paintTeamwork(){if(!booted)return;const allowed=!authenticatedMode()||!!currentUser&&userCan('view');const root=$('#workStatusSurface');if(!allowed){$('#presenceStatus')?.remove();$('#endClusterBanner')?.remove();$$('.team-presence').forEach(x=>x.remove());return;}const f=TEAM.forecast(state,now());let banner=$('#endClusterBanner');if(root&&!banner){banner=document.createElement('button');banner.id='endClusterBanner';banner.className='team-end-banner';banner.dataset.action='end-clusters';root.append(banner);}if(banner){banner.hidden=f.beds.length<2;banner.textContent='앞으로 3분 · '+f.beds.length+'개 베드에서 '+f.events.length+'개 치료 종료 예정 · 상세 보기';}
 const detail=$('#endClusterDetails');if(detail){detail.innerHTML=`<section class="ui-summary-card"><span class="eyebrow">앞으로 3분</span><h3>${f.beds.length}개 베드 · ${f.events.length}개 치료</h3><div class="ui-status-list">${f.events.map(x=>'<p>'+esc(String(x.number))+'번 · '+esc(x.label)+'<strong>'+time(x.at)+(x.estimated?' · 입력한 예상':' · 타이머')+'</strong></p>').join('')||'<div class="ui-empty-state">3분 안에 종료 예정인 치료가 없습니다.</div>'}</div><p class="small">등록된 모든 미완료 치료의 종료 예상이 3분 이내인 베드: ${esc(f.allDone.join(', ')||'없음')}<br>실제 종료·퇴실은 별도로 확인하세요.</p></section><section class="ui-summary-card ui-review-card"><h3>시간 미정 또는 확인 필요 <span class="pill amber">${f.unknown.length}개</span></h3><div class="ui-status-list">${f.unknown.map(x=>'<p><span>'+esc(String(x.number))+'번 · '+esc(x.label)+'</span><span class="pill amber">'+esc(x.reason)+'</span></p>').join('')||'<div class="ui-empty-state">확인이 필요한 치료가 없습니다.</div>'}</div></section>`;}
 if(Date.now()-presenceLastOK>20000)presenceRows=[];
 const nav=$('#workTreatmentSignals');if(nav&&authenticatedMode()){let status=$('#presenceStatus');if(!status){status=document.createElement('p');status.id='presenceStatus';status.className='small';nav.append(status);}const presenceOK=presenceLastOK&&Date.now()-presenceLastOK<20000;status.dataset.state=presenceOK?'connected':'checking';status.textContent=presenceOK?'동시 작업 · 연결 정상':'동시 작업 · 연결 확인 중';status.title='다른 직원의 작업 상태를 표시하는 연결 상태';}
 for(const row of $$('.queue-row,.fd-patient')){const button=row.querySelector('[data-queue]');if(!button)continue;const labels=presenceFor('queue:'+button.dataset.queue);let tag=row.querySelector('.team-presence');if(!labels.length){tag?.remove();continue;}if(!tag){tag=document.createElement('div');tag.className='team-presence';(row.querySelector('.grow,.fd-patient-copy')||row).append(tag);}tag.textContent=labels.join(' / ');}

 for(const card of $$('.bed-card')){const id=card.dataset.id||card.dataset.bed,labels=presenceFor('bed:'+id);let tag=card.querySelector('.team-presence');if(!labels.length){tag?.remove();continue;}if(!tag){tag=document.createElement('div');tag.className='team-presence';card.append(tag);}tag.textContent=labels.join(' / ');}
 const panel=$('#detailPanel .panel-body');if(panel){let tag=panel.querySelector('.team-presence');const labels=presenceFor('bed:'+selected);if(labels.length){if(!tag){tag=document.createElement('div');tag.className='team-presence';panel.prepend(tag);}tag.textContent=labels.join(' / ')+' · 저장 전 확인';}else tag?.remove();}
 const modal=$('#modalBody');if(modal&&$('#modal').open){const resources=[...modal.querySelectorAll('form')].flatMap(el=>presenceContext(el));if(modalKind==='add-therapy')resources.push(...presenceContext(modal));const labels=[...new Set(resources.flatMap(presenceFor))];let tag=modal.querySelector(':scope > .team-presence');if(labels.length){if(!tag){tag=document.createElement('div');tag.className='team-presence';modal.prepend(tag);}tag.textContent=labels.join(' / ')+' · 다른 직원과 확인 후 저장하세요.';}else tag?.remove();}
}
