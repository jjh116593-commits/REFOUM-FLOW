'use strict';
const {AsyncResource}=require('node:async_hooks');
// Never jump a running commit, a call or a maintenance/restore fence.
// A bed assignment is a fence unless both queue and bed are distinct
// and the assignment opted into the committed-revision recheck.
function classify(c,quick,merge){
 if(!merge)return 'barrier';
 const type=c?.type,op=quick?.op;
 if(['START','START_ALL','PAUSE','RESUME','STOP','MARK_PERFORMED'].includes(type)||['start','pause','resume','stop','end','check'].includes(op))return 'timer';
 const assignment=type==='ADMIT'?c:op==='assign'?quick:null;
 if(assignment?.queueId&&assignment.bedId&&!assignment.appointmentId)
  return {kind:'assign',queue:assignment.queueId,bed:assignment.bedId};
 return 'barrier';
}
function generalAnnouncement(b){
 return b?.callKind==='general'&&['직원 안내','대기 환자','안내'].includes(b.name);
}
// The revision journal rejects gaps, including an atomic two-command
// registration + call or response + announcement. Keep such operations
// behind earlier clinical writes. A supplied queueId must match an existing
// waiting row in call-registration.prepare or the request will be rejected.
function callOrder(route,b){
 if(route==='/api/signal/action')return b?.status==='none'?'call':'barrier';
 if(route==='/api/signal/team'){
  if(b?.op==='respond'||b?.op==='dispatch'&&b.mode==='call')return 'call';
  return 'barrier';
 }
 if(route==='/api/desk/chat-call'&&b?.fix67Quick!==true)return 'call';
 if(route==='/api/desk/announce'&&generalAnnouncement(b))return 'call';
 return b?.queueId&&['/api/desk/announce','/api/desk/chat-call','/api/desk/register-waiting'].includes(route)?'call':'barrier';
}
function index191(q){
 let i=0;
 while(i<q.length&&(q[i].kind==='timer'||q[i].kind?.kind==='assign'))i++;
 const call=q[i]?.kind;
 if(!i||!(call==='call'||call?.kind==='request'))return 0;
 for(let n=0;n<i;n++){
  const job=q[n].kind;
  if(job==='timer')continue;
  if(!call.queue||call.queue===job.queue||call.bed===job.bed)return 0;
 }
 return i;
}
function scheduler(clock=()=>performance.now()){
 const q=[];let active=false,burst=0;
 async function drain(){
  if(active)return;
  active=true;
  try{
   while(q.length){
    const cut=index191(q);
    // After a long write, alternate one eligible call with one waiting
    // clinical job. Never cross a barrier or a dependent assignment.
    const limit=clock()-q[0].at<350?2:1;
    const fast=cut>0&&burst<limit;
    const [job]=q.splice(fast?cut:0,1);
    burst=fast?burst+1:0;
    try{job.resolve(await job.fn())}catch(e){job.reject(e)}
   }
  }finally{active=false}
 }
 return (fn,kind='barrier')=>new Promise((resolve,reject)=>{
  q.push({fn:AsyncResource.bind(fn),kind,resolve,reject,at:clock()});
  if(!active)queueMicrotask(drain);
 });
}
module.exports={scheduler,classify,callOrder,generalAnnouncement,index191};
