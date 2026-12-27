function activeNamesakeChart(row){
 if(!row?.chart||workPrefs.privacy||!userCan('view'))return false;
 const differs=p=>p?.name===row.name&&p.chart&&p.chart!==row.chart;
 return state.queue.some(q=>q.status==='waiting'&&differs(q))||
  (state.beds||[]).some(b=>b.visitId&&differs(state.patients.find(p=>p.id===b.patientId)));
}
// v1.9.26: dedicated staff front desk; all deliveries use existing authenticated routes.
const FRONTDESK_HOME_KEY='pt-board-home-v1926';
function frontdeskInitialMode(search,storage){const view=new URLSearchParams(search).get('view');if(view)return view==='frontdesk'||view==='reception';try{return storage.getItem(FRONTDESK_HOME_KEY)==='frontdesk';}catch{return false;}}
let frontdeskMode=frontdeskInitialMode(location.search,deviceStorage);
function manualInitialMode(search,storage){const view=new URLSearchParams(search).get('view');if(view)return view==='manual';try{return storage.getItem(FRONTDESK_HOME_KEY)==='manual';}catch{return false;}}
let manualWorkMode=manualInitialMode(location.search,deviceStorage);
const frontdeskPending=new Set(),frontdeskCooldowns=new Map();
let frontdeskTarget='therapy';
let frontdeskResult=null,frontdeskMountUser='',frontdeskLastPaint=0;
function frontdeskFresh(){return IS_TRAINING||config.mode==='local'?false:online&&lastSync&&Date.now()-lastSync<15000;}
function frontdeskCanCall(){return !IS_TRAINING&&queueCallCanUse()&&userCan('call')&&online&&!maintenanceStatus.active&&!versionMismatch;}
function frontdeskCooldown(key,until){if(until){frontdeskCooldowns.set(key,until);if(frontdeskCooldowns.size>500)for(const [k,t] of frontdeskCooldowns)if(t<Date.now())frontdeskCooldowns.delete(k);}return Math.max(0,Math.ceil(((frontdeskCooldowns.get(key)||0)-Date.now())/1000));}
function frontdeskQueueWait(q){return Math.max(0,Math.floor(C.waited191(q,now())/60000));}
function frontdeskReset(){frontdeskPending.clear();frontdeskCooldowns.clear();frontdeskResult=null;frontdeskMountUser='';$('#fdConnection')?.remove();$('#workLegacyControls nav[aria-label="안내데스크 메뉴"]')?.remove();$('#frontdeskSurface')?.remove();document.body.classList.remove('frontdesk-mode');}
function frontdeskUrl(view){const u=new URL(location.href);u.searchParams.set('view',view);u.searchParams.delete('bed');return u.pathname+u.search;}
function frontdeskHomeSelected(){try{return deviceStorage.getItem(FRONTDESK_HOME_KEY)==='frontdesk';}catch{return false;}}
function frontdeskSetHome(on){deviceStorage.setItem(FRONTDESK_HOME_KEY,on?'frontdesk':'board');paintFrontdesk(true);toast(on?'이 PC는 다음 접속부터 안내데스크 화면으로 시작합니다.':'이 PC 기본화면을 치료실 현황판으로 되돌렸습니다.');}
function frontdeskNotice(kind,text,detail=''){frontdeskResult={kind,text,detail,at:Date.now()};paintFrontdesk(true);}
function frontdeskQueueRows(){if(!userCan('view'))return [];return (state.queue||[]).filter(q=>q.status==='waiting'&&(!q.away||q.admission186?.status==='away')).sort((a,b)=>(a.careSort??a.createdAt)-(b.careSort??b.createdAt)||a.id.localeCompare(b.id));}
function frontdeskQueueHTML(){const rows=frontdeskQueueRows(),allowed=frontdeskCanCall()&&frontdeskFresh();if(!userCan('view'))return '<p class="fd-empty">대기목록 조회 권한이 없습니다. 위에서 이름을 입력하거나 일반 대기 알림을 보내세요.</p>';
 return rows.map((q,i)=>{const key='queue:'+q.id,secs=Math.max(frontdeskCooldown(key),Math.max(0,Math.ceil(((q.lastCalledAt||0)+15000-now())/1000))),pending=frontdeskPending.has(key),disabled=!allowed||secs>0||pending||!!q.away;
 const request=typeof requestRow186==='function'?requestRow186(q):null;
 const active=request&&['moving','sent','away'].includes(request.status);
 return `<article class="fd-patient"><span class="fd-order">${i+1}</span><div class="fd-patient-copy"><strong>${esc(displayName(q.name))}${activeNamesakeChart(q)?' · '+esc(displayChart(q.chart)):''}${typeof fix34WaitReason==='function'?fix34WaitReason(q):''}</strong>${identityBadge(q.chart,q.name)}<p>차트 ${esc(displayChart(q.chart))} · ${frontdeskQueueWait(q)}분 대기${q.automatic?' · 내원 확인 필요':''}</p>${request?requestState186(q):q.lastCalledAt?`<small>최근 호출 ${esc(time(q.lastCalledAt))} · <span data-shared-call-status="${esc(q.id)}">${esc(typeof sharedCallStatus==='function'?sharedCallStatus(q):FLOW.callLabel(q))}</span>${esc(FLOW.responseLabel(state,q.callResponse?.calledAt===q.lastCalledAt?q.callResponse:null))}</small>`:'<small>아직 호출하지 않음</small>'}${effQueueTools(q)}${awayButton(q)}</div>${active?admissionButton186(q):`<button type="button" class="fd-patient-call" data-action="frontdesk-queue-call" data-id="${esc(q.id)}" ${disabled?'disabled':''} aria-label="${esc(displayName(q.name))} ${esc(stationName(frontdeskTarget))}에 대기 알림 보내기">${pending?'전송 중…':secs?'재알림 '+secs+'초 후':stationName(frontdeskTarget)+'에 알림'}<small>${pending||secs?'중복 호출 방지':'한 번 누르면 바로 전송'}</small></button>`}</article>`;}).join('')||'<p class="fd-empty">등록된 대기 환자가 없습니다. 위에서 이름으로 알림을 보내거나 대기 환자를 등록하세요.</p>';
}
function frontdeskBedHTML(b,fresh){
 const ready=!b.occupied&&b.readiness==='ready';
 const visitId=state.beds.find(x=>x.id===b.id)?.visitId;
 const away=state.visits.find(v=>v.id===visitId)?.away;
 const status=away?'자리 비움':!b.occupied?ready?'사용 가능':b.readiness==='cleaning'?'정리 필요':'점검 중':b.pending?'종료 확인 중':'사용 중';
 const detail=!fresh?'연결 · 동기화 확인 필요':!b.occupied?ready?'입실 배정 가능':'치료실 확인 필요':b.pending?'치료실에서 종료 확인 필요':'치료 진행 중';
 return `<article class="fd-bed ${ready?'available':b.pending?'pending':''} ${fresh?'':'stale'}"><b>${esc(b.label)}</b><span class="fd-bed-status">${esc(status)}</span><p class="fd-bed-detail">${detail}</p>${visitId&&fresh?work19EtaMarkup(visitId):''}${b.occupied&&b.uncertain?'<small>미시작 · 미체크 또는 일시정지 있음</small>':''}</article>`;
}
function mountFrontdesk(){let el=$('#frontdeskSurface');if(el)return el;el=document.createElement('main');el.id='frontdeskSurface';el.setAttribute('aria-label','안내데스크 전용 호출 화면');($('#flowToolMain')||document.body).append(el);
 el.innerHTML=`<header class="fd-header"><div><span class="fd-eyebrow">RE:FOUM FLOW · 안내데스크</span><div class="fd-title-row"><h1>치료실에 알림 보내기</h1><label class="fd-target-picker" for="fdCallTarget"><span>호출 받을 구역</span><select id="fdCallTarget">${areaOptions(frontdeskTarget)}</select></label></div><p id="fdClinicName"></p><label class="fd-desk-look"><span>디자인</span><select id="fdDeskLook"><option value="standard">현재 디자인</option><option value="radiology">방사선실 스타일</option></select></label></div><nav aria-label="안내데스크 메뉴"><button class="btn" data-action="today-bookings">오늘 예약</button><button class="btn" data-action="frontdesk-home" id="fdHomeButton">이 PC 기본화면으로</button><button class="btn" data-action="toggle-privacy" id="fdPrivacyButton">환자명 가림</button><button class="btn" data-action="desk-call-open">맞춤 메시지</button><button class="btn" data-action="work-call-settings">호출 소리 · 수신</button><button class="btn" data-action="logout">로그아웃</button></nav></header>
 <div id="fdConnection" class="fd-connection"></div><div id="fdCallResult" class="fd-result" role="status" aria-live="polite" hidden></div>
 <section class="fd-call-grid" aria-label="빠른 호출"><button type="button" class="fd-general-call" data-action="frontdesk-general-call" id="fdGeneralButton"><span class="fd-call-icon" aria-hidden="true">${icon('bell')}</span><strong>대기 환자 알림</strong><span>물리치료실에 바로 알립니다</span><small>환자명 없이 일반 대기 알림 전송</small></button>
 <form id="frontdeskQuickForm" class="fd-quick-form" autocomplete="off"><div><span class="fd-eyebrow">이름으로 바로 알림</span><h2>환자 이름만 입력하세요</h2></div><label for="fdQuickName">환자 이름</label><div class="fd-name-row"><input id="fdQuickName" maxlength="40" autocomplete="off" placeholder="예: 홍길동" required><button class="fd-name-send" id="fdNameSend" type="submit">물리치료실에 알림</button></div><p>“<span id="fdNamePreview">환자</span>님 물리치료 대기 중입니다.”</p><small>알림을 보내면 대기에 자동 등록됩니다. 기존 환자는 차트번호만 확인하세요.</small></form></section>
 <div class="fd-stats"><strong id="fix34DeskDelay"></strong>${fix34Button('desk','치료 없는 방문')} ${fix34Button('eta-mode','종료 표시 전환')}<button class="fd-register-primary" data-action="queue" id="fdRegisterQueue">${icon('plus')}대기 환자 등록</button><span>등록 대기 <b id="fdWaitingCount">0</b>명</span><span>사용 가능 <b id="fdAvailableCount">0</b>베드</span><button class="btn" data-action="frontdesk-refresh">새로고침</button>${admissionHistory186()}<button type="button" class="text-btn" data-action="work19-restores">취소한 대기 복구</button></div>
 <div id="fdResponseSummary" class="notice" hidden></div><div class="fd-main-grid"><section class="fd-box"><div class="fd-box-title"><h2>대기 환자 리스트</h2><span>환자 확인 후 오른쪽 버튼</span></div><div id="fdQueueList" class="fd-queue-list"></div></section><aside class="fd-box fd-room-box" aria-label="치료실별 베드 현황"><div class="fd-box-title"><h2>치료실별 베드 현황</h2><button type="button" class="btn small" data-action="work19-finish">종료 예정 검색</button></div><p class="fd-room-hint">진행 중인 치료와 미시행 치료의 설정 시간을 기준으로 표시합니다.</p><div id="fdBedSummary" class="fd-bed-summary"></div><details><summary>이 PC에서 안내받기 설정</summary><p>물리치료실이 안내데스크로 보낸 호출을 받습니다.</p><button class="btn" data-action="toggle-call-voice" id="fdVoiceButton">이 PC 음성 수신 켜기</button><button class="btn" data-action="enable-call-desktop" id="fdDesktopButton">바탕화면 팝업 허용</button></details></aside></div>
 <footer class="fd-footer">호출 대상: 물리치료실 · 호출 버튼은 입실·치료 시작을 실행하지 않습니다. <span id="fdVersion">Fix61</span></footer>`;
 applyDeskLook();return el;
}
function paintFrontdesk(force=false){
 if(!frontdeskMode||!booted)return;
 if(authenticatedMode()&&!currentUser){frontdeskReset();return;}
 if(!force&&Date.now()-frontdeskLastPaint<700)return;frontdeskLastPaint=Date.now();
 const identity=currentUser?.id||'demo';if(frontdeskMountUser&&frontdeskMountUser!==identity)frontdeskReset();frontdeskMountUser=identity;
 mountFrontdesk();const delay=$('#fix34DeskDelay');if(delay&&typeof fix34DelayLabel==='function')delay.textContent=fix34DelayLabel();placeWorkStatusMessages();document.body.classList.add('frontdesk-mode');
 $('#fdClinicName').textContent=state.settings.clinicName;const targetSelect=$('#fdCallTarget');const options=areaOptions(frontdeskTarget);if(targetSelect.innerHTML!==options)targetSelect.innerHTML=options;$('#fdGeneralButton > span:not(.fd-call-icon)').textContent=stationName(frontdeskTarget)+'에 바로 알립니다';$('#frontdeskQuickForm p').textContent='“'+quickCallDefaults('frontdesk').template.replace('{name}',()=>$('#fdQuickName').value||'환자')+'”';const can=frontdeskCanCall(),view=userCan('view'),fresh=frontdeskFresh();
 const status=$('#fdConnection');status.className='fd-connection '+(can&&(fresh||!view)?'connected':'warning');status.textContent=IS_TRAINING?'교육 화면 · 실제 호출은 전송하지 않습니다.':!queueCallCanUse()?'직원 계정으로 병원 서버에 로그인해야 호출할 수 있습니다.':maintenanceStatus.active||versionMismatch?'업데이트 점검 또는 화면 버전 변경 · 호출 잠시 중지':!online?'서버 연결 끊김 · 호출 전 연결을 확인하세요.':!userCan('call')?'조회 전용 · 환자 호출 권한이 필요합니다.':view&&!fresh?'최신 대기목록 확인 중 · 일반·이름 알림은 전송 가능':`물리치료실로 전송 · ${lastSync?'마지막 현황 확인 '+time(lastSync):'이름·일반 알림 사용 가능'}`;
 const result=$('#fdCallResult');result.hidden=!frontdeskResult;if(frontdeskResult){result.className='fd-result '+frontdeskResult.kind;result.innerHTML=`<strong>${esc(frontdeskResult.text)}</strong><span>${esc(frontdeskResult.detail)}</span><small>${esc(time(frontdeskResult.at))}</small><button class="btn small" data-action="frontdesk-clear-result">닫기</button>${frontdeskResult.kind==='error'?work19Button('support','지원 정보 복사','call'):''}`;}
 const home=$('#fdHomeButton'),homeOn=frontdeskHomeSelected();home.textContent=homeOn?'기본화면 설정됨 · 해제':'이 PC 기본화면으로';home.setAttribute('aria-pressed',String(homeOn));
 const privacy=$('#fdPrivacyButton');privacy.textContent='환자명 가림 '+(workPrefs.privacy?'ON':'OFF');privacy.setAttribute('aria-pressed',String(workPrefs.privacy));
 const general=$('#fdGeneralButton'),generalSecs=frontdeskCooldown('general');general.disabled=!can||frontdeskPending.has('general')||generalSecs>0;general.querySelector('strong').textContent=frontdeskPending.has('general')?'전송 중…':generalSecs?'재알림 '+generalSecs+'초 후':'대기 환자 알림';
 const nameButton=$('#fdNameSend'),draft=($('#fdQuickName').value||'').normalize('NFC').trim(),nameSecs=frontdeskCooldown('name:'+draft);nameButton.disabled=!can||frontdeskPending.has('manual')||nameSecs>0;nameButton.textContent=frontdeskPending.has('manual')?'전송 중…':nameSecs?'재알림 '+nameSecs+'초 후':stationName(frontdeskTarget)+'에 알림';
 const rows=frontdeskQueueRows(),r=NEXT.reception(state,now());$('#fdWaitingCount').textContent=view?rows.length:'—';$('#fdAvailableCount').textContent=view?r.available:'—';$('#fdRegisterQueue').hidden=!userCan('edit');
 const list=$('#fdQueueList'),active=document.activeElement,inList=list.contains?.(active),scroll=list.scrollTop;const queueMarkup=frontdeskQueueHTML();if(list.__fdMarkup!==queueMarkup){rememberEffFocus();list.innerHTML=queueMarkup;list.__fdMarkup=queueMarkup;list.scrollTop=scroll;paintEfficiency();}
 if(inList&&active?.dataset?.id){const match=[...list.querySelectorAll('[data-id]')].find(x=>x.dataset.id===active.dataset.id);if(match&&!match.disabled)match.focus({preventScroll:true});}
 const responses=$('#fdResponseSummary');if(responses){const rows=view?(state.deskCallStatuses||[]).filter(x=>x.actor===currentUser?.id&&now()-x.at<86400000).slice(-3).reverse():[];responses.hidden=!rows.length;const html=rows.map(x=>'<span>'+esc(time(x.at))+' 맞춤 호출: <strong>'+esc(FLOW.CALL_LABELS[x.status])+'</strong></span>').join(' · ');if(responses.innerHTML!==html)responses.innerHTML=html;}
 const beds=$('#fdBedSummary'),bedMarkup=view?C.CARE_AREAS.map(id=>'<h3 class="fd-area-title">'+esc(stationName(id))+'</h3>'+r.beds.filter(b=>C.bedArea(state.beds.find(x=>x.id===b.id))===id).map(b=>frontdeskBedHTML(b,fresh)).join('')).join(''):'<p>현황 조회 권한 없음</p>';if(beds.__fdMarkup!==bedMarkup){beds.innerHTML=bedMarkup;beds.__fdMarkup=bedMarkup;}
 $('#fdVoiceButton').textContent=queueCallVoiceEnabled?'음성 수신 켜짐 · 끄기':'이 PC 음성 수신 켜기';$('#fdDesktopButton').textContent=queueCallDesktopEnabled?'바탕화면 팝업 켜짐':'바탕화면 팝업 허용';$('#fdDesktopButton').disabled=queueCallDesktopEnabled||!queueCallCanUse();$('#fdVoiceButton').disabled=!queueCallCanUse();
}
async function frontdeskSend(kind,queueId,targetOverride){
 if(!['queue','general'].includes(kind))return frontdeskRegisterWaiting();
 if(!frontdeskCanCall())throw Error('직원 로그인·호출 권한·서버 연결 상태를 확인하세요.');
 let key=kind,body,route,label,q;
 if(kind==='queue'){
  if(!userCan('view')||!frontdeskFresh())throw Error('최신 대기목록을 확인한 뒤 다시 눌러주세요.');
  q=(state.queue||[]).find(x=>x.id===queueId&&x.status==='waiting');if(!q)throw Error('이미 입실했거나 대기목록이 변경된 환자입니다.');
  if(!q.chart||!confirm(displayName(q.name)+' · 차트 '+displayChart(q.chart)+' 확인 후 호출하시겠습니까?'))return;key='queue:'+q.id;if(q.lastCalledAt&&now()-q.lastCalledAt<15000)throw Error('방금 알린 환자입니다. 잠시 후 다시 눌러주세요.');route='/api/queue/call';const target=targetOverride||frontdeskTarget;const chosen=typeof fix34Destination==='function'?await fix34Destination(target):target;if(!chosen)return;body={queueId:q.id,queueChart:q.chart,targetStation:chosen,sourceStation:'frontdesk'};label=displayName(q.name)+'님 대기 알림';
 }else{
  const name=kind==='general'?'대기 환자':String($('#fdQuickName')?.value||'').normalize('NFC').trim();
  if(!name||name.length>40||!/^[\p{L}\p{N} .·'-]+$/u.test(name)||!/\p{L}|\p{N}/u.test(name))throw Error('환자 이름을 확인하세요.');
  key=kind==='general'?'general':'name:'+name;route='/api/desk/announce';body={name,sourceMode:'frontdesk',callKind:'general',template:kind==='general'?'{name}가 있습니다. 확인해 주세요.':'{name}님 '+stationName(frontdeskTarget)+' 대기 중입니다.',targetStation:frontdeskTarget};label=kind==='general'?'일반 대기 알림':displayName(name)+'님 대기 알림';
 }
 if(kind==='manual'){const identity=await resolvePatientCallIdentity(body.name);if(!identity)return false;Object.assign(body,identity,{name:identity.resolvedName||body.name,callKind:'patient',requestId:crypto.randomUUID()});key='chart:'+(body.chart||body.queueChart);}
 const busyKey=kind==='queue'?key:kind==='general'?'general':'manual';if(frontdeskPending.has(busyKey)||frontdeskCooldown(key))return false;
 frontdeskPending.add(busyKey);frontdeskCooldown(key,Date.now()+(kind==='queue'?15000:9000));paintFrontdesk(true);
 try{
  // No automatic retry: an ambiguous response may already have delivered audio.
  const result=await api(route,{method:'POST',body:JSON.stringify(body)});
  if(result.delivered===0){frontdeskNotice('pending','서버 저장 · '+stationName(body.targetStation)+' 수신 연결 대기','현재 연결된 수신 PC가 없습니다. 최근 10분 내 미응답 호출은 재접속 시 복구됩니다. 수신 장소와 로그인을 확인하세요.');}
  else frontdeskNotice('sent',label+' · 서버 전송 완료',kind==='queue'?stationName(body.targetStation)+' 수신 확인 전 · 실제 음성 재생을 확인한 상태는 아닙니다.':`${stationName(body.targetStation)} ${result.delivered}개 연결에 전송 · 실제 음성 재생·읽음 확인 전`);
  if(kind==='queue'){void refresh();}else if(kind==='manual'&&$('#fdQuickName').value.normalize('NFC').trim()===body.name){$('#fdQuickName').value='';if($('#fdNamePreview'))$('#fdNamePreview').textContent='환자';if(frontdeskMode)$('#fdQuickName').focus();}
  return true;
 }catch(e){const uncertain=!e.status&&!e.staleSession;frontdeskNotice('error',uncertain?'전송 결과를 확인하지 못했습니다.':'호출을 보내지 못했습니다.',uncertain?'이미 전달됐을 수 있습니다. 수신 PC를 확인한 뒤 다시 호출하세요.':e.message);throw e;}
 finally{frontdeskPending.delete(busyKey);paintFrontdesk(true);void clientHeartbeat(true);}
}
async function frontdeskAction(a,el){
 if(a==='queue-identity'){showQueueIdentity(el.dataset.id);return true;}
 if(a==='frontdesk-open'){await switchWorkMode('frontdesk');return true;}
 if(a==='toggle-privacy'&&frontdeskMode){togglePrivacy();paintFrontdesk(true);return true;}
 if(a==='frontdesk-home'){frontdeskSetHome(!frontdeskHomeSelected());return true;}
 if(a==='frontdesk-general-call'){await frontdeskSend('general');return true;}
 if(a==='frontdesk-queue-call'){await frontdeskSend('queue',el.dataset.id);return true;}
 if(a==='frontdesk-refresh'){await refresh();paintFrontdesk(true);return true;}
 if(a==='frontdesk-clear-result'){frontdeskResult=null;paintFrontdesk(true);return true;}
 return false;
}
async function frontdeskSubmit(f){if(f.id==='queueIdentityForm'){await saveQueueIdentity(f);return true;}if(f.id!=='frontdeskQuickForm')return false;await frontdeskSend('manual');return true;}
document.addEventListener('input',e=>{if(e.target.id!=='fdQuickName')return;void clientHeartbeat();const el=$('#fdNamePreview');if(el)el.textContent=e.target.value.trim()||'환자';paintFrontdesk(true);});

// v1.9.85: name -> identity confirmation -> atomic queue registration and call.
let frontdeskRegistrationRetry=null;
function queueOriginHTML(q,compact=false){
 const modes={frontdesk:'안내데스크',therapy:'물리치료실',manual:'도수치료실',automatic:'자동 등록',staff:'직원 등록'};
 const origin=q.createdByName||q.createdBy;
 const pending=q.identityStatus==='unresolved';
 return `<div class="queue-origin"><span>${esc(modes[q.sourceMode]||'등록 위치 미기록')}${origin?' · '+esc(origin):''}</span>${pending?'<strong class="queue-identity-pending">차트 확인 필요 · 동명이인 확인</strong>':q.identityStatus==='confirmed'?'<span>차트 확인됨</span>':''}${userCan('edit')?`<button type="button" class="btn small" data-action="queue-identity" data-id="${esc(q.id)}">${pending?'차트 확인':'환자 구분 확인'}</button>`:''}</div>${!compact&&!frontdeskMode&&q.previousTreatment?`<details class="queue-history-preview"><summary>이전 치료 불러옴 · ${esc(E.timestamp(q.previousTreatment.at))}</summary><p>${q.previousTreatment.items.map(x=>esc(x.label||x.therapyId)+(x.trackingMode==='check'?' · 체크':' · '+esc(String(x.seconds/60))+'분')).join(' / ')||'참고할 치료 항목 없음'}</p><small>이전 방문 참고용 · 오늘 치료 확인 후 배정</small>${q.identityPatientId?`<button type="button" class="btn small" data-action="patient-history" data-id="${esc(q.identityPatientId)}">이전 치료기록 보기</button>`:''}</details>`:''}`;
}
function flowIdentityQuestion(name,chart,index=0,total=1){
 return new Promise(resolve=>{
  const d=document.createElement('dialog');d.className='flow-identity-dialog';d.setAttribute('aria-labelledby','flowIdentityTitle');
  d.innerHTML=`<form method="dialog"><p class="muted">기존 환자 확인${total>1?' · '+(index+1)+' / '+total:''}</p><h2 id="flowIdentityTitle">차트번호 ${esc(chart)}이 맞나요?</h2><p>${esc(name)}${total>1?' · 같은 이름의 환자가 여러 명 있습니다.':''}</p><p class="small">맞으면 이전 기록과 연결됩니다. 다르면 ${index+1<total?'다음 차트번호를 확인합니다.':'치료실에서 차트를 확인합니다.'}</p><div class="flow-identity-actions"><button value="cancel" class="btn">취소</button><button value="different" class="btn">다름</button><button value="same" class="btn primary" autofocus>맞음</button></div></form>`;
  d.addEventListener('submit',e=>{e.preventDefault();e.stopPropagation();d.close(e.submitter?.value||'cancel');});d.addEventListener('keydown',e=>{if(e.key==='Escape')e.stopPropagation();});
  document.body.append(d);d.addEventListener('close',()=>{const answer=d.returnValue;d.remove();resolve(answer==='same'?true:answer==='different'?false:null);},{once:true});d.showModal();
 });
}
async function frontdeskRegisterWaiting(){
 if(!frontdeskCanCall())throw Error('직원 로그인·호출 권한·연결을 확인하세요.');
 if(frontdeskPending.has('manual'))return false;
 const name=String($('#fdQuickName')?.value||'').normalize('NFC').trim();
 if(!name||name.length>40||!/^[\p{L}\p{N} .·'-]+$/u.test(name)||!/[\p{L}\p{N}]/u.test(name))throw Error('환자 이름을 확인하세요.');
 
 frontdeskPending.add('manual');paintFrontdesk(true);let submitting=false;
 try{
  let body=(frontdeskRegistrationRetry?.chart===name||frontdeskRegistrationRetry?.name===name)&&frontdeskRegistrationRetry.targetStation===frontdeskTarget?frontdeskRegistrationRetry:null;
  if(frontdeskRegistrationRetry&&!body)throw Error('이전 호출의 환자와 수신 장소로 전송 결과를 먼저 확인하세요.');
  if(body&&window.prompt('이전 호출 재확인 · 환자 차트번호를 입력하세요.')?.trim()!==(body.chart||body.queueChart))return false;
  if(!body){
   const identity=await resolvePatientCallIdentity(name);if(!identity)return false;const {resolvedName,...ref}=identity,template=readWorkplaceCalls().frontdesk?.template;body={name:resolvedName||name,...ref,sourceMode:'frontdesk',targetStation:frontdeskTarget,...(validDeskTemplate(template)?{template}:{}),requestId:crypto.randomUUID()};
  }
  frontdeskRegistrationRetry=body;submitting=true;
  const result=await api(body.template?'/api/desk/announce':'/api/desk/register-waiting',{method:'POST',body:JSON.stringify(body)});
  frontdeskRegistrationRetry=null;
  frontdeskNotice(result.delivered===0?'pending':'sent',displayName(body.name)+'님 · '+patientCallRegistrationText(result.registration),result.replayed?'이미 처리한 호출입니다. 중복 등록·재알림은 하지 않았습니다.':result.delivered===0?'알림 저장 완료 · 치료실 수신 연결을 기다립니다.':stationName(body.targetStation)+'에 알림 전송 · '+(body.identityStatus==='confirmed'?'기존 환자 기록 연결':'치료실에서 차트번호 확인 필요'));
  if($('#fdQuickName')?.value.normalize('NFC').trim()===name)$('#fdQuickName').value='';
  if(userCan('view'))void refresh();return true;
 }catch(e){
  if(!e.callOutcomeUnknown&&e.status>=400&&e.status<500&&e.status!==408)frontdeskRegistrationRetry=null;
  frontdeskNotice('error',submitting?'대기 등록 결과 확인 필요':'환자 확인을 완료하지 못했습니다.',!e.status&&submitting?'같은 이름으로 다시 누르면 기존 요청을 확인하며 중복 등록하지 않습니다.':e.message);throw e;
 }finally{frontdeskPending.delete('manual');paintFrontdesk(true);}
}
function showQueueIdentity(id){
 if(!userCan('edit'))throw Error('환자 구분 수정 권한이 필요합니다.');
 const q=state.queue.find(x=>x.id===id&&x.status==='waiting');if(!q)throw Error('대기 환자가 변경되었습니다.');
 const matches=state.patients.filter(p=>p.name.normalize('NFC')===q.name.normalize('NFC'));
 openModal('대기 환자 · 차트번호 확인',`<form id="queueIdentityForm" data-id="${esc(q.id)}" data-chart="${esc(q.chart)}" data-status="${esc(q.identityStatus||'legacy')}"><h3>${esc(q.name)}</h3><p>동명이인은 차트번호로 구분합니다. 확인한 번호를 입력하면 해당 환자의 이전 기록을 불러옵니다.</p>${matches.length?`<p class="small">같은 이름의 기존 차트: ${matches.map(p=>esc(p.chart)).join(' · ')}</p>`:'<p class="small">같은 이름의 기존 기록이 없습니다.</p>'}<label class="field">차트번호<input name="chart" value="${esc(q.chart)}" maxlength="40" required autocomplete="off"></label><label class="checkbox-line"><input type="checkbox" required>환자의 이름과 차트번호를 확인했습니다.</label><div class="modal-footer"><button type="button" class="btn" data-action="close-modal">취소</button><button type="submit" class="btn primary">확인 · 기록 불러오기</button></div></form>`,'queue-identity');
}
async function saveQueueIdentity(form){
 const q=state.queue.find(x=>x.id===form.dataset.id&&x.status==='waiting');if(!q)throw Error('대기 환자가 변경되었습니다.');
 const chart=form.elements.chart.value.trim(),p=state.patients.find(p=>p.chart===chart);
 if(p&&p.name.normalize('NFC')!==q.name.normalize('NFC'))throw Error('다른 이름으로 등록된 차트번호입니다. 다시 확인하세요.');
 if(p&&await flowIdentityQuestion(q.name,chart)!==true)return;
 await dispatch({type:'QUEUE_IDENTITY_RESOLVE',queueId:q.id,expectedChart:form.dataset.chart,expectedStatus:form.dataset.status,chart,expectedPatientId:p?.id});
 if(frontdeskMode){closeModal();paintFrontdesk(true);}else showQueue();toast('차트번호를 확인했습니다. 기존 기록이 있으면 불러왔습니다.');
}

// Shared identity resolution for named calls. Never attach history by name alone.
function patientCallRegistrationText(r){return r?.status==='bed'?'이미 베드 배정됨 · 추가 대기 없음':r?.status==='waiting'?'기존 대기 유지':'대기 자동 등록 완료';}
function waitingCallQuestion(name,chart){return new Promise(resolve=>{const d=document.createElement('dialog');d.className='flow-identity-dialog';d.innerHTML=`<form method="dialog"><h2>이미 대기 중인 환자가 맞나요?</h2><p>${esc(name)} · ${chart?'차트번호 '+esc(chart):'차트번호 확인 전'}</p><p class="small">맞으면 기존 대기를 사용합니다. 동명이인이면 다름을 선택하세요.</p><div class="flow-identity-actions"><button value="cancel" class="btn">취소</button><button value="different" class="btn">다름</button><button value="same" class="btn primary" autofocus>맞음</button></div></form>`;d.addEventListener('submit',e=>{e.preventDefault();e.stopPropagation();d.close(e.submitter?.value||'cancel')});d.addEventListener('keydown',e=>{if(e.key==='Escape')e.stopPropagation()});d.addEventListener('close',()=>{const a=d.returnValue;d.remove();resolve(a==='same'?true:a==='different'?false:null)},{once:true});document.body.append(d);d.showModal()});}
async function resolvePatientCallIdentity(name){
 const result=await api('/api/desk/patient-match',{method:'POST',body:JSON.stringify({name,quick:true,chat:true})});
 const {selectCallPatient}=await import('/fix67/transport.js');
 return selectCallPatient(name,result);
}
