/* Client-side appointment schedule import, isolated from care session records.
   Schedule files never go to the server: only confirmed, validated rows. */
let appointmentViewDate=C.day(),appointmentReveal=false;
function clearAppointmentDraft(){sheetDraft=null;calendarSelection.clear();cancelCalendarDrag();calendarMove=null;calendarEdit=null;calendarAnchor=null;appointmentReveal=false;appointmentViewDate=C.day();}
function safeAppointmentNote(a){return ['예약 '+(a.time||'시간 미기재'),a.therapy&&!a.receptionIdentityOnly?'예정 '+a.therapy:'',a.note].filter(Boolean).join(' · ').slice(0,200);}
function showAppointmentList(date=appointmentViewDate){appointmentViewDate=PTAppointments.dateText(date)||C.day();const appointments=visibleBookingRows();const visible=appointments.filter(x=>x.date===appointmentViewDate&&x.status!=='cancelled').sort((a,b)=>(a.time||'99:99').localeCompare(b.time||'99:99')||a.chart.localeCompare(b.chart));const queued=visible.filter(a=>a.status==='queued').length;
 openModal('예약표 · 당일 환자 빠른 입력',`<div class="appointment-header"><div><span class="eyebrow">APPOINTMENT BOARD</span><h3>예약표를 불러오고 한 번에 등록하세요.</h3><p>Excel/CSV → 날짜·차트번호·환자명 확인 → 예약 저장 → 오늘 예약은 대기 또는 베드에 배정</p></div><span class="pill blue">${visible.length}건 · 대기 ${queued}건</span></div>
 <button class="btn" data-action="calendar-view" data-mode="week">시간표 보기</button>${bookingControls()}${fix34ScheduleLinks()}${googleBookingButton()}<div class="appointment-toolbar"><button class="btn soft" data-action="chart-copy" data-source="appointments">차트 양식 복사</button><label for="appointmentDate"><span>조회할 예약일</span><span class="ui-date-controls"><input type="date" id="appointmentDate" value="${appointmentViewDate}"></span></label><button class="btn primary" data-action="appointment-open-import">${icon('upload')}예약표 파일 불러오기</button><button class="btn" data-action="appointment-new">${icon('plus')}예약 직접 등록</button></div>
 <div class="notice">원본 Excel·CSV 파일은 이 브라우저에서만 읽고 <strong>선택한 행만</strong> 병원 서버에 저장합니다. 예약표의 치료명은 참고용이며 원장 처방 확인 전에는 치료를 추가하거나 완료하지 않습니다. 동일 차트 중복·기존 입실을 확인합니다.</div>
 ${pendingBookingHTML(appointmentViewDate)}<div class="appointment-list">${visible.map(a=>appointmentRowHTML(a)).join('')||'<div class="no-data">선택한 날짜의 예약이 없습니다. 예약표 파일을 불러오거나 직접 등록하세요.</div>'}</div>
 <p class="small">다른 날짜의 예약은 해당 날짜를 선택해 확인합니다. 예약표 등록만으로 실제 접수·치료 시행·이지스 기록이 생성되지는 않습니다. 개인정보가 포함된 파일은 승인된 위치에서만 다뤄주세요.</p>`,'appointments',true);}
function appointmentRowHTML(a){
 if(googleHistory(a)){
  const summary=[a.therapy,a.googleBooking.treatment?.sourceCount!=null?'예약표상 '+a.googleBooking.treatment.sourceCount+'회차':''].filter(Boolean).map(esc).join(' · ');
  return `<article class="appointment-card"><div class="appointment-time">${esc(a.time)}</div><div class="grow"><strong>${esc(displayName(a.name))}</strong>${summary?`<p>${summary}</p>`:''}</div>${a.status==='cancelled'?'<span>취소</span>':userCan('edit')?`<button class="btn small" data-action="sheets-history-edit" data-id="${esc(a.id)}">예약 수정</button>`:''}</article>`;
 }
 const ready=state.beds.filter(b=>!b.visitId&&(b.readiness||'ready')==='ready');const sameDay=a.date===C.day(now()),mask=workPrefs.privacy&&!appointmentReveal;let subtitle='미배정';if(a.status==='queued')subtitle='대기 목록에 등록됨';if(a.status==='admitted')subtitle='베드 입실 처리됨';const b=state.beds.find(b=>b.visitId&&state.visits.some(v=>v.id===b.visitId&&v.id===a.visitId));const name=mask?C.maskName(a.name):a.name,chart=mask?C.maskChart(a.chart):a.chart;
 return `<article class="appointment-card"><div class="appointment-time">${esc(a.time||'--:--')}</div><div class="grow"><strong>${esc(name)}</strong><span class="appointment-chart">#${esc(chart)}</span><p>${a.body?esc(a.body)+' · ':''}${a.therapy?'예약 치료: '+esc(a.therapy):(a.googleBooking?'':'치료 미기재')}</p>${sheetBadge(a)}<small>${esc(subtitle)}${a.note&&!mask?' · '+esc(a.note):''}</small></div>${a.changes?.length?`<details><summary>예약 변경 ${a.changes.length}회</summary>${a.changes.map(x=>`<p>${esc(x.before.date)} ${esc(x.before.time)} → ${esc(x.after.date)} ${esc(x.after.time)}<br>${esc(E.timestamp(x.at))} · ${esc(E.actorName(state,x.actor))} · ${esc(x.reason)}</p>`).join('')}</details>`:''}<div class="appointment-row-actions">${a.sheetTreatment?`<button class="btn small" data-action="sheet-detail" data-id="${esc(a.id)}">치료 상세</button>`:''}${userCan('edit')&&a.status==='scheduled'&&sameDay?`<button class="btn small soft" data-action="appointment-queue" data-id="${esc(a.id)}">도착 · 대기 등록</button><button class="btn small primary" data-action="appointment-admit" data-id="${esc(a.id)}" ${ready.length?'':'disabled'}>베드 배정</button>`:''}${userCan('edit')&&a.status==='queued'?`<button class="btn small soft" data-action="queue">대기 현황</button><button class="btn small primary" data-action="appointment-admit" data-id="${esc(a.id)}" ${ready.length?'':'disabled'}>베드 배정</button>`:''}${b?`<button class="btn small" data-action="directory-open-bed" data-id="${esc(b.id)}">베드 보기</button>`:''}${userCan('edit')&&['scheduled','queued'].includes(a.status)?`<button class="btn small" data-action="reschedule" data-id="${esc(a.id)}">변경·연기</button>`:''}${userCan('edit')&&a.status==='scheduled'?`<button class="btn small" data-action="appointment-cancel" data-id="${esc(a.id)}">예약 취소</button>`:''}</div></article>`;}
