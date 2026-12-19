// Serialize updates from the event stream and HTTP responses. Always fetch after a missed signal.
export function createDuelChannel(request){
 let data=null,loading=false,again=false,pending=false,disposed=false,error='',down=false,seq=0;
 const subs=new Set();
 const emit=()=>{if(!disposed)for(const fn of subs)fn({data,pending,error,down});};
 async function pull(){
  if(disposed)return;
  if(loading||pending){again=true;return;}
  const order=++seq;
  loading=true;
  try{
   const next=await request(null);
   if(order===seq&&!disposed){
    if(down)error='';
    down=false;data=next;
    emit();
   }
  }catch(e){
   if(order===seq&&!disposed){
    if(e.status===401||e.status===403)data=null;
    down=true;error='연결을 확인하고 있습니다. 잠시 후 다시 시도하세요.';emit();
   }
  }finally{
   loading=false;
   if(again&&!pending){again=false;void pull();}
  }
 }
 // Queue only full preference snapshots. Moves, invitations, purchases and
 // messages must never be replayed when another request finishes.
 let deferred=null;
 async function send(command){
  if(disposed)return false;
  if(pending){
   if(command?.op!=='travel'||command.action!=='prefs')return false;
   return new Promise(resolve=>{
    deferred??={waiters:[]};
    deferred.command=command;deferred.waiters.push(resolve);
   });
  }
  ++seq;pending=true;error='';emit();
  let ok=false;
  try{
   const next=await request(command);
   if(!disposed){data=next;down=false;ok=true;}
  }catch(e){
   if(e.status===401||e.status===403)data=null;
   error=e.status?e.message:'서버 응답을 확인하지 못했습니다. 대국을 다시 확인하세요.';
   again=true;
  }finally{
   pending=false;
   const queued=deferred;deferred=null;
   if(queued){
    // Do not announce the superseded response as an idle channel.
    send(queued.command).then(done=>{for(const settle of queued.waiters)settle(done)});
   }else{
    emit();
    if(again){again=false;void pull();}
   }
  }
  return ok;
 }
 return {pull,send,get data(){return data;},subscribe(fn){subs.add(fn);fn({data,pending,error,down});return ()=>subs.delete(fn);},
  dispose(){disposed=true;subs.clear();},clear(){error='';emit();}};
}
