/* Shared daily-register template, with explicit save and no EMR access. */
const J=PTJournal;
let journalTo=null,journalOnlyDischarged=false,journalHeaders=true,journalDraft=null,journalExpected=0;
const FIELD_LABELS={date:'날짜',number:'번호',chart:'차트번호',name:'성함',start:'시작',end:'종료',therapy:'치료 항목',note:'기타 메모',body:'치료 부위',staff:'담당자',status:'입퇴실 상태'};
function journalRange(){return {from:reportDate,to:journalTo&&journalTo>=reportDate?journalTo:reportDate};}
function currentJournal(mask=exportMasked()){const d=journalRange();return J.build(state,d.from,d.to,now(),{privacy:mask,onlyDischarged:journalOnlyDischarged});}
function journalTable(r,{tools=false,limit=null,fit=false}={}){
 const rows=limit?r.rows.slice(-limit):r.rows,spans=J.dateSpans(rows),merge=r.template.mergeDates,fitWidth=fit?PTLayout8.compareMinimum(r.columns):0;
 return `<div class="${fit?'r8-journal-title':'journal-title'}">${esc(r.title)}</div><table class="${fit?'r8-compare-table':'data-table clinic-register'}"><colgroup>${r.columns.map(c=>fit?`<col style="width:${PTLayout8.compareMinimum([c])/Math.max(1,fitWidth)*100}%">`:`<col style="width:${c.width}ch;min-width:${Math.min(c.width,16)}ch">`).join('')}${tools?'<col style="width:170px">':''}</colgroup><thead><tr>${r.headers.map(h=>'<th>'+esc(h)+'</th>').join('')}${tools?'<th class="journal-tool">관리</th>':''}</tr></thead><tbody>${rows.map((g,idx)=>`<tr data-journal-row="${esc(g.key)}" data-journal-date="${esc(g.date)}" class="${g.isFree?'free-register-row':''}">${g.values.map((v,i)=>{const c=r.columns[i];if(c.kind==='date'&&merge&&!spans.has(idx))return '';return `<td ${c.kind==='date'&&merge?`rowspan="${spans.get(idx)}" data-date="${esc(g.date)}"`:''} class="${c.kind==='date'?'journal-date-merged':c.kind==='note'?'journal-note':c.kind==='chart'?'journal-chart':''} ${g.editedFields?.includes(c.id)?'edited-cell':''}" title="${esc(v)}">${c.kind==='name'?reportPatientName(g.patientId,v,g.lastVisitId,g.date):c.kind==='note'?`<span class="journal-note-text">${esc(v)}</span>`:esc(v)}</td>`;}).join('')}${tools?`<td class="journal-tool">${editIndicator(g)}<div class="journal-row-actions">${registerEditButton(g)}<button class="btn small" data-action="journal-details" data-id="${esc(g.lastVisitId)}" aria-label="${esc(g.name)} 원본 기타 상세">상세</button><button class="btn small" data-action="journal-note" data-id="${esc(g.lastVisitId)}" aria-label="${esc(g.name)} 기록표 추가 메모">메모</button><button class="btn small ${g.hasFree?'green':''}" data-action="visit-free" data-visit="${esc(g.lastVisitId)}" aria-label="${esc(g.name)} Free 설정">${g.hasFree?'☑ Free':'□ Free'}</button></div></td>`:''}</tr>`).join('')}</tbody></table>${rows.length?'':'<div class="no-data">이 기간의 입실 기록이 없습니다.</div>'}`;
}
function sideJournalHTML(r){
 const col=(kind)=>r.columns.findIndex(c=>c.kind===kind);
 const name=col('name'),chart=col('chart'),start=col('start'),end=col('end'),note=col('note'),body=col('body');
 const therapies=r.columns.map((c,i)=>({c,i})).filter(x=>x.c.kind==='therapy');
 return `<div class="side-journal-head"><strong>${esc(r.title)} · 일일 치료 일지</strong></div><p class="side-journal-intro">화면 맞춤 보기 · 원본 기록표의 열·O/X 및 메모 값을 그대로 가져와 재배치합니다.</p><div class="side-journal-rows">${r.rows.slice(-12).reverse().map(g=>{
  const value=i=>i<0?'':String(g.values[i]??'');
  const items=therapies.filter(x=>value(x.i)).map(x=>`<span class="side-journal-mark" title="${esc(x.c.label)}: ${esc(value(x.i))}"><b>${esc(x.c.label)}</b><em>${esc(value(x.i))}</em></span>`).join('');
  return `<article class="side-journal-row" data-journal-row="${esc(g.key)}" data-journal-date="${esc(g.date)}"><div class="side-journal-identity">${reportPatientName(g.patientId,value(name),g.lastVisitId,g.date)}<small>차트 ${esc(value(chart))}</small><span class="side-journal-clock">${esc(value(start)||'--:--')} ~ ${esc(value(end)||g.status||'--:--')}</span></div><div class="side-journal-values">${items||'<span class="side-journal-empty">치료 등록 없음</span>'}${body>=0&&value(body)?`<span class="side-journal-body" title="${esc(value(body))}">${esc(value(body))}</span>`:''}</div>${note>=0&&value(note)?`<p class="side-journal-note" title="${esc(value(note))}">${esc(value(note))}</p>`:''}</article>`;
 }).join('')||'<div class="no-data">이 날짜의 기록이 없습니다.</div>'}</div>${r.rows.length>12?'<p class="side-journal-intro">최근 12행 표시 · 전체 행은 원본 표에서 확인하세요.</p>':''}`;
}
function dailyJournalPatientCounts(report,basis='registered'){
 const counts={total:new Set(),manual:new Set(),shockwave:new Set(),spray:new Set()};
 for(const row of report.rows){
  if(!row.patientId)continue;
  if(basis==='registered')counts.total.add(row.patientId);
  for(const treatment of row.sessions){
   if(['cancelled','removed'].includes(treatment.status))continue;
   if(basis==='performed'&&!(C.trackingMode(treatment)==='check'?C.checked(treatment):Number.isFinite(treatment.startedAt)))continue;
   counts.total.add(row.patientId);
   const kind=C.services.kind(treatment);
   if(['manual','shockwave','spray'].includes(kind))counts[kind].add(row.patientId);
  }
 }
 return Object.fromEntries(Object.entries(counts).map(([key,ids])=>[key,ids.size]));
}
function dailyPatientCountsHTML(report){
 const keys=P.dailyPatientCounts(displayPrefs.dailyPatientCounts);
 const basis=displayPrefs.dailyPatientBasis||'registered';
 const arrivals=dailyJournalPatientCounts(report,'registered').total;
 const metrics=keys.filter(key=>key!=='total'||basis==='performed');
 const counts=metrics.length?dailyJournalPatientCounts(report,basis):{};
 const label=report.from===report.to?'일일 내원':'기간 내원';
 return `<span class="daily-arrival-total">${label} <strong>${arrivals}명</strong></span>`+
  (metrics.length?`<small>${basis==='performed'?'시행 기준':'등록 기준'}</small>`:'')+
  metrics.map(key=>`<span>${P.DAILY_PATIENT_LABELS[key]} <strong>${counts[key]}명</strong></span>`).join('');
}
function renderReport(){
 if(!state)return;
 const d=J.build(state,reportDate,reportDate,now(),{privacy:workPrefs.privacy});
 $('#dailyPatientCounts').innerHTML=dailyPatientCountsHTML(d);
 $('#reportDate').value=reportDate;$('#reportTitle').textContent='일일 물리치료 기록';
 $('#dailyTable').innerHTML=sideJournalHTML(d);$('#dailyCount').textContent=d.rows.length+'행'+(d.rows.length>12?' · 최근 12행 · 원본 표에서 전체 보기':' · 원본 값 유지');
 if(modalKind==='report'){
  const r=reportMode==='journal'?currentJournal():d;
  $('#fullDailyPatientCounts').innerHTML=dailyPatientCountsHTML(r);
  if(reportMode==='journal'){$('#fullReportTable').innerHTML=journalTable(r,{tools:true});$('#legacyJournalView').innerHTML=legacyJournalHTML(r.from,r.to,r.privacy);$('#fullReportCount').textContent=r.rows.length+'행 · '+(r.template.groupBy==='visit'?'방문별':'환자·날짜별');$('#journalLegend').textContent=J.legend(r);const status=$('#registerEditStatus');if(status){status.className='notice '+(r.staleEdits?'red':'');status.textContent=r.staleEdits?'원본 또는 양식이 바뀐 출력 수정 '+r.staleEdits+'행이 있습니다. 내용 수정에서 다시 검토해야 복사·Excel 저장이 가능합니다.':r.editedRows?'출력 수정 '+r.editedRows+'행 적용 중 · 원본 상세는 유지합니다.':'각 행의 내용 수정으로 Excel·복사 전에 출력값을 고칠 수 있습니다. 원본 치료 기록은 유지합니다.';}}
  else {$('#legacyJournalView').replaceChildren();const rows=reportSessions(),g=S.groups(state,reportDate,now(),{privacy:exportMasked()});$('#fullReportTable').innerHTML=reportMode==='summary'?summaryTableHTML(g):tableHTML(rows,true);$('#fullReportCount').textContent=g.length+'명 / '+rows.length+'건';}
 }
 renderMobileReport();
}
function showReport(){
 if(reportMode==='journal'){const d=journalRange();try{J.dates(d.from,d.to);}catch{journalTo=reportDate;}}
 const d=journalRange(),tpl=J.template(state),journal=reportMode==='journal';
 openModal('일일 물리치료 기록',`<div class="journal-top"><div class="journal-date-fields"><div class="journal-date-field"><label for="fullReportDate">시작일</label><input type="date" id="fullReportDate" value="${reportDate}"></div><div class="journal-date-field"><label for="journalEndDate">종료일</label><input type="date" id="journalEndDate" value="${journal?d.to:reportDate}" ${journal?'':'disabled'}></div><button class="btn small" data-action="journal-week" ${journal?'':'disabled'}>이번 주 · 월~토</button><span class="muted small" id="fullReportCount"></span></div><div class="report-export-buttons"><button class="btn soft" data-action="work19-compare">두 날짜 비교</button><button class="btn primary" data-action="copy-report">${icon('copy')}표 복사</button><button class="btn green" data-action="xlsx">${icon('download')}Excel 저장</button><button class="btn" data-action="journal-settings">${icon('settings')}기록표 양식 설정</button></div></div>
 <div id="fullDailyPatientCounts" class="daily-patient-counts" aria-label="조회 기간 내원 인원"></div>
 ${journal&&canManageStaff()&&!IS_TRAINING?'<button class="btn small" data-action="legacy-journal-open">과거 Excel 일지 가져오기</button>':''}<div class="journal-options"><label>보기<select id="reportView"><option value="journal" ${journal?'selected':''}>병원 기록표 · 치료별 O/X</option><option value="summary" ${reportMode==='summary'?'selected':''}>기존 환자별 한 줄 요약</option><option value="detail" ${reportMode==='detail'?'selected':''}>기존 치료별 상세 기록</option></select></label>${journal?`<label class="checkbox-line"><input type="checkbox" id="journalHeaders" ${journalHeaders?'checked':''}>복사할 때 열 제목 포함</label><label class="checkbox-line"><input type="checkbox" id="journalOnlyDischarged" ${journalOnlyDischarged?'checked':''}>퇴실 완료만 보기</label>`:'<span class="small muted">기존 보기·내보내기는 시작일 하루 기준입니다.</span><button class="btn small" data-action="copy-summary-line">한 줄 문장 복사</button>'}</div>
 ${journal?`<div class="notice journal-legend"><strong id="journalLegend"></strong><br>시작·종료: ${J.timeBasisDescription(tpl.timeBasis)} / 같은 날 재방문: ${tpl.groupBy==='visit'?'별도 행':'한 행 합산'}. 이지스 접수·수납 시각과 자동 연동된 값이 아닙니다.</div>`:'<div class="notice">기존 치료별 상세·시간 변경 이력은 그대로 보존됩니다. 요약의 분은 앱 타이머 누적 진행시간이며 장비 출력을 측정한 값이 아닙니다.</div>'}
 ${exportPrivacyControls()}${journal?'<div class="notice" id="registerEditStatus" role="status"></div>':'<div class="notice amber">이 보기는 원본 치료 기록입니다. 병원 기록표에서 저장한 출력 수정은 병원 기록표의 복사·Excel에만 반영됩니다.</div>'}<div class="mobile-record-toggle" id="mobileRecordToggle"><button class="btn" data-action="mobile-record-layout" data-value="cards">환자별 카드</button><button class="btn" data-action="mobile-record-layout" data-value="table">원래 표 보기</button></div><div class="mobile-record-cards" id="mobileRecordCards"></div><div class="table-wrap report-full" id="fullReportTable"></div><div id="legacyJournalView"></div><div class="between"><p class="small">기존 시트의 빈 첫 셀에 붙여넣으세요. 제목을 이미 만들었다면 ‘열 제목 포함’을 끕니다.<br>표 복사는 값·열 순서만 전달하며 날짜는 각 행에 반복됩니다. 날짜 셀 병합까지 구글 시트에 옮기려면 Excel 파일을 가져오세요.</p><button class="btn small" data-action="egis-info">이지스 연동 안내</button></div>`,'report',true);
 $('#modal').classList.add('journal-wide');renderReport();
}
async function copyReport(){if(checkShortVisitReview('copy'))return;if(reportMode!=='journal')return copyLegacyReport();const r=currentJournal();if(!r.rows.length){toast('선택한 기간에 기록이 없습니다.');return;}await copyText(J.tsv(r,{headers:journalHeaders}),r.rows.length+'행 복사 완료 · 기존 시트의 첫 빈 셀에 붙여넣으세요.');}
let exporting193=false;
async function sheet193(report,source){
 if(typeof Worker!=='function'||location.protocol==='file:'||IS_TRAINING||report.rows.length<20)return J.workbook(report,source);
 const visits=new Set(report.rows.flatMap(g=>g.visits.map(v=>v.id)));
 const journalEdits=(source.journalEdits||[]).filter(e=>e.visitIds.some(id=>visits.has(id)));
 const sessions=source.sessions.filter(t=>visits.has(t.visitId));
 const persons=new Set([...journalEdits,...sessions].map(t=>t.patientId));
 const part={sessions,journalEdits,visits:source.visits.filter(v=>visits.has(v.id)),patients:source.patients.filter(p=>persons.has(p.id))};
 let w,timer;
 try{
  w=new Worker('/journal-worker193.js');
  return await new Promise((yes,no)=>{
   timer=setTimeout(no,60000);
   w.onerror=w.onmessageerror=()=>no();
   w.onmessage=e=>e.data instanceof Blob&&e.data.size?yes(e.data):no();
   w.postMessage({report,part});
  });
 }catch{return J.workbook(report,source)}
 finally{clearTimeout(timer);w?.terminate()}
}
async function exportXlsx(){if(checkShortVisitReview('xlsx'))return;if(reportMode!=='journal')return exportLegacyXlsx();const r=currentJournal();if(!r.rows.length){toast('선택한 기간에 기록이 없습니다.');return;}if(exporting193){toast('기록표를 만드는 중입니다.');return}
 const epoch=sessionEpoch,rev=state.revision;exporting193=true;
 try{
 const file=await sheet193(r,state);
 if(epoch!==sessionEpoch)return;
 if(rev!==state.revision||r.privacy!==exportMasked()){toast('기록 또는 가림 설정이 변경됐습니다. 확인 후 다시 내보내세요.',true);return}
 download(file,'물리치료기록_'+r.from+(r.to!==r.from?'_'+r.to:'')+(r.privacy?'_가림':'')+'.xlsx');toast('병원 기록표·원본 상세·양식 안내'+((state.journalEdits||[]).some(e=>r.rows.some(g=>g.visits.some(v=>e.visitIds.includes(v.id))))?'·출력 수정 이력':'')+'을 저장했습니다. Excel은 암호화되지 않습니다.');
 }catch(e){if(epoch===sessionEpoch)toast('기록표를 만들지 못했습니다. 조회 기간과 출력 수정 내역을 확인하세요.',true)}
 finally{exporting193=false}
}
function showJournalSettings(fresh=true){
 if(fresh){journalDraft=J.template(state);journalExpected=state.settings.recordTemplate?.updatedAt||0;}
 const can=canManageStaff();
 openModal('병원 기록표 양식 설정',`<p>표의 열 이름·순서·표시·치료 연결을 변경합니다. <strong>치료 항목 자체와 과거 상세 기록은 바꾸지 않습니다.</strong> 간섭파치료는 기본적으로 <strong>기타에 간섭파 O</strong>로 표시됩니다. 레이저·심층열 등의 칸에 연결하려면 해당 열의 <strong>원본 연결</strong>에서 간섭파치료를 선택하세요. 저장하면 같은 서버의 모든 PC가 이 양식을 사용합니다.</p>${can?'':'<div class="notice amber">양식은 조회할 수 있지만 저장은 관리자만 가능합니다.</div>'}<form id="journalTemplateForm"><div class="form-two"><div class="field"><label>행 묶음<select id="journalGroup"><option value="patient-day" ${journalDraft.groupBy==='patient-day'?'selected':''}>같은 환자 · 같은 입실일은 한 행</option><option value="visit" ${journalDraft.groupBy==='visit'?'selected':''}>한 번 방문할 때마다 별도 행</option></select></label></div><div class="field"><label>시작·종료의 기준<select id="journalTime"><option value="visit" ${journalDraft.timeBasis==='visit'?'selected':''}>리포움 플로우 입실 시각 / 퇴실 시각</option><option value="therapy" ${journalDraft.timeBasis==='therapy'?'selected':''}>첫 치료 시작 / 마지막 치료 종료</option><option value="therapy-discharge" ${journalDraft.timeBasis==='therapy-discharge'?'selected':''}>첫 치료 시작 / 퇴실</option><option value="visit-therapy" ${journalDraft.timeBasis==='visit-therapy'?'selected':''}>입실 / 마지막 치료 종료</option></select></label></div></div><div class="notice">표층열 외 치료의 <strong>수동 시행 체크 시각</strong>도 첫 치료 시작 시각의 대용으로 사용할 수 있습니다. 이 시각은 <strong>실제로 측정한 치료 시작시간이 아닌 직원의 확인 시각</strong>입니다. 미체크 치료는 시작으로 처리하지 않습니다.</div><div class="journal-mark-options"><label>직원 확인 완료 기호<input id="journalDone" maxlength="8" value="${esc(journalDraft.doneMark)}"></label><label>미시행 취소 기호<input id="journalSkipped" maxlength="8" value="${esc(journalDraft.skipMark)}"></label><label class="checkbox-line"><input type="checkbox" id="journalMerge" ${journalDraft.mergeDates?'checked':''}>웹·Excel 날짜 셀 합치기</label><label class="checkbox-line"><input type="checkbox" id="journalUnmapped" ${journalDraft.includeUnmapped?'checked':''}>표 밖 치료를 기타에 표시</label></div>
 <div class="journal-note-settings"><label for="journalNoteMode"><strong>기타 칸 표시 방식</strong></label><select id="journalNoteMode"><option value="concise" ${(journalDraft.noteMode||'concise')==='concise'?'selected':''}>간단 요약 · 표 밖 치료 + 일지 메모 (기본)</option><option value="memo" ${journalDraft.noteMode==='memo'?'selected':''}>메모만 · Free와 일지 메모</option><option value="detailed" ${journalDraft.noteMode==='detailed'?'selected':''}>상세 표시 · 기존처럼 세부 내용 포함</option></select><p class="small">기본 화면에는 비용·타수·시간·반복 설명을 넣지 않습니다. ‘메모’에서 작성한 일지 메모가 입실 메모보다 우선합니다. 원본은 행의 ‘상세’와 Excel ‘기타 상세’에 남습니다. Free 표시는 끌 수 없습니다.</p></div><div class="journal-note-settings"><label class="checkbox-line"><input type="checkbox" id="journalUseAbbreviations" ${journalDraft.useAbbreviations?'checked':''}>일일 일지·표 복사·Excel에서 약어 사용</label><div class="form-two"><div class="field"><label for="journalAbbrManual">도수치료</label><input id="journalAbbrManual" maxlength="12" value="${esc(journalDraft.abbreviations.manual)}" placeholder="도수"></div><div class="field"><label for="journalAbbrShockwave">체외충격파치료</label><input id="journalAbbrShockwave" maxlength="12" value="${esc(journalDraft.abbreviations.shockwave)}" placeholder="ESWT"></div><div class="field"><label for="journalAbbrSpray">신장분사치료</label><input id="journalAbbrSpray" maxlength="12" value="${esc(journalDraft.abbreviations.spray)}" placeholder="신분"></div><div class="field"><label for="journalAbbrFree">Free</label><input id="journalAbbrFree" maxlength="12" value="${esc(journalDraft.abbreviations.free)}" placeholder="F"></div></div><p class="small">약어는 일지의 자동 요약·열 제목·출력에만 적용됩니다. 원본 치료명·환자 메모·시행 이력은 변경하지 않습니다. 기존에 직접 바꾼 열 이름은 그대로 유지됩니다.</p></div><div class="journal-columns-wrap"><div class="journal-column-head"><span>표시</span><span>열 제목</span><span>원본 연결 (치료는 복수 선택 가능)</span><span>너비</span><span>순서 / 삭제</span></div><div id="journalColumns"></div></div>
 <div class="journal-add"><select id="journalAddKind"><option value="therapy">치료 항목 열 추가</option>${C.RECORD_KINDS.filter(k=>k!=='therapy').map(k=>`<option value="${k}">${FIELD_LABELS[k]} 열 추가</option>`).join('')}</select><button type="button" class="btn" data-action="journal-add">${icon('plus')}열 추가</button><button type="button" class="btn" data-action="journal-reset">첨부 양식 기본값</button></div><div class="notice">빈칸은 ‘치료를 등록하지 않음’입니다. <strong>타이머 시작 버튼을 한 번이라도 누른 항목은 진행 중·중단 여부와 상관없이 일지에 O를 표시</strong>합니다. O는 종료 확인이나 수납·청구 완료를 뜻하지 않습니다. <strong>O/X의 병원 내 의미가 이 기준과 다르면 실제 사용 전에 맞춰야 합니다.</strong><br>서로 다른 치료를 한 열에 연결한 경우에는 각각의 일지 표시 상태를 함께 보여줍니다. 성함·차트번호 열은 반드시 표시합니다.</div><div class="modal-footer"><button type="button" class="btn" data-action="report">취소 · 기록표로</button><button type="submit" class="btn primary" ${can?'':'disabled'}>양식 저장 · 모든 PC 적용</button></div></form>`,'journal-settings',true);$('#modal').classList.add('journal-wide');paintJournalColumns();
}
function paintJournalColumns(){
 $('#journalColumns').innerHTML=journalDraft.columns.map((c,i)=>`<div class="journal-column-row" data-column="${esc(c.id)}"><label><input type="checkbox" data-column-field="enabled" ${c.enabled?'checked':''} aria-label="${esc(c.label)} 표시"></label><input data-column-field="label" value="${esc(c.label)}" maxlength="30" aria-label="${esc(c.label)} 열 제목">${c.kind==='therapy'?`<select multiple data-column-field="therapyIds" aria-label="${esc(c.label)} 치료 연결">${state.therapies.map(t=>`<option value="${esc(t.id)}" ${c.therapyIds.includes(t.id)?'selected':''}>${esc(t.name)}${t.active?'':' (사용중지)'}</option>`).join('')}</select>`:`<span class="journal-source">${FIELD_LABELS[c.kind]} · 원본 유지</span>`}<input type="number" min="8" max="50" step="1" data-column-field="width" value="${c.width}" aria-label="${esc(c.label)} 열 너비"><div class="journal-column-buttons"><button type="button" class="btn small" data-action="journal-up" data-id="${esc(c.id)}" ${i===0?'disabled':''} aria-label="${esc(c.label)} 위로">↑</button><button type="button" class="btn small" data-action="journal-down" data-id="${esc(c.id)}" ${i===journalDraft.columns.length-1?'disabled':''} aria-label="${esc(c.label)} 아래로">↓</button><button type="button" class="btn small danger" data-action="journal-delete" data-id="${esc(c.id)}" aria-label="${esc(c.label)} 열 삭제">×</button></div></div>`).join('');
}
function captureJournalDraft(){if(!$('#journalTemplateForm'))return;journalDraft.noteMode=$('#journalNoteMode').value;journalDraft.useAbbreviations=$('#journalUseAbbreviations').checked;journalDraft.abbreviations={manual:$('#journalAbbrManual').value.trim(),shockwave:$('#journalAbbrShockwave').value.trim(),spray:$('#journalAbbrSpray').value.trim(),free:$('#journalAbbrFree').value.trim()};journalDraft.groupBy=$('#journalGroup').value;journalDraft.timeBasis=$('#journalTime').value;journalDraft.doneMark=$('#journalDone').value;journalDraft.skipMark=$('#journalSkipped').value;journalDraft.mergeDates=$('#journalMerge').checked;journalDraft.includeUnmapped=$('#journalUnmapped').checked;for(const row of $$('#journalColumns [data-column]')){const c=journalDraft.columns.find(x=>x.id===row.dataset.column);for(const el of row.querySelectorAll('[data-column-field]')){const k=el.dataset.columnField;c[k]=k==='enabled'?el.checked:k==='width'?Number(el.value):k==='therapyIds'?[...el.selectedOptions].map(o=>o.value):el.value;}}}
function showRecordNote(id){const v=state.visits.find(v=>v.id===id);if(!v)return;if(workPrefs.privacy&&!confirm('추가 메모에는 원본 환자정보가 포함될 수 있습니다. 메모 편집창을 열까요?'))return;openModal('일지에 표시할 메모',`<p>${esc(displayName(state.patients.find(p=>p.id===v.patientId)?.name||v.name))} · ${esc(E.timestamp(v.admittedAt))} 입실<br>같은 날 재방문을 합친 행에서는 <strong>가장 최근 방문에 추가 메모</strong>를 저장합니다.</p><form id="journalNoteForm" data-id="${esc(v.id)}" data-version="${v.recordNoteAt||0}"><div class="field"><label for="journalNote">기타에 간단히 표시할 메모 (500자 이내)</label><textarea id="journalNote" maxlength="500" rows="5" placeholder="예: 다음 방문 시 부위 재확인">${esc(v.recordNote||'')}</textarea></div><div class="notice">간단 요약·메모만 모드에서는 이 방문의 입실 메모 대신 지금 작성한 일지 메모를 표시합니다. 원본 입실·치료 메모와 변경 이력은 남습니다. Free는 문구만 쓰지 말고 별도의 Free 체크를 사용하세요.</div><button class="btn primary full" type="submit">일지 메모 저장</button></form>`,'journal-note');}
const EGIS_INQUIRY=`병원 내부망에서만 사용하는 리포움 플로우(RE:FOUM FLOW)과 이지스 전자차트의 읽기 전용 연동을 검토하고 있습니다.\n1. 현재 사용 중인 이지스 제품/버전에서 외부 프로그램용 공식 API, 연동 모듈, 읽기 전용 인터페이스를 제공하나요?\n2. 환자 차트번호·이름, 당일 접수/방문 ID, 물리치료 처방 코드·명칭·처방 상태·변경/취소 시각을 받을 수 있나요?\n3. API가 없다면 해당 항목을 병원 승인하에 CSV/Excel로 내보내거나 제공받을 수 있나요?\n4. 인증/접근권한, 업체 승인·비용, 호출 제한, 테스트 환경·비식별 샘플과 명세를 부탁드립니다.\n5. 첫 단계는 이지스→현황판의 조회·대기 목록 반영만 필요합니다. 치료 완료·청구 정보를 이지스에 다시 쓰는 연동은 별도 검증 전 하지 않습니다.\n주민등록번호·전화번호·주소 등 불필요한 항목은 연동 대상이 아닙니다.`;
function showEgisInfo(){openModal('이지스 전자차트 연동 · 현재 미연결',`<div class="notice amber"><strong>이지스와 연결된 상태가 아닙니다.</strong> 리포움 플로우는 이지스 계정·DB·네트워크를 읽거나 수정하지 않습니다. 먼저 공급업체가 제공하는 공식 인터페이스와 병원의 사용 권한을 확인해야 합니다.</div><p>공식 제품 소개에는 이지스 자체 펜차트의 환자목록 연동 사례가 있지만, 이 웹앱에 외부 읽기 API를 제공한다는 뜻은 아닙니다. 공개 확인만으로 사용자 병원의 버전·연동 권한은 판단할 수 없습니다.</p><div class="notice">권장 1단계: <strong>당일 접수/처방을 읽기 전용으로 받아 확인 → 대기 목록에 반영</strong>.<br>처방 취소·변경, 중복 수신, 환자 식별을 검증하고 타이머는 자동 시작하지 않는 방향입니다.</div><p><strong>이지스헬스케어 고객센터: 1522-2001</strong><br>확인 출처: <a href="https://eghishc.co.kr/homepage/sub_06.jsp" target="_blank" rel="noopener noreferrer">공식 문의 안내</a> · <a href="https://show.eghis.co.kr/penchart/" target="_blank" rel="noopener noreferrer">펜차트 소개</a></p><button class="btn primary" data-action="copy-egis-inquiry">${icon('copy')}공급업체에 보낼 문의 문구 복사</button><p class="small">실제 환자명·차트번호·진료정보·DB 비밀번호를 채팅으로 보내지 마세요. 열 제목과 가상 데이터로 된 출력 샘플 또는 공식 명세로 다음 작업을 검토합니다. 현재 CSV/Excel 가져오기나 실시간 EMR API 연결은 포함하지 않았습니다.</p>`,'egis-info');}
async function journalAction(a,el){
 if(a==='legacy-journal-open'){showLegacyJournalImport();return true;}
 if(a==='legacy-journal-preview'){await previewLegacyJournal();return true;}
 if(a==='legacy-journal-save'){await saveLegacyJournal();return true;}
 if(await shortVisitAction(a,el))return true;
 if(a==='journal-details'){showJournalDetails(el.dataset.id);return true;}
 if(a==='user-guide'){showFullGuide();return true;}
 if(a==='journal-settings'){showJournalSettings();return true;}
 if(a==='journal-week'){const d=new Date(C.day(now())+'T00:00:00Z');d.setUTCDate(d.getUTCDate()-((d.getUTCDay()+6)%7));reportDate=d.toISOString().slice(0,10);journalTo=new Date(d.getTime()+5*86400000).toISOString().slice(0,10);reportFollowToday=false;showReport();return true;}
 if(a==='journal-note'){showRecordNote(el.dataset.id);return true;}
 if(a==='egis-info'){showEgisInfo();return true;}
 if(a==='copy-egis-inquiry'){await copyText(EGIS_INQUIRY,'이지스 연동 문의 문구를 복사했습니다.');return true;}
 if(['journal-up','journal-down','journal-delete','journal-add','journal-reset'].includes(a)){
  if(!canManageStaff())throw Error('관리자만 양식을 변경할 수 있습니다.');captureJournalDraft();
  const i=journalDraft.columns.findIndex(c=>c.id===el.dataset.id);
  if(a==='journal-reset'){if(confirm('저장 전 양식을 첨부 이미지의 기본 열 구성으로 되돌릴까요?'))journalDraft=C.defaultRecordTemplate();showJournalSettings(false);}
  else if(a==='journal-add'){if(journalDraft.columns.length>=30)throw Error('최대 30개 열까지 지원합니다.');const kind=$('#journalAddKind').value,th=state.therapies.find(t=>t.active)||state.therapies[0];if(kind==='therapy'&&!th)throw Error('치료 항목을 먼저 등록하세요.');journalDraft.columns.push({id:'col-'+C.uuid(),kind,label:FIELD_LABELS[kind],enabled:true,width:kind==='note'?32:12,therapyIds:kind==='therapy'?[th.id]:[]});paintJournalColumns();}
  else if(i>=0){if(a==='journal-delete')journalDraft.columns.splice(i,1);else {const j=i+(a==='journal-up'?-1:1);if(j>=0&&j<journalDraft.columns.length)[journalDraft.columns[i],journalDraft.columns[j]]=[journalDraft.columns[j],journalDraft.columns[i]];}paintJournalColumns();}return true;
 }
 return false;
}
async function journalSubmit(f){
 if(f.id==='journalTemplateForm'){captureJournalDraft();C.validateRecordTemplate(journalDraft,state.therapies);await dispatch({type:'SET_RECORD_TEMPLATE',template:journalDraft,expectedUpdatedAt:journalExpected});reportMode='journal';showReport();toast('기록표 양식을 서버에 저장했습니다. 원본 치료 기록은 유지됩니다.');return true;}
 if(f.id==='journalNoteForm'){await dispatch({type:'SET_RECORD_NOTE',visitId:f.dataset.id,note:$('#journalNote').value,expectedUpdatedAt:Number(f.dataset.version)});showReport();toast('일지 메모를 저장했습니다. 입실·치료 원본은 보존됩니다.');return true;}
 return false;
}

