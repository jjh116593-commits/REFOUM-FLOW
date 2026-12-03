'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),C=require('../src/core.js'),O=require('../src/operations-v1918.js');
const at=Date.parse('2026-12-03T11:00:00+09:00');
function fixture(){
 const s=C.createState(at,false);
 const booking=(id,date,time,status='scheduled')=>({id,date,time,status,therapy:'도수치료',chart:id,name:'가상'+id,body:'',note:'',source:'manual',createdAt:at,updatedAt:at,plannedMinutes:30});
 s.appointments=[booking('source1','2026-12-12','16:00'),booking('source2','2026-12-13','17:00'),booking('slot','2026-12-07','16:00','cancelled')];
 const windows=[{from:'2026-12-06',to:'2026-12-06',start:'10:00',end:'12:00',days:[]},{from:'2026-12-07',to:'2026-12-09',start:'15:00',end:'18:00',days:[1,3]}];
 return {s,windows,booking};
}
test('two employees cannot claim the same slot, moves exactly one existing appointment',()=>{
 const {s,windows}=fixture(),slot=s.appointments[2];
 for(const a of s.appointments.slice(0,2))O.apply(s,{type:'BOOKING_WAIT_SAVE',appointmentId:a.id,windows},at,'A');
 const [a,b]=O.bookingWaitCandidates(s,slot,at);assert(a&&b);
 O.apply(s,{type:'BOOKING_WAIT_CLAIM',waitId:a.id,slotId:'slot'},at,'A');
 assert.throws(()=>O.apply(s,{type:'BOOKING_WAIT_CLAIM',waitId:b.id,slotId:'slot'},at,'B'),/다른 직원/);
 assert.throws(()=>O.apply(s,{type:'BOOKING_WAIT_CONFIRM',waitId:a.id,slotId:'slot'},at,'B'),/연락 결과/);
 O.apply(s,{type:'BOOKING_WAIT_CONFIRM',waitId:a.id,slotId:'slot'},at,'A');
 assert.equal(s.appointments.find(x=>x.id===a.appointmentId).date,slot.date);
 assert.notEqual(s.appointments.find(x=>x.id===b.appointmentId).date,slot.date);
 assert.equal(O.bookingWaitCandidates(s,slot,at).length,0);O.validate(s);
});
test('changes during a call keep the original; decline hides only the declined slot',()=>{
 const {s,windows,booking}=fixture(),slot=s.appointments[2];
 O.apply(s,{type:'BOOKING_WAIT_SAVE',appointmentId:'source1',windows},at,'A');
 const a=s.bookingWait[0];O.apply(s,{type:'BOOKING_WAIT_CLAIM',waitId:a.id,slotId:'slot'},at,'A');
 s.appointments.push(booking('new',slot.date,slot.time));
 assert.throws(()=>O.apply(s,{type:'BOOKING_WAIT_CONFIRM',waitId:a.id,slotId:'slot'},at,'A'),/연락 중 예약/);
 assert.equal(s.appointments[0].date,'2026-12-12');
 O.apply(s,{type:'BOOKING_WAIT_RELEASE',waitId:a.id,declined:true},at,'A');
 assert.equal(O.bookingWaitCandidates(s,slot,at).length,0);
 assert.equal(O.bookingWaitCandidates(s,booking('new-slot','2026-12-09','16:00','cancelled'),at).length,1);
 assert.equal(O.bookingWaitCandidates(s,booking('wrong-day','2026-12-08','16:00','cancelled'),at).length,0);
});
