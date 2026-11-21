'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const C=require('../src/core.js'),P=require('../src/presentation.js');
const N=Date.parse('2026-10-12T01:30:00.000Z');
function admitted(){let s=C.createState(N);s=C.reduce(s,{type:'ADMIT',bedId:'bed-1',chart:'DEMO001',name:'가상치료자',body:'가상 부위',therapies:[{therapyId:'heat'},{therapyId:'laser'}]},N);return s;}
test('renaming an occupied bed only changes its display label; visit/session identity and time survive',()=>{
 let s=admitted();const immutable=JSON.stringify({visits:s.visits,sessions:s.sessions,patients:s.patients,alerts:s.alerts,bedNumber:s.beds[0].number,bedId:s.beds[0].id});
 s=C.reduce(s,{type:'RENAME_BED',bedId:'bed-1',label:'창가 A',expectedLabel:''},N+10,'가상관리자');
 assert.equal(C.bedLabel(s.beds[0]),'창가 A');assert.equal(s.beds[0].number,1);
 assert.equal(JSON.stringify({visits:s.visits,sessions:s.sessions,patients:s.patients,alerts:s.alerts,bedNumber:s.beds[0].number,bedId:s.beds[0].id}),immutable);
 assert.equal(C.validate(JSON.parse(JSON.stringify(s))),true);
 assert.equal(C.bedLabel(C.reduce(s,{type:'RENAME_BED',bedId:'bed-1',label:'',expectedLabel:'창가 A'},N+20).beds[0]),'1번 베드');
});
test('bed names reject collision, control characters, excessive length and conflicting edits',()=>{
 let s=admitted();s=C.reduce(s,{type:'RENAME_BED',bedId:'bed-2',label:'중앙 B'},N);
 for(const label of ['중앙 B','3번 베드','a'.repeat(25),'줄\n바꿈'])assert.throws(()=>C.reduce(s,{type:'RENAME_BED',bedId:'bed-1',label},N));
 assert.throws(()=>C.reduce(s,{type:'RENAME_BED',bedId:'bed-2',expectedLabel:'오래된 이름',label:'가상'},N),/다른 기기/);
 assert.ok(s.audit.some(x=>x.type==='RENAME_BED'));
});
test('favorite therapy configuration includes only active unique known therapies and keeps old data valid',()=>{
 let s=admitted();let original=JSON.stringify({visits:s.visits,sessions:s.sessions,patients:s.patients});
 s=C.reduce(s,{type:'SET_QUICK_THERAPIES',therapyIds:['heat','laser','manual']},N,'가상관리자');
 assert.deepEqual(s.settings.quickTherapyIds,['heat','laser','manual']);
 assert.equal(JSON.stringify({visits:s.visits,sessions:s.sessions,patients:s.patients}),original);
 assert.equal(C.validate(JSON.parse(JSON.stringify(s))),true);
 for(const ids of [[],['heat','heat'],['unknown'],Array(9).fill('heat')])assert.throws(()=>C.reduce(s,{type:'SET_QUICK_THERAPIES',therapyIds:ids},N));
 let old=C.createState(N);assert.equal(C.validate(old),true); // v1.9.4 did not define quickTherapyIds
});
test('letter tiles, compact display and desktop split markup are bundled without changing status semantics',()=>{
 assert.equal(C.therapyInitial('표층열치료'),'표');assert.equal(C.therapyInitial('  심층열치료'),'심');
 assert.equal(P.normalize({therapyView:'compact'}).therapyView,'compact');assert.equal(P.normalize({therapyView:'unknown'}).therapyView,'full');
 const css=fs.readFileSync(path.join(__dirname,'../src/appearance.css'),'utf8'),html=fs.readFileSync(path.join(__dirname,'../public/index.html'),'utf8');
 for(const part of ['.board-area.split-workspace','[data-therapy-view="compact"]','.quick-treatment-choice','.therapy-letter'])assert.ok(css.includes(part),part);
 for(const part of ['beds-region','therapyViewButton','bottom-grid'])assert.ok(html.includes(part),part);
});