let sheetDraft=null,daySearch='',dayTherapy='',dayStaff='';
const sheetFreeLabels={pending:'확인 필요',confirmed:'확인', 'not-free':'아님',unclassified:'형식 확인',none:'—'};
function sheetBadge(a){
 const t=a.sheetTreatment;
 if(!t)return '';
 const count=t.countOverride??t.sourceCount;
 return '<small>'+[count!=null?'예약표상 '+count+'회':'',t.freeMark?'Free '+t.freeMark+' · '+sheetFreeLabels[t.freeState]:''].filter(Boolean).map(esc).join(' · ')+'</small>';
}
function sheetRows(d, reset=false){
 const file=d.sheets?.[d.sheet]||{name:'붙여넣기',rows:PTAppointments.readText(d.text)};
 const data=PTAppointments.parseHospital(file,{baseDate:d.date,year:d.year||d.date.slice(0,4)});
 d.blank=data.blank;
 d.rows=data.rows.map((r,i)=>{const edit=d.edits.get(i)||{};return {...r,...edit,...(Object.hasOwn(edit,'date')?{dateSource:'manual'}:{})};});
 if(reset)d.offset=0;
}
function loadSheetText(value){
 const d=sheetDraft;
 if(!d||d.saving)return;
 const parsed=PTAppointments.parseHospital({name:'붙여넣기',rows:PTAppointments.readText(value)},{baseDate:d.date,year:d.year||d.date.slice(0,4)});
 d.text=value;d.sheets=null;d.edits.clear();d.excluded.clear();d.approved.clear();d.report=null;
 d.rows=parsed.rows;d.blank=parsed.blank;d.offset=0;paintSheet();
}
function sheetPreview(d){
 const seen=new Map(),existing=new Map(),people=new Map(state.patients.map(p=>[p.chart,p.name]));
 const key=r=>JSON.stringify([r.date,r.time,r.chart]);
 for(const a of state.appointments)if(a.status!=='cancelled'||a.sheetTreatment)existing.set(key(a),a);
 for(const a of state.appointments)if(a.status!=='cancelled')existing.set(key(a),a);
 return d.rows.map((row,i)=>{
  const t=PTAppointments.treatment(row.rawTherapy,state.therapies),id=key(row),old=existing.get(id);
  let issue='',kind='add';
  if(d.excluded.has(i))kind='excluded';
  else if(row.inputIssue||!row.chart||!row.name||row.name.length>50||row.chart.length>40||/^\d+$/.test(row.name))issue='차트번호·이름 확인';
  else if(!PTAppointments.dayValid(row.date)||!/^([01]\d|2[0-3]):[0-5]\d$/.test(row.time))issue=!PTAppointments.dayValid(row.date)?'날짜 확인 필요':'시간 확인 필요';
  else if(!t)issue='치료명·횟수 확인';
  else if(people.has(row.chart)&&people.get(row.chart)!==row.name||old&&old.name!==row.name)issue='기존 차트·이름 불일치';
  else if(seen.has(id)&&seen.get(id)!==t.original)issue='같은 환자·시간에 서로 다른 예약';
  else if(seen.has(id)||old?.sheetTreatment?.original===t.original)kind='duplicate';
  else if(old){
   if(old.status!=='scheduled'||old.sheetTreatment?.countOverride!=null||['confirmed','not-free'].includes(old.sheetTreatment?.freeState))issue='접수·취소·수동 확인된 예약과 충돌';
   else kind=d.approved.get(i)===old.id+':'+old.updatedAt?'update':'review';
  }
  if(!issue&&kind!=='excluded'){seen.set(id,t.original);people.set(row.chart,row.name);}
  return {row,t,kind:issue?'error':kind,old,issue};
 });
}
function showAppointmentImport(text=''){
 if(IS_TRAINING||!userCan('edit'))throw Error('운영 화면의 수정 권한이 필요합니다.');
 sheetDraft={text,date:'',year:'',sheet:0,sheets:null,rows:[],offset:0,edits:new Map(),excluded:new Set(),approved:new Map(),report:null};
 if(text)sheetRows(sheetDraft,true);
 paintSheet();
}
function paintSheet(inPlace=false){
 const d=sheetDraft,list=sheetPreview(d), count=(...k)=>list.filter(x=>k.includes(x.kind)).length;
 const columns=[['date','날짜'],['time','시간'],['chart','차트번호'],['name','이름'],['rawTherapy','치료명']];
 const masked=workPrefs.privacy&&!appointmentReveal;
 const report=d.report;
 const markup=`<section class="sheet-work">
 <div class="sheet-tools"><label>Excel · CSV · TSV<input id="sheetFile" type="file" accept=".xlsx,.csv,.tsv,.txt"></label>${d.sheets?.length>1?`<label>시트<select id="sheetSelect">${d.sheets.map((sh,i)=>`<option value="${i}" ${d.sheet===i?'selected':''}>${esc(sh.name)}</option>`).join('')}</select></label>`:''}<label class="sheet-registration-date">등록 날짜<input id="sheetDate" type="date" value="${esc(d.date)}"><small>${d.date?esc(d.date)+" · 날짜 없는 행에 적용":"선택 안 함 · 날짜 없는 행은 확인 필요"}</small></label><details class="sheet-year-option"><summary>연도 없는 행 설정</summary><label>행 날짜에 사용할 연도<input id="sheetYear" type="number" min="1900" max="9999" value="${esc(d.year)}" placeholder="등록 날짜의 연도"></label><small>행에 연도가 없을 때만 적용합니다. 미입력하면 등록 날짜의 연도를 사용합니다.</small></details></div>
 <form id="sheetAnalyze"><label>예약표 붙여넣기<textarea name="rows" rows="3" placeholder="09:00 / 001234 / 가상환자 / 도수치료">${masked?'':esc(d.text)}</textarea></label><button type="submit" class="btn soft">분석</button></form>
 <p class="sheet-format-hint">날짜 없이: 시간 · 차트번호 · 이름 · 치료명 순서로 탭 또는 쉼표로 구분해 붙여넣고 등록 날짜를 선택하세요. 날짜가 있는 행은 행 날짜를 우선합니다.</p>
 ${workPrefs.privacy?`<label class="checkbox-line"><input type="checkbox" id="sheetReveal" ${appointmentReveal?'checked':''}>이름·차트번호 원본 보기 및 수정</label>`:''}
 <div class="sheet-summary">분석 ${list.length}건 · 정상 ${count('add','update')}건 · 수정 필요 ${count('error')}건 · 중복 ${count('duplicate','review')}건 · 빈 시간 제외 ${d.blank||0}건</div>
 ${report?`<div class="notice" role="status">신규 ${report.added} · 변경 ${report.updated} · 중복 건너뜀 ${report.duplicate} · 빈 시간 제외 ${d.blank} · 오류 ${report.error} · Free 확인 필요 ${report.free}<details><summary>결과 상세</summary>${report.details.map(esc).join('<br>')}</details></div>`:''}
 ${list.length?`<details><summary>일괄 수정</summary><form id="sheetBulk" class="sheet-tools"><label>날짜<input name="date" type="date"></label><label>치료명<input name="therapy" maxlength="120"></label><button class="btn" type="submit">현재 포함 행에 적용</button></form></details>
 <div class="appointment-preview-scroll"><table class="appointment-preview-table"><thead><tr><th>포함</th>${columns.map(([,label])=>'<th>'+label+'</th>').join('')}<th>횟수</th><th>Free</th><th>검토</th></tr></thead><tbody>
 ${list.slice(d.offset,d.offset+100).map(({row,t,kind,issue,old},n)=>{
   const i=d.offset+n;
   return `<tr class="${kind==='error'?'appointment-bad':''}"><td><input type="checkbox" aria-label="${i+1}행 포함" data-sheet-include="${i}" ${d.excluded.has(i)?'':'checked'}></td>
   ${columns.map(([k,label])=>`<td><input aria-label="${i+1}행 ${label}" data-sheet-index="${i}" data-sheet-field="${k}" value="${esc(masked&&k==='chart'?C.maskChart(row[k]):masked&&k==='name'?C.maskName(row[k]):row[k]||'')}" ${masked&&['chart','name'].includes(k)?'readonly':''}>${k==='date'?`<small class="sheet-date-source ${d.date&&row.date&&row.date!==d.date?'sheet-date-different':''}">${esc(({row:'행 날짜',registration:'등록 날짜',manual:'직접 수정',merged:'병합 날짜',header:'문서 날짜',missing:'날짜 확인 필요',invalid:'행 날짜 확인 필요'})[row.dateSource]||'날짜 확인')}${d.date&&row.date&&row.date!==d.date?' · 등록 날짜와 다름':''}</small>`:''}</td>`).join('')}
   <td>${t?.sourceCount??'—'}</td><td>${esc(t?.freeMark||'—')}${t?.freeState==='pending'?' · 확인 필요':''}</td>
   <td>${esc(issue||({add:t?.label,update:'기존 예약 변경',duplicate:'동일 · 건너뜀',excluded:'제외',review:'기존 예약 비교'})[kind]||'')}${row.sourceCell?`<small>${esc(row.sourceCell)}</small>`:`<small>${row.rowNumber}행</small>`}
   ${kind==='review'?`<button class="btn small" data-action="sheet-approve" data-index="${i}">변경 포함</button><small>기존 ${esc(old.sheetTreatment?.original||old.therapy||'—')}</small>`:''}</td></tr>`;
 }).join('')}</tbody></table></div>
 ${list.length>100?`<div class="sheet-tools"><button class="btn small" data-action="sheet-page" data-delta="-100" ${d.offset?'':'disabled'}>이전</button>${d.offset+1}~${Math.min(d.offset+100,list.length)} / ${list.length}<button class="btn small" data-action="sheet-page" data-delta="100" ${d.offset+100<list.length?'':'disabled'}>다음</button></div>`:''}`:''}
 <div class="modal-footer"><button class="btn" data-action="today-bookings">취소</button><button class="btn primary" data-action="sheet-save" ${!count('add','update')||d.saving?'disabled':''}>일괄 반영</button></div></section>`;
 if(inPlace){
  const fragment=document.createElement('template');fragment.innerHTML=markup;
  for(const selector of ['.sheet-summary','[data-action="sheet-save"]']){
   const current=$('.sheet-work '+selector),next=fragment.content.querySelector(selector);
   current.textContent=next.textContent;if(selector!=='.sheet-summary')current.disabled=next.disabled;
  }
  const updates=fragment.content.querySelectorAll('tbody tr');
  $$('.sheet-work tbody tr').forEach((row,i)=>{
   row.className=updates[i].className;
   const hint=row.querySelector('.sheet-date-source'),nextHint=updates[i].querySelector('.sheet-date-source');if(hint&&nextHint)hint.replaceWith(nextHint.cloneNode(true));
   for(const n of [6,7,8])if(row.cells[n].innerHTML!==updates[i].cells[n].innerHTML)row.cells[n].innerHTML=updates[i].cells[n].innerHTML;
  });
  return;
 }
 openModal('예약표 일괄 등록',markup,'appointment-import',true);
}
async function saveSheet(){
 const d=sheetDraft;
 if(d.saving)return;
 const items=sheetPreview(d).map((item,i)=>({...item,i})).filter(x=>['add','update'].includes(x.kind));
 if(!items.length)throw Error('반영할 예약이 없습니다.');
 const epoch=sessionEpoch, originalDuplicates=sheetPreview(d).filter(x=>x.kind==='duplicate').length;
 const errors=sheetPreview(d).filter(x=>x.kind==='error'||x.kind==='review');
 const report={added:0,updated:0,duplicate:originalDuplicates,error:errors.length,free:0,details:errors.map(x=>x.row.rowNumber+'행 · '+(x.issue||'기존 예약 변경 미승인'))};
 d.saving=true;paintSheet();
 $$('.sheet-work input,.sheet-work textarea,.sheet-work select,.sheet-work button').forEach(el=>el.disabled=true);
 try{
  for(let offset=0;offset<items.length;offset+=150){
   if(epoch!==sessionEpoch||d!==sheetDraft)return;
   const batch=items.slice(offset,offset+150),batchId=requestNonce();
   await dispatch({type:'BOOKING_SHEET_IMPORT',batchId,rows:batch.map(({row,kind,old})=>{
    const {date,time,chart,name,rawTherapy,body,note}=row;
    return {date,time,chart,name,rawTherapy,body,note,...(kind==='update'?{confirmUpdate:true,existingId:old.id,expectedAt:old.updatedAt}:{})};
   })},{quiet:true});
   if(epoch!==sessionEpoch||d!==sheetDraft)return;
   const result=state.audit.find(a=>a.type==='BOOKING_SHEET_IMPORT'&&a.detail?.batchId===batchId);
   if(!result)throw Error('서버의 등록 결과를 확인하지 못했습니다. 최신 예약을 조회한 후 다시 시도하세요.');
   for(const entry of result.detail.results){
    const item=batch[entry.index];
    report[entry.kind]++;
    if(entry.message)report.details.push(item.row.rowNumber+'행 · '+entry.message);
    if(['added','updated'].includes(entry.kind)&&item.t.freeState==='pending')report.free++;
   }
   d.report=report;
  }
 }finally{d.saving=false;if(d===sheetDraft&&modalKind==='appointment-import')paintSheet();}
}
function showTodayBookings(date=C.day(now())){
 if(!userCan('view'))throw Error('조회 권한이 필요합니다.');
 appointmentViewDate=PTAppointments.dateText(date)||C.day(now());
 const all=visibleBookingRows().filter(a=>a.date===appointmentViewDate);
 const rows=all.filter(a=>(!daySearch||((workPrefs.privacy?displayName(a.name)+' '+displayChart(a.chart):a.name+' '+a.chart).includes(daySearch)))&&(!dayTherapy||a.therapy===dayTherapy)&&(!dayStaff||a.bookingStaffId===dayStaff)).sort((a,b)=>a.time.localeCompare(b.time));
 const today=C.day(now()), local=new Date(now()+32400000).toISOString().slice(11,16);
 const counts=['총 예약 '+all.length,'현재 이후 '+all.filter(a=>a.status==='scheduled'&&a.time&&(appointmentViewDate>today||appointmentViewDate===today&&a.time>=local)).length,
  '미도착 '+all.filter(a=>a.status==='scheduled'||a.status==='pending').length,'입실 대기 '+all.filter(a=>a.status==='queued').length,'입실 완료 '+all.filter(a=>a.status==='admitted').length,
  '취소·변경 '+all.filter(a=>a.status==='cancelled'||a.changes?.length||a.importChanges?.length||a.sheetHistory?.some(h=>h.kind==='source')).length];
 openModal('오늘 예약',`<form id="todayFilter" class="sheet-tools"><label>예약 날짜<input type="date" name="date" required value="${appointmentViewDate}"></label><button type="button" class="btn" data-action="today-bookings">오늘</button><label>환자명·차트번호<input name="search" value="${esc(daySearch)}"></label><label>치료<select name="therapy"><option value="">전체</option>${[...new Set(all.map(a=>a.therapy).filter(Boolean))].map(t=>`<option ${t===dayTherapy?'selected':''}>${esc(t)}</option>`).join('')}</select></label>
 ${all.some(a=>a.bookingStaffId)?`<label>담당자<select name="staff"><option value="">전체</option>${state.staff.map(st=>`<option value="${esc(st.id)}" ${st.id===dayStaff?'selected':''}>${esc(st.name)}</option>`).join('')}</select></label>`:''}<button class="btn">조회</button></form>
 <div class="sheet-summary">${counts.map(t=>'<span>'+esc(t)+'</span>').join('')}</div>
 <div class="sheet-tools"><button class="btn" data-action="calendar-view" data-mode="day">시간표 보기</button>${userCan('edit')?`<button class="btn primary" data-action="appointment-open-import">예약표 가져오기</button><button class="btn" data-action="appointment-new">직접 등록</button>`:''}<button class="btn" data-action="sheet-manage">치료 횟수·Free 관리</button></div>
 <div class="appointment-list">${rows.map(a=>a.status==='cancelled'?`<article class="appointment-card">${esc(a.time)} · ${esc(displayName(a.name))} · 취소</article>`:appointmentRowHTML(a)).join('')||'<p>표시할 예약이 없습니다.</p>'}</div>`,'today-bookings',true);
}
function showSheetManagement({search='',date='',therapy='',status=''}={}){
 if(!userCan('view'))throw Error('조회 권한이 필요합니다.');
 const items=state.appointments.filter(a=>a.sheetTreatment&&!removedFromGoogleSheet(a));
 const rows=items.filter(a=>(!date||a.date===date)&&(!therapy||a.sheetTreatment.therapyId===therapy)&&(!search||(displayName(a.name)+' '+displayChart(a.chart)).includes(search))&&(!status||(status==='count'?a.sheetTreatment.sourceCount!=null||a.sheetTreatment.countOverride!=null:status==='history'?a.sheetHistory?.length:a.sheetTreatment.freeState===status))).sort((a,b)=>b.date.localeCompare(a.date)||a.time.localeCompare(b.time));
 const therapies=new Map(state.therapies.map(t=>[t.id,t.name]));
 const filterOptions=new Map(items.map(({sheetTreatment:t})=>[t.therapyId,therapies.get(t.therapyId)||t.label]));
 const filters=[['','전체'],['pending','Free 확인 필요'],['confirmed','Free 확인 완료'],['not-free','Free 아님'],['count','진행 횟수 확인'],['history','변경 이력'],['unclassified','Free 형식 확인']];
 openModal('치료 횟수·Free 관리',`<form id="sheetManageFilter" class="sheet-tools"><label>환자명·차트번호<input name="search" value="${esc(search)}"></label><label>날짜<input type="date" name="date" value="${esc(date)}"></label><label>치료<select name="therapy"><option value="">전체</option>${[...filterOptions].map(([id,label])=>`<option value="${esc(id)}" ${id===therapy?'selected':''}>${esc(label)}</option>`).join('')}</select></label>
 <label>상태<select name="status">${filters.map(([k,v])=>`<option value="${esc(k)}" ${k===status?'selected':''}>${esc(v)}</option>`).join('')}</select></label><button class="btn primary">조회</button></form>
 <div class="appointment-preview-scroll"><table class="appointment-preview-table"><thead><tr><th>날짜</th><th>환자</th><th>치료</th><th>예약표상 횟수</th><th>Free 표기</th><th>Free 상태</th><th>최종 변경</th></tr></thead><tbody>
 ${rows.slice(0,200).map(a=>{const t=a.sheetTreatment;return `<tr><td>${esc(a.date)} ${esc(a.time)}</td><td><button class="text-btn" data-action="sheet-detail" data-id="${esc(a.id)}">${esc(displayName(a.name))} · ${esc(displayChart(a.chart))}</button></td><td>${esc(t.label)}</td><td>${t.countOverride??t.sourceCount??'—'}</td><td>${esc(t.freeMark||'—')}</td><td>${esc(sheetFreeLabels[t.freeState])}</td><td>${esc(E.timestamp(t.updatedAt))}</td></tr>`;}).join('')}</tbody></table></div>
 <p class="small">${rows.length}건${rows.length>200?' · 최근 200건 표시, 날짜나 환자로 좁혀 조회하세요.':''} · 예약표상 횟수와 실제 치료 시행 기록은 별도로 관리합니다.</p><button class="btn" data-action="today-bookings">오늘 예약</button>`,'sheet-management',true);
}
function showSheetDetail(id){
 const a=appointmentFromId(id),t=a.sheetTreatment;
 if(removedFromGoogleSheet(a))throw Error('예약이 구글 시트에서 삭제되었습니다. 목록을 다시 조회하세요.');
 const completed=state.sessions.filter(x=>x.patientId===a.patientId&&x.therapyId===t.therapyId&&x.status==='completed'&&(C.trackingMode(x)==='check'?C.checked(x):Number.isFinite(x.startedAt)));
 const earlier=state.appointments.filter(x=>x.id!==a.id&&x.patientId===a.patientId&&x.sheetTreatment&&!removedFromGoogleSheet(x)).sort((x,y)=>y.date.localeCompare(x.date));
 openModal('예약 치료 상세',`<div class="notice"><strong>${esc(displayName(a.name))} · ${esc(displayChart(a.chart))}</strong><p>${esc(a.date)} ${esc(a.time)} · ${esc(t.label)} · 원본 ${esc(t.original)}</p><small>등록 ${esc(E.timestamp(t.createdAt))} · 수정 ${esc(E.timestamp(t.updatedAt))}</small></div>
 <p>${t.therapyId==='reservation-physio'?'실제 치료 종류는 배정 화면에서 확인합니다.':'실제 완료·시행 체크 기록 '+completed.length+'건 · 현재 FLOW에 남은 같은 치료 종류 기록'}</p><p>원본 횟수 ${t.sourceCount??'—'} · Free ${esc(t.freeMark||'—')} · ${esc(sheetFreeLabels[t.freeState])}</p>
 ${userCan('edit')&&a.status!=='cancelled'?`<form id="sheetDetailEdit" data-id="${esc(id)}" data-at="${t.updatedAt}"><div class="sheet-tools"><label>수동 횟수 (비우면 원본 사용)<input name="count" type="number" min="0" max="9999" value="${t.countOverride??''}"></label>
 ${t.freeMark?`<label>Free 확인 결과<select name="free"><option value="">현재 상태 유지</option><option value="pending">확인 필요</option><option value="not-free">아님</option><option value="confirmed">확인</option></select></label>`:''}<button class="btn primary">저장</button></div></form>`:''}
 <details><summary>관련 예약 ${earlier.length}건</summary>${earlier.slice(0,200).map(x=>`<p>${esc(x.date)} ${esc(x.time)} · ${esc(x.sheetTreatment.label)} ${sheetBadge(x)}</p>`).join('')}</details>
 <details><summary>변경 이력 ${a.sheetHistory?.length||0}건</summary>${(a.sheetHistory||[]).slice().reverse().map(h=>`<p>${esc(E.timestamp(h.at))} · ${esc(E.actorName(state,h.actor))}<br>${[h.before,h.after].map(x=>esc(x?[x.original,x.countOverride??x.sourceCount??'—',sheetFreeLabels[x.freeState]].join(' / '):'—')).join(' → ')}</p>`).join('')}</details>
 <button class="btn" data-action="sheet-manage">목록</button>`,'sheet-detail');
}
function showAppointmentFree(a,after='queue'){
 const t=a.sheetTreatment;
 if(!userCan('edit')||a.date!==C.day(now())||!['scheduled','queued'].includes(a.status))throw Error('오늘 접수할 예약과 수정 권한을 확인하세요.');
 openModal('Free 여부 확인',`<div class="notice"><strong>${esc(displayName(a.name))}</strong><p>${esc(t.label)} · ${esc(t.freeMark)}</p></div><p>Free인가요?</p>
 <div class="modal-footer"><button class="btn" data-action="today-bookings">취소</button>${[['not-free','아님'],['confirmed','확인']].map(([value,label])=>`<button class="btn ${value==='confirmed'?'primary':''}" data-action="sheet-receive" data-id="${esc(a.id)}" data-at="${t.updatedAt}" data-choice="${value}" data-next="${after}">${label}</button>`).join('')}</div>`,'sheet-free');
}
function appointmentFromId(id){const a=(state.appointments||[]).find(a=>a.id===id);if(!a)throw Error('예약 정보가 변경되었습니다. 예약 목록을 새로 확인하세요.');return a;}
async function showAppointmentAdmit(id){const a=appointmentFromId(id);if(a.date!==C.day(now())||!['scheduled','queued'].includes(a.status))throw Error('오늘 예약만 바로 입실할 수 있습니다.');if(a.status==='queued'){showFlowAdmission(a.queueId);return;}if(a.sheetTreatment?.freeState==='pending'){showAppointmentFree(a,'admit');return;}if(a.sheetTreatment){await dispatch({type:'APPOINTMENT_TO_QUEUE',appointmentId:a.id});showFlowAdmission(appointmentFromId(id).queueId);return;}const current=state.patients.find(p=>p.chart===a.chart);if(current&&current.name!==a.name)throw Error('환자 원본 차트번호와 예약표 이름이 다릅니다. 확인하세요.');if(state.beds.some(b=>b.visitId&&b.patientId===current?.id))throw Error('이미 다른 베드에 입실한 환자입니다.');const beds=sortedMenuBeds(state.beds).filter(b=>!b.visitId&&(b.readiness||'ready')==='ready');if(!beds.length)throw Error('사용 가능한 베드가 없습니다.');
 openModal('예약 환자 · 빈 베드 배정',`<form id="appointmentAdmitForm" data-id="${esc(a.id)}" data-revision="${state.revision}"><div class="notice"><strong>${esc(a.name)}</strong> · 차트번호 ${esc(a.chart)}<br>예약 ${esc(a.date)} ${esc(a.time||'시간 없음')} · ${esc(a.therapy||'치료명 미기재')}</div><div class="field"><label for="appointmentBed">사용 가능한 베드</label><select id="appointmentBed">${beds.map(b=>`<option value="${esc(b.id)}">${b.number}번 베드</option>`).join('')}</select></div><div class="field"><label for="appointmentBody">오늘 치료 부위 (확인 후 수정 가능)</label><input id="appointmentBody" value="${esc(a.body)}" maxlength="150"></div><div class="field"><label for="appointmentNote">예약 참고사항 (치료 사실 아님)</label><textarea id="appointmentNote" maxlength="200">${esc(safeAppointmentNote(a))}</textarea></div><label class="checkbox-line"><input type="checkbox" id="appointmentAdmitConfirmed" required>환자와 차트번호, 오늘 처방을 별도로 확인했습니다.</label><div class="modal-footer"><button class="btn" type="button" data-action="appointments">취소</button><button class="btn primary" type="submit">선택한 베드에 입실</button></div></form>`,'appointment-admit');}
