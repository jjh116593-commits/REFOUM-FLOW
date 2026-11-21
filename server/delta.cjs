'use strict';
// Deterministic value patches, including removals. Array deletions run back-to-front.
function diff(before,after,path=[],out=[]){
 if(JSON.stringify(before)===JSON.stringify(after))return out;
 if(before&&after&&typeof before==='object'&&typeof after==='object'&&Array.isArray(before)===Array.isArray(after)){
  if(Array.isArray(after)){
   for(let i=before.length-1;i>=after.length;i--)out.push({path:[...path,String(i)],remove:true});
   for(let i=0;i<after.length;i++)i<before.length?diff(before[i],after[i],[...path,String(i)],out):out.push({path:[...path,String(i)],value:after[i]});
  }else{
   for(const k of Object.keys(before))if(!Object.hasOwn(after,k))out.push({path:[...path,k],remove:true});
   for(const k of Object.keys(after))Object.hasOwn(before,k)?diff(before[k],after[k],[...path,k],out):out.push({path:[...path,k],value:after[k]});
  }
 }else out.push({path,value:after});
 return out;
}
function choose(before,after){const full={state:after};if(!before)return {action:'push',payload:full};const patch=diff(before,after),delta={baseRevision:before.revision,revision:after.revision,patch};return patch.length<=4000&&Buffer.byteLength(JSON.stringify(delta))<Buffer.byteLength(JSON.stringify(full))*.75?{action:'delta',payload:delta}:{action:'push',payload:full};}
module.exports={diff,choose};
