'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const root=path.resolve(__dirname,'..'),read=p=>fs.readFileSync(path.join(root,p),'utf8');
const {createQueueCalls}=require('../server/queue-calls.cjs');
const C=require('../src/core.js');
const t0=Date.parse('2026-10-12T11:20:00.000Z');
function fixture(){let s=C.createState(t0);s=C.reduce(s,{type:'QUEUE_ADD',chart:'DEMO-2026-01',name:'가상김철수'},t0,'test');return {state:s,queueId:s.queue.find(q=>q.status==='waiting').id};}
test('server creates one transient authenticated-call message using canonical patient name, never caller-supplied names',()=>{
 const {state,queueId}=fixture();const before=JSON.stringify(state),calls=createQueueCalls({now:()=>t0+1});
 const result=calls.call(state,queueId);assert.equal(result.name,'가상김철수');assert.equal(result.queueId,queueId);assert.equal(result.at,t0+1);assert.match(result.id,/^[a-f0-9-]{36}$/);
 assert.equal(JSON.stringify(state),before,'call must not mutate patient state');
});
test('server prevents repeated call, stale queue, invalid IDs and blank patient names',()=>{
 let time=t0+1;const {state,queueId}=fixture(),calls=createQueueCalls({now:()=>time});
 calls.call(state,queueId);assert.throws(()=>calls.call(state,queueId),e=>e.status===429);
 time+=15000;assert.equal(calls.call(state,queueId).name,'가상김철수');
 assert.throws(()=>calls.call(state,'another'),e=>e.status===409);
 assert.throws(()=>calls.call(state,''),e=>e.status===400);
 assert.throws(()=>calls.call({...state,queue:[{...state.queue[0],status:'admitted'}]},queueId),e=>e.status===409);
 assert.throws(()=>createQueueCalls({now:()=>t0+1}).call({...state,queue:[{...state.queue[0],name:'  '}]},queueId),e=>e.status===400);
});
test('queue call API is secure, staff authenticated, event delivered only to authenticated clients without patient database write',()=>{
 const server=read('server/server.cjs');
 assert.match(server,/const user=await authorize\(req\)/);
 assert.match(server,/pathname==='\/api\/queue\/call'/);
 assert.match(server,/if\(!\(secureLocal\|\|cloud\)\)throw error\(403/);
 assert.match(server,/queueCalls\.call\(previous,data\.queueId/);
 assert.match(server,/broadcastQueueCall\(result\)/);
 assert.match(server,/c\.user\?\.id/);
 assert.match(server,/event: queue-call/);
 assert.match(server,/originCheck\(req\)/);
 assert.doesNotMatch(server.slice(server.indexOf("pathname==='/api/queue/call'"),server.indexOf("pathname==='/api/command'")),/type:\s*[\x27\x22](?:ADMIT|QUEUE_ADD)[\x27\x22]/);
});
test('staff waiting cards provide click-to-call and explicit voice and notification enable buttons',()=>{
 const app=read('src/app.js'),voice=read('src/queue-call-ui.js');
 assert.match(app,/data-action="call-waiting"/);
 assert.match(voice,/data-action="toggle-call-voice"/);
 assert.match(voice,/data-action="enable-call-desktop"/);
 assert.match(voice,/SpeechSynthesisUtterance/);
 assert.match(voice,/queueCallCanUse\(\)/);
 assert.match(voice,/workPrefs\.privacy/);
 assert.match(voice,/queueCallSeen\.has/);
 assert.match(app,/addEventListener\('queue-call'/);
});
test('popup registration keeps preexisting ADMIT workflow, duplicate checks and optional quick therapy input',()=>{
 const pop=read('src/popup-admission.js'),app=read('src/app.js');
 assert.match(pop,/id="popupAdmitForm"/);
 assert.match(pop,/data-action="popup-lookup"/);
 assert.match(pop,/therapyPicker\(\x27popupTherapies\x27/);
 assert.match(pop,/historySearch\(chart/);
 assert.match(pop,/await dispatch\(\{type:'ADMIT'/);
 assert.match(app,/case 'popup-admit'/);
 assert.match(app,/if\(f.id==='popupAdmitForm'\)/);
});
test('resizable split workspace preserves clinical state and makes every width per-device',()=>{
 const res=read('src/workspace-resize.js'),markup=read('src/template.html'),css=read('src/appearance.css');
 assert.match(res,/const SPLIT_KEY='pt-board-split-v199'/);
 assert.match(res,/deviceStorage\.setItem\(SPLIT_KEY/);
 assert.match(res,/setPointerCapture/);
 assert.match(res,/ArrowLeft/);
 assert.match(markup,/id="splitResizeHandle" role="separator"/);
 assert.match(css,/\.board-area\.split-workspace\{grid-template-columns:minmax\(0,var\(--split-left-percent/);
 assert.match(css,/\.bottom-grid>#waitingDock\{resize:vertical/);
 assert.equal(C.VERSION,4);
});