function showNewAppointment(){openModal('예약 직접 등록',`<form id="appointmentManualForm"><div class="form-two"><div class="field"><label>예약 날짜</label><input id="appointmentNewDate" type="date" value="${esc(appointmentViewDate)}" required></div><div class="field"><label>예약 시간 (선택)</label><input id="appointmentNewTime" type="time"></div></div><div class="form-two"><div class="field"><label>차트번호</label><input id="appointmentNewChart" maxlength="40" required></div><div class="field"><label>환자명</label><input id="appointmentNewName" maxlength="50" required></div></div><div class="form-two"><div class="field"><label>예약 치료 (참고용)</label><input id="appointmentNewTherapy" maxlength="120"></div><div class="field"><label>치료 부위</label><input id="appointmentNewBody" maxlength="150"></div></div><div class="form-two"><label>담당자<select id="appointmentNewStaff">${fix34StaffOptions()}</select></label><label>예정 시간 (분)<input type="number" id="appointmentNewMinutes" min="1" max="480"></label></div><div class="field"><label>비고</label><textarea id="appointmentNewNote" maxlength="160"></textarea></div><div class="notice">이 예약은 치료 처방·시행 기록이 아닙니다. 베드 배정 후 원장 처방과 환자 정보를 별도 확인하세요.</div><button class="btn primary full" type="submit">예약 일정 저장</button></form>`,'appointment-new');}
async function appointmentAction(a,el){if(await googleBookingAction(a,el))return true;const id=el.dataset.id;
 switch(a){
 case 'appointments':showAppointments();return true;
 case 'appointment-open-import':showAppointmentImport();return true;
 case 'appointment-new':showNewAppointment();return true;
 case 'today-bookings':daySearch=dayTherapy=dayStaff='';showTodayBookings();return true;
 case 'sheet-manage':showSheetManagement();return true;
 case 'sheet-detail':showSheetDetail(id);return true;
 case 'sheet-save':await saveSheet();return true;
 case 'sheet-page':sheetDraft.offset+=Number(el.dataset.delta);paintSheet();return true;
 case 'sheet-approve':{const i=Number(el.dataset.index),item=sheetPreview(sheetDraft)[i];if(item?.kind==='review')sheetDraft.approved.set(i,item.old.id+':'+item.old.updatedAt);paintSheet();return true;}
 case 'sheet-receive':{
  const a=appointmentFromId(id);
  if(a.status==='queued')await dispatch({type:'BOOKING_TREATMENT_UPDATE',appointmentId:id,expectedAt:Number(el.dataset.at),freeState:el.dataset.choice});
  else await dispatch({type:'APPOINTMENT_TO_QUEUE',appointmentId:id,expectedSheetAt:Number(el.dataset.at),freeState:el.dataset.choice});
  if(el.dataset.next==='admit')showFlowAdmission(appointmentFromId(id).queueId);else showTodayBookings(a.date);
  toast('Free 확인 결과를 저장했습니다.');return true;
 }
 case 'appointment-queue':{const row=appointmentFromId(id);
  if(!row.chart)throw Error('예약의 차트번호를 먼저 확인해 주세요.');
  if(!confirm(displayName(row.name)+' · 차트 '+displayChart(row.chart)+' · '+(row.time||'시간 미지정')+' · '+(row.therapy||'치료 미기재')+'\n이 예약 환자의 도착을 확인할까요?'))return true;
  const existing=state.queue.find(q=>q.status==='waiting'&&q.chart===row.chart);
  if(existing){if(existing.name!==row.name)throw Error('같은 차트번호의 이름이 다릅니다. 예약을 확인하세요.');
   showQueue(false);const item=Array.from(document.querySelectorAll('[data-queue-gesture]')).find(el=>el.dataset.queueGesture===existing.id);
   item?.scrollIntoView({block:'center'});item?.focus();toast('이미 대기 중인 환자입니다.');return true;}
  if(row.sheetTreatment?.freeState==='pending'){showAppointmentFree(row);return true;}await dispatch({type:'APPOINTMENT_TO_QUEUE',appointmentId:id});showTodayBookings(row.date);toast('오늘 예약을 입실 대기에 등록했습니다.');return true;}
 case 'appointment-admit':await showAppointmentAdmit(id);return true;
 case 'appointment-cancel':{const reason=prompt('예약 취소 사유를 입력하세요. (예약표 기록은 보존됩니다.)');if(reason!==null){await dispatch({type:'CANCEL_APPOINTMENT',appointmentId:id,reason});showAppointments();}return true;}
 default:return false;
 }}
