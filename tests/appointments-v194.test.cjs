'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const C=require('../src/core.js'),A=require('../src/appointment-import.js');const now=Date.UTC(2026,9,11,1,0,0),today='2026-10-11';
function init(){return C.createState(now);}
const row=(chart='000123',name='홍가상',time='09:30',date=today)=>({date,time,chart,name,body:'좌측 무릎',therapy:'표층열',note:'예상 예약'});
test('CSV quotations, BOM, Korean column aliases, dates and empty headers',()=>{
 const text='\uFEFF예약일,예약시간,차트번호,환자명,치료부위,예약내용,비고\r\n2026.10.11,09:30,000123,홍가상,왼쪽 무릎,"표층열, 레이저",문제없음\r\n,10:30,000124,이가상,,표층열,\r\n';
 const rows=A.csvRows(text,','),h=A.detectHeaders(rows);assert.deepEqual(h.mapping,{chart:2,name:3,date:0,time:1,therapy:5,body:4,note:6});
 const r=A.mapRows({rows},h,h.mapping,today);assert.equal(r.length,2);assert.equal(r[0].chart,'000123');assert.equal(r[0].therapy,'표층열, 레이저');assert.equal(r[1].date,today);assert.equal(r[1].time,'10:30');
});
test('Excel times, Korean clock values, serial date and invalid date',()=>{
 assert.equal(A.dateText('46237'),'2026-08-03');assert.equal(A.timeText('0.5'),'12:00');assert.equal(A.timeText('46237.3680555555'),'08:50');assert.equal(A.timeText('오후 1:05'),'13:05');assert.equal(A.dateText('2026-02-30'),'');
});
test('Sheet importer parses XLSX ZIP: multiple sheets and a real hospital record',async()=>{
 const b=fs.readFileSync(path.join(__dirname,'fixtures/reservations-demo.xlsx'));
 const sheets=await A.fromFile({name:'예약표.xlsx',size:b.length,arrayBuffer:async()=>b.buffer.slice(b.byteOffset,b.byteOffset+b.byteLength)});
 assert.ok(sheets.length>=2);const h=A.detectHeaders(sheets[0].rows);assert.equal(h.rowIndex,1);assert.equal(h.mapping.chart,2);assert.equal(h.mapping.name,3);const r=A.mapRows(sheets[0],h,h.mapping,today);assert.equal(r[0].date,'2026-10-11');assert.equal(r[0].chart,'000123');
});
test('Bulk reservation schedule saved atomically and survives core validation',()=>{
 let s=init();s=C.reduce(s,{type:'IMPORT_APPOINTMENTS',rows:[row(),row('000124','이가상','10:00')],autoQueueToday:true},now,'staff');C.validate(s);assert.equal(s.appointments.length,2);assert.equal(s.queue.filter(q=>q.status==='waiting').length,2);assert.equal(s.appointments[0].status,'queued');assert.ok(s.audit.at(-1).detail.count===2);
 s=C.reduce(s,{type:'ADMIT',appointmentId:s.appointments[0].id,queueId:s.appointments[0].queueId,bedId:'bed-1',chart:'000123',name:'홍가상'},now,'staff');C.validate(s);assert.equal(s.appointments[0].status,'admitted');assert.equal(s.appointments[0].visitId,s.beds[0].visitId);assert.equal(s.sessions.length,0,'reservation must not be mistaken for treatment');
});
test('Future reservation remains scheduled and cannot become today queue or treatment',()=>{
 const future=row('000211','이가상','14:00','2026-10-12');let s=C.reduce(init(),{type:'IMPORT_APPOINTMENTS',rows:[future],autoQueueToday:true},now,'staff');assert.equal(s.queue.length,0);assert.equal(s.appointments[0].status,'scheduled');assert.throws(()=>C.reduce(s,{type:'APPOINTMENT_TO_QUEUE',appointmentId:s.appointments[0].id},now),/오늘/);assert.throws(()=>C.reduce(s,{type:'ADMIT',appointmentId:s.appointments[0].id,bedId:'bed-1',chart:future.chart,name:future.name},now),/오늘/);
});
test('Prevents duplicate imports, same file duplicates, wrong patient chart identity and invalid input',()=>{
 let s=C.reduce(init(),{type:'IMPORT_APPOINTMENTS',rows:[row()]},now,'staff');assert.throws(()=>C.reduce(s,{type:'IMPORT_APPOINTMENTS',rows:[row()]},now),/중복/);
 assert.throws(()=>C.reduce(init(),{type:'IMPORT_APPOINTMENTS',rows:[row(),row()]},now),/중복/);
 assert.throws(()=>C.reduce(init(),{type:'IMPORT_APPOINTMENTS',rows:[{...row(),date:'2026-02-30'}]},now),/예약일/);
 let occupied=C.reduce(init(),{type:'ADMIT',bedId:'bed-1',chart:'000123',name:'홍가상'},now);assert.throws(()=>C.reduce(occupied,{type:'IMPORT_APPOINTMENTS',rows:[row('000123','박다름')]},now),/이름/);
});
test('Appointment direct admit, cancel with audit and patient correction',()=>{
 let s=C.reduce(init(),{type:'IMPORT_APPOINTMENTS',rows:[row('000245','가상갑'),row('000246','가상을','10:00')]},now,'staff');const aid=s.appointments[0].id,id=s.appointments[1].id;
 s=C.reduce(s,{type:'ADMIT',bedId:'bed-1',appointmentId:aid,chart:'000245',name:'가상갑'},now,'staff');assert.equal(s.appointments[0].status,'admitted');
 assert.throws(()=>C.reduce(s,{type:'CANCEL_APPOINTMENT',appointmentId:aid,reason:'오입력'},now),/변경/);
 s=C.reduce(s,{type:'CANCEL_APPOINTMENT',appointmentId:id,reason:'예약 변경'},now,'staff');assert.equal(s.appointments[1].status,'cancelled');C.validate(s);
 const p=s.patients[0];s=C.reduce(s,{type:'UPDATE_PATIENT',patientId:p.id,chart:'00000245',name:'가상갑',reason:'오기',expectedName:p.name,expectedChart:p.chart},now,'staff');C.validate(s);assert.equal(s.appointments[0].chart,'00000245');
});
test('Source code bundles appointment importer once, not upload to server as raw file',()=>{
 const p=fs.readFileSync(path.join(__dirname,'../public/index.html'),'utf8');assert.match(p,/APPOINTMENT BOARD/);assert.match(p,/예약표 가져오기/);assert.match(p,/QUEUE_FROM_APPOINTMENT|APPOINTMENT_TO_QUEUE/);assert.ok(!p.includes('/*__APPOINTMENT_READER__*/'));assert.ok(!p.includes('/*__APPOINTMENT_UI__*/'));
});
