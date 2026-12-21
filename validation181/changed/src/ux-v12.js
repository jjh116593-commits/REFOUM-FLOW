/* UI wiring for the 1.2 update. Inlined into the application closure at build time. */
function columnsOptions(value){return [['auto','화면에 맞춤'],['4','가로형 · 4열'],['2','2열 세로 · 치료 상세'],['1','1열'],['3','3열'],['5','5열'],['6','6열']].map(([v,label])=>`<option value="${v}" ${String(value)===v?'selected':''}>${label}</option>`).join('');}
function scaleOptions(value){return P.SCALES.map(v=>`<option value="${v}" ${v===Number(value)?'selected':''}>${Math.round(v*100)}%</option>`).join('');}
function updateSplitBoardSizing(){
 const board=$('#board');if(board)board.style.removeProperty('--split-board-height');queueFitEightSizing();
}
function applyPresentation(){
 for(const [key,size] of Object.entries(P.panelSizes(displayPrefs.panelSizes)))document.documentElement.style.setProperty("--panel-text-"+key,size+"px");
 for(const [key,size] of Object.entries(P.textSizes(displayPrefs.textSizes)))document.documentElement.style.setProperty("--bed-text-"+key,size+"px");
 document.documentElement.dataset.treatmentLayout=displayPrefs.treatmentLayout||'two';
 document.documentElement.style.setProperty('--font-scale',String(displayPrefs.fontScale));document.documentElement.dataset.textLarge=displayPrefs.fontScale>1.3?'true':'false';
 const area=$('.room-scroll');if(!area)return;
 const useBedCards=typeof bedBoardEnabled==='function'&&bedBoardEnabled();
 const fit=applyFitEight(),split=fit||innerWidth>=1180&&!largeView&&(displayPrefs.columns==='2'||useBedCards);
 $('#boardArea').classList.toggle('split-workspace',split);
 // Move the existing dock and its registration action together, including on stacked screens.
 const dock=$('#waitingDock'),right=$('#sidePanelList'),left=$('.beds-region'),note=left?.querySelector('.layout-note');
 const toolsActive=Boolean($('#flowToolLayout')?.dataset?.tools)&&!frontdeskMode;
 const dockOnRight=toolsActive||split||useBedCards&&!largeView;
 const intake=$('#sgIntake');
 const useRail=intake&&useBedCards&&innerWidth>=1180&&!largeView&&!frontdeskMode&&!document.body.classList.contains('r9-drawer-closed')&&!workspace8Draft&&!workspace8Value().enabled;
 const rail=$('#flowToolsSide');
 const adjacent=rail&&toolsActive&&$('#flowToolLayout').dataset.tools==='chat'&&document.body.classList.contains('r9-drawer-closed')&&innerWidth>=1180&&innerHeight>=640&&useBedCards&&!largeView&&!workspace8Draft&&!workspace8Value().enabled;
 if(rail)rail.classList.toggle('stdChat',!!adjacent);
 if(dock&&right&&left){if(adjacent){if(dock.parentElement!==rail)rail.prepend(dock);}else if(useRail){if(dock.parentElement!==intake)intake.append(dock);}else if(dockOnRight&&dock.parentElement!==right)right.insertBefore(dock,right.firstElementChild);else if(!dockOnRight&&dock.parentElement!==left)left.insertBefore(dock,note||left.firstElementChild);}
 if(typeof placeEquipmentDock==='function')placeEquipmentDock();
 document.documentElement.dataset.therapyView=displayPrefs.therapyView||'full';
 const viewButton=$('#therapyViewButton');if(viewButton){const compact=displayPrefs.therapyView==='compact';viewButton.setAttribute('aria-pressed',String(compact));viewButton.classList.toggle('active',compact);$('#therapyViewLabel').textContent=compact?'전체 보기':'간단 보기';}
 let cols=P.fittedColumns(area.clientWidth||innerWidth,displayPrefs.columns,displayPrefs.fontScale);
 if(innerWidth<=760)cols=1;else if(innerWidth<1024)cols=Math.min(cols,2);
 presentationColumns=cols;$('#board').style.setProperty('--board-cols',String(cols));
 document.documentElement.dataset.boardColumns=!fit&&layout==='grid'?String(cols):'other';
 $('#boardColumns').value=displayPrefs.columns;$('#textScale').value=String(displayPrefs.fontScale);
 if(!fit)$('#boardWidthHint').textContent=Number(displayPrefs.columns)>cols&&!split?`요청 ${displayPrefs.columns}열 · 현재 ${cols}열 · 카드 최소 폭에 맞춤`:split?'좌측 베드 · 우측 입실 대기·일일 기록·알림':innerWidth<=760?'모바일 1열 · 아래 메뉴로 빠르게 이동':innerWidth<1024?'태블릿 최대 2열 · PC 정렬 설정은 유지':displayPrefs.columns==='auto'?`현재 ${cols}열 · 화면 폭에 자동 맞춤`:`${cols}열 · 화면 너비 맞춤 · 상세는 베드 선택`;
 updateSplitBoardSizing();scheduleFitLines();if(typeof workspace8Sync==='function')workspace8Sync();if($('#displayColumns'))$('#displayColumns').value=displayPrefs.columns;if($('#displayScale'))$('#displayScale').value=String(displayPrefs.fontScale);
}
function screenOptions(value,options){return options.map(([v,label])=>`<option value="${v}" ${String(value)===v?'selected':''}>${label}</option>`).join('');}
function showDisplaySettings(room=frontdeskMode?'frontdesk':'therapy'){
 if(room==='frontdesk'||room==='radiology'){showOtherRoomDisplay(room);return;}
 openModal('화면 설정',`${roomDisplayTabs('therapy')}<div class="sgSettings"><button type="button" class="btn" data-sg-edit="theme">색상 및 유리 효과</button><button type="button" class="btn" data-sg-edit="dock">호출바 설정</button></div>${window.RefoumLiquidAppearance?.settings()||''}<button type="button" class="btn" data-r9-action="r9-settings">빠른 접근 설정</button><button type="button" class="btn" data-action="r8-edit">화면 배치 편집</button><button class="btn" data-action="board-settings">베드 화면 설정</button>${callVisibilitySettings()}${typeof fix34DisplayControls==='function'?fix34DisplayControls():''}${canManageStaff()?effButton('display','대기실 전용 화면 연결'):''}<p class="small">변경 즉시 적용됩니다. 이 브라우저의 화면 설정이며 환자·치료 기록은 바뀌지 않습니다.</p>
 <section class="screen-settings-group"><h3>환자정보 가림</h3><label class="checkbox-line"><input type="checkbox" id="displayPrivacy" ${workPrefs.privacy?'checked':''}>환자명 · 차트번호 가림 <strong id="displayPrivacyStatus">${workPrefs.privacy?'ON':'OFF'}</strong></label><p class="small">ON이면 기존 환자정보 가림 규칙을 적용합니다. 이 브라우저에 저장됩니다.</p></section>
 <section class="screen-settings-group"><h3>메뉴 형태 · 색상 · 스타일</h3><div class="settings-hub-grid"><button class="btn" data-action="work-hybrid-settings">인터페이스 · 디자인 · 액션 바</button><button class="btn" data-action="work-mini-settings">미니 메뉴 · 직접 선택 / 자동 표시</button><button class="btn" data-action="appearance">색상 · 카드 스타일 · 대비</button></div><p class="small">좌측 메뉴는 대분류를 펼치는 방식입니다. 우측 상단 미니 메뉴는 사용 방식에 맞게 선택할 수 있습니다.</p></section>
 <section class="screen-settings-group"><h3>일일 치료 기록 · 환자 수</h3><div id="displayDailyPatientCounts" class="daily-count-options">${Object.entries(P.DAILY_PATIENT_LABELS).map(([key,label])=>`<label class="checkbox-line"><input type="checkbox" value="${key}" ${P.dailyPatientCounts(displayPrefs.dailyPatientCounts).includes(key)?'checked':''}>${label}</label>`).join('')}</div><p class="small">선택한 입실일 기준으로 같은 환자는 항목마다 한 번만 셉니다. 취소·삭제된 치료는 제외합니다.</p><div class="field"><label for="displayDailyPatientBasis">집계 기준</label><select id="displayDailyPatientBasis">${screenOptions(displayPrefs.dailyPatientBasis||'registered',[['registered','등록 기준'],['performed','시행 기준']])}</select></div><p class="small">등록 기준의 총 인원은 전체 입실 환자입니다. 시행 기준은 타이머 시작 또는 수동 시행 확인이 기록된 환자입니다. 여러 치료를 받은 환자는 각 항목에서 집계합니다.</p></section>
 <section class="screen-settings-group"><h3>베드 · 치료 표시</h3>
 <div class="field"><label for="displayStartMode">다음 접속의 기본 화면</label><select id="displayStartMode">${screenOptions(frontdeskHomeSelected()?'frontdesk':'board',[['board',stationName('therapy')],['frontdesk','안내데스크']])}</select></div>
 <div class="field"><label for="displayOverview">8베드 한눈에</label><select id="displayOverview">${screenOptions(fitEightEnabled?'on':'off',[['on','켜기 · 화면 높이에 맞춤'],['off','끄기 · 내용에 맞춰 표시']])}</select><p class="small">한눈에 표시가 어려운 작은 창이나 9개 이상 베드는 일반 화면을 사용합니다.</p></div>
 <div class="field"><label for="displayColumns">한 줄의 베드 개수 · 한눈에 OFF에서 적용</label><select id="displayColumns" ${fitEightEnabled?'disabled':''}>${columnsOptions(displayPrefs.columns)}</select></div>
 <div class="field"><label for="displayBedSummary">상단 베드 현황 표시줄</label><select id="displayBedSummary">${screenOptions(displayPrefs.bedSummary||'both',[['current','현재 치료 · 타이머 / 최근 체크'],['remaining','남은 치료 · 아이콘'],['both','현재 치료 + 남은 치료'],['off','요약 표시 끄기']])}</select></div><div class="field"><label for="displayBedStripSort">상단 베드 정렬</label><select id="displayBedStripSort">${screenOptions(displayPrefs.bedStripSort||'running',[['running','치료 진행 중 우선'],['occupied','입실 베드 우선'],['bed','기존 베드 배치 순서']])}</select></div><div class="field"><label for="displayBedStripRows">상단 베드 표시 줄 수</label><select id="displayBedStripRows">${screenOptions(String(displayPrefs.bedStripRows||1),[['1','한 줄'],['2','두 줄']])}</select></div><label class="checkbox-line"><input type="checkbox" id="displaySummaryCollapse" ${displayPrefs.bedSummaryCollapse!==false?'checked':''}>상세 치료 목록 접기 · 베드 높이 줄이기</label><p class="small">현황판 최상단을 한 줄 또는 두 줄로 표시합니다. 베드에 마우스를 올리면 이름·치료 부위를 확인할 수 있습니다. 환자명 가림을 켜면 이름은 가려지고 부위도 숨겨집니다. 베드를 누르면 해당 카드로 이동하고, 우클릭하면 빠른 메뉴를 엽니다. 접힌 치료 목록은 각 베드의 ‘치료 조작’ 버튼으로 펼칠 수 있습니다.</p>
 <div class="field"><label for="displayTreatmentLayout">베드 안의 치료 항목 배치</label><select id="displayTreatmentLayout">${screenOptions(displayPrefs.treatmentLayout||'two',[['two','2열 고정 · 한 줄에 치료 2개'],['responsive','자동 조절 · 좁은 베드는 1열']])}</select><p class="small">일반 화면과 8베드 한눈에에 함께 적용됩니다. 자동 조절은 베드 카드 폭 280px 이하에서 1열로 바뀝니다.</p></div>
 <div class="field"><label for="displayTherapyView">치료명 표시</label><select id="displayTherapyView">${screenOptions(displayPrefs.therapyView,[['full','전체 치료명'],['compact','간단 보기 · 아이콘 / 짧은 이름']])}</select></div></section>
 <section class="screen-settings-group"><h3>크기 · 작업 영역</h3>
 <div class="bed-text-settings">${Object.entries({bed:"베드 이름",patient:"환자 이름",chart:"차트번호",body:"치료 부위"}).map(([key,label])=>`<div class="field"><label for="bedText-${key}">${label} 크기</label><select id="bedText-${key}" data-bed-text="${key}">${screenOptions(P.textSizes(displayPrefs.textSizes)[key],[14,16,18,20,22,24,28,32].map(n=>[String(n),n+"px"+(n===P.TEXT_DEFAULTS[key]?" · 기본":"")]))}</select></div>`).join('')}</div><p class="small">베드의 네 항목은 위 크기로 표시됩니다. 전체 글자 배율과 별도로 적용하며 이 브라우저에 저장합니다. 긴 내용은 줄바꿈됩니다.</p>
 <div class="field"><label for="displayScale">전체 글자 크기</label><select id="displayScale">${scaleOptions(displayPrefs.fontScale)}</select></div>
 <div class="field"><label for="displayLayout">베드 정렬 방식</label><select id="displayLayout">${screenOptions(layout,[['grid','자동 정렬'],['room','드래그 정렬']])}</select></div>
 <div class="form-two">${Object.entries({title:"업무 패널 제목 크기",body:"업무 패널 본문 크기"}).map(([key,label])=>`<div class="field"><label for="panelText-${key}">${label}</label><select id="panelText-${key}" data-panel-text="${key}">${screenOptions(P.panelSizes(displayPrefs.panelSizes)[key],(key==='title'?[16,18,20,22,24,28]:[12,14,16,18,20,22,24]).map(n=>[String(n),n+'px']))}</select></div>`).join('')}</div><p class="small">PC 업무 패널의 제목·본문에 적용합니다. 모바일은 제목 18px·본문 16px로 표시합니다.</p>
 <div class="field"><label for="displaySidePanel">우측 업무 패널</label><select id="displaySidePanel">${screenOptions(sidePanelMode,[['all','전체'],['journal','일일 일지'],['appointments','오늘 예약'],['alerts','종료 알림']])}</select></div>
 <div class="field"><label for="displayLargeView">조회 중심 큰 화면 · 물리치료실 전용</label><select id="displayLargeView" ${frontdeskMode?'disabled':''}>${screenOptions(largeView?'on':'off',[['off','일반 업무 화면'],['on','큰 화면']])}</select></div>
 <button class="btn" data-action="resize-reset">좌우 패널 너비 초기화</button></section>
 <section class="screen-settings-group"><h3>디자인 · 정보 표시</h3>${bedDesignControls()}
 </section>
 <div class="modal-footer"><button class="btn" data-action="reset-display">열 수 · 글자 · 치료 표시 초기화</button><button class="btn primary" data-action="close-modal">닫기</button></div>`,'display-settings');}
 async function displaySettingsChange(e){const id=e.target.id,value=e.target.value;
 if(id==='hideBoardBranding'){deviceStorage.setItem('refoum-hide-board-brand',e.target.checked?'yes':'no');applyWorkspaceBranding();return true;}
 if(id==='workspaceBedIcon'){deviceStorage.setItem('refoum-bed-icon',value);renderBoard();return true;}
 if(id==='hideMainCallShortcut'){deviceStorage.setItem('refoum-main-call-hidden',e.target.checked?'yes':'no');paintWorkNav();paintMiniMenu();return true;}
 if(id==='settingsDeskLook'){
  deviceStorage.setItem(OFFICE_DESK_THEME,value==='radiology'?'radiology':'standard');
  applyDeskLook();return true;
 }
 if(id==='settingsRadioMode'||id==='settingsRadioPreset'){
  let p=A.readRadiologySettings(deviceStorage);
  p=id==='settingsRadioMode'?A.normalize({...p,mode:value}):value==='custom'?p:A.preset(value,p);
  deviceStorage.setItem(A.RADIOLOGY_KEY,JSON.stringify(p));return true;
 }
 if(id==='displayDailyPatientBasis'){displayPrefs.dailyPatientBasis=value==='performed'?'performed':'registered';savePrefs();renderReport();return true;}
 if(e.target.closest?.('#displayDailyPatientCounts')){
  displayPrefs.dailyPatientCounts=P.dailyPatientCounts($$('#displayDailyPatientCounts input:checked').map(box=>box.value));
  savePrefs();renderReport();return true;
 }
 if(id==='displayBedStripSort'||id==='displayBedStripRows'){if(id==='displayBedStripSort')displayPrefs.bedStripSort=value;else displayPrefs.bedStripRows=Number(value)===2?2:1;savePrefs();renderBoard();return true;}
 if(id==='displayBedSummary'||id==='displaySummaryCollapse'){if(id==='displayBedSummary')displayPrefs.bedSummary=value;else {displayPrefs.bedSummaryCollapse=e.target.checked;bedSummaryExpanded.clear();}savePrefs();renderBoard();return true;}
  if(e.target.dataset?.panelText){displayPrefs.panelSizes=P.panelSizes({...displayPrefs.panelSizes,[e.target.dataset.panelText]:Number(value)});savePrefs();applyPresentation();return true;}
  if(e.target.dataset?.bedText){displayPrefs.textSizes=P.textSizes({...displayPrefs.textSizes,[e.target.dataset.bedText]:Number(value)});savePrefs();applyPresentation();renderBoard();return true;}
  if(id==='displayStartMode'){deviceStorage.setItem(FRONTDESK_HOME_KEY,value);toast('이 PC의 기본 화면을 저장했습니다.');return true;}
  if(id==='displayTreatmentLayout'){displayPrefs.treatmentLayout=value==='responsive'?'responsive':'two';savePrefs();applyPresentation();renderBoard();return true;}
  if(id==='displayOverview'){if(fitEightEnabled!==(value==='on'))toggleFitEight();$('#displayColumns').disabled=fitEightEnabled;return true;}
  if(id==='displayTherapyView'){displayPrefs.therapyView=value==='compact'?'compact':'full';savePrefs();applyPresentation();renderBoard();return true;}
  if(id==='displayLayout'){layout=value==='room'?'room':'grid';savePrefs();renderBoard();return true;}
  if(id==='displaySidePanel'){setSidePanelView(value);return true;}
  if(id==='displayLargeView'){if(frontdeskMode)return true;if(largeView!==(value==='on'))await v1Action('large-view',e.target);return true;}
  if(id==='displayPrivacy'){if(workPrefs.privacy!==e.target.checked)togglePrivacy();const status=$('#displayPrivacyStatus');if(status)status.textContent=workPrefs.privacy?'ON':'OFF';return true;}
  return false;
 }

