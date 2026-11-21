"use strict";
const FLOW=require('../src/flow-v1933.js');
function board(state,at=Date.now()){
 return {beds:state.beds.map(b=>{const p=state.patients.find(p=>p.id===b.patientId),v=state.visits.find(v=>v.id===b.visitId);return {id:b.id,label:b.label||b.name||b.number+'번 베드',station:b.areaId==='manual'?'manual':'therapy',visitId:b.visitId||'',readiness:b.readiness||'ready',name:p?.name||'',staffName:v?.staffName||'',canAdjustTime:!!b.visitId&&state.sessions.some(t=>t.visitId===b.visitId&&t.trackingMode!=='check'&&['ready','running','paused'].includes(t.status)&&!['manual','spray'].includes(t.serviceDetails?.kind)),finish:b.visitId?FLOW.treatmentFinish(state.sessions.filter(t=>t.visitId===b.visitId),at):null,away:v?.away?{reason:v.away.reason,since:v.away.since}:null,therapies:state.sessions.filter(t=>b.visitId&&t.visitId===b.visitId&&!['removed','cancelled'].includes(t.status)).map(t=>({id:t.id,label:t.label,plannedSec:t.plannedSec||0,mode:t.trackingMode||'timer',status:t.status,deadlineAt:t.deadlineAt||0,remainingMs:t.remainingMs||0}))};}),serverAt:at};
}
module.exports={board};
