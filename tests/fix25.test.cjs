const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const P=require('../src/presentation.js');
const read=f=>fs.readFileSync(__dirname+'/../'+f,'utf8');
const journal=read('src/journal-ui.js'),workflow=read('src/workflow-fix19.js');
function setup(){
 const fields={};
 const box={PTLayout8:require('../src/layout-model-r8.js'),workspace8CompareMeasure(){box.measures=(box.measures||0)+1;},P,C:{services:{kind:t=>t.kind},trackingMode:t=>t.mode,checked:t=>t.checked,validDate:d=>/^2026-11-\d\d$/.test(d),day:()=> '2026-11-10'},displayPrefs:{dailyPatientCounts:[]},now:()=>0,workPrefs:{privacy:true},state:{},modalKind:'report',reportMode:'journal',reportDate:'2026-11-03',journalRange:()=>({from:'2026-11-03',to:'2026-11-07'}),screenOptions:()=>'',esc:x=>x,$:s=>fields[s],openModal(...args){box.modal=args},journalTable:d=>'일지 '+d.from,legacyJournalHTML:(d,_,mask)=>'과거 일지 '+d+' '+mask,
  J:{build(_s,d,_to,_now,o){return {from:d,to:d,privacy:o.privacy,columns:[],rows:d==='2026-11-07'?[{patientId:'a',sessions:[]},{patientId:'b',sessions:[]}]:[{patientId:'a',sessions:[]}]};}}
 };
 vm.createContext(box);
 vm.runInContext(journal.slice(journal.indexOf('function dailyJournalPatientCounts'),journal.indexOf('function renderReport')),box);
 vm.runInContext(workflow.slice(workflow.indexOf('function work19Compare'),workflow.indexOf('function work19Form')),box);
 return {box,fields};
}
test('daily arrivals are visible with no optional counters and repeated visits count once',()=>{
 const {box}=setup(),report={from:'2026-11-03',to:'2026-11-03',rows:[
  {patientId:'a',sessions:[{kind:'manual',status:'completed',mode:'check',checked:true}]},
  {patientId:'a',sessions:[]},{patientId:'b',sessions:[]}
 ]};
 assert.match(box.dailyPatientCountsHTML(report),/일일 내원 <strong>2명/);
 assert.match(box.dailyPatientCountsHTML({...report,rows:[]}),/일일 내원 <strong>0명/);
 box.displayPrefs={dailyPatientCounts:['total','manual'],dailyPatientBasis:'performed'};
 const html=box.dailyPatientCountsHTML(report);
 assert.match(html,/내원 <strong>2명/);
 assert.match(html,/총 물리치료 <strong>1명/);
 assert.match(html,/도수 <strong>1명/);
});
test('compare opens from visible journal routes, seeds selected dates, and keeps the archive separate',()=>{
 const {box,fields}=setup();
 box.work19Compare();assert.equal(box.measures,1);
 assert.match(box.modal[1],/id="work19DateA" value="2026-11-03"/);
 assert.match(box.modal[1],/id="work19DateB" value="2026-11-07"/);
 fields['#work19Compare']={dataset:{},style:{setProperty(){}}};fields['#work19DateA']={value:'2026-11-03'};fields['#work19DateB']={value:'2026-11-07'};fields['#work19Basis']={value:'registered'};
 box.work19PaintCompare();
 const html=fields['#work19Compare'].innerHTML;
 assert.match(html,/차이 \(오른쪽 − 왼쪽\)/);assert.match(html,/\+1명/);
 assert.match(html,/과거 일지 2026-11-03 true/);
 fields['#work19DateB'].value='';box.work19PaintCompare();assert.match(fields['#work19Compare'].textContent,/두 날짜/);
 assert.match(read('public/index.html'),/id="dailyPatientCounts"[\s\S]{0,140}data-action="work19-compare"/);
 assert.match(journal,/report-export-buttons"><button[^>]*data-action="work19-compare"/);
});
