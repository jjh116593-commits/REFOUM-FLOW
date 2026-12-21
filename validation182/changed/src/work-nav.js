// REFOUM_PRESCRIPTION_QUEUE_V1
// Visible, shared entry points for both workstation roles. Existing domain actions remain authoritative.
// REFOUM_COMPACT_UI_FIX5
const WORK_MENU_GROUPS=[
 {
  "id": "work",
  "label": "치료실 현황",
  "icon": "grid",
  "items": [],
  "sections": [
   {
    "label": "베드·치료",
    "items": [
     [
      "work-board",
      "현황판"
     ],
     [
      "flow-availability",
      "베드 상세 현황"
     ],
     [
      "templates",
      "치료 프리셋"
     ],
     [
      "bed-qr",
      "베드 QR · NFC"
     ],
     [
      "temp-away-list",
      "임시 이탈 · 복귀"
     ]
    ]
   },
   {
    "label": "업무·관리",
    "items": [
     [
      "next-tasks",
      "처리할 일 - 우선 순위"
     ],
     [
      "work-hub",
      "주요 업무 모아보기"
     ],
     [
      "next-undo",
      "직전 작업 되돌리기"
     ]
    ]
   }
  ]
 },
 {
  "id": "waiting",
  "label": "대기·예약",
  "icon": "users",
  "items": [],
  "sections": [
   {
    "label": "입실 대기",
    "items": [
     [
      "queue",
      "입실 대기"
     ],
     [
      "batch-queue",
      "일괄 등록"
     ],
     [
      "work-queue-nav",
      "대기목록 조작"
     ]
    ]
   },
   {
    "label": "예약 관리",
    "items": [
     ['today-bookings','오늘 예약','view'],
     [
      "appointments",
      "예약 확인"
     ]
    ]
   },
   {
    "label": "환자 안내",
    "items": [
     [
      "patient-translation",
      "환자 안내 · 번역"
     ]
    ]
   },
   {
    "label": "환자·관리",
    "items": [
     ['sheet-manage','치료 횟수·Free 관리','view'],
     [
      "patient-directory-hub",
      "환자 목록 및 이력"
     ],
     [
      "policy-center",
      "보험 · 횟수 관리"
     ]
    ]
   }
  ]
 },
 {
  "id": "records",
  "label": "일지·통계",
  "icon": "sheet",
  "items": [],
  "sections": [
   {
    "label": "일일 일지",
    "items": [
     [
      "report",
      "일일 치료 일지"
     ],
     [
      "work19-compare",
      "두 날짜 일일 기록 비교"
     ],
     [
      "chart-copy",
      "차트 복사"
     ],
     [
      "record-export",
      "처방 전송대기"
     ],
     [
      "closing",
      "일일 마감 점검"
     ],
     [
      "timeline-view",
      "과거 현황판 조회"
     ]
    ]
   },
   {
    "label": "통계",
    "items": [
     [
      "statistics",
      "치료 통계"
     ]
    ]
   }
  ]
 },
 {
  "id": "communication",
  "label": "호출·소통",
  "icon": "message",
  "items": [],
  "sections": [
   {
    "label": "환자·부서 호출",
    "items": [
     [
      "flow-calls",
      "호출 응답 확인"
     ],
     ["reply-operations","답신 관리·기록"]
    ]
   },
   {
    "label": "직원 메시지",
    "items": [
     [
      "staff-message",
      "쪽지"
     ]
    ]
   },
   {
    "label": "수신·알림",
    "items": [
     [
      "team",
      "담당자 · 알림 분담"
     ],
     [
      "work-notification-settings",
      "알림 설정"
     ]
    ]
   }
  ]
 },
 {
  "id": "settings",
  "label": "운영·설정",
  "icon": "settings",
  "items": [],
  "sections": [
   {
    "label": "화면·연결",
    "items": [
     [
      "display-settings",
      "화면 설정"
     ],
     [
      "appearance",
      "색상 · 다크 모드"
     ],
     [
      "clinic",
      "병원명 · 로고"
     ],
     [
      "storage",
      "백업 · 저장 · 연결"
     ],
     [
      "work-external-settings",
      "외부 링크 · 광고"
     ]
    ]
   },
   {
    "label": "팀 운영",
    "items": [
     [
      "mgmt-checklists",
      "체크리스트"
     ],
     [
      "mgmt-shifts",
      "근무·휴가 캘린더"
     ],
     [
      "mgmt-notices",
      "업무 공지"
     ],
     [
      "mgmt-handovers",
      "인수인계"
     ],
     [
      "mgmt-overview",
      "운영 요약"
     ]
    ]
   },
   {
    "label": "물품·장비",
    "items": [
     [
      "mgmt-inventory",
      "소모품 재고 · 주문"
     ],
     [
      "mgmt-equipment",
      "장비 점검 이력"
     ]
    ]
   },
   {
    "label": "치료실 설정",
    "items": [
     [
      "care-areas",
      "베드·구역 관리"
     ],
     [
      "therapies",
      "치료 항목"
     ],
     [
      "flow-settings",
      "업무 편의 설정"
     ],
     [
      "automation-rules",
      "업무 자동화 규칙"
     ]
    ]
   },
   {
    "label": "계정·사용 편의",
    "items": [
     [
      "staff-accounts",
      "직원 계정"
     ],
     [
      "work-shortcuts",
      "키보드 단축키"
     ],
     [
      "logout",
      "로그아웃"
     ]
    ]
   },
   {
    "label": "AI·도움말·점검",
    "items": [
     [
      "ai-input",
      "AI 업무 입력"
     ],
     [
      "ai-search",
      "AI 현황 검색"
     ],
     [
      "ai-analysis",
      "AI 지연 분석"
     ],
     [
      "ai-beta",
      "AI 베타 설정"
     ],
     [
      "user-guide",
      "기능 설명서"
     ],
     [
      "health",
      "저장 · 알람 점검"
     ],
     [
      "training",
      "직원 연습"
     ]
    ]
   }
  ]
 }
];
function workMenuButton([action,label,permission]){return `<button type="button" class="work-menu-link" data-action="${action}" title="${label}" ${action==='staff-message'?'data-work-permission="message"':action==='staff-accounts'?'data-work-owner="true"':permission?`data-work-permission="${permission}"`:''}>${action==='staff-message'?icon('message'):action==='staff-accounts'?icon('account'):''}<span class="work-menu-label">${label}</span></button>`;}
function workMenuContents(g){
 return g.items.map(workMenuButton).join('')+(g.sections||[]).map((section,i)=>`<details class="work-submenu" ${i===0?'open':''}><summary>${section.label}</summary><div>${section.items.map(workMenuButton).join('')}</div></details>`).join('');
}
function mountWorkNav(){let el=$('#workNavSurface');if(el?.dataset.mounted)return el;if(!el){el=document.createElement('nav');el.id='workNavSurface';document.body.append(el);}const brand=el.querySelector('.brand');el.className='sidebar unified-sidebar';el.setAttribute('aria-label','업무 모드와 주 메뉴');
 el.innerHTML=`<div class="work-sidebar-quick"><details class="work-mode-picker" id="workModePicker"><summary aria-label="업무 모드 선택"><span class="work-control-caption">업무 모드</span><span id="workModeLabel">물리치료실 모드</span></summary><div class="work-mode-switch" role="group" aria-label="업무 모드 선택"><button type="button" data-action="work-mode" data-mode="frontdesk" id="workFrontdeskMode">안내데스크 모드</button><button type="button" data-action="work-mode" data-mode="board" id="workTherapyMode">물리치료실 모드</button><button type="button" data-action="work-mode" data-mode="manual" id="workManualMode">도수치료실 모드</button><button type="button" data-action="work-mode" data-mode="radiology" id="workRadiologyMode">방사선실 모드</button></div></details><button type="button" class="work-call-launch" data-action="work-call">${icon('bell')}환자 호출</button><details class="work-call-options"><summary>수신 설정</summary><div class="work-station-section"><span>이 PC 수신 장소</span><div class="work-station-buttons" role="group" aria-label="이 PC 호출 수신 장소">${[['therapy','물치'],['manual','도수'],['frontdesk','접수']].map(([id,label])=>`<button type="button" data-action="call-station" data-station="${id}" id="workStation-${id}" aria-label="${esc(stationName(id))} 호출 수신" title="${esc(stationName(id))}">${label}</button>`).join('')}</div></div></details><div id="flowToolButtons"></div><div id="flowOpenChoices" hidden></div><div class="work-personal-tools" aria-label="내 업무 바로가기" hidden><button type="button" class="text-btn" data-action="work19-recent">내 최근 작업</button><button type="button" class="text-btn" data-action="work19-draft-open" disabled>접어둔 등록</button><button type="button" class="text-btn speed-launch" data-action="work-palette" aria-label="기능 찾기 · 빠른 실행" title="기능 찾기 · 빠른 실행">기능 찾기</button></div></div>
 <div class="work-nav-groups">${WORK_MENU_GROUPS.map(g=>`<details class="work-menu-group" data-work-group="${g.id}" ${g.id==='work'?'open':''}><summary><span class="work-group-title">${icon(g.icon)}<span>${g.label}</span></span></summary><div class="work-group-panel" role="group" aria-label="${g.label}">${g.id==='communication'?'<div id="workTreatmentSignals"></div><div class="work-sidebar-audio"><button type="button" class="work-receiver" data-action="toggle-call-voice" id="workReceiverButton" title="환자 호출벨·음성 수신 켜기/끄기">호출 OFF</button><button type="button" class="work-receiver" data-action="enable-call-desktop" id="workDesktopButton" title="바탕화면 호출 알림 허용 상태">팝업 허용</button><button type="button" class="work-receiver" data-action="work-call-settings">알림설정</button></div>':''}${workMenuContents(g)}</div></details>`).join('')}</div>`;
 const externalSide=document.createElement('div');externalSide.id='workExternalSide';externalSide.setAttribute('aria-label','외부 바로가기와 광고');el.append(externalSide);if(brand){
  const logo=document.createElement('button');
  logo.type='button';logo.className=brand.className+' work-away-logo';logo.id='workAwayLogo';
  logo.dataset.action='work19-away';logo.setAttribute('aria-label','리포움 · 자리비움 설정');logo.title='리포움 · 자리비움 설정';
  while(brand.firstChild)logo.append(brand.firstChild);
  el.prepend(logo);
 }el.dataset.mounted='true';mountWorkStatus();syncSidebarAccess();return el;
}
function placeWorkStatusMessages(){const root=$('#workStatusSurface');if(!root)return;
 const alerts=$('#workConnectionAlerts'),details=$('#workConnectionDetails');
 for(const id of ['connectionAlert','maintenanceBanner','trainingGuide']){const el=$('#'+id);if(el&&el.parentElement!==alerts)alerts.append(el);}
 const banner=$('#storageBanner');if(banner&&banner.parentElement!==details)details.append(banner);
 const legacy=$('#workLegacyControls'),fdNav=$('#frontdeskSurface .fd-header nav');if(legacy&&fdNav)legacy.append(fdNav);
 const fd=$('#fdConnection'),fdSlot=$('#workFrontdeskConnection');if(fd&&fd.parentElement!==fdSlot)fdSlot.append(fd);
}
// Summarize the existing live status sources. Keep connection, backup and audio actions intact.
function bindWorkIndicators(header){
 if(typeof MutationObserver==='undefined')return;
 const row=header.querySelector('.work-status-line'), server=$('#workServerSummary'), sound=$('#workCallStatus');
 const connection=server.parentElement, panel=$('#workConnectionDetails');
 const setText=(el,text)=>{if(el.textContent!==text)el.textContent=text;};
 const tips=new Map();
 let active=null,timer;
 function hide(){
  clearTimeout(timer);
  if(active)tips.get(active).hidden=true;
  active=null;
 }
 function position(anchor,box){
  const a=anchor.getBoundingClientRect(),w=box.offsetWidth;
  box.style.left=Math.max(8,Math.min(a.left,innerWidth-w-10))+'px';
  box.style.top=(a.bottom+5)+'px';
  box.style.maxHeight=Math.max(64,innerHeight-a.bottom-18)+'px';
 }
 function show(anchor){
  hide();
  if(connection.open||document.querySelector('dialog:modal'))return;
  active=anchor;
  const tip=tips.get(anchor);
  tip.hidden=false;
  position(anchor,tip);
 }
 function leave(){clearTimeout(timer);timer=setTimeout(hide,170);}
 for(const anchor of [server,sound]){
  const tip=document.createElement('div');
  tip.id=anchor.getAttribute('aria-describedby');
  tip.className='work-status-hint';
  tip.setAttribute('role','tooltip');
  tip.hidden=true;
  header.append(tip);
  tips.set(anchor,tip);
  anchor.addEventListener('pointerenter',e=>{if(e.pointerType!=='touch')show(anchor);});
  anchor.addEventListener('pointerleave',leave);
  anchor.addEventListener('focus',()=>show(anchor));
  anchor.addEventListener('blur',hide);
  anchor.addEventListener('click',hide);
  tip.addEventListener('pointerenter',()=>clearTimeout(timer));
  tip.addEventListener('pointerleave',leave);
 }
 connection.addEventListener('toggle',()=>{
  hide();
  if(connection.open)position(server,panel);
 });
 document.addEventListener('pointerdown',e=>{if(!connection.contains(e.target))connection.open=false;});
 document.addEventListener('focusin',e=>{if(!connection.contains(e.target))connection.open=false;});
 document.addEventListener('keydown',e=>{
  if(e.key!=='Escape'||(!active&&!connection.open))return;
  if(connection.open){connection.open=false;server.focus({preventScroll:true});}
  hide();
  e.stopPropagation();
 },true);
 function align(){
  if(connection.open)position(server,panel);
  if(active)position(active,tips.get(active));
 }
 row.setAttribute('role','region');
 row.setAttribute('aria-label','업무 메뉴와 연결 상태');
 // Provide a pointer alternative to swiping or tabbing through an overflowing row.
 const scrollControl=(direction,title)=>{
  const button=document.createElement('button');
  button.type='button';button.className='work-scroll-arrow';
  button.textContent=direction<0?'‹':'›';
  button.setAttribute('aria-label',title);
  button.hidden=true;
  button.addEventListener('click',()=>{
   row.scrollBy({left:direction*Math.max(120,row.clientWidth*.72),behavior:'instant'});
  });
  return button;
 };
 const prev=scrollControl(-1,'이전 메뉴 보기'),next=scrollControl(1,'다음 메뉴 보기');
 row.before(prev);row.after(next);
 header.rfAlign=edges;
 function edges(){
  const needed=row.scrollWidth>row.clientWidth+1;
  prev.hidden=!needed||row.scrollLeft<1;
  next.hidden=!needed||row.scrollLeft+row.clientWidth>=row.scrollWidth-1;
 }
 if(typeof ResizeObserver!=='undefined'){
  const size=new ResizeObserver(()=>{edges();align();});
  size.observe(row);
  for(const el of row.children)size.observe(el);
 }
 row.addEventListener('scroll',()=>{edges();align();},{passive:true});
 window.addEventListener('resize',align);
 function refresh(){
  const saved=$('#flowSaveBadge'),state=$('#workConnectionState'),delivery=$('#callDeliveryHealth');
  $('#workSaveDetail').hidden=!saved;
  const source=state.textContent,save=saved?.textContent||'',sync=$('#syncLabel')?.textContent||'';
  const warning=state.classList.contains('warning')||saved?.dataset.error==='true'||save.includes('전송 확인');
  const normal=source==='서버 연결 정상';
  let label=normal?'서버 정상':source.split(' · ')[0]||'연결 확인';
  if(normal&&warning)label=save.includes('전송 확인')?'전송 확인':'연결 확인';
  if(normal&&!warning&&save.includes('전송 대기'))label='전송 대기';
  if(source.startsWith('연결 ·'))label='연결 확인';
  if(source.startsWith('교육 화면'))label='교육 화면';
  const serverTip=[source,save==='서버 연결됨'&&normal?'':save,sync,$('#lastSavedAt')?.textContent,$('#workReleaseStatus')?.textContent].filter(Boolean);
  setText(tips.get(server),[...new Set(serverTip)].join('\n'));
  server.dataset.warning=String(warning);
  const urgent=String(warning||label==='저장 실패');
  if(server.dataset.urgent!==urgent)server.dataset.urgent=urgent;
  setText($('#workServerLabel'),label);
  server.setAttribute('aria-label',label+' · 연결 및 저장 상세');
  const audio=$('#workSoundText').textContent,health=delivery?.textContent||'';
  const problem=/재연결|재시도|확인 필요|실패/.test(health);
  const muted=audio.includes('OFF')||/^호출 0%/.test(audio);
  const waiting=audio.includes('활성화')||health.includes('준비 필요');
  const callLabel=problem?'호출 연결 확인':muted?'호출음 수신 OFF':waiting?'눌러서 소리 켜기':audio.split(' · ')[0]||'호출 확인';
  setText($('#workSoundLabel'),callLabel);
  sound.setAttribute('aria-label',callLabel+' · 호출 소리 설정 및 미리듣기');
  sound.dataset.warning=String(problem||muted||waiting);
  const urgentCall=String(problem||muted);
  if(sound.dataset.urgent!==urgentCall)sound.dataset.urgent=urgentCall;
  const expandedAudio=audio.replace('호출 ','음량 ').replace('벨·음성 수신 ON','벨·음성 수신 켜짐').replace('소리 수신 OFF','소리 수신 꺼짐');
  const deliveryInfo=health.replace('호출 수신 연결 확인 · ','수신 연결 정상 · ');
  setText(tips.get(sound),[$('#workModeStatus').textContent,expandedAudio,deliveryInfo].filter(Boolean).join('\n'));
  edges();align();
 }
 const observer=new MutationObserver(changes=>{
  if(changes.some(c=>c.target.matches?.('#workConnectionState,#workSoundText,#workModeStatus,#workReleaseStatus,#lastSavedAt,#callDeliveryHealth,#flowSaveBadge')||
     [...c.addedNodes,...c.removedNodes].some(el=>el.id==='flowSaveBadge'||el.id==='callDeliveryHealth')))refresh();
 });
 observer.observe(row.parentElement,{subtree:true,childList:true,attributes:true,attributeFilter:['class','data-error']});
 refresh();
}

