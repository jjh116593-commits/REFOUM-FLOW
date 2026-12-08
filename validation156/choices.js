let flowChoiceOpener=null;
function dismissFlowChoice(restore=false){
 const menu=$('#flowOpenChoices');if(!menu||menu.hidden)return;
 if(typeof menu.hidePopover==='function'&&menu.matches(':popover-open'))menu.hidePopover();
 menu.hidden=true;flowChoiceOpener?.setAttribute('aria-expanded','false');
 if(restore)flowChoiceOpener?.focus({preventScroll:true});
 flowChoiceOpener=null;
}
function positionFlowChoice(menu,opener){
 const r=opener.getBoundingClientRect(),width=menu.offsetWidth,height=menu.offsetHeight;
 const left=r.right+6+width<innerWidth?r.right+6:Math.max(6,Math.min(r.left,innerWidth-width-6));
 const top=left>=r.right?r.top:r.bottom+5;
 menu.style.left=left+'px';menu.style.top=Math.max(6,Math.min(top,innerHeight-height-6))+'px';
}
if(typeof document!=='undefined'&&document.addEventListener){
document.addEventListener('pointerdown',e=>{
 if(flowChoiceOpener&&!flowChoiceOpener.contains(e.target)&&!$('#flowOpenChoices').contains(e.target))dismissFlowChoice();
},true);
document.addEventListener('keydown',e=>{
 if(e.key==='Escape'&&flowChoiceOpener){e.preventDefault();dismissFlowChoice(true);}
});
window.addEventListener('resize',()=>{if(flowChoiceOpener)positionFlowChoice($('#flowOpenChoices'),flowChoiceOpener);});
document.addEventListener('scroll',()=>{if(flowChoiceOpener)positionFlowChoice($('#flowOpenChoices'),flowChoiceOpener);},true);
}
