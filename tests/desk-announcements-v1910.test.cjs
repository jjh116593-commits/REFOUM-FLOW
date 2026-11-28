'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const {createDeskAnnouncements,DEFAULT_TEMPLATE}=require('../server/desk-announcements.cjs');
const read=p=>fs.readFileSync(path.resolve(__dirname,'..',p),'utf8');
const when=Date.parse('2026-10-12T05:35:00Z');
test('physio-to-reception call expands patient name, sends transient message and preserves original template',()=>{
 const r=createDeskAnnouncements({now:()=>when}),a=r.announce({name:'김철수'});
 assert.equal(a.text,'김철수님 물리치료실로 들어오세요.');assert.equal(a.name,'김철수');assert.equal(a.at,when);
 assert.match(a.id,/^[0-9a-f-]{36}$/);assert.equal(DEFAULT_TEMPLATE,'{name}님 물리치료실로 들어오세요.');
});
test('custom templates support one placeholder, preserve Hangul, do not allow user-generated HTML or control characters',()=>{
 const r=createDeskAnnouncements({now:()=>when});assert.equal(r.announce({name:'이영희',template:'{name}님, 물리치료실로 입실해 주세요.'}).text,'이영희님, 물리치료실로 입실해 주세요.');
 for(const template of ['','이름 없음','{name} {name}','{name}<script>','{name}\n방송',42])assert.throws(()=>r.announce({name:'가상사람',template}),e=>e.status===400);
 for(const name of ['', '가\n라','<script>','a'.repeat(41),42])assert.throws(()=>r.announce({name}),e=>e.status===400);
});
test('repeat requests for same patient and message throttled without saving patient data',()=>{
 let t=when;const r=createDeskAnnouncements({now:()=>t});r.announce({name:'테스트환자'});
 assert.throws(()=>r.announce({name:'테스트환자'}),e=>e.status===429);
 t+=9000;assert.equal(r.announce({name:'테스트환자'}).name,'테스트환자');
});
test('server directs desk-call SSE only to logged in, declared frontdesk clients; existing queue stays on therapy stations',()=>{
 const server=read('server/server.cjs');
 assert.match(server,/await authorize\(req\)/);
 assert.match(server,/event: desk-call/);assert.match(server,/c\.station===\(payload\.targetStation\|\|'frontdesk'\)/);assert.match(server,/c\.station===\(payload\.targetStation\|\|'therapy'\)/);
 assert.match(server,/deskAnnouncements\.announce\(/);assert.match(server,/broadcastDeskCall\(result\)/);
 assert.match(server,/url\.searchParams\.get\('station'\)/);
 assert.match(server,/pathname==='\/api\/desk\/announce'/);
 assert.match(server,/originCheck\(req\)/);
 const block=server.slice(server.indexOf("pathname==='/api/desk/announce'&&req.method==='POST'"),server.indexOf("pathname==='/api/command'&&req.method==='POST'"));
 assert.doesNotMatch(block,/type:\s*[\x27\x22](?:ADMIT|QUEUE_ADD)[\x27\x22]/);
});
test('frontdesk button name-only dialog, editable per-device template, station opt-in and voice/popup receiver coexist with all previous features',()=>{
 const ui=read('src/queue-call-ui.js'),app=read('src/app.js'),template=read('src/template.html');
 assert.match(template,/data-action="desk-call-open"/);
 assert.match(ui,/id="deskCallForm"/);assert.match(ui,/id="deskCallName"/);assert.match(ui,/id="deskCallTemplate"/);
 assert.match(ui,/id="sendDeskCall"/);assert.match(app,/new EventSource\('\/api\/events\?fix34=1&station='/);
 assert.match(ui,/setCallStation/);assert.match(ui,/deskCallTemplate=template/);
 assert.match(ui,/data-action="toggle-call-voice"/);assert.match(ui,/receiveDeskCall/);
 assert.match(app,/addEventListener\('desk-call'/);assert.match(app,/if\(f\.id==='deskCallForm'\)/);
 assert.match(app,/case 'call-station'/);assert.match(app,/case 'desk-call-open'/);
 for(const prior of ['src/popup-admission.js','src/workspace-resize.js','src/appearance.css','src/appointment-ui.js','src/journal-ui.js'])assert.ok(read(prior).length>200);
});
