'use strict';
// Only JSON rows of completed visits are shared, never the array or an active
// row. A reducer that needs to edit older data retries on a full private copy.
const C=require('../src/core.js');
const frozen=new WeakSet(),encoded=new WeakMap();
function freeze(x){
 if(x&&typeof x==='object'&&!frozen.has(x)){
  for(const v of Object.values(x))freeze(v);
  Object.freeze(x);frozen.add(x);
 }
 return x;
}
function draft(s,cmd={}){
 if(!Array.isArray(s.visits)||s.visits.length<128)return C.copy(s);
 const active=new Set(),live=new Set();
 for(const v of s.visits)if(!v.dischargedAt){live.add(v.id);active.add(v.patientId)}
 // These references are only present after a verified cold row was frozen.
 // A re-opened visit takes priority over any previous classification.
 let old;const completed=t=>{
  if(live.has(t.visitId))return false;
  if(frozen.has(t))return true;
  if(!old)old=new Set(s.visits.filter(v=>v.dischargedAt).map(v=>v.id));
  return old.has(t.visitId);
 };
 const out=C.copy({...s,visits:null,sessions:null,patients:null});
 out.visits=s.visits.map(v=>v.dischargedAt?(frozen.has(v)?v:freeze(v)):C.copy(v));
 out.sessions=s.sessions.map(t=>t.status!=='running'&&t.status!=='paused'&&t.id!==cmd.sessionId&&completed(t)?(frozen.has(t)?t:freeze(t)):C.copy(t));
 out.patients=s.patients.map(p=>active.has(p.id)||p.id===cmd.patientId||p.chart===cmd.chart?C.copy(p):(frozen.has(p)?p:freeze(p)));
 return out;
}
const hot=new Set(['UNDO_START191','UNDO_PERFORMED','START','START_ALL','STOP','PAUSE','RESUME','MARK_PERFORMED','ADMIT','QUEUE_QUICK_ADD','QUEUE_ADD','DESK_CALL_RECORD','QUEUE_CALLED','QUEUE_RESPOND','ACK_VISIBLE_CALLS','DESK_CALL_RESPOND','TICK','ACK_MANY']);
function reduce(s,c,now,actor){
 if(hot.has(c?.type)&&s.visits?.length>=128){
  try{return C.reduce(s,c,now,actor,x=>draft(x,c))}
  catch(e){if(!(e instanceof TypeError))throw e}
 }
 return C.reduce(s,c,now,actor);
}
// Entire board still written atomically, in the same format. Cache only
// serialization of rows made recursively immutable above. No data on disk.
function stringify(value){
 if(!value?.visits||value.visits.length<128)return JSON.stringify(value);
 const parts=[];
 for(const [k,v] of Object.entries(value)){
  let data;
  if(['visits','sessions','patients'].includes(k)&&Array.isArray(v)){
   data='['+v.map(row=>{
    if(!frozen.has(row))return JSON.stringify(row)??'null';
    let raw=encoded.get(row);
    if(!raw){raw=JSON.stringify(row);encoded.set(row,raw)}
    return raw;
   }).join(',')+']';
  }else data=JSON.stringify(v);
  if(data!==undefined)parts.push(JSON.stringify(k)+':'+data);
 }
 return '{'+parts.join(',')+'}';
}
// Per-view projection for bed details only. Never use this for lookup of prior care.
function bedRows(s){
 if(s.visits.length<128)return s;
 const v=new Set(),p=new Set();
 for(const b of s.beds){if(b.visitId)v.add(b.visitId);if(b.patientId)p.add(b.patientId)}
 return {...s,visits:s.visits.filter(x=>v.has(x.id)),patients:s.patients.filter(x=>p.has(x.id)),sessions:s.sessions.filter(x=>v.has(x.visitId))};
}
module.exports={bedRows,draft,reduce,stringify,archived:x=>frozen.has(x)};
// Same envelope as local-auth.seal, using the platform's authenticated
// encryption. Only the serialization of the immutable input is specialized.
// All envelope values below are generated internally and strictly base64.
function encodeBoard(value,key){
 const crypto=require('node:crypto'),iv=crypto.randomBytes(12);
 const cipher=crypto.createCipheriv('aes-256-gcm',key,iv);
 const data=Buffer.concat([cipher.update(stringify(value),'utf8'),cipher.final()]);
 return '{"format":"PT-AES256-GCM-1","iv":"'+iv.toString('base64')+'","tag":"'+cipher.getAuthTag().toString('base64')+'","data":"'+data.toString('base64')+'"}';
}
module.exports.encodeBoard=encodeBoard;
