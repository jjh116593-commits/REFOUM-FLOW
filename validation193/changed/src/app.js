(function(){'use strict';
const C=PTCore,E=PTExport,$=s=>document.querySelector(s),$$=s=>[...document.querySelectorAll(s)],esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const RELEASE_VERSION='1.9.193';
function createChartExport(){
 const names={manual:'도수치료',eswt:'체외충격파',spray:'신장분사'};
 const str=v=>v==null?'':String(v),num=v=>v!==''&&v!=null&&Number.isFinite(Number(v))?String(v):'';
 const parts=ms=>{if(!Number.isFinite(ms))return {date:'',time:''};const d=new Date(ms+9*3600000);return {date:d.toISOString().slice(0,10),time:d.toISOString().slice(11,16)};};
 function kinds(label){const s=str(label);return Object.keys(names).filter(k=>({manual:/도수|manual|\bMT\b/i,eswt:/충격파|shockwave|\bESWT\b/i,spray:/신장\s*분사|spray|\bSI\b/i})[k].test(s));}
 function build(state,date,source='all',filter='all',patientId=''){
  const out=[],patients=new Map((state.patients||[]).map(p=>[p.id,p])),visits=new Map((state.visits||[]).map(v=>[v.id,v]));
  const selected=patientId?patients.get(patientId):null;
  const sessions=(state.sessions||[]).filter(t=>!['removed','skipped','cancelled'].includes(t.status)&&!t.removedAt);
  function add(kind,p,meta,details={}){
   if(filter!=='all'&&kind!==filter)return;
   if(patientId&&(!selected||str(p.chart)!==str(selected.chart)||p.name!==selected.name))return;
   const d={patientName:str(p.name),chartNumber:str(p.chart),treatmentDate:date,insuranceType:p.autoInsurance?'auto':'health',painScale:'VAS',painBefore:'',painAfter:'',painBeforeStatus:'pending',painAfterStatus:'pending',painBeforeReason:'',painAfterReason:'',cost:meta.free?'0':num(details.feeWon)};
   const warnings=[meta.status+' · 현황판에서 복사한 작성 초안입니다. 실제 시행 여부와 평가를 확인하세요.'];
   if(meta.source==='appointment')warnings.push('예약 정보입니다. 예정시각은 실제 시행시간에 입력하지 않았습니다.');
   if(kind==='manual')Object.assign(d,{practitioner:str(meta.staff),copySiteLabel:str(meta.body),siteOther:str(meta.body),sites:[],startTime:meta.start||'',endTime:meta.end||'',autoEndTime:'no',endNextDay:meta.nextDay?'yes':'no',duration:num(details.durationMinutes),techniques:[],techniqueDetail:'',romBefore:'',romAfter:'',mmtBefore:'',mmtAfter:'',symptomsBefore:'',symptomsAfter:'',overallDetail:meta.status});
   else Object.assign(d,{therapist:str(meta.staff),site:str(meta.body),internalTime:meta.start?[meta.start,meta.end].filter(Boolean).join(' ~ '):'',totalPulses:kind==='eswt'?num(details.shots):''});
   if(kind==='eswt')warnings.push('Focus/Radial별 타수·강도·속도는 입력하지 않았습니다. 실제 설정을 확인하세요.');
   const original=['RE:FOUM FLOW 현황판 작성 초안','출처: '+meta.status,'환자: '+d.patientName,'차트: '+d.chartNumber,'날짜: '+date,'치료: '+names[kind],'부위: '+str(meta.body),meta.planned?'예정 정보: '+meta.planned:'',meta.start?'시행시간: '+(kind==='manual'?meta.start+' ~ '+(meta.end||''):d.internalTime):'',meta.free?'Free: 무상':'',meta.note?'참고 메모: '+meta.note:''].filter(Boolean).join('\n');
   out.push({key:meta.key,kind,data:d,original,filename:'현황판_복사.json',warnings,source:meta.source,status:meta.status,planned:meta.planned||''});
  }
  if(source!=='appointments')for(const t of sessions){
   const v=visits.get(t.visitId)||{},p=patients.get(t.patientId)||t;
   const start=Number.isFinite(t.recordedTimes?.start)?t.recordedTimes.start:t.startedAt;
   if(parts(start??v.admittedAt??t.createdAt).date!==date)continue;
   const k=t.serviceDetails?.kind==='shockwave'?'eswt':t.serviceDetails?.kind;
   const kind=names[k]?k:kinds(t.therapyId+' '+t.label)[0];if(!kind)continue;
   const end=Number.isFinite(t.recordedTimes?.end)?t.recordedTimes.end:t.endedAt;
   const a=parts(start),b=parts(end),staff=t.staffName||(state.staff||[]).find(x=>x.id===t.staffId)?.name||'';
   add(kind,p,{key:'s:'+t.id,source:'session',status:({ready:'치료 예정',running:'치료 진행 중',paused:'치료 일시정지',completed:'현황판 완료',stopped:'치료 중단'})[t.status]||'치료 기록',body:t.body||v.body||'',staff,start:a.time,end:a.time?b.time:'',nextDay:a.date&&b.date>a.date,free:t.isFree||v.isFree,note:t.note||'',planned:!a.time&&t.serviceDetails?.durationMinutes?t.serviceDetails.durationMinutes+'분 예정':''},t.serviceDetails||{});
  }
  if(source!=='sessions')for(const a of state.appointments||[]){
   if(a.date!==date||a.status==='cancelled'||a.receptionIdentityOnly)continue;
   const p=(state.patients||[]).find(p=>p.chart===a.chart&&p.name===a.name)||a;
   for(const kind of kinds(a.therapy)){
    if(source==='all'&&a.visitId&&sessions.some(t=>t.visitId===a.visitId&&out.some(x=>x.key==='s:'+t.id&&x.kind===kind)))continue;
    add(kind,p,{key:'a:'+a.id+':'+kind,source:'appointment',status:'예약 · 시행 전',body:a.body||'',staff:'',note:a.note||'',planned:[a.time,a.therapy].filter(Boolean).join(' · ')},{});
   }
  }
  return out;
 }
 function payload(rows){if(!rows.length)throw Error('복사할 치료를 선택하세요.');if(rows.length>100)throw Error('한 번에 치료 기록 100건 이하로 선택하세요.');return JSON.stringify({schema:'refoum-careboard-copy/v1',items:rows.map(({kind,data,original,filename,warnings})=>({kind,data,original,filename,warnings}))},null,2);}
 return {build,payload,kinds,names};
}

const chartExport=createChartExport();
let chartCopyRows=[],chartCopyPatient='';
function showChartCopy(patientId='',date=C.day(now()),source='all',kind='all'){
 if(modalKind!=='chart-copy'&&workPrefs.privacy&&!confirm('차트 양식에는 원본 환자명·차트번호가 포함됩니다. 원본 정보를 표시하고 복사할까요?'))return;
 chartCopyPatient=patientId;
 chartCopyRows=chartExport.build(state,date,source,kind,patientId);
 openModal('차트메이커 · 양식 복사',`<p>도수·충격파·신장분사를 치료별로 나누어 복사합니다. 예약과 미완료 치료는 작성 초안이며, 평가값은 빈칸입니다.</p><div class="form-two"><label>날짜<input type="date" id="chartCopyDate" value="${esc(date)}"></label><label>대상<select id="chartCopySource"><option value="all">예약 + 치료 기록</option><option value="appointments">예약 환자</option><option value="sessions">치료 환자</option></select></label><label>치료<select id="chartCopyKind"><option value="all">세 치료 전체</option><option value="manual">도수치료</option><option value="eswt">체외충격파</option><option value="spray">신장분사</option></select></label><button class="btn" data-action="chart-copy-refresh">조회</button></div><p>${patientId?'선택 환자 · ':''}${chartCopyRows.length}건 · 한 번에 100건까지 복사</p><div class="flex"><button class="btn small" data-action="chart-copy-all">앞 100건 선택</button><button class="btn small" data-action="chart-copy-none">선택 해제</button></div><div style="max-height:36vh;overflow:auto;margin:12px 0">${chartCopyRows.map((r,i)=>`<label class="checkbox-line" style="padding:8px;border-bottom:1px solid #cbd5e1"><input type="checkbox" data-chart-copy-row="${i}" ${i<100?'checked':''}><span><strong>${esc(r.data.patientName)}</strong> · #${esc(r.data.chartNumber)} · ${chartExport.names[r.kind]}<br><small>${esc(r.status)}${r.planned?' · '+esc(r.planned):''} · ${esc(r.data.copySiteLabel||r.data.site||'부위 미입력')}</small></span></label>`).join('')||'<p class="no-data">해당 날짜에 복사 가능한 치료가 없습니다. 예약 치료명에 도수·충격파·신장분사 또는 MT·ESWT·SI가 있는지 확인하세요.</p>'}</div><button class="btn primary full" data-action="chart-copy-generate" ${chartCopyRows.length?'':'disabled'}>선택한 치료 · 복사 양식 생성</button><div id="chartCopyResult" hidden><p>차트메이커 → 파일·텍스트 가져오기 → 텍스트에 붙여넣기 → 분석 → 검토 후 저장</p><textarea id="chartCopyText" class="export-preview" rows="10" readonly aria-label="차트메이커에 붙여넣을 양식"></textarea><div class="flex"><button class="btn primary" data-action="chart-copy-clipboard">양식 복사</button><button class="btn" data-action="chart-copy-select">전체 선택 · 수동 복사</button></div><p class="small">한 환자의 여러 치료도 개별 기록으로 들어갑니다. 예약 및 현황판 완료 표시는 실제 치료 시행을 대신하지 않습니다. 차트메이커의 기존 최초 VAS 기본값 규칙은 검토 단계에서 적용될 수 있습니다.</p></div>`,'chart-copy',true);
 $('#chartCopySource').value=source;$('#chartCopyKind').value=kind;
 for(const el of $$('#chartCopyDate,#chartCopySource,#chartCopyKind,[data-chart-copy-row]'))el.addEventListener('change',()=>{$('#chartCopyResult').hidden=true;$('#chartCopyText').value='';});
}
async function chartCopyAction(a,el){
 if(a==='chart-copy'){showChartCopy(el.dataset.id||'',el.dataset.source==='appointments'?appointmentViewDate:C.day(now()),el.dataset.source||'all');return true;}
 if(!a.startsWith('chart-copy-'))return false;
 if(a==='chart-copy-refresh'){showChartCopy(chartCopyPatient,$('#chartCopyDate').value,$('#chartCopySource').value,$('#chartCopyKind').value);return true;}
 const checks=$$('[data-chart-copy-row]');
 if(a==='chart-copy-all'||a==='chart-copy-none'){checks.forEach((x,i)=>x.checked=a==='chart-copy-all'&&i<100);$('#chartCopyResult').hidden=true;$('#chartCopyText').value='';return true;}
 if(a==='chart-copy-generate'){
  // Re-resolve selection against current state, so deleted/cancelled/edited rows cannot be copied stale.
  const wanted=new Set(checks.filter(x=>x.checked).map(x=>chartCopyRows[Number(x.dataset.chartCopyRow)].key));
  const fresh=chartExport.build(state,$('#chartCopyDate').value,$('#chartCopySource').value,$('#chartCopyKind').value,chartCopyPatient).filter(x=>wanted.has(x.key));
  if(fresh.length!==wanted.size)throw Error('대상 기록이 변경되었습니다. 조회 후 다시 선택하세요.');
  $('#chartCopyText').value=chartExport.payload(fresh);$('#chartCopyResult').hidden=false;return true;
 }
 if(a==='chart-copy-clipboard'){const text=$('#chartCopyText')?.value;if(!text)throw Error('양식을 먼저 생성하세요.');await copyText(text,'차트메이커용 양식을 복사했습니다.');return true;}
 if(a==='chart-copy-select'){$('#chartCopyText').focus();$('#chartCopyText').select();return true;}
 return true;
}


const IS_TRAINING=document.querySelector('meta[name="pt-training"]')?.content==='isolated';
const trainingPreferences=new Map();
// Capture before other feature file handlers: training never imports real files.
document.addEventListener('change',e=>{if(IS_TRAINING&&e.target?.type==='file'){e.stopImmediatePropagation();e.preventDefault();e.target.value='';toast('교육 화면에는 실제 파일을 가져오지 않습니다.',true);}},true);
// Production storage access stays native. Training preferences never touch it.
const deviceStorage={getItem:k=>IS_TRAINING?(trainingPreferences.get(k)??null):window.localStorage.getItem(k),setItem:(k,v)=>IS_TRAINING?trainingPreferences.set(k,String(v)):window.localStorage.setItem(k,v),removeItem:k=>IS_TRAINING?trainingPreferences.delete(k):window.localStorage.removeItem(k)};

const P=PTPresentation,S=PTSummary;
let displayPrefs=P.normalize(),reportMode='journal',desktopTestTimeout=null,presentationColumns=4,lastReportPaint=0,sidePanelMode='all',queueDragId=null;
const desktopManager=new PTDesktop.Manager(IS_TRAINING?{location:{protocol:"training:"},isSecureContext:false}:window,(bed,test)=>focusDesktopAlert(bed,test));
let state=C.createState(),selected='bed-1',layout='grid',config={mode:'local',pushEnabled:false},online=true,lastSync=0,serverOffset=0,db=null,broadcast=null,eventSource=null,busy=false,modalKind='',reportDate=C.day(),reportFollowToday=true;
let soundEnabled=false,wakeLock=null,alarmSeen=new Set(),alarmDismissed=false,expandedBeds=new Set(),historyContext=null,booted=false;
let alarmPrefs=PTAlarm.normalize(null),testAlarmPending=false,testAlarmTimeout=null;
const alarmPlayer=new PTAlarm.Player(()=>{const AC=window.AudioContext||window.webkitAudioContext;if(!AC)throw new Error('이 브라우저는 웹 오디오를 지원하지 않습니다.');return new AC();});
// v1.0: per-device privacy/routing, staff assignment and non-destructive closing.
let workPrefs={privacy:false,scope:'all',staffId:null,includeUnassigned:true};
let sessionEpoch=0;
let currentUser=null,revealedPatientId=null,revealUntil=0,exportOriginal=false,alarmViewAll=false,closingDate=C.day();
window.PTCallReply?.configureView?.(()=>IS_TRAINING?'training':currentUser?.id,deviceStorage);
function displayName(value){return workPrefs.privacy?C.maskName(value):value;}
function displayChart(value){return workPrefs.privacy?C.maskChart(value):value;}
function myStaff(){return (state.staff||[]).find(x=>x.active&&(authenticatedMode()?x.userId===currentUser?.id:x.id===workPrefs.staffId));}
function deviceRoute(){return {scope:workPrefs.scope,staffId:myStaff()?.id||null,includeUnassigned:workPrefs.includeUnassigned};}
function relevantAlerts(){return state.alerts.filter(a=>C.shouldNotify(state,a,deviceRoute())&&(queueCallStation==='frontdesk'||C.bedArea(C.alertBed(state,a))===queueCallStation)).map(a=>({...a,bedLabel:C.alertBedLabel(state,a)}));}
function shownAlerts(){return (alarmViewAll?state.alerts.filter(a=>!a.ackAt):relevantAlerts()).sort((a,b)=>a.at-b.at);}
function persistWorkPrefs(){try{deviceStorage.setItem('pt-board-work-v3',JSON.stringify(workPrefs));}catch{toast('이 기기의 표시·알림 설정을 저장하지 못했습니다.',true);}}
function staffOptions(selectedId,allowNone=true){return (allowNone?'<option value="">미배정</option>':'')+(state.staff||[]).filter(x=>x.active).map(x=>`<option value="${esc(x.id)}" ${x.id===selectedId?'selected':''}>${esc(x.name)}</option>`).join('');}
function canManageStaff(){return !authenticatedMode()||currentUser?.role==='owner';}
function renderWorkflow(){if($('#queueCount'))$('#queueCount').textContent=(state.queue||[]).filter(q=>q.status==='waiting').length;
 const staff=myStaff(),mine=workPrefs.scope==='mine',unassigned=state.beds.filter(b=>b.visitId&&!b.staffId).length;
 $('#privacyButton').classList.toggle('active',workPrefs.privacy);$('#privacyButton').setAttribute('aria-pressed',String(workPrefs.privacy));
 $('#privacyButton').innerHTML=icon('shield')+(workPrefs.privacy?'환자명 가림 ON':'환자명 가림 OFF');
 $('#deviceRouteLabel').textContent=mine&&staff?staff.name+' 담당 알림'+(workPrefs.includeUnassigned?' + 미배정':' · 미배정 제외'):mine?'담당자 미지정 · 전체 알림 수신':stationName(queueCallStation)+' 베드 알림';
 $('#unassignedLabel').textContent='미배정 '+unassigned+'베드';$('#unassignedLabel').classList.toggle('warning',unassigned>0);
 $('#privacyHint').textContent=workPrefs.privacy?'현황판의 이름·차트번호를 가립니다. 상세 조회·원본 백업은 별도이며 접근 제한 기능은 아닙니다.':'기기별 표시·알림 설정 · 메인 PC는 전체 알림 수신을 권장합니다.';
}
function togglePrivacy(){workPrefs.privacy=!workPrefs.privacy;window.RF186?.privacy();revealedPatientId=null;revealUntil=0;exportOriginal=false;persistWorkPrefs();if(workPrefs.privacy)redactQueueCallNotices();closeModal();render();renderPanel(true);toast(workPrefs.privacy?'이름과 차트번호를 가렸습니다. 상세 조회와 원본 백업에는 주의하세요.':'이 기기의 환자명 가림을 해제했습니다.');}
async function loadCurrentUser(){if(IS_TRAINING||config.mode==='local'){currentUser=null;return;}const epoch=sessionEpoch;try{const u=await api('/api/me');if(epoch===sessionEpoch)currentUser=u;}catch{if(epoch===sessionEpoch)currentUser=null;}if(epoch===sessionEpoch){if(currentUser)loadCallStationPrefs();renderWorkflow();renderWaitingDock();}}
function showTeam(){
 const staff=state.staff||[],mine=myStaff(),canManage=canManageStaff();
 openModal('담당 치료사 · 알림 분담',`<div class="settings-heading"><span class="settings-icon">${icon('users')}</span><div><strong>이 기기의 작업자와 알림 범위</strong><p>화면·소리 알림만 분담합니다. 전체 치료 현황과 미확인 건수는 계속 표시됩니다.</p></div></div>
 <form id="routingForm"><div class="form-two"><div class="field"><label for="routeStaff">${authenticatedMode()?'로그인 계정에 연결된 담당자':'이 기기 작업자 (로그인 인증 아님)'}</label><select id="routeStaff" ${authenticatedMode()?'disabled':''}>${staffOptions(mine?.id)}</select></div><div class="field"><label for="routeScope">자동 팝업 · 소리 수신 범위</label><select id="routeScope"><option value="all" ${workPrefs.scope==='all'?'selected':''}>전체 베드</option><option value="mine" ${workPrefs.scope==='mine'?'selected':''}>내 담당 베드만</option></select></div></div>
 <label class="checkbox-line"><input type="checkbox" id="routeUnassigned" ${workPrefs.includeUnassigned?'checked':''}>미배정 베드 알림도 함께 받기 (권장)</label><button class="btn primary full" type="submit">${icon('check')}이 기기 설정 저장</button></form>
 <div class="notice amber">내 담당만 선택해도 다른 담당자의 기록을 숨기거나 접근을 제한하지 않습니다. 메인 PC 한 대는 <strong>전체 베드</strong>로 두세요. 웹 푸시가 등록된 기기는 저장 시 서버의 수신 범위도 갱신합니다.</div>
 ${config.mode==='cloud'&&!mine?'<div class="notice">개인 알림을 사용하려면 관리자가 아래 담당자에 본인의 로그인 사용자 ID를 연결해야 합니다. 로그인 계정은 이 화면에서 새로 생성되지 않습니다.</div>':''}
 <div class="between"><h3>담당 치료사 목록</h3>${canManage?`<button class="btn soft small" data-action="new-staff">${icon('plus')}담당자 추가</button>`:''}</div>
 <div class="staff-list">${staff.filter(x=>x.active).map(x=>`<div class="staff-row"><span class="staff-avatar" style="--staff:${esc(x.color)}">${icon('user')}</span><div class="grow"><strong>${esc(x.name)}</strong><p>배정 ${state.beds.filter(b=>b.staffId===x.id).length}베드 · ${x.userId?'로그인 계정 연결됨':'로그인 계정 미연결'}</p></div>${canManage?`<button class="btn small" data-action="edit-staff" data-id="${esc(x.id)}">수정</button><button class="btn small" data-action="archive-staff" data-id="${esc(x.id)}">사용 중지</button>`:''}</div>`).join('')||'<div class="no-data">등록된 담당자가 없습니다. 담당자를 추가한 뒤 베드의 담당 버튼으로 배정하세요.</div>'}</div>
 <p class="small">베드 담당은 공유 데이터에 저장됩니다. 기기 작업자·가림·수신 범위는 기기별 설정이며 환자 JSON 백업에는 포함되지 않습니다.</p>`,'team',true);
}
function editStaff(id){const x=(state.staff||[]).find(x=>x.id===id);if(!canManageStaff())throw new Error('담당자 목록은 관리자만 변경할 수 있습니다.');
 openModal(x?'담당 치료사 수정':'담당 치료사 추가',`<form id="staffForm" data-id="${esc(x?.id||'')}" data-version="${x?.updatedAt||0}"><div class="form-two"><div class="field"><label for="staffName">표시 이름</label><input id="staffName" name="name" value="${esc(x?.name||'')}" maxlength="40" required placeholder="예: 치료사 A"></div><div class="field"><label for="staffColor">표시 색상</label><input type="color" id="staffColor" name="color" value="${esc(x?.color||'#397ee8')}"></div></div><div class="field"><label for="staffUserId">로그인 사용자 ID (계정·담당자 연결 시)</label><input id="staffUserId" name="userId" maxlength="36" value="${esc(x?.userId||'')}" placeholder="선택 · UUID 형식" autocomplete="off"></div><div class="notice">로컬 시험에는 이름만 등록해도 됩니다. 클라우드에서는 이 병원 직원으로 등록된 계정만 연결할 수 있습니다. 비밀번호·API 키를 입력하는 칸이 아닙니다.</div><button type="submit" class="btn primary full">${icon('check')}담당자 저장</button></form>`,'staff-editor');
}
function showAssignment(id){const b=state.beds.find(x=>x.id===id);if(!b)return;
 openModal(bedTitle(b)+' 담당 배정',`<form id="assignmentForm" data-bed="${esc(b.id)}" data-visit="${esc(b.visitId||'')}" data-previous="${esc(b.staffId||'')}"><div class="field"><label for="assignmentStaff">담당 치료사</label><select id="assignmentStaff">${staffOptions(b.staffId)}</select></div><div class="field"><label for="assignmentReason">변경 메모 (선택)</label><input id="assignmentReason" maxlength="200" placeholder="예: 교대 근무 인계"></div><div class="notice">베드의 기본 담당을 지정합니다. <strong>현재 치료와 미확인 종료 알림</strong>은 새 담당자에게 인계됩니다. 이미 확인한 종료 기록의 담당자와 모든 타이머 시간은 바뀌지 않습니다.<br>퇴실해도 베드 담당은 유지되어 다음 환자에게 적용됩니다.</div><div class="modal-footer"><button type="button" class="btn" data-action="team">담당자 관리</button><button type="submit" class="btn primary">${icon('check')}담당 배정 저장</button></div></form>`,'assignment');
}
async function saveRouting(){const scope=$('#routeScope').value,staffId=authenticatedMode()?myStaff()?.id:$('#routeStaff').value,includeUnassigned=$('#routeUnassigned').checked;
 if(scope==='mine'&&!(state.staff||[]).some(x=>x.id===staffId&&x.active))throw new Error('내 담당 알림을 받으려면 담당자를 먼저 선택·연결하세요.');
 // Save remotely first when a subscription exists. A failed save must not
 // claim that the phone and page share the new notification rule.
 if(['cloud','local-secure'].includes(config.mode)&&'serviceWorker'in navigator){const reg=await navigator.serviceWorker.getRegistration(),sub=await reg?.pushManager.getSubscription();if(sub)await api('/api/push/route',{method:'POST',body:JSON.stringify({endpoint:sub.endpoint,routing:{scope,includeUnassigned}})});}
 workPrefs={...workPrefs,scope,staffId:staffId||null,includeUnassigned};persistWorkPrefs();alarmSeen=new Set();alarmViewAll=false;renderWorkflow();processAlerts();if(!$('#alarmModal').open)showTeam();toast('이 기기의 담당 알림 범위를 저장했습니다.');
}
function closingLiveHTML(date){const r=C.closingReview(state,date,now()),c=r.counts;
 const beds=(rows,key)=>rows.map(x=>`<div class="closing-item"><span class="grow"><strong>${x.bedNumber||x.number}번 베드</strong> · ${key==='alert'?esc(x.therapy):key==='occupied'?esc(displayName(state.patients.find(p=>p.id===x.patientId)?.name||'')):esc(x.label)}<small>${key==='alert'?time(x.at)+' 종료 · 미확인':key==='occupied'?(x.staffId?esc(C.staffName(state,x.staffId)):'담당 미배정'):E.STATUS[x.status]}</small></span><button class="btn small" data-action="${key==='alert'?'closing-alerts':'closing-bed'}" data-id="${esc(x.bedId||x.id)}">확인하기</button></div>`).join('');
 return `<div class="closing-stats"><div><span>미확인 알림</span><strong>${c.alerts}</strong></div><div><span>진행 · 일시정지</span><strong>${c.running+c.paused}</strong></div><div><span>미시작 치료</span><strong>${c.ready}</strong></div><div><span>미퇴실 환자</span><strong>${c.occupied}</strong></div></div>
 <div class="notice ${r.blocked?'amber':''}">${r.blocked?'아직 확인할 항목이 있습니다. 아래 항목을 개별 처리한 후 마감을 완료하세요.':'미처리 항목이 없습니다. 아래 수동 점검 후 완료 기록을 저장할 수 있습니다.'}<br><strong>모든 날짜·모든 담당자의 미처리 항목</strong>을 점검합니다. 치료 중인 타이머를 자동 종료하거나 환자를 일괄 퇴실시키지 않습니다.</div>
 ${c.waiting?`<div class="notice amber">대기 환자가 ${c.waiting}명 있습니다. 대기 목록에서 배정 또는 사유를 기록해 취소하세요.<button class="btn small" data-action="queue">대기 목록</button></div>`:''}<div class="closing-groups">${c.alerts?`<details open><summary>종료 알림 ${c.alerts}건</summary>${beds(r.alerts,'alert')}</details>`:''}${c.running+c.paused+c.ready?`<details open><summary>남아 있는 치료 ${c.running+c.paused+c.ready}건</summary>${beds([...r.running,...r.paused,...r.ready],'session')}</details>`:''}${c.occupied?`<details><summary>미퇴실 환자 ${c.occupied}명 · 담당 미배정 ${c.unassigned}베드</summary>${beds(r.occupied,'occupied')}</details>`:''}</div>
 <p class="small">${esc(date)} 일일 집계: 환자 ${r.daily.patients}명 · 치료 ${r.daily.sessions}건 · 시간 종료 ${r.daily.completed}건 · 중도종료 ${r.daily.stopped}건 · 미시행 취소 ${r.daily.cancelled}건</p>`;
}
function closingHistoryHTML(){const list=(state.closingChecks||[]).filter(x=>x.date===closingDate).slice().reverse().slice(0,10);return list.map(x=>`<div class="closing-record"><span class="pill ${x.status==='complete'?'green':'amber'}">${x.status==='complete'?'점검 완료':'중간 점검'}</span><span>${time(x.at)} · ${esc(x.staffName||'작업자 미선택')}</span><small>${x.asOfRevision===state.revision?'현재 저장 상태 기준':'점검 이후 변경됨 · 필요 시 재점검'}</small>${x.note?`<p>${esc(workPrefs.privacy?'메모는 가림 모드에서 숨김':x.note)}</p>`:''}</div>`).join('')||'<p class="small muted">선택일의 저장된 점검 기록이 없습니다.</p>';}
function refreshClosing(){if(modalKind!=='closing')return;$('#closingLive').innerHTML=closingLiveHTML(closingDate);$('#closingHistory').innerHTML=closingHistoryHTML();const r=C.closingReview(state,closingDate,now());$('#completeClosing').disabled=r.blocked||!$('#checkEquipment').checked||!$('#checkBackup').checked;}
function showClosing(date=closingDate){closingDate=C.validDate(date)&&date<=C.day(now())?date:C.day(now());
 openModal('진료 마감 점검',`<div class="between closing-head"><div><h3>오늘의 일을 놓치지 않도록</h3><p>미처리 항목을 확인하고 점검 결과를 날짜별로 보관합니다.</p></div><div class="field"><label for="closingDate">점검 기준일 (한국시간)</label><input type="date" id="closingDate" value="${closingDate}" max="${C.day(now())}"></div></div><div id="closingLive"></div><div class="notice"><a class="btn" href="/workflow-sync.html" target="_blank" rel="noopener">마감 · 동기화 · Record 인계 확인</a></div>
 <div class="closing-manual"><strong>직접 확인한 항목만 체크하세요</strong><label class="checkbox-line"><input type="checkbox" id="checkEquipment">환자 상태 · 치료 장비 종료 여부를 직접 확인했습니다.</label><label class="checkbox-line"><input type="checkbox" id="checkBackup">오늘 기록의 저장 상태와 필요한 외부 백업·내보내기를 확인했습니다.</label><div class="field"><label for="closingNote">인계 · 마감 메모 (선택)</label><textarea id="closingNote" maxlength="500" placeholder="예: 장비 정리 완료, 전달할 내용"></textarea></div></div>
 <div class="notice">완료는 <strong>점검 시점의 기록</strong>입니다. 이후 새 환자를 등록하면 다시 점검해야 합니다. 마감 기록 저장 자체가 장비 제어나 외부 백업을 수행하지는 않습니다.</div><div class="modal-footer"><button class="btn" data-action="closing-export">${icon('sheet')}선택일 기록 내보내기</button><button class="btn" data-action="save-closing" data-mode="review">중간 점검 저장</button><button class="btn primary" id="completeClosing" data-action="save-closing" data-mode="complete" disabled>${icon('check')}마감 점검 완료 저장</button></div><h3>선택일 점검 이력</h3><div id="closingHistory"></div>`,'closing',true);refreshClosing();
}
async function saveClosing(mode){if(mode==='complete'&&!confirm('미처리 항목과 수동 확인 사항을 점검했습니다. 완료 기록을 저장할까요?'))return;
 const staff=myStaff();await dispatch({type:'SAVE_CLOSING',date:closingDate,mode,staffId:staff?.id||null,equipmentChecked:$('#checkEquipment').checked,backupChecked:$('#checkBackup').checked,note:$('#closingNote').value});
 // Keep the checked values for readability while refreshing the saved audit.
 refreshClosing();toast(mode==='complete'?'마감 점검 완료 기록을 저장했습니다. 치료 이력은 그대로 보존됩니다.':'현재 미처리 항목을 포함한 중간 점검 기록을 저장했습니다.');
 if(mode==='complete'){try{const r=await fetch('/api/cloud-sync/verify',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({date:closingDate})}),d=await r.json();if(!r.ok)throw Error(d.error||'동기화 확인 필요');toast('마감 저장과 클라우드 전송 확인 완료');}catch(e){toast('마감은 저장되었습니다. 클라우드 전송 확인 필요: '+e.message);}}
}
function exportMasked(){return workPrefs.privacy&&!exportOriginal;}
function exportPrivacyControls(){return `<label class="checkbox-line export-privacy"><input type="checkbox" id="exportOriginal" ${exportOriginal?'checked':''} ${!workPrefs.privacy?'disabled':''}>${workPrefs.privacy?'원본 환자정보 포함 (선택 시 확인 필요)':'가림 OFF · 원본 환자정보를 내보냅니다.'}</label><p class="small muted">가림 내보내기는 이름·차트번호를 가리고 메모·시간 변경 사유를 제외합니다. 개인정보가 완전히 익명화된 파일을 의미하지는 않습니다.</p>`;}

const now=()=>Date.now()+serverOffset;
const fmt=ms=>{const sec=Math.ceil(Math.max(0,ms)/1000);return String(Math.floor(sec/60)).padStart(2,'0')+':'+String(sec%60).padStart(2,'0');};
const time=ms=>ms===null?'—':new Date(ms).toLocaleTimeString('ko-KR',{timeZone:'Asia/Seoul',hour:'2-digit',minute:'2-digit',hour12:false});
function drawIcons(root=document){root.querySelectorAll('[data-icon]').forEach(n=>{n.innerHTML=icon(n.dataset.icon);n.removeAttribute('data-icon');});}
function toast(message,error=false,key189=''){const d=document.createElement('div');d.className='toast'+(error?' error':'');d.textContent=message;const area=$('#toasts');if(key189)d.dataset.rfGroup=key189;area.append(d);while(area.children.length>2)area.firstElementChild.remove();setTimeout(()=>d.remove(),error?7000:4000);}
function sizeBedMenu140(){const modal=$('#modal'),menu=modal.querySelector('.rb-menu');if(!menu||!modal.open)return;const buttons=[...menu.children],gap=parseFloat(getComputedStyle(menu).gap)||8,body=$('#modalBody'),style=getComputedStyle(body);const needed=buttons.reduce((n,b)=>n+b.getBoundingClientRect().width,0)+gap*Math.max(0,buttons.length-1)+parseFloat(style.paddingLeft)+parseFloat(style.paddingRight)+4;modal.style.width=Math.ceil(Math.min(innerWidth-28,needed))+'px';}
window.addEventListener('resize',()=>{if(modalKind==='rb-bed-menu')sizeBedMenu140();});
function openModal(title,html,kind='',wide=false){$('#modal').style.removeProperty('width');if(!['short-visit-review','register-editor','report-visit','eff-times'].includes(kind)){shortVisitReview=null;}if(kind!==modalKind&&typeof resetTranslation==='function')resetTranslation();if(kind!==modalKind&&typeof clearPresenceEdit==='function')clearPresenceEdit();if(modalKind==='clinic'&&kind!=='clinic'){workflowEpoch++;logoBusy=false;logoDraft='';}if(modalKind==='register-editor'&&kind!=='register-editor')registerEditor=null;$('#appearanceSaveTop')?.remove();if(modalKind==='appearance'&&kind!=='appearance')discardAppearancePreview();$('#modal').dataset.kind=kind;$('#modal').classList.remove('journal-wide');modalKind=kind;$('#modal [data-action="close-modal"]').hidden=kind==='login';$('#modalTitle').textContent=title;$('#modalBody').innerHTML=html;$('#modalBody').scrollTop=0;$('#modal').scrollTop=0;$('#modal').classList.toggle('wide',wide);prepareModalFooter();drawIcons($('#modal'));if(!$('#modal').open)$('#modal').showModal();if(kind==='rb-bed-menu')sizeBedMenu140();updateMobileNav();if(state)paintEfficiency();}
function closeModal(){if(effInline?.entity==='queue'&&modalKind==='queue'){effInline=null;clientDirty=false;}resetTranslation();clearPresenceEdit();if(!batchPreview?.pending)batchPreview=null;if(modalKind==='flow-ai'){flowAIRequest++;flowAIDraft=null;flowVoice?.abort();flowVoice=null;}if(modalKind==='clinic'){workflowEpoch++;logoBusy=false;logoDraft='';}if(modalKind==='register-editor')registerEditor=null;if(modalKind==='login'&&authenticatedMode()&&!currentUser)return;if(modalKind==='appearance')discardAppearancePreview();exportOriginal=false;if(modalKind==='alarm-settings')alarmPlayer.stopPreview();if($('#modal').open)$('#modal').close();modalKind='';}
function fail(err){console.error(err.message);work19FaultCapture(err);toast(err.message||'작업을 완료하지 못했습니다.',true);}
function download(blob,name){if(IS_TRAINING)name='교육용_실제기록아님_'+name;const a=document.createElement('a'),url=URL.createObjectURL(blob);a.href=url;a.download=name;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),5000);}
function savePrefs(){displayPrefs.layout=layout;try{deviceStorage.setItem('pt-board-ui-v1',JSON.stringify(displayPrefs));}catch{toast('이 기기의 화면 설정을 저장하지 못했습니다.',true);}}
function openDB(){return new Promise((resolve,reject)=>{const req=indexedDB.open('pt-care-board-v1',1);req.onupgradeneeded=()=>{req.result.createObjectStore('board');req.result.createObjectStore('snapshots');};req.onsuccess=()=>resolve(req.result);req.onerror=()=>reject(new Error('브라우저 저장소를 열 수 없습니다. 일반 모드의 Chrome/Edge 또는 제공된 서버로 실행하세요.'));});}
function dbGet(store,key){return new Promise((resolve,reject)=>{const tx=db.transaction(store,'readonly'),r=tx.objectStore(store).get(key);r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error);});}
function dbReplace(s,expectedRevision){return new Promise((resolve,reject)=>{const tx=db.transaction(['board','snapshots'],'readwrite'),store=tx.objectStore('board'),req=store.get('current');req.onsuccess=()=>{if(expectedRevision!==undefined&&req.result?.revision!==expectedRevision){tx.abort();return;}if(req.result)tx.objectStore('snapshots').put(req.result,'before-replace-'+Date.now());store.put(s,'current');};tx.oncomplete=()=>resolve();tx.onabort=()=>reject(new Error('복원·초기화 저장에 실패했습니다. 다른 창의 변경 또는 저장 공간을 확인하세요.'));});}
function localCommand(command){return new Promise((resolve,reject)=>{const tx=db.transaction(['board','snapshots'],'readwrite'),store=tx.objectStore('board'),req=store.get('current');let result,error;req.onsuccess=()=>{try{const old=req.result||state;if(old.revision!==(command.expectedRevision??state.revision)&&command.type!=='TICK'){state=old;throw new Error('다른 창에서 정보가 변경되었습니다. 최신 화면에서 다시 조작하세요.');}result=C.reduce(old,command,Date.now(),myStaff()?'local:'+myStaff().id:'local');if(result.revision!==old.revision){if(C.day(old.updatedAt)!==C.day())tx.objectStore('snapshots').put(old,'daily-'+C.day(old.updatedAt));const snaps=tx.objectStore('snapshots'),key='hourly-'+new Date(Date.now()+32400000).toISOString().slice(0,13).replace('T','-'),r=snaps.get(key);r.onsuccess=()=>{if(!r.result)snaps.put(old,key);};const keys=snaps.getAllKeys();keys.onsuccess=()=>{const a=keys.result.filter(k=>String(k).startsWith('hourly-')).sort();for(const k of a.slice(0,Math.max(0,a.length-48)))snaps.delete(k);};store.put(result,'current');}}catch(e){error=e;tx.abort();}};tx.oncomplete=()=>resolve(result);tx.onabort=()=>reject(error||new Error('자동 저장 실패: 브라우저 공간 부족 또는 저장 권한을 확인하세요. 변경은 적용되지 않았습니다.'));});}
let refreshing=null,storageFailure='',backupCandidate=null,diagnostics=null,largeView=false;
const authenticatedMode=()=>['cloud','local-secure'].includes(config.mode);

