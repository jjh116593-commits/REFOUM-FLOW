'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),crypto=require('node:crypto');
const R=require('../server/call-registration.cjs'),Q=require('../server/fix67-quick.cjs'),C=require('../src/core.js');
const at=Date.now(),actor={id:'synthetic-actor',role:'owner'};
const run=(state,fields)=>R.prepare(state,{requestId:crypto.randomUUID(),name:'동명이인',sourceMode:'frontdesk',targetStation:'therapy',...fields},actor,at,C);
const state=()=>C.createState(at,false);
const p=(id,chart,name='동명이인')=>({id,chart,name,createdAt:at});
test('direct and old web routes reject a normalized cohort collision instead of picking the first patient',()=>{
 const s=state();s.patients=[p('first','00023'),p('alias','０００２３')];
 assert.throws(()=>run(s,{identityStatus:'confirmed',patientId:'first',chart:'00023'}),e=>e.status===409&&/차트번호/.test(e.message));
 assert.throws(()=>run(s,{fix67Quick:true,identityStatus:'unresolved',chart:'00023'}),e=>e.status===409&&/차트번호/.test(e.message));
 assert.equal(s.queue.length,0);
});
test('reject a pending waiting record that changed or has been marked away',()=>{
 const s=C.reduce(state(),{type:'QUEUE_ADD',name:'동명이인',chart:'00023'},at,actor.id);
 const q=s.queue[0];q.away={since:at,reason:'synthetic'};
 assert.throws(()=>run(s,{fix67Quick:true,queueId:q.id,queueChart:'00023'}),e=>e.status===409&&/임시 이탈/.test(e.message));
});
test('known wait keeps exact chart incl. leading zero and registration is not duplicated; new case retains originating station',()=>{
 const s=state();const r=run(s,{fix67Quick:true,identityStatus:'unresolved',chart:'00023'});
 assert.equal(r.state.queue[0].chart,'00023');assert.equal(r.state.queue[0].sourceMode,'frontdesk');
 assert.equal(run(r.state,{fix67Quick:true,queueId:r.state.queue[0].id,queueChart:'00023'}).registration.queueId,r.state.queue[0].id);
});
test('a cross-station quick call with the same source and destination is rejected at the server',()=>{
 assert.throws(()=>Q.validateRoute(actor,{sourceMode:'frontdesk',targetStation:'frontdesk'}),e=>e.status===400&&/다른/.test(e.message));
 Q.validateRoute(actor,{sourceMode:'frontdesk',targetStation:'therapy'});Q.validateRoute(actor,{sourceMode:'therapy',targetStation:'frontdesk'});
});
test('retry follows a confirmed receipt if the first response was lost and the second HTTP result is 429',async()=>{
 const {sendPatientCall,callOutcomeUnknown}=await import('../public/fix67/transport.js');
 const body={requestId:crypto.randomUUID(),callKind:'patient'};
 const rejected=Object.assign(Error('duplicate cooldown'),{status:429});
 let calls=0,receipts=0;
 const confirmed=await sendPatientCall(async b=>{assert.strictEqual(b,body);if(++calls===1)throw Error('response lost');throw rejected;},async id=>{assert.equal(id,body.requestId);return ++receipts===2?{found:true,at}:{found:false};},body);
 assert.equal(confirmed.replayed,true);assert.equal(calls,2);assert.equal(receipts,2);
 assert.equal(callOutcomeUnknown(rejected),true);
});
test('direct 429 rejection is never treated as an unknown outcome or retried',async()=>{
 const {sendPatientCall,callOutcomeUnknown}=await import('../public/fix67/transport.js');
 const body={requestId:crypto.randomUUID(),callKind:'patient'};
 const err=Object.assign(Error('duplicate cooldown'),{status:429});
 let calls=0;
 await assert.rejects(sendPatientCall(async()=>{++calls;throw err;},async()=>assert.fail('should not consult receipt'),body),e=>e===err);
 assert.equal(calls,1);assert.equal(callOutcomeUnknown(err),false);
});
