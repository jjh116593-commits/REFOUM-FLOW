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
   const controls=$('#bedBoardControls');if(controls){heading.append(controls);controls.style.setProperty('margin','0','important')}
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
  hide();active=b;tool=document.createElement('div');tool.id='stdBrief';if(b.closest('.meter183'))tool.style.pointerEvents='none';tool.setAttribute('role','tooltip');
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
  const waitHost=b.closest('#waitingDock')?.getBoundingClientRect();
  if(waitHost){
   tool.style.pointerEvents='none';
   if(waitHost.left>=tool.offsetWidth+18){
    tool.style.left=Math.floor(waitHost.left-tool.offsetWidth-10)+'px';
    tool.style.top=Math.max(5,Math.min(innerHeight-tool.offsetHeight-5,r.top))+'px';
    return;
   }
  }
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
 document.addEventListener('scroll',e=>{if(tool&&!tool.contains(e.target)){const target=active;hide();if(target?.matches(':hover'))brief({target})}},true);
 function closeMenus(e){
  for(const item of document.querySelectorAll('.cal183 details[open]'))if(!item.contains(e.target)||e.key==='Escape'||e.target.closest?.('button'))item.open=false
 }
 document.addEventListener('keydown',e=>{if(e.key==='Escape'){hide();closeMenus(e)}});
 document.addEventListener('click',e=>{closeMenus(e);if(e.target.closest?.(targets))brief(e);else hide();schedule()});
 document.addEventListener('visibilitychange',hide);window.addEventListener('blur',hide);
 addEventListener('resize',()=>{hide();schedule()});schedule()
})();


