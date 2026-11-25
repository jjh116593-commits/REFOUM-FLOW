'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const {tracker,setup,normalize}=require('../public/quick-layout.js');

test('only a semantically changed item is highlighted for 2.5 seconds',()=>{
 let now=2000;
 const events=tracker(()=>now);
 const first={id:'bed1',visitId:'visit1',therapies:[{id:'a',status:'running',deadlineAt:10000}]};
 const second={id:'bed2',visitId:'visit2',therapies:[{id:'b',status:'ready'}]};
 events.update([first,second],[]);
 assert(!events.marked('bed','bed1'));
 events.update([{...first,therapies:[{...first.therapies[0],deadlineAt:11000}]},second],[]);
 assert(!events.marked('bed','bed1'));
 events.update([{...first,therapies:[{id:'a',status:'completed'}]},second],[{id:'new',status:'waiting'}]);
 assert(events.marked('bed','bed1'));assert(!events.marked('bed','bed2'));assert(events.marked('queue','new'));
 now+=2499;assert(events.marked('bed','bed1'));
 now++;assert(!events.marked('bed','bed1'));assert(!events.marked('queue','new'));
});

test('a move marks both beds, while a reconnect sets a fresh baseline',()=>{
 const events=tracker();
 events.update([{id:'a',visitId:'v'},{id:'b'}],[{id:'q',status:'waiting',response:'pending'}]);
 events.update([{id:'a'},{id:'b',visitId:'v'}],[{id:'q',status:'waiting',response:'hold'}]);
 assert(events.marked('bed','a'));assert(events.marked('bed','b'));assert(events.marked('queue','q'));
 events.reset();
 events.update([{id:'a',visitId:'other'},{id:'b'}],[{id:'r',status:'waiting'}]);
 assert(!events.marked('bed','a'));assert(!events.marked('bed','b'));assert(!events.marked('queue','r'));
});

test('saved geometry is bounded and invalid preferences recover to defaults',()=>{
 assert.deepEqual(normalize({zoom:900,text:-1,padding:5,info:'bad',ratio:4,fallback:'queue'}),
  {zoom:120,text:90,padding:5,density:'standard',info:'auto',quiet:false,view:'both',fallback:'queue',ratio:25});
 assert.equal(normalize({zoom:'unknown'}).zoom,100);
});

function workspaceFixture(){
 const html=fs.readFileSync(path.join(__dirname,'../public/signal.html'),'utf8');
 function node(){
  return {dataset:{},style:{setProperty(k,v){this[k]=v;}},listeners:{},open:false,
   attributes:{},setAttribute(k,v){this.attributes[k]=v;},focus(){this.focused=true;},setPointerCapture(){},
   addEventListener(k,listener){this.listeners[k]=listener;},
   getBoundingClientRect(){return {left:0,width:800};},
   show(){this.open=true;},close(){this.open=false;this.listeners.close?.();},
   click(){this.onclick?.();}};
 }
 const nodes=Object.fromEntries([...html.matchAll(/id="([^"]+)"/g)].map(([,id])=>[id,node()]));
 const main=node();
 const form=nodes.quickLayoutForm,ws=nodes.quickWorkspace,bar=nodes.quickLayoutBar;
 const inputs=Object.fromEntries(['zoom','text','padding','density','info','quiet'].map(name=>[name,node()]));
 form.elements={namedItem:name=>inputs[name]};
 const tabs=Object.fromEntries(['bed','queue','both'].map(view=>[view,{...node(),dataset:{quickView:view}}]));
 bar.querySelectorAll=()=>Object.values(tabs);
 const local=new Map();let resize;
 globalThis.localStorage={setItem:(k,v)=>local.set(k,v),getItem:k=>local.get(k)};
 globalThis.ResizeObserver=class{constructor(cb){resize=width=>cb([{contentRect:{width}}]);}observe(){}};
 const layout=setup({getElementById:id=>nodes[id],querySelector:()=>main});
 layout.account('staff-a');
 return {nodes,main,form,ws,inputs,tabs,layout,resize,local,preference:()=>JSON.parse(local.get('refoum-quick-layout:staff-a')||'{}')};
}

test('live preview is reversible, saving persists, and another account has independent settings',()=>{
 const {nodes,form,ws,inputs,layout,preference}=workspaceFixture();
 nodes.quickLayoutOpen.click();
 inputs.zoom.value=120;inputs.text.value=115;inputs.padding.value=11;inputs.density.value='detailed';inputs.quiet.checked=true;form.oninput();
 assert.equal(ws.style['--quick-scale'],1.2);assert.equal(ws.dataset.density,'detailed');assert.equal(ws.dataset.quiet,'true');assert.equal(preference().zoom,undefined);
 nodes.quickLayoutCancel.click();assert.equal(ws.style['--quick-scale'],1);
 nodes.quickLayoutOpen.click();inputs.zoom.value=80;form.oninput();form.onsubmit({preventDefault(){}});
 assert.equal(preference().zoom,80);assert.equal(ws.style['--quick-scale'],.8);
 nodes.quickLayoutOpen.click();nodes.quickLayoutReset.click();assert.equal(ws.style['--quick-scale'],1);nodes.quickLayoutClose.click();
 assert.equal(ws.style['--quick-scale'],.8);
 layout.account('staff-b');assert.equal(ws.style['--quick-scale'],1);
 layout.account('staff-a');assert.equal(ws.style['--quick-scale'],.8);
});

test('split drag and keyboard adjustment persist and narrow screens remember their active tab',()=>{
 const {nodes,main,ws,tabs,layout,resize,preference}=workspaceFixture();
 resize(800);assert.equal(ws.dataset.view,'both');
 const handle=nodes.quickSplitter;
 handle.onpointerdown({button:0,pointerId:2,preventDefault(){}});handle.onpointermove({pointerId:2,clientX:480});
 assert.equal(ws.style['--quick-ratio'],'60%');assert.equal(preference().ratio,undefined);
 handle.onlostpointercapture({pointerId:2});assert.equal(preference().ratio,60);
 handle.onkeydown({key:'ArrowLeft',preventDefault(){}});assert.equal(preference().ratio,58);
 resize(400);assert.equal(ws.dataset.view,'bed');tabs.queue.click();assert.equal(ws.dataset.view,'queue');
 assert.equal(preference().view,'both');assert.equal(preference().fallback,'queue');
 resize(800);assert.equal(ws.dataset.view,'both');
 nodes.quickFocus.onchange({target:{value:'tasks'}});assert.equal(main.dataset.quickFocus,'tasks');assert.equal(ws.dataset.view,'tasks');
 nodes.quickFocusExit.click();assert.equal(ws.dataset.view,'both');assert.equal(main.dataset.quickFocus,'');
 layout.metrics([{id:'a',visitId:'v',therapies:[{status:'running',deadlineAt:61000},{status:'running',deadlineAt:500}]}],[{id:'q'}],1000);
 assert.equal(nodes.quickNearCount.textContent,'2분 내 종료 1건');assert.equal(nodes.quickBedCount.textContent,'베드 1/1');
 layout.offline();assert.equal(nodes.quickBedCount.textContent,'베드 —');
});
