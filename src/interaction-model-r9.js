(function(root){
 const actions=['work-board','queue','work-call','today-bookings','staff-chat','report','batch-queue','r9-settings'];
 function normalize(raw){const x=raw&&typeof raw==='object'?raw:{};return {version:2,bedNumberAction:x.bedNumberAction==='detail'?'detail':'transfer',drawer:x.drawer!==false,access:x.access==='off'?'off':'float',size:['small','normal','large'].includes(x.size)?x.size:'normal',labels:x.labels!==false,items:[...new Set((Array.isArray(x.items)?x.items:['work-board','queue','work-call','today-bookings']).filter(id=>actions.includes(id)&&id!=='r9-settings'))].slice(0,6)};}
 function current(old,next){return next&&(!old||Number(next.revision)>=Number(old.revision));}
 const api={actions,normalize,current};if(typeof module==='object'&&module.exports)module.exports=api;else root.PTInteraction9=api;
})(typeof window==='object'?window:globalThis);
