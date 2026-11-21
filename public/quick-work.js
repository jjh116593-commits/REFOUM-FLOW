(function(root){'use strict';
const actions={detail:'환자·베드 상세',treatment:'치료 현황',move:'베드 이동…',time:'치료시간 조정…',memo:'업무 메모',messages:'관련 메시지',assign:'대기 환자 배정…',queue:'입실 대기 상세'};
const defaults=['detail','treatment','memo','messages'];
function available(kind,row,access){
 if(!row||!access.view)return [];
 if(kind==='queue')return row.status==='waiting'?['detail',...(access.edit&&!row.away?['assign']:[])]:[];
 if(!row.visitId)return ['detail',...(access.edit&&row.readiness==='ready'?['assign']:[])];
 const edit=access.edit?['move',...(row.canAdjustTime?['time']:[])]:[];
 return ['detail','treatment',...edit,'memo',...(access.message?['messages']:[])];
}
function placement(x,y,width,height,vw,vh,gap=8){
 return {left:Math.max(gap,Math.min(x,vw-width-gap)),top:Math.max(gap,Math.min(y,vh-height-gap))};
}
function navigation(cards,active,key){
 if(!cards.length)return null;
 if(!active||!cards.includes(active)||key==='Home')return cards[0];
 if(key==='End')return cards.at(-1);
 const a=active.getBoundingClientRect(),cx=a.left+a.width/2,cy=a.top+a.height/2,horizontal=key==='ArrowLeft'||key==='ArrowRight',sign=['ArrowLeft','ArrowUp'].includes(key)?-1:1;
 let best=active,score=Infinity;
 for(const b of cards){
  const r=b.getBoundingClientRect(),dx=r.left+r.width/2-cx,dy=r.top+r.height/2-cy;
  const along=horizontal?dx:dy,across=horizontal?dy:dx;
  if(along*sign<2)continue;
  const value=Math.abs(along)+Math.abs(across)*3;
  if(value<score){score=value;best=b;}
 }
 return best;
}
function setup({container,search,choose,getOptions}){
 const menu=document.createElement('div');menu.className='quick-work-popover';menu.setAttribute('role','menu');menu.hidden=true;document.body.append(menu);
 const tip=document.createElement('div');tip.className='quick-work-popover quick-work-tip';tip.setAttribute('role','tooltip');tip.id='quickWorkTip';tip.hidden=true;document.body.append(tip);
 let menuAnchor=null,tipAnchor=null,pending=null;
 function cancel(){if(pending){clearTimeout(pending);pending=null;}}
 function close(restore=false){menu.hidden=true;const anchor=menuAnchor;menuAnchor=null;if(restore)anchor?.focus({preventScroll:true});}
 function hideTip(){tip.hidden=true;if(tipAnchor)tipAnchor.removeAttribute('aria-describedby');tipAnchor=null;}
 function showTip(button){
  hideTip();if(!button?.dataset.quickTip||!menu.hidden)return;
  tipAnchor=button;tip.textContent=button.dataset.quickTip;button.setAttribute('aria-describedby',tip.id);tip.hidden=false;
  const r=button.getBoundingClientRect();Object.assign(tip.style,px(placement(r.left,r.bottom+6,tip.offsetWidth,tip.offsetHeight,innerWidth,innerHeight)));
 }
 function px(p){return {left:p.left+'px',top:p.top+'px'};}
 function show(card,x,y){
  cancel();close();hideTip();const options=getOptions(card);if(!options.length)return;
  menuAnchor=card;menu.replaceChildren();
  for(const action of options){
   const b=document.createElement('button');b.type='button';b.setAttribute('role','menuitem');b.textContent=actions[action]||globalThis.PTDockWork?.labels[action];b.onclick=()=>{close(true);choose(card,action);};menu.append(b);
  }
  menu.hidden=false;Object.assign(menu.style,px(placement(x,y,menu.offsetWidth,menu.offsetHeight,innerWidth,innerHeight)));
  menu.firstElementChild.focus();
 }
 const cardFor=e=>e.target.closest?.('[data-quick-card]');
 const input=t=>t.closest?.('input,textarea,select,[contenteditable]:not([contenteditable="false"]),button,a,summary');
 container.addEventListener('click',e=>{const card=cardFor(e);if(!card||input(e.target)||e.button!==0)return;cancel();card.focus({preventScroll:true});
  if(!e.detail||e.sourceCapabilities?.firesTouchEvents){choose(card,'detail');return;}
  if(e.detail===1)pending=setTimeout(()=>{pending=null;if(card.isConnected)choose(card,'detail');},500);
 });
 container.addEventListener('dblclick',e=>{const card=cardFor(e);if(!card||input(e.target)||e.button!==0||e.sourceCapabilities?.firesTouchEvents)return;e.preventDefault();cancel();choose(card,'default');});
 container.addEventListener('contextmenu',e=>{const card=cardFor(e);if(!card||input(e.target)||e.pointerType==='touch'||e.sourceCapabilities?.firesTouchEvents)return;e.preventDefault();show(card,e.clientX,e.clientY);});
 document.addEventListener('pointerdown',e=>{if(!menu.hidden&&!menu.contains(e.target))close();});
 document.addEventListener('focusin',e=>showTip(e.target.closest?.('[data-quick-tip]')));
 document.addEventListener('focusout',hideTip);
 document.addEventListener('pointerover',e=>{if(e.pointerType!=='touch')showTip(e.target.closest?.('[data-quick-tip]'));});
 document.addEventListener('pointerout',e=>{if(tipAnchor&&!tipAnchor.contains(e.relatedTarget))hideTip();});
 addEventListener('resize',()=>{close();hideTip();});
 addEventListener('scroll',e=>{if(!menu.contains(e.target)){close();hideTip();}},true);
 document.addEventListener('keydown',e=>{
  if(e.isComposing)return;
  if(!menu.hidden){
   const buttons=[...menu.children],index=buttons.indexOf(document.activeElement);
   if(e.key==='Escape'){e.preventDefault();close(true);}
   else if(['ArrowDown','ArrowUp','Home','End'].includes(e.key)){e.preventDefault();buttons[e.key==='Home'?0:e.key==='End'?buttons.length-1:(index+(e.key==='ArrowDown'?1:-1)+buttons.length)%buttons.length].focus();}
   else if(e.key==='Tab')close();
   return;
  }
  const dialog=document.querySelector('dialog[open]');
  if(dialog)return;
  if(e.key==='Escape'&&e.target===search){search.value='';search.dispatchEvent(new Event('input'));return;}
  if(e.target.closest?.('input,textarea,select,[contenteditable]')||e.metaKey||e.altKey)return;
  if(e.ctrlKey&&e.key.toLowerCase()==='f'){e.preventDefault();if(container.tagName==='DETAILS')container.open=true;search.focus();search.select();return;}
  if(e.ctrlKey)return;
  if(e.key==='F1'){e.preventDefault();document.getElementById('quickWorkHelp')?.showModal();return;}
  const card=cardFor(e);
  if(card&&(e.key==='ContextMenu'||e.shiftKey&&e.key==='F10')){e.preventDefault();const r=card.getBoundingClientRect();show(card,r.left,r.bottom);return;}
  if(card&&e.key==='Enter'&&!e.repeat){e.preventDefault();cancel();choose(card,'default');return;}
  if(card&&['ArrowLeft','ArrowRight','ArrowUp','ArrowDown','Home','End'].includes(e.key)){
   e.preventDefault();navigation([...container.querySelectorAll('[data-quick-card]')].filter(item=>item.getClientRects().length),card,e.key)?.focus();
  }
 });
 return {close(){cancel();close();hideTip();},held(){return !!pending||!menu.hidden;}};
}
const api={actions,defaults,available,placement,navigation,setup};
if(typeof module==='object'&&module.exports)module.exports=api;else root.PTQuickWork=api;
})(typeof window==='undefined'?globalThis:window);
