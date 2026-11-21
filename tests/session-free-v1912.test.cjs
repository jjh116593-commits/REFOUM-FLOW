'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const C=require('../src/core.js'),J=require('../src/journal.js'),S=require('../src/statistics.js');
function setup(){const now=Date.now();let s=C.createState(now);s=C.reduce(s,{type:'ADMIT',bedId:'bed-1',chart:'TEST01',name:'가상환자',therapies:[{therapyId:'ion'},{therapyId:'laser'}]},now,'tester');return {s,now,ion:s.sessions.find(t=>t.therapyId==='ion'),laser:s.sessions.find(t=>t.therapyId==='laser'),visit:s.visits[0]};}
test('partial Free is per session and preserves source treatments',()=>{
 let {s,now,ion,laser,visit}=setup();let before=structuredClone(s);
 s=C.reduce(s,{type:'SET_SESSION_FREE',sessionId:ion.id,visitId:visit.id,patientId:visit.patientId,isFree:true,reason:'학생 처방 확인'},now+100,'tester');
 assert.equal(s.sessions.find(t=>t.id===ion.id).isFree,true);assert.equal(s.sessions.find(t=>t.id===laser.id).isFree,undefined);assert.equal(s.visits[0].isFree,undefined);
 const r=J.build(s,C.day(now));const row=r.rows[0];const map=Object.fromEntries(r.columns.map((c,i)=>[c.id,row.values[i]]));
 assert.equal(map['therapy-ion'],'');assert.notEqual(map['therapy-laser'],undefined);assert.match(map.note,/이온도입치료/);assert.match(map.note,/Free|\bF\b/);
 assert.equal(s.sessions.length,before.sessions.length);assert.deepEqual(s.sessions.find(t=>t.id===laser.id),before.sessions.find(t=>t.id===laser.id));assert.ok(C.validate(s));
});
test('session Free audit chain includes reversal, reason and no duplicate',()=>{
 let {s,now,ion,visit}=setup();const cmd={type:'SET_SESSION_FREE',sessionId:ion.id,visitId:visit.id,patientId:visit.patientId,isFree:true,reason:'처방 확인'};
 s=C.reduce(s,cmd,now+100,'staff1');const revision=s.revision;
 s=C.reduce(s,cmd,now+200,'staff1');assert.equal(s.revision,revision);
 s=C.reduce(s,{...cmd,isFree:false,reason:'처방 변경'},now+300,'staff2');
 assert.equal(s.sessions.find(t=>t.id===ion.id).isFree,false);assert.equal(s.sessions.find(t=>t.id===ion.id).freeChanges.length,2);assert.ok(C.validate(s));
});
test('partial Free does not change other treatment billing statistics',()=>{
 let {s,now,ion,laser,visit}=setup();s=C.reduce(s,{type:'SET_SESSION_FREE',sessionId:ion.id,visitId:visit.id,patientId:visit.patientId,isFree:true,reason:'학생 무료'},now+100,'staff');
 s=C.reduce(s,{type:'MARK_PERFORMED',sessionId:ion.id,visitId:visit.id},now+200,'staff');s=C.reduce(s,{type:'MARK_PERFORMED',sessionId:laser.id,visitId:visit.id},now+300,'staff');
 const r=S.build(s,C.day(now),C.day(now),now+400);assert.equal(r.totals.freeConfirmed,1);assert.equal(r.totals.generalConfirmed,1);
});
test('default favorites are exactly seven, custom saved selections persist',()=>{
 let s=C.createState();let code=require('node:fs').readFileSync(require('node:path').join(__dirname,'../src/app.js'),'utf8');assert.match(code,/\['heat','deep','laser','ion','manual','shockwave','spray'\]/);
 assert.equal(s.settings.quickTherapyIds,undefined);
 s=C.reduce(s,{type:'SET_QUICK_THERAPIES',therapyIds:['heat','ion']});assert.deepEqual(s.settings.quickTherapyIds,['heat','ion']);assert.ok(C.validate(s));
 assert.throws(()=>C.reduce(s,{type:'SET_QUICK_THERAPIES',therapyIds:['heat','heat']}),/즐겨찾기/);
});
test('full Free remains separate and blocks editing session Free',()=>{
 let {s,now,ion,visit}=setup();s=C.reduce(s,{type:'SET_VISIT_FREE',visitId:visit.id,patientId:visit.patientId,isFree:true,reason:'처방 변경'},now+100,'staff');
 assert.throws(()=>C.reduce(s,{type:'SET_SESSION_FREE',sessionId:ion.id,visitId:visit.id,patientId:visit.patientId,isFree:true,reason:'검증'},now+200,'staff'),/전체 Free/);
 const r=J.build(s,C.day(now));assert.ok(r.rows[0].values.filter((v,i)=>r.columns[i].kind==='therapy').every(v=>v===''));
});
