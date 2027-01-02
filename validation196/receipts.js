// An OS lock can resolve after the original device receipt was sent. Report
// playback separately once, only for the same active, unmasked desk stream.
function audioReceipt196(row,stream){
 if(!stream||stream!==cfg?.stream||!online()||masked()||!desk())return;
 const id=row.queueId,k=id+':'+at(row),r=find(id);
 if(!r||r.status!=='sent'||at(r)!==at(row)||!r.receivedAt||r.audioAt||pending.has(k))return;
 if(!played189.has('call'+at(row)+'-'+id)||stream.tones196.has(k))return;
 stream.tones196.add(k);
 if(stream.tones196.size>300)stream.tones196.delete(stream.tones196.values().next().value);
 void send('received',id,{calledAt:at(row),toneStarted:true}).catch(()=>{});
}
