'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const root=path.resolve(__dirname,'..'),read=f=>fs.readFileSync(path.join(root,f),'utf8');
test('staff chat clamps a dragged or resized popup and keeps docked geometry separate',()=>{
 const js=read('src/staff-tools.js'),scope={innerWidth:350,innerHeight:300};
 vm.runInNewContext(js.slice(js.indexOf('function staffChatFit('),js.indexOf('function makeStaffChat(')),scope);
 const el={hidden:false,dataset:{layout:'popup'},style:{left:'90px',top:'60px'},getBoundingClientRect:()=>({left:90,top:60,right:430,bottom:330,width:340,height:270})};
 scope.staffChatFit(el);assert.deepEqual(el.style,{left:'10px',top:'30px',right:'auto',bottom:'auto'});
 el.dataset.layout='sidebar';scope.staffChatFit(el);assert.equal(el.style.left,'10px');
 scope.innerWidth=700;scope.innerHeight=550;el.dataset.layout='popup';scope.staffChatFit(el);assert.equal(el.style.left,'90px');
});
test('composer follows wrapped content while history is the flexible scroll region on both chat tabs',()=>{
 const js=read('src/staff-tools.js'),scope={};
 vm.runInNewContext(js.slice(js.indexOf('function staffChatSizeInput('),js.indexOf('function staffChatFit(')),scope);
 const field={style:{},offsetHeight:30,clientHeight:28,scrollHeight:70};
 scope.staffChatSizeInput(field);assert.equal(field.style.height,'72px');
 assert.equal((js.match(/class="staff-chat-history"/g)||[]).length,2);
 const css=read('src/workspace-fix14.css');
 assert.match(css,/\[data-chat-page\]\{display:grid;grid-template-rows:minmax\(0,1fr\) auto auto/);
 assert.match(css,/\[data-chat-page=notes\]\{grid-template-rows:minmax\(0,1fr\) auto/);
 assert.match(css,/\.staff-chat-history\{[^}]*overflow:auto/);
 assert.match(css,/data-empty=true/);
 assert.match(css,/textarea\[name=message\]\{[^}]*max-height:/);
});
test('SIGNAL settings expose an accessible slider and numeric input for each sizing preference',()=>{
 const html=read('public/signal.html');
 for(const name of ['zoom','text','padding']){
  assert.match(html,new RegExp('name="'+name+'" type="range"'));
  assert.match(html,new RegExp('name="'+name+'Exact" type="number"'));
 }
 assert.match(read('public/signal.css'),/\.quick-workspace #quickEmptyQueue\{margin:2px/);
});