function mountWorkStatus(){let el=$('#workStatusSurface');if(el)return el;el=document.createElement('header');el.id='workStatusSurface';el.setAttribute('aria-label','연결과 수신 상태');document.body.insertBefore(el,document.body.firstChild);
 el.innerHTML=`<div class="work-status-top"><div class="work-status-line"><button type="button" id="workSidebarToggle" data-action="work-sidebar-toggle" aria-controls="workNavSurface" aria-expanded="false">☰ 메뉴</button><button type="button" class="btn small" id="mobileInboxShortcut" data-action="mobile-inbox" hidden>알림함</button><details class="work-connection-details">
 <summary id="workServerSummary" aria-describedby="workServerTip" aria-label="서버 상태와 연결 상세"><i aria-hidden="true"></i><span id="workServerLabel">서버 확인</span><svg aria-hidden="true" width="12" height="12" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.8"><path d="m4 6 4 4 4-4"/></svg></summary>
 <div id="workConnectionDetails"><button type="button" class="btn small" id="workSaveDetail" data-action="flow-save-detail">저장·동기화 상세</button><span id="workConnectionState" role="status" aria-live="polite"></span><p id="workReleaseStatus" class="small" role="status"></p></div>
</details>
<button type="button" id="workCallStatus" class="text-btn" data-action="work-call-settings" aria-describedby="workSoundTip" aria-label="호출 소리 설정 및 미리듣기"><svg aria-hidden="true" width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="1.8"><path d="M5 10a7 7 0 0 1 14 0c0 4 2 5 2 7H3c0-2 2-3 2-7M10 20q2 2.5 4 0M12 2v1"/></svg><span id="workSoundLabel">호출 확인</span></button>
<span id="workModeStatus" hidden></span><span id="workSoundText" hidden></span></div><div id="rfTopStrip" hidden><nav id="workExternalTop" aria-label="외부 사이트 바로가기"></nav><nav id="workMiniMenu" aria-label="자주 사용하는 메뉴"></nav><button type="button" id="dailyStaffGuide" class="external-shortcut" data-action="work19-rules" hidden>일일 근무 안내</button><button type="button" id="workCloudSync" class="external-shortcut" data-action="backup-center" aria-haspopup="dialog" title="백업 · 복구 선택"><span aria-hidden="true">↥</span><span>백업</span></button>
 <button id="rfTopMore" type="button" class="rf-more" popovertarget="rfTopList" aria-controls="rfTopList" aria-expanded="false" aria-label="상단 메뉴 더보기" hidden>⋯</button>
 <div class="rf-float rf-list" id="rfTopList" popover="auto" role="group" aria-label="추가 업무 메뉴"></div>
 <button id="rfTopSettings" type="button" data-action="work-mini-settings" class="mini-config" aria-label="상단 메뉴 설정"><svg width="16" height="16" viewBox="0 0 24 24" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" fill="none" aria-hidden="true"><path d="M10 2h4l.7 2.6 2.3 1.3 2.6-.7 2 3.5-1.9 1.9v2.8l1.9 1.9-2 3.5-2.6-.7-2.3 1.3L14 22h-4l-.7-2.6L7 18.1l-2.6.7-2-3.5 1.9-1.9v-2.8L2.4 8.7l2-3.5 2.6.7 2.3-1.3z"/><circle cx="12" cy="12" r="3.3"/></svg>설정</button>
 </div></div><div id="workConnectionAlerts"></div><div id="workFrontdeskConnection"></div><div class="work-route-line" id="workRouteLine"></div>`;
 const legacy=document.createElement('div');legacy.id='workLegacyControls';document.body.append(legacy);
 for(const selector of ['.display-options','.workflow-bar','.save-strip','.mobile-controls','#mobileNav','#mobileStorageSummary']){const node=$(selector);if(node)legacy.append(node);}
 for(const id of ['deviceRouteLabel','unassignedLabel','privacyHint','lastSavedAt']){const node=$('#'+id);if(node)$('#workRouteLine').append(node);}
 const route=$('#workRouteLine');if(route)$('#workConnectionDetails').append(route);
 const signals=$('#workTreatmentSignals');for(const selector of ['#soundButton','.top-actions .alert-badge']){const node=$(selector);if(node&&signals)signals.append(node);}
 for(const node of $$('.top-actions>.btn:not(#largeViewExit):not(#practiceEntry):not([data-action^=split-tools-])'))legacy.append(node);
 const tools=$('#flowToolButtons');
 for(const kind of ['quick','chat','games']){const button=$('.top-actions [data-action="split-tools-'+kind+'"]');if(button&&tools){tools.append(button);if(kind!=='games')button.title='클릭하면 사이드바에 열립니다. 우클릭 또는 Alt + ↓로 팝업을 선택하세요.';}}
 const footer=document.createElement('div');footer.id='flowNavFooter';
 footer.innerHTML='<button class="btn small" data-action="service-links">리포움 서비스</button>';
 const practice=$('#practiceEntry');if(practice)footer.append(practice);$('#workNavSurface').append(footer);
 const shade=document.createElement('button');shade.id='workSidebarBackdrop';shade.type='button';shade.dataset.action='work-sidebar-close';shade.setAttribute('aria-label','좌측 메뉴 닫기');document.body.append(shade);
 bindWorkIndicators(el);bindWorkPopovers(el);bindTopStrip(el);placeWorkStatusMessages();if(typeof ResizeObserver!=='undefined')new ResizeObserver(()=>queueFitEightSizing()).observe(el);return el;
}
function workReleaseLabel(serverPatch,mode){
 const client='1.9.182';
 if(IS_TRAINING||mode==='training')return '화면 '+client+' · 교육 화면 · 운영 서버 미연결';
 if(mode==='local')return '화면 '+client+' · 로컬 데모';
 const safe=/^(?:[0-9]+\.[0-9]+\.[0-9]+|Fix[0-9]{1,4}(?:-R[0-9]{1,2})?)$/.test(serverPatch||'')?serverPatch:'확인 불가';
 return '화면 '+client+' · 서버 '+safe+(safe===client?' · 버전 일치':' · 업데이트 적용 상태를 확인하세요');
}
function updateWorkStatus(){if(!$('#workStatusSurface'))return;
 window.RFSage?.bind(currentUser?.id||'local');
 window.RFSageWorkspace?.mount(currentUser?.id||'local');
 // Pass only live, permission-filtered lookups to the optional desktop controls.
 try{
  const modeUser=currentUser?.id,session=sessionEpoch;
  const active=()=>!!modeUser&&currentUser?.id===modeUser&&sessionEpoch===session&&userCan('view')&&!work19Away;
  window.RFModes180?.flow?.({
   id:modeUser||'',ctx:session,secure:config.mode==='local-secure',chat:staffChatAllowed(),
   quick:config.mode==='local-secure'&&config.fix67QuickWork&&active()&&userCan('call')?quickWorkLaunch('&mode=all'):'',
   active,masked:()=>!active()||workPrefs.privacy,away:()=>work19Away,
   hasBed:id=>active()&&state.beds.some(b=>b.id===id),
   canPhrase:()=>active()&&userCan('call')&&queueCallCanUse(),
   phrases:()=>{
    if(!active()||!userCan('call')||!queueCallCanUse()||document.querySelector('dialog[open]'))return;
    showDeskCall();
   },
   open:tab=>{if(active()&&(!tab||tab==='chat'||tab==='quick'))showFlowTools(tab,null,false)},
   lookup:match=>{
    if(!active()||workPrefs.privacy)return [];
    const rows=[];
    for(const q of state.queue)if(q.status==='waiting'&&match(q.name,q.chart))rows.push({kind:'queue',id:q.id,name:q.name,chart:q.chart});
    for(const b of state.beds){
     const p=b.patientId&&state.patients.find(p=>p.id===b.patientId);
     if(match(bedTitle(b),b.number,p?.name,p?.chart))rows.push({kind:'bed',id:b.id,label:bedTitle(b),name:p?.name,chart:p?.chart});
    }
    for(const p of state.patients){
     if(rows.length>=20)break;
     if(match(p.name,p.chart)&&!rows.some(r=>p.chart&&r.chart===p.chart))rows.push({kind:'patient',id:p.id,name:p.name,chart:p.chart});
    }
    return rows.slice(0,20);
   }
  });
 }catch{}

 placeWorkStatusMessages();const release=$('#workReleaseStatus');if(release){release.textContent=workReleaseLabel(config.patch,config.mode);release.title=location.origin;}const server=config.mode!=='local'&&!IS_TRAINING,stale=server&&(!online||!lastSync||Date.now()-lastSync>15000),login=authenticatedMode()&&!currentUser;
 const label=IS_TRAINING?'교육 화면 · 운영 서버 미연결':login?'직원 로그인 필요':maintenanceStatus.active||versionMismatch?'업데이트 점검 중':storageFailure?'저장 실패 · 확인 필요':stale?'연결 · 동기화 확인 필요':busy?'변경 저장 중':server?'서버 연결 정상':'로컬 데모 · 이 브라우저에 저장';
 $('#workCloudSync').hidden=login||!canManageStaff();
 const mobileShortcut=$('#mobileInboxShortcut');
 if(mobileShortcut)mobileShortcut.hidden=typeof mobileInboxAllowed!=='function'||!mobileInboxAllowed();
 const node=$('#workConnectionState');if(node.textContent!==label)node.textContent=label;node.className=storageFailure||stale||maintenanceStatus.active||versionMismatch?'warning':'connected';
 $('#workModeStatus').textContent=frontdeskMode?'안내데스크 → '+stationName(frontdeskTarget)+' 호출':stationName(queueCallStation)+' · 수신';
 $('#workSoundText').textContent='호출 '+callVolume+'% · '+(queueCallVoiceEnabled?(callBell&&callBell.context?.state!=='running'?'소리 ON · 화면을 클릭해 활성화':'벨·음성 수신 ON'):'소리 수신 OFF');$('#workFrontdeskConnection').hidden=!frontdeskMode;
}
function paintWorkNav(){
 applyWorkspaceBranding();if(!booted)return;mountWorkNav();const front=frontdeskMode,readonly=nextReceptionMode&&!front;work19PaintShortcuts();
 $('#workTherapyMode').textContent=stationName('therapy')+' 모드';$('#workManualMode').textContent=stationName('manual')+' 모드';
 for(const id of ['therapy','manual','frontdesk']){const el=$('#workStation-'+id),on=queueCallStation===id;el.classList.toggle('active',on);el.setAttribute('aria-pressed',String(on));el.title=stationName(id);el.setAttribute('aria-label',stationName(id)+' 호출 수신'+(on?' · 선택됨':''));el.disabled=!queueCallCanUse()&&!IS_TRAINING;}
 for(const [id,on] of [['workFrontdeskMode',front],['workTherapyMode',!front&&!readonly&&!manualWorkMode],['workManualMode',!front&&!readonly&&manualWorkMode]]){const el=$('#'+id);el.classList.toggle('active',on);el.setAttribute('aria-pressed',String(on));}
 $('#workModeLabel').textContent=front?'안내데스크 모드':stationName(manualWorkMode?'manual':'therapy')+' 모드';
 const allowed=queueCallCanUse()&&userCan('call');$('#workNavSurface .work-call-launch').hidden=mainCallShortcutHidden();$('#workNavSurface .work-call-launch').disabled=!allowed&&!IS_TRAINING;$('#workReceiverButton').disabled=!queueCallCanUse();
 $('#workReceiverButton').textContent=queueCallVoiceEnabled?'호출 ON':'호출 OFF';$('#workReceiverButton').setAttribute('aria-pressed',String(queueCallVoiceEnabled));
 const desktop=$('#workDesktopButton');desktop.disabled=!queueCallCanUse()||queueCallDesktopEnabled;desktop.textContent=queueCallDesktopEnabled?'팝업 ON':'팝업 허용';
 for(const el of $$('#workNavSurface [data-work-permission]'))el.hidden=authenticatedMode()&&!userCan(el.dataset.workPermission);
 for(const el of $$('#workNavSurface [data-work-owner]'))el.hidden=authenticatedMode()&&currentUser?.role!=='owner';
 updateWorkStatus();syncSidebarAccess();paintMiniMenu();paintExternal();paintShortcutTitles();
}

