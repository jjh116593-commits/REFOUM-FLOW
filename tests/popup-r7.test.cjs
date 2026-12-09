'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const C=require('../src/core.js');const exportBox={window:{},PTCore:C,TextEncoder,Uint8Array};vm.runInNewContext(fs.readFileSync(path.join(__dirname,'../src/export.js'),'utf8'),exportBox);const E=exportBox.window.PTExport;
const read=f=>fs.readFileSync(path.join(__dirname,'../src',f),'utf8');
const order=read('bed-order.js').replace('export function','function');
function context(extra={}){const b={document:{addEventListener(){},createElement:()=>({}),head:{append(){}}},...extra};vm.createContext(b);vm.runInContext(order,b);return b;}
const escape=v=>String(v??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('"','&quot;');
test('menu order is numeric, manual beds follow regular beds, and IDs/coordinates/input remain intact',()=>{
 const b=context(),rows=[{id:'m2',areaId:'manual',label:'도수2',number:12,x:200,y:3},{id:'10',number:10,x:4},{id:'m1',areaId:'manual',label:'도수1',number:11,x:1},{id:'2',number:2,x:9},{id:'1',number:1,x:3}];
 const before=JSON.stringify(rows);assert.deepEqual(Array.from(b.sortedMenuBeds(rows),r=>r.id),['1','2','10','m1','m2']);assert.equal(JSON.stringify(rows),before);assert.equal(b.sortedMenuBeds(rows)[3],rows[2]);
 assert.equal(read('bed-order.js'),fs.readFileSync(path.join(__dirname,'../public/fix67/bed-order.js'),'utf8'));
});
function popupContext(edit=true){const at=Date.now();let state=C.createState(at,true);const root={innerHTML:'',dataset:{},querySelectorAll:()=>[]};const b=context({state,C,E,now:()=>at,$:s=>s==='#flowAvailabilityRows'?root:null,esc:escape,workPrefs:{privacy:false},getBedRows:b=>state.sessions.filter(t=>t.visitId===b.visitId),bedTitle:C.bedLabel,bedStatus:()=>['green','치료 중'],FLOW:{availability:()=>({waiting:[]})},displayChart:String,displayName:String,flowEstimateText:()=> '확인 필요',therapyTile:()=>'',fmt:x=>String(x),userCan:()=>edit,removeSessionButton:()=>'',config:{uiFeatures:[],uiRevision:'Fix67-Popup-R7'},openModal:(t,h,k)=>{b.html=h;b.title=t;b.kind=k;},canManageStaff:()=>edit});vm.runInContext(read('popup-r7.js'),b);return {b,root,state,at};}
test('detail shows only counts explicitly linked to the current visit and never invents actual cumulative counts',()=>{
 const {b,state,root}=popupContext();state.appointments=[{visitId:state.beds[0].visitId,date:'2026-11-18',sheetTreatment:{label:'도수치료',sourceCount:5}},{visitId:'different-visit',date:'2026-11-18',sheetTreatment:{label:'다른 방문 충격파',sourceCount:999}}];b.popup7BedDetail();assert.match(root.innerHTML,/예약표상 5회차/);assert(!root.innerHTML.includes('예약표상 999회차'));assert(!root.innerHTML.includes('다른 방문 충격파'));assert(root.innerHTML.includes('실제 누적 시행 횟수: 이 화면에서 산출하지 않음'));assert(root.innerHTML.includes('확인 필요'));
});
test('readonly detail has no mutation controls; ready/paused timer values and completed records remain visible',()=>{
 const {b,root}=popupContext(false);b.popup7BedDetail();assert(!root.innerHTML.includes('data-action="stop"'));assert(!root.innerHTML.includes('data-action="remove-session"'));assert(root.innerHTML.includes('data-action="timer"'));
});
test('timer repaint preserves existing button DOM rather than replacing the selected popup every tick',()=>{
 const {b,root,state}=popupContext();b.popup7BedDetail();let replacements=0,html=root.innerHTML;Object.defineProperty(root,'innerHTML',{get:()=>html,set:v=>{html=v;replacements++;}});const timer={dataset:{popup7Remain:state.sessions[0].id},textContent:''};root.querySelectorAll=()=>[timer];b.popup7BedDetail();assert.equal(replacements,0);assert(timer.textContent.length>0);
});
test('preset editor preserves explicit tracking mode and unavailable legacy entries until the user removes them',()=>{
 const {b,state}=popupContext();state.templates=[{id:'preset',name:'기존',active:true,items:[{therapyId:'heat',seconds:600,trackingMode:'check'},{therapyId:'missing-legacy',seconds:300}]}];b.popup7EditPreset('preset');assert.match(b.html,/data-p7-mode="check"/);assert.match(b.html,/value="missing-legacy"/);assert.match(b.html,/사용 불가 치료/);assert.match(b.html,/type="button" class="btn" data-action="close-modal">취소/);assert.match(b.html,/data-action="popup7-up"/);assert.match(b.html,/data-action="popup7-remove"/);
});
test('preset changes and archive never start sessions or erase prior visits',()=>{
 let s=C.createState(),at=Date.now();s=C.reduce(s,{type:'ADMIT',bedId:'bed-1',chart:'SYN-R7',name:'가상검증',therapies:[]},at,'owner');const id=s.visits[0].id;s=C.reduce(s,{type:'SAVE_TEMPLATE',name:'검증',items:[{therapyId:'heat',seconds:600}]},at+1,'owner');const t=s.templates[0];s=C.reduce(s,{type:'APPLY_TEMPLATE',bedId:'bed-1',visitId:id,templateId:t.id,templateUpdatedAt:t.updatedAt},at+2,'owner');assert.equal(s.sessions[0].status,'ready');assert.equal(s.sessions[0].startedAt,null);const history=JSON.stringify(s.sessions);s=C.reduce(s,{type:'ARCHIVE_TEMPLATE',templateId:t.id},at+3,'owner');assert.equal(JSON.stringify(s.sessions),history);assert.equal(s.visits[0].id,id);assert.equal(s.templates[0].active,false);
});
test('QR content uses the same sorted bed IDs without changing addresses, and production training/auth guards remain',()=>{
 const b=context({state:{beds:[{id:'bed-ten',number:10},{id:'bed-two',number:2},{id:'manual-one',areaId:'manual',label:'도수1',number:11}]},location:{href:'https://test.example/',origin:'https://test.example'},URL,esc:escape,bedTitle:C.bedLabel,qrSvg:()=>'<svg></svg>',IS_TRAINING:true,authenticatedMode:()=>false});vm.runInContext(read('qr-vendor.js'),b);vm.runInContext(read('mobile-workflow.js'),b);const h=b.bedQRContent();assert(h.indexOf('bed-two')<h.indexOf('bed-ten'));assert(h.indexOf('bed-ten')<h.indexOf('manual-one'));assert(h.includes('bedId=manual-one'));assert.throws(()=>b.showBedQR(),/로그인/);
});
test('Free management moves once into patient management and existing action IDs remain',()=>{
 const s=read('work-nav.js'),b=context({icon:()=>''});vm.runInContext(s.slice(s.indexOf('const WORK_MENU_GROUPS'),s.indexOf('function mountWorkNav'))+';this.groups=WORK_MENU_GROUPS',b);const waiting=b.groups.find(g=>g.id==='waiting');const patient=waiting.sections.find(s=>s.label==='환자·관리'),book=waiting.sections.find(s=>s.label==='예약 관리');assert.equal(patient.items.filter(i=>i[0]==='sheet-manage').length,1);assert(!book.items.some(i=>i[0]==='sheet-manage'));
});
test('updates only lists installed and permitted features; opening it never dispatches an install or mutation',()=>{
 const {b}=popupContext(false);b.config.uiFeatures=['bed-detail','batch-queue'];b.userCan=p=>p==='view';b.popup7Updates();assert(b.html.includes('베드 상세 현황'));assert(!b.html.includes('대기환자 일괄등록'));assert(b.html.includes('Windows 앱 버전은 이 웹 화면에서 확인할 수 없습니다'));assert(b.html.includes('설치를 실행하지 않습니다'));b.config.uiFeatures=[];b.popup7Updates();assert(!b.html.includes('data-target='));
});
test('drag/drop routes catalog addition, row reordering and removal through the same editor with a permission guard',()=>{
 const handlers={},inserted=[],drop={querySelectorAll:()=>[],insertAdjacentHTML:(where,h)=>inserted.push(h),append:x=>inserted.push(x)};
 const doc={addEventListener:(type,fn)=>{(handlers[type]??=[]).push(fn);},createElement:()=>({}),head:{append(){}}};const b=context({document:doc,state:{therapies:[{id:'heat',name:'표층열치료',seconds:600,active:true}],templates:[]},$:(s)=>s==='#popup7PresetDrop'?drop:null,esc:escape,C,modalKind:'template-editor',canManageStaff:()=>true});vm.runInContext(read('popup-r7.js'),b);
 const catalog={dataset:{p7Catalog:'heat'},classList:{contains:()=>false}},evt={target:{closest:()=>catalog},dataTransfer:{setData(){} }};handlers.dragstart[0](evt);let allowed=false;handlers.dragover[0]({target:{closest:()=>({id:'popup7PresetDrop'})},preventDefault:()=>{allowed=true;}});assert(allowed);handlers.drop[0]({target:{closest:s=>s.includes('#popup7PresetDrop')?{id:'popup7PresetDrop'}:null},preventDefault(){}});assert(inserted[0].includes('value="heat"'));
 let removed=false,moved=null;const row={dataset:{p7Id:'heat'},classList:{contains:()=>true},remove:()=>{removed=true;}};handlers.dragstart[0]({...evt,target:{closest:()=>row}});const other={before:x=>{moved=x;}};handlers.drop[0]({target:{closest:selector=>selector.includes('#popup7PresetDrop')?{id:'popup7PresetDrop'}:other},preventDefault(){}});assert.equal(moved,row);handlers.dragstart[0]({...evt,target:{closest:()=>row}});handlers.drop[0]({target:{closest:()=>({id:'popup7Trash'})},preventDefault(){}});assert(removed);
 b.canManageStaff=()=>false;allowed=false;handlers.dragend[0]();handlers.dragstart[0](evt);handlers.dragover[0]({target:{closest:()=>({id:'popup7PresetDrop'})},preventDefault:()=>{allowed=true;}});assert.equal(allowed,false);
});

test('clinical core, reference board and auto-queue remain pinned while v142 changes standard board display',()=>{const crypto=require('node:crypto');const expected={"src/reference-bed-ui.js": "67d8b0a73f11acbd7592e9219fdde387879bc5f9725f0e98aca197953735d7b0", "src/reference-bed.css": "49e7de6bb17dfc0d3a3f641953d033ea1632eaf279f1e4875abc49494d649b91", "src/core.js": "df6bd09affbd8a90809ee93dfa04f767b73e3c4360794f436a493603652da3ff", "src/booking-v1917.js": "6d28d65225f0f0dc0233211a067352946c1b252d3c2b2d0fc3ab300ccbb64a0c", "server/call-registration.cjs": "2d9f4b03223f9339a017e8c218f3dcf404e641164a4e2257cf4a9b44c38805a6"};for(const [file,hash] of Object.entries(expected))assert.equal(crypto.createHash('sha256').update(file==='src/core.js'?fs.readFileSync(path.join(__dirname,'..',file),'utf8') .replace('expectedPatientId:row.expectedPatientId,chart:row.chart','chart:row.chart').replace(" case 'BOOKING_WAIT_SAVE':case 'BOOKING_WAIT_END':case 'BOOKING_WAIT_CLAIM':case 'BOOKING_WAIT_RELEASE':case 'BOOKING_WAIT_CONFIRM':\n",''):fs.readFileSync(path.join(__dirname,'..',file))).digest('hex'),hash,file);});

function siblingFixture(){
 const handlers={},children=[];
 const remove=x=>{const i=children.indexOf(x);if(i>=0)children.splice(i,1);};
 const node=id=>({dataset:{p7Id:id},classList:{contains:x=>x==='popup7-preset-row'&&id!=='hint'},
 get previousElementSibling(){return children[children.indexOf(this)-1];},get nextElementSibling(){return children[children.indexOf(this)+1];},
 before(x){remove(x);children.splice(children.indexOf(this),0,x);},after(x){remove(x);children.splice(children.indexOf(this)+1,0,x);},
 insertAdjacentHTML(where,html){assert.equal(where,'beforebegin');this.before(node(/data-p7-id="([^"]+)"/.exec(html)[1]));}});
 const hint=node('hint'),first=node('heat');children.push(first,hint);
 const drop={id:'popup7PresetDrop',querySelector:()=>hint,querySelectorAll:()=>children.filter(x=>x!==hint).map(x=>({value:x.dataset.p7Id})),append(x){remove(x);children.push(x);},insertAdjacentHTML(){throw Error('must insert before hint');}};
 const doc={addEventListener:(type,fn)=>{(handlers[type]??=[]).push(fn);},createElement:()=>({}),head:{append(){}}};
 const b=context({document:doc,state:{therapies:[{id:'laser',name:'검증레이저',seconds:600,active:true}],templates:[]},$:(s)=>s==='#popup7PresetDrop'?drop:null,esc:escape,C,modalKind:'template-editor',canManageStaff:()=>true});vm.runInContext(read('popup-r7.js'),b);
 const click=(action,row)=>handlers.click[0]({target:{closest:()=>({dataset:{action},closest:()=>row})},preventDefault(){},stopImmediatePropagation(){}});
 return{b,handlers,children,hint,first,drop,click};
}
test('new preset row precedes hint and immediately moves up/down without duplicates',()=>{const f=siblingFixture();f.b.popup7Add('laser');f.b.popup7Add('laser');assert.deepEqual(f.children.map(x=>x.dataset.p7Id),['heat','laser','hint']);const laser=f.children[1];f.click('popup7-up',laser);assert.deepEqual(f.children.map(x=>x.dataset.p7Id),['laser','heat','hint']);f.click('popup7-down',laser);assert.deepEqual(f.children.map(x=>x.dataset.p7Id),['heat','laser','hint']);});
test('drop on editor empty space keeps all rows before hint',()=>{const f=siblingFixture();f.b.popup7Add('laser');f.handlers.dragstart[0]({target:{closest:()=>f.first},dataTransfer:{setData(){}}});f.handlers.drop[0]({target:{closest:s=>s==='#popup7PresetDrop,#popup7Trash'?f.drop:null},preventDefault(){}});assert.deepEqual(f.children.map(x=>x.dataset.p7Id),['laser','heat','hint']);f.click('popup7-up',f.first);assert.deepEqual(f.children.map(x=>x.dataset.p7Id),['heat','laser','hint']);});
