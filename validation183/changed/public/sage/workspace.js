/* Workspace links mirror the authenticated menu. Never dispatch a clinical action from stored preferences. */
(()=>{
 'use strict';
 const $=s=>document.querySelector(s);
 const create=(tag,cls,text='')=>{const el=document.createElement(tag);el.className=cls;el.textContent=text;return el};
 const button=(name,fn,cls='')=>{const b=create('button',cls,name);b.type='button';b.onclick=fn;return b};
 const groups=()=>Array.from(document.querySelectorAll('#workNavSurface .work-menu-group:not([hidden])'));
 const links=group=>Array.from((group||$('#workNavSurface')).querySelectorAll('.work-menu-link[data-action]')).filter(x=>!x.disabled&&!x.closest('[hidden]'));
 const favorites=['patient-directory-hub','templates','appointments','report'];
 let key,signature='',panel;
 function mirror(a){
  const id=a.dataset.action;
  return button((a.title||a.innerText||a.textContent).split(' · G')[0],()=>{
   panel?.hidePopover?.();
   const target=links().find(t=>t.dataset.action===id);
   if(target)target.click();
  },'sgLink');
 }
 function favoriteIds(){
  try{const v=JSON.parse(localStorage.getItem(key));if(Array.isArray(v))return v.slice(0,6)}catch{}
  return favorites;
 }
 function renderFavorites(){
  const area=$('#sgFavorites');if(!area)return;
  const ids=favoriteIds(),items=links();
  const allowed=ids.map(id=>items.find(x=>x.dataset.action===id)).filter(Boolean);
  const next=JSON.stringify(allowed.map(x=>[x.dataset.action,x.title]));
  if(next===signature&&area.childElementCount)return;
  area.replaceChildren(...allowed.map(mirror));signature=next;
 }
 function editFavorites(){
  const d=create('dialog','sgDialog sgFavoritesDlg'),head=create('header',''),body=create('div','sgScroll'),foot=create('footer','');
  d.setAttribute('aria-label','즐겨찾기 편집');
  head.append(create('strong','','즐겨찾기 편집'),button('닫기',()=>d.close()));
  const value=new Set(favoriteIds()),all=links().filter(x=>x.dataset.action!=='logout'),choices=[];
  body.append(create('p','','자주 쓰는 메뉴를 6개까지 선택하세요.'));
  const sync=()=>choices.forEach(x=>{x.disabled=!x.checked&&choices.filter(z=>z.checked).length>=6});
  for(const a of all){
   const label=create('label','sgChoice'),input=create('input','');
   input.type='checkbox';input.value=a.dataset.action;input.checked=value.has(input.value);input.onchange=sync;
   choices.push(input);label.append(input,a.title||a.textContent);body.append(label);
  }
  sync();const feedback=create('div','');feedback.setAttribute('role','alert');body.append(feedback);
  foot.append(button('기본값 복원',()=>{for(const x of choices)x.checked=favorites.includes(x.value);sync()}),button('취소',()=>d.close()),button('저장',()=>{
   try{localStorage.setItem(key,JSON.stringify(choices.filter(x=>x.checked).map(x=>x.value)))}catch{feedback.textContent='저장할 수 없습니다.';return}
   renderFavorites();d.close();
  },'sgPrimary'));
  d.append(head,body,foot);d.onclose=()=>d.remove();document.body.append(d);d.showModal();
 }
 function openGroup(id,anchor){
  const group=groups().find(x=>x.dataset.workGroup===id);
  if(!group)return;
  if(!panel.showPopover){$('#workSidebarToggle')?.click();group.open=true;group.scrollIntoView({block:'nearest'});return}
  if(panel.matches(':popover-open')){panel.hidePopover();if(panel.dataset.group===id)return}
  panel.dataset.group=id;
  panel.replaceChildren(...links(group).map(mirror));
  const r=anchor.getBoundingClientRect();
  panel.style.left=Math.max(6,Math.min(innerWidth-260,r.left))+'px';panel.style.top=r.bottom+4+'px';
  panel.showPopover();panel.querySelector('button')?.focus({preventScroll:true});
 }
 function mount(id){
  const root=$('#workStatusSurface'),top=root?.querySelector('.work-status-top'),quick=$('#workNavSurface .work-sidebar-quick');
  if(!top||!quick||!groups().length)return;
  key='refoum-sage-favorites-v1:'+id;
  if(!$('#sgBrand')){
   const brand=button('RE:FOUM FLOW',()=>$('#workAwayLogo')?.click(),'sgBrand');brand.id='sgBrand';
   const img=create('img','');img.src='/sage/rf.svg';img.alt='';brand.prepend(img);
   brand.title=$('#workAwayLogo')?.title||'자리 비움';top.querySelector('.work-status-line').prepend(brand);
  }
  if(!$('#sgNav')){
   const nav=create('nav','');nav.id='sgNav';nav.setAttribute('aria-label','업무 바로가기');
   const all=button('전체 메뉴',()=>$('#workSidebarToggle')?.click(),'sgAll');
   all.innerHTML='<svg viewBox="0 0 20 20" width="17" height="17" fill="none" stroke="currentColor" stroke-width="1.7"><rect x="2" y="2" width="6" height="6" rx="1.5"/><rect x="12" y="2" width="6" height="6" rx="1.5"/><rect x="2" y="12" width="6" height="6" rx="1.5"/><rect x="12" y="12" width="6" height="6" rx="1.5"/></svg>전체 메뉴';
   nav.append(all);
   panel=create('div','sgFly');panel.setAttribute('popover','auto');panel.id='sgChoices';document.body.append(panel);
   for(const group of groups()){
    const b=button('',()=>openGroup(group.dataset.workGroup,b),'sgCategory');
    b.dataset.group=group.dataset.workGroup;
    b.setAttribute('aria-controls','sgChoices');
    const title=group.querySelector('.work-group-title');
    if(title)b.append(title.cloneNode(true));
    nav.append(b);
   }
   const edit=button('화면 설정',()=>window.RFSage.edit(),'sgEdit');
   nav.append(edit);top.after(nav);
  }
  for(const n of $('#sgNav').querySelectorAll('[data-group]')){
   const g=groups().find(x=>x.dataset.workGroup===n.dataset.group);
   n.hidden=!g||!links(g).length;
   n.classList.toggle('sgCurrent',Boolean(g?.open));
  }
  if(!$('#sgIntake')){
   const wrap=create('section','sgShortcuts'),head=create('div','sgFavHead');
   head.append(create('strong','','★  즐겨찾기'),button('편집',editFavorites));
   const fav=create('div','');fav.id='sgFavorites';wrap.append(head,fav);
   const intake=create('section','');intake.id='sgIntake';
   quick.after(wrap,intake);
  }
  renderFavorites();
  window.RFStandard181?.schedule();
 }
 function dock(form,fit){
  const {signal}=form.abort;
  // Use geometry instead of an invisible overlay so clicks still reach the beds.
  const reveal=button('환자 호출  ⌃',()=>{open182();form.querySelector('input')?.focus()},'sgReturnTools');
  document.body.append(reveal);
  reveal.setAttribute('aria-controls','flowDockCall');reveal.title='호출바 열기 (F8)';
  let policy='',latched=false,inside=false,leaveTimer=0,frame=0;
  const cfg=()=>window.RFSage?.settings()||{};
  const busy=()=>!!form.querySelector('input')?.value||form.matches(':focus-within')||!!form.querySelector('details[open]')||['pending','error','sending'].includes(form.dataset.delivery);
  function refresh(){
   if(signal.aborted)return;
   const next=cfg().callMode||'always';
   if(next!==policy){policy=next;inside=latched=false;clearTimeout(leaveTimer)}
   const on=policy==='always'||latched||busy();
   form.classList.toggle('rfCallTucked',!on);
   form.inert=!on;reveal.hidden=on||form.hidden;
   reveal.setAttribute('aria-expanded',String(on));
   if(!reveal.hidden){
    const r=form.getBoundingClientRect();
    if(!r.width||!r.height){reveal.hidden=true;return}
    reveal.style.left=Math.round(Math.max(6,Math.min(innerWidth-reveal.offsetWidth-6,r.left+(r.width-reveal.offsetWidth)/2)))+'px';
    reveal.style.bottom=Math.max(6,innerHeight-r.bottom)+'px';
   }
  }
  function schedule182(){if(!frame)frame=requestAnimationFrame(()=>{frame=0;refresh()})}
  function open182(){clearTimeout(leaveTimer);latched=true;refresh()}
  function depart(){
   clearTimeout(leaveTimer);
   if(policy!=='near')return;
   leaveTimer=setTimeout(()=>{if(!inside){latched=false;refresh()}},cfg().callDelay||800)
  }
  function hit(e){
   if(policy!=='near'||e.pointerType==='touch'||form.hidden||document.querySelector('dialog[open]'))return;
   const r=form.getBoundingClientRect(),pad=cfg().callPad||52;
   const within=r.width>0&&e.clientX>=r.left-pad&&e.clientX<=r.right+pad&&e.clientY>=r.top-pad;
   if(inside===within)return;
   inside=within;if(within)open182();else depart();
  }
  document.addEventListener('pointermove',hit,{signal,passive:true});
  document.addEventListener('pointerleave',()=>{inside=false;depart()},{signal});
  form.addEventListener('focusout',()=>{if(!inside)depart()},{signal});
  document.addEventListener('pointerdown',e=>{
   if(!form.contains(e.target)&&!reveal.contains(e.target)&&policy==='button'){latched=false;schedule182()}
  },{signal});
  document.addEventListener('keydown',e=>{
   if(e.key==='F8'&&!e.isComposing&&!e.altKey&&!e.metaKey&&!document.querySelector('dialog[open]')&&form.offsetWidth&&!document.documentElement.dataset.m180Frame){
    e.preventDefault();open182();form.querySelector('input')?.focus()
   }
   if(e.key==='Escape'&&!e.isComposing&&policy!=='always'&&form.contains(e.target)){
    latched=false;document.activeElement.blur();schedule182()
   }
  },{signal});
  document.addEventListener('focusin',e=>{
   const t=e.target;
   if(!t.closest?.('#board article'))return;
   requestAnimationFrame(()=>{
    if(!t.isConnected||document.activeElement!==t)return;
    const r=t.getBoundingClientRect();
    const under=[form,$('#stdDock'),$('#r9Access'),reveal].some(el=>{
     if(!el||el.hidden||el.inert)return false;
     const a=el.getBoundingClientRect();return a.bottom>r.top&&a.top<r.bottom&&r.right>a.left&&r.left<a.right
    });
    if(under)t.scrollIntoView({block:'center',inline:'nearest'})
   })
  },{signal});
  for(const event of ['input','focusout','focusin','change','toggle','submit'])form.addEventListener(event,schedule182,{signal,capture:true});
  window.addEventListener('resize',schedule182,{signal});
  document.addEventListener('rf-sage-layout',schedule182,{signal});
  const reposition=new MutationObserver(schedule182);
  reposition.observe(form,{attributes:true,attributeFilter:['style','hidden','data-delivery']});
  signal.addEventListener('abort',()=>{clearTimeout(leaveTimer);cancelAnimationFrame(frame);reposition.disconnect();reveal.remove()},{once:true});
  refresh();schedule182();

  const row=form.querySelector('.flow-dock-row');
  const handle=(label,resize)=>{
   const b=button('⠿',()=>window.RFSage.edit(true),'sgHandle '+(resize?'sgResize':'sgMove'));
   b.title=label;b.setAttribute('aria-label',label);
   let start,dragged;
   b.onpointerdown=e=>{
    if(e.button!==0)return;
    b.setPointerCapture(e.pointerId);dragged=false;
    start={x:e.clientX,...window.RFSage.settings(),width:form.offsetWidth,free:Math.max(1,parseFloat(form.style.maxWidth)-form.offsetWidth)};
   };
   b.onpointermove=e=>{
    if(!start||!b.hasPointerCapture(e.pointerId))return;
    const dx=e.clientX-start.x;
    if(!dragged&&Math.abs(dx)<4)return;
    dragged=true;
    const changed=resize?Math.min(135,Math.max(80,Math.round(start.size*(1+dx*2/start.width)))):Math.max(-1,Math.min(1,start.shift+dx*2/start.free));
    start.changed=changed;
    document.documentElement.style.setProperty(resize?'--sg-dock':'--sg-shift',resize?changed/100:changed);
    fit();
   };
   b.onlostpointercapture=()=>{
    if(dragged&&start)window.RFSage.dock(resize?start.changed:start.size,resize?start.shift:start.changed);
    start=null;
   };
   b.addEventListener('click',e=>{if(dragged&&e.detail){e.stopImmediatePropagation();e.preventDefault()}dragged=false},true);
   return b;
  };
  const bell=button('',()=>window.RFSage.edit(true),'sgBell');
  bell.title='호출바 설정';bell.setAttribute('aria-label','호출바 설정');
  bell.innerHTML='<svg width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.7" viewBox="0 0 24 24"><path d="M5 11a7 7 0 0 1 14 0v3l2 4H3l2-4zM10 21h4M12 2v2"/></svg>';
  row.append(handle('호출바 위치 조절 및 설정',false),bell,handle('호출바 크기 조절 및 설정',true));
  form.addEventListener('focusin',e=>{if(e.target.tagName==='INPUT'&&form.classList.contains('sgFolded'))bell.click()});
  form.addEventListener('pointerenter',fit);form.addEventListener('pointerleave',fit);
  if(window.ResizeObserver){
   const observer=new ResizeObserver(fit);observer.observe(form);form.abort.signal.addEventListener('abort',()=>observer.disconnect(),{once:true});
  }
 }
 window.RFSageWorkspace=Object.freeze({mount,dock});
})();
