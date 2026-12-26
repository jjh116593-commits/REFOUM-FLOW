(function(root){
 'use strict';
 const metadata=new WeakMap(),unsafe=new Set(['__proto__','prototype','constructor','signalLiveChat','replyOperations']);
 const object=o=>o&&typeof o==='object'&&!Array.isArray(o);
 const valid=n=>Number.isSafeInteger(n)&&n>=0;
 // Copy on write only. Never expose an in-progress patch to the UI.
 function resolve(base,stamp,response){
  try{
   const d=response?.delta189;
   if(!object(base)||!valid(base.revision)||!d||d.v!==189||typeof stamp!=='string'||d.base!==stamp||
      !object(d.set)||!object(d.rows)||!Array.isArray(d.remove))return;
   const prefix=stamp.slice(0,stamp.lastIndexOf('-')+1),revision=d.set.revision;
   if(!prefix||stamp!==prefix+base.revision||!valid(revision)||revision<=base.revision||
      revision-base.revision>64||response.stamp!==prefix+revision)return;
   const names=[...Object.keys(d.set),...d.remove,...Object.keys(d.rows)];
   if(new Set(names).size!==names.length||names.some(k=>typeof k!=='string'||unsafe.has(k)||!/^[a-zA-Z][a-zA-Z0-9_]{0,95}$/.test(k)))return;
   const next={...base,...d.set};
   for(const k of d.remove)delete next[k];
   for(const [key,patch] of Object.entries(d.rows)){
    if(!Array.isArray(patch)||patch.length!==4)return;
    const [from,start,to,entries]=patch,orig=base[key];
    if(!Array.isArray(orig)||orig.length!==from||!valid(start)||start>from||
       !valid(to)||!Array.isArray(entries)||entries.length>512||to>from-start+entries.length)return;
    const target=orig.slice(start,start+to),seen=new Set(),copied=target.length;
    for(const entry of entries){
     if(!Array.isArray(entry)||entry.length!==2)return;
     const [index,value]=entry;
     if(!valid(index)||index>=to||seen.has(index))return;
     target[index]=value;seen.add(index);
    }
    for(let i=copied;i<to;i++)if(!seen.has(i))return;
    if(target.length!==to)return;
    next[key]=target;
   }
   metadata.set(next,{before:typeof WeakRef==='function'?new WeakRef(base):null,names});
   return next;
  }catch{return}
 }
 function changes(next,current){
  const meta=metadata.get(next);
  return meta&&(arguments.length<2||meta.before?.deref()===current)?meta.names.slice():null;
 }
 const api=Object.freeze({resolve,changes});
 if(typeof module!=='undefined'&&module.exports)module.exports=api;
 else root.RFDelta189=api;
})(globalThis);
