/* Workspace links mirror the authenticated menu. Never dispatch a clinical action from stored preferences. */
(()=>{
 'use strict';
 const $=s=>document.querySelector(s);
 const create=(tag,cls,text='')=>{const el=document.createElement(tag);el.className=cls;el.textContent=text;return el};
 const button=(name,fn,cls='')=>{const b=create('button',cls,name);b.type='button';b.onclick=fn;return b};
 const groups=()=>Array.from(document.querySelectorAll('#workNavSurface .work-menu-group:not([hidden])'));
 const links=group=>Array.from((group||$('#workNavSurface')).querySelectorAll('.work-menu-link[data-action]')).filter(x=>!x.disabled&&!x.closest('[hidden]'));
 const favorites=['patient-directory-hub','templates','appointments','report'];
 let key,signature='',panel,openedBy;
 const collapse=()=>{
  if(openedBy)openedBy.setAttribute('aria-expanded','false');
  openedBy=null;
 };
 function dismiss(){
  const anchor=openedBy;
  panel.hidePopover();collapse();anchor?.focus({preventScroll:true});
 }
 function catalogue(){
  const bar=create('div','sgFindBar'),field=create('input','sgFind');
  field.type='search';field.placeholder='메뉴 검색';field.setAttribute('aria-label','전체 메뉴 검색');
  const count=create('span','sgMatches');
  count.setAttribute('role','status');
  const close=button('닫기',dismiss,'sgDismiss');
  bar.append(field,count,close);
  const list=create('div','sgCatalogue'),empty=create('p','sgNoResult','일치하는 메뉴가 없습니다. 다른 이름으로 검색해 보세요.');
  const clean=s=>s.replace(/\s+/g,'').toLocaleLowerCase('ko');
  for(const g of groups()){
   const items=links(g);if(!items.length)continue;
   const section=create('section','sgCategoryList');
   const name=g.querySelector('.work-group-title').textContent.trim();
   section.append(create('h3','sgSection',name),...items.map(mirror));
   section.setAttribute('aria-label',name);list.append(section);
  }
  const filter=()=>{
   const q=clean(field.value);let total=0;
   for(const section of list.children){
    const match=clean(section.getAttribute('aria-label')).includes(q);
    let hits=0;
    for(const btn of section.querySelectorAll('button')){
     btn.hidden=!match&&!clean(btn.textContent).includes(q);
     if(!btn.hidden)hits++;
    }
    section.hidden=!hits;total+=hits;
   }
   count.textContent=total+'개';empty.hidden=!!total;
   panel.scrollTop=0;
  };
  field.addEventListener('input',filter);
  field.addEventListener('keydown',e=>{
   if(e.isComposing||e.keyCode===229)return;
   if(e.key==='ArrowDown'||e.key==='Enter'){
    e.preventDefault();
    list.querySelector('button:not([hidden])')?.focus();
   }
  });
  panel.append(bar,list,empty);filter();
 }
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
  if(!group&&id!=='all')return;
  if(!panel.showPopover){
   if($('#workNavSurface').inert)$('#workSidebarToggle')?.click();
   if(group){group.open=true;group.scrollIntoView({block:'nearest'});}
   return;
  }
  if(panel.matches(':popover-open')){
   const same=openedBy===anchor;
   dismiss();if(same)return;
  }
  panel.dataset.group=id;panel.replaceChildren();
  if(group)panel.append(...links(group).map(mirror));
  else catalogue();
  panel.setAttribute('aria-label',group?group.querySelector('.work-group-title').textContent.trim():'전체 메뉴');
  const r=anchor.getBoundingClientRect(),nav=$('#sgNav').getBoundingClientRect();
  const w=group?268:Math.min(1000,nav.width-24);
  panel.style.width=w+'px';
  panel.style.left=Math.max(8,Math.min(innerWidth-w-8,group?r.left:nav.left+(nav.width-w)/2))+'px';
  panel.style.top=r.bottom+6+'px';
  panel.style.maxHeight=Math.max(100,innerHeight-r.bottom-20)+'px';
  panel.showPopover();openedBy=anchor;anchor.setAttribute('aria-expanded','true');
  panel.scrollTop=0;
  panel.querySelector('input,button')?.focus({preventScroll:true});
 }
 function mount(id){
  const root=$('#workStatusSurface'),top=root?.querySelector('.work-status-top'),quick=$('#workNavSurface .work-sidebar-quick');
  if(!top||!quick||!groups().length)return;
  const account='refoum-sage-favorites-v1:'+id;
  if(key!==account&&panel?.showPopover&&panel.matches(':popover-open'))dismiss();
  key=account;
  if(!$('#sgBrand')){
   const brand=button('RE:FOUM FLOW',()=>$('#workAwayLogo')?.click(),'sgBrand');brand.id='sgBrand';
   const img=create('img','');img.src='/sage/rf.svg';img.alt='';brand.prepend(img);
   brand.title=$('#workAwayLogo')?.title||'자리 비움';top.querySelector('.work-status-line').prepend(brand);
  }
  if(!$('#sgNav')){
   const nav=create('nav','');nav.id='sgNav';nav.setAttribute('aria-label','업무 바로가기');
   const all=button('전체 메뉴',()=>openGroup('all',all),'sgAll');
   all.setAttribute('aria-controls','sgChoices');
   all.innerHTML='<svg viewBox="0 0 20 20" width="17" height="17" fill="none" stroke="currentColor" stroke-width="1.7"><rect x="2" y="2" width="6" height="6" rx="1.5"/><rect x="12" y="2" width="6" height="6" rx="1.5"/><rect x="2" y="12" width="6" height="6" rx="1.5"/><rect x="12" y="12" width="6" height="6" rx="1.5"/></svg>전체 메뉴';
   nav.append(all);
   panel=create('div','sgFly');panel.setAttribute('popover','auto');panel.id='sgChoices';panel.setAttribute('role','region');document.body.append(panel);
   panel.addEventListener('toggle',()=>{if(!panel.matches(':popover-open'))collapse();});
   panel.addEventListener('keydown',e=>{
    if(e.key==='Escape'&&!e.isComposing){e.preventDefault();e.stopPropagation();dismiss();}
   });
   window.addEventListener('resize',()=>{if(panel.showPopover&&panel.matches(':popover-open'))dismiss();});
   const hide=button('메뉴 닫기',()=>$('#workSidebarToggle')?.click(),'sgCloseNav');
   hide.setAttribute('aria-label','메뉴 닫기');quick.before(hide);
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
   for(const trigger of nav.querySelectorAll('[aria-controls=sgChoices]'))trigger.setAttribute('aria-expanded','false');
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
   const tasks=create('section','sgTasks');
   tasks.id='sgTasks';tasks.setAttribute('aria-label','베드 확인 목록');
   const heading=create('div','sgFavHead');
   heading.append(create('strong','','확인할 베드'),create('small','sgCount'));
   tasks.append(heading,create('div','sgTaskRows'));
   quick.after(tasks,wrap,intake);
   const controls=quick.querySelector('.work-call-options');
   if(controls)for(const item of document.querySelectorAll('#workNavSurface .work-group-panel :is(#workTreatmentSignals,.work-sidebar-audio)'))controls.append(item);
  }
  const toggle=$('#workSidebarToggle'),desktop=$('#sgNav').getClientRects().length>0&&!!panel.showPopover;
  const label=desktop?'☰ 현황':'☰ 메뉴';
  if(toggle&&toggle.textContent!==label)toggle.textContent=label;
  renderFavorites();
 }
 function tasks(rows,jump){
  const section=$('#sgTasks');
  if(!section)return;
  section.hidden=!rows;
  if(!rows)return;
  const slot=section.querySelector('.sgTaskRows');
  const expanded=section.dataset.expanded==='true'&&rows.length>4;
  const top=expanded?rows:rows.slice(0,4);
  const sig=JSON.stringify(rows)+expanded;
  if(slot.dataset.list===sig)return;
  slot.dataset.list=sig;
  section.querySelector('small').textContent=rows.length+'건';
  const more=section.querySelector('.sgMoreTasks')||button('',null,'sgMoreTasks');
  if(!more.isConnected)section.append(more);
  more.onclick=()=>{section.dataset.expanded=String(!expanded);tasks(rows,jump);};
  more.hidden=rows.length<=4;more.textContent=expanded?'접기':'모두 보기 ('+rows.length+'건)';
  more.setAttribute('aria-expanded',String(expanded));
  slot.replaceChildren();
  if(!top.length)slot.append(create('p','','종료 예정이거나 정리할 베드가 없습니다.'));
  for(const row of top){
   const b=button('',()=>{
    if(document.body.classList.contains('work-sidebar-open'))$('#workSidebarToggle')?.click();
    jump(row.id);
   },'sgTask');
   b.dataset.kind=row.kind;
   b.append(create('b','',row.title),create('span','',row.label));
   b.title=row.title+' · '+row.label+' · 현황으로 이동';
   b.setAttribute('aria-label',b.title);
   slot.append(b);
  }
 }
 function dock(form,fit){
  const {signal}=form.abort;
  // A compact return tab stays outside the active card. Never move a live call draft.
  const reveal=button('도구 펼치기',restore,'sgReturnTools');
  document.body.append(reveal);
  function restore(){document.body.removeAttribute('data-clear-tools');reveal.hidden=true}
  restore();
  const clearFor=card=>{
   if(!window.RFSage?.settings().autoDock||!card||!form.isConnected||form.matches(':focus-within')||form.querySelector('input')?.value||form.querySelector('output')?.textContent||$('#r9Access')?.matches(':focus-within,:has(details[open])'))return;
   if(card.closest('#flowToolMain[data-sg-scroll]')&&document.body.classList.contains('r91-access-visible')){restore();return}
   const r=card.getBoundingClientRect();
   const overlaps=[form,$('#r9Access')].some(el=>{
    if(!el||!el.offsetWidth)return false;
    const t=el.getBoundingClientRect();
    return r.bottom>t.top&&r.top<t.bottom&&r.left<t.right&&r.right>t.left;
   });
   if(!overlaps){restore();return}
   if(overlaps){
    document.body.dataset.clearTools='true';reveal.hidden=false;
    reveal.style.left=r.left>innerWidth-r.right?'8px':'auto';
    reveal.style.right=r.left>innerWidth-r.right?'auto':'8px';
   }
  };
  document.addEventListener('focusin',e=>{
   const card=e.target.closest?.('#board article');
   if(card)clearFor(card);
   else if(e.target!==reveal)restore();
  },{signal});
  document.addEventListener('pointerover',e=>{
   if(e.pointerType!=='mouse')return;
   const card=e.target.closest?.('#board article');
   if(card&&!card.contains(e.relatedTarget))clearFor(card);
   else if(!card&&e.target!==reveal&&!e.target.closest?.('.room-scroll'))restore();
  },{signal});
  document.addEventListener('pointerdown',e=>{if(e.target===reveal)restore()},{signal});
  document.addEventListener('keydown',e=>{if(e.key==='Escape')restore()},{signal});
  form.addEventListener('input',restore,{signal});
  window.addEventListener('resize',restore,{signal});
  signal.addEventListener('abort',()=>{restore();reveal.remove()},{once:true});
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
  const bell=button('',()=>{
   const folded=form.classList.toggle('sgFolded');
   bell.setAttribute('aria-expanded',String(!folded));bell.title=folded?'호출바 펼치기':'호출바 접기';fit();
  },'sgBell');
  bell.title='호출바 접기';bell.setAttribute('aria-label','호출바 접기 또는 펼치기');bell.setAttribute('aria-expanded','true');
  bell.innerHTML='<svg width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.7" viewBox="0 0 24 24"><path d="M5 11a7 7 0 0 1 14 0v3l2 4H3l2-4zM10 21h4M12 2v2"/></svg>';
  row.append(handle('호출바 위치 조절 및 설정',false),bell,handle('호출바 크기 조절 및 설정',true));
  form.addEventListener('focusin',e=>{if(e.target.tagName==='INPUT'&&form.classList.contains('sgFolded'))bell.click()});
  form.addEventListener('pointerenter',fit);form.addEventListener('pointerleave',fit);
  if(window.ResizeObserver){
   const observer=new ResizeObserver(fit);observer.observe(form);form.abort.signal.addEventListener('abort',()=>observer.disconnect(),{once:true});
  }
 }
 window.RFSageWorkspace=Object.freeze({mount,dock,tasks});
})();
