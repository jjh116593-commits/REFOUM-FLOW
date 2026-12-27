'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),C=require('../src/core.js');
const {scheduler}=require('../server/priority191.cjs'),h=require('../server/history191.cjs'),A=require('../server/local-auth.cjs'),{randomBytes}=require('node:crypto');
test('191: call priority stops at every admission and maintenance boundary, rejection drains', async()=>{
 const tasks=scheduler(),order=[];
 let release;const fence=new Promise(r=>release=r);
 const p=tasks(async()=>{order.push('running');await fence},'timer');
 await Promise.resolve();
 const list=['timer','call','admit','timer','call','restore','timer'].map((k,i)=>tasks(()=>{order.push(i);if(i===3)throw Error('failed')},['timer','call'].includes(k)?k:'barrier'));
 release();await p;const results=await Promise.allSettled(list);
 assert.equal(results[3].status,'rejected');assert.deepEqual(order,['running',1,0,2,4,3,5,6]);
});
test('191: old charts shared read-only, complete existing format, unique ciphertext and original decoder',()=>{
 const s=C.createState(Date.now(),false),key=randomBytes(32);
 for(let i=0;i<300;i++){
  s.visits.push({id:String(i),patientId:String(i),dischargedAt:3,note:'시험 📌 '+i});
  s.patients.push({id:String(i),chart:String(i),name:'시험'});
  s.sessions.push({id:'x'+i,visitId:String(i),status:'completed',checks:[{ok:true}]});
 }
 const a=h.draft(s),b=h.draft(a);
 assert.throws(()=>{b.sessions[50].checks[0].ok=false});assert.equal(a.visits[33],b.visits[33]);
 b.settings.clinicName='changed';assert.notEqual(a.settings.clinicName,b.settings.clinicName);
 for(const state of [s,a,b]){
  assert.equal(h.stringify(state),JSON.stringify(state));
  const blob=h.encodeBoard(state,key);assert.notEqual(blob,h.encodeBoard(state,key));
  const data=JSON.parse(blob);assert.deepEqual(A.unseal(data,key),C.copy(state));
  data.data=(data.data[0]==='a'?'b':'a')+data.data.slice(1);assert.throws(()=>A.unseal(data,key));
 }
});
test('191: timer selection is atomic, corrections require original operator, unchanged start and short window',()=>{
 const at=Date.now(),init=C.createState(at,false),bedId=init.beds[0].id;
 const s=C.reduce(init,{type:'ADMIT',name:'시험',chart:'X123',bedId,therapies:['heat','deep','ion'].map(therapyId=>({therapyId,trackingMode:'timer',seconds:180}))},at,'a');
 const [t,u]=s.sessions,cmd={type:'START_ALL',bedId,visitId:t.visitId,selected191:[t.id,u.id]};
 assert.throws(()=>C.reduce(s,{...cmd,selected191:[t.id,'missing']},at,'a'));
 const n=C.reduce(s,cmd,at+1,'a');assert.deepEqual(n.sessions.map(t=>t.status),['running','running','ready']);
 const undo={type:'UNDO_START191',visitId:t.visitId,bedId,sessionId:t.id,startedAt:at+1,reason:'입력 정정'};
 for(const [actor,ms] of [['b',20],['a',30001]])assert.throws(()=>C.reduce(n,undo,at+ms,actor));
 assert.throws(()=>C.reduce(n,{...undo,reason:''},at+2,'a'));
 const done=C.reduce(n,undo,at+2,'a');C.validate(done);
 assert.deepEqual(done.sessions.map(t=>t.status),['ready','running','ready']);
 assert.equal(done.audit.at(-1).type,'UNDO_START191');assert.throws(()=>C.reduce(done,undo,at+3,'a'));
});
test('191: two recorded absences do not inflate waiting or change queue order',()=>{
 const now=Date.now();
 let s=C.reduce(C.createState(now,false),{type:'QUEUE_ADD',name:'시험',chart:'T88'},now,'a');
 for(const sec of [60,180,300,420]){
  s=C.reduce(s,{type:'SET_TEMP_AWAY',queueId:s.queue[0].id,away:!s.queue[0].away,reason:'검사',expectedRevision:s.revision},now+sec*1000,'a');
 }
 assert.equal(s.queue[0].createdAt,now);assert.equal(C.waited191(s.queue[0],now+480000),240000);
});