function showJournalDetails(visitId){
 const r=currentJournal(),g=r.rows.find(x=>x.visits.some(v=>v.id===visitId));if(!g){toast('현재 조회 기간에서 방문을 다시 선택하세요.');return;}
 const items=g.noteDetails||[];
 openModal('기타 · 원본 상세',`<div class="between"><h3>${esc(g.name)} · ${esc(g.chart)}</h3><span class="pill grey">${esc(g.date)}</span></div><div class="notice"><strong>현재 일지에 표시할 내용</strong><p class="note-preview">${esc(g.note||'(공란)')}</p>기타 칸은 간결한 출력용 요약입니다. 아래 원본 내용은 삭제하거나 덮어쓰지 않습니다.</div>${r.privacy?'<div class="notice amber">가림 상태에서는 원본 메모·세부 사유를 숨깁니다. 기록표에서 원본 환자정보 포함을 승인한 뒤 다시 여세요.</div>':`<div class="note-detail-list">${items.map(d=>`<section><span class="pill grey">${esc(d.category)}</span><strong>${esc(d.label)}</strong><p>${esc(d.value)}</p></section>`).join('')||'<p class="muted">별도로 작성된 원본 메모가 없습니다.</p>'}</div>`}<div class="modal-footer"><button class="btn" data-action="journal-note" data-id="${esc(g.lastVisitId)}">일지 메모 수정</button><button class="btn primary" data-action="report">일지로 돌아가기</button></div>`,'journal-details',true);
}
function showFullGuide(){openModal('전체 기능 사용 설명서',`<div class="notice">신규 기능뿐 아니라 설치·연결, 환자·베드, 타이머·체크, 비용·Free, 일지, 테마·모바일, 계정·백업·복구를 모두 설명합니다. 실제 환자정보가 없는 설명서입니다.</div><div class="backup-grid"><a class="btn primary" href="user-guide.pdf" target="_blank" rel="noopener">PDF 전체 설명서 열기</a><a class="btn" href="guide.html" target="_blank" rel="noopener">검색 가능한 웹 설명서</a></div><p class="small">현재 페이지를 닫지 않고 새 탭으로 열립니다. 새 창이 차단되면 압축을 푼 폴더의 USER_GUIDE.pdf를 여세요. 설치·자료 폴더와 인증서는 설명서 링크로 공개하지 않습니다.</p>`,'user-guide');}

