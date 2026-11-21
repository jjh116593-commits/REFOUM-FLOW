/* v1.5: device-local appearance, staged preview, and mobile navigation.
   All clinical commands still pass through the original authenticated dispatcher. */
const A=PTAppearance;
let appearance=A.normalize(),appearanceDraft=null,appearanceEpoch=0;
let themeMedia=null,drawerReturnFocus=null,mobileRecordView='cards';
const mobileWidth=()=>window.innerWidth<=760;
function applyAppearance(p=appearance){
 const root=document.documentElement,t=A.applyRoot(root,p,!!themeMedia?.matches);document.querySelector('meta[name="theme-color"]')?.setAttribute('content',t.vars['--bg']);
 // Browser-tab icon follows the same accessible palette. Installed OS home-screen icons retain official artwork.
 const favicon=document.querySelector('link[rel="icon"]'),iconSvg=document.querySelector('#workNavSurface .rf-static-vector');
 if(favicon&&iconSvg){if(p.logoColorMode==='original')favicon.setAttribute('href','./icon.svg');else{
  const colored=iconSvg.outerHTML.replaceAll('currentColor',t.vars['--brand-logo-color']).replaceAll('var(--brand-icon-bg)',t.vars['--brand-icon-bg']).replaceAll('var(--brand-icon-fg)',t.vars['--brand-icon-fg']);
  favicon.setAttribute('href','data:image/svg+xml;charset=utf-8,'+encodeURIComponent(colored));
 }}
 applyDeskLook();scheduleFitLines();updateAppearancePreview();
}
function initAppearance(){
 appearance=A.readSettings(deviceStorage);
 themeMedia=window.matchMedia?.('(prefers-color-scheme: dark)');
 const update=()=>applyAppearance(appearanceDraft||appearance);if(themeMedia?.addEventListener)themeMedia.addEventListener('change',update);else themeMedia?.addListener?.(update);
 window.addEventListener('storage',event=>{if(!IS_TRAINING&&!appearanceDraft&&(event.key===A.KEY||event.key===null)){appearance=A.readSettings(deviceStorage);applyAppearance();}});
 applyAppearance();
}
function discardAppearancePreview(){appearanceEpoch++;if(!appearanceDraft)return;appearanceDraft=null;applyAppearance();}
function updateAppearancePreview(){
 if(!appearanceDraft||!$('#appearanceStatus'))return;
 $('#appearanceStatus').textContent='미리보기 중 · 저장 전에는 원래 설정으로 돌아갈 수 있습니다.';
 const a=appearanceDraft;$$('[data-theme-preset]').forEach(b=>b.setAttribute('aria-pressed',b.dataset.themePreset===a.preset?'true':'false'));
 if($('#accentHex'))$('#accentHex').textContent=a.accent.toUpperCase();if($('#tintHex'))$('#tintHex').textContent=a.tint.toUpperCase();
 if($('#logoHex'))$('#logoHex').textContent=a.logoColor.toUpperCase();
 if($('#appearance-logoColorMode'))$('#appearance-logoColorMode').value=a.logoColorMode;
}
function themeSelect(key,choices){const p=appearanceDraft;return `<select id="appearance-${key}" data-appearance="${key}">${choices.map(([v,t])=>`<option value="${v}" ${String(p[key])===String(v)?'selected':''}>${t}</option>`).join('')}</select>`;}
function showAppearance(){
 // Open first so leaving another modal retains its existing cleanup behavior.
 openModal('색상 · 스타일 설정','','appearance',true);appearanceDraft={...appearance};appearanceEpoch++;
 paintAppearance();applyAppearance(appearanceDraft);const save=document.createElement('button');save.id='appearanceSaveTop';save.className='btn primary';save.dataset.action='theme-save-top';save.textContent='저장';$('#modal [data-action="close-modal"]').before(save);
}
function paintAppearance(){const p=appearanceDraft;if(!p)return;
 $('#modalBody').innerHTML=`<div class="appearance-heading"><div><span class="eyebrow">RE:FOUM / MY WORK BOARD</span><h3>편한 색상으로, 읽기 쉬운 화면으로.</h3><p>이 브라우저의 화면만 바꿉니다. 환자·타이머·알림 기록은 그대로 유지됩니다.</p></div><span class="pill blue">기기별 설정</span></div>
 <div class="notice">화면 설정은 브라우저마다 별도 저장됩니다. 현재 카드: ${p.cardStyle==='soft'?'뉴모피즘':p.cardStyle==='flat'?'플랫':'테두리'} · 대비: ${p.contrast==='high'?'높음':'기본'}<br>${window.matchMedia?.('(forced-colors: active)').matches?'브라우저 강제 색상 모드가 켜져 있어 그림자 대신 테두리로 표시합니다. Edge 설정 → 접근성 → 페이지 색상과 Windows 대비 테마를 확인하세요.':'그림자가 보이지 않으면 뉴모피즘 적용 후 저장하세요. 크롬 테마 파일을 가져오면 동일한 색상 설정도 옮길 수 있습니다.'}<br><button type="button" class="btn small" data-action="theme-relief">뉴모피즘 적용 · 미리보기</button></div>
 <div class="appearance-layout"><div class="appearance-controls">
 <fieldset><legend>01. 색상 프리셋</legend><div class="theme-presets">${A.PRESETS.map(x=>`<button type="button" class="theme-preset" data-action="theme-preset" data-theme-preset="${x.id}" aria-pressed="${p.preset===x.id}"><span class="theme-swatch" style="background:${x.accent}" aria-hidden="true"></span><span>${x.name}</span></button>`).join('')}</div></fieldset>
 <fieldset><legend>02. 직접 색상 선택</legend><div class="theme-color-grid"><label for="appearance-accent">주요 버튼 색상<div><input type="color" id="appearance-accent" data-appearance="accent" value="${p.accent}" aria-label="주요 버튼 색상"><code id="accentHex">${p.accent}</code></div></label><label for="appearance-tint">배경 바탕색<div><input type="color" id="appearance-tint" data-appearance="tint" value="${p.tint}" aria-label="배경 바탕색"><code id="tintHex">${p.tint}</code></div></label></div><p class="small">배경은 선택한 색을 옅게 반영합니다. 글자가 묻히지 않도록 버튼과 글자의 명도는 자동 보정합니다.</p></fieldset>
 <fieldset><legend>미선택 메뉴 배경</legend><div class="form-two"><label for="appearance-menuFill">배경 방식${themeSelect('menuFill',[['tint','테마 연한색'],['surface','화면 바탕색 · 다크 모드 연동'],['white','흰색'],['custom','직접 지정']])}</label><label for="appearance-menuColor">직접 지정 색상<input type="color" id="appearance-menuColor" data-appearance="menuColor" value="${p.menuColor}"></label></div><p class="small">선택하지 않은 메뉴·보조 버튼에 적용됩니다. 글자색은 읽기 쉽도록 자동 보정됩니다. 실제 사용 불가 버튼과 치료 상태색은 구분해서 유지합니다.</p></fieldset>
 <fieldset><legend>03. 화면 스타일</legend><div class="form-two"><label for="appearance-mode">화면 모드 · 다크 모드${themeSelect('mode',[['light','밝은 화면'],['dark','어두운 화면'],['system','기기 설정에 맞춤']])}</label><label for="appearance-cardStyle">카드 표현${themeSelect('cardStyle',[['soft','뉴모피즘 · 입체 그림자'],['flat','깔끔한 플랫'],['outline','선명한 테두리']])}</label><label for="appearance-radius">모서리 모양${themeSelect('radius',[[4,'작은 둥글기'],[12,'기본 둥글기'],[20,'많이 둥글게']])}</label><label for="appearance-density">화면 밀도${themeSelect('density',[['compact','촘촘하게'],['standard','기본'],['comfortable','여유 있게']])}</label><label for="appearance-contrast">대비${themeSelect('contrast',[['normal','기본 대비'],['high','더 진한 테두리·강조']])}</label></div></fieldset>
 <fieldset><legend>04. RE:FOUM 로고 · 제목 서체</legend>
 <div class="form-two"><label for="appearance-logoColorMode">로고 색상 방식${themeSelect('logoColorMode',[['theme','웹 주요 색상과 자동 연동'],['custom','로고 전용 색상 선택'],['original','공식 원본 색상 유지']])}</label><label for="appearance-headingStyle">제목 서체${themeSelect('headingStyle',[['brand','브랜드형 · 기하학적 굵은 글씨'],['clean','심플형 · 단정한 글씨'],['strong','강조형 · 더 두꺼운 글씨']])}</label></div>
 <div class="theme-color-grid"><label for="appearance-logoColor">로고 색상 직접 지정<div><input type="color" id="appearance-logoColor" data-appearance="logoColor" value="${p.logoColor}" aria-label="RE:FOUM 로고 전용 색상"><code id="logoHex">${p.logoColor}</code></div></label></div>
 <p class="small">자동 연동은 주요 버튼 색상 변경과 함께 적용됩니다. 로고의 공식 형태는 유지하며 색상만 바뀝니다. 대비가 부족한 색은 읽기 쉽게 보정합니다. 제목의 한글 글꼴은 기기에 설치된 산세리프 서체를 이용해 조화롭게 표현합니다.</p>
 <div class="brand-preview-group"><div class="brand-preview-mark" role="img" aria-label="RE:FOUM 브랜드 로고 미리보기"></div><strong class="brand-preview-title">RE:FOUM FLOW</strong><small>로고·제목 적용 미리보기</small></div>
 </fieldset>
 </div><aside class="appearance-sample"><div class="sample-caption">가상 예시 · 실제 화면에도 미리보기</div><article class="bed-card sample-bed"><div class="between"><strong>1번 베드</strong><span class="pill green">치료 중</span></div><h3>예시 환자</h3><p>차트 000001 · 우측 어깨</p><div class="sample-treatment"><strong>표층열치료</strong><b class="sample-time">12:30</b><span class="pill blue">타이머</span></div><div class="sample-treatment sample-checked"><strong>재활저출력레이저</strong><b class="sample-slash">/</b><span>시행 확인</span></div><div class="sample-status"><span class="pill red">종료 확인 필요</span><span class="pill amber">일시정지</span></div><button type="button" class="btn primary full" disabled>주요 버튼 예시</button></article><p class="small">종료·주의·시행 완료의 상태색은 색상 프리셋과 분리합니다. 색뿐 아니라 문구와 / 표시도 유지합니다.</p><div class="notice">글자·열 수는 <button type="button" class="text-btn" data-action="display-settings">화면·글자 설정</button>에서 바꿀 수 있습니다.<br>이 메뉴를 나가면 저장하지 않은 미리보기는 취소됩니다.</div></aside></div>
 <div class="appearance-actions"><div class="flex"><button class="btn" data-action="theme-reset">기본 테마 미리보기</button><button class="btn" data-action="theme-export">테마 파일 저장</button><button class="btn" data-action="theme-import">테마 파일 가져오기</button><input type="file" id="appearanceFile" accept=".json,application/json" hidden></div><p class="small">테마 파일에는 환자정보·계정·알람 설정을 넣지 않습니다. 다른 PC에 같은 테마를 적용할 때 사용하세요.</p><div id="appearanceStatus" class="small" role="status"></div><div class="modal-footer"><button class="btn" data-action="close-modal">취소 · 원래대로</button><button class="btn primary" data-action="theme-save">이 기기에 저장</button></div></div>`;
 const brandSvg=document.querySelector('.rf-approved');if(brandSvg){const clone=brandSvg.cloneNode(true);clone.removeAttribute('aria-hidden');$('#modal .brand-preview-mark')?.appendChild(clone);}
 drawIcons($('#modal'));updateAppearancePreview();
}
async function appearanceAction(a,el){
 if(a==='theme-relief'){if(appearanceDraft){appearanceDraft=A.normalize({...appearanceDraft,cardStyle:'soft',contrast:'normal'});paintAppearance();applyAppearance(appearanceDraft);}return true;}
 switch(a){
 case 'appearance':showAppearance();return true;
 case 'theme-preset':if(appearanceDraft){appearanceDraft=A.preset(el.dataset.themePreset,appearanceDraft);paintAppearance();applyAppearance(appearanceDraft);}return true;
 case 'theme-reset':appearanceDraft=A.normalize();paintAppearance();applyAppearance(appearanceDraft);return true;
 case 'theme-save-top':
 case 'theme-save':{if(!appearanceDraft)return true;const next=A.normalize(appearanceDraft);try{deviceStorage.setItem(A.KEY,JSON.stringify(next));}catch{throw Error('이 브라우저에서 테마 설정을 저장하지 못했습니다. 저장 공간·권한을 확인하세요.');}appearance=next;appearanceDraft=null;appearanceEpoch++;applyAppearance();closeModal();toast('이 기기의 색상·스타일을 저장했습니다. 치료 기록은 바뀌지 않습니다.');return true;}
 case 'theme-export':download(new Blob([A.serialize(appearanceDraft||appearance)],{type:'application/json'}),'CARE-BOARD-theme.json');return true;
 case 'theme-import':$('#appearanceFile')?.click();return true;
 case 'mobile-menu':showMobileMenu();return true;
 case 'toggle-privacy':if(modalKind==='mobile-menu'){togglePrivacy();showMobileMenu();return true;}return false;
 case 'mobile-home':closeModal();closePanel();window.scrollTo({top:0,behavior:reducedMotion()?'auto':'smooth'});return true;
 case 'mobile-records':closePanel();showReport();return true;
 case 'mobile-record-layout':mobileRecordView=el.dataset.value==='table'?'table':'cards';renderMobileReport();return true;
 case 'mobile-queue':closePanel();showQueue();return true;
 case 'mobile-alerts':closePanel();alarmViewAll=true;renderAlarm();if(!$('#alarmModal').open)$('#alarmModal').showModal();return true;
 default:return false;
 }
}
function reducedMotion(){return window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;}
function showMobileMenu(){
 openModal('메뉴 · 화면 설정',`<p class="mobile-menu-intro">모바일은 한 열로 크게 표시합니다. 같은 병원 서버에 로그인하면 PC와 같은 치료 기록을 사용합니다.</p><div class="mobile-menu-grid">${[
 ['statistics','sheet','일별 · 월별 통계','원본 기록 집계'],['training','exercise','직원 연습 모드','가상 자료로만 교육'],['safe-update','shield','안전 업데이트','백업 · 진료 재개'],['user-guide','sheet','전체 기능 설명서','설치부터 백업까지'],['appearance','palette','색상 · 스타일','내 기기에 맞게'],['display-settings','grid','글자 · 정렬','크기와 PC 열 수'],['alarm-settings','volume','알람 설정','소리 · 볼륨'],['desktop-settings','bell','바탕화면 알림','권한 · 시험'],['appointments','sheet','예약표 가져오기','Excel · CSV → 대기·베드'],['patients','users','전체 환자 목록','검색 · 베드 배정'],['history','history','환자 이력','과거 치료 조회'],['team','users','담당자 · 알림','베드별 담당'],['closing','check','마감 점검','미처리 확인'],['storage','cloud','저장 · 연결','백업 · 로그인'],['therapies','settings','치료 항목','타이머 / 체크'],['clinic','cross','병원명 · 로고','공용 병원 설정'],['templates','grid','치료 묶음','자주 쓰는 구성'],['toggle-privacy','shield','환자명 가림 '+(workPrefs.privacy?'ON':'OFF'),'이름 · 차트 보호']
 ].map(([a,i,t,s])=>`<button class="mobile-menu-item" data-action="${a}">${icon(i)}<span><strong>${t}</strong><small>${s}</small></span>${icon('chevron')}</button>`).join('')}</div><div class="notice">이 화면은 새 휴대폰 앱이나 원격 푸시 연결이 아닙니다. 병원 내부 서버의 HTTPS 주소에 접근할 수 있어야 합니다.</div>`,'mobile-menu');
}
function syncMobileUI(){
 if(!$('#mobileNav'))return;const pending=state.alerts.filter(a=>!a.ackAt).length,waiting=(state.queue||[]).filter(x=>x.status==='waiting').length;
 $('#mobileAlertCount').textContent=pending>99?'99+':String(pending);$('#mobileAlertCount').hidden=!pending;$('#mobileQueueCount').textContent=waiting>99?'99+':String(waiting);$('#mobileQueueCount').hidden=!waiting;
 const avail=state.beds.filter(b=>!b.visitId&&(b.readiness||'ready')==='ready').length;$('#mobileStats').innerHTML=[['사용 중',state.beds.filter(b=>b.visitId).length],['진행 치료',state.sessions.filter(t=>t.status==='running').length],['종료 확인',pending],['사용 가능',avail]].map(([label,n])=>`<div><span>${label}</span><strong>${n}</strong></div>`).join('');syncMobileStatus();
 const jump=$('#mobileBedJump'),value=jump.value;const opts=sortedMenuBeds(state.beds).map(b=>`<option value="${esc(b.id)}">${esc(bedTitle(b))} · ${esc(bedStatus(b)[1])}</option>`).join('');
 if(jump.dataset.options!==opts){jump.innerHTML='<option value="">베드 바로가기</option>'+opts;jump.dataset.options=opts;if(state.beds.some(b=>b.id===value))jump.value=value;}
 updateMobileNav();
}
function syncMobileStatus(){const b=$('#mobileStorageSummary');if(!b)return;const bad=!!storageFailure||config.mode!=='local'&&!online;const label=IS_TRAINING?'교육 모드 · 탭 메모리 / 운영 미연결':storageFailure?'저장 오류 · 상태 확인 필요':config.mode==='local'?'브라우저 로컬 데모 · 기기간 미공유':!online?'서버 연결 끊김 · 상태 확인 필요':config.mode==='local-secure'?'병원 서버 · 암호화 저장 중':config.mode==='cloud'?'클라우드 서버 · 연결됨':'공유 데모 서버 · 예시 정보만';b.classList.toggle('connection-error',bad);const content=icon(bad?'bell':'shield')+'<span>'+label+'</span>'+icon('chevron');if(b.innerHTML!==content)b.innerHTML=content;}
function updateMobileNav(){const kind=modalKind;const active=$('#alarmModal')?.open?'mobile-alerts':kind==='report'?'mobile-records':kind==='queue'?'mobile-queue':kind?'mobile-menu':'mobile-home';$$('#mobileNav button').forEach(b=>{if(b.dataset.action===active)b.setAttribute('aria-current','page');else b.removeAttribute('aria-current');});}
function openDrawerA11y(){document.body.classList.add('drawer-open');$('#detailPanel').setAttribute('role','dialog');$('#detailPanel').setAttribute('aria-modal','true');$('#detailPanel').setAttribute('tabindex','-1');drawerReturnFocus=document.activeElement;requestAnimationFrame(()=>$('#detailPanel.mobile-open')?.querySelector('[data-action="close-panel"]')?.focus({preventScroll:true}));}
function closeDrawerA11y(){document.body.classList.remove('drawer-open');$('#detailPanel').removeAttribute('aria-modal');$('#detailPanel').removeAttribute('role');const el=drawerReturnFocus;drawerReturnFocus=null;if(el?.isConnected&&!$('#modal').open&&!$('#alarmModal').open)el.focus?.({preventScroll:true});}
// Keep keyboard focus inside the visible drawer. Native <dialog> handles modal focus.
document.addEventListener('keydown',e=>{if(e.key!=='Tab'||!$('#detailPanel').classList.contains('mobile-open')||$('#modal').open||$('#alarmModal').open)return;const targets=[...$('#detailPanel').querySelectorAll('button:not(:disabled),input:not(:disabled),select:not(:disabled),textarea:not(:disabled),[tabindex="0"]')].filter(x=>x.getClientRects().length);if(!targets.length)return;const first=targets[0],last=targets.at(-1);if(e.shiftKey&&(document.activeElement===first||!$('#detailPanel').contains(document.activeElement))){e.preventDefault();last.focus();}else if(!e.shiftKey&&(document.activeElement===last||!$('#detailPanel').contains(document.activeElement))){e.preventDefault();first.focus();}});
document.addEventListener('input',e=>{if(!appearanceDraft||!e.target.matches('[data-appearance]'))return;const key=e.target.dataset.appearance;let value=key==='radius'?Number(e.target.value):e.target.value;if(['accent','tint'].includes(key))appearanceDraft.preset='custom';if(key==='menuColor'){appearanceDraft.menuFill='custom';if($('#appearance-menuFill'))$('#appearance-menuFill').value='custom';}if(key==='logoColor'){appearanceDraft.logoColorMode='custom';if($('#appearance-logoColorMode'))$('#appearance-logoColorMode').value='custom';}appearanceDraft=A.normalize({...appearanceDraft,[key]:value});applyAppearance(appearanceDraft);});
document.addEventListener('change',async e=>{if(e.target.id==='mobileBedJump'){const b=$('#board [data-bed="'+CSS.escape(e.target.value)+'"]');if(b){b.scrollIntoView({behavior:reducedMotion()?'auto':'smooth',block:'start'});b.querySelector('.bed-number')?.focus({preventScroll:true});}e.target.value='';}
 if(e.target.id==='appearanceFile'){const file=e.target.files[0];if(!file)return;const epoch=appearanceEpoch,session=sessionEpoch;try{if(file.size>16384)throw Error('테마 파일은 16KB 이내여야 합니다.');const prefs=A.parse(await file.text());if(epoch!==appearanceEpoch||session!==sessionEpoch||modalKind!=='appearance')return;appearanceDraft=prefs;paintAppearance();applyAppearance(prefs);toast('테마 파일을 미리보기로 불러왔습니다. 저장을 눌러 적용하세요.');}catch(err){if(epoch===appearanceEpoch&&session===sessionEpoch)fail(err);}finally{if(e.target.isConnected)e.target.value='';}}
});