async function appointmentSubmit(f){
 if(await googleBookingSubmit(f))return true;
 if(['sheetAnalyze','sheetBulk'].includes(f.id)&&sheetDraft?.saving)return true;
 if(f.id==='sheetAnalyze'){loadSheetText(new FormData(f).get('rows'));return true;}
 if(f.id==='sheetBulk'){
  const d=sheetDraft, data=new FormData(f), date=data.get('date'),rawTherapy=data.get('therapy').trim();
  d.rows.forEach((r,i)=>{if(!d.excluded.has(i)){const changes={...d.edits.get(i),...(date?{date,dateSource:'manual'}:{}),...(rawTherapy?{rawTherapy}:{})};d.edits.set(i,changes);Object.assign(r,changes);d.approved.delete(i);}});
  paintSheet();return true;
 }
 if(f.id==='todayFilter'){const d=new FormData(f);daySearch=d.get('search').trim();dayTherapy=d.get('therapy');dayStaff=d.get('staff')||'';showTodayBookings(d.get('date'));return true;}
 if(f.id==='sheetManageFilter'){showSheetManagement(Object.fromEntries(new FormData(f)));return true;}
 if(f.id==='sheetDetailEdit'){
  const d=new FormData(f),count=d.get('count'),freeState=d.get('free');
  await dispatch({type:'BOOKING_TREATMENT_UPDATE',appointmentId:f.dataset.id,expectedAt:Number(f.dataset.at),countOverride:count===''?null:Number(count),...(freeState?{freeState}:{})});
  showSheetDetail(f.dataset.id);return true;
 }
if(f.id==='appointmentAdmitForm'){if(!$('#appointmentAdmitConfirmed')?.checked)throw Error('환자와 차트번호 확인에 동의해 주세요.');const a=appointmentFromId(f.dataset.id);const bedId=$('#appointmentBed').value;await dispatch({type:'ADMIT',appointmentId:a.id,chart:a.chart,name:a.name,bedId:$('#appointmentBed').value,queueId:a.queueId||undefined,body:$('#appointmentBody').value,note:$('#appointmentNote').value,expectedRevision:Number(f.dataset.revision)});closeModal();selectBed(bedId);toast('예약 환자를 입실했습니다. 실제 치료 항목은 당일 처방을 확인하고 추가하세요.');return true;}
 if(f.id==='appointmentManualForm'){const row={date:$('#appointmentNewDate').value,time:$('#appointmentNewTime').value,chart:$('#appointmentNewChart').value.trim(),name:$('#appointmentNewName').value.trim(),therapy:$('#appointmentNewTherapy').value.trim(),body:$('#appointmentNewBody').value.trim(),note:$('#appointmentNewNote').value.trim(),bookingStaffId:$('#appointmentNewStaff')?.value||null,plannedMinutes:Number($('#appointmentNewMinutes')?.value)||null};await dispatch({type:'IMPORT_APPOINTMENTS',rows:[row],autoQueueToday:false,repeatConfirmed:f.dataset.checkedSlot==='yes'});appointmentViewDate=row.date;showAppointments();toast('예약을 저장했습니다. 대기 또는 베드에 배정할 수 있습니다.');return true;}return false;}
async function appointmentChange(e){const target=e.target;
 const d=sheetDraft;
 if(target.id==='appointmentDate'){showAppointments(target.value);return true;}
 if(!d||modalKind!=='appointment-import')return false;
 if(d.saving)return true;
 if(target.id==='sheetFile'){
  const epoch=sessionEpoch, file=target.files?.[0];if(!file)return true;
  const sheets=await PTAppointments.fromFile(file);
  if(epoch!==sessionEpoch||d!==sheetDraft||modalKind!=='appointment-import')return true;
  d.sheets=sheets;d.sheet=0;d.text='';d.edits.clear();d.excluded.clear();d.approved.clear();d.report=null;
  sheetRows(d,true);paintSheet();return true;
 }
 if(['sheetDate','sheetYear','sheetSelect'].includes(target.id)){
  if(target.id==='sheetDate')d.date=target.value;
  if(target.id==='sheetYear')d.year=target.value;
  if(target.id==='sheetSelect'){d.sheet=Number(target.value);d.edits.clear();d.excluded.clear();}
  d.approved.clear();d.report=null;sheetRows(d,true);paintSheet();return true;
 }
 if(target.id==='sheetReveal'){appointmentReveal=target.checked;paintSheet();return true;}
 if(target.dataset.sheetField){
  const i=Number(target.dataset.sheetIndex),key=target.dataset.sheetField;
  const edit={...d.edits.get(i),[key]:target.value.trim(),...(['chart','name'].includes(key)?{inputIssue:''}:{}),...(key==='date'?{dateSource:'manual'}:{})};
  d.edits.set(i,edit);Object.assign(d.rows[i],edit);d.approved.delete(i);paintSheet(true);return true;
 }
 if(target.dataset.sheetInclude!==undefined){const i=Number(target.dataset.sheetInclude);target.checked?d.excluded.delete(i):d.excluded.add(i);paintSheet(true);return true;}
 return false;}

