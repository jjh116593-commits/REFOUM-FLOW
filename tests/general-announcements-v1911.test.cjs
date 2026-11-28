'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const {createDeskAnnouncements}=require('../server/desk-announcements.cjs');
const read=f=>fs.readFileSync(path.resolve(__dirname,'..',f),'utf8');
const now=Date.parse('2026-10-12T08:00:00Z');
test('general announcements support radiology, exam and lab messages without enforcing physiotherapy phrase',()=>{
 const service=createDeskAnnouncements({now:()=>now});
 const cases=[['엑스레이','{name}님 엑스레이 대기 중입니다.','frontdesk'],['검사실','{name}님 검사실로 오세요.','therapy'],['진료','{name}님 진료 대기 중입니다.','therapy']];
 for(const [label,template,targetStation] of cases){const result=service.announce({name:'테스트환자',template,targetStation});assert.equal(result.text,template.replace('{name}','테스트환자'));assert.equal(result.targetStation,targetStation);assert.ok(result.text.includes(label));}
});
test('target can be either registered reception or therapy device, default remains frontdesk for legacy caller',()=>{
 const service=createDeskAnnouncements({now:()=>now});
 assert.equal(service.announce({name:'김테스트'}).targetStation,'frontdesk');
 assert.equal(service.announce({name:'가상환자',targetStation:'therapy'}).targetStation,'therapy');
});
test('invalid station and names/templates fail before payload generation',()=>{
 const service=createDeskAnnouncements({now:()=>now});
 for(const station of [null,'xray','physio','','admin',2])assert.throws(()=>service.announce({name:'가상',targetStation:station}),e=>e.status===400);
 for(const template of ['고객님 대기입니다','{name}님\u0001검사','{name}님\u007f검사','{name}<b>','{name}님 {name}님'])assert.throws(()=>service.announce({name:'가상',template,targetStation:'therapy'}),e=>e.status===400);
});
test('cooldown is scoped to target and exact message; repeat same target and text rejected',()=>{
 let clock=now;const service=createDeskAnnouncements({now:()=>clock,cooldownMs:9000});
 service.announce({name:'가상',template:'{name}님 엑스레이 대기 중입니다.',targetStation:'frontdesk'});
 assert.throws(()=>service.announce({name:'가상',template:'{name}님 엑스레이 대기 중입니다.',targetStation:'frontdesk'}),e=>e.status===429);
 service.announce({name:'가상',template:'{name}님 엑스레이 대기 중입니다.',targetStation:'therapy'});
 clock+=9000;assert.ok(service.announce({name:'가상',template:'{name}님 엑스레이 대기 중입니다.',targetStation:'frontdesk'}).id);
});
test('UI provides destination selection, five department presets, name input and preview with no browser storage of patient names',()=>{
 const ui=read('src/queue-call-ui.js'),template=read('src/template.html');
 for(const key of ['admission','therapy','xray','examination','lab'])assert.ok(ui.includes('data-template="'+key+'"'),key);
 assert.ok(ui.includes('id="deskCallName"'));assert.ok(ui.includes('id="deskCallTarget"'));
 assert.ok(ui.includes('id="deskCallTemplate"'));assert.ok(ui.includes('id="deskCallPreview"'));
 assert.ok(ui.includes("result.delivered>0"));assert.match(ui,/targetStation===queueCallStation/);
 assert.match(ui,/deviceStorage\.setItem\(DESK_TEMPLATE_KEY,template\)/);
 assert.doesNotMatch(ui,/deviceStorage\.setItem\([^,]+,name\)/);
 assert.ok(template.includes('맞춤 음성 안내'));
});
test('server routes general SSE packet strictly to target logged in station and returns recipient count',()=>{
 const srv=read('server/server.cjs');
 assert.match(srv,/c\.station===\(payload\.targetStation\|\|'frontdesk'\)/);
 assert.match(srv,/result\.targetStation/);assert.match(srv,/event: desk-call/);
 assert.match(srv,/const user=await authorize\(req\)/);
 assert.match(srv,/if\(req\.method!=='GET'\)originCheck\(req\)/);
 const block=srv.slice(srv.indexOf("pathname==='/api/desk/announce'&&req.method==='POST'"),srv.indexOf("pathname==='/api/command'&&req.method==='POST'"));
 assert.doesNotMatch(block,/store\.(write|commit|restore|append)/);
});
test('journal IFC is default unmapped, with no hardcoded deep column',()=>{
 const journal=read('src/journal.js'),editor=read('src/journal-ui.js');
 assert.doesNotMatch(journal,/if\(deepColumn\)activeIds\.add\('ifc'\)/);
 assert.match(journal,/t\.therapyId==='ifc'\?'간섭파'/);
 assert.ok(editor.includes('기타에 간섭파 O'));
 assert.ok(editor.includes('원본 연결'));
});
test('release preserves prior 1.9.8/1.9.9/1.9.10 bed, queue, split-panel and template behaviors',()=>{
 const release=JSON.parse(read('release.json')),pkg=JSON.parse(read('package.json'));
 assert.equal(pkg.version,release.version);assert.match(pkg.version,/^1\.9\.\d+$/);assert.equal(release.maxSchema,4);
 for(const key of ['waiting-patient-dock','two-column-eight-bed-overview','responsive-daily-journal','popup-patient-registration','draggable-workspace-panels','frontdesk-targeted-voice-popup-announcement','quick-name-admission-announcement','journal-timer-start-mark-o','editable-journal-abbreviations','ifc-unmapped-journal-note-default','department-announcement-presets'])assert.ok(release.features.includes(key),key);
 assert.ok(!release.features.includes('ifc-deep-column-print'));
});