async function api(path,options={},retried=false){
 if(IS_TRAINING)throw Error('교육 모드는 운영 API에 연결하지 않습니다.');
 const epoch=sessionEpoch;
 const response=await fetch(path,{...options,credentials:'same-origin',cache:'no-store',headers:{'Content-Type':'application/json','X-Care-Version':RELEASE_VERSION,...(options.headers||{})},signal:AbortSignal.timeout(path==='/api/ai/run'?30000:12000)});
 if(response.status===401&&config.mode==='cloud'&&!retried&&!path.startsWith('/api/auth/')){
  if(!refreshing)refreshing=fetch('/api/auth/refresh',{method:'POST',credentials:'same-origin',headers:{'Content-Type':'application/json'},body:'{}',signal:AbortSignal.timeout(10000)}).finally(()=>refreshing=null);
  try{const r=await refreshing;if(r.ok)return api(path,options,true);}catch{}
 }
 let body;try{body=await response.json();}catch{throw Object.assign(Error('서버 응답을 읽을 수 없습니다.'),{status:response.ok?502:response.status});}
 if(epoch!==sessionEpoch){const e=new Error('로그인 상태가 바뀌어 이전 응답을 무시했습니다.');e.staleSession=true;throw e;}
 if(response.status===409&&body.delta189){
  const resolved=await decode189(snapshot189(),body,epoch);body.state=resolved.state;
 }
 if(!response.ok){if(response.status===409&&body.state){applyState(body.state);const e=new Error(body.error||'저장 전에 관련 상태가 바뀌었습니다. 환자와 치료 상태를 다시 확인하세요.');e.status=409;e.conflictReason=body.conflictReason;throw e;}if((response.status===401||response.status===403&&path==='/api/state')&&authenticatedMode()){if(window.__REFOUM_UNIFIED_CONTEXT__?.chatHost){closeStaffChatSession();currentUser=null;const status=document.querySelector('.staff-chat-host-status')||document.createElement('p');status.className='staff-chat-host-status';status.textContent='직원 로그인 세션을 다시 연결해 주세요.';if(!status.isConnected)document.body.append(status);}else{clearSessionView();showLogin();}}const e=new Error(body.error||'서버 요청 실패 ('+response.status+')');e.status=response.status;e.fieldConflict=body.fieldConflict;throw e;}
 if(body.maintenance||body.version)applyMaintenance(body.maintenance,body.version);
 return body;
}
function requestNonce(){
 if(globalThis.crypto?.randomUUID)return crypto.randomUUID();
 if(!globalThis.crypto?.getRandomValues)throw Error('안전한 요청 식별자를 만들 수 없는 브라우저입니다. 최신 Chrome/Edge의 서버 주소로 접속하세요.');
 const b=crypto.getRandomValues(new Uint8Array(16));b[6]=(b[6]&15)|64;b[8]=(b[8]&63)|128;
 const h=Array.from(b,x=>x.toString(16).padStart(2,'0')).join('');return h.slice(0,8)+'-'+h.slice(8,12)+'-'+h.slice(12,16)+'-'+h.slice(16,20)+'-'+h.slice(20);
}
async function dispatch(command,{quiet=false,requestId:givenRequestId}={}){
 command={...command,sourceMode:frontdeskMode?'frontdesk':manualWorkMode?'manual':'therapy'};
 // Prescription changes retain before/after audit history without a mandatory extra prompt.
 if(!booted)throw Object.assign(new Error('초기 로딩 중입니다.'),{notSent:true});if(authenticatedMode()&&!currentUser)throw Object.assign(new Error('로그인 후 조작하세요.'),{notSent:true});if(!userCan('edit')&&!(command?.type==='MGMT_NOTICE_READ'&&userCan('view'))&&!(['WORK_REQUEST_CREATE','WORK_REQUEST_UPDATE'].includes(command?.type)&&userCan('view')&&userCan('message')))throw Object.assign(new Error('이 작업에 필요한 권한이 없습니다.'),{notSent:true});if(busy)throw Object.assign(new Error('이전 저장이 진행 중입니다. 다시 눌러주세요.'),{notSent:true});
 if(!IS_TRAINING&&(maintenanceStatus.active||versionMismatch))throw Object.assign(Error('업데이트 점검 또는 화면 버전 변경으로 읽기 전용입니다. 관리자 확인 후 다시 조작하세요.'),{notSent:true});
 if(command.type==='ADMIT'&&!identityCheck(command.chart,command.name))throw Object.assign(Error('환자 구분 확인을 취소했습니다.'),{notSent:true});
 const epoch188=sessionEpoch,socket189=connection189;
 const tracked188=authenticatedMode()&&!!window.RFRecovery188&&['UNDO_START191','START','START_ALL','STOP','PAUSE','MARK_PERFORMED','UNDO_PERFORMED','ACK','ADMIT','EFF_NOTES','UNDO_LAST'].includes(command.type);
 const live188=tracked188&&!['EFF_NOTES','UNDO_LAST'].includes(command.type);
 const visit188=command.visitId||(command.sessionId?state.sessions.find(t=>t.id===command.sessionId)?.visitId:command.alertId?state.alerts.find(a=>a.id===command.alertId)?.visitId:null);
 const bed188=command.bedId||(visit188?state.beds.find(b=>b.visitId===visit188)?.id:null);
 if(!live188)busy=true;
 updateStorage('saving');try{
  let next;if(IS_TRAINING){next=C.reduce(state,command,Date.now(),'training-staff');}
  else if(config.mode==='local'){next=await localCommand(command);broadcast?.postMessage({revision:next.revision});}
  else {const requestId=givenRequestId||requestNonce(),base189=snapshot189(),options={method:'POST',headers:{'X-RF-Target':'187',...base189?.headers},body:JSON.stringify({command,requestId,revision:command.expectedRevision??state.revision})};let res;
   if(tracked188){
    res=await window.RFRecovery188.send({
     bed:bed188,queue:command.queueId,actor193:currentUser?.id,id193:requestId,
     valid:()=>sessionEpoch===epoch188&&!!currentUser,
     post:()=>api('/api/command',options),
     check:()=>api('/api/clinical-receipt',options),
     read:()=>api('/api/state')
    });
   }else try{res=await api('/api/command',options);}catch(e){
    if(e.staleSession||e.status||authenticatedMode()&&!currentUser)throw e;
    // A disconnected response may still have committed. The server deduplicates
    // the identical request across retries, concurrent clients and restarts.
    try{res=await api('/api/command',options);}catch(retry){if(!retry.status&&!retry.staleSession)retry.message='연결 오류로 저장 결과를 확인하지 못했습니다. 연결 복구 후 최신 현황을 확인하세요.';throw retry;}
   }
   if(socket189!==connection189)res=await decode189(null,res,epoch188,true);
   else if(res.delta189)res=await decode189(base189,res,epoch188,true);
   if(res.replayed||res.confirmed192)toast('이미 반영된 요청입니다. 최신 상태를 확인했습니다.');
   next=res.state;syncClock(res.serverTime);online=true;rememberSnapshot187(res);}
  lastConfirmedWrite=Date.now();storageFailure='';if(!live188||command.type==='ADMIT'&&modalKind==='flow-admit')clientDirty=false;lastSync=Date.now();
  try{applyState(next);if(!quiet)offerRecentUndo(command);}
  catch(displayError){console.error(displayError);toast('저장은 확인됐지만 화면을 갱신하지 못했습니다. 새로고침해 확인하세요.',true);}
  void clientHeartbeat(true);return true;
 }catch(e){
  if(epoch188!==sessionEpoch||e.staleSession||e.notSent)throw e;
  if(e.status===409||e.fieldConflict||e.confirmed188){deferredRefresh187=true;}
  else {storageFailure=e.message;updateStorage('error');render();}
  throw e;
 }finally{
  if(epoch188===sessionEpoch){
   if(!live188)busy=false;
   updateStorage();if(!busy&&deferredRefresh187){deferredRefresh187=false;void refresh();}
  }
 }
}
function syncClock(serverTime){if(Number.isFinite(serverTime))serverOffset=serverTime-Date.now();}
// Reduce burst refreshes to one in-flight read plus one trailing update.
// A notification arriving during a save must not be dropped.
let refreshTask187=null, deferredRefresh187=false, seen187=null;
let connection189=0,reopen189=false;
function rememberSnapshot187(res){
 if(res?.stamp&&res.state&&(!state||res.state.revision>=state.revision))seen187={epoch:sessionEpoch,stamp:res.stamp,revision:res.state.revision};
}
function snapshot189(){
 if(reopen189||config.mode!=='local-secure'||!window.RFDelta189||seen187?.epoch!==sessionEpoch||!seen187?.stamp||seen187.revision!==state?.revision)return null;
 const stamp=seen187.stamp;
 return {state,stamp,headers:{'X-RF-Snapshot':stamp,'X-RF-Delta':'189','X-RF-Review':'192'}};
}
async function decode189(base,response,epoch,saved=false){
 const valid=()=>{if(epoch!==sessionEpoch)throw Object.assign(Error('로그인 상태가 바뀌었습니다.'),{staleSession:true})};
 valid();
 const next=base&&window.RFDelta189?.resolve(base.state,base.stamp,response);
 if(next)return {...response,state:next};
 // Never repeat a POST just because a partial reply cannot be applied.
 seen187=null;
 try{
  const full=await api('/api/state');valid();
  if(!full.state)throw Error('최신 현황을 확인하지 못했습니다.');
  return full;
 }catch(err){
  valid();
  if(saved)throw Object.assign(Error('저장이 확인됐습니다. 최신 현황을 다시 조회하세요.'),{confirmed188:true});
  throw err;
 }
}
async function refresh(){
 if(IS_TRAINING)return;
 if(authenticatedMode()&&currentUser&&!userCan('view')){seen187=null;state=C.createState();online=true;render();return}
 if(config.mode==='local'||authenticatedMode()&&!currentUser&&modalKind==='login')return;
 if(busy){deferredRefresh187=true;return}
 const epoch=sessionEpoch;
 if(refreshTask187?.epoch===epoch){refreshTask187.again=true;return refreshTask187.promise}
 const task=refreshTask187={epoch,again:false};
 task.promise=(async()=>{
  try{
   const start=Date.now(),socket189=connection189,base189=snapshot189();
   const stamp=!reopen189&&seen187?.epoch===epoch&&seen187.revision===state.revision?seen187.stamp:'';
   let r=await api('/api/state',stamp?{headers:base189?.headers||{'X-RF-Snapshot':stamp}}:{});
   if(r.delta189)r=await decode189(base189,r,epoch);
   if(sessionEpoch!==epoch||socket189!==connection189)return;
   syncClock(r.serverTime+(Date.now()-start)/2);online=true;lastSync=Date.now();
   if(!r.unchanged&&r.state){
    // A fresh connection must reapply a full snapshot even if only the
    // boot changed. Older reads never overwrite a newer commit or its stamp.
    if(r.state.revision>=state.revision){
     const reset189=reopen189||!!(stamp&&r.stamp&&r.stamp!==stamp&&!r.delta189);
     if(reset189||r.state.revision!==state.revision)applyState(r.state);
     rememberSnapshot187(r);reopen189=false;
    }else if(reopen189)online=false;
   }
   updateStorage();
  }catch(e){
   if(!e.staleSession&&epoch===sessionEpoch){online=false;updateStorage()}
  }finally{
   if(refreshTask187===task){
    refreshTask187=null;
    if(task.again&&epoch===sessionEpoch)void refresh();
   }
  }
 })();
 return task.promise;
}
function connectEvents(){if(IS_TRAINING)return;if(config.mode==='local')return;eventSource?.close();eventSource=new EventSource('/api/events?fix34=1&station='+encodeURIComponent(queueCallStation)+'&duel=1'+(window.RF186&&userCan('call')&&userCan('view')?'&admission186=1&diag187=1':''));
 const channel191=eventSource;
 channel191.addEventListener('call-receipt191',e=>{if(eventSource===channel191)try{window.dispatchEvent(new CustomEvent('dock-receipt191',{detail:JSON.parse(e.data)}))}catch{}});
 channel191.addEventListener('open',()=>{if(eventSource===channel191)window.dispatchEvent(new Event('dock-reconnect191'))});
 if(window.RF186){
  if(userCan('call')&&userCan('view'))window.RF186.connect({station:queueCallStation,source:eventSource,api:(path,d)=>api(path,d?{method:'POST',body:JSON.stringify(d)}:{}),mask:()=>!!workPrefs.privacy,sound:()=>queueCallVoiceEnabled?callVolume*callToneLevel/10000:0});
  else window.RF186.stop();
 }
 eventSource.addEventListener('fix34-call-test',fix34TestEvent);eventSource.addEventListener('maintenance',e=>{try{applyMaintenance(JSON.parse(e.data));}catch{}});eventSource.addEventListener('update',()=>refresh());eventSource.addEventListener('queue-call',e=>{try{receiveQueueCall(JSON.parse(e.data));}catch{}});eventSource.addEventListener('desk-call',e=>{try{receiveDeskCall(JSON.parse(e.data));}catch{}});eventSource.addEventListener('call-response',e=>{try{receiveCallResponse(JSON.parse(e.data));}catch{}});eventSource.addEventListener('workflow-reminder',e=>{try{const d=JSON.parse(e.data);toast('미응답 호출 재알림 · 자동 확인 목록에서 응답하세요.',true);playCallText('아직 응답하지 않은 호출이 있습니다. 확인해 주세요.');void pollWorkflow(true);}catch{}});eventSource.addEventListener('staff-message',receiveStaffMessage);eventSource.addEventListener('signal-chat',receiveLiveStaffChat);watchDuelEvents(eventSource);let opened189=false;eventSource.onopen=()=>{if(opened189&&config.mode==='local-secure'){connection189++;reopen189=true;seen187=null}opened189=true;if(staffChatWindow&&!staffChatWindow.el.hidden&&staffChatWindow.tab==='chat')void staffChatLoad(staffChatWindow);refresh();void recoverPendingCalls(true);};eventSource.onerror=()=>{online=false;updateStorage();};}
let changed189=null,reportJob189=0,lastReportTick189=0;
function queueReport189(){
 if(!changed189||modalKind==='report'||work19Away||IS_TRAINING){
  clearTimeout(reportJob189);reportJob189=0;renderReport();return
 }
 // Never render potentially stale data into print, exports or user-opened journals.
 if(!reportJob189)reportJob189=setTimeout(()=>{
  reportJob189=0;if(!state||work19Away||!booted||!userCan('view'))return;
  renderReport();lastReportPaint=now()
 },90);
}
function applyState(next){if(typeof PTInteraction9!=='undefined'&&!PTInteraction9.current(state,next))return;
 const at189=performance.now(),diff189=window.RFDelta189?.changes(next,state);
 state=next;if(typeof r9Reconcile==='function')r9Reconcile();if(!state.beds.some(b=>b.id===selected))selected=state.beds[0]?.id;changed189=diff189;try{render()}finally{changed189=null}processAlerts();paintMobileInbox();window.RFSpeed189?.count('screen',performance.now()-at189);}
