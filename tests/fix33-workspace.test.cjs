'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const read=n=>fs.readFileSync(__dirname+'/../src/'+n,'utf8');
test('bed icon choices render distinct safe SVG and unknown preferences fall back',()=>{
 const saved=new Map();const b={deviceStorage:{getItem:k=>saved.get(k)},document:{body:{classList:{toggle:(k,v)=>b.hidden=v}}}};
 const s=read('queue-call-ui.js');vm.runInNewContext(s.slice(s.indexOf('function workspacePreference')),b);
 const icons=new Set();for(const choice of ['standard','cushion','table','recliner']){saved.set('refoum-bed-icon',choice);const svg=b.workspaceBedIcon();assert.match(svg,/viewBox="0 0 24 24"/);icons.add(svg);}assert.equal(icons.size,4);
 saved.set('refoum-bed-icon','<script>');assert.equal(b.workspaceBedIcon(),[...icons][0]);
 saved.set('refoum-hide-board-brand','yes');b.applyWorkspaceBranding();assert.equal(b.hidden,true);saved.delete('refoum-hide-board-brand');b.applyWorkspaceBranding();assert.equal(b.hidden,false);
});
test('popup chat drag clamps to viewport, ignores buttons and does not drag sidebar',()=>{
 const events={};const handle={style:{},addEventListener:(k,f)=>events[k]=f,setPointerCapture(){}};
 const el={dataset:{layout:'popup'},style:{},offsetWidth:400,offsetHeight:500,querySelector:()=>handle,getBoundingClientRect:()=>({left:100,top:60})};
 const s=read('staff-tools.js'),a=s.indexOf(" const handle=el.querySelector('.staff-chat-heading');"),z=s.indexOf(' const w={el,status:',a);
 vm.runInNewContext(s.slice(a,z),{el,innerWidth:900,innerHeight:700});
 const event=(x,y,button=false)=>({button:0,pointerId:1,clientX:x,clientY:y,target:{closest:()=>button},preventDefault(){}});
 events.pointerdown(event(110,70));events.pointermove(event(2000,2000));assert.equal(el.style.left,'500px');assert.equal(el.style.top,'200px');
 events.pointermove(event(-20,-30));assert.equal(el.style.left,'0px');assert.equal(el.style.top,'0px');events.pointerup();
 events.pointerdown(event(110,70,true));events.pointermove(event(300,300));assert.equal(el.style.left,'0px');
 el.dataset.layout='sidebar';events.pointerdown(event(110,70));events.pointermove(event(300,300));assert.equal(el.style.left,'0px');
});
test('new display options persist only PC preferences and preserve clinical state',async()=>{
 const saved=new Map(),clinical={visits:[{id:'existing'}]};let rendered=0,branded=0;
 const b={document:{addEventListener(){}},window:{addEventListener(){}},deviceStorage:{setItem:(k,v)=>saved.set(k,v)},renderBoard:()=>rendered++,applyWorkspaceBranding:()=>branded++,state:clinical};
 vm.runInNewContext(read('ux-v12.js'),b);
 assert.equal(await b.displaySettingsChange({target:{id:'workspaceBedIcon',value:'recliner'}}),true);
 assert.equal(await b.displaySettingsChange({target:{id:'hideBoardBranding',checked:true}}),true);
 assert.equal(saved.get('refoum-bed-icon'),'recliner');assert.equal(saved.get('refoum-hide-board-brand'),'yes');assert.equal(rendered,1);assert.equal(branded,1);assert.deepEqual(clinical,{visits:[{id:'existing'}]});
});