function reportPatientName(id,name,visitId='',date=''){return `<span class="report-patient-name" role="button" tabindex="0" data-report-patient="${esc(id)}" data-report-visit="${esc(visitId)}" data-report-date="${esc(date)}" title="더블클릭 또는 Enter로 치료 기록 열기" aria-label="${esc(name)} 치료 기록 열기">${esc(name)}</span>`;}
function openReportPatient(id,visitId,date){if(authenticatedMode()&&!currentUser)throw Error('로그인 후 환자 정보를 확인하세요.');if(!userCan('view'))throw Error('환자 정보 조회 권한이 필요합니다.');if(clientDirty)throw Error('작성 중인 내용을 먼저 저장하거나 닫으세요.');if(!state.patients.some(p=>p.id===id))throw Error('삭제되었거나 변경된 환자입니다. 기록을 새로고침하세요.');if(workPrefs.privacy&&!confirm('환자 정보 화면에는 원본 이름·차트번호와 치료 이력이 표시됩니다. 열까요?'))return;historyContext=null;if(visitId)showReportVisit(id,visitId,date);else selectHistory(id);}
function activateJournalRecord(target){
 const row=target.closest?.('[data-journal-row]'),name=target.closest?.('[data-report-patient]');
 if(name){openReportPatient(name.dataset.reportPatient,name.dataset.reportVisit,name.dataset.reportDate);return;}
 if(row&&userCan('edit')&&!largeView){
  if(clientDirty)throw Error('작성 중인 내용을 먼저 저장하세요.');
  if(workPrefs.privacy&&!confirm('치료 기록 수정에는 원본 이름과 차트번호가 표시됩니다. 열까요?'))return;
  showRegisterEditor(row.dataset.journalRow,row.dataset.journalDate);return;
 }
 if(name)openReportPatient(name.dataset.reportPatient,name.dataset.reportVisit,name.dataset.reportDate);
}
document.addEventListener('dblclick',e=>{
 if(!e.target.closest?.('[data-journal-row],[data-report-patient]')||e.target.closest('button,a,input,select,textarea'))return;
 e.preventDefault();try{activateJournalRecord(e.target);}catch(err){fail(err);}
});
document.addEventListener('keydown',e=>{
 if(!e.target.closest?.('[data-report-patient]')||!['Enter',' '].includes(e.key))return;
 e.preventDefault();try{activateJournalRecord(e.target);}catch(err){fail(err);}
});