function updateStorage(flag){
 updateConnectionBanner(flag);
 const banner=$('#storageBanner'),message=$('#storageMessage');banner.classList.remove('cloud','offline');
 if(IS_TRAINING){message.textContent='교육 모드 · 가상 기록은 이 탭 메모리만 사용 · 새로고침 시 초기화 · 운영 서버/알림과 미연결';$('#modeLabel').textContent='교육 · 미저장';}
 else if(config.mode==='local-secure'){banner.classList.add(online?'cloud':'offline');message.textContent=online?'로그인 서버 · AES-GCM 암호화 파일 저장 · 시간별 스냅샷 · 같은 서버에 접속한 기기끼리 공유':'서버 연결 끊김 · 새 조작은 서버 저장 확인 후에만 적용됩니다.';$('#modeLabel').textContent=online?'암호화 서버':'연결 확인';}
 else if(config.mode==='cloud'){
  banner.classList.add(online?'cloud':'offline');message.textContent=online?'병원 서버 저장 · Supabase 연결 · 로그인한 기기 간 동기화':'서버 연결 끊김 · 표시된 정보가 최신이 아닐 수 있습니다. 변경은 서버 응답 후에만 저장됩니다.';$('#modeLabel').textContent=online?'서버 연결됨':'연결 확인';
 }else if(config.mode==='shared-demo'){message.textContent='공유 데모 · 이 서버의 JSON 파일에 자동 저장 · 인증 없는 테스트 모드입니다. 실제 환자정보를 입력하지 마세요.';$('#modeLabel').textContent='공유 데모';if(!online){banner.classList.add('offline');message.textContent='데모 서버 연결 끊김 · 저장되지 않은 변경은 적용하지 않습니다.';}}
 else {message.textContent='로컬 데모 · 이 브라우저에 자동 저장 · 예시 환자만 사용하세요. 다른 컴퓨터와는 아직 공유되지 않습니다.';$('#modeLabel').textContent='로컬 저장';}
 if(flag==='saving')$('#syncLabel')&&($('#syncLabel').textContent='저장 중…');
 if(flag==='error'||storageFailure){banner.classList.add('offline');message.textContent='최근 저장 실패 · '+(storageFailure||'저장소를 확인하세요.')+' · 마지막 동기화 확인: '+(lastSync?time(lastSync):'없음');}
}
function bedTitle(b){return C.bedLabel(b);}
function therapyTile(item){const v=therapyVisualFor(item);return `<span class="therapy-icon therapy-letter" style="--therapy:${esc(item.color||'#64748b')}" title="${esc(item.label||item.name)}" aria-hidden="true">${v.iconImage?`<img src="${esc(v.iconImage)}" alt="">`:esc(C.therapyInitial(item.label||item.name))}</span>`;}
function favoriteTherapies(){
 const active=state.therapies.filter(t=>t.active),ids=state.settings.quickTherapyIds||['heat','deep','laser','ion','manual','shockwave','spray'];
 return ids.map(id=>active.find(t=>t.id===id)).filter(Boolean).slice(0,8);
}
function quickTherapyHTML(b,admission=false){
 const choices=favoriteTherapies();if(!choices.length)return '';
 return `<section class="quick-treatment" aria-label="자주 사용하는 치료"><div class="quick-treatment-head"><strong>자주 쓰는 치료</strong>${canManageStaff()?`<button class="text-btn" type="button" data-action="quick-settings">${icon('settings')}버튼 설정</button>`:''}</div><div class="quick-treatment-grid">${choices.map(th=>{
  const label=esc(th.name),mode=C.catalogMode(th)==='check'?'/ 시행 체크':'타이머';
  return admission?`<label class="quick-treatment-choice" title="${label} · ${mode}"><input type="checkbox" class="quick-admit-option" value="${esc(th.id)}">${therapyTile(th)}<span>${label}</span></label>`:
   `<button type="button" class="quick-treatment-choice" data-action="quick-add-therapy" data-id="${esc(th.id)}" data-bed="${esc(b.id)}" data-visit="${esc(b.visitId)}" title="${label} · ${mode} 항목 추가 (자동 시작 안 함)">${therapyTile(th)}<span>${label}</span><span class="quick-plus" aria-hidden="true">+</span></button>`;
 }).join('')}</div><p class="panel-tip">${admission?'선택한 항목은 환자 등록 시 미시작 상태로 함께 추가합니다.':'버튼을 누르면 미시작·미체크 상태로만 추가됩니다. 타이머는 자동 시작하지 않습니다.'}</p></section>`;
}
function showBedRename(id){const b=state.beds.find(b=>b.id===id);if(!b)return;if(!canManageStaff())throw Error('베드 이름은 관리자만 변경할 수 있습니다.');
 openModal('베드 이름 수정',`<form id="bedNameForm" data-bed="${esc(b.id)}" data-previous="${esc(b.label||'')}"><div class="field"><label for="bedNameInput">화면에 표시할 이름 (24자 이내)</label><input id="bedNameInput" maxlength="24" autocomplete="off" value="${esc(b.label||'')}" placeholder="예: 도수 1 / 창가 A"></div><div class="notice">기본 이름은 <strong>${b.number}번 베드</strong>입니다. 고유 번호·환자 방문 기록·기존 치료 시간은 바뀌지 않습니다. 입력을 비우면 기본 이름으로 되돌립니다.</div><button class="btn primary full" type="submit">베드 이름 저장</button></form>`,'bed-name');
}
function showQuickSettings(){if(!canManageStaff())throw Error('자주 쓰는 치료 버튼은 관리자만 변경할 수 있습니다.');const selected=new Set(favoriteTherapies().map(t=>t.id));
 openModal('자주 쓰는 치료 버튼 설정',`<form id="quickSettingsForm"><div class="notice">자주 쓰는 치료를 1~8개 선택하세요. 모든 직원의 베드 상세 및 환자 등록 화면에 적용됩니다. 실제 치료 시행 여부는 별도로 확인합니다.</div><div class="quick-settings-grid">${state.therapies.filter(t=>t.active).map(t=>`<label class="quick-treatment-choice"><input type="checkbox" class="quick-setting-item" value="${esc(t.id)}" ${selected.has(t.id)?'checked':''}>${therapyTile(t)}<span>${esc(t.name)}</span></label>`).join('')}</div><button class="btn primary full" type="submit">버튼 구성 저장</button></form>`,'quick-settings',true);
}
function getBedRows(b){const rank=t=>state.alerts.some(a=>a.sessionId===t.id&&!a.ackAt)?0:(C.trackingMode(t)==='check'?3:({running:1,paused:2,ready:3,completed:4,stopped:5,cancelled:6}[t.status]));return state.sessions.filter(t=>t.visitId===b.visitId&&!['cancelled','removed'].includes(t.status)).sort((a,b)=>rank(a)-rank(b)||(a.deadlineAt||Infinity)-(b.deadlineAt||Infinity));}
function bedStatus(b){if(!b.visitId)return b.readiness==='cleaning'?['amber','정리 필요']:b.readiness==='maintenance'?['red','사용 중지']:['grey','사용 가능'];const rows=getBedRows(b);if(state.alerts.some(a=>a.visitId===b.visitId&&!a.ackAt))return ['red','종료 확인'];if(rows.some(t=>C.nearEnd(state,t,now())))return ['red','종료 임박'];if(rows.some(t=>t.status==='running'))return ['green','치료 중'];if(rows.some(t=>t.status==='paused'))return ['amber','일시정지'];if(rows.length&&rows.every(t=>['completed','stopped'].includes(t.status)))return ['grey','치료 종료'];return ['blue','대기 중'];}
function statusPill(value){const t=typeof value==='object'?value:null,status=t?t.status:value;const col={running:'green',ready:'blue',paused:'amber',completed:'grey',stopped:'red',cancelled:'grey',removed:'grey'}[status];return '<span class="pill '+col+'">'+(t?E.sessionStatus(t):E.STATUS[status])+'</span>';}
function rowHTML(t){if(C.trackingMode(t)==='check')return checkRowHTML(t);const rem=C.remaining(t,now()),done=['completed','stopped','cancelled'].includes(t.status),isNear=C.nearEnd(state,t,now());
 const timer=done?(t.status==='completed'?'시간 종료':t.status==='stopped'?'중도종료':'취소'):fmt(rem);
 const sub=t.status==='paused'?'일시정지':t.status==='ready'?'설정 '+fmt(t.plannedSec*1000):'전체 '+fmt(t.plannedSec*1000);
 return `<div class="therapy-row" style="--therapy:${esc(t.color)};${therapySurface(t)}" data-session="${esc(t.id)}"><button class="therapy-name fit-line" data-fit-min="12" data-action="timer" data-id="${esc(t.id)}" title="${esc(t.label)}" aria-label="${esc(t.label)} 상세 및 시간 설정">${esc(t.label)}</button><div class="therapy-title">${therapyTile(t)}<div class="therapy-options">${modeButton(t)}</div></div><div class="therapy-bottom">${removeSessionButton(t)}<span class="timer-individual" title="이 환자만 시간 변경">${t.timeAdjustments?.length?'개별':''}</span><div class="timer-block"><button class="timer ${t.status} ${isNear?'near':''}" data-action="timer" data-id="${esc(t.id)}" title="${done?'치료 상세 기록':'이 환자의 치료 시간 변경'}" aria-label="${esc(t.label)} ${esc(timer)} 시간 상세">${icon('clock')}<span data-remain="${esc(t.id)}">${timer}</span></button><div class="row-controls">${!done?`<button class="round-btn ${t.status==='running'?'':'play'}" data-action="${t.status==='running'?'pause':'start'}" data-id="${esc(t.id)}" aria-label="${esc(t.label)} ${t.status==='running'?'일시정지':'시작'}" title="${t.status==='running'?'일시정지':'시작'}">${icon(t.status==='running'?'pause':'play')}</button><button class="round-btn stop" data-action="stop" data-id="${esc(t.id)}" aria-label="${esc(t.label)} 중도종료" title="중도종료">${icon('stop')}</button>`:`<button class="text-btn" data-action="extend" data-id="${esc(t.id)}" title="별도 추가 치료 기록">${icon('plus')}연장</button>`}</div></div></div><div class="progress-track"><div class="progress-fill" data-progress="${esc(t.id)}" style="width:${Math.max(0,100-rem/(t.plannedSec*1000)*100)}%"></div></div></div>`;
}
// Split view intentionally shows a tiny treatment overview, not a second set of treatment records.
// Every control uses the existing session IDs; timestamps, timers, checks and audit history are unchanged.
function splitTherapyChip(t){
 const checked=C.trackingMode(t)==='check',done=checked&&C.checked(t);
 const id=esc(t.id),label=esc(t.label);
 if(checked)return `<button class="split-therapy-chip ${done?'split-checked':''}" data-action="${t.status==='ready'?'perform-check':'check-detail'}" ${sessionAttrs(t)} title="${label} · ${done?'시행 체크 완료':t.status==='cancelled'?'미시행':'눌러 시행 확인'}" aria-label="${label} ${done?'시행 완료':'시행 확인'}">${therapyTile(t)}<span class="split-check-symbol" aria-hidden="true">${done?'✓':t.status==='cancelled'?'×':'□'}</span></button>`;
 const finished=['completed','stopped','cancelled'].includes(t.status),remaining=C.remaining(t,now());
 const timerText=finished?(t.status==='completed'?'종료':t.status==='stopped'?'중단':'취소'):fmt(remaining);
 return `<div class="split-therapy-chip split-timer-chip" title="${label} · ${esc(timerText)}">${therapyTile(t)}<button class="timer ${t.status} ${C.nearEnd(state,t,now())?'near':''}" data-action="timer" data-id="${id}" aria-label="${label} ${esc(timerText)} · 치료 시간 상세"><span data-remain="${id}">${esc(timerText)}</span></button>${!finished?`<button class="round-btn ${t.status==='running'?'':'play'}" data-action="${t.status==='running'?'pause':'start'}" data-id="${id}" aria-label="${label} ${t.status==='running'?'일시정지':'시작'}" title="${label} ${t.status==='running'?'일시정지':'시작'}">${icon(t.status==='running'?'pause':'play')}</button>`:''}</div>`;
}
function splitTherapiesHTML(rows){const visible=rows.slice(0,3),extra=rows.length-visible.length;return `<div class="split-therapy-list" aria-label="치료 요약 · 상세 정보는 베드 선택">${visible.map(splitTherapyChip).join('')}${extra?`<span class="split-more" title="${extra}개 추가 치료는 상세 화면에서 확인">+${extra}</span>`:''}</div>`;}
function handoverBadge(p,v){const n=PTOps.pendingNotes(p,v).length;return n?`<button class="btn small danger" data-action="handover" data-id="${esc(p.id)}">미확인 인계 ${n}건</button>`:'';}
function renderWaitingDock(){
 const root=$('#waitingDock');if(!root)return;
 const patients=(state.queue||[]).filter(q=>q.status==='waiting').sort((a,b)=>(a.careSort??a.createdAt)-(b.careSort??b.createdAt));
 bindWaitingMemo(root);
 const drafts=root.rfDrafts();
 const prefs=readMiniPrefs();
 root.innerHTML=`<div class="waiting-dock-heading"><div><span class="waiting-dock-eyebrow">BEFORE ADMISSION</span><h3 tabindex="0" role="button" aria-controls="queueList185" aria-describedby="waitingDockHelp">입실 대기 <span class="waiting-count">${patients.length}명</span></h3><span id="waitingDockHelp" hidden>베드를 차지하지 않습니다. 카드를 빈 베드 위로 끌어 놓으세요.</span></div><div class="flex"><button class="btn soft" data-action="queue">${icon('plus')}대기 환자 등록</button><button class="btn soft" data-action="batch-queue">일괄 등록</button>${admissionHistory186()}${patients.length>1&&userCan('edit')&&!workPrefs.privacy?'<button class="btn soft" data-action="care-batch">일괄 배정</button>':''}</div></div>
 <div id="queueList185" class="waiting-ticket-list">${patients.map((q,i)=>waitingTicketHTML(q,i,prefs)).join('')||'<p class="waiting-empty">예상 입실 환자를 미리 등록해 두면 이곳에 표시됩니다.</p>'}</div>`;
 root.rfResume(drafts);
}
function waitingTicketHTML(q,index,prefs){
 const id=esc(q.id),name=esc(displayName(q.name)),chart=esc(displayChart(q.chart||'')),pending=q.identityStatus==='unresolved';
 const tip='rfWaitInfo'+index,menu='rfWaitMenu'+index;
 const options=waitingActions();
 const button=([key,title])=>{
  const request=requestRow186(q);
  const label=key==='queue-identity'&&pending?'차트 확인':key==='assign-queue'&&request?.status==='moving'?'입실 확인':key==='assign-queue'&&typeof window!=='undefined'&&window.RFWard188?'상세 배정':title;
  if(key==='call-waiting'&&admitUI186()&&(admitTherapy186()||request))return admissionButton186(q);
  if(key==='call-waiting')return `<button type="button" class="btn small queue-call-btn" data-id="${id}" data-action="call-waiting" aria-label="${name}님 호출">${icon('bell')}호출</button>`;
  const remove=key==='delete-queue';
  return `<button type="button" class="btn small${remove?' danger':''}" data-id="${id}" data-action="${key}" aria-label="${name} ${label}">${label}</button>`;
 };
 const primary=options.filter(([k])=>prefs.waitPins.includes(k));
 const other=options.filter(([k])=>!prefs.waitPins.includes(k));
 const reason=!workPrefs.privacy&&q.waitReason;
 const note=userCan('edit')&&!workPrefs.privacy?`<button type="button" class="rf-wait-note" aria-expanded="false" data-id="${id}" title="대기 사유 ${reason?'수정':'등록'}" aria-label="${name} 대기 사유 ${reason?'수정':'등록'}" data-filled="${!!reason}"><svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linejoin="round" stroke-linecap="round" stroke-width="1.8"><path d="M5 3h14a2 2 0 0 1 2 2v10l-6 6H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2ZM14 21v-5a2 2 0 0 1 2-2h5M7 8h10M7 12h4"/></svg></button>`:'';
 const origin=queueOriginHTML(q,true).replace(/<button[^>]*data-action="queue-identity"[^>]*>[\s\S]*?<\/button>/g,'');
 const body=workPrefs.privacy?'':q.body||'부위 입력';
 return `<article class="waiting-ticket rf-wait-row" draggable="true" data-queue-drag="${id}" aria-label="${name} ${chart} 입실 대기" tabindex="0">
   <div class="waiting-ticket-copy">
    <div class="rf-wait-line">
     <button type="button" class="waiting-patient-name" data-wait-info="${tip}" aria-describedby="${tip}">${name}</button>${note}
     ${chart?`<span class="rf-wait-chart">${chart}</span>`:''}
     ${requestState186(q)}${laterRequest186(q)}
     ${body?`<button type="button" class="waiting-body-label body-edit-link" data-action="edit-body-popup" data-entity="queue" data-id="${id}">${esc(body)}</button>`:''}
    </div>
    ${reason?`<small class="rf-wait-reason">${esc(reason)}</small>`:''}
    ${identityBadge(q.chart,q.name)}
    ${pending?'<strong class="queue-identity-pending">차트 확인 필요</strong>':''}
    ${!requestRow186(q)&&q.lastCalledAt?`<small data-shared-call-status="${id}">${esc(typeof sharedCallStatus==='function'?sharedCallStatus(q):FLOW.callLabel(q))}</small>`:''}
    ${pending||q.away||requestRow186(q)?'':`<small class="careWaiting">${q.waitReason?(q.waitReason==='일시 보류'?'일시 보류':'확인 필요'):'배정 가능'}</small>`}<span class="rf-wait-alert">${q.away?'자리비움':queueWaitHTML(q)}</span>
    <div id="${tip}" class="rf-float rf-info" popover="manual" role="tooltip">${queueWaitHTML(q)}${origin}</div>
   </div>
   <div class="waiting-ticket-actions">${primary.map(button).join('')}${prefs.waitPins.includes('assign-queue')&&typeof window!=='undefined'?window.RFWard188?.picker(q,esc)||'':''}
    <button type="button" class="rf-more" popovertarget="${menu}" aria-label="${name} 대기 메뉴" aria-controls="${menu}" aria-expanded="false">⋯</button>
    <div class="rf-float rf-list" id="${menu}" popover="auto" role="group" aria-label="${name} 대기 작업">
     ${other.map(button).join('')}${released186(q)}
     ${!workPrefs.privacy&&userCan('call')&&userCan('edit')&&authenticatedMode()&&window.RfCare180?'<button type="button" class="btn small" data-rf180-order="'+id+'">순서 변경</button>':''}
     <button type="button" data-action="work-mini-settings" data-tab="waiting" class="rf-customize">표시할 버튼 설정</button>
    </div>
   </div>
  </article>`;
}
// Drafts exist only while the relevant patient card remains open and editable.
function bindWaitingMemo(root){
 if(root.dataset.rfEditor)return;
 root.dataset.rfEditor='true';
 const handle=id=>[...root.querySelectorAll('.rf-wait-note')].find(b=>b.dataset.id===id);
 const close=(f,restore=true)=>{
  const anchor=handle(f.dataset.id),article=f.closest('.rf-wait-row');
  article.draggable=true;anchor?.setAttribute('aria-expanded','false');
  f.remove();
  if(restore)anchor?.focus({preventScroll:true});
 };
 function edit(anchor,copy){
  if(!anchor||workPrefs.privacy||!userCan('edit'))return;
  const id=anchor.dataset.id,q=state.queue.find(x=>x.id===id&&x.status==='waiting');
  if(!q)return;
  const article=anchor.closest('.rf-wait-row'),open=article.querySelector('.rf-editor');
  if(open){if(!open.dataset.busy)open.elements.reason.focus();return;}
  const f=document.createElement('form');
  f.className='rf-editor';f.dataset.id=id;f.autocomplete='off';
  f.original=copy?.original??(q.waitReason||'');
  f.innerHTML=`<label>대기 사유<input name="reason" type="text" autocomplete="off" maxlength="80" placeholder="예) 장비 대기" aria-label="${esc(displayName(q.name))} 대기 사유"></label>
    <div class="rf-memo-ops">
    ${q.waitReason?'<button type="button" data-clear>사유 지우기</button>':''}
    <button type="button" data-cancel>취소</button><button type="submit" class="rf-save">저장</button></div>
    <span class="rf-error" role="alert"></span>`;
  const input=f.elements.reason;
  const presets=document.createElement('div');presets.className='careReasons';
  for(const text of ['환복 중','주사 중','처방 확인 중','장비 대기','일시 보류']){
   const chip=document.createElement('button');chip.type='button';chip.textContent=text;
   chip.onclick=()=>{input.value=text;input.focus()};presets.append(chip);
  }
  f.querySelector('.rf-memo-ops').before(presets);
  input.value=copy?copy.value:f.original;
  window.RfCare180?.bindDraft(presets,input,id,f.original);
  anchor.setAttribute('aria-expanded','true');article.draggable=false;article.append(f);
  const error=f.querySelector('.rf-error');
  function busy(on){
   if(on)f.dataset.busy='true';else delete f.dataset.busy;
   for(const control of f.elements)control.disabled=on;
  }
  async function save(clear){
   if(f.dataset.busy)return;
   const now=state.queue.find(x=>x.id===id&&x.status==='waiting');
   if(workPrefs.privacy||!userCan('edit')||!now)return;
   if((now.waitReason||'')!==f.original){
    error.textContent='다른 직원이 사유를 변경했습니다. 취소 후 최신 내용을 확인하세요.';return;
   }
   const reason=clear?'':input.value.trim();
   if(reason===f.original){close(f);return;}
   const token=f.token;
   busy(true);
   try{
    await dispatch({type:'FIX34_WAIT_REASON',queueId:id,reason,expectedRevision:state.revision});
    const btn=handle(id);
    const current=btn?.closest('.rf-wait-row').querySelector('.rf-editor');
    if(current?.token===token)close(current,false);
    if(document.activeElement===document.body||f.contains(document.activeElement))btn?.focus({preventScroll:true});
   }catch(e){
    const current=handle(id)?.closest('.rf-wait-row').querySelector('.rf-editor');
    if(current?.token===token){
     for(const field of current.elements)field.disabled=false;
     delete current.dataset.busy;
     current.querySelector('.rf-error').textContent=e.message||'저장하지 못했습니다. 다시 시도하세요.';
    }
   }
  }
  f.token=copy?.token||{};
  if(copy?.busy)busy(true);
  if(copy?.error)error.textContent=copy.error;
  f.onsubmit=e=>{e.preventDefault();e.stopPropagation();void save(false);};
  f.querySelector('[data-cancel]').onclick=()=>close(f);
  const reset=f.querySelector('[data-clear]');if(reset)reset.onclick=()=>void save(true);
  f.onkeydown=e=>{e.stopPropagation();if(e.key==='Escape'&&!e.isComposing&&!f.dataset.busy){e.preventDefault();close(f);}};
  if(!copy||copy.focused){
   const target=copy?f.elements[copy.index]:input;
   (target||input).focus({preventScroll:!!copy});
   if(copy)input.setSelectionRange(copy.start,copy.end);
  }
 }
 root.addEventListener('click',e=>{
  const b=e.target.closest('.rf-wait-note');if(!b)return;
  e.preventDefault();e.stopPropagation();edit(b);
 });
 root.rfDrafts=()=>[...root.querySelectorAll('.rf-editor')].map(f=>{
  const i=f.elements.reason;
  return {id:f.dataset.id,token:f.token,original:f.original,busy:!!f.dataset.busy,error:f.querySelector('.rf-error').textContent,
   value:i.value,start:i.selectionStart,end:i.selectionEnd,focused:f.contains(document.activeElement),index:[...f.elements].indexOf(document.activeElement)};
 });
 root.rfResume=drafts=>drafts.forEach(d=>edit(handle(d.id),d));
}
function renderSidePanelView(){
 const choice=$('#sidePanelView');if(choice)choice.value=sidePanelMode;
 const panel=$('#sidePanelList');if(!panel)return;
 panel.dataset.sideView=sidePanelMode;
 for(const btn of panel.querySelectorAll('[data-action="side-panel-view"]')){const on=btn.dataset.view===sidePanelMode;btn.classList.toggle('active',on);btn.setAttribute('aria-pressed',String(on));}
 renderSideAppointments();
}
let sideAppointmentDate=C.day();
function renderSideAppointments(){
 const list=$('#sideAppointmentList'),field=$('#sideAppointmentDate');if(!list||!field)return;
 // No patient information is persisted in per-device display preferences.
 if(field.value!==sideAppointmentDate)field.value=sideAppointmentDate;
 const rows=(state.appointments||[]).filter(a=>a.date===sideAppointmentDate&&a.status!=='cancelled').sort((a,b)=>(a.time||'99:99').localeCompare(b.time||'99:99')).slice(0,100);
 list.innerHTML=`<div class="appointment-side-count">${rows.length}건${(state.appointments||[]).filter(a=>a.date===sideAppointmentDate&&a.status!=='cancelled').length>100?' · 최대 100건 표시':''}</div>`+
 (rows.map(a=>`<div class="appointment-side-row"><span class="appointment-side-time">${esc(a.time||'--:--')}</span><div class="grow"><strong>${esc(displayName(a.name))}</strong><small>${esc(displayChart(a.chart))}${a.therapy?' · '+esc(a.therapy):''}</small></div><span class="pill ${a.status==='admitted'?'green':a.status==='queued'?'amber':'blue'}">${a.status==='admitted'?'입실':a.status==='queued'?'대기':'예약'}</span></div>`).join('')||'<div class="no-data">이 날짜에 저장한 예약이 없습니다. 구글 시트는 별도로 조회해 주세요.</div>')+
 '<div class="appointment-side-help">예약표 파일을 불러와 저장한 예약만 표시합니다. 구글 시트 직접 조회와는 별개입니다.</div>';
}
function setSidePanelView(view){
 if(!['all','journal','appointments','alerts'].includes(view))return;
 sidePanelMode=view;try{deviceStorage.setItem('pt-board-side-view-v196',view);}catch{}
 renderSidePanelView();
}
function renderBoard(){
 if(drag)return;
 rememberEffFocus();applyPresentation();
 $('#boardArea').classList.toggle('room-mode',layout==='room');$('#gridMode').classList.toggle('active',layout==='grid');$('#roomMode').classList.toggle('active',layout==='room');$('#resetLayout').disabled=layout!=='room';
 renderWaitingDock();
 if(paintBedBoard($('#board'))){paintBedJump();paintEquipment(true);return;}
 $('#board').innerHTML=orderedAreaBeds().map(b=>{
  const [color,label]=bedStatus(b),p=state.patients.find(p=>p.id===b.patientId),rows=getBedRows(b),shown=rows;
  return `<article class="bed-card ${selected===b.id?'selected':''} ${!b.visitId?'empty-card':''} ${color==='red'?'near':''}" data-bed="${esc(b.id)}" data-area-id="${C.bedArea(b)}" ${!b.visitId&&(b.readiness||'ready')==='ready'?'data-queue-drop="true"':''}><div class="bed-top"><div class="flex"><button class="grip" data-drag="${esc(b.id)}" aria-label="${esc(bedTitle(b))} 이동 손잡이. 방향키로 이동" title="드래그 또는 방향키로 위치 변경">${icon('grip')}</button><button class="bed-number" data-action="select-bed" data-id="${esc(b.id)}" title="${esc(bedTitle(b))}">${esc(bedTitle(b))}</button>${canManageStaff()?`<button class="rename-bed-btn" data-action="rename-bed" data-id="${esc(b.id)}" aria-label="${esc(bedTitle(b))} 이름 수정" title="베드 이름 수정">${icon('edit')}</button>`:''}</div><span class="pill ${color}" data-bed-status="${esc(b.id)}" data-readiness="${esc(b.readiness||'ready')}" role="button" tabindex="0" title="더블클릭하여 베드 사용 상태 열기">${label}</span><button class="bed-assignee ${b.staffId?'':'unassigned'}" data-action="assign-bed" data-id="${esc(b.id)}" title="담당 치료사 배정"><span class="staff-dot" style="--staff:${esc((state.staff||[]).find(x=>x.id===b.staffId)?.color||'#95a5b9')}"></span><span class="fit-line" data-fit-min="10">${esc(C.staffName(state,b.staffId)||'미배정')}</span></button></div>${p?`<div class="patient-line"><div class="mini-bed">${workspaceBedIcon()}</div><div class="grow"><div class="patient-name"><button type="button" class="patient-name-text" data-action="select-bed" data-id="${esc(b.id)}" data-fit-min="16" title="환자 상세">${esc(displayName(p.name))}</button>${policyBedBadges(p.id)}${handoverBadge(p,state.visits.find(v=>v.id===b.visitId))}</div><div class="patient-meta"><span class="patient-chart" data-fit-min="12" title="차트번호 ${esc(displayChart(p.chart))}">차트 ${esc(displayChart(p.chart))}</span><button type="button" class="body-tag body-edit-link fit-line" data-fit-min="1" data-action="edit-body-popup" data-id="${esc(b.id)}" title="치료 부위 수정">${esc(b.body||'치료 부위 입력')}</button></div></div></div><div class="therapy-stack">${shown.map(t=>rowHTML(t)+(typeof fix34TreatmentBody==='function'?fix34TreatmentBody(t):'')).join('')||'<div class="no-data">치료 항목을 추가하세요.</div>'}</div>${false?`<button class="more-treatments" data-action="expand-bed" data-id="${esc(b.id)}">${expandedBeds.has(b.id)?'치료 접기':'+'+(rows.length-3)+'개 치료 더 보기'}</button>`:''}<div class="bed-footer">${canManageStaff()?`<button class="btn small danger" data-action="delete-visit" data-id="${esc(b.visitId)}">입실 삭제</button>`:''}<button class="btn small" data-action="add-treatment" data-id="${esc(b.id)}" aria-label="${esc(bedTitle(b))} 치료 추가">${icon('plus')}치료</button><button class="btn small" data-action="select-bed" data-id="${esc(b.id)}" aria-label="${esc(bedTitle(b))} 상세 설정">상세</button><button class="btn small discharge-bed" data-action="discharge" data-id="${esc(b.id)}" data-visit="${esc(b.visitId)}" aria-label="${esc(bedTitle(b))} 퇴실 처리" title="퇴실 전 치료와 환자 확인">${icon('logout')}퇴실</button></div>`:`<div class="empty-bed">${cleaningBedIcon(b,'rb-legacy-empty-icon')}<p>${b.readiness==='cleaning'?'환자·장비 정리 후 사용 가능 처리':b.readiness==='maintenance'?'장비 점검 중 · 배정 차단':'새 환자를 기다리고 있어요'}</p>${(b.readiness||'ready')==='ready'?`<div data-arrival-bed="${esc(b.id)}">${bedRequest186(b)}</div><div class="bed-admission-actions"><button class="btn soft" data-action="select-bed" data-id="${esc(b.id)}">환자 등록</button><button class="btn small" data-action="patients" data-bed="${esc(b.id)}">환자 목록</button><button class="btn small" data-action="flow-next-patient" data-id="${esc(b.id)}">다음 환자 배정</button></div>`:`<button class="btn soft" data-action="ready-bed" data-id="${esc(b.id)}">${icon('check')}정리 · 점검 완료</button>`}</div><div class="split-empty-hint"><button class="btn small soft" data-action="select-bed" data-id="${esc(b.id)}">+ 환자 등록</button></div>`}</article>`;
 }).join('');
 renderServiceExtras();paintAwayUI();decorateCareAreas();if(typeof decorateNextBeds==='function')decorateNextBeds();$('#board').style.width='';$('#board').style.height='';updateSplitBoardSizing();scheduleFitLines();paintEfficiency();decorateBedSummaries();decorateNextBeds();paintEquipment(true);
 if(typeof work19PaintEta==='function')work19PaintEta();
 if(typeof decorateLegacyBoard63==='function')decorateLegacyBoard63();
}
// Derived, permission-checked handover. Only a click on a validated destination opens a record.
function careShiftRows(at){
 const rows=[],pauses=new Map();
 for(const r of state.audit)if(r.type==='PAUSE')pauses.set(r.ref,r.at);
 const item=(kind,label,title,b=null,q=null)=>rows.push({kind,label,title,b,q});
 for(const b of sortedMenuBeds(state.beds)){
  if(!b.visitId)continue;
  const visit=state.visits.find(v=>v.id===b.visitId);
  const sessions=getBedRows(b);
  const prefix=bedTitle(b)+' · '+displayName(visit?.name||'');
  for(const a of state.alerts.filter(a=>!a.ackAt&&a.visitId===b.visitId))item('alert','종료 확인',prefix+' · '+a.therapy,b);
  for(const t of sessions){
   if(t.status==='running'&&t.deadlineAt>at&&t.deadlineAt-at<=300000)item('soon','5분 내 종료',prefix+' · '+t.label+' '+rb65Clock(t.deadlineAt-at),b);
   if(t.status==='paused'){
    const mins=pauses.has(t.id)?Math.max(0,Math.floor((at-pauses.get(t.id))/60000)):null;
    item('pause',mins>=10?'10분 이상 정지':'일시정지',prefix+' · '+t.label+(mins===null?'':' · 정지 후 '+mins+'분'),b);
   }
  }
  if(!sessions.length||sessions.every(t=>t.status==='ready'))item('ready','입실 후 미시작',prefix,b);
  if(b.note||visit?.note||b.specialNote)item('note','메모 확인',prefix,b);
 }
 for(const q of state.queue.filter(q=>q.status==='waiting')){
  const wait=Math.max(0,Math.floor(C.waited191(q,at)/60000));
  const long=wait>=(state.settings.waitWarningMinutes||20);
  if(q.waitReason||q.away||long||q.identityStatus==='unresolved'){
    const msg=q.away?'자리 비움':q.identityStatus==='unresolved'?'차트 확인':!workPrefs.privacy?q.waitReason:'';
    item('queue',long?'장시간 대기':'대기 확인',displayName(q.name)+' · '+wait+'분'+(msg?' · '+msg:''),null,q);
  }
 }
 for(const u of state.equipmentUnits||[])if(NEXT.blocked(state,u))item('unit','기기 점검',(NEXT.EQUIPMENT[u.kind]||'기기')+' '+u.number);
 return rows.sort((a,b)=>['alert','soon','pause','ready','queue','note','unit'].indexOf(a.kind)-['alert','soon','pause','ready','queue','note','unit'].indexOf(b.kind));
}
function careJump(el){
 if(!userCan('view')||work19Away)return;
 const {bed,visit,queue}=el.dataset;
 if(bed){
  if(!state.beds.some(b=>b.id===bed&&b.visitId===visit))throw Error('베드가 변경되었습니다. 인수인계를 새로고침하세요.');
  closeModal();jumpBedStatus(bed);return;
 }
 if(queue){
  if(!state.queue.some(q=>q.id===queue&&q.status==='waiting'))throw Error('대기 상태가 변경되었습니다. 새로고침하세요.');
  closeModal();const row=$$('.rf-wait-row').find(x=>x.dataset.queueDrag===queue);
  if(!row||!row.getClientRects().length){showQueue();return}
  row.focus();row.scrollIntoView({block:'center'});return;
 }
}
function careEventLabels(){return {...work19Names,...NEXT.LABELS,UNDO_START191:'치료 시작 정정',PAUSE:'일시정지',START:'치료 시작·재개',START_ALL:'함께 시작',ACK:'종료 확인',UNDO_LAST:'직전 작업 취소',FIX34_WAIT_REASON:'대기 사유 수정',CHECK_UNDO:'시행 체크 정정',ADJUST_TIME:'치료 시간 조정',EXTEND:'시간 연장'}}
function careChange(r){
 const entries=[];
 for(const d of r?.deltas||[]){
  if(d.key==='beds'){
   const a=d.before,b=d.after;
   const describe=x=>!x?'없음':x.visitId?'사용 중':x.readiness==='cleaning'?'정리 중':x.readiness==='maintenance'?'점검 중':'사용 가능';
   if(describe(a)!==describe(b))entries.push(bedTitle(b||a)+' · '+describe(a)+' → '+describe(b));
  }
  if(d.key==='sessions'&&!d.before&&d.after)entries.push(d.after.label+' 추가');
  if(d.key==='queue')entries.push(d.before&&!d.after?'대기 삭제':!d.before?'대기 등록':'대기 정보 변경');
  if(!workPrefs.privacy&&d.key==='visits'&&d.before&&d.after){
   for(const [k,name] of [['body','치료 부위'],['note','방문 메모']]){
    if(d.before[k]!==d.after[k])entries.push(name+' · '+(d.before[k]||'없음')+' → '+(d.after[k]||'없음'));
   }
  }
 }
 return [...new Set(entries)].join(' / ');
}
function showCareShift(history=false){
 if(work19Away||!userCan('view'))return;
 const at=now(),undo=NEXT.undoStatus(state,nextActor(),at);
 const tabs=`<div class="careSwitch"><button type="button" class="btn ${!history?'primary':''}" data-action="care-shift">지금 확인</button><button type="button" class="btn ${history?'primary':''}" data-action="care-log">변경 이력</button><button class="btn" data-action="mgmt-handovers">인수인계 작성·조회</button><button class="btn" data-action="${history?'care-log':'care-shift'}">새로고침</button></div>`;
 let body;
 if(!history){
  const rows=careShiftRows(at);
  body=`<p class="small">${esc(E.timestamp(at))} 기준 · 확인 항목 ${rows.length}건 · 한 베드에 여러 항목이 있을 수 있습니다.</p>`;
  body+=rows.map(({kind,label,title,b,q})=>`<button class="careItem" type="button" data-kind="${kind}" data-action="${kind==='unit'?'mgmt-equipment':'care-jump'}" data-bed="${esc(b?.id)}" data-visit="${esc(b?.visitId)}" data-queue="${esc(q?.id)}"><b>${esc(label)}</b><span>${esc(title)}</span><span aria-hidden="true">›</span></button>`).join('')||'<p>현재 확인할 항목이 없습니다.</p>';
 }else{
  const careEvents=careEventLabels();const log=state.audit.filter(r=>Object.hasOwn(careEvents,r.type)).slice(-150).reverse();
  body=`<p class="small">최근 업무 변경 ${log.length}건 · 보관된 변경 전후 정보만 표시합니다. 진행·종료된 치료는 기존 정정 절차를 사용하세요.</p>`;
  if(userCan('edit'))body+=undo.ok?`<button class="btn" data-action="care-undo" data-revision="${state.revision}">내 직전 작업 복구 · ${esc(undo.record.label)}</button>`:`<p class="small">${esc(undo.reason)}</p>`;
  body+='<input type="search" class="careLogSearch" aria-label="변경 이력 검색" placeholder="직원 · 환자 · 작업명 검색"><div id="careLog">';
  for(const r of log){
   const v=state.visits.find(x=>x.id===r.visitRef);
   const t=state.sessions.find(x=>x.id===r.ref&&x.visitId===r.visitRef);
   const q=state.queue.find(x=>x.id===r.queueRef);
   const person=displayName(v?.name||q?.name||'');
   const movement=v?.movements?.find(x=>x.at===r.at&&x.actor===r.actor);
   const record=(state.undoRecords||[]).find(x=>x.at===r.at&&x.type===r.type&&x.actor===r.actor);
   const diff=movement?movement.fromNumber+'번 → '+movement.toNumber+'번':careChange(record);
   const who=r.actor===nextActor()?(currentUser?.username||'나'):E.actorName(state,r.actor);
   body+=`<article class="careHistory"><div><small>${esc(E.timestamp(r.at))} · ${esc(who)}</small><strong>${esc([careEvents[r.type],person,t?.label].filter(Boolean).join(' · '))}${record?.undoneAt?' (취소됨)':''}</strong>${diff?`<span>${esc(diff)}</span>`:''}</div>${v?work19Button('recent-open','기록 열기',v.id):''}</article>`;
  }
  body+='</div>';
 }
 openModal('치료실 인수인계',tabs+body,'care-shift',true);
 if(!history&&globalThis.RFSocial180&&typeof staffChatCanTalk==='function'&&staffChatCanTalk())globalThis.RFSocial180.handover(currentUser?.id);
 const search=$('.careLogSearch');
 if(search)search.oninput=()=>{const needle=search.value.toLowerCase().trim();for(const row of $$('#careLog article'))row.hidden=!row.textContent.toLowerCase().includes(needle)};
}

