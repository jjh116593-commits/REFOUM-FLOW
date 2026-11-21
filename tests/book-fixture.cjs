'use strict';
const C=require('../src/core.js');
function fixture(now=Date.now()){
 let s=C.createState(now),n=now-7200000;const run=(c,dt=0)=>s=C.reduce(s,c,n+dt,'가상 담당자');s.settings.clinicName='가상 케어병원';
 function admit(b,chart,name,note,items){run({type:'ADMIT',bedId:'bed-'+b,chart,name,body:'우측 어깨',note,therapies:items},b*1000);return s.beds[b-1].visitId;}
 function finish(v){for(const t of s.sessions.filter(x=>x.visitId===v)){if(C.trackingMode(t)==='check')run({type:'MARK_PERFORMED',sessionId:t.id,visitId:v},1900000);else run({type:'START',sessionId:t.id},60000);}run({type:'TICK'},1960000);for(const a of s.alerts.filter(x=>x.visitId===v&&!x.ackAt))run({type:'ACK',alertId:a.id},1961000);}
 const standard=[{therapyId:'heat',seconds:1200},{therapyId:'laser'},{therapyId:'deep'},{therapyId:'ion'}];
 const v1=admit(1,'000001','가상하나','입실 메모: 이전 방문의 주의사항을 자세히 확인했습니다.',[...standard,{therapyId:'manual'},{therapyId:'shockwave',serviceDetails:{feeWon:50000,shots:1500}}]);finish(v1);run({type:'SET_RECORD_NOTE',visitId:v1,note:'다음 방문 시 부위 재확인'},1962000);run({type:'DISCHARGE',bedId:'bed-1',visitId:v1},1963000);
 const v2=admit(2,'000002','가상둘','',standard);finish(v2);run({type:'SET_VISIT_FREE',visitId:v2,patientId:s.visits.find(x=>x.id===v2).patientId,isFree:true,reason:'가상 시험: 원장님 처방 확인'},1964000);run({type:'DISCHARGE',bedId:'bed-2',visitId:v2},1965000);
 const v3=admit(3,'000003','가상셋','일정에 따라 조기 퇴실',standard);for(const t of s.sessions.filter(x=>x.visitId===v3&&x.therapyId!=='ion')){if(C.trackingMode(t)==='check')run({type:'MARK_PERFORMED',sessionId:t.id,visitId:v3},1900000);else run({type:'START',sessionId:t.id},60000);}run({type:'TICK'},1960000);for(const a of s.alerts.filter(x=>x.visitId===v3&&!x.ackAt))run({type:'ACK',alertId:a.id},1961000);run({type:'DISCHARGE',bedId:'bed-3',visitId:v3,reason:'가상 미시행 사유: 환자 일정'},1970000);
 const v4=admit(4,'000004','가상넷','',[...standard,{therapyId:'spray',serviceDetails:{feeWon:20000,durationMinutes:3}}]);finish(v4);run({type:'DISCHARGE',bedId:'bed-4',visitId:v4},1971000);
 const v5=admit(5,'000005','가상다섯','',standard);finish(v5);run({type:'DISCHARGE',bedId:'bed-5',visitId:v5},1972000);
 // The last three beds stay active for the instruction screenshots.
 n=now-120000;
 for(let b=6;b<=8;b++){const v=admit(b,'00000'+b,['가상여섯','가상일곱','가상여덟'][b-6],'',b===6?[...standard,{therapyId:'manual'}]:standard);for(const t of s.sessions.filter(x=>x.visitId===v)){if(C.trackingMode(t)==='timer')run({type:'START',sessionId:t.id},b*1000);else if(t.therapyId==='laser')run({type:'MARK_PERFORMED',sessionId:t.id,visitId:v},b*1000+10);}}
 C.validate(s);return s;
}
module.exports={fixture};if(require.main===module)console.log(JSON.stringify(fixture()));