function cancelDrag(renderAfter=true){stopBoardDragScroll();if(!drag)return;const d=drag;drag=null;try{d.handle.releasePointerCapture(d.pointerId);}catch{}d.handle.setAttribute('aria-grabbed','false');d.card.classList.remove('dragging');$$('.bed-card.drop-target,.rb-card.drop-target').forEach(x=>x.classList.remove('drop-target'));if(renderAfter)renderBoard();}
async function saveBedOrder(ids,focusId){
 const original=orderedAreaBeds();if(ids.some((id,i)=>C.bedArea(state.beds.find(b=>b.id===id))!==C.bedArea(original[i]))){toast('베드 위치 정렬은 같은 구역 안에서 가능합니다. 환자 이동은 환자 이름을 끌어 놓으세요.',true);renderBoard();return;}
 if(ids.join('|')===P.orderBeds(state.beds).map(b=>b.id).join('|')){renderBoard();return;}
 try{await dispatch({type:'REORDER_BEDS',bedIds:ids});const bed=state.beds.find(b=>b.id===focusId);$('#layoutAnnounce').textContent=`${bed?.number||''}번 베드를 ${ids.indexOf(focusId)+1}번째 칸과 맞바꿨습니다. 타이머는 유지됩니다.`;}
 catch(e){fail(e);renderBoard();}
 document.querySelector('[data-drag="'+CSS.escape(focusId)+'"]')?.focus({preventScroll:true});
}
function renderDesktopButton(){const b=$('#desktopButton');if(!b)return;const on=desktopManager.enabled&&desktopManager.permission==='granted';b.innerHTML=icon('bell')+(desktopManager.lastError?'바탕화면 알림 점검 필요':'바탕화면 알림 '+(on?'ON':'OFF'));b.classList.toggle('active',on);b.title=desktopManager.lastError||'운영체제 알림 권한과 시험';}
function persistDesktopPrefs(){try{deviceStorage.setItem('pt-board-desktop-v12',JSON.stringify({enabled:desktopManager.enabled}));}catch{toast('이 기기의 바탕화면 알림 설정을 저장하지 못했습니다.',true);}renderDesktopButton();}
function focusDesktopAlert(bed,test){
 if(authenticatedMode()&&!currentUser){showLogin();return;}
 if(Number.isInteger(bed)){const b=state.beds.find(x=>x.number===bed);if(b)selectBed(b.id);}
 if(test&&!testAlarmPending){toast('바탕화면 알림 시험에서 돌아왔습니다. 치료 종료 확인은 별도 버튼입니다.');return;}
 alarmViewAll=false;renderAlarm();if(!$('#alarmModal').open)$('#alarmModal').showModal();
}
function showDesktopSettings(){const permission=desktopManager.permission,on=desktopManager.enabled&&permission==='granted';openModal('바탕화면 팝업 알림',`<div class="settings-heading"><span class="settings-icon">${icon('bell')}</span><div><strong>다른 프로그램을 보고 있어도 알림</strong><p>웹페이지 안의 작은 안내창이 아니라, Windows·Mac의 시스템 알림을 요청합니다.</p></div></div><div class="notice"><strong>상태: ${on?'사용 중':permission==='denied'?'브라우저에서 차단됨':permission==='unsupported'?'지원 환경 확인 필요':'꺼짐 / 허용 필요'}</strong><br>개인정보 보호를 위해 베드번호·치료명만 표시합니다. 팝업 클릭은 현황판으로 이동할 뿐, 치료 종료를 확인 처리하지 않습니다.</div>${desktopManager.lastError?`<div class="notice amber">${esc(desktopManager.lastError)}</div>`:''}<div class="backup-grid"><button class="btn primary" data-action="desktop-enable" ${!desktopManager.supported?'disabled':''}>${icon('bell')}바탕화면 알림 허용</button><button class="btn" data-action="desktop-disable">이 기기 팝업 끄기</button><button class="btn soft" data-action="desktop-test" ${!on?'disabled':''}>5초 후 바탕화면 알림 시험</button><button class="btn" data-action="alarm-settings">${icon('volume')}반복음 · 볼륨 설정</button></div><div class="notice amber"><strong>서버와 현황판 탭은 켜 두어야 합니다.</strong> 다른 창으로 전환하거나 브라우저를 최소화할 수 있지만, 브라우저 종료·탭 절전·PC 잠자기에서는 알림이 지연되거나 중단될 수 있습니다. 잠금화면 원격 푸시와는 별도 기능입니다.</div><p><strong>Windows:</strong> 설정 → 시스템 → 알림에서 사용 브라우저의 배너를 허용하고 방해 금지를 확인하세요.<br><strong>Mac:</strong> 시스템 설정 → 알림에서 브라우저/웹사이트의 알림을 허용하고 집중 모드를 확인하세요.</p><p class="small">팝업의 위치·디자인·유지 시간은 운영체제와 브라우저가 결정합니다. Windows 우측 아래와 같은 위치를 웹앱이 강제로 지정하지 않습니다. 이 팝업은 무음 요청이며, 선택한 반복음은 열린 현황판의 웹 오디오에서 재생합니다. 헤드폰·PC 음량도 확인하세요.</p>`,'desktop-settings');}
function scheduleDesktopTest(){if(!desktopManager.enabled||desktopManager.permission!=='granted')throw Error('먼저 바탕화면 알림을 허용하세요.');const epoch=sessionEpoch;clearTimeout(desktopTestTimeout);closeModal();toast('5초 후 바탕화면 알림 시험: 다른 창으로 전환해 보세요.');desktopTestTimeout=setTimeout(async()=>{if(epoch!==sessionEpoch)return;const ok=await desktopManager.test();if(epoch===sessionEpoch&&!ok)toast(desktopManager.lastError||'알림 권한을 다시 확인하세요.',true);},5000);}