// v1.9.118: time-grid editing uses the existing atomic appointment commands.
let calendarMode='week',calendarSelection=new Set(),calendarMove=null,calendarEdit=null,calendarAnchor=null;
function calendarClock(n){return String(Math.floor(n/60)).padStart(2,'0')+':'+String(n%60).padStart(2,'0');}
function calendarMinute(t){return /^([01]\d|2[0-3]):[0-5]\d$/.test(t)?Number(t.slice(0,2))*60+Number(t.slice(3)):null;}
function calendarDates(date,count=7){const at=Date.parse(date+'T00:00:00Z');if(!Number.isFinite(at))throw Error('날짜를 확인하세요.');const offset=count===1?0:(new Date(at).getUTCDay()+6)%7;return Array.from({length:count},(_,i)=>new Date(at+(i-offset)*86400000).toISOString().slice(0,10));}
function calendarHours(){const h=state.settings.appointmentHours;return h&&Number.isInteger(h.start)&&Number.isInteger(h.end)&&h.start>=0&&h.end<=1430&&h.start<h.end?h:{start:480,end:1200};}
function calendarCurrentRows(){const days=calendarDates(appointmentViewDate,calendarMode==='day'?1:7);return visibleBookingRows().filter(a=>days.includes(a.date)&&a.status!=='cancelled').sort((a,b)=>a.date.localeCompare(b.date)||(a.time||'99:99').localeCompare(b.time||'99:99'));}
function calendarCard(a){const editable=userCan('edit')&&(a.status==='scheduled'||googleHistory(a)),mask=workPrefs.privacy&&!appointmentReveal;return `<article class="calendar-card" data-calendar-editable="${editable}" data-calendar-drag="${esc(a.id)}" data-status="${esc(a.status)}"><label class="calendar-pick"><input type="checkbox" data-calendar-select="${esc(a.id)}" ${calendarSelection.has(a.id)?'checked':''} aria-label="${esc(mask?C.maskName(a.name):a.name)} 예약 선택"><span>${esc(a.time||'시간 미지정')}</span></label><button type="button" class="calendar-card-open" data-action="calendar-edit" data-id="${esc(a.id)}"><strong>${esc(mask?C.maskName(a.name):a.name)}</strong><small>${esc(mask?C.maskChart(a.chart):a.chart)}${a.therapy?' · '+esc(a.therapy):''}</small></button><small>${userCan('edit')&&a.status==='queued'?'대기 등록됨':a.status==='admitted'?'입실 완료':'예약'}${a.body&&!mask?' · '+esc(a.body):''}</small>${a.date===C.day(now())&&userCan('edit')&&['scheduled','queued'].includes(a.status)?`<button class="btn small" data-action="appointment-queue" data-id="${esc(a.id)}">${a.status==='queued'?'대기 위치 보기':'도착 · 대기 등록'}</button>`:''}</article>`;}
function showAppointments(date=appointmentViewDate){
 appointmentViewDate=PTAppointments.dateText(date)||C.day();if(calendarMode==='list'){showAppointmentList(appointmentViewDate);return;}
 const days=calendarDates(appointmentViewDate,calendarMode==='day'?1:7),h=calendarHours(),rows=calendarCurrentRows(),outside=rows.filter(a=>{const m=calendarMinute(a.time);return m===null||m<h.start||m>h.end+9;}),buckets=new Map(),waitMarkers=calendarWaitMarkers(days);
 for(const a of rows){const m=calendarMinute(a.time);if(m===null)continue;const key=a.date+'|'+(Math.floor(m/10)*10);if(!buckets.has(key))buckets.set(key,[]);buckets.get(key).push(a);}
 openModal('예약표 · 10분 시간표',`<div class="calendar-toolbar cal183"><div class="calendar-navigation"><button class="btn small" data-action="calendar-shift" data-step="-1" aria-label="이전 기간">‹</button><input type="date" id="appointmentDate" value="${appointmentViewDate}" aria-label="예약일"><button class="btn small" data-action="calendar-shift" data-step="1" aria-label="다음 기간">›</button><button class="btn small" data-action="calendar-today">오늘</button></div><div class="calendar-navigation calSwitch183">${[['day','일간'],['week','주간'],['list','목록']].map(([v,l])=>`<button class="btn small ${calendarMode===v?'primary':''}" data-action="calendar-view" data-mode="${v}">${l}</button>`).join('')}${fix34Button('free','빈 시간 찾기')}</div></div>
 <div class="calendar-toolbar cal183 secondary183"><span>${days[0]} ~ ${days.at(-1)} · ${rows.length}건</span>
 <div class="calendar-navigation"><button class="btn small" data-action="calendar-wait">예약 대기</button>
 <details><summary>예약 도구</summary><div>${userCan('edit')?fix34Button('repeat','반복 예약'):''}<button class="btn small" data-action="calendar-hours">표시 시간</button>${fix34Button('saturday','토요일 치료 시간')}</div></details>
 <details><summary>자료 관리</summary><div><button class="btn small" data-action="calendar-copy">선택 / 전체 복사</button><button class="btn small" data-action="calendar-paste" ${userCan('edit')?'':'disabled'}>붙여넣기</button><button class="btn small" data-action="appointment-open-import">Excel 파일</button><button class="btn small" data-action="calendar-backup">Drive 백업</button>${googleBookingButton()}</div></details>
 <details><summary aria-label="예약표 도움말">?</summary><div class="help183">빈 칸의 +로 등록 · 예약 카드를 드래그해 이동 · 이름을 눌러 수정. 같은 시간의 여러 예약은 함께 표시합니다. 붙여넣기는 미리보기 후 저장합니다.</div></details></div></div>
 <div class="calendar-scroll" tabindex="0" aria-label="예약 시간표"><table class="calendar-table"><thead><tr><th scope="col">시간</th>${days.map(d=>`<th scope="col" class="${d===C.day(now())?'is-today':''}">${d.slice(5)} ${['일','월','화','수','목','금','토'][new Date(d+'T00:00:00Z').getUTCDay()]}</th>`).join('')}</tr></thead><tbody>${Array.from({length:(h.end-h.start)/10+1},(_,i)=>h.start+i*10).map(m=>`<tr class="${m%60===0?'calendar-hour':''}"><th scope="row">${calendarClock(m)}</th>${days.map(d=>`<td tabindex="0" data-calendar-date="${d}" data-calendar-time="${calendarClock(m)}" aria-label="${d} ${calendarClock(m)}">${(buckets.get(d+'|'+m)||[]).map(calendarCard).join('')}${waitMarkers.get(d+'|'+m)||''}<button class="calendar-add" data-action="calendar-new" data-date="${d}" data-time="${calendarClock(m)}" aria-label="${d} ${calendarClock(m)} 예약 추가" ${userCan('edit')?'':'disabled'}>+</button></td>`).join('')}</tr>`).join('')}</tbody></table></div>${outside.length?`<details open class="calendar-outside"><summary>표시 시간 밖 · 시간 미지정 예약 ${outside.length}건</summary>${outside.map(calendarCard).join('')}</details>`:''}${pendingBookingHTML(appointmentViewDate)}<p class="small">예약과 변경 이력은 기존 Flow 서버에 저장됩니다. 내부망 자료는 클라우드 전송 후 기존 암호화 Drive 백업 대상에 포함됩니다.</p>`,'appointments',true);
}
function showCalendarPaste(text=''){showAppointmentImport(text);}
function showCalendarEdit(id){const a=visibleBookingRows().find(a=>a.id===id);if(googleHistory(a)){showGoogleHistoryEdit(id);return;}if(!a)throw Error('예약이 변경되었습니다.');calendarEdit={id:a.id,base:EF.snapshot(a)};if(a.status!=='scheduled'||!userCan('edit')){openModal('예약 확인',appointmentRowHTML(a),'calendar-detail',true);return;}
 openModal('예약 수정',`<form id="calendarEditForm"><p>차트 ${esc(displayChart(a.chart))} · 예약 상태</p><div class="form-two">${[['date','날짜','date'],['time','시간','time'],['name','환자명','text'],['therapy','치료','text'],['body','부위','text'],['note','메모','text']].map(([k,label,type])=>`<label>${label}<input name="${k}" type="${type}" value="${esc(a[k]||'')}" maxlength="${k==='name'?50:k==='therapy'?120:k==='body'?150:160}" ${['date','time','name'].includes(k)?'required':''}></label>`).join('')}</div><div class="modal-footer"><button class="btn" type="button" data-action="appointments">취소</button><button class="btn primary" type="submit">예약 수정 저장</button></div></form><details><summary>접수 · 취소 · 기존 변경 이력</summary><button type="button" class="btn small" data-action="calendar-wait-edit" data-id="${esc(a.id)}">예약대기 등록 · 수정</button>${appointmentRowHTML(a)}${(a.importChanges||[]).slice(-20).reverse().map(x=>`<p>${esc(E.timestamp(x.at))} · ${esc(E.actorName(state,x.actor))}<br>${esc(x.before.date)} ${esc(x.before.time)} → ${esc(x.after.date)} ${esc(x.after.time)}</p>`).join('')}</details>`,'calendar-edit',true);
}
function showCalendarMove(id,date,time){const a=visibleBookingRows().find(a=>a.id===id);if(googleHistory(a)){showGoogleHistoryEdit(id,{date,time});return;}if(!a||a.status!=='scheduled'||!userCan('edit'))throw Error('미접수 예약만 이동할 수 있습니다.');calendarMove={id,base:EF.snapshot(a),date,time};openModal('예약 시간 이동',`<form id="calendarMoveForm"><h3>${esc(displayName(a.name))}</h3><p>${esc(a.date)} ${esc(a.time)} → <strong>${esc(date)} ${esc(time)}</strong></p><label>변경 사유<input name="reason" required maxlength="200" value="예약표 드래그 이동"></label><div class="modal-footer"><button type="button" class="btn" data-action="appointments">취소</button><button type="submit" class="btn primary">이 시간으로 이동</button></div></form>`,'calendar-move');}
async function calendarAction(a,el){if(!a.startsWith('calendar-'))return false;
 if(await calendarWaitAction(a,el))return true;
 if(a==='calendar-view'){calendarMode=['day','week','list'].includes(el.dataset.mode)?el.dataset.mode:'week';showAppointments();}
 else if(a==='calendar-shift'){showAppointments(new Date(Date.parse(appointmentViewDate+'T00:00:00Z')+Number(el.dataset.step)*(calendarMode==='day'?1:7)*86400000).toISOString().slice(0,10));}
 else if(a==='calendar-today')showAppointments(C.day(now()));
 else if(a==='calendar-new'){if(!userCan('edit'))throw Error('수정 권한이 필요합니다.');appointmentViewDate=el.dataset.date;showNewAppointment();$('#appointmentNewDate').value=el.dataset.date;$('#appointmentNewTime').value=el.dataset.time;}
 else if(a==='calendar-edit')showCalendarEdit(el.dataset.id);
 else if(a==='calendar-hours'){const h=calendarHours();openModal('예약표 표시 시간',`<form id="calendarHoursForm" data-updated="${state.settings.updatedAt||0}"><div class="form-two"><label>첫 시간<input name="start" type="time" step="600" value="${calendarClock(h.start)}" required></label><label>마지막 시간<input name="end" type="time" step="600" value="${calendarClock(h.end)}" required></label></div><p>10분 단위 · 기본 08:00~20:00. 표시 범위 밖 예약도 별도로 표시하며 삭제하지 않습니다. 모든 직원에게 공유됩니다.</p><button type="submit" class="btn primary" ${canManageStaff()?'':'disabled'}>표시 시간 저장</button>${canManageStaff()?'':'<p>공유 시간 설정은 관리자가 변경할 수 있습니다.</p>'}</form>`,'calendar-hours');}
 else if(a==='calendar-copy'){if(workPrefs.privacy&&!appointmentReveal)throw Error('환자명 가림 상태에서는 원본 복사를 제한합니다. 화면 설정에서 가림을 해제한 뒤 복사하세요.');const rows=calendarCurrentRows().filter(x=>!calendarSelection.size||calendarSelection.has(x.id));if(!rows.length)throw Error('복사할 예약이 없습니다.');const fields=['date','time','chart','name','therapy','body','note','id'];const quote=v=>'"'+E.safeTSV(String(v??'')).replaceAll('"','""')+'"';await copyText([['날짜','시간','차트번호','이름','치료','부위','메모','예약ID'].join('\t'),...rows.map(x=>fields.map(k=>quote(x[k])).join('\t'))].join('\n'),rows.length+'건을 복사했습니다.');}
 else if(a==='calendar-paste'){if(!userCan('edit'))throw Error('수정 권한이 필요합니다.');showCalendarPaste();}
 else if(a==='calendar-backup'){openModal('예약표 · Google Drive 백업',`<p>예약과 변경 이력, 표시 시간 설정은 Flow 원본에 포함되어 암호화 백업됩니다.</p><ol><li>내부망 서버에 예약 저장</li><li>클라우드 동기화 완료</li><li>기존 매일 23시 암호화 백업에서 Drive 저장·검증</li></ol><p>내부망에만 남은 미전송 변경분은 Drive 백업에 아직 포함되지 않습니다. 이 버튼은 즉시 업로드 완료를 의미하지 않습니다.</p><div class="modal-footer"><button class="btn" data-action="flow-save-detail">전송 상태 확인</button><a class="btn" href="https://refoum-flow.joju93.chatgpt.site/backup-manage.html" target="_blank" rel="noopener">백업 검증 결과</a></div>`,'calendar-backup');}
 return true;
}
async function calendarSubmit(f){
 if(f.id==='calendarWaitForm'){
  const windows=[...f.querySelectorAll('.calendar-wait-window')].filter(row=>row.querySelector('[name=from]').value).map(row=>{
   const value=name=>row.querySelector('[name='+name+']').value;
   return {from:value('from'),to:value('to')||value('from'),start:value('start'),end:value('end'),days:[...row.querySelectorAll('[name=day]:checked')].map(x=>Number(x.value))};
  });
  await dispatch({type:'BOOKING_WAIT_SAVE',appointmentId:f.dataset.id,windows,expectedRevision:state.revision});showCalendarWait();return true;
 }
 if(f.id==='calendarHoursForm'){if(!canManageStaff())throw Error('관리자 권한이 필요합니다.');const d=new FormData(f);await dispatch({type:'SET_CLINIC',name:state.settings.clinicName,expectedUpdatedAt:Number(f.dataset.updated),appointmentHours:{start:calendarMinute(d.get('start')),end:calendarMinute(d.get('end'))}});showAppointments();return true;}
 if(f.id==='calendarEditForm'){if(!calendarEdit)throw Error('예약을 다시 여세요.');const d=new FormData(f),row={...calendarEdit.base,...Object.fromEntries(d)};await dispatch({type:'EFF_APPOINTMENTS',items:[{kind:'update',id:calendarEdit.id,base:calendarEdit.base,row}]});calendarEdit=null;showAppointments(row.date);return true;}
 if(f.id==='calendarMoveForm'){const m=calendarMove,a=state.appointments.find(x=>x.id===m?.id);if(!m||!a||JSON.stringify(EF.snapshot(a))!==JSON.stringify(m.base))throw Error('다른 직원이 예약을 변경했습니다. 다시 선택하세요.');const reason=new FormData(f).get('reason');await dispatch({type:'RESCHEDULE_APPOINTMENT',appointmentId:m.id,date:m.date,time:m.time,reason,expectedRevision:state.revision});calendarMove=null;showAppointments(m.date);return true;}
 return false;
}
document.addEventListener('change',e=>{if(e.target.matches('[data-calendar-select]')){const id=e.target.dataset.calendarSelect;e.target.checked?calendarSelection.add(id):calendarSelection.delete(id);}});
document.addEventListener('focusin',e=>{const cell=e.target.closest('[data-calendar-date]');if(cell)calendarAnchor={date:cell.dataset.calendarDate,time:cell.dataset.calendarTime};});
let calendarDrag=null,highlightedCalendarCell=null,suppressCalendarClick=false;
function highlightCalendarDrop(cell){
 if(cell===highlightedCalendarCell)return;
 highlightedCalendarCell?.classList.remove('calendar-drop-target');
 highlightedCalendarCell=cell;
 cell?.classList.add('calendar-drop-target');
}
function calendarTargetAt(x,y,scroll){
 const el=document.elementFromPoint(x,y);
 if(!el||el.closest('.calendar-scroll')!==scroll||modalKind!=='appointments')return null;
 const cell=el.closest('td[data-calendar-date][data-calendar-time]');
 return cell?{cell,other:el.closest('[data-calendar-drag]')?.dataset.calendarDrag}:null;
}
function calendarEdgeSpeed(position,length){
 const zone=Math.min(56,length/4);
 if(position<zone)return -22*(1-position/zone)**2;
 if(position>length-zone)return 22*(1-(length-position)/zone)**2;
 return 0;
}
function cancelCalendarDrag(){
 const drag=calendarDrag;calendarDrag=null;
 if(!drag?.active)return;
 suppressCalendarClick=true;
 if(drag.frame)cancelAnimationFrame(drag.frame);
 drag.card.classList.remove('calendar-drag-source');
 drag.host.classList.remove('calendar-drag-active');
 if(drag.host.hasPointerCapture(drag.pointerId))drag.host.releasePointerCapture(drag.pointerId);
 highlightCalendarDrop(null);
}
function scrollCalendarDrag(timestamp){
 const drag=calendarDrag;
 if(!drag?.active)return;
 drag.frame=0;
 const {x,y,scroll,host}=drag;
 if(!scroll.isConnected||modalKind!=='appointments'){cancelCalendarDrag();return;}
 const bounds=scroll.getBoundingClientRect(),outer=host.getBoundingClientRect();
 const contentLeft=bounds.left+scroll.clientLeft,contentTop=bounds.top+scroll.clientTop;
 const left=Math.max(contentLeft,outer.left,0),top=Math.max(contentTop,outer.top,0);
 const width=Math.min(contentLeft+scroll.clientWidth,outer.right,innerWidth)-left;
 const height=Math.min(contentTop+scroll.clientHeight,outer.bottom,innerHeight)-top;
 const el=document.elementFromPoint(x,y);
 if(x<left||x>=left+width||y<top||y>=top+height||el?.closest('.calendar-scroll')!==scroll){drag.lastFrame=0;highlightCalendarDrop(null);return;}
 const speedX=calendarEdgeSpeed(x-left,width),speedY=calendarEdgeSpeed(y-top,height);
 const step=drag.lastFrame?Math.min((timestamp-drag.lastFrame)/16.67,2):1;
 drag.lastFrame=timestamp;
 const beforeX=scroll.scrollLeft,beforeY=scroll.scrollTop;
 if(speedX||speedY)scroll.scrollBy({left:Math.round(speedX*step),top:Math.round(speedY*step),behavior:'instant'});
 highlightCalendarDrop(calendarTargetAt(x,y,scroll)?.cell||null);
 if(scroll.scrollLeft!==beforeX||scroll.scrollTop!==beforeY)drag.frame=requestAnimationFrame(scrollCalendarDrag);
}
document.addEventListener('pointerdown',e=>{
 if(e.isPrimary)suppressCalendarClick=false;
 if(modalKind!=='appointments'||e.button!==0||!e.isPrimary||e.pointerType==='touch'||e.target.closest('input,label'))return;
 const card=e.target.closest('[data-calendar-editable=true]'),scroll=$('#modalBody .calendar-scroll');
 if(!card||!scroll||!userCan('edit'))return;
 const appointment=visibleBookingRows().find(a=>a.id===card.dataset.calendarDrag);
 if(!appointment)return;
 calendarDrag={card,scroll,host:$('#modalBody'),pointerId:e.pointerId,id:appointment.id,base:JSON.stringify(EF.snapshot(appointment)),startX:e.clientX,startY:e.clientY,active:false,frame:0,lastFrame:0};
});
document.addEventListener('pointermove',e=>{
 const drag=calendarDrag;if(!drag||e.pointerId!==drag.pointerId)return;
 if(e.buttons===0||e.clientX<0||e.clientY<0||e.clientX>=innerWidth||e.clientY>=innerHeight){cancelCalendarDrag();return;}
 if(!drag.active){
  if(Math.hypot(e.clientX-drag.startX,e.clientY-drag.startY)<6)return;
  drag.host.setPointerCapture(e.pointerId);
  drag.active=true;
  drag.host.classList.add('calendar-drag-active');
  drag.card.classList.add('calendar-drag-source');
  document.getSelection()?.removeAllRanges();
 }
 e.preventDefault();drag.x=e.clientX;drag.y=e.clientY;
 if(!drag.frame)drag.frame=requestAnimationFrame(scrollCalendarDrag);
});
document.addEventListener('pointerup',e=>{
 const drag=calendarDrag;if(!drag||e.pointerId!==drag.pointerId)return;
 const target=drag.active?calendarTargetAt(e.clientX,e.clientY,drag.scroll):null;
 cancelCalendarDrag();
 if(!drag.active)return;
 if(!target||target.other===drag.id)return;
 try{
  const rows=visibleBookingRows(),appointment=rows.find(a=>a.id===drag.id);
  if(!appointment||JSON.stringify(EF.snapshot(appointment))!==drag.base)throw Error('다른 직원이 예약을 변경했습니다. 다시 선택하세요.');
  const {cell,other}=target;
  if(other&&!rows.some(a=>(a.id===drag.id||a.id===other)&&googleHistory(a)))fix34Swap(drag.id,other);
  else showCalendarMove(drag.id,cell.dataset.calendarDate,cell.dataset.calendarTime);
 }catch(err){fail(err);}
});
document.addEventListener('click',e=>{
 if(suppressCalendarClick&&e.detail>0){suppressCalendarClick=false;e.preventDefault();e.stopImmediatePropagation();}
},true);
for(const event of ['pointercancel','lostpointercapture'])document.addEventListener(event,e=>{if(calendarDrag?.pointerId===e.pointerId)cancelCalendarDrag();});
window.addEventListener('blur',cancelCalendarDrag);
document.addEventListener('keydown',e=>{if(e.key==='Escape'&&calendarDrag?.active){cancelCalendarDrag();e.preventDefault();e.stopImmediatePropagation();}},true);
document.addEventListener('paste',e=>{if(modalKind!=='appointments'||calendarMode==='list'||e.target.closest('input,textarea')||!e.target.closest('.calendar-scroll'))return;if(!userCan('edit'))return;e.preventDefault();showCalendarPaste(e.clipboardData.getData('text/plain'));});
document.addEventListener('keydown',e=>{if(modalKind!=='appointments'||!e.target.matches('td[data-calendar-date]'))return;const cell=e.target,row=cell.parentElement,table=cell.closest('table');let target;if(e.key==='ArrowLeft')target=cell.previousElementSibling;if(e.key==='ArrowRight')target=cell.nextElementSibling;if(e.key==='ArrowUp'||e.key==='ArrowDown'){const next=e.key==='ArrowUp'?row.previousElementSibling:row.nextElementSibling;target=next?.children[cell.cellIndex];}if(target?.matches('td[data-calendar-date]')){e.preventDefault();target.focus();}if(e.key==='Enter'){e.preventDefault();cell.querySelector('.calendar-add')?.click();}});

