'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const C=require('../src/core.js');
const J=require('../src/journal.js');
const E=require('../src/efficiency-v1971.js');
const {createQueueCalls}=require('../server/queue-calls.cjs');
const {recoveryEvents}=require('../server/call-delivery.cjs');
const at=Date.parse('2026-11-12T10:00:00+09:00');
const run=(s,c,now=at)=>{const next=C.reduce(s,c,now,'test');C.validate(next);return next;};
const booking=(chart,time,minutes=30)=>({date:'2026-11-14',chart,name:'가상 '+chart,time,body:'',note:'',therapy:'도수치료',plannedMinutes:minutes});

test('two reservations exchange only their slots and reject overlapping or stale exchanges atomically',()=>{
 let s=run(C.createState(at),{type:'IMPORT_APPOINTMENTS',rows:[booking('A','10:00'),booking('B','11:00'),booking('C','11:30')]});
 const [a,b]=s.appointments,swap={type:'FIX34_SWAP_BOOKINGS',first:a.id,second:b.id,expectedRevision:s.revision};
 const next=run(s,swap);
 assert.deepEqual(next.appointments.map(x=>[x.chart,x.time]),[['A','11:00'],['B','10:00'],['C','11:30']]);
 assert.throws(()=>run(next,swap),/변경/);
 s=run(s,{type:'FIX34_BOOK_MINUTES',appointmentId:a.id,minutes:45});
 const before=JSON.stringify(s);
 assert.throws(()=>run(s,{...swap,expectedRevision:s.revision}),/겹/);
 assert.equal(JSON.stringify(s),before);
});

test('confirmed repeat reservations reject all writes when one date overlaps',()=>{
 const s=run(C.createState(at),{type:'IMPORT_APPOINTMENTS',rows:[booking('A','10:00')]});
 const rows=[{...booking('B','10:00'),date:'2026-11-21'},booking('B','10:20')];
 assert.throws(()=>run(s,{type:'IMPORT_APPOINTMENTS',repeatConfirmed:true,rows}),/이미 예약/);
 assert.equal(s.appointments.length,1);
 const next=run(s,{type:'IMPORT_APPOINTMENTS',repeatConfirmed:true,rows:[rows[0],{...rows[1],time:'10:30'}]});
 assert.equal(next.appointments.length,3);
});

test('permanent removal deletes one completed treatment and operational copies, with visit and other sessions intact',()=>{
 let s=run(C.createState(at),{type:'ADMIT',bedId:'bed-1',chart:'PURGE-01',name:'가상환자',therapies:[{therapyId:'laser',trackingMode:'check'},{therapyId:'heat'}]});
 const [laser,heat]=s.sessions;
 s=run(s,{type:'MARK_PERFORMED',expectedChecks:0,expectedRevision:s.revision,sessionId:laser.id,visitId:laser.visitId,patientId:laser.patientId});
 assert.equal(s.sessions.find(t=>t.id===laser.id).status,'completed');
 const command={type:'FIX34_PURGE_SESSION',sessionId:laser.id,visitId:laser.visitId,patientId:laser.patientId,confirmedChart:'PURGE-01',confirmed:true,expectedRevision:s.revision};
 assert.throws(()=>run(s,{...command,confirmedChart:'다른번호'}),/차트번호/);
 const next=run(s,command);
 assert.deepEqual(next.sessions.map(t=>t.id),[heat.id]);
 assert.equal(next.visits.length,1);
 assert(!JSON.stringify(next.prescriptionChanges).includes(laser.id));
 assert(!JSON.stringify(next.undoRecords||[]).includes(laser.id));
 const report=J.build(next,C.day(at),C.day(at),at);
 assert.equal(report.rows.length,1);
 assert(!JSON.stringify(report).includes(laser.id));
});

test('all-bed cleanup is limited to empty cleaning beds and records turnover on the next admission',()=>{
 let s=run(C.createState(at),{type:'ADMIT',bedId:'bed-1',chart:'A',name:'가상환자'});
 s=run(s,{type:'DISCHARGE',bedId:'bed-1'},at+60000);
 s=run(s,{type:'SET_BED_READY',bedId:'bed-2',readiness:'maintenance',reason:'가상 점검'},at+120000);
 s=run(s,{type:'ADMIT',bedId:'bed-3',chart:'B',name:'가상환자 나'},at+120000);
 s=run(s,{type:'FIX34_CLEAN_BEDS',all:true},at+180000);
 assert.deepEqual(s.beds.slice(0,3).map(x=>[x.readiness||'ready',!!x.visitId]),[['ready',false],['maintenance',false],['ready',true]]);
 s=run(s,{type:'ADMIT',bedId:'bed-1',chart:'C',name:'가상환자 다'},at+300000);
 assert.deepEqual(s.bedTurnovers[0],{bedId:'bed-1',leftAt:at+60000,readyAt:at+180000,admittedAt:at+300000});
});

test('numbered calls default off and a recovered numbered call does not reveal the name',()=>{
 let s=run(C.createState(at),{type:'QUEUE_ADD',chart:'555',name:'가상환자'});
 const id=s.queue[0].id,make=()=>createQueueCalls({now:()=>at});
 assert.equal(make().call(s,id).name,'가상환자');
 s=run(s,{type:'FIX34_NUMBER_CALLS',enabled:true});
 const payload=make().call(s,id,'frontdesk');
 assert.equal(payload.name,'대기번호 001번');
 s=run(s,{type:'QUEUE_CALLED',queueId:id,targetStation:'frontdesk'});
 s=run(s,{type:'FIX34_NUMBER_CALLS',enabled:false});
 const recovered=recoveryEvents(s,{id:'test'},'frontdesk',at);
 assert.equal(recovered[0].data.name,'대기번호 001번');
 assert.doesNotMatch(JSON.stringify(recovered),/가상환자/);
});

test('delay expires and desk-only records do not enter treatment queues',()=>{
 let s=run(C.createState(at),{type:'ADMIT',bedId:'bed-1',chart:'A',name:'가상환자'});
 s=run(s,{type:'FIX34_DESK_VISIT',patientId:s.patients[0].id,purpose:'서류 수령'});
 assert.equal(s.deskVisits.length,1);assert.equal(s.queue.length,0);assert.equal(s.visits.length,1);
 s=run(s,{type:'FIX34_DELAY',minutes:15});
 assert.equal(E.publicView(s,at+60000).delayMinutes,14);
 assert.equal(E.publicView(s,at+900000).delayMinutes,undefined);
});