function careSoon(t,at=now()){
 return t.status==='running'&&t.deadlineAt>at&&t.deadlineAt-at<=(window.RFSage?.settings().soon||3)*60000;
}
function careBedList183(kind){
 const items=state.beds.filter(b=>careMatch(kind,b)).map(b=>bedTitle(b));
 return '\n'+(items.length?items.join(' · '):'해당 베드 없음');
}
function careKpiTick(){
 const btn=$('#careSoon');if(!btn)return;
 const at=now(),mins=window.RFSage?.settings().soon||3;
 const count=state.sessions.filter(t=>careSoon(t,at)).length;
 const msg=mins+'분 내 종료 '+count+'건';
 if(btn.getAttribute('aria-label')!==msg){
  btn.setAttribute('aria-label',msg);btn.querySelector('strong').textContent=count;
  btn.dataset.brief=mins+'분 내 종료 '+count+'건'+careBedList183('soon');
 }
}
function careMatch(kind,b){
 if(kind==='used')return !!b.visitId;
 if(kind==='service')return !b.visitId&&!!b.readiness&&b.readiness!=='ready';
 if(kind==='empty')return !b.visitId&&(b.readiness||'ready')==='ready';
 if(!b.visitId)return false;
 if(kind==='review')return state.alerts.some(a=>a.visitId===b.visitId&&!a.ackAt);
 return state.sessions.some(t=>t.visitId===b.visitId&&(kind==='soon'?careSoon(t):t.status==='running'));
}
function careHighlight(kind){
 const ids=new Set(state.beds.filter(b=>careMatch(kind,b)).map(b=>b.id));
 const nodes=$$('#board article[data-bed],#sgStrip [data-id]').filter(el=>ids.has(el.dataset.bed||el.dataset.id));
 if(!nodes.length){toast('해당 베드가 없습니다.');return}
 const first=nodes.find(x=>x.matches('article'));
 if(first)jumpBedStatus(first.dataset.bed);
 for(const el of nodes)el.classList.add('careHighlight');
 setTimeout(()=>nodes.forEach(el=>el.classList.remove('careHighlight')),4800);
}

function renderKpis(){const occupied=state.beds.filter(b=>b.visitId).length,available=state.beds.filter(b=>!b.visitId&&(b.readiness||'ready')==='ready').length,unavailable=state.beds.length-occupied-available,running=state.sessions.filter(t=>t.status==='running').length,pending=state.alerts.filter(a=>!a.ackAt).length;
 $('#bedCount').textContent=state.beds.length;
 const indicators=[
  ['used','사용 중',occupied,'M15.5 7.5a3.5 3.5 0 1 1-7 0 3.5 3.5 0 1 1 7 0M5 21v-2a7 6 0 0 1 14 0v2'],
  ['running','진행 중인 치료',running,'M6 4l13 8L6 20Z'],
  ['soon','종료 임박',0,'M20 14a8 8 0 1 1-16 0 8 8 0 1 1 16 0M10 2h4m-2 0v4m0 4v4l3 1m3-7 2-2'],
  ['review','종료 확인 필요',pending,'M18 9a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9M10 21h4'],
  ['empty','사용 가능',available,'M2 4v16M2 16h20M22 20v-8q0-3-3-3h-8v7M2 13h9M6 9h1v1H6Z'],
  ['service','정리·점검 필요',unavailable,'M14 3a6 6 0 0 0-6 8L2 17l5 5 6-7a6 6 0 0 0 8-7l-4 4-5-5 4-4Z']
 ];
 $('#kpis').innerHTML='<div class="meter183" role="group" aria-label="전체 베드와 치료 현황">'+indicators.map(([k,l,n,path])=>{
  const ratio=['used','empty','service'].includes(k),text=l+' '+n+(ratio?'대 / 전체 '+state.beds.length+'대':'건');
  return '<button type="button" class="kpi" '+(k==='soon'?'id="careSoon" ':'')+'data-action="care-highlight" data-kind="'+k+'" aria-label="'+text+'" data-brief="'+esc(text+careBedList183(k))+'"><svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"><path d="'+path+'"/></svg><strong>'+n+'</strong>'+(ratio?'<small>/'+state.beds.length+'</small>':'')+'</button>'
 }).join('')+'</div>'+`<div class="kpi right"><span class="sync-led"></span><span id="syncLabel">${IS_TRAINING?'교육 · 임시 메모리':config.mode==='local'?'브라우저 자동 저장':online?'서버 동기화 중':'연결 끊김'}</span></div>`;careKpiTick();
 $('#alertCount').textContent=pending;$('#alertCount').classList.toggle('hidden',!pending);syncMobileUI();
}
function renderPanel(force=false){
 if($('#detailPanel').dataset.queueEntry)return;
 const currentFocus=document.activeElement;if(!force&&$('#detailPanel').contains(currentFocus)&&['INPUT','TEXTAREA','SELECT'].includes(currentFocus.tagName))return;
 const b=state.beds.find(b=>b.id===selected);if(!b)return;
 const admission=$('#admitForm');
 if(!force&&admission?.dataset.bed===b.id&&!b.visitId&&(b.readiness||'ready')==='ready'&&admission.dataset.edited==='true')return;
 const p=state.patients.find(p=>p.id===b.patientId),reveal=p&&revealedPatientId===p.id&&revealUntil>Date.now(),rows=getBedRows(b),active=state.therapies.filter(t=>t.active);
 $('#detailPanel').innerHTML=`<div class="panel-header"><h2>${esc(bedTitle(b))} <span class="muted small">${p?'치료 설정':'환자 등록'}</span></h2><button class="btn icon-only panel-close" data-action="close-panel" aria-label="상세 닫기">${icon('x')}</button>${workspaceBedIcon()}</div><div class="panel-body">${p?`<div class="panel-patient"><div class="avatar">${icon('user')}</div><div class="grow"><strong>${esc(reveal?p.name:displayName(p.name))}</strong><div class="small muted">차트번호 ${esc(reveal?p.chart:displayChart(p.chart))}</div>${workPrefs.privacy?`<button class="text-btn" data-action="reveal-patient" data-id="${esc(p.id)}">${reveal?'원본 표시 중 · 다시 가리기':'이 환자 원본 60초 보기'}</button>`:''}</div><button class="btn small patient-edit-btn" data-action="edit-patient" data-id="${esc(p.id)}" title="차트번호 · 이름 수정">${icon('edit')}수정</button></div><button class="btn small full panel-assignee" data-action="assign-bed" data-id="${esc(b.id)}">${icon('users')}담당: ${esc(C.staffName(state,b.staffId)||'미배정')} · 변경</button>${effPatientTools(p.id)}${policyPanelHTML(p.id)}${servicePanelHTML(b)}<div class="field"><label for="bodyInput">치료 부위 · 좌우 구분</label><input id="bodyInput" maxlength="150" value="${esc(b.body)}" placeholder="예: 우측 어깨, 허리" autocomplete="off"></div><div class="chips">${['목','어깨','허리','무릎','손목','발목','좌측','우측'].map(v=>`<button class="chip" data-action="body-chip" data-value="${v}">${v}</button>`).join('')}</div><div class="field"><label for="noteInput">메모</label><textarea id="noteInput" maxlength="500" placeholder="특이사항을 입력하세요.">${esc(b.note)}</textarea></div><button class="btn small full" data-action="save-body" data-base-body="${esc(b.body||'')}" data-base-note="${esc(b.note||'')}" data-revision="${state.revision}" data-visit="${esc(b.visitId)}">${icon('check')}부위 · 메모 저장</button><p class="panel-tip">수정한 부위는 미시작 치료에 적용됩니다. 진행·종료 기록의 부위는 그대로 보존합니다.</p><div class="panel-divider"></div><div class="plan-summary">${planSummary(b)}</div><div class="panel-tools"><button class="btn soft" data-action="templates">${icon('grid')}치료 묶음</button><button class="btn" data-action="transfer">${icon('move')}환자 이동</button></div><div class="section-label">치료 항목 · 환자별 기록 방식</div><p class="panel-tip"><strong>타이머 ↔ / 체크</strong>로 이번 환자만 전환합니다. 체크는 실제 시행 후 누르세요. 이미 진행한 타이머는 전환하지 않습니다.</p>${quickTherapyHTML(b)}<div class="panel-add-row"><select id="addTherapySelect" aria-label="추가할 치료">${active.map(t=>`<option value="${esc(t.id)}">${esc(t.name)} · ${C.catalogMode(t)==='check'?'/ 체크':t.seconds/60+'분 타이머'}</option>`).join('')}</select><button class="btn soft" data-action="add-selected-therapy" aria-label="선택한 치료 추가">${icon('plus')}</button></div>${rows.map(panelTherapyHTML).join('')}${removalHistoryHTML(b.visitId)}<button class="btn primary full" data-action="start-all" ${!rows.some(t=>C.trackingMode(t)==='timer'&&['ready','paused'].includes(t.status))?'disabled':''}>${icon('play')}타이머 항목만 함께 시작</button><div class="panel-tools"><button class="btn" data-action="patient-history" data-id="${esc(p.id)}">${icon('history')}과거 이력</button><button class="btn danger" data-action="discharge">${icon('logout')}퇴실 처리</button></div>`:(b.readiness||'ready')!=='ready'?`<div class="notice amber">이 베드는 ${b.readiness==='cleaning'?'정리 필요':'사용 중지'} 상태입니다. 정리·점검 후 사용 가능으로 바꾸세요.</div><button class="btn primary full" data-action="ready-bed" data-id="${esc(b.id)}">정리 · 점검 완료</button>`:`<div class="section-label">환자 정보</div><button class="btn soft full" data-action="patients" data-bed="${esc(b.id)}">${icon('users')}전체 환자 목록에서 선택</button><div class="notice">차트번호 또는 이름을 입력하고 이력을 조회하세요. 동명이인은 차트번호로 구분합니다.</div><div class="registration-choice"><span>등록 방식 선택</span><button type="button" class="btn soft small" data-action="popup-admit" data-id="${esc(b.id)}">빠른 등록 창</button></div><form id="admitForm" data-bed="${esc(b.id)}"><div class="field"><label for="chartInput">차트번호</label><input id="chartInput" maxlength="40" required placeholder="예: 001234" autocomplete="off"></div><div class="field"><label for="nameInput">환자 이름</label><input id="nameInput" maxlength="50" required placeholder="이름 또는 초성으로 검색" autocomplete="off" aria-controls="admitPatientMatches"><div id="admitPatientMatches" class="admit-search-results" aria-live="polite"></div></div><button type="button" class="btn soft full" data-action="lookup-patient">${icon('search')}기존 환자 · 과거 이력 조회</button><div class="panel-divider"></div><div class="field"><label for="admitBody">치료 부위</label><input id="admitBody" maxlength="150" placeholder="부위명 또는 초성 (ㅇㄲ)" autocomplete="off" aria-controls="admitBodyMatches"><div id="admitBodyMatches" class="admit-search-results" aria-live="polite"></div></div><div class="field"><label for="admitNote">메모</label><textarea id="admitNote" maxlength="500" placeholder="특이사항"></textarea></div>${therapyPicker('panelAdmitTherapies','오늘 입실 치료','therapy')}<button class="btn primary full" type="submit">${icon('plus')}환자 등록</button></form><p class="panel-tip">치료 기본 시간은 예시입니다. 환자별 처방과 장비 설정을 확인한 뒤 시작하세요.</p>`}</div>`;
 work19ArrivalForm($('#admitForm'));
 if(p&&b.visitId){$('#detailPanel .panel-header')?.insertAdjacentHTML('afterend',work19BedTools(b)+dockWorkLink('bed',b.id,b.visitId));work19PaintEta();}
 if(typeof decorateNextPanel==='function')decorateNextPanel();
}
function selectBed(id,open=true){if($('#detailPanel').dataset.queueEntry)closePanel();if(id!==selected){if(typeof clearPresenceEdit==='function')clearPresenceEdit();revealedPatientId=null;revealUntil=0;}selected=id;renderBoard();renderPanel(true);if(open){$('#detailPanel').classList.add('mobile-open');$('#panelOverlay').classList.add('open');openDrawerA11y();}}
function closePanel(){const panel=$('#detailPanel');if(panel.dataset.queueEntry){delete panel.dataset.queueEntry;panel.replaceChildren();}if(typeof clearPresenceEdit==='function')clearPresenceEdit();closeDrawerA11y();$('#detailPanel').classList.remove('mobile-open');$('#panelOverlay').classList.remove('open');}
function reportSessions(){return state.sessions.filter(t=>C.day(t.startedAt??t.createdAt)===reportDate).sort((a,b)=>(b.startedAt??b.createdAt)-(a.startedAt??a.createdAt));}
function tableHTML(rows,full=false){return '<table class="data-table"><thead><tr>'+['시간','베드','차트번호','환자명','치료 항목','치료 부위','담당자',...(full?['설정 시간','실제 진행']:[]),'상태'].map(x=>'<th>'+x+'</th>').join('')+'</tr></thead><tbody>'+rows.map(t=>`<tr><td>${time(t.startedAt??t.createdAt)}</td><td>${t.bedNumber}</td><td>${esc(displayChart(t.chart))}</td><td>${esc(displayName(t.name))}</td><td>${esc(t.label)}</td><td>${esc(t.body||'—')}</td><td>${esc(t.staffName||C.staffName(state,t.staffId)||'미배정')}</td>${full?`<td>${C.trackingMode(t)==='check'?'—':fmt(t.plannedSec*1000)}</td><td>${C.trackingMode(t)==='check'?'시간 미측정':fmt(C.elapsed(t,now()))}</td>`:''}<td>${statusPill(t)}</td></tr>`).join('')+'</tbody></table>'+(rows.length?'':'<div class="no-data">선택한 날짜에 등록된 치료 기록이 없습니다.</div>');}
function summaryTableHTML(items){return '<table class="data-table summary-table"><thead><tr>'+['차트번호','환자명','치료내역 · 시간 / 시행 체크','특이사항 메모','진행·확인'].map(x=>'<th>'+x+'</th>').join('')+'</tr></thead><tbody>'+items.map(g=>`<tr><td class="summary-chart">${esc(g.chart)}</td><td class="summary-name">${esc(g.name)}</td><td class="summary-treatment">${esc(g.summary)}${g.body?`<small>부위: ${esc(g.body)}</small>`:''}</td><td class="summary-note">${esc(g.note||'—')}</td><td>${esc(g.status)}</td></tr>`).join('')+'</tbody></table>'+(items.length?'':'<div class="no-data">선택한 날짜에 기록이 없습니다.</div>');}
function renderLegacyReport(){
 const rows=reportSessions(),summary=S.groups(state,reportDate,now(),{privacy:workPrefs.privacy});
 $('#reportDate').value=reportDate;$('#reportTitle').textContent=(reportDate===C.day(now())?'오늘의':'선택일')+' 환자별 기록';
 $('#dailyTable').innerHTML=summaryTableHTML(summary.slice().reverse().slice(0,5));
 $('#dailyCount').textContent='환자 '+summary.length+'명 · 치료 '+rows.length+'건'+(summary.length>5?' · 최근 5명 표시':'');
 if(modalKind==='report'){$('#fullReportTable').innerHTML=reportMode==='summary'?summaryTableHTML(summary):tableHTML(rows,true);$('#fullReportCount').textContent=summary.length+'명 / '+rows.length+'건';}
}
function renderRecent(){
 const button=$('#flowConfirmAllAlerts');
 if(button){
  const count=state.alerts.filter(a=>!a.ackAt).length;
  button.disabled=!count||!userCan('edit');
  button.textContent=count?'미확인 '+count+'건 전체 확인':'전체 확인';
 }
 $('#recentAlerts').innerHTML=state.alerts.slice().sort((a,b)=>b.at-a.at).slice(0,3).map(a=>`<div class="alert-item"><div class="alert-dot">${icon(a.ackAt?'check':'bell')}</div><div><strong>${esc(C.alertBedLabel(state,a))} · ${esc(a.therapy)}</strong><p>${a.ackAt?'종료 확인 완료':'치료 시간이 종료되었습니다.'}</p></div><time>${time(a.at)}</time></div>`).join('')||'<div class="no-data">종료 알림이 이곳에 표시됩니다.</div>';}
function visibleBoardTitle(value){const title=typeof value==='string'?value.trim():'';return !title||['물리치료실 치료 현황표','물리치료실 업무 현황판','물리치료실 치료 현황판','Care Board','CARE BOARD'].includes(title)?'리포움 플로우':value;}
function render(){if(!state)return;$('#clinicName').textContent=state.settings.clinicName+(state.settings.department&&state.settings.department!==state.settings.clinicName?' · '+state.settings.department:'');$('#boardTitle').textContent=visibleBoardTitle(state.settings.boardTitle);$('#boardTitle').classList.toggle('flow-default-title',['리포움 플로우','RE:FOUM FLOW','REFOUM FLOW'].includes(visibleBoardTitle(state.settings.boardTitle)));document.title=visibleBoardTitle(state.settings.boardTitle)+' | RE:FOUM FLOW · '+state.settings.clinicName;renderClinicBrand();renderBoard();renderPanel();renderKpis();queueReport189();renderRecent();renderWorkflow();renderSidePanelView();renderPolicyTop();refreshClosing();updateStorage();renderMaintenance();renderTrainingGuide();paintTherapistLesson();renderAccessControls();refreshFlowTools();paintNext();paintEfficiency();hybridPaintSafe();workspace8Sync();r9Sync();}
function showTherapies(){
 const rows=state.therapies.filter(t=>t.active);
 const opts=(chosen)=>[['heat','표층열'],['deep','심층열'],['laser','레이저'],['ion','이온'],['traction','견인'],['wave','간섭파'],['bolt','전기'],['paraffin','파라핀'],['cold','냉치료'],['exercise','운동'],['manual','도수치료'],['shockwave','체외충격파'],['spray','신장분사']].map(([k,v])=>`<option value="${k}" ${k===chosen?'selected':''}>${v}</option>`).join('');
 openModal('병원별 치료 항목 설정',`<p>명칭, 아이콘, 색상, 타이머 기본 시간과 <strong>기본 기록 방식</strong>을 바꿀 수 있습니다. 변경 사항은 <strong>앞으로 추가하는 치료</strong>에 적용되며, 기존 치료 기록은 수정되지 않습니다.</p><div class="therapy-settings"><div class="min-row-width"><div class="setting-row setting-row-head"><span>치료 이름</span><span>기록 방식</span><span>표식</span><span>색상</span><span>타이머(분)</span><span>저장</span><span>제외</span></div>${rows.map(t=>`<div class="setting-row" data-edit-therapy="${esc(t.id)}">${therapyTile(t)}<span><input class="th-name" aria-label="치료 이름" value="${esc(t.name)}" maxlength="50">${fix34Button('aliases','약칭',t.id)}</span><select class="th-mode" aria-label="기본 기록 방식">${modeOptions(C.catalogMode(t))}</select><input type="hidden" class="th-icon" value="${esc(t.icon)}"><button type="button" class="btn small" data-action="therapy-visual" data-id="${esc(t.id)}">이미지·배경</button><input class="th-color" type="color" value="${esc(t.color)}" aria-label="치료 색상"><input class="th-min" ${['manual','spray'].includes(V17.kind(t))?'readonly aria-readonly="true"':''} type="number" value="${t.seconds/60}" min="0.0166667" max="240" step="any" aria-label="기본 시간 분"><button class="btn soft" data-action="save-therapy" data-revision="${state.revision}" data-id="${esc(t.id)}" aria-label="${esc(t.name)} 설정 저장">${icon('check')}</button><button class="btn danger" data-action="archive-therapy" data-id="${esc(t.id)}" aria-label="${esc(t.name)} 항목 제외">${icon('trash')}</button></div>`).join('')}</div></div>${serviceDefaultsList()}<button class="btn soft full" data-action="new-therapy">${icon('plus')}새 치료 항목 추가</button><div class="notice amber">표층열·도수치료는 타이머, 나머지 기본 치료는 / 체크로 시작합니다. 도수치료는 30분 고정이며 비용은 별도 비용칸에 표시합니다. 사용자 정의 새 치료는 방식을 직접 선택하세요. 체크 모드에서는 시간을 측정하지 않으며 타이머용 시간값만 보관합니다. 기본 시간은 치료 권고가 아닌 입력 예시입니다. 처방과 장비 설정에 맞게 조정하세요. 제외한 항목의 과거 기록은 삭제되지 않습니다.</div>`,'therapies',true);
}
function showNewTherapy(){openModal('새 치료 항목',`<form id="newTherapyForm"><div class="field"><label>치료 명칭</label><input name="name" placeholder="예: 냉치료" required maxlength="50"></div><div class="field"><label>기본 기록 방식</label><select name="defaultMode">${modeOptions('timer')}</select></div><div class="field" hidden><label>기존 호환 아이콘</label><select name="icon">${C.ICONS.map(k=>`<option value="${k}">${({heat:'표층열',deep:'심층열',laser:'레이저',ion:'이온',traction:'견인',wave:'간섭파',bolt:'전기',paraffin:'파라핀',cold:'냉치료',exercise:'운동',manual:'도수치료',shockwave:'체외충격파',spray:'신장분사'})[k]}</option>`).join('')}</select></div><div class="flex"><div class="field grow"><label>기본 시간(분)</label><input type="number" name="minutes" min="1" max="240" value="15" required></div><div class="field"><label>색상</label><input type="color" name="color" value="#4985d8"></div></div><button type="submit" class="btn primary full">${icon('plus')}항목 추가</button></form>`,'new-therapy');}
function timeChangesHTML(t){const changes=t.timeAdjustments||[];if(!changes.length)return '';return `<details class="change-log"><summary>시간 변경 이력 ${changes.length}건</summary>${changes.slice().reverse().map(c=>`<div class="change-entry"><strong>${esc(E.timestamp(c.at))}</strong><p>총 ${fmt(c.before.plannedSec*1000)} → ${fmt(c.after.plannedSec*1000)} · ${c.basis==='remaining'?'남은 시간 기준':'총 시간 기준'}</p><p>${esc(c.reason)} · ${esc(c.actor)}</p></div>`).join('')}</details>`;}
function showTimer(id){
 const t=state.sessions.find(t=>t.id===id);if(!t)return;
 if(t.serviceDetails&&['manual','spray'].includes(t.serviceDetails.kind)&&t.status!=='removed'){showServiceDetails(id);return;}
 const editable=['ready','running','paused'].includes(t.status),active=t.status!=='ready',current=active?Math.ceil(C.remaining(t,now())/1000):t.plannedSec;
 if(t.status==='removed'){openModal('입력 삭제 이력',`<h3>${esc(t.label)}</h3><p>${esc(E.timestamp(t.removal.at))} · ${esc(E.actorName(state,t.removal.actor))}</p><div class="notice">${esc(t.removal.reason)}<br>${t.removal.previousStatus==='ready'?'미시행 삭제':('삭제 전 상태 '+esc(E.sessionStatus({...t,status:t.removal.previousStatus}))+' · 기록된 진행 '+fmt(t.activeMs))}<br>원본 항목과 정정 이력을 보존합니다.</div>`,'removed-detail');return;}
 if(C.trackingMode(t)==='check'){showCheckDetail(id);return;}
 const who=state.patients.find(p=>p.id===t.patientId);
 const summary=`<div class="time-editor">${therapyTile(t)}<h3>${esc(t.label)}</h3><p>${esc(C.alertBedLabel(state,{...t,sessionId:t.id}))} · ${esc(displayName(who?.name||t.name))} · ${E.sessionStatus(t)}</p></div>`;
 if(!editable){openModal('치료 상세 기록',summary+`<div class="notice">등록시 설정 ${fmt((t.originalPlannedSec??t.plannedSec)*1000)} · 최종 설정 ${fmt(t.plannedSec*1000)}<br>실제 진행(일시정지 제외) ${fmt(C.elapsed(t,now()))}<br>시작 ${esc(E.timestamp(t.startedAt)||'미시작')}<br>종료 ${esc(E.timestamp(t.endedAt)||'아직 종료되지 않음')}</div>${timeChangesHTML(t)}${trackingHistoryHTML(t)}<p>종료된 기록은 덮어쓰지 않습니다. 연장하면 별도 추가 치료로 기록됩니다.</p>${['completed','stopped'].includes(t.status)?`<button class="btn primary full" data-action="extend" data-id="${esc(id)}">${icon('plus')}추가 치료로 연장</button>`:''}`,'timer');return;}
 openModal('이번 환자 · 치료 시간 변경',summary+`<div class="scope-notice">${icon('user')}이번 방문의 이 치료만 변경 · 병원 기본값 유지</div>${active?`<div class="time-summary"><div>현재 총 설정<strong>${fmt(t.plannedSec*1000)}</strong></div><div>실제 진행<strong>${fmt(C.elapsed(t,now()))}</strong></div><div>남은 시간<strong>${fmt(C.remaining(t,now()))}</strong></div></div><div class="field"><label for="timerBasis">변경 기준</label><select id="timerBasis" data-id="${esc(id)}"><option value="remaining">저장하는 순간부터 남은 시간</option><option value="total">전체 치료 시간 (일시정지 제외)</option></select></div><p class="small">화면을 연 뒤에도 타이머는 계속 진행됩니다. 남은 시간 방식은 <strong>저장 시점부터</strong> 적용합니다.</p>`:`<p>병원 기본 시간과 별개로 이번 치료의 시간을 지정합니다. 저장 후 시작 버튼을 눌러주세요.</p>`}<div class="time-editor"><div class="presets">${[3,5,10,15,20,30].map(m=>`<button class="btn" data-action="time-preset" data-min="${m}">${m}분</button>`).join('')}</div><div class="time-numbers"><label><input type="number" id="timerMinutes" min="0" max="240" value="${Math.floor(current/60)}" aria-label="설정 분">분</label><label><input type="number" id="timerSeconds" min="0" max="59" value="${current%60}" aria-label="설정 초">초</label></div></div><div class="field"><label for="timeReason">변경 사유 ${active?'(필수)':'(선택)'}</label><input id="timeReason" maxlength="200" placeholder="예: 환자 요청으로 단축 / 처방 확인 후 변경"><div class="chips">${['환자 요청으로 단축','처방 확인 후 변경','입력 오류 정정'].map(v=>`<button class="chip" data-action="time-reason" data-value="${v}">${v}</button>`).join('')}</div></div>${active?`<div class="notice amber">이미 진행한 시간은 보존합니다. ${t.status==='paused'?'일시정지 상태도 유지됩니다.':'저장 후 변경된 종료 예정 시각으로 계속 진행합니다.'} 실제 치료 장비의 시간도 별도로 확인하세요.</div>`:''}<button class="btn primary full" data-action="save-time" data-id="${esc(id)}" data-status="${t.status}" data-planned="${t.plannedSec}" data-changes="${t.timeAdjustments?.length||0}">${icon('check')}이번 환자 시간 저장</button>${timeChangesHTML(t)}`,'timer');
}
function showAddTherapy(bedId){
 const b=state.beds.find(b=>b.id===bedId);
 if(!b?.visitId)throw Error('입실 중인 베드를 선택하세요.');
 if(!userCan('edit')||clientDirty)throw Error('수정 권한과 작성 중인 내용을 확인하세요.');
 const patient=state.patients.find(p=>p.id===b.patientId);
 openModal(bedTitle(b)+' · 치료 추가',`<form id="addTherapyForm" data-bed="${esc(b.id)}" data-visit="${esc(b.visitId)}" data-revision="${state.revision}">${workPrefs.privacy?'':`<div class="discharge-identity"><strong>${esc(displayName(patient?.name||''))}</strong><span>차트 ${esc(displayChart(patient?.chart||''))}</span></div>`}${sageTherapyBundles(therapyPicker('bedTherapies','추가할 치료','therapy'))}<p class="small">선택한 치료는 미시작·미체크 상태로 추가됩니다.</p><button class="btn primary full" type="submit">${icon('plus')}선택 치료 추가</button></form>`,'add-therapy',true);
}

