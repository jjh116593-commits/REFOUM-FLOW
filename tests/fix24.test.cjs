const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const {recordExport}=require('../server/record-export.cjs');
test('handoff exposes only completed eligible non-Free treatments; unfinished-only is not withdrawn',()=>{
 const date='2026-11-09',at=Date.parse(date+'T01:00:00Z'),patientId='p';
 const visit=id=>({id,patientId,admittedAt:at});
 const item=(id,visitId,therapyId,status,extra={})=>({id,visitId,therapyId,label:id,status,...extra});
 const data={visits:['done','pending','withdrawn'].map(visit),patients:[{id:patientId,name:'가상',chart:'0009'}],sessions:[
  item('m','done','manual','completed',{trackingMode:'check',manualCompletedAt:at+60000}),
  item('eswt','done','shockwave','completed',{recordedTimes:{start:at,end:at+600000}}),
  item('spray','done','spray','completed'),
  item('running','done','shockwave','running'),item('paused','done','manual','paused'),item('stop','done','spray','stopped'),
  item('free','done','manual','completed',{isFree:true}),item('heat','done','heat','completed'),
  item('notyet','pending','shockwave','ready'),
  item('deleted','withdrawn','manual','removed')
 ]};
 const r=recordExport(data,date,null);
 assert.deepEqual(r.groups.map(g=>g.visitId),['done']);
 assert.deepEqual(r.groups[0].cards.map(c=>c.sourceId),['m','eswt','spray']);
 assert.equal(r.groups[0].cards[0].data.startTime,'');
 assert.equal(r.groups[0].cards[0].data.endTime,'10:01');
 assert.equal(r.groups[0].cards[1].data.endTime,'10:10');
 assert.deepEqual(r.withdrawnVisits.map(v=>v.visitId),['withdrawn']);
});
test('admission suggestions modify only the visible form and preserve patient identity by ID',()=>{
 const src=fs.readFileSync(require.resolve('../src/admission-search.js'),'utf8');
 const nav=fs.readFileSync(require.resolve('../src/work-nav.js'),'utf8');
 const box={document:{addEventListener(){}},state:{patients:[{id:'p',name:'가상환자',chart:'0007'}]},workPrefs:{privacy:false},userCan:()=>true,selected:'other',esc:x=>x};
 vm.createContext(box);
 vm.runInContext(nav.slice(nav.indexOf('function receptionSearchNormalize'),nav.indexOf('function receptionTherapyPicker')),box);
 vm.runInContext(src,box);
 const values=Object.fromEntries(['popupName','popupChart','popupBody','popupPatientMatches','popupBodyMatches'].map(id=>['#'+id,{id,value:'',replaceChildren(){this.innerHTML=''},focus(){}}]));
 const form={id:'popupAdmitForm',dataset:{bed:'bed'},querySelector:id=>values[id]};
 const name=values['#popupName'];name.closest=()=>form;name.value='ㄱㅅㅎㅈ';
 box.updateAdmissionSearch({target:name});assert.match(values['#popupPatientMatches'].innerHTML,/0007/);
 box.admissionSearchAction('admit-pick-patient',{closest:()=>form,dataset:{id:'p'}});
 assert.equal(name.value,'가상환자');assert.equal(values['#popupChart'].value,'0007');
 const body=values['#popupBody'];body.closest=()=>form;body.value='목, ㅇㅊ ㅇㄲ';
 box.updateAdmissionSearch({target:body});assert.match(values['#popupBodyMatches'].innerHTML,/우측 어깨/);
 box.admissionSearchAction('admit-pick-body',{closest:()=>form,dataset:{value:'우측 어깨'}});
 assert.equal(body.value,'목, 우측 어깨');
});
