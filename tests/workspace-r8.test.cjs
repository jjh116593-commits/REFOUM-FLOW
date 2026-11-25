const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const L=require('../src/layout-model-r8.js');
const read=p=>fs.readFileSync(__dirname+'/../'+p,'utf8');
test('layout preferences reject domain data and preserve known order when new items appear',()=>{
 const saved=L.normalize({enabled:true,patient:{name:'synthetic'},board:'swap',summary:'panel',clock:'panel',panels:['journal','journal','removed'],menus:{groups:['patients','beds','patients'],'patient-name':['synthetic'],'items:beds:0':['bed-qr','unknown-action']}});
 assert.deepEqual(saved.panels,['journal','appointments','alerts']);
 assert.deepEqual(L.order(saved.menus.groups,['beds','patients','new-menu']),['patients','beds','new-menu']);
 assert.equal(saved.patient,undefined);assert.equal(saved.menus['patient-name'],undefined);
 assert.deepEqual(L.normalize(null),L.defaults());assert.equal(L.normalize({board:'anywhere',enabled:1}).enabled,false);
 assert.equal(L.normalize({board:'anywhere'}).board,'default');
 const persisted=JSON.parse(JSON.stringify(saved));assert.deepEqual(L.normalize(persisted),saved);
});
test('panel move and insertion are deterministic, maintain all panels, and do not mutate saved input',()=>{
 const before=['appointments','alerts','journal'];
 assert.deepEqual(L.move(before,'journal',-1),['appointments','journal','alerts']);
 assert.deepEqual(L.before(before,'journal','appointments'),['journal','appointments','alerts']);
 assert.deepEqual(L.move(before,'appointments',-1),before);assert.deepEqual(before,['appointments','alerts','journal']);
});
test('comparison fit retains every configured column and content; original export table stays unchanged',()=>{
 const source=read('src/journal-ui.js'),fn=source.slice(source.indexOf('function journalTable'),source.indexOf('function sideJournalHTML'));
 const escape=v=>String(v??'').replaceAll('&','&amp;').replaceAll('<','&lt;');
 const box={PTLayout8:L,J:{dateSpans:()=>new Map([[0,1]])},esc:escape,reportPatientName:(_id,v)=>escape(v)};vm.createContext(box);vm.runInContext(fn,box);
 const kinds=['date','number','chart','name','start','end',...Array(9).fill('therapy'),'body','staff','status','note'];
 const r={title:'가상 표',template:{mergeDates:true},columns:kinds.map((kind,i)=>({kind,id:'c'+i,width:20})),headers:kinds.map((k,i)=>k+i),rows:[{key:'synthetic',date:'2026-11-19',patientId:'synthetic',values:kinds.map((k,i)=>k==='note'?'긴 메모 <보존>':k==='chart'?'000123':'값'+i)}]};
 const original=box.journalTable(r),fit=box.journalTable(r,{fit:true});
 assert.equal((fit.match(/<th>/g)||[]).length,kinds.length);assert.equal((fit.match(/<td /g)||[]).length,kinds.length);
 assert.match(fit,/000123/);assert.match(fit,/긴 메모 &lt;보존>/);assert.match(fit,/r8-compare-table/);
 assert.match(original,/data-table clinic-register/);assert.match(original,/width:20ch;min-width:16ch/);
 assert.equal(box.journalTable(r),original);assert.equal(L.compareMinimum(r.columns),kinds.reduce((s,k)=>s+({date:44,number:28,chart:52,name:72,start:44,end:44,therapy:28,body:70,staff:54,status:54,note:84}[k]),0));
});
function adapter(){
 const events={},storage=new Map(),nodes={'#workspace8Editor':{remove(){}},'#r8Enabled':{}},classes=new Set();
 const box={PTLayout8:L,currentUser:{id:'staff-a'},frontdeskMode:false,manualWorkMode:false,deviceStorage:{getItem:k=>storage.get(k),setItem:(k,v)=>storage.set(k,v)},document:{addEventListener:(name,fn)=>events[name]=fn,querySelectorAll:()=>[],body:{classList:{remove:c=>classes.delete(c)}}},window:{addEventListener(){},scrollTo(){}},$:s=>nodes[s],splitPercent:55,SPLIT_KEY:'split',applySplitPercent(){},updateSplitBoardSizing(){},scheduleFitLines(){},dispatch(){throw Error('Domain command must not execute');},fetch(){throw Error('Network must not execute');}};
 vm.createContext(box);vm.runInContext(read('src/layout-r8.js'),box);vm.runInContext('workspace8Sync=()=>{}',box);return {box,storage,nodes,events};
}
test('preference scope separates users and modes; cancel restores split and sizes without storing preview',()=>{
 const {box,storage}=adapter();const key=box.workspace8Key();assert.match(key,/staff-a:therapy$/);
 box.frontdeskMode=true;assert.match(box.workspace8Key(),/staff-a:frontdesk$/);box.currentUser.id='staff-b';assert.notEqual(box.workspace8Key(),key);
 vm.runInContext("workspace8Scope='scope';workspace8Saved=PTLayout8.defaults();workspace8Draft={...PTLayout8.defaults(),enabled:true,board:'above'};workspace8Size={split:48,sizes:[],scroll:0};splitPercent=75;workspace8End(false)",box);
 assert.equal(box.splitPercent,48);assert.equal(storage.has('scope'),false);
 assert.equal(vm.runInContext('workspace8Draft',box),null);
});
test('save normalizes preferences and leaves failed drafts available; layout drag guard ignores patient drags',()=>{
 const {box,storage,events}=adapter();vm.runInContext("workspace8Scope='scope';workspace8Draft={...PTLayout8.defaults(),enabled:true,board:'above',patient:'omit'};workspace8End(true)",box);
 assert.equal(JSON.parse(storage.get('scope')).board,'above');assert.equal(JSON.parse(storage.get('scope')).patient,undefined);
 let stopped=false;events.drop({preventDefault(){stopped=true},stopImmediatePropagation(){stopped=true}});assert.equal(stopped,false);
 box.deviceStorage.setItem=()=>{throw Error('quota')};vm.runInContext("workspace8Draft={...PTLayout8.defaults(),enabled:true};workspace8End(true)",box);
 assert.ok(vm.runInContext('workspace8Draft',box));
});
test('a layout module drop uses only a whitelisted slot and never dispatches a clinical command',()=>{
 const {box,nodes,events}=adapter();vm.runInContext('workspace8Draft=PTLayout8.defaults()',box);
 const h={dataset:{r8Category:'module',r8Id:'board'}},start={closest:()=>({closest:()=>h})};let stopped=0,transfer;
 events.dragstart({target:start,stopImmediatePropagation(){stopped++},dataTransfer:{setData(k,v){transfer=[k,JSON.parse(v)]}}});
 const zone={dataset:{r8Zone:'top'}};for(const [id,value]of [['#r8Board','default'],['#r8Summary','default'],['#r8Clock','default']])nodes[id]={value};
 events.drop({target:{closest:s=>s==='[data-r8-zone]'?zone:null},preventDefault(){},stopImmediatePropagation(){stopped++}});
 assert.equal(transfer[0],'application/x-refoum-layout');assert.equal(stopped,2);assert.equal(nodes['#r8Board'].value,'above');
 assert.equal(vm.runInContext('workspace8Draft.board',box),'above');assert.equal(vm.runInContext('workspace8Drag',box),null);
});