function showExtend(id){const t=state.sessions.find(t=>t.id===id);if(!t)return;if(C.trackingMode(t)==='check'){showCheckDetail(id);return;}openModal('추가 치료 시간',`<p>${esc(C.alertBedLabel(state,{...t,sessionId:t.id}))} · ${esc(t.label)}<br>원래 치료 기록은 그대로 보존하고, 별도의 연장 치료를 시작합니다. 아래 버튼을 누르면 이 치료의 종료 알림도 확인 처리합니다.</p><div class="field"><label for="extendMinutes">추가 시간(분)</label><input type="number" id="extendMinutes" min="1" max="240" value="5"></div><button class="btn primary full" data-action="confirm-extend" data-id="${esc(id)}">${icon('play')}종료 확인 후 추가 치료 시작</button>`,'extend');}
function patientHistory(p){
 const visits=state.visits.filter(v=>v.patientId===p.id).sort((a,b)=>b.admittedAt-a.admittedAt),sessions=state.sessions.filter(t=>t.patientId===p.id);
 const dates=[...new Set([...visits.map(v=>C.day(v.admittedAt)),...sessions.map(t=>C.day(t.startedAt??t.createdAt))])].sort().reverse();
 return dates.map(date=>{const item=S.groups(state,date,now(),{privacy:false}).find(g=>g.patientId===p.id);if(!item)return '';const rows=sessions.filter(t=>C.day(t.startedAt??t.createdAt)===date);return `<div class="history-detail"><h3>${esc(date)} · 방문 ${item.visits}회</h3><p class="history-summary">${esc(item.chart)} ${esc(item.name)} : ${esc(item.summary)}</p><p>치료 부위: ${esc(item.body||'미입력')}</p>${item.note?'<p>특이사항: '+esc(item.note)+'</p>':''}<details><summary>치료별 상세 ${rows.length}건 보기</summary>${rows.map(t=>`<p>${esc(t.label)} · ${C.trackingMode(t)==='check'?'시간 미측정 · '+esc(E.sessionStatus(t))+(C.checked(t)?' · 확인 '+esc(E.timestamp(t.manualCompletedAt)):''):'설정 '+fmt(t.plannedSec*1000)+' · 진행 '+fmt(C.elapsed(t,now()))+' · '+esc(E.sessionStatus(t))+' · '+esc(E.timestamp(t.startedAt)||'미시작')}</p>`).join('')}</details></div>`;}).join('');
}
function historySearch(query,context){historyContext=context||null;const matches=state.patients.filter(p=>p.chart===query||p.name===query);openModal(context?'기존 환자 확인':'환자 치료 이력',`${workPrefs.privacy?'<div class="notice amber">환자 조회 화면에는 원본 환자정보가 표시됩니다. 주변 노출에 주의하세요.</div>':''}<div class="input-with-btn patient-history-search"><input id="historyQuery" value="${esc(query||'')}" placeholder="정확한 차트번호 또는 이름" maxlength="50" aria-label="환자 검색"><button class="btn primary" data-action="history-search">${icon('search')}조회</button></div>${query?`<p>${matches.length}명의 환자가 일치합니다. 이름이 같아도 차트번호가 다르면 별도 환자입니다.</p>`:'<p>차트번호 또는 전체 이름으로 검색하세요.</p>'}<div>${matches.map(p=>`<div class="history-hit"><div class="avatar">${icon('user')}</div><div class="grow"><strong>${esc(p.name)}</strong>${identityBadge(p.chart,p.name)}<p>차트번호 ${esc(p.chart)} · 방문 ${state.visits.filter(v=>v.patientId===p.id).length}회</p></div><button class="btn soft" data-action="history-select" data-id="${esc(p.id)}">${context?'이 환자 선택':'이력 보기'}</button></div>`).join('')}</div>${query&&!matches.length?'<div class="notice">기존 기록을 찾지 못했습니다. 창을 닫고 차트번호와 이름을 모두 입력하여 새 환자로 등록할 수 있습니다.</div>':''}`,'history');}
function selectHistory(id){const p=state.patients.find(p=>p.id===id);if(!p)return;
 if(!historyContext){openModal(p.name+' · 치료 이력',`<div class="between"><p>차트번호 ${esc(p.chart)} · 기록은 방문별로 구분됩니다.</p><button class="btn small" data-action="edit-patient" data-id="${esc(p.id)}">${icon('edit')}환자 정보 수정</button></div>${effPatientTools(p.id)}${patientHistory(p)}`,'patient-history');return;}
 const v=state.visits.filter(v=>v.patientId===p.id&&v.dischargedAt).sort((a,b)=>b.admittedAt-a.admittedAt)[0];
 const ths=v?state.sessions.filter(t=>t.visitId===v.id&&t.status!=='removed'&&(t.startedAt!==null||C.checked(t))&&!t.parentId&&state.therapies.some(th=>th.id===t.therapyId&&th.active)):[];
 historyContext={...historyContext,patientId:p.id,visitId:v?.id,therapies:ths.map(t=>({therapyId:t.therapyId,seconds:t.plannedSec,trackingMode:C.trackingMode(t)}))};
 openModal('과거 치료를 불러올까요?',`<div class="history-hit"><div class="avatar">${icon('user')}</div><div><strong>${esc(p.name)}</strong>${identityBadge(p.chart,p.name)}<p>차트번호 ${esc(p.chart)}</p></div></div>${v?`<div class="notice">최근 종료 방문: ${esc(E.timestamp(v.admittedAt))}<br>치료 부위: ${esc(v.body||'미입력')}<br>${ths.map(t=>esc(t.label)+' '+(C.trackingMode(t)==='check'?'/ 체크':fmt(t.plannedSec*1000))).join(' · ')||'재사용할 치료 항목 없음'}</div>`:'<div class="notice">이 환자에게 완료된 이전 방문 기록이 없습니다.</div>'}<p>승인하면 치료 종류·기록 방식·타이머 설정·부위를 새 방문에 복사합니다. 시행 / 표시는 복사하지 않고 다시 미체크로 시작합니다. 과거 기록은 변경하지 않으며 타이머는 자동 시작하지 않습니다.</p><div class="modal-footer"><button class="btn" data-action="admit-existing" data-copy="false">환자만 등록</button><button class="btn primary" data-action="admit-existing" data-copy="true" ${!v?'disabled':''}>${icon('history')}이전 치료도 불러오기</button></div>`,'history-confirm');}
function showLegacyReport(){openModal('환자별 일일 치료 기록',`<div class="report-header between"><div class="flex"><input type="date" id="fullReportDate" value="${reportDate}" aria-label="조회 날짜"><span class="muted small" id="fullReportCount"></span></div><div class="report-export-buttons"><button class="btn" data-action="copy-report">${icon('copy')}구글 시트용 복사</button><button class="btn" data-action="copy-summary-line">한 줄 문장 복사</button><button class="btn green" data-action="xlsx">${icon('download')}Excel 저장</button></div></div><div class="report-view-selector"><label for="reportView">보기·표 복사 방식</label><select id="reportView"><option value="summary" ${reportMode==='summary'?'selected':''}>환자별 한 줄 요약 (기본)</option><option value="detail" ${reportMode==='detail'?'selected':''}>치료별 상세 기록</option></select></div><div class="notice">같은 환자의 같은 날짜 치료를 한 행에 묶습니다. <strong>괄호 안은 일시정지를 제외한 앱 진행시간</strong>이며 실제 장비 출력을 측정한 값은 아닙니다. 설정시간·중도종료·미시행·개별 메모는 상세 기록에 보존됩니다.<br>한국시간 치료 시작일 기준, 미시작은 등록일 기준입니다. 같은 이름이라도 차트/환자 ID가 다르면 합치지 않습니다. Excel은 <strong>환자별 요약 + 치료별 상세 + 안내</strong>를 함께 담습니다.</div>${exportPrivacyControls()}<div class="table-wrap report-full" id="fullReportTable"></div><p class="small">구글 시트용 표는 A1 셀에 붙여넣으세요. 문장 복사는 ‘차트번호 이름 : 치료(분), 치료(분) | 특이사항’ 형태입니다. 가림 모드에서는 메모가 제외됩니다.</p>`,'report',true);renderReport();}
async function copyText(data,label){const epoch=sessionEpoch;try{if(!navigator.clipboard?.writeText)throw new Error();await navigator.clipboard.writeText(data);if(epoch===sessionEpoch)toast(label);}catch{if(epoch!==sessionEpoch)return;openModal('표·문장 복사',`<p>자동 복사가 차단되었습니다. 아래 내용을 전체 선택하여 복사하세요.</p><textarea class="export-preview" id="tsvText" readonly>${esc(data)}</textarea><button class="btn primary full" data-action="select-tsv">전체 선택</button>`,'copy');$('#tsvText').select();}}
async function copyLegacyReport(){const summary=reportMode==='summary',rows=summary?S.records(state,reportDate,now(),{privacy:exportMasked()}):E.records(state,reportDate,now(),{privacy:exportMasked()});if(!rows.length){toast('선택일 기록이 없습니다.');return;}await copyText(summary?S.tsv(rows):E.tsv(rows),rows.length+(summary?'명':'건')+'을 복사했습니다. 구글 시트 A1에 붙여넣으세요.');}
async function copySummaryLine(){const data=S.lines(state,reportDate,now(),{privacy:exportMasked()});if(!data){toast('선택일 기록이 없습니다.');return;}await copyText(data,'환자별 한 줄 문장을 복사했습니다.');}
function exportLegacyXlsx(){if(!S.records(state,reportDate,now()).length){toast('선택일 기록이 없습니다.');return;}download(S.xlsx(state,reportDate,now(),{privacy:exportMasked()}),'환자별치료현황_'+reportDate+(exportMasked()?'_가림':'')+'.xlsx');toast('환자별 요약·치료별 상세를 함께 저장했습니다. '+(exportMasked()?'환자정보 가림 적용.':'원본 개인정보 포함: 안전하게 보관하세요.'));}
function showStorage(){
 const local=config.mode==='local';
 openModal('데이터 저장 · 기기 연결',`${config.mode==='local-secure'&&currentUser?.role==='owner'?'<button class="btn" data-action="storage-preview">저장공간 · 정리 미리보기</button>':''}<div class="notice ${config.mode==='cloud'?'':'amber'}"><strong>${local?'이 브라우저의 IndexedDB에 저장 중':config.mode==='shared-demo'?'데모 서버의 로컬 JSON 파일에 저장 중':config.mode==='local-secure'?'이 서버 PC의 암호화 파일에 저장 중':'Supabase 서버 데이터베이스에 저장 중'}</strong><br>${local?'이름·차트번호·이력·베드 배치가 현재 브라우저에만 저장됩니다. 다른 PC로 자동 공유되지 않습니다. 브라우저 데이터를 삭제하면 기록이 사라질 수 있습니다.':config.mode==='shared-demo'?'같은 데모 서버에 접속한 화면끼리 동기화됩니다. 로그인 없는 테스트 서버이므로 실제 환자정보를 입력하지 마세요.':'등록된 직원 계정만 접근합니다. 서버 데이터는 이 브라우저의 IndexedDB에 복사하지 않습니다. 로컬 서버 스냅샷은 같은 디스크에 있으며, 클라우드 백업 일정은 별도 설정입니다. 외부 백업을 보관하세요.'}</div><div class="backup-grid"><button class="btn" data-action="clinic">${icon('cross')}병원 정보 수정</button><button class="btn" data-action="alarm-settings">${icon('volume')}알람음 · 볼륨 설정</button></div>${safetyToolbar()}<h3>백업 · 내보내기</h3><div class="backup-grid"><button class="btn" data-action="encrypted-backup">${icon('lock')}암호화 전체 백업</button><button class="btn" data-action="backup">${icon('download')}일반 JSON 백업</button><button class="btn green" data-action="xlsx">${icon('sheet')}선택일 Excel 파일</button>${local||config.mode==='local-secure'&&canManageStaff()?'<button class="btn" data-action="import">'+icon('upload')+'백업 미리보기 · 복원</button>':''}${local?'<button class="btn" data-action="restore-snapshot">'+icon('history')+'자동 스냅샷 확인</button>':''}<button class="btn" data-action="health">${icon('shield')}저장 · 알람 점검</button><button class="btn" data-action="readiness">${icon('check')}운영 준비 점검</button></div><input type="file" id="backupFile" accept=".json,application/json" hidden><p class="small">일반 JSON과 Excel은 암호화되지 않습니다. 암호화 전체 백업은 별도 비밀번호로 보호됩니다. 모든 파일을 병원 보관 정책에 따라 안전하게 보관하세요. Excel 내보내기는 전체 데이터 백업을 대신하지 않습니다.</p><div class="notice"><strong>두 컴퓨터 + 휴대폰으로 사용하는 방법</strong><br>PC 두 대는 암호화 로컬 서버의 HTTPS 설정 또는 Supabase 클라우드 배포 후 같은 서버 주소에 로그인합니다. 휴대폰 잠금화면 푸시는 휴대폰 알림 설정에서 서버 활성화 및 기기 등록이 필요합니다. 현재 파일 자체가 자동 연결되는 것은 아닙니다.</div><div class="backup-grid"><button class="btn soft" data-action="mobile">${icon('phone')}휴대폰 알림 설정</button><button class="btn" data-action="test-alarm">${icon('bell')}5초 알람 테스트</button><button class="btn" data-action="wake-lock">${icon('sun')}화면 켜두기 ${wakeLock?'해제':'요청'}</button>${authenticatedMode()?'<button class="btn" data-action="logout">'+icon('logout')+'로그아웃</button>':''}</div>${local?'<div class="panel-divider"></div><button class="btn danger full" data-action="reset-demo">'+icon('trash')+'예시 기록 비우고 빈 현황판으로 시작</button>':''}<p class="small">이 앱은 의료기기를 제어하거나 실제 치료 출력을 측정하지 않습니다. 운영 전 기관의 보안·보관·복구 정책과 알람 동작을 검증하세요.</p>`,'storage');
}
function clearSessionView(){clearTimeout(reportJob189);reportJob189=0;cardMarkup189.clear();window.RFSpeed189?.reset();window.RFRecovery188?.clear();busy=false;dockCallForm?.abort?.abort();dockCallForm?.remove();dockCallForm=null;dismissFlowChoice();deskCallRetry=null;closeStaffChatSession();work19Clear();clearRefinementSession();effInline=null;effParking=null;effDiff=null;effTimes=null;workflowStatus=null;workflowPollAt=0;mobileTaskEpoch++;$('#mobileAutomationBanner')?.remove();
 flowAIRequest++;flowAIDraft=null;flowVoice?.abort();flowVoice=null;$('#flowQuick')?.remove();
 if(typeof frontdeskReset==='function')frontdeskReset();
 clientDirty=false;statsRendered=null;updateStatus=null;maintenanceStatus={active:false};renderMaintenance();
 clearWorkflowDrafts();clearAppointmentDraft();
 discardAppearancePreview();
 desktopManager.clear();clearTimeout(desktopTestTimeout);cancelDrag();
 queueCallVoiceEnabled=false;if(typeof stopCallAudio==='function')stopCallAudio();queueCallDesktopEnabled=false;window.speechSynthesis?.cancel();clearQueueCallNotices();batchPreview=null;queueCallSeen.clear();staffMessageHistory.length=0;lastConfirmedWrite=0;inboxRows=[];inboxCursor=null;inboxPollAt=0;document.querySelector('#inboxUnread')?.remove();$('#safetyBackupBadge')?.remove();safetyBackupAt=0;document.querySelectorAll('.staff-message-popup').forEach(el=>el.remove());sessionEpoch++;resetTranslation();identityState=null;identityEntries=[];identityCache.clear();hubTab='today';hubFilter='incoming';hubPage=0;$$('.hub-request-count').forEach(x=>x.remove());presenceRows=[];presenceLastOK=0;clearPresenceEdit();batchPreview=null;currentUser=null;revealedPatientId=null;revealUntil=0;historyContext=null;backupCandidate=null;encryptedCandidate=null;diagnostics=null;exportOriginal=false;
 window.RF186?.stop();eventSource?.close();eventSource=null;state=C.createState();selected=state.beds[0]?.id;online=false;lastSync=0;serverOffset=0;alarmSeen=new Set();alarmViewAll=false;testAlarmPending=false;clearTimeout(testAlarmTimeout);alarmPlayer.setPending(false);
 if($('#alarmModal').open)$('#alarmModal').close();$('#alarmBody').replaceChildren();$('#detailPanel').replaceChildren();$('#toasts').replaceChildren();closePanel();render();renderPanel(true);
}
function showLogin(){if(modalKind==='login')return;openModal('병원 직원 로그인',`<form id="loginForm" class="login-card"><div class="notice">${config.mode==='local-secure'?'서버 실행 시 만든 아이디와 비밀번호를 입력하세요. 직원 계정은 계정 추가 실행 파일에서 생성합니다.':'서버에 등록된 직원 계정으로 로그인하세요. 권한 부여는 병원 관리자가 수행합니다.'}</div><div class="field"><label>${config.mode==='local-secure'?'로그인 아이디':'이메일'}</label><input type="${config.mode==='local-secure'?'text':'email'}" name="email" required autocomplete="username"></div><div class="field"><label>비밀번호</label><input type="password" name="password" required autocomplete="current-password"></div><button class="btn primary full" type="submit">${icon('lock')}로그인</button></form>`,'login');}
function showMobile(){
 if(config.mode==='local-secure'){showLocalMobile();return;}
 const secure=window.isSecureContext&&location.protocol!=='file:',supported='serviceWorker'in navigator&&'PushManager'in window&&'Notification'in window;
 openModal('휴대폰 종료 알림',`<div class="notice ${config.mode==='cloud'?'':'amber'}"><strong>${config.mode!=='cloud'?'현재 저장 방식에는 휴대폰 원격 푸시가 연결되어 있지 않습니다.':config.pushEnabled?'서버 푸시 설정이 준비되어 있습니다.':'서버 VAPID 키 설정이 필요합니다.'}</strong><br>휴대폰 푸시는 서버 배포·로그인·이 기기의 알림 권한이 모두 필요합니다.</div><p><strong>아이폰:</strong> Safari에서 병원 웹 주소를 열고 공유 메뉴 → 홈 화면에 추가 → 추가된 앱 실행 → 아래의 알림 등록을 누르세요. iOS 16.4 이상을 기준으로 합니다.</p><p><strong>안드로이드:</strong> 지원 브라우저로 동일한 주소에 로그인하고 알림 등록을 누르세요. 기기의 알림·절전·방해금지 설정도 확인하세요.</p><div class="notice">잠금화면에는 <strong>베드 번호와 치료 이름</strong>만 표시합니다. 환자 이름·차트번호·치료 부위는 푸시 본문에 넣지 않습니다. 전송 지연이나 누락에 대비하여 치료실 PC의 알림을 기본으로 사용하세요.</div><div class="backup-grid"><button class="btn primary" data-action="subscribe-push" ${!(config.mode==='cloud'&&config.pushEnabled&&secure&&supported)?'disabled':''}>${icon('bell')}이 휴대폰에 알림 등록</button><button class="btn" data-action="unsubscribe-push" ${!(config.mode==='cloud'&&secure&&supported)?'disabled':''}>${icon('mute')}이 기기 알림 해제</button></div><p class="small">현재 환경: ${secure?'보안 연결':'HTTPS 또는 localhost 필요'} · ${supported?'웹 푸시 API 확인됨':'웹 푸시 API 사용 불가'}<br>웹페이지를 닫아도 서버가 실행 중이어야 종료를 감지하고 알림을 보냅니다. 무음·집중 모드에서는 소리가 나지 않을 수 있습니다.</p>`,'mobile');
}
function base64Bytes(s){const x=atob(s.replace(/-/g,'+').replace(/_/g,'/'));return Uint8Array.from(x,c=>c.charCodeAt(0));}
async function subscribePush(){if(config.mode==='local-secure')return subscribeLocalMobile();if(config.mode!=='cloud'||!config.pushEnabled)throw new Error('서버 푸시 설정이 필요합니다.');const perm=await Notification.requestPermission();if(perm!=='granted')throw new Error('알림 권한이 허용되지 않았습니다. 기기 설정을 확인하세요.');const registration=await navigator.serviceWorker.register('./sw.js');await navigator.serviceWorker.ready;let sub=await registration.pushManager.getSubscription();if(!sub)sub=await registration.pushManager.subscribe({userVisibleOnly:true,applicationServerKey:base64Bytes(config.vapidPublicKey)});await api('/api/push/subscribe',{method:'POST',body:JSON.stringify({subscription:sub.toJSON(),routing:{scope:workPrefs.scope,includeUnassigned:workPrefs.includeUnassigned}})});toast('이 기기의 알림 구독을 서버에 등록했습니다. 실제 종료 알림을 테스트하세요.');}
async function unsubscribePush(){const r=await navigator.serviceWorker.getRegistration();const sub=await r?.pushManager.getSubscription();if(sub){await api('/api/push/unsubscribe',{method:'POST',body:JSON.stringify({endpoint:sub.endpoint})});await sub.unsubscribe();}toast('이 기기의 알림 구독을 해제했습니다.');if(config.mode==='local-secure')await showLocalMobile();}
function renderSoundButton(){
 const muted=!soundEnabled||alarmPrefs.volume===0;
 $('#soundButton').innerHTML=icon(muted?'mute':'volume')+`<span class="label">${!soundEnabled?'소리 켜기':alarmPrefs.volume===0?'볼륨 0 · 무음':'소리 '+alarmPrefs.volume+'%'}</span>`;
 $('#soundButton').title=soundEnabled?'알람 소리 끄기':'알람 소리 켜기';$('#soundButton').setAttribute('aria-label',soundEnabled?'알람 소리 끄기':'알람 소리 켜기');
}
function persistAlarmPrefs(){try{deviceStorage.setItem('pt-board-alarm-v12',JSON.stringify(alarmPrefs));}catch{toast('이 환경에서는 알람 설정을 영구 저장하지 못합니다.',true);}alarmPlayer.configure(alarmPrefs);renderSoundButton();syncAlarm();}
async function unlockAudio(){await alarmPlayer.unlock();soundEnabled=alarmPlayer.enabled;alarmPlayer.configure(alarmPrefs);renderSoundButton();syncAlarm();}
async function enableSound(){if(soundEnabled){alarmPlayer.mute();soundEnabled=false;renderSoundButton();toast('이 PC의 소리만 껐습니다. 종료 확인되지 않은 알림은 그대로 남습니다.');syncAlarm();return;}await unlockAudio();alarmPlayer.preview();toast('이 PC의 알람 소리를 켰습니다. 미확인 알림은 확인할 때까지 반복됩니다.');}
function syncAlarm(){if(typeof work19Away!=='undefined'&&work19Away){alarmPlayer.setPending(false);return;}if(nextReceptionMode||(typeof frontdeskMode!=='undefined'&&frontdeskMode)){alarmPlayer.setPending(false);return;}const pending=nativeTreatmentSoundPending(relevantAlerts())||testAlarmPending;alarmPlayer.setPending(pending);
 renderDesktopButton();
 const hint=$('#alarmSoundNotice');if(hint)hint.textContent=!relevantAlerts().length&&!testAlarmPending?'이 기기의 수신 범위 밖 알림을 수동 조회 중입니다. 전체 미확인 알림은 여기서 확인할 수 있습니다.':!soundEnabled?'이 PC의 소리가 꺼져 있습니다. 소리 켜기로 알람을 활성화하세요.':alarmPrefs.volume===0?'볼륨이 0%입니다. 팝업만 표시되고 소리는 나지 않습니다.':alarmPlayer.context?.state!=='running'?'브라우저가 오디오를 중단했습니다. 알람 설정의 미리듣기로 다시 활성화하세요.':'확인할 때까지 반복 재생 중 · 창을 접어도 소리는 멈추지 않습니다.';
}
function showAlarmSettings(){openModal('종료 알람 · 호출 음량',`<div class="settings-heading"><span class="settings-icon">${icon('volume')}</span><div><strong>치료 종료 알람 소리</strong><p>치료 종료 시 울릴 알람음을 선택합니다. 환자 음성 호출의 음량은 아래에서 별도로 조절합니다.</p></div></div>${customAudioControls()}<div class="sound-options">${PTAlarm.SOUNDS.map((x,i)=>`<button class="sound-option ${alarmPrefs.sound===x.id?'active':''}" data-action="choose-sound" data-id="${x.id}" aria-pressed="${alarmPrefs.sound===x.id}"><span class="sound-number">0${i+1}</span><span class="grow"><strong>${x.name}</strong><small>${x.description}</small></span>${icon('check')}</button>`).join('')}</div><div class="notice amber">처음에는 낮은 음량에서 미리듣고 올리세요. 몇 미터까지 들리는지는 스피커·운영체제 음량·주변 소음에 따라 다릅니다. 앱이 PC 최대 출력보다 크게 만들 수는 없습니다.</div><div class="volume-box"><div class="between"><label for="alarmVolume">치료 종료 알람 음량</label><output id="alarmVolumeValue">${alarmPrefs.volume}%</output></div><input id="alarmVolume" type="range" min="0" max="100" step="1" value="${alarmPrefs.volume}" aria-label="알람 볼륨"><div class="between muted small"><span>무음</span><span>최대</span></div></div>${callVolumeControls()}<div class="repeat-card">${icon('bell')}<div><strong>확인 버튼을 누를 때까지 반복</strong><p>기본음은 약 4초 주기로, 업로드 파일은 파일 길이와 1초 간격으로 반복됩니다. X나 Esc로 창을 접어도 종료 확인으로 처리하지 않습니다.</p></div><span class="pill green">항상 적용</span></div><div class="backup-grid"><button class="btn soft" data-action="preview-sound">${icon('play')}선택한 소리 미리듣기</button><button class="btn primary" data-action="test-alarm">${icon('bell')}5초 후 반복 알람 테스트</button></div><button class="btn full soft" data-action="desktop-settings">${icon('bell')}바탕화면 팝업 설정 · 다른 창에서도 알림</button><p class="small">소리 종류와 볼륨은 변경 즉시 이 브라우저에 저장됩니다. 처음 열거나 브라우저가 재생을 막으면 소리 켜기를 누르세요. 이 설정으로 휴대폰 잠금화면 푸시의 소리·볼륨을 제어할 수는 없습니다.</p><div class="modal-footer"><button class="btn" data-action="close-modal">설정 닫기</button></div>`,'alarm-settings');}
function careNext(a){
 const bed=state.beds.find(b=>b.visitId===a.visitId);
 if(!bed||!userCan('edit')||largeView||work19Away)return '';
 const rows=state.sessions.filter(t=>t.visitId===a.visitId);
 if(rows.some(t=>['running','paused'].includes(t.status)))return '';
 const next=rows.find(t=>t.status==='ready'&&C.trackingMode(t)==='timer');
 if(!next)return '';
 return `<div class="careNext">다음 예정 · ${esc(next.label)} <button type="button" class="btn small" data-action="care-next" data-id="${esc(bed.id)}" data-visit="${esc(bed.visitId)}" data-session="${esc(next.id)}" data-revision="${state.revision}" data-alert="${esc(a.id)}">확인 후 시작</button><button type="button" class="btn small" data-action="care-choose" data-id="${esc(bed.id)}" data-visit="${esc(bed.visitId)}" data-alert="${esc(a.id)}">다른 치료</button></div>`;
}
async function careNextAction(el,start){
 const d=el.dataset,b=state.beds.find(x=>x.id===d.id&&x.visitId===d.visit);
 const alert=state.alerts.find(x=>x.id===d.alert&&!x.ackAt&&x.visitId===d.visit);
 if(!b||!alert||!userCan('edit')||busy||work19Away||clientDirty)throw Error('환자와 알림 상태를 다시 확인하세요.');
 if(start){
  const t=state.sessions.find(x=>x.visitId===b.visitId&&x.id===d.session&&x.status==='ready'&&C.trackingMode(x)==='timer');
  if(!t||state.revision!==Number(d.revision)||state.sessions.some(x=>x.visitId===d.visit&&['running','paused'].includes(x.status))){renderAlarm();throw Error('치료 상태가 바뀌었습니다. 다시 확인하세요.')}
  if(!confirm(bedTitle(b)+' · '+displayName(state.patients.find(x=>x.id===b.patientId)?.name||'')+'\n'+t.label+' 시작을 확인하세요. 기존 종료 알림은 따로 읽음 처리합니다.'))return;
  await dispatch({type:'START',sessionId:t.id,visitId:b.visitId,expectedRevision:Number(d.revision)});
  renderAlarm();return;
 }
 if(!confirm('이 종료 알림을 읽음으로 표시하고 해당 베드로 이동할까요?'))return;
 await dispatch({type:'ACK',alertId:alert.id,expectedRevision:state.revision});
 renderAlarm();if(!shownAlerts().length&&!testAlarmPending)$('#alarmModal').close();
 if(state.beds.some(x=>x.id===d.id&&x.visitId===d.visit)){selectBed(b.id);jumpBedStatus(b.id)}
}

