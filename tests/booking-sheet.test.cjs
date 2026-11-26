const test=require('node:test'),assert=require('node:assert/strict');
const reader=require('../src/appointment-import.js'),C=require('../src/core.js');
const date='2026-11-16', now=Date.parse(date+'T09:00:00+09:00');
const initial=()=>C.createState(now);
const row=(chart='0099',rawTherapy='도수(5) 2/2',overrides={})=>({chart,name:'테스트'+chart,date,time:'09:00',rawTherapy,...overrides});
function save(s,rows,batchId=crypto.randomUUID()){return C.reduce(s,{type:'BOOKING_SHEET_IMPORT',batchId,rows},now,'test-staff');}
test('hospital paste supports inherited and explicit dates, leading zero charts and true empty slots',()=>{
 const rows=reader.readText('2026-11-16\t09:00\t0099\t가상가\t도수(5)\n\t09:30\t123\t가상나\t체충20(3) 2/2\n10:00\n2026-11-17\t10:30\t234\t가상다\t체충15 2/3\n11:00\t\t가상라\t신장분사');
 const parsed=reader.parseHospital({rows});
 assert.equal(parsed.blank,1);assert.deepEqual(parsed.rows.map(r=>r.date),[date,date,'2026-11-17','2026-11-17']);assert.equal(parsed.rows[0].chart,'0099');assert.equal(parsed.rows.at(-1).chart,'');
 assert.equal(reader.parseHospital({rows:reader.readText('09:00 0099 가상가 도수')}).rows[0].date,'');
 assert.equal(reader.parseHospital({rows:reader.readText('2026-11-16 09:00 0099 가상가 도수(5) 3/3')}).rows[0].rawTherapy,'도수(5) 3/3');
});
test('linked catalog and exact shot mapping with independent count and Free fields',()=>{
 for(const [size,shots] of [[20,6000],[15,4000],[10,2500],[8,2000]]){
  const t=reader.treatment('체충'+size+'(3) 2/2');
  assert.deepEqual([t.therapyId,t.shots,t.sourceCount,t.freeMark,t.freeState],['shockwave',shots,3,'2/2','pending']);
 }
 assert.equal(reader.treatment('체충').shots,null);
 assert.equal(reader.treatment('신장분사(2)').therapyId,'spray');
 assert.equal(reader.treatment('도수(5) 3/3').sourceCount,5);
 assert.equal(reader.treatment('도수 4/5').freeState,'unclassified');
 assert.equal(reader.treatment('도수(잘못)'),null);
});
test('matrix headers cross month, merged headers and missing year are explicit',()=>{
 const sheet={name:'연습',merges:['B1:C1'],rows:[['시간','11월','','12월'],['','29일','30일','1일'],['09:00','001 가상가 도수(5)','','002 가상나 체충15 2/2'],['09:30','','정보누락','']]};
 const unbound=reader.parseHospital(sheet);
 assert(unbound.rows.every(r=>!r.date));
 const {rows,blank}=reader.parseHospital(sheet,{year:'2026'});
 assert.deepEqual(rows.map(r=>r.date),['2026-11-29','2026-12-01','2026-11-30']);
 assert.equal(blank,3);assert(rows[2].inputIssue);
});
test('server result separates invalid, duplicate and same-time other patients without routine auto-queue',()=>{
 const begin=initial();begin.settings.autoAppointmentQueue=true;
 const batchId=crypto.randomUUID(),rows=[row(),row(),row('0098','체충'),row('0003','오타'),row('0004','도수',{name:''})];
 const saved=save(begin,rows,batchId);
 assert.deepEqual(saved.audit.at(-1).detail.results.map(x=>x.kind),['added','duplicate','added','error','error']);
 assert.equal(saved.appointments.length,2);assert.equal(saved.patients.length,2);
 assert(saved.appointments.every(a=>saved.patients.some(p=>p.id===a.patientId)));
 assert.equal(saved.queue.length,0);assert.equal(saved.sessions.length,0);assert.equal(save(saved,rows,batchId).revision,saved.revision);
 assert.equal(save(saved,rows).appointments.length,2);
});
test('explicit original revisions and edited values detect conflicts without duplicate history',()=>{
 let s=save(initial(),[row()]);
 const a=s.appointments[0],id=a.id;
 const edit={type:'BOOKING_TREATMENT_UPDATE',appointmentId:id,expectedAt:a.sheetTreatment.updatedAt,countOverride:6};
 s=C.reduce(s,edit,now+1,'clinician');
 assert.throws(()=>C.reduce(s,edit,now+2,'other'),/변경/);
 const again=save(s,[row()]);assert.equal(again.appointments[0].sheetHistory.length,1);
 const changed=save(again,[row('0099','도수(7)',{confirmUpdate:true,existingId:id,expectedAt:again.appointments[0].updatedAt})]);
 assert.equal(changed.appointments[0].sheetTreatment.countOverride,6);
 assert.equal(changed.audit.at(-1).detail.results[0].kind,'error');
 const original=save(initial(),[row()]);
 const a2=original.appointments[0];
 const updated=save(original,[row('0099','도수(7)',{confirmUpdate:true,existingId:a2.id,expectedAt:a2.updatedAt})]);
 assert.equal(updated.appointments[0].sheetTreatment.sourceCount,7);
 assert.equal(updated.appointments[0].sheetHistory.length,1);
});
test('Free confirmation and reception commit together without marking treatment or billing',()=>{
 for(const choice of ['confirmed','not-free']){
  const s=save(initial(),[row()]),a=s.appointments[0];
  const cmd={type:'APPOINTMENT_TO_QUEUE',appointmentId:a.id};
  assert.throws(()=>C.reduce(s,cmd,now+1,'desk'),/Free/);
  const first=C.reduce(s,{...cmd,freeState:choice,expectedSheetAt:a.sheetTreatment.updatedAt},now+1,'desk');
  assert.equal(first.appointments[0].sheetTreatment.freeState,choice);assert.equal(first.appointments[0].sheetHistory.length,1);
  assert.throws(()=>C.reduce(first,cmd,now+2,'desk'),/예약/);
  const admitted=C.reduce(first,{type:'ADMIT',queueId:first.queue[0].id,bedId:first.beds[0].id,chart:a.chart,name:a.name},now+2,'room');
  assert.equal(admitted.appointments[0].status,'admitted');assert.equal(admitted.sessions.length,0);assert.notEqual(admitted.visits[0].isFree,true);
  C.validate(admitted);
 }
});
