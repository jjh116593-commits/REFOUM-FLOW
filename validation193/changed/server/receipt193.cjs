'use strict';
// The clinical state remains authoritative. This encrypted cache only records
// an observed display/audio/ack, never a call body, message or credential.
const path=require('node:path'),fs=require('node:fs/promises');
const {seal,unseal}=require('./local-auth.cjs'),{atomicWrite}=require('./durable-io.cjs');
const DAY=86400000, LIMIT=10000;
const tables=['evidence','native','receipts','announced','played193'];
function valid(t,now){return Number.isSafeInteger(t)&&t<=now+5000&&t>now-DAY}
class ReceiptLog {
 played193=new Map();
 replay193(user,device,station,id,at){
  const t=this.played193.get(JSON.stringify([user.id,device.toLowerCase(),station,id]));
  return valid(t,at);
 }
 remember193(user,device,station,id,at){
  if(!this.path193||id.startsWith('treatment:')||id.startsWith('estimate:'))return;
  const k=JSON.stringify([user.id,device.toLowerCase(),station,id]);
  this.played193.set(k,at);
  while(this.played193.size>LIMIT)this.played193.delete(this.played193.keys().next().value);
 }
 async open193(store){
  if(!store?.secure||store.cloud)return;
  this.path193=path.join(store.dir,'delivery193.enc');this.key193=store.key;
  try{
   const st=await fs.stat(this.path193);
   if(!st.isFile()||st.size>48*1024*1024)throw Error('size');
   const doc=unseal(JSON.parse(await fs.readFile(this.path193,'utf8')),this.key193);
   if(doc.format!=='receipt-193')throw Error('version');
   const now=Date.now(),next={};
   for(const name of tables){
    if(!Array.isArray(doc[name])||doc[name].length>LIMIT)throw Error('format');
    next[name]=new Map();
    for(const [k,v] of doc[name]){
     if(typeof k!=='string'||k.length>1024)throw Error('key');
     if(!valid(name==='evidence'?v.at:v,now))continue;
     if(name==='evidence'&&(typeof v.id!=='string'||!v.station))throw Error('entry');
     next[name].set(k,v);
    }
   }
   Object.assign(this,next);this.saved193=doc.at;
  }catch(e){
   if(e.code==='ENOENT')return;
   // Do not overwrite an unreadable original. Live calls must still work.
   this.block193=this.fault193=true;
  }
 }
 clear193(){
  for(const n of tables)this[n].clear();
  this.audio189.clear();return this.save193();
 }
 save193(){
  if(!this.path193||this.block193)return Promise.resolve(!this.block193);
  // Coalesce simultaneous acks but never let a late write supersede a newer
  // snapshot. Acknowledgments are outside the clinical serializer.
  if(this.batch193)return this.batch193;
  const prev=this.tail193;
  this.batch193=this.tail193=(async()=>{
   await prev;await new Promise(r=>setImmediate(r));
   this.batch193=null;
   try{
    const at=Date.now(),doc={at,format:'receipt-193'};
    for(const name of tables)doc[name]=[...this[name]].filter(([,v])=>valid(name==='evidence'?v.at:v,at)).slice(-LIMIT);
    await atomicWrite(this.path193,JSON.stringify(seal(doc,this.key193)));
    this.saved193=at;this.fault193=false;return true;
   }catch{this.fault193=true;return false}
  })();
  return this.batch193;
 }
}
module.exports={ReceiptLog,DAY};
