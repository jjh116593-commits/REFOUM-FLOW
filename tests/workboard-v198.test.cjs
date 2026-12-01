'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const root=path.resolve(__dirname,'..'),C=require('../src/core.js');
const globals={window:{},PTCore:C,Blob,TextEncoder,Uint8Array,DataView};vm.createContext(globals);
for(const f of ['export','journal']){vm.runInContext(fs.readFileSync(path.join(root,'src',f+'.js'),'utf8'),globals);if(f==='export'){globals.PTExport=globals.window.PTExport;globals.window.PTCore=C;}}
const J=globals.window.PTJournal,N=Date.parse('2026-10-12T00:00:00.000Z'),date=C.day(N);
const send=(s,c,ms=N)=>C.reduce(s,c,ms,'virtual-test');
const label=(report,title)=>{const index=report.headers.indexOf(title);assert.ok(index>=0,`missing ${title}`);return report.rows[0].values[index];};
test('multiple distinct waiting patients retain separate IDs, are shown to the workflow and admitted independently',()=>{
 let s=C.createState(N);for(let i=1;i<=15;i++)s=send(s,{type:'QUEUE_ADD',chart:`FAKE-${i}`,name:`가상${i}`,body:'예시'},N+i);
 assert.equal(s.queue.filter(q=>q.status==='waiting').length,15);assert.equal(new Set(s.queue.map(q=>q.id)).size,15);
 const third=s.queue[2];s=send(s,{type:'ADMIT',queueId:third.id,bedId:'bed-3',chart:third.chart,name:third.name},N+100);
 assert.equal(s.queue.filter(q=>q.status==='waiting').length,14);assert.equal(s.queue.find(q=>q.id===third.id).status,'admitted');
 assert.throws(()=>send(s,{type:'QUEUE_ADD',chart:'FAKE-1',name:'가상1'},N+101),/이미/);
 C.validate(s);
});
test('IFC defaults to 기타 as 간섭파 O; deep heat column remains independent and raw sessions unchanged',()=>{
 let s=send(C.createState(N),{type:'ADMIT',bedId:'bed-1',chart:'FAKE-J1',name:'가상치료',therapies:[{therapyId:'ifc'},{therapyId:'deep'}]});
 const ifc=s.sessions.find(t=>t.therapyId==='ifc'),before=JSON.stringify(s.sessions);
 let r=J.build(s,date);assert.equal(label(r,'심층열'),'미체크');assert.match(label(r,'기타'),/간섭파 미체크/);
 s=send(s,{type:'MARK_PERFORMED',sessionId:ifc.id,visitId:ifc.visitId},N+60000);
 r=J.build(s,date);assert.equal(label(r,'심층열'),'미체크');assert.match(label(r,'기타'),/간섭파 O/);
 assert.equal(s.sessions.filter(t=>t.therapyId==='ifc').length,1);assert.equal(s.sessions.find(t=>t.id===ifc.id).label,'간섭파치료');
 const deep=s.sessions.find(t=>t.therapyId==='deep');s=send(s,{type:'MARK_PERFORMED',sessionId:deep.id,visitId:deep.visitId},N+120000);
 r=J.build(s,date);assert.equal(label(r,'심층열'),'O');assert.match(label(r,'기타'),/간섭파 O/);
 assert.equal(before.includes('간섭파치료'),true);C.validate(s);
});
test('clinic chooses laser or deep-heat journal column for IFC via explicit therapy mapping only',()=>{
 let s=send(C.createState(N),{type:'ADMIT',bedId:'bed-1',chart:'FAKE-J2',name:'가상치료',therapies:[{therapyId:'ifc'}]});
 const ifc=s.sessions[0];s=send(s,{type:'MARK_PERFORMED',sessionId:ifc.id,visitId:ifc.visitId},N+2500);
 const tpl=C.defaultRecordTemplate();tpl.columns.find(c=>c.id==='therapy-laser').therapyIds.push('ifc');
 let r=J.build(s,date,date,N+9000,{template:tpl});assert.equal(label(r,'레이저'),'O');assert.doesNotMatch(label(r,'기타'),/간섭파/);
 tpl.columns.find(c=>c.id==='therapy-laser').therapyIds=['laser'];tpl.columns.find(c=>c.id==='therapy-deep').therapyIds.push('ifc');
 r=J.build(s,date,date,N+9000,{template:tpl});assert.equal(label(r,'심층열'),'O');assert.doesNotMatch(label(r,'기타'),/간섭파/);
 const defaultResult=J.build(s,date);assert.match(J.tsv(defaultResult),/간섭파 O/);
});
test('UI includes flex-separated check icon and split view one-dock movement without changing app clinical schema',()=>{
 const a=fs.readFileSync(path.join(root,'src/app.js'),'utf8'),css=fs.readFileSync(path.join(root,'src/appearance.css'),'utf8'),ux=fs.readFileSync(path.join(root,'src/ux-v12.js'),'utf8'),j=fs.readFileSync(path.join(root,'src/journal-ui.js'),'utf8'),features=fs.readFileSync(path.join(root,'src/features.js'),'utf8');
 assert.match(css,/\.manual-slash\{position:static;/);assert.match(css,/\.board-area\.split-workspace \.board\{display:grid/);
 assert.match(ux,/right\.insertBefore\(dock,right\.firstElementChild\)/);assert.match(ux,/updateSplitBoardSizing/);
 assert.match(a,/function splitTherapiesHTML/);assert.match(a,/function splitTherapyChip/);assert.match(j,/function sideJournalHTML/);assert.match(features,/function showDischarge/);assert.match(features,/id="stopReason" required/);
 assert.equal(C.VERSION,4);
});