// Fit labels to their real available width, respecting a readable minimum.
// This changes only rendering, never any stored patient name/therapy label.
let fitFrame=0,fitCanvas=null;
function scheduleFitLines(){if(fitFrame)return;fitFrame=requestAnimationFrame(()=>{fitFrame=0;fitBoardLines();});}
function fitBoardLines(){
 const nodes=$$('#board .fit-line');if(!nodes.length)return;
 if(!fitCanvas)fitCanvas=document.createElement('canvas');
 const ctx=fitCanvas.getContext('2d');if(!ctx)return;
 // Reset in one pass, measure in a second pass, write in a final pass to avoid layout thrash.
 nodes.forEach(el=>el.style.removeProperty('--fit-size'));
 const changes=[];
 for(const el of nodes){
  const width=el.clientWidth;if(width<=0)continue;
  const css=getComputedStyle(el),base=parseFloat(css.fontSize),text=el.textContent||'';
  if(!base||!text)continue;
  ctx.font=`${css.fontStyle} ${css.fontWeight} ${base}px ${css.fontFamily}`;
  const spacing=(parseFloat(css.letterSpacing)||0)*Math.max(0,[...text].length-1);
  const natural=ctx.measureText(text).width+spacing;
  const available=Math.max(0,width-(parseFloat(css.paddingLeft)||0)-(parseFloat(css.paddingRight)||0)-1);
  const floor=Math.min(base,Number(el.dataset.fitMin||12)*displayPrefs.fontScale);
  const target=Math.max(floor,Math.min(base,Math.floor(base*available/Math.max(natural,1)*10)/10));
  changes.push([el,target]);
 }
 for(const [el,size] of changes)el.style.setProperty('--fit-size',size+'px');
}
if(document.fonts?.ready)document.fonts.ready.then(()=>scheduleFitLines());

