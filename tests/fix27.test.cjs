const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const FLOW=require('../src/flow-v1933.js');
const {board}=require('../server/radiology-board.cjs'),{snapshot}=require('../server/signal-team.cjs');
const at=1800000000000,minute=60000;
const ready=(minutes)=>({status:'ready',plannedSec:minutes*60});
const timer=(minutes)=>({status:'running',deadlineAt:at+minutes*minute});
test('patient finish is anchored at the latest running deadline, then adds unstarted treatments',()=>{
 const rows=[timer(5),ready(10),ready(5),ready(5)];
 assert.equal(FLOW.treatmentFinish(rows,at).at,at+25*minute);
 assert.equal(FLOW.treatmentFinish([...rows,timer(8),{status:'removed',plannedSec:9000}],at).at,at+28*minute);
});
test('manual check uses corrected actual time and separates paused, unset, and overdue',()=>{
 const check={status:'completed',trackingMode:'check',manualCompletedAt:at,actualCheck:{at:at-2*minute,forCheckAt:at}};
 assert.equal(FLOW.treatmentFinish([check,ready(10)],at).at,at+8*minute);
 assert.equal(FLOW.treatmentFinish([check,ready(1)],at).kind,'overdue');
 assert.equal(FLOW.treatmentFinish([timer(5),ready(0)],at).reason,'남은 치료 시간 미설정');
 assert.equal(FLOW.treatmentFinish([{status:'paused',remainingMs:minute},ready(0)],at).kind,'paused');
});
test('bed summary captures left click and scrolls to the matching card without opening a menu',()=>{
 const src=fs.readFileSync(require.resolve('../src/reference-bed-ui.js'),'utf8');
 const start=src.indexOf('let bedJumpHighlightTimer'),end=src.indexOf('// v1.9.111',start);
 let jumped=0,stopped=0,handler;
 const card={dataset:{bed:'bed-4'},getClientRects:()=>[{}],classList:{toggle:()=>{}},focus:o=>assert(o.preventScroll),scrollIntoView:o=>{assert.equal(o.block,'center');jumped++}};
 vm.runInNewContext(src.slice(start,end),{
  document:{addEventListener(type,fn,capture){assert.equal(type,'click');assert(capture);handler=fn;}},
  $$:()=>[card],userCan:()=>true,work19Away:false,setTimeout:()=>1,clearTimeout:()=>{}
 });
 const event={target:{closest:()=>({dataset:{id:'bed-4'}})},preventDefault:()=>{},stopPropagation:()=>stopped++};
 handler({...event,button:2});assert.equal(jumped,0);
 handler({...event,button:0});assert.equal(jumped,1);assert.equal(stopped,1);
});
test('staff radiology projection includes the same finish estimate as the main board',()=>{
 const s={beds:[{id:'b',number:4,visitId:'v',patientId:'p'}],patients:[{id:'p',name:'가상'}],visits:[{id:'v'}],sessions:[timer(5),ready(20)].map(t=>({...t,visitId:'v'}))};
 assert.equal(board(s,at).beds[0].finish.at,at+25*minute);
 assert.equal(snapshot({...s,queue:[]},at).beds[0].finish.at,at+25*minute);
});