// Navigation selection is presentational only; permission checks stay in the existing handlers.
function markWorkMenuAction(action){
 const entry=WORK_MENU_GROUPS.find(g=>g.items.some(x=>x[0]===action)||(g.sections||[]).some(s=>s.items.some(x=>x[0]===action)));
 if(!entry)return;
 for(const node of $$('#workNavSurface .work-menu-link')){
  if(node.dataset.action===action)node.setAttribute('aria-current','page');else node.removeAttribute('aria-current');
 }
 const group=$('#workNavSurface [data-work-group="'+entry.id+'"]');
 if(group){group.open=true;closeWorkMenus(group);}
}

function closeWorkMenus(except=null){for(const el of $$('#workNavSurface .work-menu-group'))if(el!==except)el.open=false;}
function syncSidebarAccess(){const el=$('#workNavSurface');if(!el)return;const mobile=innerWidth<=760,open=mobile?document.body.classList.contains('work-sidebar-open'):!document.body.classList.contains('r9-drawer-closed');el.inert=!open;el.setAttribute('aria-hidden',String(!open));$('#workSidebarToggle')?.setAttribute('aria-expanded',String(open));}
function setWorkSidebarOpen(on,restore=false){document.body.classList.toggle('work-sidebar-open',on&&innerWidth<=760);syncSidebarAccess();if(on&&innerWidth<=760){const nav=$('#workNavSurface');if(nav)nav.scrollTop=0;const groups=$('#workNavSurface .work-nav-groups');if(groups)groups.scrollTop=0;}if(on)$('#workNavSurface button')?.focus({preventScroll:true});else if(restore)$('#workSidebarToggle')?.focus({preventScroll:true});}
// Both workspaces stay mounted: drafts, call cooldowns, audio and notices survive mode changes.
const workModeScroll={frontdesk:0,board:0,manual:0};
let workTransitionEpoch=0;
async function switchWorkMode(mode){
 if(mode==='radiology'){if(IS_TRAINING)throw Error('방사선실 모드는 운영 서버에서 사용하세요.');if(clientDirty||busy||drag)throw Error('작성 중인 내용을 저장하고 작업을 마친 후 모드를 바꾸세요.');if(authenticatedMode()&&!currentUser)throw Error('직원 계정으로 로그인하세요.');location.assign('/radiology.html');return;}
 if(!['frontdesk','board','manual'].includes(mode))throw Error('업무 모드를 확인하세요.');
 if(clientDirty)throw Error('작성 중인 내용을 저장하거나 닫은 후 모드를 바꾸세요.');
 if(busy||drag)throw Error('현재 작업이 끝난 후 모드를 바꾸세요.');
 if(authenticatedMode()&&!currentUser)throw Error('직원 계정으로 로그인한 후 모드를 바꾸세요.');
 if(!nextReceptionMode&&frontdeskMode===(mode==='frontdesk')&&manualWorkMode===(mode==='manual'))return;
 const oldMode=frontdeskMode?'frontdesk':manualWorkMode?'manual':'board';workModeScroll[oldMode]=window.scrollY||0;
 // Changing only the URL does not navigate or unload the running page.
 if(!IS_TRAINING){
  history.replaceState(history.state,'',frontdeskUrl(mode));
  try{deviceStorage.setItem(FRONTDESK_HOME_KEY,mode);}catch{toast('이 PC의 기본 모드 저장은 실패했습니다. 이번 화면만 전환합니다.',true);}
 }
 closeWorkMenus();closePanel();closeModal();
 frontdeskMode=mode==='frontdesk';manualWorkMode=mode==='manual';nextReceptionMode=false;
 document.querySelectorAll?.('.queue-call-confirm-row').forEach(root=>window.PTCallReply?.refreshMode(root));
 document.body.classList.remove('next-reception-mode');
 document.body.classList.toggle('frontdesk-mode',frontdeskMode);
 // A large-view preference must not conceal the shared navigation in front desk.
 if(largeView){largeView=false;document.body.classList.remove('large-view');$('#largeViewButton').textContent='큰 화면';}

 if(frontdeskMode){$('#alarmModal')?.close();syncAlarm();}else processAlerts();
 render();if(frontdeskMode)paintFrontdesk(true);paintWorkNav();

 window.scrollTo({top:workModeScroll[mode],behavior:'auto'});
 const surface=frontdeskMode?$('#frontdeskSurface'):$('.shell'),epoch=++workTransitionEpoch;
 surface?.classList.remove('work-surface-enter');
 requestAnimationFrame(()=>{if(epoch!==workTransitionEpoch)return;surface?.classList.add('work-surface-enter');});
 $('#'+(frontdeskMode?'workFrontdeskMode':manualWorkMode?'workManualMode':'workTherapyMode'))?.focus({preventScroll:true});
}
function showWorkCallSettings(){openModal('환자 호출 소리 · 수신 설정',`<div class="settings-heading"><span class="settings-icon">${icon('bell')}</span><div><strong>환자 호출벨 + 음성 안내</strong><p>이 PC에서 받는 호출을 조절합니다. 치료 종료 알람과 별도입니다.</p></div></div>${callVolumeControls()}${queueCallControls(true)}${nativeReceiverControls()}<div class="notice">호출 소리 선택은 이 PC에 저장되어 재시작·로그인 후 복원됩니다. 바탕화면 팝업은 브라우저에서 한 번 허용하면 유지됩니다. 자동 재생이 제한되면 화면을 한 번 클릭하세요.<br>선택한 기본 호출음을 먼저 재생한 뒤 환자명과 문구를 안내합니다. 호출벨과 안내 음성 비율을 따로 조절하며, 음성 합성은 브라우저의 100% 상한을 사용합니다. PC·스피커의 실제 출력은 Windows 음량에도 영향을 받습니다.</div><div class="modal-footer"><button class="btn primary" data-action="work-call-max">호출음 최대 · 수신 켜기</button><button class="btn" data-action="close-modal">닫기</button></div>`,'work-call-settings');}
async function workNavAction(a,el){if(await externalAction(a,el))return true;if(miniMenuAction(a,el))return true;if(a==='work-sidebar-toggle'){if(innerWidth>760)r9Drawer(document.body.classList.contains('r9-drawer-closed'));else setWorkSidebarOpen(!document.body.classList.contains('work-sidebar-open'));return true;}if(a==='work-sidebar-close'){setWorkSidebarOpen(false,true);return true;}if(el.closest?.('#workNavSurface'))setWorkSidebarOpen(false);
 if(a==='record-export'){if(authenticatedMode()&&!currentUser)throw Error('직원 계정으로 로그인하세요.');window.open('/record-export','_blank','noopener');return true;}
 if(a==='work-notification-settings'){showNotificationSettings();return true;}
 if(a==='work-board'){if(clientDirty)throw Error('작성 중인 내용을 저장하거나 닫은 후 이동하세요.');await switchWorkMode(manualWorkMode?'manual':'board');closeModal();closePanel();window.scrollTo({top:0,behavior:'auto'});return true;}
 if(a==='work-mode'){await switchWorkMode(el.dataset.mode);$('#workModePicker').open=false;$('#workModePicker summary').focus({preventScroll:true});return true;}
 if(a==='work-call-defaults'){showWorkplaceCallDefaults();return true;}
 if(a==='work-call-defaults-save'||a==='work-call-defaults-reset'){updateWorkplaceCallDefaults(a.endsWith('reset'));return true;}
 if(a==='work-call'){if(frontdeskMode){const name=$('#fdQuickName');name?.scrollIntoView({block:'center',behavior:'smooth'});name?.focus();}else showDeskCall();return true;}
 if(a==='work-call-settings'){showWorkCallSettings();return true;}
 if(a==='work-call-max'){setMaxCallVolume();paintWorkNav();if(modalKind==='work-call-settings')showWorkCallSettings();return true;}
 return false;
}
window.addEventListener('resize',()=>{if(innerWidth>760)setWorkSidebarOpen(false);else syncSidebarAccess();});
document.addEventListener('click',e=>{const button=e.target.closest?.('#workNavSurface .work-menu-link');if(button&&!button.disabled)markWorkMenuAction(button.dataset.action);});
document.addEventListener('toggle',e=>{if(e.target.matches?.('#workNavSurface .work-menu-group')&&e.target.open)closeWorkMenus(e.target);},true);
document.addEventListener('keydown',e=>{if(e.key==='Escape'&&$('#workModePicker')?.open){$('#workModePicker').open=false;$('#workModePicker summary').focus({preventScroll:true});}if(e.key==='Escape'&&document.body.classList.contains('work-sidebar-open'))setWorkSidebarOpen(false,true);if(e.key==='Tab'&&document.body.classList.contains('work-sidebar-open')&&!$('#modal').open&&!$('#alarmModal').open){const list=[...$('#workNavSurface').querySelectorAll('button:not(:disabled),summary,a[href]')].filter(x=>!x.hidden&&x.getClientRects().length);const first=list[0],last=list.at(-1);if(list.length&&((e.shiftKey&&(document.activeElement===first||!$('#workNavSurface').contains(document.activeElement)))||(!e.shiftKey&&(document.activeElement===last||!$('#workNavSurface').contains(document.activeElement))))){e.preventDefault();(e.shiftKey?last:first).focus();}}});

