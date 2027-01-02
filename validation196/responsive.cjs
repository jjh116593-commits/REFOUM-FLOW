'use strict';
// Preserve the same job order and transaction boundaries. Give the socket a
// turn after a completed call before starting the next queued CPU-heavy job.
module.exports=({patch})=>{
 const p='server/priority191.cjs',h='server/history191.cjs';
 const task="    try{job.resolve(await job.fn())}catch(e){job.reject(e)}";
 patch(p,task,task+`
    if(q.length&&(job.kind==='call'||job.kind?.kind==='request'))await new Promise(resolve=>setImmediate(resolve));`);
 // Admission transitions change the queue and audit only. On a committed
 // split snapshot, reuse only the deeply frozen rows from the history module.
 // Clone every array and every mutable object; never edit the retained board.
 patch(h,'function bedRows(s){',`function admissionDraft196(s){
 if(!committed196.has(s)||s.visits.length<128)return draft(s);
 const next=C.copy({...s,visits:null,patients:null,sessions:null});
 for(const key of ['visits','patients','sessions']){
  const rows=next[key]=s[key].slice();
  for(let i=0;i<rows.length;i++)if(!frozen.has(rows[i]))rows[i]=C.copy(rows[i]);
 }
 return next;
}
function bedRows(s){`);
 patch(h,'committed196:markCommitted,bedRows','committed196:markCommitted,admissionDraft196,bedRows');
 patch('server/admission186.cjs',"const next=require('./history191.cjs').draft(s)","const next=require('./history191.cjs').admissionDraft196(s)");
};