function showReportVisit(patientId,visitId,date){const p=state.patients.find(x=>x.id===patientId),v=state.visits.find(x=>x.id===visitId&&x.patientId===patientId);if(!p||!v)throw Error('방문 기록이 변경되었습니다. 다시 조회하세요.');const visits=state.visits.filter(x=>x.patientId===patientId&&C.day(x.admittedAt)===(date||C.day(v.admittedAt))).sort((a,b)=>a.admittedAt-b.admittedAt),changes=(p.memoChanges||[]).filter(x=>x.visitId===v.id).slice().reverse();openModal('환자 정보 · 해당 방문',`${work19VisitTools(v)}<h3>${esc(p.name)} · 차트 ${esc(p.chart)}</h3>${effPatientTools(p.id)}<div class="notice"><b>${v.dischargedAt?'퇴실 완료':'입실 중'}</b><br>입실 ${esc(E.timestamp(v.admittedAt))}<br>퇴실 ${v.dischargedAt?esc(E.timestamp(v.dischargedAt)):'—'}</div>${visits.length>1?`<p>같은 날 방문 ${visits.length}건입니다. 아래에서 확인할 방문을 선택하세요.</p><div class="mini-options">${visits.map((x,i)=>`<button type="button" class="btn ${x.id===v.id?'primary':''}" data-action="report-visit-open" data-patient="${esc(p.id)}" data-id="${esc(x.id)}">${i+1}회 · ${esc(time(x.admittedAt))}</button>`).join('')}</div>`:''}<form id="reportVisitNoteForm" data-patient="${esc(p.id)}" data-visit="${esc(v.id)}" data-before-memo="${esc(p.clinicalMemo||'')}" data-before-note="${esc(v.note||'')}" data-changes="${(p.memoChanges||[]).length}"><div class="field"><label for="reportPatientMemo">환자 공통 특이사항 · 모든 방문에서 참고</label><textarea id="reportPatientMemo" maxlength="1000" ${userCan('edit')?'':'readonly'}>${esc(p.clinicalMemo||'')}</textarea></div><div class="field"><label for="reportVisitNote">이번 방문 특이사항 · 원본 방문 메모</label><textarea id="reportVisitNote" maxlength="500" ${userCan('edit')?'':'readonly'}>${esc(v.note||'')}</textarea></div><div class="notice">퇴실 상태·치료 시간은 변경하지 않습니다. 방문 메모는 원본 기록과 일지의 입실 메모에 반영됩니다. 별도 일지 메모 또는 출력값 수정이 있으면 그 값이 우선 표시될 수 있습니다.</div><button class="btn primary" type="submit" ${userCan('edit')?'':'disabled'}>특이사항 저장</button></form>${effHistory(p,v)}<h3>이 방문 치료 기록</h3>${state.sessions.filter(t=>t.visitId===v.id&&t.status!=='removed').map(t=>`<p>${esc(t.label)} · ${esc(E.sessionStatus(t))}${t.recordedTimes?' · 기록 '+esc(E.timestamp(t.recordedTimes.start))+' ~ '+esc(E.timestamp(t.recordedTimes.end)):''} ${t.status==='completed'&&userCan('edit')?effButton('times','기록 시각 정정',`data-id="${esc(t.id)}"`):''}</p>`).join('')||'<p>등록된 치료가 없습니다.</p>'}<details class="change-log"><summary>이 방문 메모 수정 이력 ${changes.length}건</summary>${changes.map(x=>`<div class="change-entry"><strong>${esc(E.timestamp(x.at))} · ${esc(E.actorName(state,x.actor))}</strong><p>공통: ${esc(x.before.patientMemo||'(없음)')} → ${esc(x.after.patientMemo||'(없음)')}</p><p>방문: ${esc(x.before.visitNote||'(없음)')} → ${esc(x.after.visitNote||'(없음)')}</p></div>`).join('')||'<p>수정 이력이 없습니다.</p>'}</details>`,'report-visit',true);}
async function reportVisitSubmit(f){if(f.id!=='reportVisitNoteForm')return false;const button=f.querySelector('button[type="submit"]');button.disabled=true;try{await dispatch({type:'EFF_NOTES',patientId:f.dataset.patient,visitId:f.dataset.visit,expectedPatientMemo:f.dataset.beforeMemo,expectedVisitNote:f.dataset.beforeNote,expectedChanges:Number(f.dataset.changes),patientMemo:$('#reportPatientMemo').value,visitNote:$('#reportVisitNote').value});clientDirty=false;showReportVisit(f.dataset.patient,f.dataset.visit);toast('특이사항을 저장했습니다. 퇴실 상태와 치료 시간은 유지됩니다.');}catch(e){effConflictForm(f,e);if(!e.fieldConflict)throw e;}finally{if(button.isConnected)button.disabled=!userCan('edit');}return true;}