// Browser-local preferences contain only menu identifiers and counters.
const MINI_MENU_ITEMS=[['today-bookings','오늘 예약','view'],['sheet-manage','치료 횟수·Free 관리','view'],['mgmt-overview','운영 요약','view'],['mgmt-inventory','소모품 재고','view'],['mgmt-equipment','장비 점검','view'],['mgmt-checklists','체크리스트','view'],['mgmt-handovers','휴가 인수인계','view'],['work-call','환자 호출','call'],['queue','입실 대기','edit'],['appointments','예약표','view'],['patients','환자 목록','view'],['work-hub','주요 업무 모아보기','view'],['staff-message','직원 메시지','message'],['report','일일 기록','view'],['templates','치료 프리셋','edit'],['flow-availability','베드 상세 현황','view'],['next-tasks','처리할 일','view'],['closing','마감 점검','view'],['statistics','통계','view'],['history','환자 이력','view'],['patient-translation','환자 안내','view'],['work-call-settings','호출 설정','call'],['display-settings','화면 설정','view'],['mobile','모바일 알림','view']];
const MINI_DEFAULT=['work-call','queue','appointments','work-hub'];
let miniCacheKey='',miniPrefs=null;
function miniKey(){return 'care-board-mini-v1:'+ (authenticatedMode()?(currentUser?.id||'signed-out'):'local');}
function normalizeMiniPrefs(raw){const known=new Set(MINI_MENU_ITEMS.map(x=>x[0])),r=raw&&typeof raw==='object'?raw:{};const pins=Array.isArray(r.pins)?[...new Set(r.pins.filter(x=>known.has(x)))].slice(0,MINI_MENU_ITEMS.length):MINI_DEFAULT.slice();const counts={};for(const id of known)counts[id]=Number.isSafeInteger(r.counts?.[id])?Math.max(0,Math.min(1000000,r.counts[id])):0;const toolbarKey=k=>typeof k==='string'&&(known.has(k)||['work19-rules','backup-center'].includes(k)||/^link:[-\w]{1,80}$/.test(k));
 const unique=(values,valid,fallback=[])=>Array.isArray(values)?[...new Set(values.filter(valid))].slice(0,40):fallback;
 const waitPins=unique(r.waitPins,k=>['queue-identity','delete-queue','call-waiting','assign-queue'].includes(k),['call-waiting','assign-queue']);
 return {mode:r.mode==='auto'?'auto':'manual',limit:[3,4,5,6].includes(r.limit)?r.limit:4,pins,counts,waitPins,order:unique(r.order,toolbarKey),tucked:unique(r.tucked,toolbarKey)};}