function renderAlarm(){const pending=shownAlerts();
 const test=testAlarmPending?`<div class="alert-modal-card"><div class="bell-circle">${icon('bell')}</div><div class="grow"><h3>반복 알람 테스트</h3><p>테스트 확인을 누를 때까지 소리가 반복됩니다.<br>실제 환자 치료 기록에는 저장하지 않습니다.</p></div></div><div class="alert-card-actions"><button class="btn primary" data-action="ack-test">${icon('check')}테스트 확인</button></div>`:'';
 const cards=pending.map(a=>{
  const visit=state.visits.find(v=>v.id===a.visitId);
  const message=window.PTCallReply.treatment({bedLabel:C.alertBedLabel(state,a),name:visit?.name||'',therapy:a.therapy},workPrefs.privacy);
  return `<article class="call-notice treatment-notice"><header class="call-notice-header"><strong>치료 종료 알림</strong><time>${esc(time(a.at))}</time></header><p class="call-notice-message">${esc(message)}</p>${careNext(a)}<div class="call-reply-footer"><button class="btn" data-action="extend" data-id="${esc(a.sessionId)}">시간 연장</button><button class="btn primary" data-action="ack" data-id="${esc(a.id)}">읽음 표시</button></div></article>`;
 }).join('');
 $('#alarmBody').innerHTML=(pending.length||testAlarmPending?`<div class="notice">${alarmViewAll?'전체 미확인 알림 (담당자와 무관하게 수동 조회)':'이 기기의 수신 범위에 해당하는 알림'} · ${pending.length}건</div><div class="notice amber" id="alarmSoundNotice"></div><div class="alert-card-actions"><button class="btn small" data-action="alarm-settings-from-alert">${icon('volume')}알람음 · 볼륨</button>${!soundEnabled?'<button class="btn small primary" data-action="sound">소리 켜기</button>':''}</div>`:'')+test+cards+(pending.length>1?'<div class="modal-footer"><button class="btn" data-action="ack-all">표시된 종료 알림 확인</button></div>':'')||'<div class="no-data">확인할 종료 알림이 없습니다.</div>';
 syncAlarm();
}
let confirmingFlowAlerts=false;
async function confirmFlowAlerts(all){
 if(confirmingFlowAlerts)return;
 if(!userCan('edit'))throw Error('종료 알림 확인 권한이 필요합니다.');
 if(clientDirty)throw Error('작성 중인 내용을 먼저 저장하세요.');
 const ids=(all?state.alerts.filter(a=>!a.ackAt):shownAlerts()).map(a=>a.id);
 if(!ids.length)return;
 if(!confirm((all?'모든 구역의 미확인 종료 알림 ':'현재 표시된 종료 알림 ')+ids.length+'건을 확인 처리할까요?'))return;
 confirmingFlowAlerts=true;
 let completed=0;
 try{
  for(let i=0;i<ids.length;i+=500){
   await dispatch({type:'ACK_MANY',alertIds:ids.slice(i,i+500)},{quiet:true});
   completed+=Math.min(500,ids.length-i);
  }
  toast('종료 알림 '+completed+'건을 확인했습니다.');
 }catch(error){
  if(completed)throw Error(completed+'건까지 확인했습니다. 최신 목록에서 남은 알림을 확인하세요. '+error.message);
  throw error;
 }finally{
  confirmingFlowAlerts=false;
  if($('#alarmModal').open){if(!shownAlerts().length&&!testAlarmPending)$('#alarmModal').close();else renderAlarm();}
  syncAlarm();
 }
}
function processAlerts(){if(work19Away){syncAlarm();work19AwayPaint();return;}if(nextReceptionMode||(typeof frontdeskMode!=='undefined'&&frontdeskMode))return;desktopManager.sync(authenticatedMode()&&!currentUser?[]:relevantAlerts());renderDesktopButton();const pending=relevantAlerts(),fresh=pending.filter(a=>!alarmSeen.has(a.id));
 if(!pending.length&&!testAlarmPending){syncAlarm();if($('#alarmModal').open){if(alarmViewAll&&state.alerts.some(a=>!a.ackAt))renderAlarm();else $('#alarmModal').close();}return;}
 if(fresh.length){fresh.forEach(a=>alarmSeen.add(a.id));alarmDismissed=false;if(!$('#alarmModal').open)alarmViewAll=false;renderAlarm();if(!$('#alarmModal').open)$('#alarmModal').showModal();}
 else if($('#alarmModal').open)renderAlarm();syncAlarm();
}
function editPatient(id){const p=state.patients.find(p=>p.id===id);if(!p)return;
 openModal('환자 정보 수정',`<div class="settings-heading"><span class="settings-icon">${icon('user')}</span><div><strong>${esc(p.name)}</strong>${identityBadge(p.chart,p.name)}<p>차트번호 ${esc(p.chart)} · 방문 ${state.visits.filter(v=>v.patientId===id).length}회</p></div></div><form id="editPatientForm" data-id="${esc(id)}" data-chart="${esc(p.chart)}" data-name="${esc(p.name)}"><div class="form-two"><div class="field"><label for="editChart">차트번호</label><input id="editChart" name="chart" required maxlength="40" value="${esc(p.chart)}" autocomplete="off"></div><div class="field"><label for="editName">환자 이름</label><input id="editName" name="name" required maxlength="50" value="${esc(p.name)}" autocomplete="off"></div></div><div class="field"><label for="patientEditReason">수정 사유 (필수)</label><input id="patientEditReason" name="reason" required maxlength="200" placeholder="예: 차트번호 오기입 정정"></div><div class="notice">동일한 환자의 정보 정정에만 사용하세요. 다른 환자로 교체하는 기능이 아닙니다.<br>이력은 동일한 환자 ID로 연결되고 표시 이름·차트번호는 함께 정정됩니다. 최초 입력값과 수정 전·후 내용, 사유를 별도로 보존합니다. 치료 시간이나 진행 상태는 바뀌지 않습니다.</div><button type="submit" class="btn primary full">${icon('check')}환자 정보 수정 저장</button></form>${p.identityChanges?.length?`<details class="change-log"><summary>환자 정보 수정 이력 ${p.identityChanges.length}건</summary>${p.identityChanges.slice().reverse().map(c=>`<div class="change-entry"><strong>${esc(E.timestamp(c.at))}</strong><p>${esc(c.before.name)} (#${esc(c.before.chart)}) → ${esc(c.after.name)} (#${esc(c.after.chart)})</p><p>${esc(c.reason)} · ${esc(c.actor)}</p></div>`).join('')}</details>`:''}`,'edit-patient');
}
function showClinicLegacy(){const c=state.settings;openModal('병원 정보 설정',`<div class="settings-heading"><span class="settings-icon">${icon('cross')}</span><div><strong>우리 병원에 맞게 설정</strong><p>병원명과 치료실 이름, 현황판 제목을 변경합니다.</p></div></div><form id="clinicForm" data-version="${c.updatedAt||0}"><div class="form-two"><div class="field"><label for="clinicInput">병원 이름</label><input id="clinicInput" name="name" value="${esc(c.clinicName)}" required maxlength="80"></div><div class="field"><label for="departmentInput">치료실 · 부서명</label><input id="departmentInput" name="department" value="${esc(c.department||'물리치료실')}" required maxlength="40"></div></div><div class="field"><label for="boardTitleInput">현황판 제목</label><input id="boardTitleInput" name="boardTitle" value="${esc(visibleBoardTitle(c.boardTitle))}" required maxlength="60"></div><div class="field"><label for="clinicPhone">연락처 (선택)</label><input id="clinicPhone" name="phone" value="${esc(c.phone)}" maxlength="40"></div><div class="field"><label for="clinicAddress">주소 (선택)</label><input id="clinicAddress" name="address" value="${esc(c.address)}" maxlength="180"></div><div class="field"><label for="clinicNote">운영 메모 (선택)</label><textarea id="clinicNote" name="clinicNote" maxlength="300">${esc(c.clinicNote)}</textarea></div><div class="notice amber">병원 정보 변경은 이름표를 바꾸는 기능입니다. 기존 환자 기록을 삭제하거나 다른 병원의 데이터를 분리하지 않습니다. 다른 병원은 별도 저장 환경으로 시작하세요. 서버 모드에서는 관리자만 변경할 수 있습니다.</div><button type="submit" class="btn primary full">${icon('check')}병원 정보 저장</button></form>`,'clinic');}
async function snapshots(){if(!db)return;const list=await new Promise((res,rej)=>{const r=db.transaction('snapshots').objectStore('snapshots').getAllKeys();r.onsuccess=()=>res(r.result);r.onerror=()=>rej(r.error);});openModal('자동 스냅샷',`<p>시간별 첫 변경 전 상태와 날짜 변경 전 상태를 보관합니다. 시간별 스냅샷은 최근 48개를 유지합니다. 복원·초기화 직전 상태도 별도로 보관합니다. 스냅샷은 같은 브라우저 저장소에 있으므로 외부 백업을 대신하지 않습니다.</p>${list.reverse().map(key=>`<div class="history-hit"><div class="grow small">${esc(key)}</div><button class="btn" data-action="snapshot-download" data-key="${esc(key)}">JSON 저장</button></div>`).join('')||'<div class="notice">아직 생성된 자동 스냅샷이 없습니다.</div>'}`,'snapshots');}
/*__FRONTDESK_UI__*/
/*__WORK_NAV_UI__*/
/*__SHORTCUT_UI__*/
/*__WORK_NEXT_UI__*/
/*__FLOW_UI__*/
/*__OPS_UI__*/
/*__FIT_EIGHT_UI__*/
/*__REFERENCE_BED_UI__*/
if(typeof flowWaitPresentation==='function'){
 const original191=flowWaitPresentation;
 flowWaitPresentation=(q,at=now(),limit)=>original191({...q,createdAt:at-C.waited191(q,at)},at,limit);
}
/*__OVERVIEW_ACTIONS__*/
/*__CUSTOM_UI__*/
/*__SAFETY_UI__*/
/*__CHECK_UI__*/
/*__REPORT_UI__*/
/*__APPEARANCE_UI__*/
/*__V16_UI__*/
/*__APPOINTMENT_UI__*/
/* Fix34 controls share the existing authenticated workspace and revision checks. */
const fix34Button=(action,label,id='')=>`<button type="button" class="btn small" data-action="fix34-${action}" data-id="${esc(id)}">${label}</button>`;
const fix34Simple=()=>deviceStorage.getItem('refoum-finish-simple')==='yes';
function fix34Form(title,kind,body,data=''){
 openModal(title,`<form id="fix34Form" data-kind="${kind}" ${data}>${body}<div class="modal-footer"><button type="button" class="btn" data-action="close-modal">닫기</button>${kind==='call-settings'?'<button class="btn primary" type="submit">시험 호출 보내기</button>':'<button class="btn primary" type="submit">확인</button>'}</div></form>`,'fix34-'+kind,true);
}
function fix34ScheduleLinks(){
 return fix34Button('free','빈 시간 찾기')+(userCan('edit')?fix34Button('repeat','반복 예약'):'')+fix34Button('saturday','토요일 치료 시간');
}
function fix34ScheduleRows(){return state.appointments.filter(a=>a.status!=='cancelled'&&a.time);}
function fix34SlotTaken(date,time,staff='',minutes=10,chart=''){
 return fix34ScheduleRows().some(a=>C.appointmentOverlap({date,time,bookingStaffId:staff,plannedMinutes:minutes,chart},a));
}
function fix34StaffOptions(chosen=''){
 return '<option value="">전체 시간표</option>'+state.staff.filter(s=>s.active).map(s=>`<option value="${esc(s.id)}" ${s.id===chosen?'selected':''}>${esc(s.name)}</option>`).join('');
}
function fix34Saturdays(date){
 const d=new Date(date+'T00:00:00Z');
 d.setUTCDate(d.getUTCDate()+(6-d.getUTCDay()+7)%7);
 return d.toISOString().slice(0,10);
}
function fix34ShowSaturday(date=fix34Saturdays(appointmentViewDate)){
 const rows=fix34ScheduleRows().filter(a=>a.date===date&&/도수|충격파|eswt/i.test(a.therapy||''));
 const minutes=rows.reduce((sum,a)=>sum+(a.plannedMinutes||0),0);
 const missing=rows.filter(a=>!a.plannedMinutes).length;
 const threshold=Number(deviceStorage.getItem('refoum-saturday-limit')||250);
 const groups=[['도수',a=>/도수/.test(a.therapy)],['체외충격파',a=>!/도수/.test(a.therapy)&&/충격파|eswt/i.test(a.therapy)]];
 fix34Form('토요일 도수·체외충격파 예약 시간','saturday',`<label>조회할 토요일 <input name="date" type="date" required value="${esc(date)}"></label>
 <p><strong>현재 ${minutes}분</strong> · ${minutes<threshold?'기준까지 '+(threshold-minutes)+'분':'기준 도달'} · 시간 미입력 ${missing}건</p>
 <p>${groups.map(([label,test])=>label+' '+rows.filter(test).reduce((sum,a)=>sum+(a.plannedMinutes||0),0)+'분').join(' · ')}</p>
 <label>이 PC의 판단 기준 (분) <input name="limit" type="number" min="1" max="2880" value="${threshold}" required></label>
 <div class="fix34-list">${rows.map(a=>`<p>${esc(a.time)} · ${esc(displayName(a.name))} · ${esc(a.therapy)} · ${a.plannedMinutes?a.plannedMinutes+'분':'시간 미입력'} ${userCan('edit')?fix34Button('minutes','시간 입력',a.id):''}</p>`).join('')||'<p>해당하는 예약이 없습니다.</p>'}</div>`);
}
function fix34ShowFree(){
 const h=calendarHours();
 fix34Form('예약표에서 빈 시간 찾기','free',`<p>현재 시간표에 저장된 예약 전체를 기준으로 찾습니다. 담당자가 기록되지 않은 예약도 포함합니다.</p>
 <label>날짜 <input type="date" name="date" value="${esc(appointmentViewDate)}" required></label>
 <label>시작 <input name="start" type="time" value="${calendarClock(h.start)}" required></label>
 <label>끝 <input name="end" type="time" value="${calendarClock(h.end)}" required></label>
 <label>담당자 <select name="staff">${fix34StaffOptions()}</select></label><label>필요한 시간 (분) <input name="length" type="number" min="10" max="180" value="30" required></label>`);
}
function fix34ShowRepeat(){
 const fields=[['date','첫 날짜','date',appointmentViewDate],['time','시간','time','10:00'],['chart','차트번호','text',''],['name','환자명','text',''],['therapy','치료','text','']];
 fix34Form('매주 반복 예약','repeat',fields.map(([k,label,type,v])=>`<label>${label}<input type="${type}" name="${k}" maxlength="${k==='chart'?40:k==='name'?50:120}" value="${esc(v)}" ${k==='therapy'?'':'required'}></label>`).join('')+`<label>담당자 <select name="staff">${fix34StaffOptions()}</select></label><label>예정 시간 (분) <input name="minutes" type="number" min="1" max="480" value="30" required></label><label>횟수 <input type="number" name="count" min="2" max="30" value="4" required></label>`);
}
function fix34RepeatPreview(d){
 const days=Array.from({length:Number(d.count)},(_,i)=>new Date(Date.parse(d.date+'T00:00:00Z')+i*7*86400000).toISOString().slice(0,10));
 fix34Form('날짜별 반복 예약 확인','repeat-save',`<p>${esc(d.name)} · ${esc(d.therapy)} · 휴진일은 병원 일정을 확인해 제외하세요.</p>
 <div class="fix34-list">${days.map(date=>`<div class="fix34-repeat"><label><input name="include" type="checkbox" ${fix34SlotTaken(date,d.time,d.staff,Number(d.minutes),d.chart)?'':'checked'}> 저장</label>
 <input type="date" name="repeatDate" value="${date}" required><input type="time" name="repeatTime" value="${esc(d.time)}" required>
 ${fix34SlotTaken(date,d.time,d.staff,Number(d.minutes),d.chart)?'<small>기존 예약 있음</small>':''}</div>`).join('')}</div>`,
 `data-chart="${esc(d.chart)}" data-name="${esc(d.name)}" data-therapy="${esc(d.therapy)}" data-staff="${esc(d.staff)}" data-minutes="${esc(d.minutes)}" data-revision="${state.revision}"`);
}
function fix34Swap(first,second){
 const a=appointmentFromId(first),b=appointmentFromId(second);
 if(a.id===b.id)return;
 if(!userCan('edit')||a.status!=='scheduled'||b.status!=='scheduled'||!a.time||!b.time)throw Error('미접수 예약 두 건을 선택하세요.');
 fix34Form('두 예약 시간 맞교환','swap',`<p>${esc(displayName(a.name))} · ${esc(a.date+' '+a.time)} → <strong>${esc(b.date+' '+b.time)}</strong></p>
 <p>${esc(displayName(b.name))} · ${esc(b.date+' '+b.time)} → <strong>${esc(a.date+' '+a.time)}</strong></p>`,
 `data-first="${esc(a.id)}" data-second="${esc(b.id)}" data-revision="${state.revision}"`);
}
function fix34JournalButton(edit){
 return canManageStaff()?fix34Button('purge-list','시행 기록 완전 삭제',edit.key):'';
}
function fix34PurgeList(){
 if(!canManageStaff()||!registerEditor)throw Error('관리자 권한과 일지 행이 필요합니다.');
 const ids=new Set(registerEditor.base.visits.map(v=>v.id));
 const rows=state.sessions.filter(t=>ids.has(t.visitId)&&(t.status==='completed'||t.status==='stopped'&&t.startedAt));
 openModal('완전 삭제할 시행 기록',`<p>삭제한 항목은 운영 기록·일지·통계에서 제거됩니다.</p>
 <div class="fix34-list">${rows.map(t=>`<p>${esc(t.label)} · ${esc(t.treatmentBody??t.body??'')} · ${esc(E.timestamp(t.manualCompletedAt||t.startedAt||t.endedAt||t.createdAt))} ${fix34Button('purge','대상 확인',t.id)}</p>`).join('')||'<p>시행한 치료가 없습니다.</p>'}</div>`,'fix34-purge-list',true);
}
function fix34Purge(id){
 const t=state.sessions.find(x=>x.id===id),v=t&&state.visits.find(x=>x.id===t.visitId);
 if(!canManageStaff()||!v)throw Error('삭제할 시행 기록을 다시 확인하세요.');
 fix34Form('시행 기록 완전 삭제','purge',`<p><strong>${esc(displayName(v.name))} · ${esc(t.label)}</strong> · ${esc(C.day(v.admittedAt))}</p>
 <p>이 치료의 시행 기록과 해당 방문을 포함한 일지 행의 치료·시각·상태 정정값이 제거됩니다. 다른 치료 원본은 유지됩니다.</p>
 <label>차트번호 다시 입력 <input name="chart" required autocomplete="off"></label>
 <label><input name="confirm" type="checkbox" required> 선택한 치료와 시행 기록을 영구 삭제합니다.</label>`,
 `data-id="${esc(t.id)}" data-visit="${esc(v.id)}" data-patient="${esc(v.patientId)}" data-revision="${state.revision}"`);
}
function fix34TreatmentBody(t){
 const body=t.treatmentBody;
 return `<span class="fix34-body">${body?esc(body):''}${userCan('edit')?fix34Button('body',body?'부위 수정':'부위',t.id):''}</span>`;
}
function fix34WaitReason(q){
 return `${q.waitReason?`<small class="fix34-wait">${esc(q.waitReason)}</small>`:''}${userCan('edit')?fix34Button('reason','대기 사유',q.id):''}`;
}
function fix34DelayLabel(){
 const minutes=Math.ceil(((state.settings.physioDelayUntil||0)-now())/60000);
 return minutes>0?'물리치료 약 '+minutes+'분 지연':'';
}
function fix34BoardTools(){
 return `<div class="fix34-board-tools">${userCan('edit')&&!frontdeskMode&&!manualWorkMode?fix34Button('clean','베드 정리 완료')+fix34Button('delay','지연 안내') :''}
  ${fix34Button('turnover','베드 정리·공석 시간')} ${fix34Button('training',IS_TRAINING?'가상 환자 대기 등록·호출':'아르바이트 실습')} <strong id="fix34DelayLabel">${esc(fix34DelayLabel())}</strong></div>`;
}
function fix34DeskVisits(){
 const rows=(state.deskVisits||[]).filter(x=>!x.completedAt||C.day(x.completedAt)===C.day(now()));
 openModal('치료 없는 방문',`<div class="fix34-list">${rows.map(row=>`<p>${esc(displayName(state.patients.find(p=>p.id===row.patientId)?.name||'환자'))} · ${esc(row.purpose)} · ${row.completedAt?'완료':userCan('edit')?fix34Button('desk-done','처리 완료',row.id):'처리 중'}</p>`).join('')||'<p>등록된 방문이 없습니다.</p>'}</div>${userCan('edit')?fix34Button('desk-new','새 방문 등록'):''}`,'fix34-desk',true);
}
function fix34DisplayControls(){
 return `<label class="checkbox-line"><input type="checkbox" id="fix34SimpleEta" ${fix34Simple()?'checked':''}> 종료 예정 시간 간단히 표시</label>
 ${fix34Button('preview','화면 적용 전 미리보기')} ${fix34Button('call-settings','호출 수신·대기번호')}`;
}
function fix34Preview(){
 fix34Form('화면 설정 미리보기','preview',`<p>현재 화면에는 적용하지 않고 베드 카드 배치를 확인합니다.</p>
 <label>베드 열 수 <input name="columns" type="number" min="1" max="6" value="${Number(displayPrefs.columns)||2}" required></label>
 <label>글자 배율 (%) <input name="size" type="number" min="80" max="160" value="${Math.round((displayPrefs.fontScale||1)*100)}" required></label>
 <div id="fix34PreviewGrid" class="fix34-preview"></div>`);
 fix34PaintPreview();
}
function fix34PaintPreview(){
 const grid=$('#fix34PreviewGrid'),form=$('#fix34Form');if(!grid||!form)return;
 grid.style.gridTemplateColumns='repeat('+Math.min(6,Math.max(1,Number(form.elements.columns.value)||2))+',minmax(0,1fr))';
 grid.style.fontSize=Math.min(160,Math.max(80,Number(form.elements.size.value)||100))+'%';
 grid.innerHTML=Array.from({length:6},(_,i)=>`<article><strong>${i+1}번 베드</strong><p>${i%2?'사용 가능':'약 5분 남음'}</p><span>환자 등록 · 환자 목록</span></article>`).join('');
}
function fix34CallSettings(){
 const ticket=state.settings.numberCalls===true;
 fix34Form('호출 수신 테스트 · 대기번호 호출','call-settings',`<p>다른 직원 PC에서 팝업과 시험음을 확인합니다.</p>
 <label>받는 구역 <select name="station">${['therapy','frontdesk','manual','radiology'].map(x=>`<option value="${x}">${esc(stationName(x))}</option>`).join('')}</select></label>
 <div id="fix34TestResult" role="status"></div>
 ${canManageStaff()?fix34Button('ticket',ticket?'대기번호 호출 OFF로 변경':'대기번호 호출 ON으로 변경'):''}
 <p>대기번호 호출은 기본 OFF이며, ON이면 당일 번호가 있는 대기 환자 호출에 적용됩니다.</p>`);
}
let fix34TestId='';
function fix34TestEvent(event){
 let d;try{d=JSON.parse(event.data);}catch{return;}
 if(d.result){
  if(d.id!==fix34TestId)return;
  const box=$('#fix34TestResult');
  if(box){const p=document.createElement('p');p.textContent=stationName(d.station)+' · 팝업 '+(d.popup?'보임':'확인 못 함')+' · 소리 '+(d.sound?'들림':'안 들림');box.append(p);}
  else toast('시험 결과 · 팝업 '+(d.popup?'보임':'확인 못 함')+' · 소리 '+(d.sound?'들림':'안 들림'));
  return;
 }
 const box=document.createElement('div');
 box.className='notice fix34-test-popup';box.setAttribute('role','alert');
 const title=document.createElement('strong');title.textContent='직원 PC 호출 수신 테스트';
 box.append(title);
 for(const [label,fn] of [
  ['시험음 듣기',()=>{try{
   const audio=new AudioContext(),tone=audio.createOscillator(),volume=audio.createGain();
   tone.frequency.value=660;volume.gain.value=0.12;tone.connect(volume).connect(audio.destination);
   void audio.resume().then(()=>{tone.start();tone.stop(audio.currentTime+.5);tone.onended=()=>void audio.close();}).catch(fail);
  }catch(e){fail(e);}}],
  ...[[true,'팝업 보임 · 소리 들림'],[false,'팝업 보임 · 소리 안 들림']].map(([sound,label])=>[label,async()=>{
   try{await api('/api/fix34/call-test',{method:'POST',body:JSON.stringify({id:d.id,popup:true,sound})});box.remove();}catch(e){fail(e);}
  }]),
  ['닫기',()=>box.remove()]
 ]){
  const b=document.createElement('button');b.type='button';b.className='btn small';b.textContent=label;b.onclick=fn;box.append(b);
 }
 (document.querySelector('dialog[open]')||document.body).append(box);
 if(!deviceStorage.getItem('refoum-native-device'))queueCallSpeech('직원 PC 호출 수신 테스트입니다.',d.id);
 setTimeout(()=>box.remove(),120000);
}
async function fix34Destination(target){
 if(IS_TRAINING||!authenticatedMode())return target;
 const r=await api('/api/fix34/call-stations');
 if(r.stations[target]>0)return target;
 const choices=Object.keys(r.stations).filter(k=>k!==target&&k!==queueCallStation&&r.stations[k]>0);
 if(!choices.length)return confirm(stationName(target)+' 수신 PC 연결이 확인되지 않습니다. 그대로 호출할까요?')?target:null;
 const value=prompt(stationName(target)+' 수신 PC 연결이 확인되지 않습니다.\n'+choices.map((k,i)=>(i+1)+'. '+stationName(k)).join('\n')+'\n대체 수신처 번호를 입력하세요. 원래 수신처는 0.', '0');
 if(value===null)return null;
 if(value==='0')return target;
 const station=choices[Number(value)-1];if(!station)throw Error('수신처 번호를 확인하세요.');
 return station;
}

let fix34JournalNav=null;
function fix34JournalNavigate(direction){
 if(!registerEditor)return;
 const rows=currentJournal(false).rows,idx=rows.findIndex(x=>x.key===registerEditor.key),next=idx<0?null:rows[idx+direction];
 if(!next){toast('이 방향에 다음 기록이 없습니다.');return;}
 const form=$('#registerEditForm');if(!form?.reportValidity())return;
 fix34JournalNav={key:next.key,date:next.date};
 form.requestSubmit();
}
async function fix34Action(a,el){
 if(!a.startsWith('fix34-'))return false;
 const kind=a.slice(6),id=el.dataset.id;
 if(kind==='free')fix34ShowFree();
 else if(kind==='repeat')fix34ShowRepeat();
 else if(kind==='saturday')fix34ShowSaturday();
 else if(kind==='minutes'){const r=appointmentFromId(id);fix34Form('예약 치료 예정 시간','minutes',`<label>예정 시간 (분) <input name="minutes" type="number" min="0" max="480" value="${r.plannedMinutes||0}" required></label><p>0을 입력하면 미입력으로 표시합니다.</p>`,`data-id="${esc(id)}" data-date="${esc(r.date)}"`);}
 else if(kind==='free-pick'){appointmentViewDate=el.dataset.date;showNewAppointment();$('#appointmentNewTime').value=el.dataset.time;$('#appointmentNewMinutes').value=el.dataset.minutes;$('#appointmentNewStaff').value=el.dataset.staff;$('#appointmentManualForm').dataset.checkedSlot='yes';}
 else if(kind==='aliases'){
  if(!canManageStaff())throw Error('관리자 권한이 필요합니다.');
  const t=state.therapies.find(x=>x.id===id);if(!t)throw Error('치료를 다시 확인하세요.');
  fix34Form('이전 명칭·약칭','aliases',`<label>${esc(t.name)}<textarea name="aliases" maxlength="1000" rows="4">${esc((t.aliases||[]).join(', '))}</textarea></label><p>쉼표로 구분해 최대 20개를 입력하세요.</p>`,`data-id="${esc(id)}"`);
 }
 else if(kind==='purge-list')fix34PurgeList();
 else if(kind==='purge')fix34Purge(id);
 else if(kind==='body'){
  const t=state.sessions.find(x=>x.id===id);if(!t)throw Error('치료 기록을 다시 확인하세요.');
  fix34Form('치료별 부위','body',`<label>${esc(t.label)} <input name="body" maxlength="150" value="${esc(t.treatmentBody??t.body??'')}"></label>`,`data-id="${esc(id)}" data-visit="${esc(t.visitId)}"`);
 }
 else if(kind==='reason'){
  const q=state.queue.find(x=>x.id===id&&x.status==='waiting');if(!q)throw Error('대기 환자를 다시 선택하세요.');
  fix34Form('입실 대기 사유','reason',`<label>${esc(displayName(q.name))}<input name="reason" maxlength="80" list="fix34Reasons" value="${esc(q.waitReason||'')}"></label><datalist id="fix34Reasons"><option value="처방 확인 중"><option value="장비 대기"><option value="환자 잠시 외출"></datalist><p>비워 저장하면 사유를 해제합니다.</p>`,`data-id="${esc(id)}"`);
 }
 else if(kind==='delay')fix34Form('물리치료실 지연 표시','delay',`<label>지금부터 표시할 시간 (분) <input name="minutes" type="number" min="0" max="180" value="${Math.max(0,Math.ceil(((state.settings.physioDelayUntil||0)-now())/60000))}" required></label><p>0분으로 저장하면 지금 해제합니다.</p>`);
 else if(kind==='clean'){
  const beds=state.beds.filter(b=>!b.visitId&&b.readiness==='cleaning');
  fix34Form('베드 정리 완료','clean',`<p>정리 필요 ${beds.length}개</p>${beds.map(b=>`<label class="checkbox-line"><input type="checkbox" name="bed" value="${esc(b.id)}"> ${esc(bedTitle(b))}</label>`).join('')}
  ${beds.length?fix34Button('clean-all','선택 없이 전체 정리 완료'):''}`);
 }
 else if(kind==='clean-all'){if(confirm('정리 필요 베드 전체가 실제로 정리되었나요?')){await dispatch({type:'FIX34_CLEAN_BEDS',all:true});closeModal();}}
 else if(kind==='desk')fix34DeskVisits();
 else if(kind==='desk-new')fix34Form('치료 없는 방문 등록','desk-new',`<label>차트번호 <input name="chart" maxlength="40" required></label><label>목적 <input name="purpose" value="서류 수령" maxlength="60" required></label>`);
 else if(kind==='desk-done'){await dispatch({type:'FIX34_DESK_VISIT',id});fix34DeskVisits();}
 else if(kind==='preview')fix34Preview();
 else if(kind==='call-settings')fix34CallSettings();
 else if(kind==='ticket'){if(!canManageStaff())throw Error('관리자 권한이 필요합니다.');await dispatch({type:'FIX34_NUMBER_CALLS',enabled:state.settings.numberCalls!==true});fix34CallSettings();}
 else if(kind==='eta-mode'){
  deviceStorage.setItem('refoum-finish-simple',fix34Simple()?'no':'yes');render();toast(fix34Simple()?'종료 시간 간단히 표시':'종료 시간 자세히 표시');
 }
 else if(kind==='turnover'){
  const rows=(state.bedTurnovers||[]).slice(-60).reverse();
  const duration=(a,b)=>Number.isFinite(a)&&Number.isFinite(b)&&b>=a?Math.floor((b-a)/60000)+'분':'기록 없음';
  openModal('베드 정리·공석 시간',`<div class="fix34-list">${rows.map(r=>`<p><strong>${esc(bedTitle(state.beds.find(b=>b.id===r.bedId)||{number:'—'}))}</strong> · ${esc(E.timestamp(r.leftAt))} 퇴실 · 정리 ${duration(r.leftAt,r.readyAt)} · 공석 ${duration(r.readyAt,r.admittedAt)}</p>`).join('')||'<p>패치 후 퇴실과 다음 배정이 기록되면 표시합니다.</p>'}</div>`,'fix34-turnover',true);
 }
 else if(kind==='training'){
  if(!IS_TRAINING){await trainingAction('training');}
  else{
   let q=state.queue.find(x=>x.chart==='TR-0001'&&x.status==='waiting');
   if(!q){const p=state.patients.find(x=>x.chart==='TR-0001');if(!p)throw Error('연습 화면을 다시 열어 주세요.');await dispatch({type:'QUEUE_ADD',name:p.name,chart:p.chart});q=state.queue.find(x=>x.chart===p.chart&&x.status==='waiting');}
   if(q){await dispatch({type:'QUEUE_CALLED',queueId:q.id,targetStation:'therapy'});toast('연습환자 호출 완료 · 대기행에서 배정하세요.');}
  }
 }
 else if(kind==='updates')openModal('Fix34에서 바뀐 기능',`<div class="fix34-list">
  ${fix34Button('call-settings','호출 수신 테스트·대기번호')} <button class="btn small" data-action="display-settings">종료 표시·화면 미리보기</button>
  <button class="btn small" data-action="appointments">예약 시간 찾기·반복 예약·맞교환</button>
  <button class="btn small" data-action="report">일지 연속 수정·시행 기록 삭제</button>
  ${fix34Button('clean','베드 일괄 정리')} ${fix34Button('delay','물리치료 지연')} ${fix34Button('desk','치료 없는 방문')}
  <p>치료별 부위는 베드의 치료 목록에서, 대기 사유는 입실 대기행에서 수정합니다.</p></div>`,'fix34-updates');
 else if(kind==='journal-next')fix34JournalNavigate(1);
 else if(kind==='journal-prev')fix34JournalNavigate(-1);
 else return false;
 return true;
}
async function fix34Submit(form){
 if(form.id!=='fix34Form')return false;
 const d=Object.fromEntries(new FormData(form)),k=form.dataset.kind,id=form.dataset.id;
 let command;
 if(k==='call-settings'){
  if(IS_TRAINING||!authenticatedMode())throw Error('직원 로그인 상태에서만 다른 PC를 시험할 수 있습니다.');
  const r=await api('/api/fix34/call-test',{method:'POST',body:JSON.stringify({station:d.station})});
  fix34TestId=r.id;$('#fix34TestResult').textContent=r.delivered?r.delivered+'개 화면에 전송 · 상대 PC 확인 대기':'시험 가능한 다른 직원 화면이 연결되어 있지 않습니다.';
  return true;
 }
 if(k==='swap')command={type:'FIX34_SWAP_BOOKINGS',first:form.dataset.first,second:form.dataset.second,expectedRevision:Number(form.dataset.revision)};
 else if(k==='repeat'){fix34RepeatPreview(d);return true;}
 else if(k==='repeat-save'){
  if(Number(form.dataset.revision)!==state.revision)throw Error('예약표가 변경되었습니다. 다시 확인하세요.');
  const rows=[...form.querySelectorAll('.fix34-repeat')].filter(row=>row.querySelector('[name="include"]').checked).map(row=>({
   date:row.querySelector('[name="repeatDate"]').value,time:row.querySelector('[name="repeatTime"]').value,
   chart:form.dataset.chart,name:form.dataset.name,therapy:form.dataset.therapy,bookingStaffId:form.dataset.staff,plannedMinutes:Number(form.dataset.minutes),body:'',note:''
  }));
  command={type:'IMPORT_APPOINTMENTS',rows,repeatConfirmed:true};
 }
 else if(k==='free'){
  const min=calendarMinute(d.start),max=calendarMinute(d.end),length=Number(d.length);
  if(min===null||max===null||max<=min)throw Error('검색 시간을 확인하세요.');
  const rows=fix34ScheduleRows().filter(a=>a.date===d.date);
  const slots=[];
  for(let m=Math.ceil(min/10)*10;m+length<=max;m+=10){
   if(rows.some(a=>C.appointmentOverlap({date:d.date,time:calendarClock(m),bookingStaffId:d.staff,plannedMinutes:length},a)))continue;
   slots.push(`<button class="btn small" data-action="fix34-free-pick" data-minutes="${length}" data-staff="${esc(d.staff)}" data-date="${esc(d.date)}" data-time="${calendarClock(m)}" ${userCan('edit')?'':'disabled'}>${calendarClock(m)} ~ ${calendarClock(m+length)}</button>`);
  }
  openModal('빈 시간 후보',`<p>${esc(d.date)} · ${length}분 · 시간 미입력 예약은 10분 칸으로 계산합니다.</p>${slots.join('')||'<p>조건에 맞는 시간이 없습니다.</p>'}${fix34Button('free','조건 변경')}`,'fix34-free-results');return true;
 }
 else if(k==='saturday'){deviceStorage.setItem('refoum-saturday-limit',String(Number(d.limit)));fix34ShowSaturday(fix34Saturdays(d.date));return true;}
 else if(k==='minutes')command={type:'FIX34_BOOK_MINUTES',appointmentId:id,minutes:Number(d.minutes)};
 else if(k==='purge')command={type:'FIX34_PURGE_SESSION',sessionId:id,visitId:form.dataset.visit,patientId:form.dataset.patient,confirmedChart:d.chart,confirmed:d.confirm==='on',expectedRevision:Number(form.dataset.revision)};
 else if(k==='aliases')command={type:'FIX34_THERAPY_ALIASES',therapyId:id,aliases:d.aliases.split(',').map(x=>x.trim()).filter(Boolean)};
 else if(k==='body')command={type:'FIX34_SESSION_BODY',sessionId:id,visitId:form.dataset.visit,body:d.body};
 else if(k==='reason')command={type:'FIX34_WAIT_REASON',queueId:id,reason:d.reason};
 else if(k==='delay')command={type:'FIX34_DELAY',minutes:Number(d.minutes)};
 else if(k==='clean')command={type:'FIX34_CLEAN_BEDS',ids:new FormData(form).getAll('bed')};
 else if(k==='desk-new'){
  const patient=state.patients.find(p=>p.chart===d.chart.trim());
  if(!patient)throw Error('등록된 차트번호를 확인하세요.');
  if(!confirm(displayName(patient.name)+' · '+d.purpose+' 방문을 등록할까요?'))return true;
  command={type:'FIX34_DESK_VISIT',patientId:patient.id,purpose:d.purpose};
 }
 else if(k==='preview'){
  displayPrefs=P.normalize({...displayPrefs,columns:d.columns,fontScale:Number(d.size)/100});
  savePrefs();applyPresentation();render();showDisplaySettings();return true;
 }
 else return false;
 if(!userCan('edit'))throw Error('수정 권한이 필요합니다.');
 await dispatch(command);
 if(['swap','repeat-save'].includes(k))showAppointments();
 else if(k==='minutes')fix34ShowSaturday(form.dataset.date);
 else if(k==='desk-new')fix34DeskVisits();
 else if(k==='purge')showReport();
 else if(k==='aliases')showTherapies();
 else closeModal();
 return true;
}
document.addEventListener('input',e=>{if(e.target.closest('#fix34Form[data-kind="preview"]'))fix34PaintPreview();});
document.addEventListener('change',e=>{
 if(e.target.id!=='fix34SimpleEta')return;
 deviceStorage.setItem('refoum-finish-simple',e.target.checked?'yes':'no');
 for(const node of $$('[data-work19-eta]'))node.textContent=work19Eta(node.dataset.work19Eta);render();
});
document.addEventListener('keydown',e=>{
 if(!e.target.closest('#registerEditForm')||e.isComposing||!e.altKey||!['ArrowUp','ArrowDown'].includes(e.key))return;
 e.preventDefault();fix34JournalNavigate(e.key==='ArrowDown'?1:-1);
});