// v1.9.86: review short completed visits before exporting the daily journal.
let shortVisitReview=null,shortVisitBypass=null;
function shortVisitRows(report){
 const rows=[],seen=new Set();
 for(const g of report.rows)for(const v of g.visits||[]){
  if(seen.has(v.id))continue;seen.add(v.id);
  if(Number.isFinite(v.admittedAt)&&Number.isFinite(v.dischargedAt)&&v.dischargedAt>=v.admittedAt&&v.dischargedAt-v.admittedAt<=40*60000)rows.push({visit:v,group:g,minutes:(v.dischargedAt-v.admittedAt)/60000});
 }
 return rows.sort((a,b)=>a.visit.admittedAt-b.visit.admittedAt);
}
function shortVisitToken(report){const ids=new Set(report.rows.flatMap(g=>(g.visits||[]).map(v=>v.id)));return JSON.stringify({from:report.from,to:report.to,template:report.template,privacy:report.privacy,headers:journalHeaders,rows:report.rows.map(g=>({key:g.key,values:g.values,editStale:g.editStale})),visits:state.visits.filter(v=>ids.has(v.id)),sessions:state.sessions.filter(t=>ids.has(t.visitId)),edits:(state.journalEdits||[]).filter(e=>e.visitIds.some(id=>ids.has(id)))});}
function checkShortVisitReview(action){
 if(reportMode!=='journal')return false;
 const r=currentJournal(),rows=shortVisitRows(r),token=shortVisitToken(r);
 if(shortVisitBypass?.action===action&&shortVisitBypass.token===token){shortVisitBypass=null;return false;}
 shortVisitBypass=null;if(!rows.length)return false;
 shortVisitReview={action,from:r.from,to:r.to};showShortVisitReview();return true;
}
function showShortVisitReview(){
 if(!shortVisitReview)return showReport();
 const r=currentJournal(),rows=shortVisitRows(r);shortVisitReview.token=shortVisitToken(r);
 openModal('일지 내보내기 전 · 짧은 방문 확인',`<div class="notice"><strong>입실부터 퇴실까지 40분 이하인 방문 ${rows.length}건</strong><p>짧은 방문이라는 이유만으로 오류는 아닙니다. 실제 시행 내역과 대조하고 수정 여부를 결정하세요. 수정 없이 내보낼 수도 있습니다.</p></div><div class="short-visit-list">${rows.map(x=>{
  const v=x.visit,g=x.group,items=state.sessions.filter(t=>t.visitId===v.id&&!['removed','cancelled'].includes(t.status)),unfinished=items.filter(t=>C.trackingMode(t)==='check'?!C.checked(t):t.status!=='completed');
  return `<article class="short-visit-card"><header><div><strong>${esc(g.name)}</strong><span>차트 ${esc(g.chart)} · ${esc(g.date)}</span></div><span class="pill amber">${Number(x.minutes.toFixed(1))}분</span></header><p>입실 ${esc(E.timestamp(v.admittedAt))} → 퇴실 ${esc(E.timestamp(v.dischargedAt))}</p><p class="small">${items.length?'등록 치료 '+items.length+'개 · 미완료/중도 '+unfinished.length+'개':'등록된 치료가 없습니다.'}${g.visits.length>1?' · 같은 환자의 여러 방문이 합산된 일지 행입니다. 출력 수정은 합산 행에 적용됩니다.':''}</p><div class="short-visit-treatments">${items.map(t=>`<div><span>${esc(t.label)}</span><span>${esc(E.sessionStatus(t))}${t.recordedTimes?' · 기록 '+esc(time(t.recordedTimes.start))+'~'+esc(time(t.recordedTimes.end)):C.checked(t)?' · 체크 '+esc(time(t.manualCompletedAt)):t.startedAt?' · '+esc(time(t.startedAt))+(t.endedAt?'~'+esc(time(t.endedAt)):''):''}</span></div>`).join('')}</div>${g.editedFields?.length?'<p class="small">출력 수정이 적용되어 있습니다. 원본 입퇴실 시간은 위와 같습니다.</p>':''}<div class="short-visit-actions"><button type="button" class="btn primary small" data-action="short-visit-edit" data-key="${esc(g.key)}" ${userCan('edit')?'':'disabled'}>일지 내용 수정</button><button type="button" class="btn small" data-action="short-visit-detail" data-id="${esc(v.id)}" data-patient="${esc(v.patientId)}">원본 상세</button></div></article>`;
 }).join('')||'<p>현재 확인 대상이 없습니다.</p>'}</div><p class="small">일지 내용 수정은 복사·Excel 출력값에 반영되며, 실제 입퇴실·타이머·시행 체크 원본과 수정 이력은 보존됩니다.</p><div class="modal-footer"><button type="button" class="btn" data-action="short-visit-cancel">기록표로 돌아가기</button><button type="button" class="btn primary" data-action="short-visit-continue">검토 완료 · ${shortVisitReview.action==='xlsx'?'Excel 저장':'복사'}</button></div>`,'short-visit-review',true);
}
async function shortVisitAction(action,el){
 if(action==='bed-summary-toggle'){toggleBedSummary(el.dataset.id);return true;}
 if(action==='short-visit-edit'){if(!userCan('edit'))throw Error('일지 수정 권한이 필요합니다.');showRegisterEditor(el.dataset.key);return true;}
 if(action==='short-visit-detail'){showReportVisit(el.dataset.patient,el.dataset.id);$('#modalBody').insertAdjacentHTML('afterbegin','<button class="btn small" data-action="short-visit-return">짧은 방문 검토로 돌아가기</button>');return true;}
 if(action==='short-visit-return'){showShortVisitReview();return true;}
 if(action==='short-visit-cancel'){shortVisitReview=null;shortVisitBypass=null;showReport();return true;}
 if(action==='short-visit-continue'){
  if(!shortVisitReview)return true;const action=shortVisitReview.action,token=shortVisitToken(currentJournal());
  if(token!==shortVisitReview.token){showShortVisitReview();toast('검토 중 기록이 변경되었습니다. 최신 내용을 다시 확인하세요.',true);return true;}
  shortVisitBypass={action,token};shortVisitReview=null;showReport();if(action==='xlsx')exportXlsx();else await copyReport();return true;
 }
 return false;
}