function readMiniPrefs(){const key=miniKey();if(!miniPrefs||miniCacheKey!==key){miniCacheKey=key;let raw;try{raw=JSON.parse(deviceStorage.getItem(key)||'null');}catch{}miniPrefs=normalizeMiniPrefs(raw);}return miniPrefs;}
function saveMiniPrefs(p){const clean=normalizeMiniPrefs(p);try{deviceStorage.setItem(miniKey(),JSON.stringify(clean));}catch{throw Error('미니 메뉴 설정을 저장하지 못했습니다. 브라우저 저장 공간을 확인하세요.');}miniCacheKey=miniKey();miniPrefs=clean;}
function allowedMiniItems(){if(authenticatedMode()&&!currentUser)return [];return MINI_MENU_ITEMS.filter(x=>userCan(x[2])&&(!largeView||x[0].startsWith('work-')||x[0]==='display-settings'));}
function chooseMiniItems(p,items){if(p.mode==='manual')return p.pins.map(id=>items.find(x=>x[0]===id)).filter(Boolean).slice(0,p.limit);return [...items].sort((a,b)=>(p.counts[b[0]]||0)-(p.counts[a[0]]||0)||MINI_MENU_ITEMS.findIndex(x=>x[0]===a[0])-MINI_MENU_ITEMS.findIndex(x=>x[0]===b[0])).slice(0,p.limit);}
function recordMiniUse(a){const item=allowedMiniItems().find(x=>x[0]===a);if(!item)return;const p=readMiniPrefs();const next={...p,counts:{...p.counts,[a]:Math.min(1000000,(p.counts[a]||0)+1)}};try{saveMiniPrefs(next);}catch{}paintMiniMenu();}
// Relocate the actual controls, keeping their menus and keyboard interaction intact.
function rfPinAlerts(row,strip){
 const pins=document.createElement('div');
 pins.id='rfPinned';pins.hidden=true;pins.setAttribute('aria-live','polite');
 strip.before(pins);
 const server=$('#workServerSummary'),sound=$('#workCallStatus');
 const items=[[server?.parentElement,server],[sound,sound]].filter(x=>x[0]).map(([node,signal])=>{
  const place=document.createComment('status position');
  node.before(place);
  return {node,signal,place};
 });
 return ()=>{
  const compact=row.clientWidth<615;
  const mask=items.map(({node,signal,place})=>{
   const active=compact&&signal.dataset.urgent==='true';
   if(active&&node.parentElement!==pins)pins.append(node);
   if(!active&&node.parentElement===pins)place.after(node);
   return Number(active);
  }).join('');
  pins.hidden=!pins.childElementCount;
  return mask;
 };
}
function rfReportTop(){
 const header=$('#workStatusSurface'),summary=$('#rfVisibleCount');
 if(!header||!summary||!header.rfShown)return;
 const ids=header.rfShown,limit=readMiniPrefs().limit;
 const msg='최대 '+limit+'개 · 현재 '+ids.length+'개 표시';
 if(summary.textContent!==msg)summary.textContent=msg;
 let preferred=0,folded=[];
 for(const row of document.querySelectorAll('#modal [data-config-id]')){
  const direct=ids.includes(row.dataset.configId);
  const forced=row.dataset.tucked==='true';
  const narrow=!forced&&preferred++<limit&&!direct;
  if(narrow)folded.push(row.querySelector('strong').textContent);
  const label=row.querySelector('span'),text=direct?'바로 표시':'더보기';
  if(label.textContent!==text)label.textContent=text;
  label.classList.toggle('rf-on',direct);
 }
 const detail=$('#rfWidthNote');
 if(detail){
  const explanation=folded.length?'화면 폭에 맞춰 '+folded.join(', ')+' 메뉴를 ⋯로 옮겼습니다.':'설정은 항상 표시되며 개수에 포함되지 않습니다.';
  if(detail.textContent!==explanation)detail.textContent=explanation;
 }
}
function paintMiniMenu(){
 const root=$('#workMiniMenu');if(!root)return;
 root.hidden=authenticatedMode()&&!currentUser;
 if(root.hidden){root.innerHTML='';delete root.dataset.signature;return;}
 const p=readMiniPrefs();
 const candidates=allowedMiniItems().filter(x=>x[0]!=='work-call'||!mainCallShortcutHidden());
 const items=chooseMiniItems({...p,limit:p.mode==='auto'?6:MINI_MENU_ITEMS.length},candidates);
 const html=items.map(([id,label])=>`<button type="button" data-action="${id}" title="${esc(label)}">${esc(label)}</button>`).join('');
 if(root.dataset.signature!==html){root.innerHTML=html;root.dataset.signature=html;}
}
function bindTopStrip(header){
 const strip=header.querySelector?.('#rfTopStrip');
 if(!strip||typeof ResizeObserver==='undefined')return;
 const line=header.querySelector('.work-status-line'),row=line.parentElement;
 const more=$('#rfTopMore'),list=$('#rfTopList'),settings=$('#rfTopSettings');
 const external=$('#workExternalTop'),mini=$('#workMiniMenu'),guide=$('#dailyStaffGuide'),backup=$('#workCloudSync');
 const pin=rfPinAlerts(row,strip);
 strip.addEventListener('std-fit',()=>{signature='';fit()});
 let frame=0,signature='';
 function fit(){
  frame=0;
  const p=readMiniPrefs(),items=topCandidates(p);
  const sig=JSON.stringify([pin(),miniKey(),p.limit,items.map(x=>[x.id,x.label,x.inMore]),row.clientWidth,line.scrollWidth,strip.dataset.room,external.dataset.signature,mini.dataset.signature,mini.hidden,document.documentElement.dataset.theme,document.documentElement.className,innerWidth]);
  if(signature===sig)return;
  signature=sig;
  if(list.matches(':popover-open'))list.hidePopover();
  strip.hidden=mini.hidden;
  if(strip.hidden)return;
  const controls=new Map([...external.querySelectorAll('a')].map(el=>['link:'+el.dataset.rfLink,el]));
  for(const button of mini.querySelectorAll('button'))controls.set(button.dataset.action,button);
  controls.set('work19-rules',guide);controls.set('backup-center',backup);
  const rows=items.map(x=>({...x,el:controls.get(x.id)})).filter(x=>x.el);
  for(const el of controls.values())el.classList.add('rf-fold');
  const direct=rows.filter(x=>!x.inMore&&(!strip.dataset.room||x.id!=='appointments')).slice(0,p.limit);
  direct.forEach(({el},i)=>{el.classList.remove('rf-fold');el.style.order=String(i);});
  more.hidden=direct.length===rows.length;
  row.querySelectorAll('.work-scroll-arrow').forEach(b=>b.hidden=true);
  // Let the status line scroll only after all optional shortcuts have been folded.
  const room=strip.dataset.room?Number(strip.dataset.room):Infinity;
  const needed=()=>direct.reduce((sum,c)=>sum+c.el.offsetWidth+5,40);
  while(direct.length&&(needed()>room||line.scrollWidth>line.clientWidth+1)){
   direct.pop().el.classList.add('rf-fold');more.hidden=false;
  }
  const extra=rows.filter(x=>!direct.includes(x));
  list.replaceChildren();
  for(const {el} of extra){
   const copy=el.cloneNode(true);
   copy.removeAttribute('id');copy.removeAttribute('style');copy.className='rf-top-item';
   if(el===backup)copy.textContent='백업';
   list.append(copy);
  }
  more.setAttribute('aria-label','상단 메뉴 더보기 '+extra.length+'개');
  more.title='더보기 · '+extra.length+'개';
  settings.title='상단 메뉴 및 대기 버튼 설정';
  header.rfShown=direct.map(x=>x.id);
  rfReportTop();
  header.rfAlign?.();
 }
 const schedule=()=>{if(!frame)frame=requestAnimationFrame(fit);};
 const watch=new MutationObserver(schedule);
 for(const el of [external,mini,guide,backup,line,$('#rfPinned')])watch.observe(el,{childList:true,subtree:true,attributes:true,attributeFilter:['hidden','data-urgent']});
 const resize=new ResizeObserver(schedule);
 for(const el of [row,line,strip])resize.observe(el);
 window.addEventListener('resize',schedule);
 document.fonts?.ready.then(()=>{signature='';schedule();});
 header.rfLayout=()=>{signature='';schedule();};
 schedule();
}
function topCandidates(p){
 const links=readExternal().filter(x=>x.enabled&&x.place==='top').map(x=>['link:'+x.id,x.title+' ↗']);
 const items=allowedMiniItems().filter(x=>x[0]!=='work-call'||!mainCallShortcutHidden());
 const pins=chooseMiniItems({...p,limit:p.mode==='auto'?6:MINI_MENU_ITEMS.length},items);
 const extras=[];
 if($('#dailyStaffGuide')&&!$('#dailyStaffGuide').hidden)extras.push(['work19-rules','일일 근무 안내']);
 if($('#workCloudSync')&&!$('#workCloudSync').hidden)extras.push(['backup-center','백업']);
 const combined=[...links,...pins,...extras].map(([id,label])=>({id,label,inMore:p.tucked.includes(id)}));
 if(p.mode==='manual'&&p.order.length){
  const rank=id=>p.order.includes(id)?p.order.indexOf(id):Infinity;
  combined.sort((a,b)=>rank(a.id)-rank(b.id));
 }
 return combined;
}
function rfSettingsTabs(tab){
 return `<nav class="rf-setting-tabs" aria-label="표시 설정">${[['mini','상단 메뉴'],['waiting','입실 대기'],['links','외부 링크']].map(([id,label])=>`<button type="button" class="btn" data-action="work-mini-settings" data-tab="${id}" aria-pressed="${tab===id}">${label}</button>`).join('')}</nav>`;
}
function showMiniSettings(tab='mini'){
 if(tab==='links'){showExternalSettings();return;}
 const p=readMiniPrefs(),wait=tab==='waiting';
 const option=(action,value,label,pressed)=>`<button type="button" class="btn" data-action="work-mini-${action}" data-value="${value}" aria-pressed="${pressed}">${label}</button>`;
 let html='';
 if(wait){
  const items=waitingActions(),direct=items.filter(([id])=>p.waitPins.includes(id));
  html=`<h3>대기 카드에 표시할 버튼</h3><p>선택한 버튼은 환자 정보 오른쪽에 표시합니다. 나머지는 ⋯ 메뉴에서 사용할 수 있습니다.</p>
   <div class="rf-choice-list">${items.map(([id,label])=>`<button type="button" data-action="work-mini-wait" data-value="${id}" aria-pressed="${p.waitPins.includes(id)}"><span>${label}</span><b>${p.waitPins.includes(id)?'✓ 바로 표시':'⋯ 더보기'}</b></button>`).join('')}</div>
   <div class="rf-preview-actions" aria-label="표시 예시"><span>미리보기</span>${direct.map(([id,label])=>`<b class="${id==='delete-queue'?'rf-danger':''}">${label}</b>`).join('')}<b>⋯</b></div>`;
 }else{
  const rows=topCandidates(p),manual=p.mode==='manual';
  const front=rows.filter(r=>!r.inMore).slice(0,p.limit);
  const addable=allowedMiniItems().filter(([id])=>!p.pins.includes(id)&&(id!=='work-call'||!mainCallShortcutHidden()));
  html=`<div class="rf-limit-line"><h3>바로 표시할 메뉴 수</h3><strong role="status" id="rfVisibleCount"></strong></div>
   <div class="rf-options" role="group" aria-label="메뉴 수">${[3,4,5,6].map(n=>option('limit',n,n+'개',p.limit===n)).join('')}</div>
   <p id="rfWidthNote">설정은 항상 표시되며 개수에 포함되지 않습니다.</p>
   <div class="rf-options" role="group" aria-label="표시 방식">${option('mode','manual','직접 선택',manual)}${option('mode','auto','자주 사용',!manual)}</div>
   ${!manual?'<p>이 기기에서 사용한 횟수에 따라 업무 바로가기를 정렬합니다.</p>':''}
   <div class="rf-order-list">${rows.map((x,i)=>`<div data-config-id="${esc(x.id)}" data-tucked="${x.inMore}"><strong>${esc(x.label)}</strong><span class="${front.includes(x)?'rf-on':''}">${front.includes(x)?'바로 표시':'더보기'}</span>
    ${manual?`<button type="button" data-action="work-mini-rise" data-value="${esc(x.id)}" aria-label="${esc(x.label)} 위로" ${i===0?'disabled':''}>↑</button><button type="button" data-action="work-mini-fall" data-value="${esc(x.id)}" aria-label="${esc(x.label)} 아래로" ${i+1===rows.length?'disabled':''}>↓</button>`:''}
    <button type="button" data-action="work-mini-tuck" data-value="${esc(x.id)}" aria-label="${esc(x.label)} ${x.inMore?'바로 표시 후보로 복귀':'더보기로 이동'}">${x.inMore?'복귀':'⋯ 이동'}</button>
    ${manual&&p.pins.includes(x.id)?`<button type="button" data-action="work-mini-remove" data-value="${esc(x.id)}" aria-label="${esc(x.label)} 고정 해제">해제</button>`:''}</div>`).join('')}</div>
   ${manual?`<details class="rf-add-menu"><summary>업무 바로가기 추가</summary><div class="rf-options">${addable.map(([id,label])=>`<button type="button" class="btn" data-action="work-mini-add" data-value="${id}">＋ ${esc(label)}</button>`).join('')||'추가할 메뉴가 없습니다.'}</div></details>`:'<button type="button" class="btn" data-action="work-mini-reset">사용 횟수 초기화</button>'}`;
 }
 openModal('화면 바로가기 설정',`${rfSettingsTabs(tab)}<section class="rf-prefs">${html}</section><div class="modal-footer"><small>이 기기의 현재 계정에 자동 저장됩니다.</small><button type="button" class="btn primary" data-action="close-modal">완료</button></div>`,'mini-menu-settings');
 if(!wait)rfReportTop();
}
function miniMenuAction(a,el){
 if(!a.startsWith('work-mini-'))return false;
 if(a==='work-mini-settings'){showMiniSettings(el.dataset.tab);return true;}
 const p=structuredClone(readMiniPrefs()),v=el.dataset.value;
 const toggle=arr=>arr.includes(v)?arr.filter(id=>id!==v):[...arr,v];
 if(a==='work-mini-mode')p.mode=v;
 else if(a==='work-mini-limit')p.limit=Number(v);
 else if(a==='work-mini-reset')p.counts={};
 else if(a==='work-mini-wait'&&waitingActions().some(([id])=>id===v))p.waitPins=toggle(p.waitPins);
 else if(a==='work-mini-tuck'&&topCandidates(p).some(x=>x.id===v))p.tucked=toggle(p.tucked);
 else if(a==='work-mini-remove'){
  p.pins=p.pins.filter(id=>id!==v);p.order=p.order.filter(id=>id!==v);p.tucked=p.tucked.filter(id=>id!==v);
 }else if(a==='work-mini-add'&&allowedMiniItems().some(x=>x[0]===v)&&!p.pins.includes(v))p.pins.push(v);
 else if(a==='work-mini-rise'||a==='work-mini-fall'){
  const ids=topCandidates(p).map(x=>x.id),i=ids.indexOf(v),j=i+(a==='work-mini-rise'?-1:1);
  if(i>=0&&j>=0&&j<ids.length){[ids[i],ids[j]]=[ids[j],ids[i]];p.order=ids;}
 }
 const scroll=$('#modalBody')?.scrollTop||0;
 saveMiniPrefs(p);paintMiniMenu();$('#workStatusSurface')?.rfLayout?.();
 if(a==='work-mini-wait')renderWaitingDock();
 showMiniSettings(a==='work-mini-wait'?'waiting':'mini');
 const host=$('#modalBody');
 if(host){
  if(a==='work-mini-add'&&host.querySelector('.rf-add-menu'))host.querySelector('.rf-add-menu').open=true;
  host.scrollTop=scroll;
  const focus=[...host.querySelectorAll('button')].find(b=>b.dataset.action===a&&b.dataset.value===v&&!b.disabled);
  (focus||host.querySelector('[aria-pressed=true]'))?.focus({preventScroll:true});
 }
 return true;
}
function waitingActions(){
 return [
  ['call-waiting','호출',queueCallCanUse()&&userCan('call')],
  ['assign-queue','배정',userCan('edit')],
  ['queue-identity','환자 확인',userCan('edit')],
  ['delete-queue','삭제',userCan('edit')]
 ].filter(([, ,allowed])=>allowed);
}
// Use the native top layer so the waiting list's own scroll port cannot crop a menu.
function bindWorkPopovers(header){
 if(!header.addEventListener||typeof HTMLElement==='undefined')return;
 let tip=null,anchor=null,hideTimer;
 const positions=new WeakMap();
 const remember=(box,button)=>{
  const {left,top}=button.getBoundingClientRect();
  positions.set(box,{button,left,top});
 };
 const position=(box,source)=>{
  if(!source?.isConnected||!box.matches(':popover-open'))return;
  const r=source.getBoundingClientRect(),w=box.offsetWidth,h=box.offsetHeight;
  const x=box===tip?r.left:r.right-w;
  const y=r.bottom+h+12<=innerHeight?r.bottom+6:Math.max(8,r.top-h-6);
  box.style.left=Math.max(8,Math.min(x,innerWidth-w-8))+'px';
  box.style.top=y+'px';
 };
 function closeTip(){
  clearTimeout(hideTimer);
  if(tip?.matches(':popover-open'))tip.hidePopover();
  tip=anchor=null;
 }
 function showTip(button){
  if(!button||button===anchor){clearTimeout(hideTimer);return;}
  closeTip();
  const box=document.getElementById(button.dataset.waitInfo);
  if(!box||typeof box.showPopover!=='function')return;
  anchor=button;tip=box;remember(box,button);box.showPopover();position(box,button);
 }
 function delayedClose(){clearTimeout(hideTimer);hideTimer=setTimeout(closeTip,180);}
 document.addEventListener('pointerover',e=>{
  if(e.pointerType==='touch')return;
  if(tip?.contains(e.target))clearTimeout(hideTimer);
  const btn=e.target.closest('.waiting-patient-name[data-wait-info]');
  if(btn)showTip(btn);
 });
 document.addEventListener('pointerout',e=>{if(tip&&(anchor.contains(e.target)||tip.contains(e.target)))delayedClose();});
 document.addEventListener('focusin',e=>{
  if(e.target.matches('[data-wait-info]'))showTip(e.target);
  else closeTip();
 });
 document.addEventListener('pointerdown',e=>{
  if(tip&&!tip.contains(e.target)&&!anchor.contains(e.target))closeTip();
 },true);
 document.addEventListener('keydown',e=>{if(e.key==='Escape'&&tip){closeTip();e.stopPropagation();}},true);
 document.addEventListener('click',e=>{
  const b=e.target.closest('[data-wait-info]');
  if(b){showTip(b);return;}
  const item=e.target.closest('button,a');
  if(!item)return;
  const box=item.closest('.rf-list:popover-open');
  if(box)box.hidePopover();
  if(item.hasAttribute('popovertarget'))closeTip();
 },true);
 document.addEventListener('beforetoggle',e=>{
  const box=e.target;
  if(!box.matches?.('.rf-list'))return;
  const source=box.previousElementSibling;
  if(!source)return;
  source.setAttribute('aria-expanded',String(e.newState==='open'));
  if(e.newState==='open'){
   remember(box,source);
   requestAnimationFrame(()=>{
    position(box,source);
    if(box.matches(':popover-open'))box.querySelector('button:not([disabled]),a')?.focus({preventScroll:true});
   });
  }
 },true);
 document.addEventListener('keydown',e=>{
  const list=e.target.closest('.rf-list:popover-open');
  if(!list)return;
  if(e.key==='Escape'){
   e.preventDefault();e.stopPropagation();list.hidePopover();list.previousElementSibling?.focus();return;
  }
  if(!['ArrowUp','ArrowDown','Home','End'].includes(e.key))return;
  const items=[...list.querySelectorAll('button:not([disabled]),a')];
  const k=items.indexOf(document.activeElement);
  e.preventDefault();
  items[e.key==='Home'?0:e.key==='End'?items.length-1:(k+(e.key==='ArrowUp'?-1:1)+items.length)%items.length]?.focus();
 },true);
 function dismiss(e){
  if(e.target?.closest?.('.rf-float'))return;
  // A deferred scroll event from bringing a control into view can arrive after it opens.
  const moved=box=>{
   const ref=positions.get(box);
   if(e.type!=='scroll'||!ref?.button.isConnected)return true;
   const rect=ref.button.getBoundingClientRect();
   return Math.abs(rect.left-ref.left)>1||Math.abs(rect.top-ref.top)>1;
  };
  if(tip&&moved(tip))closeTip();
  document.querySelectorAll('.rf-list:popover-open').forEach(box=>{if(moved(box))box.hidePopover();});
 }
 document.addEventListener('scroll',dismiss,true);
 window.addEventListener('resize',dismiss);
}
// External links are never fetched by the server and carry no patient data.
const EXTERNAL_DEFAULT=[{id:'parking',title:'주차등록',url:'http://kmp0001451.iptime.org/cooperators/home',place:'top',target:'window',enabled:true,image:''}];
function externalKey(){return 'care-board-links-v1:'+(authenticatedMode()?(currentUser?.id||'signed-out'):'local');}
function externalURL(value){let u;try{u=new URL(String(value).trim());}catch{throw Error('http:// 또는 https://로 시작하는 주소를 입력하세요.');}if(!['http:','https:'].includes(u.protocol)||u.username||u.password)throw Error('아이디·비밀번호가 포함되지 않은 HTTP/HTTPS 주소만 사용할 수 있습니다.');return u.href;}
function normalizeExternal(raw){if(!Array.isArray(raw))return structuredClone(EXTERNAL_DEFAULT);const seen=new Set();return raw.slice(0,12).flatMap(x=>{try{if(!x||typeof x.id!=='string'||!/^[-\w]{1,80}$/.test(x.id)||seen.has(x.id))return [];const url=externalURL(x.url),title=String(x.title||'').trim().slice(0,30);if(!title)return [];seen.add(x.id);return [{id:x.id,title,url,place:['top','side','banner'].includes(x.place)?x.place:'top',target:x.target==='tab'?'tab':'window',enabled:x.enabled!==false,image:typeof x.image==='string'&&x.image.length<420000&&/^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/.test(x.image)?x.image:''}];}catch{return [];}});}
function readExternal(){try{return normalizeExternal(JSON.parse(deviceStorage.getItem(externalKey())||'null'));}catch{return structuredClone(EXTERNAL_DEFAULT);}}
function saveExternal(rows){const clean=normalizeExternal(rows),text=JSON.stringify(clean);if(text.length>1500000)throw Error('배너 이미지 용량이 너무 큽니다. 이미지 크기를 줄여주세요.');try{deviceStorage.setItem(externalKey(),text);}catch{throw Error('링크 설정 저장에 실패했습니다. 이미지 용량 또는 브라우저 저장 공간을 확인하세요.');}}
function externalAnchor(x){return `<a data-rf-link="${esc(x.id)}" class="external-shortcut ${x.place==='banner'?'external-banner':''}" href="${esc(x.url)}" target="_blank" rel="noopener noreferrer" referrerpolicy="no-referrer" data-external-open="${x.target}" title="${esc(x.title)} · 외부 사이트 새 창">${x.place==='banner'&&x.image?`<img src="${x.image}" alt="${esc(x.title)}">`:''}<span>${esc(x.title)} ↗</span></a>`;}
function paintExternal(){const top=$('#workExternalTop'),side=$('#workExternalSide');if(!top||!side)return;const rows=authenticatedMode()&&!currentUser?[]:readExternal().filter(x=>x.enabled);for(const [node,items] of [[top,rows.filter(x=>x.place==='top')],[side,rows.filter(x=>x.place!=='top')]]){const sidebar=node===side,canConfigure=sidebar&&(!authenticatedMode()||!!currentUser);const html=items.map(externalAnchor).join('')+(canConfigure?'<button type="button" class="btn small" data-action="work-mini-settings" data-tab="links">＋ 바로가기 설정</button>':'');if(node.dataset.signature!==html){node.innerHTML=html;node.dataset.signature=html;}node.hidden=!html;}}
function showExternalSettings(){const rows=readExternal();openModal('미니 메뉴 · 바로가기 설정',`${rfSettingsTabs('links')}<p>이 브라우저의 현재 계정에 저장됩니다. 다른 PC에는 각각 등록하세요. 최대 12개까지 사용할 수 있습니다.</p><button class="btn primary" data-action="work-external-edit">＋ 링크·광고 추가</button> <button class="btn" data-action="work-external-kakao">카카오톡 채팅 링크 추가</button><div class="external-list">${rows.map(x=>`<div><strong>${esc(x.title)}</strong><small>${esc(x.url)}</small><span>${x.place==='top'?'우측 상단':x.place==='side'?'좌측 메뉴':'좌측 광고 배너'} · ${x.enabled?'표시 중':'숨김'}</span><div class="mini-options"><button class="btn" data-action="work-external-edit" data-id="${x.id}">수정</button><button class="btn" data-action="work-external-toggle" data-id="${x.id}">${x.enabled?'숨기기':'표시하기'}</button><button class="btn" data-action="work-external-delete" data-id="${x.id}">삭제</button></div></div>`).join('')||'<p>등록된 링크가 없습니다.</p>'}</div><div class="notice">링크는 외부 사이트를 열기만 합니다. 환자·차트 정보는 전달하지 않습니다. 광고는 자동으로 열리지 않습니다.</div><div class="modal-footer"><button class="btn" data-action="close-modal">닫기</button></div>`,'external-settings');}
function showExternalEditor(id,kakao=false){const x=readExternal().find(x=>x.id===id)||{id:'',title:kakao?'카카오톡 채팅':'',url:'',place:'side',target:'tab',enabled:true};openModal(x.id?'링크·광고 수정':'링크·광고 추가',`<div id="externalEditor" data-id="${x.id}"><div class="field"><label for="externalTitle">버튼 이름</label><input id="externalTitle" maxlength="30" value="${esc(x.title)}"></div><div class="field"><label for="externalUrl">연결 주소</label><input id="externalUrl" type="url" value="${esc(x.url)}" placeholder="${kakao?'https://open.kakao.com/...':'https://...'}"></div><div class="field"><label for="externalPlace">표시 위치</label><select id="externalPlace">${[['top','우측 미니 메뉴 옆'],['side','좌측 메뉴'],['banner','좌측 광고 배너']].map(([v,l])=>`<option value="${v}" ${x.place===v?'selected':''}>${l}</option>`).join('')}</select></div><div class="field"><label for="externalTarget">열기 방식</label><select id="externalTarget"><option value="window" ${x.target==='window'?'selected':''}>별도 창</option><option value="tab" ${x.target==='tab'?'selected':''}>새 탭</option></select></div><div class="field"><label for="externalImage">광고 이미지 (선택 · PNG/JPG/WebP · 최대 300KB)</label><input id="externalImage" type="file" accept="image/png,image/jpeg,image/webp"></div>${x.image?'<label><input type="checkbox" id="externalRemoveImage"> 기존 이미지 제거</label>':''}<p>이미지는 광고 배너 위치에서만 표시됩니다. 별도 창도 브라우저 설정에 따라 탭으로 열릴 수 있습니다.</p><div class="modal-footer"><button class="btn" data-action="work-external-settings">취소</button><button class="btn primary" data-action="work-external-save">저장</button></div></div>`,'external-editor');}
async function externalAction(a,el){if(!a.startsWith('work-external-'))return false;if(a==='work-external-settings'){showExternalSettings();return true;}if(a==='work-external-kakao'){showExternalEditor('',true);return true;}if(a==='work-external-edit'){showExternalEditor(el.dataset.id);return true;}const rows=readExternal(),id=el.dataset.id,index=rows.findIndex(x=>x.id===id);if(a==='work-external-toggle'&&index>=0)rows[index].enabled=!rows[index].enabled;else if(a==='work-external-delete'&&index>=0){if(!confirm('이 링크를 삭제할까요?'))return true;rows.splice(index,1);}else if(a==='work-external-save'){const editor=$('#externalEditor');if(!editor)return true;const key=externalKey(),eid=editor.dataset.id,old=rows.find(x=>x.id===eid),title=$('#externalTitle').value.trim();if(!title)throw Error('버튼 이름을 입력하세요.');if(!old&&rows.length>=12)throw Error('링크는 최대 12개까지 등록할 수 있습니다.');const item={id:eid||'link-'+crypto.randomUUID(),title,url:externalURL($('#externalUrl').value),place:$('#externalPlace').value,target:$('#externalTarget').value,enabled:old?.enabled!==false,image:$('#externalRemoveImage')?.checked?'':old?.image||''},file=$('#externalImage').files[0];if(file){if(IS_TRAINING)throw Error('교육 화면에서는 실제 이미지를 가져오지 않습니다.');if(!['image/png','image/jpeg','image/webp'].includes(file.type)||file.size>300*1024)throw Error('300KB 이하 PNG/JPG/WebP 이미지를 선택하세요.');item.image=await new Promise((resolve,reject)=>{const reader=new FileReader();reader.onload=()=>resolve(reader.result);reader.onerror=()=>reject(Error('이미지를 읽지 못했습니다.'));reader.readAsDataURL(file);});}if(key!==externalKey()||$('#externalEditor')!==editor)throw Error('설정 화면이 변경되었습니다. 다시 시도하세요.');const i=rows.findIndex(x=>x.id===eid);if(i>=0)rows[i]=item;else rows.push(item);}else return true;saveExternal(rows);paintExternal();showExternalSettings();return true;}
document.addEventListener('click',e=>{const a=e.target.closest?.('a[data-external-open]');if(!a||a.dataset.externalOpen!=='window'||e.ctrlKey||e.metaKey||e.shiftKey||e.altKey)return;e.preventDefault();if(authenticatedMode()&&!currentUser)return;window.open(externalURL(a.href),'_blank','popup,width=1100,height=800,resizable=yes,scrollbars=yes,noopener,noreferrer');});

