'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const read=name=>fs.readFileSync(path.join(__dirname,'..',name),'utf8');

test('FLOW and the native host select the same chat component and retain responsive layout',()=>{
 const app=read('src/app.js'),js=read('src/staff-tools.js'),css=read('src/workspace-fix14.css');
 assert.match(app,/openStaffChat\(a==='staff-chat'\?'chat':'notes'/);
 assert.match(app,/if\(window\.__REFOUM_UNIFIED_CONTEXT__\?\.chatHost.*await initStaffChatHost\(\);return;/);
 assert.match(js,/initStaffChatHost\(\)[\s\S]*openStaffChat\(context.notes\?'notes':'chat'\)/);
 assert.equal((js.match(/function makeStaffChat\(/g)||[]).length,1);
 assert.match(css,/grid-template-rows:auto auto auto minmax\(0,1fr\) auto/);
 assert.match(css,/data-host=window[^\n]*\{\n inset:0;width:auto;height:auto/);
 assert.match(js,/viewport:.*history:/s);
});
test('host uses saved web mode defaults, retaining native preferences as fallback',()=>{
 const saved={};
 const ctx=vm.createContext({window:{__REFOUM_UNIFIED_CONTEXT__:{chatHost:true,configured:true,template:'native',target:'manual'}},
  quickCallDefaults:()=>({template:'web baseline',targetStation:'frontdesk'}),readWorkplaceCalls:()=>saved,
  callWorkplace:()=> 'therapy',queueCallStation:'therapy',validDeskTemplate:x=>typeof x==='string',
  CALL_WORKPLACE_LABELS:{therapy:'치료실',manual:'도수치료실',frontdesk:'안내데스크'}});
 vm.runInContext(read('src/staff-tools.js'),ctx);
 assert.equal(ctx.staffChatCallDefaults().template,'native');
 assert.equal(ctx.staffChatCallDefaults().targetStation,'manual');
 saved.therapy={template:'web saved',targetStation:'frontdesk'};
 assert.equal(ctx.staffChatCallDefaults().template,'web saved');
 assert.equal(ctx.staffChatCallDefaults().targetStation,'frontdesk');
});