// Archive the original sheet cells separately from live treatment events.
let legacyJournalPreview=null,legacyJournalRead=0;
function legacyJournalHTML(from,to,privacy){
 const groups=(state.legacyJournal||[]).flatMap(batch=>{
  const rows=batch.rows.filter(r=>r.date>=from&&r.date<=to);
  if(!rows.length)return [];
  const table=privacy?'<p>환자명 가림 중입니다. 과거 표의 원본 셀은 일괄 가립니다.</p>':
   `<div class="legacy-journal-scroll"><table class="data-table"><thead><tr><th>기록일</th>${batch.headers.map(h=>'<th>'+esc(h)+'</th>').join('')}</tr></thead><tbody>${rows.map(r=>'<tr><td>'+esc(r.date)+'</td>'+r.cells.map(c=>'<td>'+esc(c)+'</td>').join('')+'</tr>').join('')}</tbody></table></div>`;
  return [`<details><summary>${rows.length}행 · ${privacy?'가져온 일지':esc(batch.source)}</summary>${table}</details>`];
 });
 return groups.length?`<section class="legacy-journal"><h3>가져온 과거 일지</h3><p class="small">엑셀 원본 표를 별도로 보관합니다. 운영 치료·통계와 별도이며 현재 기록표 내보내기에는 포함되지 않습니다.</p>${groups.join('')}</section>`:'';
}
function showLegacyJournalImport(){
 if(!canManageStaff()||IS_TRAINING)throw Error('운영 환경의 관리자만 과거 일지를 가져올 수 있습니다.');
 legacyJournalPreview=null;
 openModal('과거 Excel 일지 가져오기',`<p>Excel .xlsx 또는 CSV/TSV 파일을 선택하세요. 차트번호의 앞자리 0을 보존하려면 Excel에서 해당 열을 텍스트로 저장하세요.</p><p>기록은 운영 치료 이력과 별도로 보관합니다. 날짜 열이 없으면 아래 기록일을 지정하세요. 연도 없는 날짜는 지정한 기록일의 연도를 사용합니다.</p><div class="field"><label for="legacyJournalFile">과거 일지 파일</label><input id="legacyJournalFile" type="file" accept=".xlsx,.csv,.tsv"></div><div class="form-two"><label>시트 번호<input id="legacyJournalSheet" type="number" min="1" max="12" value="1"></label><label>제목행 번호<input id="legacyJournalHeader" type="number" min="1" max="30" value="1"></label><label>기록일 또는 기준 연도<input id="legacyJournalDate" type="date"></label><label>제목행 다음부터 건너뛸 행<input id="legacyJournalSkip" type="number" min="0" max="1199" value="0"></label><label>이번에 읽을 행 수<input id="legacyJournalLimit" type="number" min="1" max="500" value="100"></label></div><div class="modal-footer"><button class="btn" data-action="report">일지로 돌아가기</button><button class="btn primary" data-action="legacy-journal-preview">미리보기</button></div><div id="legacyJournalPreview"></div>`,'legacy-journal-import',true);
}
async function previewLegacyJournal(){
 if(!canManageStaff()||modalKind!=='legacy-journal-import')return;
 const root=$('#legacyJournalPreview'),epoch=sessionEpoch,file=$('#legacyJournalFile').files[0];
 legacyJournalPreview=null;root.replaceChildren();
 const attempt=++legacyJournalRead;
 if(!file)throw Error('일지 파일을 선택하세요.');
 const index=Number($('#legacyJournalSheet').value)-1,header=Number($('#legacyJournalHeader').value)-1;
 const offset=Number($('#legacyJournalSkip').value),limit=Number($('#legacyJournalLimit').value),fallback=$('#legacyJournalDate').value;
 if(![index,header,offset,limit].every(Number.isInteger)||index<0||header<0||offset<0||limit<1||limit>500)throw Error('시트·제목행·읽을 범위를 확인하세요.');
 const sheets=await PTAppointments.fromFile(file);
 if(attempt!==legacyJournalRead||epoch!==sessionEpoch||root!==$('#legacyJournalPreview')||modalKind!=='legacy-journal-import')return;
 const sheet=sheets[index],sourceRows=sheet?.rows;
 if(!sourceRows?.[header])throw Error('선택한 시트 번호 또는 제목행에 데이터가 없습니다.');
 const headers=sourceRows[header].map(String);
 if(headers.length<2||headers.length>40||headers.some(h=>h.length>100))throw Error('2~40개 열과 100자 이내 제목을 사용하세요.');
 const dateIndex=headers.findIndex(h=>['날짜','기록일','일자','치료일','진료일','내원일','방문일','date'].includes(h.trim().replace(/\s+/g,'').toLowerCase()));
 if(dateIndex<0&&!fallback)throw Error('날짜 열을 찾지 못했습니다. 날짜 제목을 확인하거나 기록일을 지정하세요.');
 const input=sourceRows.slice(header+1+offset,header+1+offset+limit),today=C.day(now());
 const rows=input.flatMap((cells,i)=>{
  if(!cells.some(Boolean))return [];
  const rowNumber=header+offset+i+2;
  if(cells.slice(headers.length).some(Boolean))throw Error(rowNumber+'행에 제목이 없는 열이 있습니다. 제목행을 확인하세요.');
  const raw=String(cells[dateIndex]||'');
  const date=dateIndex<0?fallback:raw&&(fallback||/^\d{4}[^\d]|^\d{5}(?:\.\d+)?$/.test(raw))?PTAppointments.dateText(raw,Number(fallback.slice(0,4))):'';
  if(!date||date>=today)throw Error(rowNumber+'행의 과거 날짜를 확인하세요.');
  const values=headers.map((_,j)=>String(cells[j]??''));
  if(values.some(x=>x.length>500))throw Error(rowNumber+'행에 500자를 넘는 셀이 있습니다.');
  return [{date,cells:values}];
 });
 if(!rows.length||JSON.stringify(rows).length>40000)throw Error('읽을 과거 기록이 없거나 용량이 큽니다. 가져올 범위를 줄여주세요.');
 const source=(file.name+' · '+sheet.name).replace(/[\x00-\x1f\x7f]/g,' ').slice(0,180);
 legacyJournalPreview={source,headers,rows};
 root.innerHTML=`<p>${esc(workPrefs.privacy?'가져온 일지':source)} · ${rows.length}행 · ${esc(rows[0].date)}부터 · 동일 원본 행은 중복 저장되지 않습니다.</p><div class="legacy-journal-scroll"><table class="data-table"><thead><tr><th>기록일</th>${headers.map(h=>'<th>'+esc(h)+'</th>').join('')}</tr></thead><tbody>${rows.slice(0,8).map(r=>'<tr><td>'+esc(r.date)+'</td>'+r.cells.map(c=>'<td>'+esc(workPrefs.privacy?'[가림]':c)+'</td>').join('')+'</tr>').join('')}</tbody></table></div><button class="btn primary" data-action="legacy-journal-save">${rows.length}행 가져오기</button>`;
}
async function saveLegacyJournal(){
 const preview=legacyJournalPreview;
 if(!preview||modalKind!=='legacy-journal-import'||!canManageStaff()||IS_TRAINING)return;
 if(!confirm('미리보기의 과거 일지 '+preview.rows.length+'행을 보관할까요?'))return;
 const before=(state.legacyJournal||[]).reduce((n,b)=>n+b.rows.length,0);
 await dispatch({type:'IMPORT_LEGACY_JOURNAL',...preview});
 const added=(state.legacyJournal||[]).reduce((n,b)=>n+b.rows.length,0)-before;
 legacyJournalPreview=null;
 reportDate=preview.rows[0].date;journalTo=reportDate;reportFollowToday=false;showReport();
 toast(added?'과거 일지 '+added+'행을 보관했습니다.':'이미 보관된 동일 기록입니다.');
}
document.addEventListener('change',event=>{
 if(!event.target.id?.startsWith('legacyJournal')||modalKind!=='legacy-journal-import')return;
 legacyJournalRead++;legacyJournalPreview=null;$('#legacyJournalPreview')?.replaceChildren();
});