function showNotificationSettings(){openModal('알림 설정',`<p class="small">알림 종류를 선택해 설정하세요. 단순 수신·확인은 소리나 팝업 없이 상태만 갱신합니다.</p><div class="settings-hub-grid">${[
 ['alarm-settings','치료 종료 알람','종료음 · 음량 · 반복 · 미리듣기'],
 ['desktop-settings','바탕화면 종료 알람','다른 창을 사용할 때 종료 알림 표시'],
 ['mobile','모바일 푸시','아이폰 · 안드로이드 알림 수신'],
 ['next-near-settings','종료 임박 기준','종료 예정으로 표시할 시간 기준'],
 ['desk-call-open','맞춤 음성 안내','환자 안내 문구 작성 · 음성 호출'],
 ['work-call-settings','환자 호출 설정','호출 소리 · 수신 장소 · 중복 소리 방지']
 ].map(([action,title,description])=>`<button type="button" class="btn settings-hub-card" data-action="${action}"><strong>${title}</strong><span>${description}</span></button>`).join('')}</div><div class="modal-footer"><button class="btn" data-action="close-modal">닫기</button></div>`,'notification-settings');}

// REFOUM_ROLE_RELEASE_20261107
function receptionSearchNormalize(value){
 return String(value??'').normalize('NFKC').replace(/[ᄀ-ᄒ]/g,receptionSearchInitials).replace(/\s+/g,'').toLowerCase();
}
function receptionSearchInitials(value){
 const initials='ㄱㄲㄴㄷㄸㄹㅁㅂㅃㅅㅆㅇㅈㅉㅊㅋㅌㅍㅎ';
 return Array.from(value,c=>{
  const code=c.charCodeAt(0),syllable=code-0xac00;
  if(code>=0x1100&&code<=0x1112)return initials[code-0x1100];
  return syllable>=0&&syllable<11172?initials[Math.floor(syllable/588)]:c;
 }).join('');
}
function matchesReceptionText(label,query){
 const letters=Array.from(receptionSearchNormalize(label)),tokens=Array.from(receptionSearchNormalize(query));
 return tokens.length>0&&letters.some((_,i)=>tokens.every((token,j)=>{
  const letter=letters[i+j];
  return letter&&(token===letter||/^[ㄱ-ㅎ]$/.test(token)&&receptionSearchInitials(letter)===token);
 }));
}
const ROUTINE_TREATMENT_IDS=['heat','deep','laser','ion'];
const ROUTINE_TREATMENT_SUFFIXES=[
 ['도수치료','manual'],['신장분사치료','spray'],['체외충격파치료','shockwave']
];
function receptionSearchPrefix(label,tokens){
 const letters=Array.from(receptionSearchNormalize(label));
 return tokens.length<=letters.length&&tokens.every((token,i)=>token===letters[i]||token===receptionSearchInitials(letters[i]));
}
function receptionBundleMatches(templates,q){
 return templates.filter(t=>t.active&&receptionSearchNormalize(t.name)===q);
}
function receptionRoutineShortcut(q){
 const parts=Array.from(q);
 if(parts.length<4||!receptionSearchPrefix('표심재이',parts.slice(0,4)))return null;
 const tail=parts.slice(4);
 if(!tail.length)return {name:'표심재이',ids:ROUTINE_TREATMENT_IDS};
 // A routine's final token denotes a specific treatment, even when another
 // catalog item shares its initial. Keep the fixed bundle ahead of fuzzy matching.
 const kind=ROUTINE_TREATMENT_SUFFIXES.find(([name])=>receptionSearchPrefix(name,tail));
 return kind?{name:'표심재이 · '+kind[0],ids:[...ROUTINE_TREATMENT_IDS,kind[1]]}:null;
}
const therapySearchAliases={
 heat:['표열'],deep:['심열'],laser:['저레','저출력레이저','재활레이저','LLLT'],ion:['이온','이온도입'],
 traction:['traction','트랙션'],ifc:['간섭','간섭파'],paraffin:['파라핀욕','paraffin'],
 shockwave:['체충','충격파','ESWT'],manual:['도수','manual therapy'],spray:['신분','신장분사']
};
const therapySearchNames=t=>[t.name,...(t.aliases||[]),...(therapySearchAliases[t.id]||[])];
const therapyExactMatches=(rows,key)=>rows.filter(t=>therapySearchNames(t).some(n=>receptionSearchNormalize(n)===key));
function therapyBookingCode(key){
 if(!/^체충(?:8|10|15|20)$/.test(key))return null;
 const value=globalThis.PTAppointments?.treatment(key);
 return value?.therapyId==='shockwave'?value:null;
}
function findReceptionTherapies(therapies,query,templates=[]){
 const rows=therapies.filter(t=>t.active),q=receptionSearchNormalize(query);
 if(!q)return rows.map(t=>t.id);
 const onlyActive=ids=>ids.filter(id=>rows.some(t=>t.id===id));
 const parts=Array.from(q);
 const routine=parts.length>=4&&receptionSearchPrefix('표심재이',parts.slice(0,4));
 const shortcut=receptionRoutineShortcut(q);
 if(shortcut)return onlyActive(shortcut.ids);
 const bundles=receptionBundleMatches(templates,q);
 if(bundles.length)return bundles.length===1?onlyActive([...new Set(bundles[0].items.map(item=>item.therapyId))]):[];
 const exact=therapyExactMatches(rows,q);
 if(exact.length)return exact.map(t=>t.id);
 if(therapyBookingCode(q))return onlyActive(['shockwave']);
 const tokens=String(query).trim().split(/[\s,;+]+/).filter(Boolean);
 if(tokens.length>1){const sets=tokens.map(token=>findReceptionTherapies(rows,token,templates));return sets.every(x=>x.length)?[...new Set(sets.flat())]:[];}
 if(routine)return [];
 const direct=rows.filter(t=>therapySearchNames(t).some(label=>matchesReceptionText(label,q)));
 if(direct.length)return direct.map(t=>t.id);
 if(!/^[가-힣ㄱ-ㅎ]{2,12}$/.test(q))return [];
 const sets=parts.map(token=>rows.filter(t=>matchesReceptionText(Array.from(receptionSearchNormalize(t.name))[0],token)).map(t=>t.id));
 return sets.every(x=>x.length)?[...new Set(sets.flat())]:[];
}
function therapyPicker(id,title,name='',flow=false){
 return `<fieldset id="${id}" class="therapy-selection fix13-picker"><legend>${title} · 여러 개 선택</legend><div class="therapy-search-row"><input id="${id==='receptionTherapies'?'receptionTherapySearch':id+'Search'}" data-therapy-search type="search" aria-label="치료 검색" placeholder="치료명·초성·묶음 이름 검색" autocomplete="off"><button type="button" class="btn small" data-action="reception-therapy-add" disabled>검색 결과 모두 선택</button><button type="button" class="text-btn" data-action="reception-therapy-clear">선택 초기화</button></div><p data-therapy-results class="small" aria-live="polite">치료를 선택하세요. 타이머는 자동 시작하지 않습니다.</p><div class="therapy-choice-grid">${state.therapies.filter(t=>t.active).map(t=>`<label class="therapy-choice" style="--therapy-choice-color:${/^#[0-9a-f]{6}$/i.test(t.color)?t.color:'#2877b2'}"><input type="checkbox" ${name?'name="'+name+'"':''} value="${esc(t.id)}" ${flow?'data-seconds="'+t.seconds+'" data-mode="'+C.catalogMode(t)+'"':''}><span class="therapy-choice-icon" aria-hidden="true">${esc(C.therapyInitial(t.name))}</span><span><span data-therapy-name>${esc(t.name)}</span>${flow?` <small data-flow-item="${esc(t.id)}">${C.catalogMode(t)==='check'?'체크':t.seconds/60+'분'}</small>`:''}</span></label>`).join('')}</div><p data-therapy-selected class="small" aria-live="polite" tabindex="0">최종 선택 · 치료 없음</p></fieldset>`;
}
function receptionTherapyPicker(showPresets=false){
 return sageTherapyBundles(therapyPicker('receptionTherapies','오늘 접수 치료'),showPresets);
}
function sageTherapyBundles(picker,showPresets=true){
 const presets=(state.templates||[]).filter(t=>t.active);
 if(!showPresets||!userCan('edit')||!presets.length)return picker;
 const buttons=presets.map(t=>`<button class="btn" type="button" data-action="queue-therapy-preset" data-id="${esc(t.id)}" aria-pressed="false">${esc(t.name)}</button>`).join('');
 return picker.replace('</legend>',`</legend><section class="queue-therapy-presets" aria-label="치료 프리셋"><strong>치료 프리셋</strong><div class="queue-preset-buttons">${buttons}</div><p class="small" data-queue-preset-items aria-live="polite">기존 선택에 묶음을 더합니다.</p></section>`);
}
function updateReceptionTherapySearch(box=$('#receptionTherapies')){
 if(!box)return;
 const query=box.querySelector('[data-therapy-search]').value.trim();
 const key=receptionSearchNormalize(query),shortcut=receptionRoutineShortcut(key);
 const bundleMatches=query&&!shortcut?receptionBundleMatches(state.templates||[],key):[];
 const bundle=bundleMatches.length===1?bundleMatches[0]:null;
 const ids=new Set(findReceptionTherapies(state.therapies,query,state.templates||[])),selected=[];
 for(const label of box.querySelectorAll('.therapy-choice')){const check=label.querySelector('input');label.hidden=!ids.has(check.value);if(check.checked)selected.push(label.querySelector('[data-therapy-name]').textContent);}
 const result=box.querySelector('[data-therapy-results]');
 if(shortcut||bundle){
  const expected=shortcut?.ids||bundle.items.map(item=>item.therapyId);
  const omitted=[...new Set(expected)].filter(id=>!ids.has(id)).map(id=>state.therapies.find(t=>t.id===id)?.name||id);
  result.textContent=(shortcut?.name||bundle.name)+' · 포함 치료 '+ids.size+'개'+(omitted.length?' · 사용 중지 또는 미등록: '+omitted.join(', '):'');
 }else result.textContent=query?(ids.size?`검색 결과 ${ids.size}개`:(bundleMatches.length>1?'같은 이름의 치료 프리셋이 있습니다. 묶음 이름을 구분해 주세요.':'검색 결과 없음 · 치료명, 초성 또는 묶음 이름을 확인하세요.')):'치료를 선택하세요. 타이머는 자동 시작하지 않습니다.';
 const ambiguous=!shortcut&&!bundle&&therapyExactMatches(state.therapies.filter(t=>t.active),key).length>1;
 const code=therapyBookingCode(key);
 if(ambiguous)result.textContent+=' · 같은 약어가 있는 치료를 직접 선택하세요.';
 if(code&&ids.has('shockwave'))result.textContent+=' · 예약 코드: '+code.label+' · 타수는 자동 입력하지 않습니다.';
 box.querySelector('[data-action="reception-therapy-add"]').disabled=!query||!ids.size||ambiguous||Boolean(code);
 for(const label of box.querySelectorAll('.therapy-choice')){
  const t=state.therapies.find(row=>row.id===label.querySelector('input').value);
  const matched=query&&t&&therapySearchNames(t).find(n=>n!==t.name&&receptionSearchNormalize(n)===key);
  label.querySelector('[data-therapy-name]').title=matched?'일치한 이름: '+matched:'';
 }
 const preview=box.querySelector('[data-therapy-selected]');
 preview.textContent=selected.length?`최종 선택 ${selected.length}개 · ${selected.join(' · ')}`:'최종 선택 · 치료 없음';
 preview.title=preview.textContent;
}
document.addEventListener('input',e=>{if(e.target.matches?.('[data-therapy-search]'))updateReceptionTherapySearch(e.target.closest('.fix13-picker'));});
document.addEventListener('change',e=>{if(e.target.matches?.('.fix13-picker input[type=checkbox]'))updateReceptionTherapySearch(e.target.closest('.fix13-picker'));});
document.addEventListener('keydown',e=>{if(e.target.matches?.('[data-therapy-search]')&&e.key==='Enter'&&!e.isComposing){e.preventDefault();e.target.closest('.fix13-picker')?.querySelector('[data-action="reception-therapy-add"]')?.click();}});

