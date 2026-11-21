'use strict';
const C=require('../src/core.js');
function treatmentEvents(s,station,at=Date.now()){
 const events=[];
 for(const a of s.alerts||[]){if(a.ackAt)continue;const v=s.visits.find(v=>v.id===a.visitId);if(!v||v.dischargedAt)continue;const bed=C.alertBed(s,a);if(station!=='frontdesk'&&C.bedArea(bed)!==station)continue;events.push({type:'treatment-end',data:{id:'treatment:'+a.id,alertId:a.id,at:a.at,bedLabel:C.alertBedLabel(s,a),name:v.name||'',therapy:a.therapy,targetStation:station,estimated:false}});}
 for(const t of s.sessions||[]){if(t.trackingMode!=='check'||t.status!=='ready'||!Number.isFinite(t.estimatedEndAt)||t.estimatedEndAt>at)continue;const v=s.visits.find(v=>v.id===t.visitId&&!v.dischargedAt),bed=s.beds.find(b=>b.visitId===t.visitId);if(!v||!bed||station!=='frontdesk'&&C.bedArea(bed)!==station)continue;events.push({type:'treatment-end',data:{id:'estimate:'+t.id+':'+t.estimatedEndAt,at:t.estimatedEndAt,bedLabel:C.bedLabel(bed),name:v.name||'',therapy:t.label,targetStation:station,estimated:true}});}
 return events.sort((a,b)=>a.data.at-b.data.at).slice(0,200);
}
module.exports={treatmentEvents};
