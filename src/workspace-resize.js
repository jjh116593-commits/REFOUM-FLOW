// v1.9.9 resizable split workspace. Local display preference only; no clinical data.
const SPLIT_KEY='pt-board-split-v199';
let splitPercent=54,splitPointerId=null;
function clampSplitPercent(value){return Math.max(35,Math.min(70,Math.round(Number(value)*10)/10));}
function loadSplitPercent(){try{const saved=Number(deviceStorage.getItem(SPLIT_KEY));if(Number.isFinite(saved)&&saved>=35&&saved<=70)splitPercent=saved;}catch{}applySplitPercent();}
function applySplitPercent(){const root=$('#boardArea'),h=$('#splitResizeHandle');if(!root)return;root.style.setProperty('--split-left-percent',splitPercent+'%');if(h)h.setAttribute('aria-valuenow',String(Math.round(splitPercent)));}
function setSplitPercent(value,persist=false){splitPercent=clampSplitPercent(value);applySplitPercent();updateSplitBoardSizing();scheduleFitLines();if(persist)try{deviceStorage.setItem(SPLIT_KEY,String(splitPercent));}catch{}}
function resetSplitLayout(){setSplitPercent(54,true);document.querySelectorAll('#sidePanelList>.box').forEach(el=>el.style.removeProperty('height'));$('#waitingDock')?.style.removeProperty('height');toast('좌우 패널 너비 및 세로 영역 높이를 기본값으로 복구했습니다.');}
function wireSplitResize(){
 const handle=$('#splitResizeHandle');if(!handle)return;loadSplitPercent();
 handle.addEventListener('pointerdown',e=>{if(e.button!==0||!$('#boardArea')?.classList.contains('split-workspace'))return;splitPointerId=e.pointerId;handle.setPointerCapture(splitPointerId);handle.classList.add('resizing');document.body.classList.add('workboard-resizing');e.preventDefault();});
 handle.addEventListener('pointermove',e=>{if(e.pointerId!==splitPointerId)return;const box=$('#boardArea').getBoundingClientRect(),pixel=e.clientX-box.left;setSplitPercent(pixel/box.width*100,false);});
 const finish=e=>{if(e.pointerId!==splitPointerId)return;splitPointerId=null;handle.classList.remove('resizing');document.body.classList.remove('workboard-resizing');try{handle.releasePointerCapture(e.pointerId);}catch{}setSplitPercent(splitPercent,true);};
 handle.addEventListener('pointerup',finish);handle.addEventListener('pointercancel',finish);
 handle.addEventListener('keydown',e=>{if(!['ArrowLeft','ArrowRight','Home','End'].includes(e.key))return;e.preventDefault();if(e.key==='Home'||e.key==='End')setSplitPercent(e.key==='Home'?35:70,true);else setSplitPercent(splitPercent+(e.key==='ArrowLeft'?-2:2),true);});
 handle.addEventListener('dblclick',resetSplitLayout);
}