function therapyStatisticsFilters(){const known=new Map(state.therapies.map(t=>[t.id,t.name]));for(const t of state.sessions)if(!known.has(t.therapyId))known.set(t.therapyId,t.label);return `<fieldset id="statsTherapyFilter" class="therapy-selection"><legend>통계에 포함할 치료</legend><div class="backup-grid">${[['all','전체'],['manual','도수만'],['shockwave','체외충격파만'],['none','선택 해제']].map(([id,label])=>`<button type="button" class="btn" data-action="stats-therapy-preset" data-preset="${id}">${label}</button>`).join('')}</div><div class="therapy-choice-grid">${[...known].map(([id,name])=>`<label class="therapy-choice"><input type="checkbox" value="${esc(id)}" ${statsTherapyIds===null||statsTherapyIds.includes(id)?'checked':''}><span>${esc(name)}</span></label>`).join('')}</div><p class="small">여러 치료를 선택할 수 있습니다. 선택 후 위의 ‘조회 · 새로고침’을 누르세요. Excel과 복사에도 같은 조건을 적용합니다.</p></fieldset>`;}
async function integrationSevenAction(a,el){
 if(a==='patient-directory-hub'){
  if(!userCan('view'))throw Error('조회 권한이 필요합니다.');
  openModal('환자 목록 및 이력',`<div class="settings-hub-grid"><button class="btn primary" data-action="patients">환자 목록</button><button class="btn" data-action="history">환자 이력</button></div>`,'patient-directory-hub');
  return true;
 }
 if(a==='room-display-tab'){showDisplaySettings(el.dataset.room);return true;}
 if(a==='queue-therapy-preset'){
  const box=el.closest('#receptionTherapies,#bedTherapies'),bundle=(state.templates||[]).find(t=>t.id===el.dataset.id&&t.active);
  if(!box||!bundle||!userCan('edit'))throw Error('사용할 치료 프리셋을 다시 확인하세요.');
  const ids=new Set(bundle.items.map(item=>item.therapyId)),added=[];
  for(const item of box.querySelectorAll('.therapy-choice input')){
   if(!ids.has(item.value))continue;
   item.checked=true;added.push(state.therapies.find(t=>t.id===item.value).name);
  }
  box.querySelector('[data-therapy-search]').value='';
  for(const button of box.querySelectorAll('[data-action="queue-therapy-preset"]'))button.setAttribute('aria-pressed',String(button===el));
  box.querySelector('[data-queue-preset-items]').textContent=bundle.name+' · '+(added.join(' · ')||'선택 가능한 치료 없음')+(ids.size>added.length?' · 사용 중지 항목 제외':'');
  updateReceptionTherapySearch(box);return true;
 }
 if(a==='reception-therapy-add'||a==='reception-therapy-clear'){
  const box=el.closest('.fix13-picker');if(!box)return true;
  const search=box.querySelector('[data-therapy-search]');
  if(a==='reception-therapy-add'&&(!search.value.trim()||el.disabled))return true;
  const ids=new Set(findReceptionTherapies(state.therapies,search.value,state.templates||[]));
  for(const check of box.querySelectorAll('.therapy-choice input')){
   if(a==='reception-therapy-clear')check.checked=false;
   else if(ids.has(check.value))check.checked=true;
  }
  if(a==='reception-therapy-clear'){
   search.value='';
   for(const button of box.querySelectorAll('[data-action="queue-therapy-preset"]'))button.setAttribute('aria-pressed','false');
   const hint=box.querySelector('[data-queue-preset-items]');if(hint)hint.textContent='기존 선택에 묶음을 더합니다.';
  }
  updateReceptionTherapySearch(box);return true;
 }

 if(a==='stats-therapy-preset'){const kind=el.dataset.preset;for(const box of $$('#statsTherapyFilter input')){const t=state.therapies.find(t=>t.id===box.value);box.checked=kind==='all'||kind!=='none'&&(t?.serviceKind||box.value)===kind;}return true;}
 if(a==='service-links'){openOfficeLinks(el);return true;}
 if(a==='office-admit-reload'){await reloadQuickAdmission(el);return true;}
 if(a==='backup-center'){if(!canManageStaff())throw Error('관리자만 백업·복구를 관리합니다.');openModal('백업 · 복구',`<div class="backup-shortcuts"><button type="button" class="btn" data-action="flow-save-detail">저장 · 동기화 상태</button><a class="btn" href="${config.mode==='local-secure'?'/cloud-sync.html':'/sync-manage'}" target="_blank" rel="noopener">클라우드 동기화 설정</a></div><ol class="backup-steps"><li><strong>기록 보관</strong><p>환자·방문·치료 기록 전체를 비밀번호로 암호화해 파일로 저장합니다.</p><button class="btn primary full" data-action="encrypted-backup">암호화 기록 백업</button></li><li><strong>백업 검사 · 복구</strong><p>백업 파일과 비밀번호로 내용과 기록 수를 먼저 확인합니다. 확인 전에는 현재 자료가 바뀌지 않습니다.</p><button type="button" id="backupRestorePick" class="btn full">백업 파일 선택</button><input id="backupRestoreFile" type="file" accept=".json" hidden></li><li><strong>서버 자동 백업</strong><p>외부 백업 상태와 최근 파일 검사를 확인합니다.</p><button class="btn full" data-action="backup-status">자동 백업 상태</button></li></ol><p class="small">백업 비밀번호는 별도로 보관하세요. 시그널 문구·소리 설정은 시그널 설정의 내보내기/가져오기를 사용합니다. 복원은 관리자 확인 후 현재 기록을 교체합니다.</p>`,'backup-center',true);$('#backupRestorePick').onclick=()=>$('#backupRestoreFile').click();$('#backupRestoreFile').onchange=async e=>{try{const f=e.target.files[0];if(f)await previewBackup(f)}catch(err){toast(err.message,true)}};return true;}
 return false;
}