function renderMobileReport(){
 const slot=$('#mobileRecordCards');if(modalKind!=='report'||!slot)return;
 const show=reportMode==='journal';$('#mobileRecordToggle').hidden=!show;$('#modal').dataset.mobileRecordView=show?mobileRecordView:'table';
 $$('#mobileRecordToggle button').forEach(b=>{b.classList.toggle('active',b.dataset.value===mobileRecordView);b.setAttribute('aria-pressed',b.dataset.value===mobileRecordView?'true':'false');});
 if(!show){slot.replaceChildren();return;}
 const r=currentJournal();
 slot.innerHTML=r.rows.map(g=>`<article class="mobile-record-card" data-journal-row="${esc(g.key)}" data-journal-date="${esc(g.date)}"><header><div><strong>${reportPatientName(g.patientId,g.name,g.lastVisitId,g.date)}</strong><span>차트 ${esc(g.chart)}</span></div><div><span>${esc(g.date)}</span><span class="pill ${g.status==='퇴실'?'grey':'blue'}">${esc(g.status)}</span></div></header><dl>${r.columns.map((c,i)=>['name','chart','date','number'].includes(c.kind)?'':`<div class="${c.kind==='note'?'record-note':''}"><dt>${esc(c.label)}</dt><dd>${esc(g.values[i]||'—')}</dd></div>`).join('')}</dl><div class="mobile-edit-indicator">${editIndicator(g)}</div>${registerEditButton(g)}<button class="btn full" data-action="journal-details" data-id="${esc(g.lastVisitId)}">기타 원본 상세 보기</button><button class="btn full" data-action="journal-note" data-id="${esc(g.lastVisitId)}" aria-label="${esc(g.name)} 기록표 추가 메모">메모 확인 · 수정</button></article>`).join('')||'<div class="no-data">이 기간의 입실 기록이 없습니다.</div>';
}