// v1.9.57: one auto-scroll loop for pointer bed moves and native patient/queue drags.
let boardDragScrollFrame=0,boardDragPoint=null,boardDragScrollAt=0;
function boardDragActive(){return !!(drag||visitDrag||queueDragId);}
function stopBoardDragScroll(){if(boardDragScrollFrame)cancelAnimationFrame(boardDragScrollFrame);boardDragScrollFrame=0;boardDragPoint=null;boardDragScrollAt=0;}
function dragEdgeSpeed(y,top,bottom){const edge=Math.min(72,(bottom-top)/3);if(edge<=0||y<top-16||y>bottom+16)return 0;if(y<top+edge)return -650*Math.min(1,(top+edge-y)/edge);if(y>bottom-edge)return 650*Math.min(1,(y-bottom+edge)/edge);return 0;}
function paintBedDragTarget(x,y){if(!drag)return;const box=$('.room-scroll').getBoundingClientRect();$$('.bed-card.drop-target,.rb-card.drop-target').forEach(el=>el.classList.remove('drop-target'));if(x<box.left-12||x>box.right+12||y<Math.max(0,box.top)-12||y>Math.min(innerHeight,box.bottom)+12){drag.index=null;return;}const cards=$$('#board .bed-card,#board .rb-card'),i=P.nearest(cards.map(el=>el.getBoundingClientRect()),x,y);drag.index=i;if(i>=0)cards[i].classList.add('drop-target');}
function paintNativeDragTarget(x,y){if(!visitDrag&&!queueDragId)return;$$('.queue-drop-target').forEach(el=>el.classList.remove('queue-drop-target'));const target=document.elementFromPoint(x,y)?.closest?.('[data-queue-drop="true"]'),b=state.beds.find(b=>b.id===target?.dataset.bed);if(b&&!b.visitId&&(b.readiness||'ready')==='ready')target.classList.add('queue-drop-target');}
function trackBoardDragScroll(x,y){if(!boardDragActive()||!Number.isFinite(x)||!Number.isFinite(y))return;boardDragPoint={x,y};if(!boardDragScrollFrame)boardDragScrollFrame=requestAnimationFrame(stepBoardDragScroll);}
function stepBoardDragScroll(at){boardDragScrollFrame=0;if(!boardDragActive()||!boardDragPoint||document.hidden){stopBoardDragScroll();return;}const {x,y}=boardDragPoint,dt=boardDragScrollAt?Math.min(32,at-boardDragScrollAt)/1000:1/60;boardDragScrollAt=at;
 const board=$('.room-scroll'),root=document.scrollingElement;let moved=false;
 // Scroll the bed region first; once it reaches its limit, continue through outer containers.
 for(let el=board;el;el=el.parentElement){if(el===root||el===document.body||el===document.documentElement)continue;const css=getComputedStyle(el);if(!/(auto|scroll)/.test(css.overflowY)||el.scrollHeight<=el.clientHeight+1)continue;const r=el.getBoundingClientRect();if(x<r.left-16||x>r.right+16)continue;const speed=dragEdgeSpeed(y,Math.max(0,r.top),Math.min(innerHeight,r.bottom)),before=el.scrollTop;if(!speed)continue;el.scrollTop+=speed*dt;if(Math.abs(el.scrollTop-before)>.1){moved=true;break;}}
 if(!moved&&root){const r=board?.getBoundingClientRect();if(r&&x>=r.left-16&&x<=r.right+16){const speed=dragEdgeSpeed(y,0,innerHeight);if(speed)root.scrollTop+=speed*dt;}}
 if(drag)paintBedDragTarget(x,y);else paintNativeDragTarget(x,y);
 boardDragScrollFrame=requestAnimationFrame(stepBoardDragScroll);
}
document.addEventListener('dragover',e=>{if(!visitDrag&&!queueDragId)return;trackBoardDragScroll(e.clientX,e.clientY);},true);
for(const event of ['drop','dragend'])document.addEventListener(event,stopBoardDragScroll,true);
document.addEventListener('dragleave',e=>{if(!e.relatedTarget&&(e.clientX<=0||e.clientY<=0||e.clientX>=innerWidth||e.clientY>=innerHeight))stopBoardDragScroll();},true);
document.addEventListener('keydown',e=>{if(e.key==='Escape')stopBoardDragScroll();},true);
window.addEventListener('blur',()=>{stopBoardDragScroll();if(drag)cancelDrag();});
document.addEventListener('visibilitychange',()=>{if(document.hidden){stopBoardDragScroll();if(drag)cancelDrag();}});