document.addEventListener('paste',e=>{
 if(modalKind!=='appointment-import'||!e.target.matches('#sheetAnalyze textarea')||sheetDraft?.saving)return;
 if(e.target.selectionStart!==0||e.target.selectionEnd!==e.target.value.length)return;
 const value=e.clipboardData?.getData('text/plain');
 if(!value||!/[\r\n\t]/.test(value))return;
 try{loadSheetText(value);e.preventDefault();}catch(err){fail(err);}
});

function googleBookingAvailable(){return !IS_TRAINING&&config.mode==='local-secure'&&config.googleReservationSync===true;}
function googleBookingButton(){return googleBookingAvailable()&&canManageStaff()?'<button class="btn small" data-action="sheets-settings">구글 시트 동기화</button>':'';}
function googleHistory(a){return !!a?.googleBooking&&a.chart===''&&['pending','cancelled'].includes(a.status);}
function removedFromGoogleSheet(a){
 return a.status==='cancelled'&&a.cancelBy==='google-sheets'&&!!a.googleBooking;
}
function visibleBookingRows(){
 return [...state.appointments,...(state.appointmentInbox||[]).filter(googleHistory)].filter(a=>!removedFromGoogleSheet(a));
}
const googleApi='/api/appointment-sheets/';
const googleNames={add:'추가',update:'수정',move:'이동',restore:'복원',cancel:'취소',missing:'삭제 재확인',await:'삭제 재확인'};
function googleCountText(counts){return Object.entries(googleNames).filter(([k])=>k!=='await').map(([key,label])=>label+' '+(counts[key]??0)+'건').join(' · ');}
function googleIssueList(data){
 if(!data?.issueCount)return '';
 return `<details><summary>검토 ${data.issueCount}건</summary><ul>${data.issues.map(row=>`<li>${esc(row.cell)} ${esc(row.date||'')} ${esc(row.time||'')} · ${esc(row.message)}</li>`).join('')}</ul></details>`;
}
function googlePreviewValue(row){
 if(!row)return '';
 return [row.date,row.time,displayChart(row.chart),displayName(row.name),row.therapy,row.count!=null?'예약표상 '+row.count+'회차':''].filter(Boolean).map(esc).join(' · ');
}
function googlePreviewHTML(review){
 if(!review)return '';
 return `<section class="notice"><strong>${esc(review.title)} · 연결 전 미리보기</strong><p>${esc(googleCountText(review.counts))}</p>
 ${review.hold?'<p>비어 있거나 형식이 달라진 범위의 자동 취소는 보류됩니다.</p>':''}
 ${review.changes.length?`<details open><summary>예상 변경 보기 · 최대 100건</summary><ol>${review.changes.map(x=>`<li><strong>${esc(googleNames[x.kind])} · ${esc(x.cell)}</strong><div>${googlePreviewValue(x.before)}${x.before&&x.after?' → ':''}${googlePreviewValue(x.after)}</div></li>`).join('')}</ol></details>`:''}
 ${googleIssueList(review)}<div class="modal-footer"><button type="button" class="btn primary" data-action="sheets-enable" data-ticket="${esc(review.ticket)}">확인하고 자동 동기화 시작</button></div></section>`;
}
async function showGoogleBookingSettings({review=null,source=null,authLink='',notice=''}={}){
 if(!googleBookingAvailable()||!canManageStaff())throw Error('내부망 서버 관리자만 구글 동기화를 설정할 수 있습니다.');
 const data=await api(googleApi+'status');
 source=source||data.source;
 const last=data.lastSuccess?E.timestamp(data.lastSuccess)+' (한국시간)':'연결 전';
 openModal('예약표 · 구글 시트 동기화',`
 <section class="notice"><strong>자동 동기화 ${data.enabled?'사용 중':'중지'} · ${data.intervalSeconds}초 주기</strong>
 <p>${data.connected?'구글 시트 조회 정상':data.serviceConfigured?'서비스 계정 설정됨 · 조회로 권한 확인':data.linked?'구글 계정 연결됨 · 조회 상태 확인 필요' :data.oauthAvailable?'구글 계정 인증을 시작하세요':'서버에서 Google 연동 설정이 필요합니다.'}</p>
 <p>마지막 정상 조회 ${esc(last)}</p>${data.result?`<p>${esc(googleCountText(data.result.counts))}</p>`:''}
 ${data.error?`<p role="alert">${esc(data.error)}</p>`:''}${data.result?.hold?'<p>원본 시트의 빈 범위나 일괄 변경을 확인할 때까지 자동 취소를 보류합니다.</p>':''}${googleIssueList(data.result)}</section>
 ${notice?`<p role="status">${esc(notice)}</p>`:''}
 <div class="appointment-toolbar">
 ${data.oauthAvailable?`<button type="button" class="btn" data-action="sheets-start-auth" ${data.enabled?'disabled':''}>${data.linked?'구글 계정 변경':'구글 계정 연결'}</button><button type="button" class="btn" data-action="sheets-complete-auth" ${data.enabled?'disabled':''}>인증 완료</button>`:''}
 ${data.verified?`<button type="button" class="btn" data-action="sheets-sync">지금 동기화</button>`:''}
 ${data.enabled?`<button type="button" class="btn" data-action="sheets-pause">자동 동기화 중지</button>`:''}
 ${data.linked?`<button type="button" class="btn" data-action="sheets-disconnect">FLOW 연결 해제</button>`:''}
 </div>
 ${authLink?`<p><a class="btn primary" target="_blank" rel="noopener noreferrer" href="${esc(authLink)}">새 탭에서 구글 계정 인증</a></p><p>구글 인증 후 이 창에서 인증 완료를 누르세요.</p>`:''}
 ${!data.oauthAvailable&&!data.serviceConfigured?`<section class="notice"><strong>서버 PC에서 먼저 설정</strong>
 <ol><li>Google Sheets API를 활성화하고 서비스 계정을 만듭니다.</li>
 <li>해당 예약표를 서비스 계정 이메일에 뷰어로 공유합니다.</li>
 <li>서버 패치의 <code>SETUP_GOOGLE_SHEETS.cmd</code>에서 서비스 계정 JSON을 선택합니다.</li>
 <li>서버를 다시 시작하고 이 화면에서 예약 미리보기를 누릅니다.</li></ol>
 ${data.oauthIncomplete?'<p>OAuth 설정을 입력한 경우 Client ID·Client Secret·리디렉션 주소와 서버 주소를 확인하세요.</p>':''}</section>`:''}
 <form id="googleBookingPreviewForm" class="sheet-tools">
 <label>구글 스프레드시트 주소<input type="url" name="url" required value="${esc(source.url)}"></label>
 <label>왼쪽 시간 열<input name="timeColumn" required maxlength="3" value="${esc(source.timeColumn)}"></label>
 <label>예약 셀 범위<input name="range" required maxlength="24" value="${esc(source.range)}"></label>
 <button type="submit" class="btn" ${data.linked&&!data.disabled?'':'disabled'}>예약 미리보기</button></form>
 <p class="small">주소에는 탭 ID(gid)를 포함하세요. 범위에는 1~4행 날짜 헤더와 시간 열을 빼고 예약 셀만 지정합니다. 다른 시트 연결 전에 미리보기를 확인하세요. 이전 원본의 예약은 보존됩니다.</p>
 ${googlePreviewHTML(review)}
 <div class="modal-footer"><button type="button" class="btn" data-action="appointments">예약표로 돌아가기</button></div>`,'google-booking',true);
}
function showGoogleHistoryEdit(id,when={}){
 const a=(state.appointmentInbox||[]).find(x=>x.id===id&&googleHistory(x)&&x.status==='pending');
 if(!a)throw Error('과거 예약을 다시 조회하세요.');
 if(!userCan('edit')||(workPrefs.privacy&&!appointmentReveal)){openModal('과거 예약',appointmentRowHTML(a),'calendar-detail');return;}
 openModal('과거 예약 수정',`<form id="googleBookingHistoryForm" data-id="${esc(a.id)}" data-at="${a.updatedAt}"><div class="form-two">
 <label>날짜<input name="date" type="date" required value="${esc(when.date||a.date)}"></label>
 <label>시간<input name="time" type="time" required value="${esc(when.time||a.time)}"></label>
 <label>예약자<input name="name" required maxlength="50" value="${esc(a.name)}"></label>
 <label>차트번호<input name="chart" maxlength="40" value="${esc(a.chart)}"></label>
 <label>치료<input name="therapy" maxlength="120" value="${esc(a.therapy||'')}"></label></div>
 <div class="modal-footer"><button type="button" class="btn" data-action="appointments">돌아가기</button><button type="submit" class="btn primary">저장</button></div></form>`,'google-history-edit',true);
}
async function googleBookingAction(action,el){
 if(action==='sheets-history-edit'){showGoogleHistoryEdit(el.dataset.id);return true;}
 if(!action.startsWith('sheets-'))return false;
 if(action==='sheets-settings'){await showGoogleBookingSettings();return true;}
 const command=action.slice(7);
 const result=await api(googleApi+command,{method:'POST',body:JSON.stringify({ticket:el.dataset.ticket})});
 if(command==='start-auth')await showGoogleBookingSettings({authLink:result.url});
 else {
  if(command==='sync'||command==='enable')await refresh();
  await showGoogleBookingSettings({notice:command==='enable'?'자동 동기화를 시작했습니다.':''});
 }
 return true;
}
async function googleBookingSubmit(form){
 if(!['googleBookingPreviewForm','googleBookingHistoryForm'].includes(form.id))return false;
 const values=Object.fromEntries(new FormData(form));
 if(form.id==='googleBookingPreviewForm'){
  const review=await api(googleApi+'preview',{method:'POST',body:JSON.stringify(values)});
  await showGoogleBookingSettings({review,source:values});
 }else{
  await api(googleApi+'history-edit',{method:'POST',body:JSON.stringify({...values,id:form.dataset.id,expectedAt:Number(form.dataset.at)})});
  await refresh();
  showAppointments(values.date);toast('과거 예약을 수정했습니다.');
 }
 return true;
}

