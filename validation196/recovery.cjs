'use strict';
module.exports=({patch,local,read,write,recovery,css})=>{
 const edit=(from,to)=>patch(recovery,from,to);
 const current=read(recovery);
 edit(current.slice(current.indexOf('async function resume193('),current.indexOf('const invalid=')),local('recovery.js')+'\n');
 edit('function clear(){window.RFSpeed189','function clear(){clear196();window.RFSpeed189');
 edit('valid,bed,queue,slow,actor193,id193','valid,bed,queue,slow,actor193,id193,comparison');
 edit('late=true;pending(true,bed);','late=true;checking196.add(token);paint196();pending(true,bed);');
 edit('  uncertain=!!(e.uncertain188','  if(e.status===409&&!e.fieldConflict&&!e.uncertain188)void conflict196(comparison,read,valid).catch(()=>{});\n  uncertain=!!(e.uncertain188');
 edit('  if(!uncertain)track193(actor193,id193,false);',`  if(!uncertain)track193(actor193,id193,false);
  else if(valid()&&reader196?.actor===actor193)wake196();
  if(checking196.delete(token))paint196();`);
 edit('window.RFRecovery188={send,resume193,','window.RFRecovery188={send,resume193,connection196,compare196,');
 for(const file of ['src/app.js','public/index.html','public/training-board.html']){
  patch(file,'bed:bed188,queue:command.queueId,actor193:',"comparison:window.RFRecovery188.compare196?.(state,bed188,command.sessionId,command.type),bed:bed188,queue:command.queueId,actor193:");
  patch(file,"channel191.addEventListener('open',()=>{if(eventSource===channel191)window.dispatchEvent(new Event('dock-reconnect191'))});",`channel191.addEventListener('open',()=>{
  if(eventSource!==channel191)return;
  window.RFRecovery188?.connection196?.(true);
  window.dispatchEvent(new Event('dock-reconnect191'));
 });
 channel191.addEventListener('error',()=>{if(eventSource===channel191&&currentUser)window.RFRecovery188?.connection196?.(false)});`);
 }
 const quick='public/fix67/quick.js';
 patch(quick,'recovery188.send({bed:row.id,queue:data.queueId,','recovery188.send({comparison:recovery188.compare196?.(board,row.id,data.sessionId,op),bed:row.id,queue:data.queueId,');
 patch(quick,"    $('.connection').dataset.up='true';","    recovery188?.connection196?.(true,'quick');\n    $('.connection').dataset.up='true';");
 patch(quick,"        $('.connection').dataset.up='false';","        recovery188?.connection196?.(false,'quick');\n        $('.connection').dataset.up='false';");
 const speed='public/sage/speed189.js';
 patch(speed,'const labels={callWait:',"const labels={staff196:'직원 직접 확인',reply196:'입실 답신',callWait:");
 patch(speed,'  if(op?.stats){',`  if(r.resources196?.samples?.length){
   const x=r.resources196;
   data.append(el('p','','최근 '+x.samples.length+'회 · 1분 간격 · 최대 RSS '+x.peakRSS+' MiB · 최대 힙 '+x.peakHeap+' MiB'));
  }
  if(op?.stats){`);
 patch(speed,'live195:r.live195,delays:slow','live195:r.live195,resources196:r.resources196,delays:slow');
 write(css,read(css)+`
.rf186history .r186event>small{display:block;margin-top:3px;line-height:1.45;overflow-wrap:anywhere}
.rf186history .r186prefs label{display:flex;align-items:center;gap:7px;flex-wrap:wrap;min-width:0}
.rf186history .r186prefs select{font:inherit;color:inherit;max-width:100%;background:inherit;padding:4px 8px;border:1px solid currentColor;border-radius:8px}
.rf196status{position:fixed;inset:6px auto auto 50%;transform:translateX(-50%);max-width:calc(100vw - 24px);z-index:2147482980;pointer-events:none;box-sizing:border-box;background:var(--rf-title,#365647);color:white;border-radius:8px;padding:5px 12px;box-shadow:0 2px 8px #1233;font:600 13px/1.35 var(--rf-ui-ko,sans-serif);white-space:normal}
`);
};
