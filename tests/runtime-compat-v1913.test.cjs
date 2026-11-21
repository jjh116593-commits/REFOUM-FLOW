'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const ROOT=path.resolve(__dirname,'..');
function setup(){
 const html=fs.readFileSync(path.join(ROOT,'public/index.html'),'utf8');
 const scripts=[...html.matchAll(/<script[^>]*>([\s\S]*?)<\/script>/g)].map(m=>m[1]);
 for(const script of scripts)new vm.Script(script);
 const box={Blob,TextEncoder,TextDecoder,Uint8Array,DataView,URL,console,crypto:require('node:crypto').webcrypto};box.window=box;vm.createContext(box);
 for(const script of scripts.slice(0,-1))vm.runInContext(script,box);
 return {html,scripts,box,app:scripts.at(-1)};
}
function renderHarness(env){
 const b=env.box,n=Date.now();b.C=b.PTCore;b.E=b.PTExport;b.P=b.PTPresentation;b.state=b.C.createState(n);b.now=()=>n;
 b.document={addEventListener(){},activeElement:null};b.displayPrefs=b.P.normalize();b.PTEfficiency=require('../src/efficiency-v1971.js');b.PTWorkNext=require('../src/work-next.js');b.manualWorkMode=false;b.stationName=x=>b.C.areaName(b.state,x);b.booted=true;b.authenticatedMode=()=>false;b.currentUser=null;b.userCan=()=>true;b.workPrefs={privacy:false};b.drag=false;b.layout='grid';b.selected='bed-1';b.esc=x=>String(x??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 b.icon=()=>'<svg aria-hidden="true"></svg>';b.displayName=x=>x;b.displayChart=x=>x;b.fmt=x=>String(x);b.time=x=>String(x);b.canManageStaff=()=>true;b.removeSessionButton=()=>'';b.policyBedBadges=()=>'';
 b.elements=new Map();b.$=selector=>{if(!b.elements.has(selector))b.elements.set(selector,{innerHTML:'',style:{},classList:{add(){},remove(){},toggle(){}},querySelectorAll:()=>[],querySelector:()=>null,insertAdjacentHTML(){}});return b.elements.get(selector);};
 b.deviceStorage={getItem:()=>null};const call=fs.readFileSync(path.join(ROOT,'src/queue-call-ui.js'),'utf8');vm.runInContext(call.slice(call.indexOf('function workspacePreference('),call.indexOf('function applyWorkspaceBranding(')),b);vm.runInContext(call.slice(call.indexOf('function workspaceBedIcon(')),b); b.$$=()=>[];for(const file of ['efficiency-ui-v1971.js','reference-bed-ui.js','care-areas-v1943.js','timeline-away-ui.js','work-next-ui.js','bed-board-ui.js'])vm.runInContext(fs.readFileSync(path.join(ROOT,'src',file),'utf8'),b);for(const f of ['paintEfficiency','decorateBedSummaries','decorateNextBeds','paintEquipment','applyPresentation','renderWaitingDock','renderServiceExtras','updateSplitBoardSizing','scheduleFitLines'])b[f]=()=>{};
 const parts=[['function bedTitle(','function favoriteTherapies('],['function getBedRows(','function renderWaitingDock('],['function sessionAttrs(','function showCheckDetail('],['function renderBoard(','function renderKpis(']];
 for(const [start,end] of parts){const i=env.app.indexOf(start),j=env.app.indexOf(end,i);assert(i>=0&&j>i,start);vm.runInContext(env.app.slice(i,j),b);}
 return b;
}
test('all compiled scripts parse; every compiled C/P method call resolves to a real function',()=>{
 const {app,box}=setup();for(const [alias,api] of [['C',box.PTCore],['P',box.PTPresentation]]){
  const names=new Set([...app.matchAll(new RegExp('\\b'+alias+'\\.(\\w+)\\s*\\(','g'))].map(m=>m[1]));assert(names.size>5);
  for(const name of names)assert.equal(typeof api[name],'function',alias+'.'+name);
 }
});
test('actual compiled renderer creates all eight empty bed cards without changing saved state',()=>{const b=renderHarness(setup()),before=JSON.stringify(b.state);b.renderBoard();const html=b.$('#board').innerHTML;assert.equal((html.match(/<article class="bed-card /g)||[]).length,8);assert.match(html,/1번 베드/);assert.equal(JSON.stringify(b.state),before);});
test('actual compiled renderer handles saved custom bed names, timer/manual treatments and individual Free',()=>{
 const b=renderHarness(setup());b.state=b.C.reduce(b.state,{type:'RENAME_BED',bedId:'bed-1',label:'창가 & A'},b.now());
 b.state=b.C.reduce(b.state,{type:'ADMIT',bedId:'bed-1',chart:'TEST-001',name:'가상검증환자',therapies:[{therapyId:'heat'},{therapyId:'laser'},{therapyId:'ion'},{therapyId:'deep'}]},b.now());
 const visit=b.state.visits[0],ion=b.state.sessions.find(t=>t.therapyId==='ion');
 b.state=b.C.reduce(b.state,{type:'START',sessionId:b.state.sessions[0].id},b.now());
 b.state=b.C.reduce(b.state,{type:'SET_SESSION_FREE',sessionId:ion.id,visitId:visit.id,patientId:visit.patientId,isFree:true,reason:'가상처방 검증'},b.now(),'tester');
 const before=JSON.stringify(b.state);b.renderBoard();const html=b.$('#board').innerHTML;
 assert.match(html,/창가 &amp; A/);assert.match(html,/가상검증환자/);assert.match(html,/therapy-letter/);assert.match(html,/data-tracking="check"/);assert.match(html,/timer running/);assert.equal((html.match(/class="therapy-row(?: |")/g)||[]).length,4);assert.equal(JSON.stringify(b.state),before);
 const report=b.PTJournal.build(b.state,b.C.day(b.now()));assert.match(JSON.stringify(report),/Free|F/);
});
test('the exact historical bedLabel failure is reproducible when the method is absent',()=>{const b=renderHarness(setup());delete b.C.bedLabel;assert.throws(()=>b.renderBoard(),/C.bedLabel is not a function/);});
test('staff actions and their lexical dependencies are bundled inside the same application closure',()=>{
 const {scripts,app}=setup();assert(app.includes("(function(){'use strict';"));assert(app.includes('const C=PTCore'));assert(app.includes('function staffToolsEsc('));assert(app.includes('async function staffAction('));assert(app.indexOf('function staffToolsEsc(')<app.indexOf('init().catch(fail);'));
 assert(!scripts.slice(0,-1).some(s=>s.includes('function staffToolsEsc(')));
});
test('all safety actions are bundled and release header matches package version',()=>{const {app,html}=setup();assert(app.includes("const RELEASE_VERSION='"+require('../package.json').version+"'"));for(const name of ['safetyAction','safetySubmit','showTrash','queueWaitHTML','updateWaitBadges','pollSafetyBackup','safetyToolbar'])assert.match(app,new RegExp('function '+name+'\\('));assert(!html.includes('/*__SAFETY_UI__*/'));});
test('trash/history render escaped stored text; queue badge applies shared threshold',()=>{const env=setup(),b=renderHarness(env);b.document={addEventListener(){}};b.userCan=()=>true;b.canManageStaff=()=>true;b.openModal=(title,body)=>{b.modalBody=body;};b.state=b.C.reduce(b.state,{type:'ADMIT',bedId:'bed-1',chart:'XSS',name:'<script>bad</script>',therapies:[{therapyId:'ion'}]},b.now());const v=b.state.visits[0];b.state=b.C.reduce(b.state,{type:'DELETE_VISIT',patientId:v.patientId,visitId:v.id,confirmedChart:'XSS',reason:'<img src=x>',expectedRevision:b.state.revision},b.now());vm.runInContext(fs.readFileSync(path.join(ROOT,'src/safety-ui-v1916.js'),'utf8'),b);b.showTrash();assert(!b.modalBody.includes('<script>bad'));assert.match(b.modalBody,/&lt;img/);const html=b.queueWaitHTML({id:'q',createdAt:b.now()-21*60000,lastCalledAt:b.now()-60000});assert.match(html,/대기 확인/);assert.match(html,/호출 후 1분/);});
test('custom UI is bundled, supports three designs and safely renders pending names',()=>{const env=setup(),b=renderHarness(env);b.document={documentElement:{dataset:{}},addEventListener(){}};b.deviceStorage={getItem:()=> 'focus'};b.canManageStaff=()=>true;vm.runInContext(fs.readFileSync(path.join(ROOT,'src/custom-ui-v1917.js'),'utf8'),b);b.initBedDesign();assert.equal(b.document.documentElement.dataset.bedDesign,'focus');assert.equal((b.bedDesignControls().match(/data-action="bed-design"/g)||[]).length,3);b.state=b.C.reduce(b.state,{type:'IMPORT_PASTED_APPOINTMENTS',rows:[{date:b.C.day(b.now()),time:'09:00',name:'<img src=x>',chart:''}]},b.now());const html=b.pendingBookingHTML(b.C.day(b.now()));assert.match(html,/&lt;img/);assert(!html.includes('<img src=x>'));for(const name of ['customAction','customSubmit','loadCustomAlarm','bookingControls'])assert.match(env.app,new RegExp('function '+name+'\\('));});
test('handover badge renders on current visit only when eligible',()=>{const b=renderHarness(setup());b.state=b.C.reduce(b.state,{type:'ADMIT',bedId:'bed-1',chart:'A',name:'가상'},b.now());b.state=b.C.reduce(b.state,{type:'ADD_HANDOVER',patientId:b.state.patients[0].id,text:'가상 인계',nextVisitOnly:false,expectedRevision:b.state.revision},b.now());b.renderBoard();assert.match(b.$('#board').innerHTML,/미확인 인계 1건/);});
test('ops forms and private inbox hooks are bundled in the app closure',()=>{const {app}=setup();for(const name of ['opsAction','opsSubmit','showReschedule','showHandover','showPersistentInbox','updateConnectionBanner','paintLoadBoard'])assert.match(app,new RegExp('function '+name+'\\('));assert.match(app,/if\(await opsSubmit\(f\)\)return/);});
test('connection warning distinguishes stale reads from actual last write and stays visible while saving',()=>{const env=setup(),b=env.box,els=new Map();b.$=key=>{if(!els.has(key))els.set(key,{dataset:{},before(){},innerHTML:'',hidden:false});return els.get(key);};Object.assign(b,{booted:true,config:{mode:'local-secure'},IS_TRAINING:false,online:false,lastSync:Date.now()-30000,storageFailure:'',busy:false,currentUser:{id:'u'},authenticatedMode:()=>true,esc:x=>String(x),E:{timestamp:()=> '검증시각'},document:{createElement:()=>({setAttribute(){},dataset:{}})}});vm.runInContext(fs.readFileSync(path.join(ROOT,'src/operations-ui-v1918.js'),'utf8'),b);b.updateConnectionBanner();assert.match(b.$('#connectionAlert').innerHTML,/서버 연결 확인 필요/);assert.match(b.$('#connectionAlert').innerHTML,/아직 없음/);b.online=true;b.lastSync=Date.now();b.busy=true;b.updateConnectionBanner();assert.equal(b.$('#connectionAlert').hidden,false);assert.match(b.$('#connectionAlert').innerHTML,/저장하고/);b.busy=false;b.updateConnectionBanner();assert.equal(b.$('#connectionAlert').hidden,true);});
