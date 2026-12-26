'use strict';

// The local board is JSON data. Compare every enumerable own property, including
// nested changes to old visits. Never infer changed fields from command names.
function same(a,b){
 if(a===b)return true;
 if(!a||!b||typeof a!=='object'||typeof b!=='object'||Array.isArray(a)!==Array.isArray(b))return false;
 if(Array.isArray(a)&&a.length!==b.length)return false;
 const keys=Object.keys(a);
 if(keys.length!==Object.keys(b).length)return false;
 for(const k of keys)if(!Object.hasOwn(b,k)||!same(a[k],b[k]))return false;
 return true;
}
const blocked=new Set(['__proto__','prototype','constructor','signalLiveChat','replyOperations']);
// Keep only top-level field names and changed positions in memory. Actual
// values always come from the target revision's public (redacted) projection.
// An untracked commit is a barrier. Reconnects and gaps use /api/state.
function difference(a,b){
 const edits=new Map();
 let count=0;
 for(const k of new Set([...Object.keys(a),...Object.keys(b)])){
  if(blocked.has(k)||!/^[a-zA-Z][a-zA-Z0-9_]{0,95}$/.test(k))return;
  const x=a[k],y=b[k];
  if(!Array.isArray(x)||!Array.isArray(y)){
   if(!same(x,y))edits.set(k,null);
   continue;
  }
  // The bounded idempotency log usually advances one row at a time.
  const start=k==='requests'&&x.length===4096&&y.length===4096&&x[1]?.id&&x[1].id===y[0]?.id?1:0;
  const at=[];
  for(let i=0;i<y.length;i++){
   if(i+start>=x.length||!same(x[i+start],y[i])){
    if(++count>256)return;
    at.push(i);
   }
  }
  if(at.length||start||x.length!==y.length)edits.set(k,{from:x.length,to:y.length,start,at});
 }
 return edits;
}
function journal(boot,project,clock=Date.now){
 const history=new Map(),prefix=boot+'-';
 let head=-1,cache=null;
 function commit(next,prev,op){
  if(op!=='RESTORE'&&next?.revision===prev?.revision)return;
  cache=null;
  try{
   if(!next||!prev||op==='RESTORE'||next.revision!==prev.revision+1){history.clear();return}
   if(head!==prev.revision)history.clear();
   head=next.revision;
   const edits=difference(project(prev),project(next));
   if(!edits){history.clear();return}
   history.set(head,{at:clock(),edits});
   while(history.size>64)history.delete(history.keys().next().value);
  }catch{history.clear()}
 }
 function read(stamp,board){
  if(typeof stamp!=='string'||!stamp.startsWith(prefix))return;
  const from=Number(stamp.slice(prefix.length)),to=board.revision;
  if(!Number.isSafeInteger(from)||from<0||stamp!==prefix+from||to<=from||to-from>64||to!==head)return;
  const now=clock();
  try{
   if(!history.has(from+1)||now-history.get(from+1).at>120000)return;
   // Cache position metadata only so simultaneous clients can reuse a merge.
   let changes=cache?.from===from?cache.changes:null;
   if(!changes){
    changes=new Map();
    for(let i=from+1;i<=to;i++){
     const entry=history.get(i);
     if(!entry||now-entry.at>120000||entry.at>now)return;
     for(const [k,patch] of entry.edits){
      const old=changes.get(k);
      if(!patch||old===null){changes.set(k,null);continue}
      if(old&&old.to!==patch.from)return;
      const start=(old?.start||0)+patch.start;
      const at=new Set(patch.at);
      if(old)for(const idx of old.at){
       const pos=idx-patch.start;
       if(pos>=0&&pos<patch.to)at.add(pos);
      }
      if(at.size>512||start>(old?.from??patch.from))return;
      changes.set(k,{from:old?.from??patch.from,to:patch.to,start,at});
     }
    }
    cache={from,changes};
   }
   const set=Object.create(null),remove=[],rows=Object.create(null);
   let count=0;
   for(const [k,patch] of changes){
    if(!Object.hasOwn(board,k)||board[k]===undefined)remove.push(k);
    else if(!patch)set[k]=board[k];
    else{
     if(!Array.isArray(board[k])||board[k].length!==patch.to||(count+=patch.at.size)>512)return;
     rows[k]=[patch.from,patch.start,patch.to,Array.from(patch.at,i=>[i,board[k][i]])];
    }
   }
   if(set.revision!==to)return;
   return {v:189,base:stamp,set,remove,rows};
  }catch{return}
 }
 return {commit,read};
}
module.exports={journal};
