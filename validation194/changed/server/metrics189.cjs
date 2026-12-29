'use strict';
// Process-local counters only. No request parameters, identities, bodies, or patient data.
const {AsyncLocalStorage}=require('node:async_hooks');
const span=new AsyncLocalStorage(), buckets=new Map(),slow=[];
const endpoints=new Map([
 ['/api/signal/action','response'],['/api/signal/team','team'],['/api/queue/respond-origin','response'],
 ['/api/clinical-receipt','reconcile'],['/api/clinical-status193','reconcile'],
 ['/api/command','work'],['/api/fix67/quick-action','work'],['/api/state','read'],['/api/fix67/quick-board','read'],
 ['/api/desk/chat-call','deskSend'],['/api/desk/patient-match','match'],['/api/desk/call-receipt','receipt'],
 ['/api/desk/register-waiting','register'],['/api/calls/received','device'],['/api/calls/pending','pending'],
 ['/api/signal/sync','sync'],['/api/queue/respond','response'],['/api/queue/respond-origin','response'],
 ['/api/queue/call','call'],['/api/desk/announce','call'],['/api/admission186','admission']
]);
const keys=new Set(['callWait','reduce','changes','reconcile','team','deskSend','match','receipt','register','device','pending','sync','response','masked','work','read','admission','call','wait','write','prepare','backup','delivery','failed']);
const start=()=>performance.now();
const kstDay=at=>Math.floor((at+32400000)/86400000);
function phase(key,ms){
 if(!keys.has(key)||!Number.isFinite(ms)||ms<0)return;
 const at=Date.now(),k=Math.floor(at/60000);
 if(!buckets.has(k)){
  for(const j of buckets.keys())if(k-j>1440||j>k)buckets.delete(j);
  buckets.set(k,{});
 }
 const b=buckets.get(k),m=b[key]??={n:0,sum:0,max:0,slow:0};
 const value=Math.round(ms*10)/10;
 m.n++;m.sum+=value;m.last=value;m.max=Math.max(m.max,value);m.slow+=Number(value>=500);
 const item=span.getStore();if(item&&['wait','write','prepare','changes','reduce'].includes(key))item[key]=(item[key]||0)+value;
}
function report(at=Date.now()){
 return [15,60,'today'].map(period=>{
  const stats={};
  for(const [minute,bucket] of buckets){
   if(period==='today'?kstDay(minute*60000)!==kstDay(at):minute<Math.floor(at/60000)-period+1)continue;
   for(const [key,m] of Object.entries(bucket)){
    const x=stats[key]??={n:0,sum:0,max:0,slow:0};
    x.n+=m.n;x.sum+=m.sum;x.max=Math.max(x.max,m.max);x.last=m.last;x.slow+=m.slow;
   }
  }
  for(const x of Object.values(stats)){x.avg=Math.round(10*x.sum/x.n)/10;delete x.sum}
  return {period,stats};
 });
}
function run(handler,backupActive=()=>false){
 return (req,res)=>{
  const tag=endpoints.get((req.url||'').split('?')[0]);
  if(!tag)return handler(req,res);
  const t=start(),item={},duringBackup=!!backupActive();
  res.once('finish',()=>{
   const ms=start()-t;
   phase(res.statusCode>=400?'failed':tag,ms);
   if(ms>=500){
    slow.push({at:Date.now(),tag,ms:Math.round(ms),wait:Math.round(item.wait||0),prepare:Math.round(item.prepare||0),write:Math.round(item.write||0),reduce:Math.round(item.reduce||0),changes:Math.round(item.changes||0),backupObserved:duringBackup||!!backupActive(),status:res.statusCode});
    if(slow.length>48)slow.shift()
   }
  });
  return span.run(item,()=>handler(req,res));
 };
}
function serverTiming(res){
 const m=span.getStore();if(!m||res.headersSent)return;
 const header=Object.entries(m).map(([k,t])=>'rf-'+k+';dur='+t.toFixed(1)).join(', ');
 if(header)res.setHeader('Server-Timing',header);
}
module.exports={phase,report,run,serverTiming,recent:()=>slow.filter(x=>Date.now()-x.at<86400000).map(x=>({...x}))};