/*__V17_UI__*/
/*__POLICY_UI_V19__*/
/*__V12_FEATURES__*/
/*__V1_FEATURES__*/
/*__POPUP_ADMISSION__*/
/*__QUEUE_CALL_UI__*/
/*__QUICK_WORK__*/
/*__OFFICE_POLISH__*/
/*__SHARED_USE__*/
/*__NAV_REFRESH__*/
/*__BED_JOURNAL__*/
/*__ADMISSION_SEARCH__*/
/*__WORKSPACE_RESIZE__*/
/*__STATISTICS_UI__*/
/*__OPERATIONS_UI_V18__*/
let drag=null;
async function action(a,el){if(work19Away&&!a.startsWith('work19-'))return;if(flowToolsAction(a,el))return;if(a==='staff-chat'||a==='staff-message'&&config.mode==='local-secure'){if(el.closest?.('#workNavSurface'))setWorkSidebarOpen(false);openStaffChat(a==='staff-chat'?'chat':'notes',el);return;}if(await work19Action(a,el))return;if(el.closest?.('#workNavSurface'))setWorkSidebarOpen(false);if(el.closest?.('.tools-tray'))$('#toolsTray').open=false;if(modalKind==='readiness')captureReadiness();const id=el.dataset.id,b=state.beds.find(b=>b.id===selected);
 if(a==='care-shift'||a==='care-log'){if(userCan('view'))showCareShift(a==='care-log');return}
 if(a==='care-jump'){careJump(el);return}
 if(a==='care-undo'){if(!userCan('edit')||Number(el.dataset.revision)!==state.revision)throw Error('현황이 변경되었습니다. 이력을 다시 확인하세요.');showNextUndo();return}
 if(a==='care-next'||a==='care-choose'){await careNextAction(el,a==='care-next');return;}
 if(a==='care-batch'){careBatch();return;}
 if(a==='care-highlight'){careHighlight(el.dataset.kind);return;}
 if(a==='bed-summary-toggle'){toggleBedSummary(el.dataset.id);return;}if(a==='bed-status-jump'){jumpBedStatus(el.dataset.id);return;}
 if(largeView&&!a.startsWith('equipment-')&&!a.startsWith('next-')&&!a.startsWith('saved-call-')&&a!=='desk-template-preset'&&a!=='flow-save-detail'&&!a.startsWith('mgmt-')&&!a.startsWith('flow-')&&!a.startsWith('ai-')&&a!=='next-tasks'&&!a.startsWith('work-')&&!['large-view','training','sound','alerts','ack','ack-all','flow-confirm-all-alerts','flow-confirm-visible-calls','flow-dismiss-all-calls','hide-alarm','ack-test','health','readiness','wake-lock','alarm-settings-from-alert','preview-sound','display-settings','room-display-tab','bed-quick-menu','bed-quick-jump','appearance','alarm-settings','desktop-settings','mobile','next-near-settings','bed-design','reset-display','resize-reset','close-modal','desk-call-open'].includes(a))return;
 if(authenticatedMode()&&!currentUser){showLogin();return;}
 if(hybridAction(a))return;
 // Preserve the original iOS tap gesture before asynchronous action dispatch.
 if(a==='subscribe-push'&&config.mode==='local-secure'&&!IS_TRAINING)return subscribeLocalMobile();
 if(a==='report-visit-open'){if(!userCan('view'))throw Error('조회 권한이 필요합니다.');if(clientDirty)throw Error('작성 중인 메모를 먼저 저장하세요.');showReportVisit(el.dataset.patient,el.dataset.id);return;}
 if(bedQuickAction(a,el)||admissionSearchAction(a,el))return;
 if(await careAreaAction(a,el))return;if(await translationAction(a,el))return;
 if(await managementAction(a,el))return;
 if(await workHubAction(a,el))return;
 if(await teamworkAction(a,el))return;
 if(await timelineAwayAction(a,el))return;
 if(await mobileWorkflowAction(a,el))return;
 if(await chartCopyAction(a,el))return;
 if(await speedAction(a,el))return;
 if(shortcutAction(a))return;
 if(a==='board-clean-ready'){await completeCleaningBed(el);return;}
 if(bedBoardAction(a,el))return;
 if(await efficiencyAction(a,el))return;
 if(await workNavAction(a,el))return;
 if(await frontdeskAction(a,el))return;
 if(await flowAction(a,el))return;
 if(await nextAction(a,el))return;
 if(await calendarAction(a,el))return;
 if(await refinementAction(a,el))return;
 if(await referenceAction(a,el))return;
 if(a==='fit-free'){showReferenceFree(el.dataset.id);return;}
 if(a==='fit-eight'){toggleFitEight();return;}
 if(await opsAction(a,el))return;
 if(await staffAction(a,el))return;
 if(await trainingAction(a))return;
 if(await statsAction(a))return;
 if(await updateAction(a))return;
 if(await fix34Action(a,el))return;
 if(await appointmentAction(a,el))return;
 if(await policyAction(a,el))return;
 if(await serviceAction(a,el))return;
 if(await customAction(a,el))return;
 if(await safetyAction(a,el))return;
 if(await workflowAction(a,el))return;
 if(savedCallAction(a,el))return;
 if(await appearanceAction(a,el))return;
 if(await checkAction(a,el))return;
 if(await journalAction(a,el))return;
 if(await v1Action(a,el))return;
 switch(a){
 case 'toggle-privacy':togglePrivacy();break;
 case 'team':await loadCurrentUser();showTeam();break;
 case 'new-staff':editStaff();break;
 case 'edit-staff':editStaff(id);break;
 case 'archive-staff':if(confirm('이 담당자를 사용 중지할까요? 과거 기록은 보존됩니다.')){await dispatch({type:'ARCHIVE_STAFF',staffId:id});showTeam();}break;
 case 'assign-bed':showAssignment(id);break;
 case 'reveal-patient':if(revealedPatientId===id&&revealUntil>Date.now()){revealedPatientId=null;revealUntil=0;}else{revealedPatientId=id;revealUntil=Date.now()+60000;}renderPanel(true);break;
 case 'closing':closingDate=C.day(now());showClosing();break;
 case 'closing-bed':closeModal();selectBed(id);break;
 case 'closing-alerts':closeModal();alarmViewAll=true;renderAlarm();if(!$('#alarmModal').open)$('#alarmModal').showModal();break;
 case 'save-closing':await saveClosing(el.dataset.mode);break;
 case 'closing-export':reportDate=closingDate;reportFollowToday=reportDate===C.day(now());showReport();break;
 case 'home':closePanel();window.scrollTo({top:0,behavior:'smooth'});break;
 case 'select-bed':selectBed(id);break;
 case 'edit-body-popup':showBodyPopup(el);break;
 case 'therapy-visual':showTherapyVisual(id);break;
 case 'visual-reset':visualDraft[el.dataset.field]='';paintVisualPreview();clientDirty=true;break;
 case 'rename-bed':showBedRename(id);break;
 case 'popup-admit':showPopupAdmission(id||selected);break;
 case 'popup-lookup':{const f=$('#popupAdmitForm');if(!f)break;const query=($('#popupChart').value||$('#popupName').value).trim();if(!query)throw Error('차트번호 또는 환자명을 입력하세요.');historySearch(query,{bedId:f.dataset.bed,body:$('#popupBody').value,note:$('#popupNote').value,quickTherapies:admissionTherapySelection(f)});break;}
 case 'call-waiting':{
  const sent=await callWaitingPatient(id,el.dataset.bed||'');
  if(sent&&el.isConnected&&['speed-call','flow-next'].includes(modalKind))closeModal();
  break;
 }
 case 'arrival-later':{
  const row=window.RF186?.find(id);
  if(!admitTherapy186()||row?.status!=='back'||row.calledAt!==Number(el.dataset.called))throw Error('복귀 상태를 다시 확인하세요.');
  admissionLater186.set(id,row.calledAt);
  scheduleAdmissionPaint186();break;
 }
 case 'arrival-history':window.RF186?.history();break;
 case 'arrival-return':
 case 'arrival-release':
 case 'arrival-cancel':{
  const q=state.queue.find(x=>x.id===id&&x.status==='waiting');
  if(!q)throw Error('입실 대기를 다시 확인하세요.');
  await admissionSend186(a.slice(8),q,'',Number(el.dataset.called));break;
 }
 case 'desk-call-open':showDeskCall();break;
 case 'call-station':await setCallStation(el.dataset.station);break;
 case 'desk-template-preset':setDeskTemplatePreset(el.dataset.template);break;
 case 'toggle-call-voice':toggleQueueCallVoice();break;
 case 'enable-call-desktop':await enableQueueCallDesktop();break;
 case 'close-queue-call':closeQueueCallCard(el.dataset.id);break;
 case 'resize-reset':resetSplitLayout();break;
 case 'side-panel-view':setSidePanelView(el.dataset.view);break;
 case 'quick-settings':showQuickSettings();break;
 case 'toggle-therapy-view':displayPrefs.therapyView=displayPrefs.therapyView==='compact'?'full':'compact';savePrefs();applyPresentation();renderBoard();toast(displayPrefs.therapyView==='compact'?'치료명을 아이콘으로 줄여 표시합니다.':'전체 치료명을 표시합니다.');break;
 case 'quick-add-therapy':{
  const assigned=state.beds.find(x=>x.id===el.dataset.bed);if(!assigned?.visitId||assigned.visitId!==el.dataset.visit)throw Error('환자가 변경됐습니다. 베드를 다시 선택하세요.');
  const th=state.therapies.find(t=>t.id===id&&t.active);if(!th)throw Error('치료 항목이 변경됐습니다.');
  if(state.sessions.some(t=>t.visitId===assigned.visitId&&t.therapyId===id&&['ready','running','paused'].includes(t.status))&&!confirm('이미 추가된 치료입니다. 동일한 치료를 한 번 더 추가할까요?'))break;
  await dispatch({type:'ADD_SESSION',bedId:assigned.id,therapyId:id});toast(th.name+' 항목을 추가했습니다. 시행·타이머는 별도 확인하세요.');break;
 }
 case 'close-panel':closePanel();break;
 case 'close-modal':closeModal();break;
 case 'desktop-settings':showDesktopSettings();break;
 case 'desktop-enable':await desktopManager.enable();persistDesktopPrefs();desktopManager.sync(relevantAlerts());showDesktopSettings();toast('바탕화면 알림을 허용했습니다. 5초 시험으로 실제 표시를 확인하세요.');break;
 case 'desktop-disable':desktopManager.setEnabled(false);clearTimeout(desktopTestTimeout);persistDesktopPrefs();showDesktopSettings();break;
 case 'desktop-test':scheduleDesktopTest();break;
 case 'display-settings':showDisplaySettings();break;
 case 'copy-summary-line':await copySummaryLine();break;
 case 'grid':layout='grid';savePrefs();renderBoard();break;
 case 'room':layout='room';savePrefs();renderBoard();break;
 case 'reset-layout':if(confirm('베드를 번호순으로 다시 정렬할까요? 치료 타이머·환자 기록·선택한 열 수는 유지됩니다.'))await dispatch({type:'RESET_LAYOUT'});break;
 case 'add-bed':await dispatch({type:'ADD_BED'});toast('새 베드를 추가했습니다.');break;
 case 'remove-bed':showCareAreas();break;
 case 'expand-bed':expandedBeds.has(id)?expandedBeds.delete(id):expandedBeds.add(id);renderBoard();break;
 case 'clinic':showClinic();break;
 case 'edit-patient':editPatient(id);break;
 case 'therapies':showTherapies();break;
 case 'new-therapy':showNewTherapy();break;
 case 'save-therapy':{const r=el.closest('.setting-row');await dispatch({type:'SAVE_THERAPY',therapyId:id,expectedRevision:Number(el.dataset.revision),name:r.querySelector('.th-name').value,defaultMode:r.querySelector('.th-mode').value,icon:r.querySelector('.th-icon').value,color:r.querySelector('.th-color').value,seconds:Math.round(Number(r.querySelector('.th-min').value)*60)});showTherapies();toast('치료 항목을 저장했습니다. 기존 기록은 유지됩니다.');break;}
 case 'archive-therapy':if(confirm('이 항목을 새 치료 선택 목록에서 제외할까요? 기존 기록과 진행 중인 타이머는 유지됩니다.')){await dispatch({type:'ARCHIVE_THERAPY',therapyId:id});showTherapies();}break;
 case 'timer':showTimer(id);break;
 case 'time-preset':$('#timerMinutes').value=el.dataset.min;$('#timerSeconds').value=0;break;
 case 'time-reason':$('#timeReason').value=el.dataset.value;break;
 case 'save-time':{const m=Number($('#timerMinutes').value),s=Number($('#timerSeconds').value);if(!Number.isInteger(m)||!Number.isInteger(s)||m<0||s<0||s>59)throw new Error('분과 초를 올바르게 입력하세요.');const reason=$('#timeReason').value.trim();await dispatch({type:el.dataset.status==='ready'?'SET_TIME':'ADJUST_TIME',sessionId:id,seconds:m*60+s,basis:$('#timerBasis')?.value||'total',reason,expectedStatus:el.dataset.status,expectedPlanned:Number(el.dataset.planned),expectedChanges:Number(el.dataset.changes)});closeModal();toast('이번 환자의 치료 시간만 변경했습니다. 병원 기본 시간은 유지됩니다.');break;}
 case 'start':await dispatch({type:'START',sessionId:id});break;
 case 'pause':await dispatch({type:'PAUSE',sessionId:id});break;
 case 'stop':showStop(id);break;
 case 'start-all':{const rows=getBedRows(b).filter(t=>C.trackingMode(t)==='timer'&&['ready','paused'].includes(t.status));if(rows.length>1&&!confirm(rows.length+'개 치료를 동시에 시작할까요? 치료 처방과 장비 준비를 확인하세요.'))break;await dispatch({type:'START_ALL',bedId:b.id});break;}
 case 'add-treatment':showAddTherapy(id);break;
 case 'add-selected-therapy':await dispatch({type:'ADD_SESSION',bedId:b.id,therapyId:$('#addTherapySelect').value});break;
 case 'extend':if($('#alarmModal').open)$('#alarmModal').close();showExtend(id);break;
 case 'confirm-extend':await dispatch({type:'EXTEND',sessionId:id,seconds:Number($('#extendMinutes').value)*60});closeModal();break;
 case 'body-chip':{const input=$('#bodyInput'),value=el.dataset.value;if(['좌측','우측'].includes(value))input.value=value+' '+input.value.replace(/^(좌측|우측)\s*/,'');else input.value=input.value.includes(value)?input.value:input.value?(input.value+', '+value):value;input.focus();break;}
 case 'save-body':await dispatch({type:'EFF_EDIT',entity:'visit',id:el.dataset.visit,bedId:b.id,base:{body:el.dataset.baseBody,note:el.dataset.baseNote},values:{body:$('#bodyInput').value,note:$('#noteInput').value}});toast('치료 부위와 메모를 저장했습니다.');renderPanel(true);break;
 case 'discharge':showDischarge(id||selected,el.dataset.visit);break;
 case 'discharge-review':closeModal();selectBed(id);break;
 case 'reset-display':displayPrefs=P.normalize({columns:'2',fontScale:1,layout:'grid',therapyView:'full'});layout='grid';savePrefs();applyPresentation();render();if(modalKind==='display-settings')showDisplaySettings();toast('베드 2열 · 치료 2열 고정 · 글자 100%로 되돌렸습니다.');break;
 case 'history':historySearch('',null);break;
 case 'lookup-patient':{const query=($('#chartInput').value||$('#nameInput').value).trim();if(!query)throw new Error('차트번호 또는 이름을 입력하세요.');historySearch(query,{bedId:b.id,body:$('#admitBody').value,note:$('#admitNote').value,quickTherapies:admissionTherapySelection($('#admitForm'))});break;}
 case 'history-search':historySearch($('#historyQuery').value.trim(),historyContext);break;
 case 'history-select':selectHistory(id);break;
 case 'patient-history':historyContext=null;selectHistory(id);break;
 case 'admit-existing':{const ctx=historyContext,p=state.patients.find(p=>p.id===ctx.patientId),v=state.visits.find(v=>v.id===ctx.visitId),use=el.dataset.copy==='true';await dispatch({type:'ADMIT',bedId:ctx.bedId,chart:p.chart,name:p.name,body:use&&v?v.body:ctx.body,note:ctx.note||'',therapies:use?ctx.therapies:[...(ctx.quickTherapies||[])]});closeModal();selectBed(ctx.bedId);toast(use?'이전 치료를 새 방문의 대기 상태로 불러왔습니다.':'환자를 등록했습니다.');historyContext=null;break;}
 case 'report':showReport();break;
 case 'copy-report':await copyReport();break;
 case 'select-tsv':$('#tsvText').focus();$('#tsvText').select();break;
 case 'xlsx':exportXlsx();break;
 case 'storage-preview':{
  const epoch=sessionEpoch,r=await api('/api/admin/storage-preview');
  if(epoch!==sessionEpoch||currentUser?.role!=='owner')break;
  const labels={data:'업무 데이터',backup:'백업 · 롤백',patch:'패치 ZIP',staging:'설치 임시파일',logs:'로그'};
  const size=n=>n>=1073741824?(n/1073741824).toFixed(2)+' GB':(n/1048576).toFixed(2)+' MB';
  openModal('저장공간 · 정리 미리보기',`<p>서버 설치 폴더와 업무 데이터 폴더 기준입니다. 외부 백업은 별도 보관됩니다.</p>${Object.entries(r.totals).map(([k,v])=>`<p>${labels[k]} · <strong>${size(v)}</strong></p>`).join('')}<h3>정리 후보 · ${size(r.candidates.reduce((n,f)=>n+f.bytes,0))}</h3><p>30일이 지난 회전 로그만 표시합니다. 업무 데이터와 복구 파일은 보호합니다.</p>${r.candidates.map(f=>`<p>${esc(f.file)} · ${size(f.bytes)}</p>`).join('')||'해당 로그가 없습니다.'}${r.partial?'<p>일부 경로를 집계하지 못했습니다.</p>':''}`);break;}
 case 'storage':showStorage();break;
 case 'save-clinic':showClinic();break;
 case 'mobile':showMobile();break;
 case 'mobile-inbox':showMobileInbox();break;
 case 'mobile-pending-inbox':showMobilePendingInbox();break;
 case 'mobile-history-refresh':await loadMobileHistory();break;
 case 'mobile-history-more':await loadMobileHistory(true);break;
 case 'mobile-history-open':await mobileWorkerMessage({type:'push-open',link:el.dataset.link});break;
 case 'mobile-inbox-refresh':await refresh();paintMobileInbox();break;
 case 'mobile-inbox-call':await openMobileInboxCall(el);break;
 case 'mobile-server-enable':await configureLocalMobile(true);break;
 case 'mobile-server-disable':await configureLocalMobile(false);break;
 case 'mobile-test-push':await testLocalMobile();break;
 case 'mobile-refresh':await showLocalMobile();break;
 case 'subscribe-push':await subscribePush();break;
 case 'unsubscribe-push':await unsubscribePush();break;
 case 'alarm-settings':showAlarmSettings();break;
 case 'alarm-settings-from-alert':$('#alarmModal').close();alarmDismissed=true;showAlarmSettings();break;
 case 'choose-sound':if(id==='custom'&&!customAlarmMeta)throw Error('음성 파일을 먼저 등록하세요.');alarmPrefs.sound=id;persistAlarmPrefs();await unlockAudio();showAlarmSettings();alarmPlayer.preview();break;
 case 'preview-sound':await unlockAudio();alarmPlayer.preview();break;
 case 'sound':await enableSound();if($('#alarmModal').open)renderAlarm();break;
 case 'test-alarm':await unlockAudio();closeModal();clearTimeout(testAlarmTimeout);toast('5초 뒤 반복 알람이 시작됩니다. 테스트 확인으로 멈추세요.');testAlarmTimeout=setTimeout(()=>{void desktopManager.test();testAlarmPending=true;alarmDismissed=false;renderAlarm();if(!$('#alarmModal').open)$('#alarmModal').showModal();syncAlarm();},5000);break;
 case 'ack-test':testAlarmPending=false;syncAlarm();renderAlarm();if(!shownAlerts().length)$('#alarmModal').close();break;
 case 'alerts':alarmViewAll=true;renderAlarm();if(!$('#alarmModal').open)$('#alarmModal').showModal();alarmDismissed=false;break;
 case 'hide-alarm':$('#alarmModal').close();alarmDismissed=true;syncAlarm();if(relevantAlerts().length||testAlarmPending)toast('창만 접었습니다. 종료 확인 전까지 알람은 계속됩니다.');break;
 case 'ack':await dispatch({type:'ACK',alertId:id});renderAlarm();if(!state.alerts.some(a=>!a.ackAt)&&!testAlarmPending)$('#alarmModal').close();break;
 case 'ack-all':await confirmFlowAlerts(false);break;
 case 'flow-confirm-all-alerts':await confirmFlowAlerts(true);break;
 case 'flow-confirm-visible-calls':closeVisibleCalls();break;
 case 'flow-dismiss-all-calls':closeVisibleCalls();toast('이 화면의 호출 알림을 모두 닫았습니다.');break;
 case 'backup':if(workPrefs.privacy&&!confirm('전체 JSON 백업에는 가리지 않은 환자 정보와 메모가 포함됩니다. 원본 백업을 저장할까요?'))break;download(new Blob([JSON.stringify({app:'PT-CARE-BOARD',exportedAt:new Date().toISOString(),state},null,2)],{type:'application/json'}),'치료실_전체백업_'+C.day()+'.json');toast('전체 백업을 생성했습니다. 파일은 암호화되지 않았습니다.');break;
 case 'import':if(config.mode!=='local'&&!(config.mode==='local-secure'&&canManageStaff()))throw new Error('복원은 로컬 또는 암호화 서버 관리자만 가능합니다.');$('#backupFile').click();break;
 case 'reset-demo':if(config.mode==='local'&&confirm('현재 로컬 기록을 비우고 빈 8베드 현황판으로 바꿀까요? 현재 상태는 자동 스냅샷에 보존됩니다.')){const empty=C.createState();empty.revision=state.revision+1;await dbReplace(empty,state.revision);applyState(empty);broadcast?.postMessage({revision:empty.revision});closeModal();toast('빈 현황판으로 초기화했습니다.');}break;
 case 'restore-snapshot':await snapshots();break;
 case 'snapshot-download':{const snapshot=await dbGet('snapshots',el.dataset.key);download(new Blob([JSON.stringify({app:'PT-CARE-BOARD',state:snapshot})],{type:'application/json'}),'치료실_스냅샷_'+el.dataset.key+'.json');break;}
 case 'wake-lock':if(wakeLock){await wakeLock.release();wakeLock=null;toast('화면 켜두기를 해제했습니다.');}else{if(!navigator.wakeLock)throw new Error('이 환경은 화면 켜두기를 지원하지 않습니다. PC 절전 설정을 확인하세요.');wakeLock=await navigator.wakeLock.request('screen');wakeLock.addEventListener('release',()=>wakeLock=null);toast('이 화면이 보이는 동안 화면 켜두기를 요청했습니다. 시스템 절전 정책이 우선할 수 있습니다.');}showStorage();break;
 case 'logout':{let failure=null;try{await api('/api/auth/logout',{method:'POST',body:'{}'});}catch(e){failure=e;}clearSessionView();showLogin();if(failure)toast('이 기기의 화면을 비웠습니다. 서버 로그아웃은 확인되지 않았으니 연결 복구 후 다시 로그인·로그아웃하세요.',true);break;}
 }
}
document.addEventListener('click',e=>{const el=e.target.closest('[data-action]');if(!el||el.disabled)return;e.preventDefault();action(el.dataset.action,el).then(()=>recordMiniUse(el.dataset.action)).catch(fail);});
document.addEventListener('submit',async e=>{e.preventDefault();const f=e.target;try{
 if(await submitVisualOrBody(f))return;
 if(statsSubmit(f))return;
 if(IS_TRAINING&&['encryptedBackupForm','loginForm'].includes(f.id))throw Error('교육 모드에서는 실제 계정·백업을 사용하지 않습니다.');
 if(await frontdeskSubmit(f))return;
 if(await careAreaSubmit(f))return;if(await translationSubmit(f))return;
 if(await managementSubmit(f))return;
 if(await workHubSubmit(f))return;
 if(f.id==='batchQueueForm'){reviewBatchQueue();return;}
 if(await timelineAwaySubmit(f))return;
 if(await mobileWorkflowSubmit(f))return;
 if(await flowSubmit(f))return;
 if(await nextSubmit(f))return;
 if(f.id==='referenceNotesForm'&&authenticatedMode()&&window.RFRecovery188){
  if(!work19Away&&userCan('edit'))await window.RFRecovery188.saveMemo(f,cmd=>dispatch(cmd),()=>{
   if(f.isConnected){closeModal();renderPanel(true);toast('특이사항과 방문 메모를 저장했습니다.')}
  });
  return
 }
 if(await referenceSubmit(f))return;
 if(await calendarSubmit(f))return;
 if(await fix34Submit(f))return;
 if(f.id==='rbSettings'){saveBedBoard(formBedBoardPrefs(f));closeModal();return;}
 if(await appointmentSubmit(f))return;
 if(await policySubmit(f))return;
 if(await serviceSubmit(f))return;
 if(await efficiencySubmit(f))return;
 if(await customSubmit(f))return;
 if(await safetySubmit(f))return;
 if(await workflowSubmit(f))return;
 if(await checkSubmit(f))return;
 if(f.id==='addTherapyForm'){
  const ids=[...new FormData(f).getAll('therapy')];
  if(!ids.length)throw Error('추가할 치료를 선택하세요.');
  const button=f.querySelector('button[type=submit]');
  button.disabled=true;
  try{await dispatch({type:'ADD_SESSION',bedId:f.dataset.bed,visitId:f.dataset.visit,therapyIds:ids,expectedRevision:Number(f.dataset.revision)});closeModal();}
  finally{button.disabled=false;}
  return;
 }
 if(await reportVisitSubmit(f))return;
 if(await journalSubmit(f))return;
 if(await v1Submit(f))return;
 if(f.id==='routingForm'){await saveRouting();}
 if(f.id==='staffForm'){const d=Object.fromEntries(new FormData(f));await dispatch({type:'SAVE_STAFF',...d,staffId:f.dataset.id||undefined,expectedUpdatedAt:f.dataset.id?Number(f.dataset.version):undefined});showTeam();toast('담당자를 저장했습니다.');}
 if(f.id==='assignmentForm'){await dispatch({type:'ASSIGN_BED',bedId:f.dataset.bed,visitId:f.dataset.visit||null,expectedStaffId:f.dataset.previous||null,staffId:$('#assignmentStaff').value||null,reason:$('#assignmentReason').value});closeModal();toast('베드 담당을 저장했습니다. 진행 시간은 유지됩니다.');}
 if(f.id==='bedNameForm'){await dispatch({type:'RENAME_BED',bedId:f.dataset.bed,label:$('#bedNameInput').value,expectedLabel:f.dataset.previous});closeModal();toast('베드 이름을 변경했습니다. 실제 고유 번호는 유지됩니다.');}
 if(f.id==='quickSettingsForm'){const therapyIds=$$('.quick-setting-item:checked').map(el=>el.value);await dispatch({type:'SET_QUICK_THERAPIES',therapyIds});closeModal();toast('자주 쓰는 치료 버튼 구성을 공유 저장했습니다.');}
 if(f.id==='popupAdmitForm'){await submitPopupAdmission(f);return;}
 if(await opsSubmit(f))return;
 if(work19Away)return;
 if(await work19Submit(f))return;
 if(await staffSubmit(f))return;
 if(f.id==='deskCallForm'){await submitDeskCall(f);return;}
 if(f.id==='admitForm'){if(f.dataset.bed!==selected)throw Error('등록할 베드를 다시 선택하세요.');const chart=$('#chartInput').value.trim(),name=$('#nameInput').value.trim(),body=$('#admitBody').value,note=$('#admitNote').value,therapies=admissionTherapySelection($('#admitForm'));if(state.patients.some(p=>p.chart===chart)){historySearch(chart,{bedId:selected,body,note,quickTherapies:therapies});return;}if(state.patients.some(p=>p.name===name)&&!confirm('같은 이름의 환자가 있습니다. 차트번호 '+chart+'의 새 환자로 별도 등록할까요?'))return;await dispatch({type:'ADMIT',bedId:selected,chart,name,body,note,therapies});renderPanel(true);toast('환자를 등록했습니다. 치료 항목을 추가하세요.');}
 if(f.id==='editPatientForm'){const d=new FormData(f),chart=String(d.get('chart')).trim(),name=String(d.get('name')).trim();if(chart===f.dataset.chart&&name===f.dataset.name){toast('변경된 정보가 없습니다.');return;}if(!confirm('환자 정보를 '+name+' / 차트번호 '+chart+'로 정정할까요? 같은 환자의 과거 이력에도 정정된 정보가 표시됩니다.'))return;await dispatch({type:'UPDATE_PATIENT',patientId:f.dataset.id,chart,name,reason:d.get('reason'),expectedChart:f.dataset.chart,expectedName:f.dataset.name});closeModal();renderPanel(true);toast('환자 정보와 이력의 표시 정보를 정정했습니다. 수정 내역도 보존했습니다.');}
 if(f.id==='clinicForm'){const d=new FormData(f);await dispatch({type:'SET_CLINIC',...Object.fromEntries(d),expectedUpdatedAt:Number(f.dataset.version)});closeModal();toast('병원 정보를 저장했습니다. 환자 기록은 그대로 유지됩니다.');}
 if(f.id==='newTherapyForm'){const d=new FormData(f);await dispatch({type:'SAVE_THERAPY',name:d.get('name'),defaultMode:d.get('defaultMode'),icon:d.get('icon'),color:d.get('color'),seconds:Number(d.get('minutes'))*60});showTherapies();}
 if(f.id==='mobilePushProfile'){await saveMobileProfile(f);return;}
 if(f.id==='loginForm'){const btn=f.querySelector('button');btn.disabled=true;try{const d=new FormData(f);await api('/api/auth/login',{method:'POST',body:JSON.stringify({email:d.get('email'),password:d.get('password')})});await loadCurrentUser();if(!currentUser)throw new Error('로그인 확인에 실패했습니다. 다시 시도하세요.');await refresh();closeModal();connectEvents();renderAccessControls();toast('로그인했습니다.');await openMobileLink();await openQuickWorkLink();}finally{btn.disabled=false;}}
 }catch(e){fail(e);}});
