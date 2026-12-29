'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const {randomUUID}=require('node:crypto');
const source=fs.readFileSync(path.join(__dirname,'../public/sage/recovery188.js'),'utf8');
const turn=()=>new Promise(resolve=>setImmediate(resolve));

function client(){
 const window={addEventListener(){}},pending=new Map();
 const localStorage={setItem:(k,v)=>pending.set(k,v),removeItem:k=>pending.delete(k)};
 let verify;
 vm.runInNewContext(source,{window,localStorage,setTimeout(fn){verify=fn},clearTimeout(){}});
 return {pending,verify:()=>verify(),send:options=>window.RFRecovery188.send({
  actor193:'fixture',id193:randomUUID(),valid:()=>true,queue:'synthetic',...options
 })};
}

for(const offline of [true,false]){
 test('194 slow confirmation supersedes a delayed negative lookup with refresh '+(offline?'offline':'pending'),async()=>{
  const c=client();
  let posts=0,checks=0,reads=0,lateNegative,finishRead;
  const sending=c.send({
   post:async()=>{if(++posts===1)throw Error('lost response');return {replayed:true}},
   check:async()=>++checks===1?new Promise(resolve=>{lateNegative=resolve}):{committed:true,revision:7},
   read:async()=>{
    reads++;
    if(offline)throw Error('offline');
    return new Promise(resolve=>{finishRead=resolve});
   }
  });
  await turn();
  const verification=c.verify();
  await turn();
  assert.equal(reads,1);
  lateNegative({committed:false});
  if(offline){
   await assert.rejects(sending,{confirmed188:true});
   assert.equal(c.pending.size,1);
  }else{
   await turn();
   finishRead({state:{revision:8}});
   assert.equal((await sending).confirmed192,true);
   assert.equal(c.pending.size,0);
  }
  await verification;
  assert.equal(checks,2);assert.equal(posts,1);assert.equal(reads,1);
 });
}

test('194 conflict on retried memo keeps comparison fields and the outstanding request ID',async()=>{
 const c=client(),fieldConflict={field:'note',current:'server fixture',draft:'draft fixture'};
 let posts=0;
 await assert.rejects(c.send({
  post:async()=>{
   if(++posts===1)throw Error('lost response');
   throw Object.assign(Error('changed'),{status:409,fieldConflict});
  },
  check:async()=>({committed:false})
 }),{status:409,fieldConflict,uncertain188:true});
 assert.equal(posts,2);
 assert.equal(c.pending.size,1);
 assert.doesNotMatch(JSON.stringify([...c.pending]),/server fixture|draft fixture/);
});
