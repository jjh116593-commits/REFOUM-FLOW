'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const C=require('../src/core.js'),J=require('../src/journal.js'),S=require('../src/statistics.js');
const now=Date.now();
function base(){let s=C.createState(now);s=C.reduce(s,{type:'ADMIT',bedId:'bed-1',chart:'DEL001',name:'삭제검증',therapies:[{therapyId:'heat'},{therapyId:'ion'}]},now);return s;}
function del(s,type,extra={}){const v=s.visits[0],p=s.patients[0];return C.reduce(s,{type,patientId:p?.id,visitId:v?.id,confirmedChart:p?.chart,reason:'잘못 입력한 기록 검증',expectedRevision:s.revision,...extra},now+1000,'owner');}
test('visit deletion removes active timers, journal/statistics and alerts while preserving patient and other visit',()=>{
 let s=base();s=C.reduce(s,{type:'START',sessionId:s.sessions[0].id},now+10);s=C.reduce(s,{type:'ADMIT',bedId:'bed-2',chart:'KEEP002',name:'유지검증',therapies:[{therapyId:'laser'}]},now+20);
 const keep=JSON.stringify(s.sessions[2]),before=JSON.stringify(s),out=del(s,'DELETE_VISIT');
 assert.equal(out.visits.length,1);assert.equal(out.sessions.length,1);assert.equal(JSON.stringify(out.sessions[0]),keep);assert.equal(out.patients.length,2);assert.equal(out.beds[0].visitId,null);assert.equal(out.beds[0].readiness,'cleaning');
 assert.ok(!JSON.stringify(J.build(out,C.day(now)).rows).includes('DEL001'));assert.equal(S.build(out,C.day(now),C.day(now)).totals.registered,1);assert.equal(out.deletionArchive[0].sessions[0].status,'running');assert.equal(JSON.stringify(s),before);assert.ok(C.validate(out));
});
test('patient deletion removes dependent policy/queue records and permits chart to be registered again',()=>{
 let s=base();const pid=s.patients[0].id;s=C.reduce(s,{type:'DISCHARGE',bedId:'bed-1',reason:'가상 퇴실'},now);s=C.reduce(s,{type:'ADD_POLICY_HISTORY',patientId:pid,kind:'priorPT',date:C.day(now),count:1,body:'',note:'가상 과거 기록'},now);s=C.reduce(s,{type:'QUEUE_ADD',chart:'DEL001',name:'삭제검증'},now+1);const out=del(s,'DELETE_PATIENT');
 assert.equal(out.patients.length,0);assert.equal(out.visits.length,0);assert.equal(out.sessions.length,0);assert.equal(out.queue.length,0);assert.equal(out.deletionArchive[0].patients[0].id,pid);assert.ok(C.validate(out));
 const again=C.reduce(out,{type:'ADMIT',bedId:'bed-2',chart:'DEL001',name:'다시등록',therapies:[]},now+2000);assert.equal(again.patients.length,1);assert.notEqual(again.patients[0].id,pid);
});
test('queue deletion removes only waiting record, never patient or existing visit',()=>{
 let s=base();s=C.reduce(s,{type:'QUEUE_ADD',chart:'WAIT003',name:'가상대기'},now+1);const q=s.queue[0];const out=del(s,'DELETE_QUEUE',{queueId:q.id,confirmedChart:q.chart});assert.equal(out.queue.length,0);assert.deepEqual(out.visits,s.visits);assert.deepEqual(out.patients,s.patients);assert.equal(out.deletionArchive[0].queue[0].id,q.id);assert.ok(C.validate(out));
});
test('deleted visit invalidates its journal edit chain and closing review without breaking surviving visit',()=>{
 let s=base();const first=s.visits[0],pid=first.patientId,date=C.day(now);s=C.reduce(s,{type:'DISCHARGE',bedId:'bed-1',reason:'가상 퇴실'},now+1);s=C.reduce(s,{type:'ADMIT',bedId:'bed-2',chart:'DEL001',name:'삭제검증',therapies:[{therapyId:'laser'}]},now+2);
 const e={id:'edit-one',patientId:pid,date,key:date+'|'+pid,groupBy:'patient-day',timeBasis:'visit',sourceToken:'test',templateKey:'test',at:now,actor:'owner',reason:'가상 출력 수정',visitIds:s.visits.map(v=>v.id),fields:[]};s.journalEdits=[e,{...e,id:'edit-two',previousId:e.id}];s.closingChecks=[{id:'closing',date,at:now,status:'complete',counts:{},note:'가상 마감'}];assert.ok(C.validate(s));
 const out=del(s,'DELETE_VISIT',{visitId:first.id});assert.equal(out.visits.length,1);assert.equal(out.journalEdits.length,0);assert.equal(out.closingChecks.length,0);assert.equal(out.deletionArchive[0].journalEdits.length,2);assert.equal(out.deletionArchive[0].closingChecks.length,1);assert.ok(C.validate(out));assert.equal(J.build(out,date).rows.length,1);
});
test('deletion rejects mismatched chart, absent reason, stale revision and duplicate target',()=>{
 const s=base();assert.throws(()=>del(s,'DELETE_VISIT',{confirmedChart:'OTHER'}),/차트번호/);assert.throws(()=>del(s,'DELETE_VISIT',{reason:''}),/사유/);assert.throws(()=>del(s,'DELETE_VISIT',{expectedRevision:s.revision-1}),/최신/);
 const out=del(s,'DELETE_VISIT');assert.throws(()=>del(out,'DELETE_VISIT',{visitId:s.visits[0].id}),/삭제 대상/);
});
test('completed alert and linked appointment are detached; reservation returns to scheduled',()=>{
 let s=base();s=C.reduce(s,{type:'START',sessionId:s.sessions[0].id},now+1);s=C.reduce(s,{type:'TICK'},now+3600000);assert.equal(s.alerts.length,1);
 s.appointments=[{id:'appt-test',date:C.day(now),time:'10:00',chart:'DEL001',name:'삭제검증',body:'',therapy:'',note:'',status:'admitted',createdAt:now,updatedAt:now,visitId:s.visits[0].id}];assert.ok(C.validate(s));
 const out=del(s,'DELETE_VISIT');assert.equal(out.alerts.length,0);assert.equal(out.appointments[0].status,'scheduled');assert.equal(out.appointments[0].visitId,null);assert.ok(C.validate(out));
});
test('call volume persists independently and all spoken calls use requested gain including mute',async()=>{
 const source=fs.readFileSync(require('node:path').join(__dirname,'../src/queue-call-ui.js'),'utf8');let listeners={},spoken=[];const saved=new Map([['pt-board-call-volume-v1915','0']]);
 const box={paintCallDeliveryHealth(){},queueCallCanUse:()=>false,workPrefs:{privacy:false},currentUser:{id:'test'},document:{addEventListener:(type,fn)=>listeners[type]=fn},window:{addEventListener(){},speechSynthesis:{speak:p=>spoken.push(p),cancel(){}}},SpeechSynthesisUtterance:function(text){this.text=text},deviceStorage:{getItem:k=>saved.get(k)??null,setItem:(k,v)=>saved.set(k,v)},$(){return {textContent:''}},toast(){},alarmPrefs:{volume:55}};
 vm.createContext(box);vm.runInContext(source.slice(0,source.indexOf('async function setCallStation(')),box);vm.runInContext('loadCallStationPrefs();',box);assert.equal(vm.runInContext('callVolume',box),0);
 listeners.input({target:{id:'callVolume',value:'32'}});assert.equal(saved.get('pt-board-call-volume-v1915'),'32');assert.equal(box.alarmPrefs.volume,55);
 await box.previewCallVolume();assert.equal(spoken.at(-1).volume,.32);assert.match(source,/p.volume=callVolume\/100/);listeners.input({target:{id:'callVolume',value:'0'}});await box.previewCallVolume();assert.equal(spoken.at(-1).volume,0);
});
test('journal delete selection uses actual grouped visits rather than nonexistent row IDs',()=>{
 const source=fs.readFileSync(require('node:path').join(__dirname,'../src/workflow-ui-v16.js'),'utf8');const start=source.indexOf('function showVisitDeleteGroup('),end=source.indexOf('async function workflowAction',start);let selected;
 const s=base(),row=J.build(s,C.day(now)).rows[0];const box={currentJournal:()=>({rows:[row]}),state:s,showRecordDelete:(kind,id)=>selected={kind,id}};vm.createContext(box);vm.runInContext(source.slice(start,end),box);box.showVisitDeleteGroup(row.key);assert.equal(selected.id,s.visits[0].id);
});