// The same cancelled appointment anchors the calendar marker and the contact list.
function calendarWaitMarkers(days){
 const markers=new Map(),at=now();
 for(const a of state.appointments){
  if(a.status!=='cancelled'||!days.includes(a.date))continue;
  const minute=calendarMinute(a.time),count=PTOps.bookingWaitCandidates(state,a,at).length;
  if(minute===null||!count)continue;
  const key=a.date+'|'+Math.floor(minute/10)*10;
  const button=`<button class="btn small" type="button" data-action="calendar-wait-slot" data-id="${esc(a.id)}">${esc(a.time)} · 예약대기 후보 ${count}명</button>`;
  markers.set(key,(markers.get(key)||'')+button);
 }
 return markers;
}
function calendarWaitWindow(w={}){
 return `<fieldset class="calendar-wait-window"><legend>희망 날짜·시간</legend><div class="form-two">
 <label>시작 날짜<input name="from" type="date" value="${esc(w.from||'')}"></label>
 <label>마지막 날짜<input name="to" type="date" value="${esc(w.to||'')}"></label>
 <label>시작 시간<input name="start" type="time" value="${esc(w.start||'09:00')}"></label>
 <label>마지막 시간<input name="end" type="time" value="${esc(w.end||'18:00')}"></label></div>
 <div>${Array.from('일월화수목금토',(label,i)=>`<label><input name="day" type="checkbox" value="${i}" ${w.days?.includes(i)?'checked':''}>${label}</label>`).join(' ')}</div></fieldset>`;
}
function showCalendarWaitForm(id){
 const a=state.appointments.find(a=>a.id===id&&a.status==='scheduled');
 if(!a||!userCan('edit'))throw Error('변경 가능한 기존 예약을 선택하세요.');
 const old=(state.bookingWait||[]).find(r=>r.appointmentId===id&&r.status==='waiting');
 openModal('예약대기 등록 · 수정',`<form id="calendarWaitForm" data-id="${esc(id)}"><p>${esc(displayName(a.name))} · 기존 ${esc(a.date)} ${esc(a.time)}</p><p>마지막 날짜를 비우면 하루만 적용합니다. 요일 선택이 없으면 모든 요일입니다.</p>
 <div id="calendarWaitWindows">${(old?.windows||[{}]).map(calendarWaitWindow).join('')}</div>
 <div class="modal-footer"><button class="btn" type="button" data-action="calendar-wait-window">희망 날짜·시간 추가</button><button class="btn primary" type="submit">예약대기 저장</button></div></form>`,'calendar-wait-form',true);
}
function showCalendarWait(slotId=''){
 const at=now(),rows=state.bookingWait||[],slot=state.appointments.find(a=>a.id===slotId);
 const slots=state.appointments.filter(a=>a.status==='cancelled'&&PTOps.bookingWaitCandidates(state,a,at).length).sort((a,b)=>(a.date+a.time).localeCompare(b.date+b.time));
 const candidates=slot?PTOps.bookingWaitCandidates(state,slot,at):rows.filter(r=>['waiting','contacting'].includes(r.status));
 const cards=candidates.map(r=>{
  const a=state.appointments.find(a=>a.id===r.appointmentId);
  if(!a)return '';
  const expired=a.status!=='scheduled'||Date.parse(a.date+'T'+a.time+':00+09:00')<=at;
  if(expired&&r.status==='waiting')return '';
  const own=r.contact?.actor===currentUser?.id||!authenticatedMode();
  const control=(kind,label)=>`<button type="button" class="btn small" data-action="calendar-wait-${kind}" data-id="${esc(r.id)}" data-slot="${esc(slot?.id||r.contact?.slotId||'')}">${label}</button>`;
  let actions='';
  if(userCan('edit')){
   if(r.status==='contacting'&&own)actions=(slot?.id===r.contact.slotId&&!expired?control('confirm','통화 완료 · 이동 확인'):'')+control('release','부재')+control('decline','이 자리 거절');
   if(r.status==='waiting')actions=slot?control('claim','연락 시작'):`<button class="btn small" data-action="calendar-wait-edit" data-id="${esc(a.id)}">수정</button>`+control('end','종료');
  }
  return `<article class="next-task"><div><strong>${esc(displayName(a.name))} · ${esc(a.therapy||'예약')}</strong><p>기존 ${esc(a.date)} ${esc(a.time)} · ${expired?'만료':r.status==='contacting'?'연락 중':'대기'}</p>
  <small>${r.windows.map(w=>esc(w.from+(w.to===w.from?'':'~'+w.to)+' '+w.start+'~'+w.end+(w.days.length?' ('+w.days.map(day=>'일월화수목금토'[day]).join(',')+')':''))).join(' · ')}</small></div><div>${actions}</div></article>`;
 }).join('');
 openModal('예약대기',`<div class="calendar-toolbar"><button class="btn small" data-action="appointments">예약표</button><button class="btn small" data-action="calendar-wait">예약대기 전체</button></div>
 <p>환자와 통화하고 실제 자리가 가능한지 확인한 뒤 예약을 옮깁니다.</p>
 ${slot?`<p><strong>취소 자리 ${esc(slot.date)} ${esc(slot.time)} · ${esc(slot.therapy||'예약')}</strong> <button class="btn small" data-action="calendar-wait-show-slot" data-id="${esc(slot.id)}">예약표에서 보기</button></p>`:slots.map(a=>`<button class="btn small" data-action="calendar-wait-slot" data-id="${esc(a.id)}">${esc(a.date)} ${esc(a.time)} · ${esc(a.therapy||'예약')}</button>`).join('')}
 ${cards||'<p>표시할 예약대기가 없습니다. 예약 상세에서 앞당기기 희망을 등록할 수 있습니다.</p>'}`,'calendar-wait',true);
}
async function calendarWaitAction(action,el){
 if(!action.startsWith('calendar-wait'))return false;
 const id=el.dataset.id,slotId=el.dataset.slot;
 if(action==='calendar-wait')showCalendarWait();
 else if(action==='calendar-wait-slot')showCalendarWait(id);
 else if(action==='calendar-wait-edit')showCalendarWaitForm(id);
 else if(action==='calendar-wait-window'){
  const host=$('#calendarWaitWindows');if(host?.children.length<8)host.insertAdjacentHTML('beforeend',calendarWaitWindow());
 }else if(action==='calendar-wait-show-slot'){
  const slot=state.appointments.find(a=>a.id===id);if(!slot)throw Error('취소 자리를 확인하세요.');
  if(calendarMode==='list')calendarMode='day';
  showAppointments(slot.date);
  const target=[...document.querySelectorAll('[data-action="calendar-wait-slot"]')].find(button=>button.dataset.id===id);
  target?.focus();target?.scrollIntoView({block:'nearest'});
 }else{
  const command={claim:'CLAIM',confirm:'CONFIRM',release:'RELEASE',decline:'RELEASE',end:'END'}[action.slice('calendar-wait-'.length)];
  if(!command)return false;
  if(command==='CONFIRM'&&!confirm('환자와 변경 시간을 합의했고 해당 자리를 확인했습니까?'))return true;
  await dispatch({type:'BOOKING_WAIT_'+command,waitId:id,slotId,declined:action==='calendar-wait-decline',expectedRevision:state.revision});
  showCalendarWait(command==='CONFIRM'?'':slotId);
 }
 return true;
}
