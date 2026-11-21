// Workspace R8: move existing DOM nodes only; never dispatch domain commands.
let workspace8Scope='',workspace8Saved=PTLayout8.defaults(),workspace8Draft=null,workspace8Busy=false,workspace8Drag=null,workspace8Size=null;
const workspace8Anchors=new Map(),workspace8MenuDefaults=new Map();
function workspace8Key(){return 'refoum-workspace-r8:'+encodeURIComponent(currentUser?.id||'local')+':'+(frontdeskMode?'frontdesk':manualWorkMode?'manual':'therapy');}
function workspace8Value(){return workspace8Draft||workspace8Saved;}
function workspace8Remember(id,node){if(!node||workspace8Anchors.has(id))return;const anchor=document.createComment('layout-r8:'+id);node.before(anchor);workspace8Anchors.set(id,{node,anchor});}
function workspace8Home(id){const entry=workspace8Anchors.get(id);if(entry?.anchor.isConnected&&entry.node.previousSibling!==entry.anchor)entry.anchor.after(entry.node);}
function workspace8Select(id,label,options,value){return `<label>${label}<select id="${id}">${screenOptions(value,options)}</select></label>`;}
function workspace8Open(){
 if(workspace8Draft)return;
 if($('#modal')?.open)closeModal();workspace8Sync();
 workspace8Draft=PTLayout8.normalize(workspace8Saved);workspace8Size={split:splitPercent,rootStyle:$('#boardArea')?.getAttribute('style'),sizes:[...document.querySelectorAll('#sidePanelList>.box,#waitingDock')].map(el=>[el,el.getAttribute('style')]),scroll:window.scrollY};
 const bar=document.createElement('section');bar.id='workspace8Editor';bar.setAttribute('aria-label','화면 배치 편집');
 bar.innerHTML=`<div class="r8-edit-title"><strong>화면 배치 편집</strong><span>업무 데이터는 변경하지 않습니다.</span><button class="btn" type="button" data-r8-op="cancel" aria-label="배치 편집 닫기">×</button></div><div class="r8-settings"><label><input id="r8Enabled" type="checkbox" ${workspace8Draft.enabled?'checked':''}>사용자 배치 사용</label>${workspace8Select('r8Board','전체 베드 보드',[['default','기존 좌우 배치'],['swap','업무 패널과 좌우 교환'],['above','업무 패널 위 전체 너비']],workspace8Draft.board)}${workspace8Select('r8Summary','베드 현황 요약',[['default','기존 베드 위'],['panel','업무 패널 위']],workspace8Draft.summary)}${workspace8Select('r8Clock','시간 표시바',[['default','기존 상단'],['beds','베드 영역 위'],['panel','업무 패널 위']],workspace8Draft.clock)}</div><p class="small">손잡이를 끌거나 ↑↓ 버튼을 사용하세요. 메뉴는 같은 분류 안에서 이동합니다. 좁은 화면에서는 좌우 배치를 상하로 표시합니다.</p><div class="r8-editor-actions"><button type="button" class="btn" data-r8-op="default">기본 배치</button><button type="button" class="btn" data-r8-op="cancel">취소</button><button type="button" class="btn primary" data-r8-op="save">배치 저장</button></div><div id="r8EditStatus" role="status"></div>`;
 document.body.append(bar);document.body.classList.add('workspace8-editing');workspace8Sync();bar.querySelector('button').focus();
}
function workspace8End(save){
 if(!workspace8Draft)return;
 if(save){try{deviceStorage.setItem(workspace8Scope,JSON.stringify(PTLayout8.normalize(workspace8Draft)));workspace8Saved=PTLayout8.normalize(workspace8Draft);}catch{const el=$('#r8EditStatus');if(el)el.textContent='설정을 저장하지 못했습니다. 편집값을 유지합니다. 다시 저장하거나 취소하세요.';return;}}
 workspace8Draft=null;workspace8Drag=null;$('#workspace8Editor')?.remove();document.body.classList.remove('workspace8-editing');
 if(!save&&workspace8Size){splitPercent=workspace8Size.split;applySplitPercent();try{deviceStorage.setItem(SPLIT_KEY,String(splitPercent));}catch{}for(const [el,style]of workspace8Size.sizes){if(style===null)el.removeAttribute('style');else el.setAttribute('style',style);}window.scrollTo({top:workspace8Size.scroll,behavior:'auto'});}
 workspace8Size=null;workspace8Sync();updateSplitBoardSizing();scheduleFitLines();
}
function workspace8Handle(category,id,label){
 const span=document.createElement('span');span.className='r8-handles';span.dataset.r8Category=category;span.dataset.r8Id=id;
 span.innerHTML=`<button type="button" class="r8-grip" draggable="true" data-r8-drag="yes" aria-label="${esc(label)} 위치 이동" title="끌어서 위치 이동">⠿</button>${category==='module'?'':`<button type="button" data-r8-shift="-1" aria-label="${esc(label)} 위로">↑</button><button type="button" data-r8-shift="1" aria-label="${esc(label)} 아래로">↓</button>`}`;return span;
}
function workspace8Reorder(parent,category,nodes){
 if(!parent||!nodes.length)return;
 const ids=nodes.map(n=>n.dataset.r8Item),saved=workspace8Value(),active=saved.enabled;
 if(!workspace8MenuDefaults.has(category))workspace8MenuDefaults.set(category,ids);
 const known=workspace8MenuDefaults.get(category),base=PTLayout8.order(known,ids);
 const order=active?PTLayout8.order(category==='panels'?saved.panels:saved.menus[category],base):base;
 const desired=order.map(id=>nodes.find(n=>n.dataset.r8Item===id)).filter(Boolean);
 const current=[...parent.children].filter(n=>nodes.includes(n));
 if(current.some((n,i)=>n!==desired[i]))for(const n of desired)parent.append(n);
 for(const node of nodes){node.dataset.r8Category=category;const h=node.querySelector(':scope > .r8-handles')||node.querySelector(':scope > summary > .r8-handles');if(h)h.hidden=!workspace8Draft||(category==='panels'&&sidePanelMode!=='all');}
}
function workspace8Menus(){
 const root=$('#workNavSurface .work-nav-groups');if(!root)return;
 const groups=[...root.querySelectorAll(':scope > .work-menu-group')];
 for(const group of groups){group.dataset.r8Item=group.dataset.workGroup;const summary=group.querySelector(':scope > summary');if(summary&&!summary.querySelector('.r8-handles'))summary.prepend(workspace8Handle('groups',group.dataset.workGroup,summary.textContent.trim()));
 let index=0;for(const section of group.querySelectorAll('.work-submenu')){const host=section.querySelector(':scope > div');if(!host)continue;const category='items:'+group.dataset.workGroup+':'+index++;
  for(const link of [...host.querySelectorAll(':scope > .work-menu-link')]){const row=document.createElement('div');row.className='r8-menu-wrap';row.dataset.r8Item=link.dataset.action;link.before(row);row.append(workspace8Handle(category,link.dataset.action,link.textContent.trim()),link);}
  workspace8Reorder(host,category,[...host.querySelectorAll(':scope > .r8-menu-wrap')]);
 }
 // Direct items are separate from submenu items; no cross-category moves.
 const direct=group.querySelector(':scope > .work-group-panel');if(direct){const category='items:'+group.dataset.workGroup+':99';for(const link of [...direct.querySelectorAll(':scope > .work-menu-link')]){const row=document.createElement('div');row.className='r8-menu-wrap';row.dataset.r8Item=link.dataset.action;link.before(row);row.append(workspace8Handle(category,link.dataset.action,link.textContent.trim()),link);}workspace8Reorder(direct,category,[...direct.querySelectorAll(':scope > .r8-menu-wrap')]);}
 }
 workspace8Reorder(root,'groups',groups);
}
function workspace8Sync(){
 if(workspace8Busy||!booted)return;workspace8Busy=true;
 try{
  const scope=workspace8Key();if(scope!==workspace8Scope){if(workspace8Draft)workspace8End(false);workspace8Scope=scope;workspace8Size=null;workspace8Drag=null;try{workspace8Saved=PTLayout8.normalize(JSON.parse(deviceStorage.getItem(scope)||'null'));}catch{workspace8Saved=PTLayout8.defaults();}
   try{let view=deviceStorage.getItem(scope+':view');if(!['all','journal','appointments','alerts'].includes(view)){const owner=deviceStorage.getItem('refoum-r8-side-migrated');view=!owner||owner===scope?deviceStorage.getItem('pt-board-side-view-v196')||'all':'all';if(!owner)deviceStorage.setItem('refoum-r8-side-migrated',scope);deviceStorage.setItem(scope+':view',view);}setSidePanelView(view);}catch{}
  }
  const area=$('#boardArea'),side=$('#sidePanelList'),beds=$('.beds-region');if(!area||!side||!beds)return;
  for(const [id,node]of [['summary',$('#bedStatusStrip')],['clock',$('.date-clock')]])workspace8Remember(id,node);
  const panels=[['appointments','.appointment-side-box','오늘 예약'],['alerts','.alert-box','종료 알림'],['journal','.daily-journal-box','일일 일지']].map(([id,selector,label])=>{const node=side.querySelector(':scope > '+selector);if(node){node.dataset.r8Item=id;if(!node.querySelector(':scope > .r8-handles'))node.prepend(workspace8Handle('panels',id,label));}return node;}).filter(Boolean);
  workspace8Reorder(side,'panels',panels);
  // Preserve legacy CSS ordering when custom layout is disabled; only set an
  // explicit order for the three selectable record cards when opted in/editing.
  const v=workspace8Value(),active=v.enabled;
  for(const node of panels)if(active)node.style.order=String(20+v.panels.indexOf(node.dataset.r8Item));else node.style.removeProperty('order');
  area.classList.toggle('r8-swapped',active&&!frontdeskMode&&v.board==='swap');area.classList.toggle('r8-board-above',active&&!frontdeskMode&&v.board==='above');
  let slot=$('#r8PanelTop');if(!slot){slot=document.createElement('div');slot.id='r8PanelTop';side.prepend(slot);}slot.hidden=true;
  if(active&&v.summary==='panel'&&$('#bedStatusStrip')){slot.append($('#bedStatusStrip'));slot.hidden=false;}else workspace8Home('summary');
  const clock=workspace8Anchors.get('clock')?.node;
  if(clock&&active&&v.clock==='panel'){slot.prepend(clock);slot.hidden=false;}else if(clock&&active&&v.clock==='beds'){if(clock.parentElement!==beds||beds.firstElementChild!==clock)beds.prepend(clock);}else workspace8Home('clock');
  // Show explicit drop targets, never make patient cards or table rows draggable.
  for(const [id,node,label]of [['board',beds,'전체 베드 보드'],['summary',$('#bedStatusStrip'),'베드 현황 요약'],['clock',clock,'시간 표시바']])if(node){node.dataset.r8Module=id;if(workspace8Draft){let host=$('#workspace8ModuleHandles');if(!host){host=document.createElement('div');host.id='workspace8ModuleHandles';host.className='r8-module-handles';$('#workspace8Editor').append(host);}if(!host.querySelector('[data-r8-id="'+id+'"]')){const labelNode=document.createElement('label');labelNode.append(document.createTextNode(label),workspace8Handle('module',id,label));host.append(labelNode);}}}
  if(workspace8Draft&&!$('#r8DropZones')){const zones=document.createElement('div');zones.id='r8DropZones';zones.innerHTML='<span>모듈 놓기:</span>'+[['left','베드 왼쪽'],['right','업무 패널 위'],['top','전체 너비 위']].map(([id,label])=>`<span data-r8-zone="${id}" aria-label="${label} 드롭 영역">${label}</span>`).join('');$('#workspace8Editor').append(zones);}
  workspace8Menus();
 }finally{workspace8Busy=false;}
}
function workspace8Change(category,id,offset,target){
 if(!workspace8Draft)return;const wasEnabled=workspace8Draft.enabled;workspace8Draft.enabled=true;const enabled=$('#r8Enabled');if(enabled)enabled.checked=true;
 const nodes=[...document.querySelectorAll('[data-r8-category]')].filter(n=>n.dataset.r8Category===category&&n.dataset.r8Item),known=nodes.map(n=>n.dataset.r8Item);
 const current=!wasEnabled?(workspace8MenuDefaults.get(category)||known):category==='panels'?workspace8Draft.panels:PTLayout8.order(workspace8Draft.menus[category],workspace8MenuDefaults.get(category)||known);
 const next=target?PTLayout8.before(current,id,target):PTLayout8.move(current,id,offset);
 if(category==='panels')workspace8Draft.panels=next;else workspace8Draft.menus[category]=next;workspace8Sync();
}
document.addEventListener('change',e=>{
 if(e.target.id==='sidePanelView'){setSidePanelView(e.target.value);try{deviceStorage.setItem(workspace8Key()+':view',sidePanelMode);}catch{toast('업무 패널 선택을 저장하지 못했습니다.',true);}workspace8Sync();return;}
 if(e.target.id==='r8CompareFit'){work19PaintCompare();workspace8CompareMeasure();return;}
 if(!workspace8Draft)return;
 const fields={r8Board:'board',r8Summary:'summary',r8Clock:'clock'};if(e.target.id==='r8Enabled')workspace8Draft.enabled=e.target.checked;else if(fields[e.target.id]){workspace8Draft[fields[e.target.id]]=e.target.value;workspace8Draft.enabled=true;$('#r8Enabled').checked=true;}else return;
 // Disabling custom settings previews the untouched default layout.

 workspace8Sync();
});
document.addEventListener('click',e=>{
 const edit=e.target.closest('[data-action="r8-edit"]');if(edit){e.preventDefault();e.stopImmediatePropagation();workspace8Open();return;}
 const b=e.target.closest('[data-r8-op],[data-r8-shift],.r8-grip');if(!b)return;e.preventDefault();e.stopImmediatePropagation();
 if(b.dataset.r8Op==='save')return workspace8End(true);if(b.dataset.r8Op==='cancel')return workspace8End(false);
 if(b.dataset.r8Op==='default'){workspace8Draft=PTLayout8.defaults();workspace8Sync();for(const [id,key]of [['r8Board','board'],['r8Summary','summary'],['r8Clock','clock']])$('#'+id).value=workspace8Draft[key];$('#r8Enabled').checked=false;return;}
 const h=b.closest('.r8-handles');if(h&&b.dataset.r8Shift)workspace8Change(h.dataset.r8Category,h.dataset.r8Id,Number(b.dataset.r8Shift));
},true);
document.addEventListener('keydown',e=>{if(e.key==='Escape'&&workspace8Draft&&!$('#modal')?.open){e.preventDefault();e.stopImmediatePropagation();workspace8End(false);}else if(e.target.matches?.('.r8-grip')&&['ArrowUp','ArrowDown'].includes(e.key)){e.preventDefault();const h=e.target.closest('.r8-handles');if(h.dataset.r8Category!=='module')workspace8Change(h.dataset.r8Category,h.dataset.r8Id,e.key==='ArrowUp'?-1:1);}},true);
document.addEventListener('dragstart',e=>{const h=e.target.closest('[data-r8-drag]')?.closest('.r8-handles');if(!h||!workspace8Draft)return;e.stopImmediatePropagation();workspace8Drag={category:h.dataset.r8Category,id:h.dataset.r8Id};e.dataTransfer.setData('application/x-refoum-layout',JSON.stringify(workspace8Drag));e.dataTransfer.effectAllowed='move';},true);
document.addEventListener('dragover',e=>{if(!workspace8Drag)return;e.stopImmediatePropagation();const target=e.target.closest('[data-r8-item],[data-r8-zone]');if(!target)return;if(target.dataset.r8Zone&&workspace8Drag.category==='module'||target.dataset.r8Category===workspace8Drag.category){e.preventDefault();document.querySelectorAll('.r8-drop-target').forEach(x=>x.classList.remove('r8-drop-target'));target.classList.add('r8-drop-target');}},true);
document.addEventListener('drop',e=>{if(!workspace8Drag)return;e.preventDefault();e.stopImmediatePropagation();const item=workspace8Drag;workspace8Drag=null;document.querySelectorAll('.r8-drop-target').forEach(x=>x.classList.remove('r8-drop-target'));const zone=e.target.closest('[data-r8-zone]'),target=e.target.closest('[data-r8-item]');if(zone&&item.category==='module'){workspace8Draft.enabled=true;const z=zone.dataset.r8Zone;workspace8Draft[item.id]=item.id==='board'?(z==='right'?'swap':z==='top'?'above':'default'):item.id==='summary'?(z==='right'?'panel':'default'):(z==='right'?'panel':z==='left'?'beds':'default');$('#r8Enabled').checked=true;for(const [id,k]of [['r8Board','board'],['r8Summary','summary'],['r8Clock','clock']])$('#'+id).value=workspace8Draft[k];workspace8Sync();}else if(target?.dataset.r8Category===item.category&&target.dataset.r8Item!==item.id)workspace8Change(item.category,item.id,0,target.dataset.r8Item);},true);
document.addEventListener('dragend',()=>{workspace8Drag=null;document.querySelectorAll('.r8-drop-target').forEach(x=>x.classList.remove('r8-drop-target'));},true);
let workspace8CompareObserver=null,workspace8ObservedGrid=null;
function workspace8CompareMeasure(){const host=$('#work19Compare');if(!host)return;const grid=host.querySelector('.r8-compare-grid');if(!grid)return;if(window.ResizeObserver&&workspace8ObservedGrid!==grid){workspace8CompareObserver?.disconnect();workspace8CompareObserver=new ResizeObserver(workspace8CompareMeasure);workspace8CompareObserver.observe(grid);workspace8ObservedGrid=grid;}const minimum=parseFloat(host.style.getPropertyValue('--r8-compare-min'))||600;grid.classList.toggle('r8-compare-stacked',host.dataset.fit==='yes'&&grid.clientWidth<minimum*2+16);}
window.addEventListener('resize',workspace8CompareMeasure);
