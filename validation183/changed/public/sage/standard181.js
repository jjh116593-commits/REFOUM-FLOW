/* The installed client and browser share the same navigation and event targets. */
(()=>{
 'use strict';
 const $=(q,root=document)=>root.querySelector(q),html=document.documentElement;
 const paths={
  pc:'M2 4h20v13H2zM12 17v4m-5 0h10',bed:'M3 5v15m0-4h18v4m0-4v-4a3 3 0 0 0-3-3H10v7M3 13h7M5 9h2v2H5z',
  date:'M4 6h16v15H4zM4 10h16M8 3v5m8-5v5M8 14h3',
  game:'M8 6h8c3 0 4 4 5 10 .6 4-2 5-5 0H8c-3 5-5.6 4-5 0C4 10 5 6 8 6zM6 11h4M8 9v4m7-3h.5m2 2h.5',
  web:'M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0M2 12h20M12 2Q4 12 12 22Q20 12 12 2',
  chat:'M21 12a9 8 0 0 1-9 8H3l1.5-4A9 8 0 1 1 21 12z',search:'M17 10A7 7 0 1 1 3 10a7 7 0 0 1 14 0m-2 5 6 6',
  bell:'M5 16H3l2-3v-3a7 7 0 1 1 14 0v3l2 3H5m5 4q2 2 4 0',tools:'M4 7h7m4 0h5M4 17h3m4 0h9M11 5h4v4h-4zM7 15h4v4H7z',
  min:'M5 12h14',max:'M5 5h14v14H5z',restore:'M5 8h11v11H5zM9 8V5h10v10h-3',close:'M5 5l14 14M19 5 5 19',
  timer:'M13 3h8v8m0-8L11 13M9 5H4v15h15v-5',quick:'M4 4h6v6H4zm10 0h6v6h-6zM4 14h6v6H4zm10 0h6v6h-6z',
  flow:'M3 4h18v16H3zM3 9h18',signal:'M3 5h18v14H3zM10 5v14',mini:'M3 9h18v6H3zM9 9v6m6-6v6'
 };
 const svg=k=>'<svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="'+paths[k]+'"/></svg>';
 const btn=(key,label,run,iconOnly=false)=>{
  const b=document.createElement('button');b.type='button';b.className='stdBtn s-'+key;b.title=label;b.setAttribute('aria-label',label);b.onclick=run;
  if(paths[key])b.innerHTML=svg(key);
  if(!iconOnly)b.append(document.createTextNode(label));return b
 };
 const post=action=>window.chrome?.webview?.postMessage('rf181:'+action);
 const ctxNative=()=>!!window.RFModes180?.user?.();
 const click=selector=>$(selector)?.click();
 let active,tool,token='',caption=false,full=false,queued=false;
 function winState(){
  const b=$('#stdCaption .s-max');
  if(!b)return;
  b.innerHTML=svg(full?'restore':'max');b.title=full?'이전 크기로 복원':'최대화';b.setAttribute('aria-label',b.title);
 }
 function cap(line){
  if(!window.__REFOUM_UNIFIED_CONTEXT__||!window.chrome?.webview||self!==top)return;
  const zone=document.createElement('div');zone.id='stdCaption';zone.hidden=!caption;
  for(const [op,title] of [['min','최소화'],['max','최대화'],['close','닫기']])zone.append(btn(op,title,()=>post(op),true));
  line.append(zone);
  const canDrag=e=>caption&&!e.target.closest('button,a,summary,details,input,label,select');
  line.addEventListener('mousedown',e=>{if(e.button===0&&canDrag(e)){e.preventDefault();if(e.detail===1)post('drag')}});
  line.addEventListener('dblclick',e=>{if(canDrag(e))post('max')});
  post('ready');winState();
  for(const delay of [250,1000,3000])setTimeout(()=>{if(!caption&&zone.isConnected)post('ready')},delay);
 }
 window.chrome?.webview?.addEventListener('message',e=>{
  if(e.data==='rf182:caption'&&$('#stdCaption')){post('ready');return}
  if(!['rf181:full','rf181:window'].includes(e.data))return;
  caption=true;full=e.data==='rf181:full';
  const zone=$('#stdCaption');if(zone)zone.hidden=false;
  html.dataset.frame181='yes';winState()
 });
 function modeDock(bar){
  if(!bar||bar.id==='stdDock')return;
  bar.id='stdDock';
  for(const b of bar.querySelectorAll('[data-m180]'))b.insertAdjacentHTML('afterbegin',svg(b.dataset.m180));
  const fold=btn('fold','모드 전환 접기',()=>{const small=bar.classList.toggle('short');fold.textContent=small?'↖':'↘';fold.setAttribute('aria-expanded',String(!small));fold.title=small?'모드 전환 펼치기':'모드 전환 접기';fold.setAttribute('aria-label',fold.title)});
  fold.textContent='↘';bar.append(fold);
 }
 function openNav(nav,line){
  nav.dataset.standard='1';
  const link=(k,n,run)=>btn(k,n,run);
  const show=tab=>click('#flowToolButtons [data-action=split-tools-'+tab+']');
  const beds=link('bed','베드 현황',()=>{const a=$('#workNavSurface [data-action=work-board]');if(a)a.click();else $('#board')?.scrollIntoView({block:'start'})});
  const booking=link('date','예약표',()=>click('#workNavSurface [data-action=appointments],#workMiniMenu [data-action=appointments]'));
  const web=link('web','업무 웹',()=>window.RFModes180?.web());
  const chat=link('chat','직원채팅',()=>show('chat'));
  const games=link('game','미니게임',()=>show('games'));
  const quick=link('quick','간편업무',()=>show('quick'));
  nav.prepend(beds,booking,web,chat,games,quick);
  const all=$('#workSidebarToggle');
  all.innerHTML=svg('quick')+'전체 메뉴';$('.sgAll',nav).replaceWith(all);
  all.title='전체 메뉴 · 즐겨찾기 · 업무 모드';
  const brand=$('#sgBrand');
  if(brand?.lastChild?.nodeType===3)brand.lastChild.nodeValue='FLOW';
  const station=link('station','업무 위치',()=>{if($('#workSidebarToggle')?.getAttribute('aria-expanded')!=='true')$('#workSidebarToggle')?.click();const picker=$('#workModePicker');if(picker&&picker.offsetWidth)picker.open=true});
  brand?.after(station);
  const search=btn('search','빠른 검색',()=>click('.m180Search'),true);
  const inbox=$('#mobileInboxShortcut');if(inbox){inbox.setAttribute('aria-label','알림함');inbox.title='알림함'}
  const pcLabel=window.RFWeb180?.pcLabel?.(),pc=btn('pc',pcLabel||'직원 PC 관리',()=>window.RFWeb180?.pc?.(),true);
  pc.hidden=!pcLabel;line.append(search,pc);
  const gear=$('#rfTopSettings');
  if(gear){gear.title='상단 메뉴 및 대기 버튼 설정';line.append(gear)}
  const strip=$('#rfTopStrip');if(strip)nav.append(strip);
  const panel=()=>{
   if($('#flowToolsSide.stdChat'))click('[data-action=split-tools-close]');
   $('#sidePanelList')?.scrollIntoView({block:'nearest'})
  };
  const edit=$('.sgEdit',nav);
  if(edit)edit.title='화면 설정';
  const place=document.createElement('div');place.className='stdDrag';line.insertBefore(place,search);
  cap(line);
  const trigger=btn('more','업무 도구 더보기',()=>{
   const open=$('#stdMore');
   if(open){open.remove();return}
   const pop=document.createElement('div');pop.id='stdMore';pop.popover='auto';
   const add=(title,run)=>pop.append(btn('choice',title,()=>{pop.hidePopover();run()}));
   add('빠른 검색 · 업무 도구',()=>click('.m180More'));add('업무 패널',panel);add('화면 설정',()=>edit.click());
   add('상단 메뉴 및 대기 버튼 설정',()=>click('#rfTopSettings'));
   if(window.RFWeb180?.pc&&ctxNative())add('직원 PC 업데이트',()=>window.RFWeb180.pc());
   add('새로고침',()=>click('#r9Refresh'));
   if(caption){add('통합앱 설정',()=>post('settings'));add('로그아웃',()=>post('logout'))}
   for(const a of nav.querySelectorAll('.sgCategory:not([hidden])'))add(a.textContent,()=>a.click());
   document.body.append(pop);pop.addEventListener('toggle',()=>{if(!pop.matches(':popover-open'))pop.remove()});pop.showPopover();
   const r=trigger.getBoundingClientRect();pop.style.left=Math.max(4,r.right-pop.offsetWidth)+'px';pop.style.top=(r.bottom+5)+'px';
  });trigger.textContent='•••';line.append(trigger);
 }
 function rows(){
  const strip=$('#sgStrip'),heading=$('.beds-region .board-heading');
  if(!strip||!heading)return;
  const kpis=$('#kpis'),recap=$('#sgSummary'),shift=$('#careShift');
  if(kpis&&recap&&shift&&!$('#stdRoomLinks')){
   const links=document.createElement('div');links.id='stdRoomLinks';links.setAttribute('role','group');links.setAttribute('aria-label','치료실 업무');
   recap.insertAdjacentHTML('afterbegin',svg('quick'));shift.insertAdjacentHTML('afterbegin',svg('chat'));
   links.append(recap,shift);kpis.after(links);
  }
  let chooser=$('#stdRows');
  if(!chooser){
   chooser=document.createElement('div');chooser.id='stdRows';chooser.setAttribute('role','group');chooser.setAttribute('aria-label','베드 바로가기 줄 수');
   for(const n of [1,2])chooser.append(btn('lines',n+'줄',()=>{try{localStorage.setItem(token,String(n))}catch{}selectRows(n)}));
   heading.append(chooser,btn('timer','타이머 분리',()=>window.RFModes180?.detach?.('timer')));
   const controls=$('#bedBoardControls');if(controls){heading.append(controls);controls.style.setProperty('margin','0 0 0 auto','important')}
   heading.after(strip);
  }
  function selectRows(n){
   strip.dataset.rows=String(n);[...chooser.children].forEach((b,i)=>b.setAttribute('aria-pressed',String(i+1===n)));
  }
  let saved=2;try{if(localStorage.getItem(token)==='1')saved=1}catch{}selectRows(saved)
 }
 function sync(){
  queued=false;
  const nav=$('#sgNav'),line=$('#workStatusSurface .work-status-line');
  if(!line||!nav)return;
  if(!nav.dataset.standard)openNav(nav,line);
  const available=Math.max(0,nav.clientWidth-Array.from(nav.children).filter(b=>b.id!=='rfTopStrip'&&!b.hidden).reduce((n,b)=>n+(b.offsetWidth?b.offsetWidth+6:0),0)-40);
  const strip=$('#rfTopStrip');
  if(strip&&strip.dataset.room!==String(available)){
   strip.dataset.room=String(available);
   strip.dispatchEvent(new Event('std-fit'));
  }
  const bar=$('#workStatusSurface .m180Bar');modeDock(bar);
  const ctx=window.RFModes180?.user?.()||'local';
  token='refoum-rows-181:'+ctx;
  const station=$('.s-station',line);
  const title=($('#workModeLabel')?.textContent||'업무 위치').replace(/ 모드$/,'');
  if(station&&station.textContent!==title+'  ⌄')station.textContent=title+'  ⌄';
  for(const [k,q] of [['game','games'],['chat','chat'],['quick','quick']]){
   const a=$('#flowToolButtons [data-action=split-tools-'+q+']'),b=$('.s-'+k,nav);
   b.hidden=!a||a.hidden;
   b.setAttribute('aria-pressed',a?.getAttribute('aria-pressed')||'false');
  }
  $('.s-date',nav).hidden=!$('#workNavSurface [data-action=appointments],#workMiniMenu [data-action=appointments]');
  $('.s-web',nav).hidden=$('.s-search',line).hidden=!bar;
  if(active&&!active.isConnected)hide();
  rows()
 }
 function schedule(){if(!queued){queued=true;requestAnimationFrame(sync)}}
 window.RFStandard181={schedule};

 let leaveTimer;
 function hide(){clearTimeout(leaveTimer);tool?.remove();tool=null;active=null}
 const targets='#sgStrip [data-brief],.meter183 [data-brief],#waitingDock h3[aria-describedby=waitingDockHelp]';
 function brief(e){
  clearTimeout(leaveTimer);
  const b=e.target.closest?.(targets);
  if(!b||active===b)return;
  hide();active=b;tool=document.createElement('div');tool.id='stdBrief';tool.setAttribute('role','tooltip');
  const lines=(b.dataset.brief||$('#waitingDockHelp')?.textContent||'').split('\n');
  for(const [i,txt] of lines.entries()){
   if(!txt)continue;
   const r=document.createElement(i===0?'strong':'div');
   const parts=txt.split(/\s{2,}/);
   r.textContent=parts.shift();
   if(parts.length){const s=document.createElement('span');s.textContent=parts.join(' ');r.append(s)}
   tool.append(r)
  }
  document.body.append(tool);
  const r=b.getBoundingClientRect(),down=innerHeight-r.bottom-13,up=r.top-13;
  tool.style.maxHeight=Math.min(440,Math.max(down,up))+'px';
  tool.style.left=Math.max(6,Math.min(innerWidth-tool.offsetWidth-6,r.left))+'px';
  tool.style.top=Math.max(5,down<tool.offsetHeight&&up>down?r.top-tool.offsetHeight-5:r.bottom+5)+'px'
 }
 for(const event of ['pointerover','focusin'])document.addEventListener(event,e=>{
  if(tool?.contains(e.target))clearTimeout(leaveTimer);
  else if(e.target.closest?.(targets))brief(e)
 });
 for(const event of ['pointerout','focusout'])document.addEventListener(event,e=>{
  if(active&&!active.contains(e.relatedTarget)&&!tool?.contains(e.relatedTarget)){
   clearTimeout(leaveTimer);leaveTimer=setTimeout(hide,120)
  }
 });
 document.addEventListener('scroll',e=>{if(!tool?.contains(e.target))hide()},true);
 function closeMenus(e){
  for(const item of document.querySelectorAll('.cal183 details[open]'))if(!item.contains(e.target)||e.key==='Escape'||e.target.closest?.('button'))item.open=false
 }
 document.addEventListener('keydown',e=>{if(e.key==='Escape'){hide();closeMenus(e)}});
 document.addEventListener('click',e=>{closeMenus(e);if(e.target.closest?.(targets))brief(e);else hide();schedule()});
 document.addEventListener('visibilitychange',hide);window.addEventListener('blur',hide);
 addEventListener('resize',()=>{hide();schedule()});schedule()
})();

