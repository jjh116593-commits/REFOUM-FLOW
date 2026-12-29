'use strict';
// Extra lookup window for previously committed requests. Never changes
// schema v4 or sends the older identifiers with each workstation snapshot.
const fs=require('node:fs/promises'),path=require('node:path');
const {seal,unseal}=require('./local-auth.cjs'),{atomicWrite}=require('./durable-io.cjs');
const period=86400000;
class Confirmations{
 rows=new Map();
 async open(store){
  if(!store.secure)return;
  this.path=path.join(store.dir,'recent-requests193.enc');this.key=store.key;
  try{
   const stat=await fs.stat(this.path);
   if(!stat.isFile()||stat.size>16*1024*1024)throw Error('size');
   const data=unseal(JSON.parse(await fs.readFile(this.path,'utf8')),this.key);
   if(data.format!==193||!Array.isArray(data.rows)||data.rows.length>16384)throw Error('format');
   // A different timeline (restored older backup) may share the same key.
   const anchor=store.state.requests?.find(r=>r.id===data.anchor.id);
   if(!anchor||anchor.revision!==data.anchor.revision||anchor.at!==data.anchor.at)return;
   for(const r of data.rows)if(this.valid(r))this.rows.set(r.id,r);
  }catch(e){
   if(e.code!=='ENOENT')this.blocked=this.error=true;
  }
 }
 valid(r){return r&&Number.isSafeInteger(r.at)&&r.at<=Date.now()+5000&&Date.now()-r.at<period}
 get(id){const r=this.rows.get(id);if(this.valid(r))return r}
 async retain(state){
  const list=state.requests;
  if(!this.path||this.blocked||list?.length!==4096)return;
  // A failed atomic write can leave a batch in memory only. Retry on
  // subsequent traffic before the next 256-row boundary.
  if(this.get(list[0].id)){
   if(this.error&&Date.now()>=this.retryAt)await this.write(list.at(-1));
   return;
  }
  // Batch 256 rows before aging out of the board, never save the new request
  // until the authoritative commit has happened.
  for(const [k,r] of this.rows)if(!this.valid(r))this.rows.delete(k);
  for(const r of list.slice(0,256))if(this.valid(r))this.rows.set(r.id,r);
  while(this.rows.size>16384)this.rows.delete(this.rows.keys().next().value);
  if(!this.rows.size)return;
  await this.write(list.at(-1));
 }
 async write(anchor){
  if(!this.path||this.blocked)return;
  try{
   const blob=seal({format:193,anchor,rows:Array.from(this.rows.values())},this.key);
   await atomicWrite(this.path,JSON.stringify(blob));this.error=false;
  }catch{this.error=true;this.retryAt=Date.now()+5000}
 }
 async clear(){this.rows.clear();await this.write({})}
}
module.exports={Confirmations};
