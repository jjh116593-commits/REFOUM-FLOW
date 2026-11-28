const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const C=require('../src/core.js'),FLOW=require('../src/flow-v1933.js'),{recordExport}=require('../server/record-export.cjs');
const read=f=>fs.readFileSync(__dirname+'/../'+f,'utf8');
test('restored appointment queues stay linked through admission',()=>{
 const at=Date.parse('2026-11-10T01:00:00Z'),date=C.day(at);
 let s=C.createState(at);
 const run=(c,n)=>{s=C.reduce(s,c,at+n,'test')};
 run({type:'IMPORT_APPOINTMENTS',autoQueueToday:true,rows:[{date,time:'10:00',chart:'0001',name:'가상환자',body:'',therapy:'',note:''}]},0);
 const q=s.queue.at(-1),bed=s.beds[0];
 run({type:'QUEUE_CANCEL',queueId:q.id,reason:'테스트'},1000);
 run({type:'RESTORE_CANCELLED_QUEUE',queueId:q.id,reason:'테스트'},2000);
 assert.equal(s.appointments.at(-1).queueId,q.id);
 run({type:'ADMIT',queueId:q.id,bedId:bed.id,chart:q.chart,name:q.name},3000);
 assert.equal(s.appointments.at(-1).status,'admitted');
 assert.equal(s.appointments.at(-1).visitId,s.queue.at(-1).visitId);
});
test('record edits invalidate stale export and derive midnight from exported times',()=>{
 const start=Date.parse('2026-11-09T14:55:00Z'),end=start+12*60000;
 const record={visits:[{id:'v',patientId:'p',admittedAt:start-3600000}],patients:[{id:'p',chart:'0001',name:'가상'}],sessions:[{id:'t',visitId:'v',label:'도수',therapyId:'manual',status:'completed',startedAt:start,endedAt:end,activeMs:end-start}]};
 const before=recordExport(record,'2026-11-09',null).groups[0];
 record.sessions[0].recordedTimes={start:start-5*60000,end:start-60000};
 const after=recordExport(record,'2026-11-09',null).groups[0];
 assert.notEqual(before.fingerprint,after.fingerprint);assert.equal(after.cards[0].data.endTime,'23:54');assert.equal(after.cards[0].data.endNextDay,'');
});
test('a check estimate anchors forecast without counting its own duration again',()=>{
 const at=1800000000000,check={status:'ready',trackingMode:'check',plannedSec:600,estimatedEndAt:at+1200000};
 assert.equal(FLOW.treatmentFinish([check],at).at,at+1200000);
 assert.equal(FLOW.treatmentFinish([check,{status:'ready',plannedSec:300}],at).at,at+1500000);
 assert.equal(FLOW.treatmentFinish([check],at+1200001).kind,'overdue');
});
test('batch response separates newly committed, previously answered, and obsolete calls',async()=>{
 const at=1800000000000,source=read('server/server.cjs'),a=source.indexOf('    const result=await serial',source.indexOf("if(input.calls!==undefined)")),b=source.indexOf('    if(result.confirmed.length)broadcast();',a);
 const previous={revision:2,queue:[],deskCallStatuses:[{id:'fresh',at,targetStation:'therapy',status:'pending'},{id:'old',at,targetStation:'therapy',status:'ready'}]};
 const input={station:'therapy',calls:['fresh','fresh','old','missing'].map(callId=>({callId}))};
 let commits=0;
 const box={Date:{now:()=>at},input,serial:f=>f(),maintenance:{active:false},store:{read:async()=>previous,commit:async(next)=>{commits++;assert.equal(next.deskCallStatuses[0].status,'acknowledged');assert.equal(next.deskCallStatuses[1].status,'ready');return true;}},C:{reduce(s,c){const n=structuredClone(s);assert(FLOW.apply(n,c,at,'staff'));n.revision++;return n;}},user:{id:'staff'}};
 const result=await vm.runInNewContext('(async()=>{'+source.slice(a,b)+'return result;})()',box);
 assert.equal(commits,1);assert.equal(result.confirmed.length,1);assert.equal(result.already[0].callId,'old');assert.equal(result.skipped[0].callId,'missing');
});
test('alternate screens use the same entry points for calls, archives and queue admission',()=>{
 for(const f of ['signal','reception','radiology']){
  const s=read('public/'+f+'.js');assert.match(s,/PTCallReply\.mount/);assert.match(s,/모두 닫기/);new vm.Script(s);
 }
 assert.match(read('src/workflow-fix19.js'),/#chartInput,#popupChart/);
 assert.match(read('src/workflow-fix19.js'),/if\(v\)\{openReportPatient\(v.patientId,v.id/);
 assert.match(read('src/journal-ui.js'),/id="fullReportTable"><\/div><div id="legacyJournalView"/);
 assert.match(read('src/features.js'),/panel-body">\$\{work19Button\('restores'/);
 const source=read('src/workflow-ui-v16.js'),a=source.indexOf('function showDirectoryAdmit('),b=source.indexOf('function showRegisterEditor(',a);
 const box={directoryPatient:()=>({chart:'001',id:'p'}),state:{beds:[],queue:[{id:'q',chart:'001',status:'waiting',plannedTherapies:['heat']}]},registryPrefs:{bedId:'bed-1'},assignQueue(id,bed){assert.equal(id,'q');assert.equal(bed,'bed-1');box.used=true;}};
 vm.runInNewContext(source.slice(a,b)+'showDirectoryAdmit("p");',box);
 assert(box.used);
});