// Compact date navigation for existing query inputs; uses their existing change handlers.
const flowCalendarIds=new Set(['appointmentDate','reportDate','fullReportDate','journalEndDate','work19DateA','work19DateB','mgDate','closingDate']);
let flowCalendar=null;
function flowMonthDays(month){const [y,m]=month.split('-').map(Number);return {first:new Date(Date.UTC(y,m-1,1)).getUTCDay(),days:new Date(Date.UTC(y,m,0)).getUTCDate()};}
function closeFlowCalendar(restore=false){if(!flowCalendar)return;const {panel,button}=flowCalendar;panel.remove();button.setAttribute('aria-expanded','false');flowCalendar=null;if(restore&&button.isConnected)button.focus({preventScroll:true});}
function placeFlowCalendar(){if(!flowCalendar)return;const {panel,button}=flowCalendar,b=button.getBoundingClientRect();const w=Math.min(284,innerWidth-16);panel.style.width=w+'px';panel.style.left=Math.max(8,Math.min(b.right-w,innerWidth-w-8))+'px';const height=panel.getBoundingClientRect().height;panel.style.top=Math.max(8,Math.min(b.bottom+5,innerHeight-height-8))+'px';}
function drawFlowCalendar(focusDate=''){const ctx=flowCalendar;if(!ctx)return;const {panel,input,month}=ctx,{first,days}=flowMonthDays(month),today=C.day(now());panel.innerHTML=`<div class="flow-calendar-head"><button type="button" data-fc-month="-1" aria-label="이전 달">‹</button><strong>${month.replace('-','년 ')}월</strong><button type="button" data-fc-month="1" aria-label="다음 달">›</button><button type="button" data-fc-close aria-label="달력 닫기">×</button></div><div class="flow-calendar-grid">${['일','월','화','수','목','금','토'].map(x=>`<span class="flow-calendar-week">${x}</span>`).join('')}${Array.from({length:first},()=>'<span></span>').join('')}${Array.from({length:days},(_,i)=>{const date=month+'-'+String(i+1).padStart(2,'0'),off=input.min&&date<input.min||input.max&&date>input.max;return `<button type="button" data-fc-date="${date}" ${off?'disabled':''} ${date===input.value?'aria-pressed="true"':''} ${date===today?'aria-current="date"':''} aria-label="${date}${date===today?' 오늘':''}">${i+1}</button>`;}).join('')}</div><div class="flow-calendar-footer"><button type="button" data-fc-date="${today}" ${(input.min&&today<input.min)||(input.max&&today>input.max)?'disabled':''}>오늘</button><span>날짜를 선택하면 바로 조회합니다</span></div>`;placeFlowCalendar();const target=[...panel.querySelectorAll('[data-fc-date]')].find(x=>x.dataset.fcDate===(focusDate||input.value)&&!x.disabled)||panel.querySelector('[data-fc-date]:not(:disabled)');target?.focus({preventScroll:true});}
function openFlowCalendar(input,button){if(input.disabled)return;if(flowCalendar?.input===input){closeFlowCalendar(true);return;}closeFlowCalendar();const panel=document.createElement('section');panel.className='flow-calendar-popup';panel.setAttribute('role','dialog');panel.setAttribute('aria-label','조회 날짜 선택');panel.id='flowCalendarPopup';const month=/^\d{4}-\d{2}-\d{2}$/.test(input.value)?input.value.slice(0,7):C.day(now()).slice(0,7);(input.closest('dialog')||document.body).append(panel);flowCalendar={input,button,panel,month};button.setAttribute('aria-expanded','true');drawFlowCalendar();}
function mountFlowCalendars(){for(const id of flowCalendarIds){const input=document.getElementById(id);if(!input||input.type!=='date'||input.closest('.flow-date-control'))continue;const wrap=document.createElement('span');wrap.className='flow-date-control';input.before(wrap);wrap.append(input);const button=document.createElement('button');button.type='button';button.className='flow-date-launch';button.textContent='달력';button.setAttribute('aria-label','달력으로 날짜 선택');button.setAttribute('aria-haspopup','dialog');button.setAttribute('aria-expanded','false');button.setAttribute('aria-controls','flowCalendarPopup');button.disabled=input.disabled;button.addEventListener('click',()=>openFlowCalendar(input,button));wrap.append(button);}if(flowCalendar&&!flowCalendar.input.isConnected)closeFlowCalendar();}
document.addEventListener('click',e=>{if(!flowCalendar)return;const el=e.target.closest?.('button'),ctx=flowCalendar;if(el?.hasAttribute('data-fc-close')){closeFlowCalendar(true);return;}if(el?.hasAttribute('data-fc-month')){const d=new Date(ctx.month+'-01T12:00:00Z');d.setUTCMonth(d.getUTCMonth()+Number(el.dataset.fcMonth));ctx.month=d.toISOString().slice(0,7);drawFlowCalendar();return;}if(el?.dataset.fcDate&&!el.disabled){const id=ctx.input.id;ctx.input.value=el.dataset.fcDate;const input=ctx.input;closeFlowCalendar();input.dispatchEvent(new Event('change',{bubbles:true}));document.getElementById(id)?.focus({preventScroll:true});return;}if(!ctx.panel.contains(e.target)&&e.target!==ctx.button)closeFlowCalendar();});
document.addEventListener('keydown',e=>{if(!flowCalendar)return;if(e.key==='Escape'){e.preventDefault();e.stopImmediatePropagation();closeFlowCalendar(true);return;}const el=e.target.closest?.('[data-fc-date]');if(el&&['ArrowLeft','ArrowRight','ArrowUp','ArrowDown'].includes(e.key)){e.preventDefault();const date=new Date(el.dataset.fcDate+'T12:00:00Z');date.setUTCDate(date.getUTCDate()+({ArrowLeft:-1,ArrowRight:1,ArrowUp:-7,ArrowDown:7}[e.key]));const next=date.toISOString().slice(0,10),input=flowCalendar.input;if(input.min&&next<input.min||input.max&&next>input.max)return;flowCalendar.month=next.slice(0,7);drawFlowCalendar(next);}},true);
document.addEventListener('cancel',e=>{if(flowCalendar){e.preventDefault();closeFlowCalendar(true);}},true);
window.addEventListener('resize',()=>closeFlowCalendar());
document.addEventListener('scroll',e=>{if(flowCalendar&&!flowCalendar.panel.contains(e.target))closeFlowCalendar();},true);
new MutationObserver(()=>mountFlowCalendars()).observe(document.body,{childList:true,subtree:true});mountFlowCalendars();
