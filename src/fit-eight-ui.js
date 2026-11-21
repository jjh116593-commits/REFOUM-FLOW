// Local display only. Timers, Free changes and audit history use existing actions.
let fitEightEnabled=true,fitEightFrame=0;
const fitEightScroll=new Map();
function fitEightActive(){return !(typeof bedBoardEnabled==='function'&&bedBoardEnabled())&&fitEightEnabled&&innerWidth>=900&&innerHeight>=560&&state.beds.length<=8&&!largeView;}
function fitEightMetrics(height,top,count){const rows=Math.max(1,Math.ceil(count/2)),available=Math.floor(height-top-12);return {rows,height:Math.max(0,available),cardHeight:Math.max(0,(available-(rows-1)*6)/rows)};}
function queueFitEightSizing(){if(fitEightFrame)return;fitEightFrame=requestAnimationFrame(()=>{fitEightFrame=0;sizeFitEight();});}
function sizeFitEight(){
 const board=$('#board');if(!board||!fitEightActive())return;
 const viewport=window.visualViewport?.height||innerHeight;
 // Document position is stable while scrolling to the records below the board.
 const top=board.getBoundingClientRect().top+(window.scrollY||0);
 const counts=careAreaOrder().map(id=>state.beds.filter(b=>C.bedArea(b)===id).length),rows=Math.max(1,counts.reduce((n,c)=>n+Math.ceil(c/2),0)),available=Math.floor(viewport-top-12),cardHeight=(available-80-(rows+1)*6)/rows;const m={rows,height:Math.max(0,available),cardHeight:Math.max(0,cardHeight)};
 board.style.setProperty('--area-fit-rows',counts.map(c=>'minmax(min-content, auto)'+(c?' repeat('+Math.ceil(c/2)+', minmax(240px, auto))':'')).join(' '));
 // Do not hide controls on unusually small windows / large browser zoom.
 const usable=m.cardHeight>=240;
 document.documentElement.classList.toggle('fit-eight-small',!usable);
 board.style.setProperty('--eight-height',Math.max(m.height,m.rows*240+80+(m.rows+1)*6)+'px');
 board.style.setProperty('--eight-rows',String(m.rows));
 $('#boardArea')?.style.setProperty('--reference-panel-height',Math.max(m.height+32,490)+'px');
 const hint=$('#boardWidthHint');if(hint)hint.textContent=usable?'2열 × '+m.rows+'행 · 색상 태그 · 상세는 카드 선택':'글자와 버튼을 읽기 쉽게 유지합니다 · 아래 베드는 스크롤하여 확인하세요';
}
function initFitEight(){
 document.addEventListener('scroll',e=>{const el=e.target;if(!el?.matches?.('#board .therapy-stack, #board .reference-chips'))return;const bed=state.beds.find(b=>b.id===el.closest('[data-bed]')?.dataset.bed);if(bed)fitEightScroll.set(bed.id+'|'+bed.visitId,el.scrollTop);},true);
 try{fitEightEnabled=deviceStorage.getItem('pt-fit-eight-v1919')!=='off';}catch{}
 window.visualViewport?.addEventListener('resize',queueFitEightSizing);
 if('ResizeObserver'in window){const ro=new ResizeObserver(queueFitEightSizing);for(const el of [$('.topbar'),$('.display-toolbar'),$('#connectionAlert'),$('#storageBanner'),$('#maintenanceBanner'),$('#kpis'),$('.save-strip'),$('.board-heading'),$('#nextNearStrip'),$('#workNavSurface'),$('#workStatusSurface'),$('.display-options'),$('.workflow-bar')])if(el)ro.observe(el);}
}
function applyFitEight(){
 const on=fitEightActive();document.documentElement.classList.toggle('fit-eight',on);
 if(!on)document.documentElement.classList.remove('fit-eight-small');
 const button=$('#fitEightButton');if(button){button.classList.toggle('active',fitEightEnabled);button.setAttribute('aria-pressed',String(fitEightEnabled));button.textContent='8베드 한눈에 '+(fitEightEnabled?'ON':'OFF');}
 queueFitEightSizing();return on;
}
function toggleFitEight(){fitEightEnabled=!fitEightEnabled;try{deviceStorage.setItem('pt-fit-eight-v1919',fitEightEnabled?'on':'off');}catch{}renderBoard();toast(fitEightEnabled?'8베드 한눈에: 색상 치료 태그와 우측 업무 패널을 함께 표시합니다.':'내용에 맞춰 베드 높이가 늘어나는 화면으로 전환했습니다.');}
function compactFreeButton(t){
 if(t.status==='removed')return '';
 const visit=state.visits.find(v=>v.id===t.visitId),on=!!(visit?.isFree||t.isFree),inherited=!!visit?.isFree;
 const label=t.label+' Free '+(on?'적용':'미적용')+(inherited?' · 전체 Free 설정에서 변경':' · 이 치료만 변경');
 return `<button type="button" class="free-mini ${on?'active':''}" data-action="${inherited?'visit-free':'session-free'}" data-id="${esc(t.id)}" data-visit="${esc(t.visitId)}" data-free-toggle="true" aria-pressed="${on}" aria-label="${esc(label)}" title="${esc(label)}"><b>F</b></button>`;
}
function fitTherapyRow(t){
 const manual=C.trackingMode(t)==='check',done=C.checked(t),finished=['completed','stopped','cancelled'].includes(t.status),rem=C.remaining(t,now());
 const status=manual?(done?'시행 /':t.status==='cancelled'?'미시행':'미체크'):t.status==='paused'?'일시정지':t.status==='ready'?'준비':finished?(t.status==='completed'?'시간 종료':'중도 종료'):'진행';
 return `<div class="fit-therapy" data-session="${esc(t.id)}" style="--therapy:${esc(t.color)};${therapySurface(t)}"><div class="fit-therapy-copy"><button class="fit-therapy-name" data-action="${manual?'check-detail':'timer'}" data-id="${esc(t.id)}" title="${esc(t.label)} · 상세">${therapyTile(t)}<span>${esc(t.label)}</span></button>${t.serviceDetails?`<button class="fit-service" data-action="service-details" data-id="${esc(t.id)}" title="비용·타수·시간 수정">${esc(C.services.description(t))}</button>`:''}</div><div class="fit-therapy-state">${manual?`<button class="fit-check ${done?'done':''}" data-action="${t.status==='ready'?'perform-check':'check-detail'}" ${sessionAttrs(t)} aria-label="${esc(t.label)} ${done?'시행 기록':'실제 시행 확인'}">${status}</button>`:`<small>${status}</small><button class="timer ${t.status} ${C.nearEnd(state,t,now())?'near':''}" data-action="timer" data-id="${esc(t.id)}" aria-label="${esc(t.label)} 남은 시간 및 상세"><span data-remain="${esc(t.id)}">${finished?esc(status):fmt(rem)}</span></button>`}</div>${!manual&&!finished?`<button class="fit-play" data-action="${t.status==='running'?'pause':'start'}" data-id="${esc(t.id)}" title="${t.status==='running'?'일시정지':'시작'}" aria-label="${esc(t.label)} ${t.status==='running'?'일시정지':'시작'}">${icon(t.status==='running'?'pause':'play')}</button>`:'<span></span>'}${compactFreeButton(t)}</div>`;
}
function renderFitEightRows(){renderReferenceBeds();}
