'use strict';
const C=require('../src/core.js');
// Route selection is not a data-access permission. Authentication and clinic
// membership are checked by the caller for every API request and delivery.
function pushRouting(state,user,request={}) {
 const scope=request?.scope??'all';
 if(!['all','mine'].includes(scope))throw new Error('알림 수신 범위를 확인하세요.');
 const staff=(state.staff||[]).find(x=>x.active&&x.userId===user.id);
 if(scope==='mine'&&!staff)throw new Error('개인 푸시를 받으려면 관리자에게 로그인 계정과 담당자 연결을 요청하세요.');
 return {scope,staffId:scope==='mine'?staff.id:null,includeUnassigned:request?.includeUnassigned!==false};
}
function pushAllowed(state,alert,user,subscription) {
 if(!alert||alert.ackAt)return false;
 const r=subscription.routing;
 // Legacy registrations are whole-board receivers until explicitly changed.
 if(!r)return true;
 if(r.scope==='all')return true;
 if(r.scope!=='mine')return false;
 const staff=(state.staff||[]).find(x=>x.id===r.staffId&&x.active&&x.userId===user.id);
 if(!staff)return false; // Never fall back to whole-board push on stale identity.
 const assigned=C.alertStaffId(state,alert);
 return assigned===staff.id||(!assigned&&r.includeUnassigned!==false);
}
function eventsForCommit(previous,next,command) {
 const old=new Map(previous.alerts.map(a=>[a.id,a]));
 return next.alerts.filter(a=>!a.ackAt&&(!old.has(a.id)||C.alertStaffId(previous,old.get(a.id))!==C.alertStaffId(next,a)))
 .map(a=>({eventId:a.id,bedNumber:a.bedNumber,therapy:a.therapy,at:a.at}));
}
module.exports={pushRouting,pushAllowed,eventsForCommit};
