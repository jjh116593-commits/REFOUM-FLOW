/* Pure, deterministic presentation rules. Persist only order, not mouse pixels. */
(function(root){'use strict';
const TEXT_DEFAULTS={bed:20,patient:24,chart:16,body:16};
function textSizes(p={}){return Object.fromEntries(Object.entries(TEXT_DEFAULTS).map(([k,v])=>[k,[14,16,18,20,22,24,28,32].includes(Number(p?.[k]))?Number(p[k]):v]));}
const SCALES=[1,1.15,1.3,1.5,1.75,2];
function panelSizes(p={}){return {title:[16,18,20,22,24,28].includes(Number(p?.title))?Number(p.title):20,body:[12,14,16,18,20,22,24].includes(Number(p?.body))?Number(p.body):16};}
const DAILY_PATIENT_LABELS=Object.freeze({total:'총 물리치료',manual:'도수',shockwave:'체외충격파',spray:'신장분사'});
function dailyPatientCounts(value){
 const keys=Object.keys(DAILY_PATIENT_LABELS);
 return Array.isArray(value)?keys.filter(key=>value.includes(key)):['total'];
}
function normalize(p={}){
 const scale=Number(p?.fontScale);
 return {dailyPatientCounts:dailyPatientCounts(p?.dailyPatientCounts),dailyPatientBasis:p?.dailyPatientBasis==='performed'?'performed':'registered',bedStripSort:['running','bed','occupied'].includes(p?.bedStripSort)?p.bedStripSort:'running',bedStripRows:Number(p?.bedStripRows)===2?2:1,bedSummary:['current','remaining','both','off'].includes(p?.bedSummary)?p.bedSummary:'both',bedSummaryCollapse:p?.bedSummaryCollapse!==false,panelSizes:panelSizes(p?.panelSizes),textSizes:textSizes(p?.textSizes),layout:p?.layout==='room'?'room':'grid',columns:['auto','1','2','3','4','5','6'].includes(String(p?.columns))?String(p.columns):'2',fontScale:SCALES.includes(scale)?scale:1,therapyView:p?.therapyView==='compact'?'compact':'full',treatmentLayout:p?.treatmentLayout==='responsive'?'responsive':'two',displayVersion:3};
}
function migrate(p={}){const next=normalize(p);if(p?.displayVersion!==3){next.columns='2';next.layout='grid';next.therapyView='full';};return next;}
function orderBeds(beds){return [...beds].sort((a,b)=>(a.y||0)-(b.y||0)||(a.x||0)-(b.x||0)||a.number-b.number);}
function swap(order,id,index){const ids=[...order];const old=ids.indexOf(id);if(old<0||!Number.isInteger(index)||index<0||index>=ids.length)return ids;[ids[old],ids[index]]=[ids[index],ids[old]];return ids;}
function move(order,id,index){const ids=[...order];const old=ids.indexOf(id);if(old<0||!Number.isInteger(index)||index<0||index>=ids.length)return ids;ids.splice(old,1);ids.splice(index,0,id);return ids;}
function columns(width,choice,scale=1){return choice==='auto'?Math.max(1,Math.min(6,Math.floor((width+14)/(280*scale+14)))):Math.max(1,Math.min(6,Number(choice)||1));}
function nearest(rects,x,y){let index=-1,best=Infinity;rects.forEach((r,i)=>{const cx=r.left+r.width/2,cy=r.top+r.height/2,dx=x-cx,dy=y-cy,d=dx*dx+dy*dy;if(d<best){best=d;index=i;}});return index;}
function fittedColumns(width,choice,scale=1){
 const requested=columns(width,choice,scale);
 const minimum=220*Math.max(1,Number(scale)||1);
 return Math.max(1,Math.min(requested,Math.floor((width+12)/(minimum+12))));
}
const api={DAILY_PATIENT_LABELS,dailyPatientCounts,fittedColumns,panelSizes,TEXT_DEFAULTS,textSizes,SCALES,normalize,migrate,orderBeds,move,swap,columns,nearest};if(typeof module!=='undefined'&&module.exports)module.exports=api;else root.PTPresentation=api;
})(typeof window!=='undefined'?window:globalThis);
