 // r91Fit body after the split-pane boundary. Reserve the real mode menu width,
 // including folded mode and native frames, without changing stored size/shift.
 const modes=$('#stdDock');
 const menu=modes?.getBoundingClientRect();
 const hasMenu=menu?.width>0 && menu.height>0;
 if(r91Observer){
  if(modes)r91Observer.observe(modes);
  if(dockCallForm)r91Observer.observe(dockCallForm);
 }
 const edge=hasMenu?Math.min(right,menu.left-8):right;
 const narrow=innerWidth<=960;
 const navRight=narrow?edge:right;
 const available=Math.max(100,navRight-left-24);
 access.style.left=(left+(navRight-left)/2)+'px';
 access.style.maxWidth=available+'px';
 const direct=[...access.querySelectorAll('[data-r91-direct]')];direct.forEach(b=>b.hidden=false);
 const more=access.querySelector('details'),settings=access.querySelector('[data-r9-action="r9-settings"]'),summary=more?.querySelector('summary');
 const width=()=>{const nodes=[...direct.filter(b=>!b.hidden),summary,settings].filter(Boolean),style=getComputedStyle(access);return nodes.reduce((n,b)=>n+b.getBoundingClientRect().width,0)+Math.max(0,nodes.length-1)*(parseFloat(style.columnGap)||0)+(parseFloat(style.paddingLeft)||0)+(parseFloat(style.paddingRight)||0)+2;};
 while(width()>available&&direct.some(b=>!b.hidden))direct.filter(b=>!b.hidden).at(-1).hidden=true;
 const shown=new Set(direct.filter(b=>!b.hidden).map(b=>b.dataset.r9Action));
 for(const b of access.querySelectorAll('[data-r91-more]'))b.hidden=shown.has(b.dataset.r91More);
 const navRect=access.getBoundingClientRect();
 const lowerRow=Math.max(navRect.height?innerHeight-navRect.top:0,hasMenu?innerHeight-menu.top:0);
 let reserve=lowerRow+8;
 if(dockCallForm&&!dockCallForm.hidden){
  const room=Math.max(100,(narrow?right:edge)-left-24);
  dockCallForm.style.maxWidth=room+'px';
  const shift=parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--sg-shift'))||0;
  const size=dockCallForm.offsetWidth,free=Math.max(0,room-size);
  const center=Math.min(free,(right-left-size-24)/2);
  const target=center+shift*(shift<0?center:free-center);
  dockCallForm.style.left=(left+12+size/2+Math.max(0,Math.min(free,target)))+'px';
  const bottom=narrow&&lowerRow?Math.ceil(lowerRow+8):16;
  dockCallForm.style.bottom=bottom+'px';
  reserve=Math.max(reserve,bottom+dockCallForm.offsetHeight+8);
 }
 document.body.style.setProperty('--r91-access-reserve',Math.ceil(reserve)+'px');
 if(content){
  const top=Math.ceil(content.getBoundingClientRect().top+window.scrollY+(content.closest('.shell')?.scrollTop||0));
  content.style.setProperty('--rf-board-top',top+'px');
 }
