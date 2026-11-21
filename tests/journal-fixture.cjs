'use strict';
const C=require('../src/core.js');
const at=(d,t)=>Date.parse(d+'T'+t+':00+09:00');
function fixture(){
 let s=C.createState(at('2026-08-03','08:00'));const cmd=(c,time)=>s=C.reduce(s,c,time,'fixture');
 function admit(b,chart,name,time,items=[],note=''){cmd({type:'ADMIT',bedId:'bed-'+b,chart,name,note,body:'가상 시험 부위',therapies:items.map(x=>({therapyId:x,seconds:60,trackingMode:'timer'}))},time);return s.beds[b-1].visitId;}
 function complete(v,start,end,ack=true){for(const t of s.sessions.filter(t=>t.visitId===v))cmd({type:'START',sessionId:t.id},start);cmd({type:'TICK'},end);if(ack)for(const a of s.alerts.filter(a=>a.visitId===v))cmd({type:'ACK',alertId:a.id},end);}
 const v1=admit(1,'000123','홍가상',at('2026-08-03','08:50'),['heat','laser','deep','ion'],'가상 예시');complete(v1,at('2026-08-03','09:00'),at('2026-08-03','09:20'));cmd({type:'DISCHARGE',bedId:'bed-1'},at('2026-08-03','09:35'));
 const v2=admit(2,'000124','김가상',at('2026-08-03','09:26'),['heat','laser','deep','ion']);for(const t of s.sessions.filter(t=>t.visitId===v2&&t.therapyId!=='ion'))cmd({type:'START',sessionId:t.id},at('2026-08-03','09:30'));cmd({type:'TICK'},at('2026-08-03','09:45'));for(const a of s.alerts.filter(a=>a.visitId===v2))cmd({type:'ACK',alertId:a.id},at('2026-08-03','09:46'));cmd({type:'DISCHARGE',bedId:'bed-2',reason:'가상 미시행 사유'},at('2026-08-03','10:06'));
 admit(3,'000125','이가상',at('2026-08-03','10:32'),[],'FREE');cmd({type:'DISCHARGE',bedId:'bed-3'},at('2026-08-03','11:09'));
 const v4=admit(4,'000126','정가상',at('2026-08-03','11:06'),['heat','laser']);complete(v4,at('2026-08-03','11:08'),at('2026-08-03','11:09'),false);
 const v5=admit(5,'000127','박가상',at('2026-08-04','09:00'),['paraffin']);complete(v5,at('2026-08-04','09:01'),at('2026-08-04','09:05'));cmd({type:'DISCHARGE',bedId:'bed-5'},at('2026-08-04','09:12'));
 C.validate(s);return s;
}
module.exports={fixture,at};
