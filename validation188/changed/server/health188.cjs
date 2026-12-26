'use strict';
const os=require('node:os');
const {totals188}=require('./pc180.cjs');

function counters(){
 let idle=0,total=0;
 for(const cpu of os.cpus()){
  idle+=cpu.times.idle;
  for(const t of Object.values(cpu.times))total+=t;
 }
 return {idle,total};
}
// Keep IO for health checks out of command serialization and SSE delivery.
function start({store,worker,depth,channels,maintenance}){
 let prev=counters(),lastAt=Date.now(),cpu=null,pc=null,checkedAt=0,autoAt=0,job=null;
 async function sample(auto){
  if(job){await job;if(auto)autoAt=checkedAt;return}
  job=(async()=>{
   try{pc=await totals188(store)}catch{pc=null}
   const now=Date.now();
   if(now-lastAt>=800){
    const snap=counters(),diff=snap.total-prev.total;
    if(diff>0)cpu=Math.round(Math.max(0,Math.min(1,1-(snap.idle-prev.idle)/diff))*100);
    prev=snap;lastAt=now;
   }
   checkedAt=now;
   if(auto)autoAt=now;
  })().finally(()=>{job=null});
  return job;
 }
 const check=()=>void sample(true).catch(()=>{checkedAt=0});
 setTimeout(check,1200).unref();
 setInterval(check,60000).unref();
 return {async report(manual){
  if(!checkedAt||manual&&Date.now()-checkedAt>900)await sample(false);
  const now=Date.now(),active=channels(),seen=worker();
  return {checkedAt,autoAt,at:now,cpu,ram:Math.round((1-os.freemem()/os.totalmem())*100),pc,
   workerOK:!!seen&&now-seen<30000,maintenance:!!maintenance.active,
   updated:store.state?.updatedAt||null,backup:store.lastBackupAt||null,backupError:!!store.lastBackupError,
   therapy:active.includes('therapy'),frontdesk:active.includes('frontdesk'),processing:depth()};
 }};
}
module.exports={start};

