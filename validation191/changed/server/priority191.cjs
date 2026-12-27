'use strict';
const {AsyncResource}=require('node:async_hooks');
// A call may pass independent queued timer/check edits, never a running
// commit, another call, a bed assignment, a restore or a maintenance fence.
function scheduler(){
 const q=[];let active=false,burst=0;
 async function drain(){
  if(active)return;
  active=true;
  try{
   while(q.length){
    const cut=q.findIndex(t=>t.kind!=='timer');
    const fast=cut>0&&q[cut].kind==='call'&&burst<2&&performance.now()-q[0].at<350;
    const [job]=q.splice(fast?cut:0,1);
    burst=fast?burst+1:0;
    try{job.resolve(await job.fn())}catch(e){job.reject(e)}
   }
  }finally{active=false}
 }
 return (fn,kind='barrier')=>new Promise((resolve,reject)=>{
  q.push({fn:AsyncResource.bind(fn),kind,resolve,reject,at:performance.now()});
  if(!active)queueMicrotask(drain);
 });
}
module.exports={scheduler};