/* 185 • Use the live, permission-checked controls in every presentation. */
(()=>{
'use strict';
const $=(s,r=document)=>r.querySelector(s),all=(s,r=document)=>[...r.querySelectorAll(s)];
const create=(tag,cls,txt)=>{let n=document.createElement(tag);n.className=cls;if(txt)n.textContent=txt;return n};
const btn=(label,tip,fn)=>{const b=create('button','p185-button',label);b.type='button';b.title=tip;b.setAttribute('aria-label',tip);b.onclick=fn;return b};
const paths={};
Object.assign(paths,{
 mwait:'M11 7.5a3.8 3.8 0 1 1-7.6 0 3.8 3.8 0 0 1 7.6 0ZM1.7 20.5v-1.7c0-3.1 2.6-5 5.6-5 .8 0 1.5.1 2.1.4M22 16a5.2 5.2 0 1 1-10.4 0A5.2 5.2 0 0 1 22 16ZM16.8 13.5V16l1.8 1',
 meq:'M4.3 3.7h15.4c1 0 1.8.8 1.8 1.8V16c0 1-.8 1.8-1.8 1.8H4.3c-1 0-1.8-.8-1.8-1.8V5.5c0-1 .8-1.8 1.8-1.8ZM5 11h3.2l2-4.2 3.1 7.5 2.2-4.5 1 1.2H19M8 21h8m-4 0v-3',
 mtools:'M4.7 3.2h4.1q1.5 0 1.5 1.5v4.1q0 1.5-1.5 1.5H4.7q-1.5 0-1.5-1.5V4.7q0-1.5 1.5-1.5Zm10.5 0h4.1q1.5 0 1.5 1.5v4.1q0 1.5-1.5 1.5h-4.1q-1.5 0-1.5-1.5V4.7q0-1.5 1.5-1.5ZM4.7 13.7h4.1q1.5 0 1.5 1.5v4.1q0 1.5-1.5 1.5H4.7q-1.5 0-1.5-1.5v-4.1q0-1.5 1.5-1.5Zm10.5 0h4.1q1.5 0 1.5 1.5v4.1q0 1.5-1.5 1.5h-4.1q-1.5 0-1.5-1.5v-4.1q0-1.5 1.5-1.5Z',
 mj:'M8.5 5H6a2 2 0 0 0-2 2v12.5a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7a2 2 0 0 0-2-2h-2.5M10 2.5h4a1.5 1.5 0 0 1 1.5 1.5v1A1.5 1.5 0 0 1 14 6.5h-4A1.5 1.5 0 0 1 8.5 5V4A1.5 1.5 0 0 1 10 2.5ZM8.1 11h7.8m-7.8 4.6h5.3',
 ma:'M5.2 5H19a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2ZM7.8 2.7v4.4m8.4-4.4v4.4M3 10.3h18m-12.4 5 2.3 2.1 4.6-4.4',
 malert:'M5.3 10a6.7 6.7 0 0 1 13.4 0c0 3.7 1.1 5 1.9 6.1.6.9.2 1.7-1 1.7H4.4c-1.2 0-1.6-.8-1-1.7.8-1.1 1.9-2.4 1.9-6.1Zm4.4 10.3q2.3 2.6 4.6 0M12 2v1',
 mbed:'M2.5 5v15m0-4h19v4m0-4v-4a3 3 0 0 0-3-3h-8v7M3 13.4h7M8 9.4a1.7 1.7 0 1 1-3.4 0 1.7 1.7 0 0 1 3.4 0Z',
 mroom:'M4 21V5a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2v16M2 21h20m-12 0v-5h4v5M9 9h6m-3-3v6'
});
function mark(e,k){
 if(!e||$('.p185-icon',e))return;
 const icon=create('span','p185-icon');icon.setAttribute('aria-hidden','true');
 icon.innerHTML='<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"><path d="'+paths['m'+k]+'"/></svg>';
 e.prepend(icon);
}
const getKey=k=>{const scope=window.rfPanelScope185?.();return scope?scope+':panels185:'+k:null};
const get=k=>{try{const key=getKey(k);return key?localStorage.getItem(key):null}catch{return null}};
const save=(k,val)=>{try{const key=getKey(k);if(key)localStorage.setItem(key,String(val))}catch{}};
function menu(nav){
 if(!nav||$('.p185-cap',nav))return;
 const head=create('div','p185-cap'),input=create('input','p185-find'),out=create('div','p185-results');
 input.type='search';input.autocomplete='off';input.placeholder='기능 검색';input.setAttribute('aria-label','전체 메뉴 검색');
 let origin;
 const close=()=>$('#workSidebarBackdrop')?.click();
 head.append(create('strong','','전체 메뉴'),input,btn('×','전체 메뉴 닫기',close));
 nav.prepend(head,out);
 nav.setAttribute('role','dialog');nav.setAttribute('aria-label','전체 메뉴');nav.setAttribute('aria-modal','true');
 function search(){
  const term=input.value.trim().toLowerCase();out.replaceChildren();
  if(!term)return;
  const seen=new Set();
  for(const el of all('.work-menu-link[data-action]',nav)){
   if(el.closest('[hidden]')||el.disabled||seen.has(el.dataset.action))continue;
   const text=el.textContent.trim();
   if(!(text+' '+el.title).toLowerCase().includes(term))continue;
   seen.add(el.dataset.action);out.append(btn(text,el.title||text,()=>{close();el.click()}))
  }
  if(!out.children.length)out.textContent='일치하는 메뉴가 없습니다.';
 }
 input.oninput=search;
 input.onkeydown=e=>{if(e.key==='Enter'&&!e.isComposing){e.preventDefault();$('button',out)?.click()}};
 document.addEventListener('click',e=>{
  const b=e.target.closest?.('#workSidebarToggle,.s-station');
  if(b&&!document.body.classList.contains('work-sidebar-open'))origin=b;
  if(nav.contains(e.target)&&e.target.closest?.('.work-menu-link,.work-personal-tools button,#sgFavorites button,#flowToolButtons button,[data-action=work-call]')&&document.body.classList.contains('work-sidebar-open'))close();
 },true);
 new MutationObserver(records=>{
  if(records[0].oldValue===nav.getAttribute('aria-hidden'))return;
  const open=nav.getAttribute('aria-hidden')==='false';
  if(open){input.value='';search();nav.scrollTop=0;input.focus({preventScroll:true})}
  else if(origin){if(!document.querySelector('dialog[open]'))origin.focus({preventScroll:true});origin=null}
 }).observe(nav,{attributes:true,attributeFilter:['aria-hidden'],attributeOldValue:true});
}
function waiting(dock){
 const h=$('.waiting-dock-heading h3',dock),list=$('.waiting-ticket-list',dock);
 if(!h||!list)return;
 mark(h,'wait');
 const filled=!!$('.waiting-ticket',list);
 if(h.dataset.ready===String(filled))return;
 h.dataset.ready=String(filled);
 function show(on){
  h.setAttribute('aria-expanded',String(on));list.hidden=!on;
  h.title=on?'입실 대기 접기':'입실 대기 펼치기';
 }
 show(filled&&get('queue')!=='closed');
 h.onclick=()=>{show(list.hidden);if(filled)save('queue',list.hidden?'closed':'open')};
 h.onkeydown=e=>{if([' ','Enter'].includes(e.key)){e.preventDefault();h.click()}};
}
function cardTools(box,key){
 if(!box||$('.p185-head',box))return;
 const h=$('h2',box),group=create('div','p185-head'),number=create('span','p185-count'),journal=key==='journal';
 mark(h,journal?'j':key==='alerts'?'alert':'a');
 group.append(number);h.after(group);
 if(key==='alerts')return;
 const note=journal?'입실일 기준 최근 12행입니다. 전체 치료 결과와 메모는 원본 표에서 확인할 수 있습니다.':'저장된 예약만 표시합니다. 구글 시트 조회는 전체 예약에서 진행하세요.';
 const info=create('div','p185-explain',note);info.hidden=true;
 const toggle=btn('ⓘ','표시 기준',()=>{info.hidden=!info.hidden;toggle.setAttribute('aria-expanded',String(!info.hidden))});
 toggle.setAttribute('aria-expanded','false');
 const open=btn('↗',journal?'원본 표 · 전체 기록':'전체 예약 열기',()=>$('[data-action='+(journal?'report':'appointments')+']',box)?.click());
 group.append(toggle,open);$('.box-head',box).after(info);
 if(journal){
  const more=btn('···','두 날짜 비교 및 원본 표',()=>{tools.hidden=!tools.hidden;more.setAttribute('aria-expanded',String(!tools.hidden))});
  const tools=$('.daily-journal-tools',box);
  more.setAttribute('aria-expanded','false');tools.hidden=true;
  $('.report-controls',box).append(more);
  tools.addEventListener('keydown',e=>{if(e.key==='Escape'){tools.hidden=true;more.setAttribute('aria-expanded','false');more.focus()}});
 }
}
const pages=new WeakMap();
function pagination(box,key,selector,units){
 if(!box)return;
 const items=all(selector,box),n=items.length,badge=$('.p185-count',box),list=key==='journal'?$('#dailyTable',box):key==='appointments'?$('#sideAppointmentList',box):$('#recentAlerts',box);
 const count=key==='journal'?($('.daily-arrival-total strong',box)?.textContent||''):key==='appointments'?($('.appointment-side-count',box)?.textContent||''):n+'건';
 if(badge&&badge.textContent!==count)badge.textContent=count;
 if(!list)return;
 let pg=pages.get(box);
 if(!pg){
  const bar=create('div','p185-page'),caption=create('span','p185-range'),grip=create('div','p185-grip');
  const back=btn('‹','이전 목록',()=>step(-1)),next=btn('›','다음 목록',()=>step(1));
  const three=btn('3행','3행씩 보기',()=>size(3)),six=btn('6행','6행씩 보기',()=>size(6));
  const reset=btn('↺','기본 3행으로 복원',()=>size(3));
  bar.append(caption,back,next,three,six,reset,grip);box.append(bar);
  grip.tabIndex=0;grip.setAttribute('role','slider');grip.setAttribute('aria-valuemin','2');grip.setAttribute('aria-valuemax','9');
  grip.setAttribute('aria-label','목록 표시 행 수');grip.title='위아래로 끌거나 방향키로 2~9행 선택';
  grip.setAttribute('aria-controls',list.id);grip.setAttribute('aria-orientation','vertical');
  pg={bar,caption,back,next,three,six,grip,offset:0,rows:3};pages.set(box,pg);
  function step(delta){pg.offset+=pg.rows*delta;pagination(box,key,selector,units)}
  function size(value){pg.rows=Math.max(2,Math.min(9,value));save(key,pg.rows);pagination(box,key,selector,units)}
  let drag=null;
  grip.onpointerdown=e=>{if(e.button!==0)return;grip.focus({preventScroll:true});grip.setPointerCapture(e.pointerId);drag=[e.clientY,pg.rows,e.pointerId]};
  grip.onpointermove=e=>{if(drag&&e.pointerId===drag[2])size(drag[1]+Math.round((e.clientY-drag[0])/(key==='journal'?66:46)))};
  grip.onlostpointercapture=()=>drag=null;
  grip.onkeydown=e=>{const set={ArrowUp:pg.rows-1,ArrowDown:pg.rows+1,ArrowLeft:pg.rows-1,ArrowRight:pg.rows+1,Home:2,End:9};
   if(Object.hasOwn(set,e.key)){e.preventDefault();size(set[e.key])}};
 }
 const scope=getKey(key),date=$('input[type=date]',box)?.value;
 if(pg.scope!==scope||pg.date!==date){
  pg.scope=scope;pg.date=date;pg.offset=0;
  const k=Number(get(key));pg.rows=Number.isInteger(k)&&k>=2&&k<=9?k:3;
 }
 const {bar,rows,caption,back,next,three,six,grip}=pg;
 const offset=pg.offset=Math.min(Math.floor(Math.max(0,n-1)/rows)*rows,Math.floor(Math.max(0,pg.offset)/rows)*rows);
 bar.hidden=!n||!count;
 const txt=(offset+1)+'–'+Math.min(n,offset+rows)+' / '+n+units;
 if(caption.textContent!==txt)caption.textContent=txt;
 back.disabled=!offset;next.disabled=offset+rows>=n;
 three.setAttribute('aria-pressed',String(rows===3));six.setAttribute('aria-pressed',String(rows===6));
 grip.setAttribute('aria-valuenow',String(rows));grip.setAttribute('aria-valuetext',rows+'행');grip.dataset.size=rows;
 items.forEach((el,i)=>{const hide=i<offset||i>=offset+rows;if(el.hidden!==hide)el.hidden=hide});
}
function signal(){
 const map=$('.map');if(!map)return;
 mark($('.cardhead h2',map.parentElement),'bed');
 mark($('[data-area=queue] .cardhead h2'),'wait');
 for(const b of all('.bed',map)){
  const t=$('.bed-therapy',b);
  const chart=$('.bed-chart',b),name=$('.bed-patient strong',b);if(chart?.textContent.length>7)chart.classList.add('long185');if(name?.textContent.length>4)name.classList.add('wide185');
  if(!t||t.dataset.done||!t.title||t.textContent==='종료 확인')continue;
  t.dataset.done='true';
  const names=t.textContent.split(' · ');
  if(names.every(a=>[...a].length===1))t.replaceChildren(...names.map(a=>{const c=create('span','p185-letter',a);c.dataset.first=a;return c}));
 }
}

function rail(pane){
 const track=create('div','slideTrack'),thumb=create('div','sliderGrip'),parent=pane.parentElement;
 track.append(thumb);parent.append(track);
 track.setAttribute('role','scrollbar');track.setAttribute('aria-controls',pane.id);track.setAttribute('aria-label','업무 패널 스크롤');track.setAttribute('aria-orientation','vertical');track.setAttribute('aria-valuemin','0');track.setAttribute('aria-valuemax','100');
 let span=0,travel=0,barH=0,held=null,oldY=0,oldScroll=0,frame=0;
 const forced=matchMedia('(forced-colors:active)');
 function setBar(){
  const f=span?Math.max(0,Math.min(1,pane.scrollTop/span)):0;
  thumb.style.transform='translateY('+Math.round(travel*f)+'px)';
  track.setAttribute('aria-valuenow',String(Math.round(f*100)));
 }
 function sync(){
  frame=0;
  const enabled=!!pane.offsetWidth&&parent.classList.contains('split-workspace')&&!forced.matches&&getComputedStyle(pane).overflowY==='auto';
  pane.classList.toggle('rail185',enabled);track.hidden=!enabled;
  if(!enabled)return;
  const box=pane.getBoundingClientRect(),origin=track.offsetParent?.getBoundingClientRect();
  if(!origin)return;
  const r=Math.max(0,pane.clientHeight-8);
  track.style.cssText='left:'+Math.round(box.right-origin.left-24)+'px;top:'+Math.round(box.top-origin.top+4)+'px;height:'+r+'px';
  const full=pane.scrollHeight,v=pane.clientHeight;
  span=Math.max(0,full-v);barH=Math.min(r,Math.max(44,Math.round(r*v/(full||1))));travel=r-barH;
  track.classList.toggle('noScroll',span<2||!r);track.tabIndex=span>1&&r?0:-1;
  thumb.style.height=barH+'px';setBar();
 }
 function request(){if(!frame)frame=requestAnimationFrame(sync)}
 const observer=new ResizeObserver(request);
 const watch=()=>{observer.disconnect();observer.observe(pane);observer.observe(parent);for(const child of pane.children)observer.observe(child);request()};
 const changes=new MutationObserver(watch);changes.observe(pane,{childList:true});watch();
 pane.addEventListener('scroll',setBar,{passive:true});
 forced.addEventListener('change',request);window.addEventListener('resize',request);
 document.addEventListener('scroll',e=>{if(e.target===document||e.target.contains?.(pane))request()},true);
 track.onpointerdown=e=>{
  if(e.button!==0||!span)return;sync();e.preventDefault();track.focus({preventScroll:true});
  const rel=e.clientY-track.getBoundingClientRect().top;
  if(e.target!==thumb)pane.scrollTop=(rel-barH/2)*span/(travel||1);
  held=e.pointerId;oldY=e.clientY;oldScroll=pane.scrollTop;
  track.setPointerCapture(held);track.classList.add('dragging');setBar();
 };
 track.onpointermove=e=>{if(e.pointerId===held&&travel){pane.scrollTop=oldScroll+(e.clientY-oldY)*span/travel;setBar()}};
 track.onlostpointercapture=track.onpointercancel=track.onpointerup=()=>{held=null;track.classList.remove('dragging')};
 track.addEventListener('wheel',e=>{if(e.ctrlKey||!span)return;e.preventDefault();pane.scrollTop+=e.deltaY*(e.deltaMode===1?28:e.deltaMode===2?pane.clientHeight:1);setBar()},{passive:false});
 track.onkeydown=e=>{const pg=pane.clientHeight*.85,keys={ArrowUp:-42,ArrowDown:42,PageUp:-pg,PageDown:pg,Home:-span,End:span};if(Object.hasOwn(keys,e.key)){e.preventDefault();e.stopPropagation();pane.scrollTop+=keys[e.key];setBar()}};
}
function board(pane){
 menu($('#workNavSurface'));
 const wait=$('#waitingDock');if(wait)waiting(wait);
 mark($('#equipmentDock .equipment-heading strong'),'eq');
 mark($('.side-panel-toolbar strong',pane),'tools');
 mark($('.board-heading h2'),'bed');
 all('.care-area-heading>div:first-child>strong').forEach(e=>mark(e,'room'));
 for(const [name,key,sel,units] of [['daily-journal-box','journal','.side-journal-row','행'],['appointment-side-box','appointments','.appointment-side-row','건'],['alert-box','alerts','.alert-item','건']]){
  const b=$('.'+name,pane);cardTools(b,key);pagination(b,key,sel,units);
 }
 for(const t of all('.side-journal-mark:not([data-result])',pane)){
  const value=$('em',t)?.textContent.trim();
  t.dataset.result=value==='O'?'yes':value==='X'?'no':value==='대기'?'wait':'other';
 }
 const reset=$('[data-action=resize-reset]',pane);
 if(reset&&!reset.dataset.ready){reset.dataset.ready='1';reset.textContent='↺';reset.setAttribute('aria-label','좌우 패널 크기 초기화')}
}
function setup(){
 const pane=$('#sidePanelList');
 if(pane){
  rail(pane);
  document.addEventListener('focusin',e=>{
   if(!e.target.closest('#board .rb-card-tools'))return;
   const d=$('#flowDockCall');if(!d?.offsetWidth)return;
   const a=e.target.getBoundingClientRect(),b=d.getBoundingClientRect();
   if(a.right>b.left&&a.left<b.right&&a.bottom>b.top-5&&a.top<b.bottom)e.target.scrollIntoView({block:'center',inline:'nearest'});
  });
 }
 let scheduled=0;
 function update(){scheduled=0;if(pane)board(pane);else signal()}
 const observe=new MutationObserver(changes=>{
  if(!scheduled&&changes.some(c=>[...c.addedNodes].some(e=>e.nodeType===1)&&
     (c.target.closest?.('#sidePanelList,#waitingDock,#board,#equipmentDock,.map,.cardhead,#workNavSurface')||[...c.addedNodes].some(e=>e.matches?.('#workNavSurface,#equipmentDock,.map,.board-heading,.cardhead')))))
   scheduled=requestAnimationFrame(update);
 });
 observe.observe(document.body,{subtree:true,childList:true});update();
}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',setup);else setup();
})();