document.addEventListener('input',e=>{if(['deskCallName','deskCallTemplate'].includes(e.target.id))updateDeskCallPreview();if(e.target.id==='alarmVolume'){alarmPrefs.volume=Number(e.target.value);$('#alarmVolumeValue').textContent=alarmPrefs.volume+'%';persistAlarmPrefs();}});
document.addEventListener('change',async e=>{try{
 if(await displaySettingsChange(e))return;
 if(await appointmentChange(e))return;
 if(IS_TRAINING&&e.target.type==='file'){e.target.value='';throw new Error('교육 화면에는 실제 파일을 가져오지 않습니다.');}
 if(['boardColumns','displayColumns'].includes(e.target.id)){fitEightEnabled=false;try{deviceStorage.setItem('pt-fit-eight-v1919','off');}catch{}displayPrefs.columns=e.target.value;savePrefs();applyPresentation();renderBoard();renderReport();}
 if(['textScale','displayScale'].includes(e.target.id)){displayPrefs.fontScale=Number(e.target.value);savePrefs();applyPresentation();renderBoard();renderPanel(true);}
 if(e.target.id==='reportView'){reportMode=['journal','summary','detail'].includes(e.target.value)?e.target.value:'journal';showReport();}
 if(e.target.id==='journalEndDate'){try{J.dates(reportDate,e.target.value);journalTo=e.target.value;renderReport();}catch(err){e.target.value=journalRange().to;throw err;}}
 if(e.target.id==='sideAppointmentDate'){sideAppointmentDate=e.target.value||C.day(now());renderSideAppointments();}
 if(e.target.id==='journalOnlyDischarged'){journalOnlyDischarged=e.target.checked;renderReport();}
 if(e.target.id==='journalHeaders')journalHeaders=e.target.checked;
 if(e.target.id==='closingDate'){showClosing(e.target.value);}
 if(['checkEquipment','checkBackup'].includes(e.target.id))refreshClosing();
 if(e.target.id==='exportOriginal'){if(e.target.checked&&!confirm('가림 모드지만 원본 환자명·차트번호와 메모를 포함해 내보낼까요?')){e.target.checked=false;return;}exportOriginal=e.target.checked;renderReport();}

 if(e.target.id==='timerBasis'){const t=state.sessions.find(t=>t.id===e.target.dataset.id);if(!t)return;const secs=e.target.value==='total'?t.plannedSec:Math.ceil(C.remaining(t,now())/1000);$('#timerMinutes').value=Math.floor(secs/60);$('#timerSeconds').value=secs%60;}
 if(e.target.id==='alarmVolume'){alarmPrefs.volume=Number(e.target.value);persistAlarmPrefs();if(soundEnabled)alarmPlayer.preview();}

 if(['reportDate','fullReportDate'].includes(e.target.id)){reportDate=e.target.value||C.day(now());reportFollowToday=reportDate===C.day(now());journalTo=reportDate;if(modalKind==='report')showReport();else renderReport();}
 if(e.target.id==='backupFile'){const file=e.target.files[0];if(file)await previewBackup(file);}
 }catch(err){fail(err);}});
document.addEventListener('keydown',e=>{const h=e.target.closest('[data-drag]');if(e.key==='Escape'&&drag){e.preventDefault();cancelDrag();return;}if(h&&['ArrowLeft','ArrowRight','ArrowUp','ArrowDown','Home','End'].includes(e.key)){e.preventDefault();const ids=orderedAreaBeds().map(b=>b.id),index=ids.indexOf(h.dataset.drag);const offset={ArrowLeft:-1,ArrowRight:1,ArrowUp:-presentationColumns,ArrowDown:presentationColumns}[e.key]||0;const target=e.key==='Home'?0:e.key==='End'?ids.length-1:index+offset;if(target<0||target>=ids.length)return;void saveBedOrder(P.swap(ids,h.dataset.drag,target),h.dataset.drag);}else if(e.target.matches('[role=button][data-action]')&&['Enter',' '].includes(e.key)){e.preventDefault();e.target.click();}else if(e.key==='Enter'&&e.target.id==='historyQuery'){e.preventDefault();historySearch(e.target.value.trim(),historyContext);}});
document.addEventListener('pointerdown',e=>{const h=e.target.closest('[data-drag]');if(!h||e.button!==0||busy||largeView)return;const card=h.closest('.bed-card,.rb-card');drag={id:h.dataset.drag,handle:h,card,pointerId:e.pointerId,index:null,startX:e.clientX,startY:e.clientY,moved:false};card.classList.add('dragging');h.setPointerCapture(e.pointerId);h.setAttribute('aria-grabbed','true');e.preventDefault();});
document.addEventListener('pointermove',e=>{if(!drag||e.pointerId!==drag.pointerId)return;drag.moved ||=Math.hypot(e.clientX-drag.startX,e.clientY-drag.startY)>6;paintBedDragTarget(e.clientX,e.clientY);if(drag.moved)trackBoardDragScroll(e.clientX,e.clientY);});
document.addEventListener('pointerup',e=>{if(!drag||e.pointerId!==drag.pointerId)return;paintBedDragTarget(e.clientX,e.clientY);const d=drag;cancelDrag(false);if(d.moved&&d.index!==null){void saveBedOrder(P.swap(orderedAreaBeds().map(b=>b.id),d.id,d.index),d.id);}else renderBoard();});
document.addEventListener('pointercancel',()=>cancelDrag());
// Queue cards use native HTML drag-and-drop on desktop; mobile/keyboard uses "배정".
document.addEventListener('dragstart',e=>{const ticket=e.target.closest('[data-queue-drag]');if(!ticket)return;const q=(state.queue||[]).find(q=>q.id===ticket.dataset.queueDrag&&q.status==='waiting');if(!q||!e.dataTransfer){e.preventDefault();return;}queueDragId=q.id;e.dataTransfer.effectAllowed='move';e.dataTransfer.setData('text/plain','CARE-BOARD-WAITING-TICKET');ticket.classList.add('waiting-dragging');});
document.addEventListener('dragover',e=>{if(!queueDragId)return;const target=e.target.closest('[data-queue-drop="true"]');document.querySelectorAll('#board > .queue-drop-target').forEach(el=>el.classList.remove('queue-drop-target'));if(!target)return;const b=state.beds.find(b=>b.id===target.dataset.bed);if(!b||b.visitId||(b.readiness||'ready')!=='ready')return;e.preventDefault();e.dataTransfer.dropEffect='move';target.classList.add('queue-drop-target');});
document.addEventListener('drop',e=>{const id=queueDragId;queueDragId=null;document.querySelectorAll('#board > .queue-drop-target').forEach(el=>el.classList.remove('queue-drop-target'));document.querySelectorAll('.waiting-dragging').forEach(el=>el.classList.remove('waiting-dragging'));if(!id)return;const target=e.target.closest('[data-queue-drop="true"]');if(!target)return;e.preventDefault();const b=state.beds.find(b=>b.id===target.dataset.bed);if(!b||b.visitId||(b.readiness||'ready')!=='ready'){toast('빈 베드만 배정할 수 있습니다.',true);return;}assignQueue(id,b.id);});
document.addEventListener('dragend',()=>{queueDragId=null;document.querySelectorAll('#board > .queue-drop-target').forEach(el=>el.classList.remove('queue-drop-target'));document.querySelectorAll('.waiting-dragging').forEach(el=>el.classList.remove('waiting-dragging'));});

$('#modal').addEventListener('cancel',e=>{if(modalKind==='login'&&authenticatedMode()&&!currentUser)e.preventDefault();});
$('#modal').addEventListener('close',()=>{if($('#modal').open)return;shortVisitReview=null;shortVisitBypass=null;resetTranslation();if(modalKind==='clinic'){workflowEpoch++;logoDraft='';logoBusy=false;}if(modalKind==='register-editor')registerEditor=null;discardAppearancePreview();clientDirty=false;void clientHeartbeat(true);modalKind='';exportOriginal=false;alarmPlayer.stopPreview();updateMobileNav();});$('#alarmModal').addEventListener('close',updateMobileNav);$('#alarmModal').addEventListener('cancel',()=>{alarmDismissed=true;syncAlarm();});
function paintTherapistLesson(){
 if(!IS_TRAINING)return;
 const box=$('#trainingGuide');if(!box||box.hidden)return;
 const step=trainingProgress();
 const queued=state.queue.some(row=>row.chart==='TR-0001'&&row.status==='waiting');
 const key=step+'|'+queued;
 if(box.querySelector('.lesson-phases')&&box.dataset.lesson===key)return;
 box.dataset.lesson=key;
 box.querySelector('.lesson-phases')?.remove();box.querySelector('.lesson-intake')?.remove();
 const phase=step<1?0:step<5?1:step<8?2:3;
 const phases=document.createElement('div');phases.className='lesson-phases';phases.setAttribute('aria-label','연습 과정');
 ['접수·배정','치료 진행','퇴실·정리','일지 확인'].forEach((name,i)=>{
  const tag=document.createElement('span');tag.textContent=(i<phase||step===9?'✓ ':'')+name;
  if(i===phase&&step<9)tag.setAttribute('aria-current','step');phases.append(tag);
 });
 box.querySelector('.training-instruction')?.before(phases);
 const next=box.querySelector('.training-controls button:first-child');
 if(step===0){
  const intake=document.createElement('div');intake.className='lesson-intake';
  if(!queued){
   intake.innerHTML=fix34Button('training','가상 환자 접수·호출');
   intake.append('  연습환자 가 · TR-0001을 대기에 등록하세요.');
  }else intake.textContent='✓ 접수·호출 완료. 입실 대기에서 연습환자 가를 선택해 빈 베드에 배정하세요.';
  phases.after(intake);
  const instruction=box.querySelector('.training-instruction');
  if(instruction)instruction.innerHTML=queued?'<b>1 / 9 · 베드 배정</b><br>대기 환자의 이름과 차트번호를 확인한 뒤 빈 베드를 선택하세요.':'<b>1 / 9 · 접수와 호출</b><br>아래 버튼으로 연습 접수를 시작하세요. 실제 수신 PC에는 알림이 가지 않습니다.';
 }
 if(next){
  next.dataset.action='training-next';delete next.dataset.id;next.hidden=step===9;
  if(step===0&&queued){next.dataset.action='flow-admit';next.dataset.id=state.queue.find(r=>r.chart==='TR-0001'&&r.status==='waiting').id;next.textContent='빈 베드 선택';}
  else if(step<9){next.textContent=['환자 목록 열기','연습 치료 준비','표층열 시작 화면','레이저 체크 화면','종료 알림 확인','Free 사유 입력','퇴실 화면','베드 정리 화면','연습 일지 열기'][step];}
 }
}

let lastClock193=0;
function resumeWork193(){
 if(!booted||IS_TRAINING||!authenticatedMode()||!currentUser||document.hidden)return;
 const actor=currentUser.id,epoch=sessionEpoch;
 const valid=()=>epoch===sessionEpoch&&actor===currentUser?.id&&userCan('edit')&&!document.body.classList.contains('work19-locked');
 void window.RFRecovery188?.resume193?.(actor,b=>api('/api/clinical-status193',{method:'POST',body:JSON.stringify(b)}),toast,valid);
}
function tick(){if(!booted)return;
 const at193=Date.now();if(lastClock193&&(at193-lastClock193>8000||at193<lastClock193)&&!document.hidden){void refresh();resumeWork193()}lastClock193=at193;const delay=$('#fix34DelayLabel');if(delay)delay.textContent=fix34DelayLabel();if(Date.now()-nextLastPaint>=1000){nextLastPaint=Date.now();if(!document.hidden&&window.RFSpeed189&&userCan('view')&&!work19Away){
 const ids189=new Set();window.RFSpeed189.update(relevantAlerts().filter(a=>!a.ackAt&&a.bedId&&!ids189.has(a.bedId)&&ids189.add(a.bedId)).map(a=>({label:a.bedLabel+' · 치료 종료 확인',action:()=>jumpBedStatus(a.bedId)})))}
 careKpiTick();paintAdmissionLabels186();void recoverPendingCalls();void pollSharedDelivery();paintNext();paintAwayUI();paintTeamwork();paintWorkHub();paintManagement();void pollPresence();}updateConnectionBanner();void pollInboxUnread();if(modalKind==='load-board')paintLoadBoard();updateWaitBadges();void pollSafetyBackup();renderTrainingGuide();paintTherapistLesson();void clientHeartbeat();syncMobileStatus();void pollWorkflow();if($('#lastSavedAt'))$('#lastSavedAt').textContent=storageFailure?'저장 오류':lastSync?'마지막 저장 확인 '+time(lastSync):'기록 불러옴';if(revealedPatientId&&Date.now()>=revealUntil){revealedPatientId=null;renderPanel(true);}const n=now();$('#currentDate').textContent=new Date(n).toLocaleDateString('ko-KR',{timeZone:'Asia/Seoul',year:'numeric',month:'long',day:'numeric',weekday:'short'});$('#currentTime').textContent=new Date(n).toLocaleTimeString('ko-KR',{timeZone:'Asia/Seoul',hour:'2-digit',minute:'2-digit',second:'2-digit',hour12:false});
 if(!document.hidden){
 updateReferenceTimers();updateBedSummaries();
 boardUpdateCollapsedTimers();
 for(const el of $$('[data-remain]')){const t=state.sessions.find(t=>t.id===el.dataset.remain);if(!t||!['running','paused','ready'].includes(t.status))continue;if(el.hasAttribute('data-rb-treatment-status')){updateBedBoardTimer(el,t);continue;}const rem=C.remaining(t,n);el.textContent=t.serviceDetails?.kind==='spray'&&!t.serviceDetails.durationMinutes?'시간 입력':fmt(rem);el.closest('.timer')?.classList.toggle('near',C.nearEnd(state,t,n));const progress=document.querySelector('[data-progress="'+CSS.escape(t.id)+'"]');if(progress)progress.style.width=Math.max(0,100-rem/(t.plannedSec*1000)*100)+'%';}
 for(const el of $$('[data-bed-status]')){const b=state.beds.find(b=>b.id===el.dataset.bedStatus);if(b){const [c,label]=bedStatus(b);for(const tone of ['red','amber','green','grey','blue'])el.classList.toggle(tone,tone===c);el.dataset.readiness=b.readiness||'ready';if(el.textContent!==label)el.textContent=label;}}
 paintFlowRefinements();}
 if((IS_TRAINING||config.mode==='local')&&!busy&&(state.sessions.some(t=>t.status==='running'&&t.deadlineAt<=Date.now())||PTBooking.due(state,Date.now())))dispatch({type:'TICK'},{quiet:true}).catch(fail);
 if(reportFollowToday&&reportDate!==C.day(n)){reportDate=C.day(n);renderReport();}
 if(!document.hidden&&n-lastReportPaint>=5000&&(modalKind==='report'||state.sessions.some(t=>t.status==='running')||n-lastReportTick189>60000)){lastReportPaint=n;lastReportTick189=n;renderReport();}
 syncAlarm();
}
async function init(){
 try{
 if(window.__REFOUM_UNIFIED_CONTEXT__?.chatHost&&new URLSearchParams(location.search).get("staffChat")==="window"){await initStaffChatHost();return;}
 document.documentElement.dataset.flowBoot='starting';
 if(!IS_TRAINING)void loadCustomAlarm();
 if(IS_TRAINING){config={mode:'training',pushEnabled:false,uiRevision:'v1.9.193 · 교육',uiFeatures:['bed-detail','preset-editor','ordered-beds','batch-queue','patient-free','updates-menu']};document.body.classList.add('training-mode');state=seedTraining();trainingPreferences.set('pt-board-work-v3',JSON.stringify({privacy:false}));trainingPreferences.set('pt-board-alarm-v12',JSON.stringify({sound:'chime',volume:25}));}
 document.documentElement.dataset.flowBoot='interface';
 loadBedBoard();mountWorkNav();initFitEight();initBedDesign();initAppearance();loadCallStationPrefs();drawIcons();wireSplitResize();try{if(!deviceStorage.getItem(SPLIT_KEY)&&bedBoardPrefs.mode==="standard"){splitPercent=62;applySplitPercent();}}catch{}try{const w=JSON.parse(deviceStorage.getItem('pt-board-work-v3')||'{}');workPrefs={privacy:w.privacy!==false,equipmentCollapsed:w.equipmentCollapsed===true,...C.normalizeRoute(w)};}catch{}try{const saved=deviceStorage.getItem('pt-board-alarm-v12');if(saved)alarmPrefs=PTAlarm.normalize(JSON.parse(saved));else{const old=JSON.parse(deviceStorage.getItem('pt-board-alarm-v2')||'null');alarmPrefs={sound:'clinic',volume:old?.volume===0?0:55};}}catch{}
 try{const savedSide=deviceStorage.getItem('pt-board-side-view-v196');if(['all','journal','appointments','alerts'].includes(savedSide))sidePanelMode=savedSide;}catch{}
 try{desktopManager.setEnabled(JSON.parse(deviceStorage.getItem('pt-board-desktop-v12')||'{}').enabled===true);}catch{}alarmPlayer.configure(alarmPrefs);renderSoundButton();const declared=document.querySelector('meta[name=pt-server-mode]')?.content;if(['cloud','shared-demo','local-secure'].includes(declared))config.mode=declared;try{displayPrefs=P.migrate(JSON.parse(deviceStorage.getItem('pt-board-ui-v1')||'{}'));layout=displayPrefs.layout;savePrefs();}catch{}applyPresentation();
 if(!IS_TRAINING&&(location.protocol==='http:'||location.protocol==='https:')){try{const response=await fetch('./api/config',{cache:'no-store',signal:AbortSignal.timeout(1800)});if(response.ok){const c=await response.json();if(['shared-demo','cloud','local-secure'].includes(c.mode))config=c;}}catch{}}
 try{
  if(IS_TRAINING){C.validate(state);}
  else if(config.mode==='local'){db=await openDB();state=await dbGet('board','current');if(!state){state=C.createState(Date.now(),true);await dbReplace(state);}C.validate(state);if(state.schemaVersion<C.VERSION||!V17.currentCatalog(state)){state=await localCommand({type:'TICK'});}try{broadcast=new BroadcastChannel('pt-board-updates');broadcast.onmessage=async()=>{if(busy)return;const next=await dbGet('board','current');if(next&&next.revision!==state.revision)applyState(next);};}catch{}}
  else {await loadCurrentUser();if(currentUser&&!userCan('view'))state=C.createState();else{const r=await api('/api/state');state=r.state;rememberSnapshot187(r);syncClock(r.serverTime);lastSync=Date.now();}connectEvents();}
 }catch(e){if(authenticatedMode())showLogin();else{fail(e);if(config.mode==='local'){$('#storageMessage').textContent=e.message;return;}online=false;}}
 document.documentElement.dataset.flowBoot='session';
 selected=state.beds[0]?.id;booted=true;if(config.mode==='local')lastSync=Date.now();await loadCurrentUser();render();tick();processAlerts();setInterval(tick,500);setInterval(refresh,5000);
 if(!IS_TRAINING&&config.mode!=='local'&&'serviceWorker'in navigator&&window.isSecureContext){const link=document.createElement('link');link.rel='manifest';link.href='./manifest.webmanifest';document.head.append(link);navigator.serviceWorker.register('./sw.js').catch(()=>toast('알림 서비스 등록 실패: 바탕화면 알림 설정을 확인하세요.',true));}
 if(!IS_TRAINING)navigator.serviceWorker?.addEventListener('message',e=>{if(e.data?.type==='focus-bed'){if(e.data.test)toast('RE:FOUM 푸시 테스트를 확인했습니다.');else if(currentUser)showMobilePushStatus('unavailable');}else void mobileWorkerMessage(e.data,e.ports?.[0]).catch(fail);});
 window.addEventListener('resize',()=>{cancelDrag(false);renderBoard();renderReport();scheduleFitLines();});if('ResizeObserver'in window){const observer=new ResizeObserver(()=>{applyPresentation();scheduleFitLines();});observer.observe($('.room-scroll'));}
 document.documentElement.dataset.flowBoot='ready';
 await openMobileLink();await openQuickWorkLink();
 setTimeout(resumeWork193,2200);
 window.addEventListener('online',()=>{refresh();updateStorage();resumeWork193()});window.addEventListener('offline',()=>{if(config.mode!=='local')online=false;updateStorage();});document.addEventListener('visibilitychange',()=>{if(document.hidden){revealedPatientId=null;revealUntil=0;if(workPrefs.privacy)renderPanel(true);}else{refresh();tick();resumeWork193()}});
 }catch(e){document.documentElement.dataset.flowBoot=(document.documentElement.dataset.flowBoot||'starting')+'-error';throw e;}
}
document.addEventListener('click',e=>{const tray=$('#toolsTray');if(tray?.open&&!tray.contains(e.target))tray.open=false;});
document.addEventListener('keydown',e=>{if(e.key==='Escape')$('#toolsTray').open=false;if(e.key==='Escape'&&!$('#modal').open&&!$('#alarmModal').open&&!drag)closePanel();});
document.addEventListener('click',e=>{
 const t=e.target.closest?.('#workServerSummary');
 if(!t||!window.RFRecovery188||!booted||config.mode!=='local-secure'||!currentUser||!userCan('view')||work19Away||e.target.closest('svg'))return;
 // Clicking the label opens diagnostics; the chevron retains the connection menu.
 e.preventDefault();e.stopPropagation();
 window.RFRecovery188.health(manual=>api('/api/health188'+(manual?'?check=1':'')),()=>showFlowSaveDetail().catch(fail))
},true);
window.addEventListener('beforeunload',e=>{if((clientDirty||hasFrontdeskCallDraft())&&!IS_TRAINING){e.preventDefault();e.returnValue='';}});
/*__EFFICIENCY_UI__*/
/*__STAFF_TOOLS__*/
/*__MOBILE_PUSH_UI__*/
/*__MOBILE_WORKFLOW__*/
/*__CARE_AREAS__*/
/*__PATIENT_TRANSLATION__*/
/*__WORKHUB_UI__*/
/*__TEAMWORK_UI__*/
/*__TIMELINE_AWAY__*/
// A short, renewable native lease: stopping the receiver restores web end sound.
let nativeEndContext='',nativeEndAttempt=0,nativeEndBusy=false,nativeEndEpoch=0;
const nativeEndFirst=new Map(),nativeEndUntil=new Map();
function nativeTreatmentSoundPending(alerts){
 const device=deviceStorage.getItem('refoum-native-device');
 if(!device||!currentUser||!queueCallCanUse())return alerts.length>0;
 const context=JSON.stringify([device,currentUser.id,queueCallStation]);
 if(context!==nativeEndContext){nativeEndContext=context;nativeEndEpoch++;nativeEndBusy=false;nativeEndAttempt=0;nativeEndFirst.clear();nativeEndUntil.clear();}
 const stamp=Date.now(),active=new Set(alerts.map(a=>'treatment:'+a.id));
 for(const id of nativeEndFirst.keys())if(!active.has(id)){nativeEndFirst.delete(id);nativeEndUntil.delete(id);}
 for(const id of active)if(!nativeEndFirst.has(id))nativeEndFirst.set(id,stamp);
 if(active.size&&!nativeEndBusy&&stamp-nativeEndAttempt>=2000){nativeEndBusy=true;nativeEndAttempt=stamp;const epoch=nativeEndEpoch;void api('/api/treatment-native-status?device='+encodeURIComponent(device)+'&station='+encodeURIComponent(queueCallStation)).then(r=>{if(epoch!==nativeEndEpoch||currentUser?.id!==JSON.parse(context)[1])return;nativeEndUntil.clear();for(const row of r.receipts||[])nativeEndUntil.set(row.id,Date.now()+Math.min(9000,Math.max(0,row.remainingMs||0)));}).catch(()=>{if(epoch===nativeEndEpoch){nativeEndUntil.clear();for(const id of active)nativeEndFirst.set(id,0);}}).finally(()=>{if(epoch===nativeEndEpoch)nativeEndBusy=false;});}
 return [...active].some(id=>stamp-nativeEndFirst.get(id)>=8000&&(nativeEndUntil.get(id)||0)<=stamp);
}

/*__MANAGEMENT_UI__*/
/*__WORK19__*/
/*__QUICK_WORK_FLOW__*/
/*__BED_BOARD_UI__*/
/*__HYBRID_CORE__*/
/*__HYBRID_UI__*/
/*__POPUP_R7__*/
/*__LAYOUT_UI_R8__*/
/*__INTERACTION_UI_R9__*/
// The shortcut and "after registration" choice share one review screen.
if(typeof showQueueCallReview==='function'){
const existingQueueReview186=showQueueCallReview;
showQueueCallReview=function(id){
 if(callWorkplace()!=='therapy'||IS_TRAINING)return existingQueueReview186(id);
 const q=state.queue.find(x=>x.id===id&&x.status==='waiting');
 if(!q||!admitUI186()||!admitTherapy186())throw Error('물리치료실 수신 장소와 호출 권한을 확인하세요.');
 openModal('안내데스크 입실 요청','<h3>'+esc(displayName(q.name))+' · 차트 '+esc(displayChart(q.chart))+'</h3><p>물리치료실로 안내를 요청합니다.</p>'+requestState186(q)+'<div class="modal-footer"><button class="btn" data-action="work-queue-nav">대기목록</button>'+admissionButton186(q)+'</div>','speed-call');
};
}
if(typeof window!=='undefined')window.rfCareFlow180=()=>currentUser&&booted&&!IS_TRAINING?{owner:currentUser.role==='owner',id:currentUser.id,station:queueCallStation,version:RELEASE_VERSION,permit:authenticatedMode()&&!work19Away&&userCan('call')&&userCan('view'),edit:userCan('edit'),privacy:!!workPrefs.privacy||!!work19Away,refresh,stateRevision:state.revision}:null;
if(typeof window!=='undefined')window.RFWard188?.bind(()=>({
 state,now,sessionEpoch,showFlowAdmission,showNextUndo,toast,bedTitle,
 timers:bed=>getBedRows(bed).filter(t=>C.trackingMode(t)==='timer'&&['ready','paused'].includes(t.status)),
 revertible:bed=>getBedRows(bed).filter(t=>C.canUndoStart191(t,nextActor(),now())),
 start:(b,ids)=>dispatch({type:'START_ALL',bedId:b.id,visitId:b.visitId,selected191:ids,expectedRevision:state.revision}),
 undoStart:(b,t,reason)=>dispatch({type:'UNDO_START191',bedId:b.id,visitId:b.visitId,sessionId:t.id,startedAt:t.runStartedAt,reason,expectedRevision:state.revision}),
 can:!!(booted&&(!authenticatedMode()||currentUser)&&userCan('edit')&&!work19Away&&!workPrefs.privacy&&!largeView),
 undo:()=>NEXT.undoStatus(state,nextActor(),now())
}));
init().catch(fail);
})();
