'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs');
const html=fs.readFileSync(require('node:path').join(__dirname,'../public/index.html'),'utf8');
test('occupied-bed detail and timer scheduling use the same FLOW runtime as native quick work',async()=>{
 const scripts=[...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map(m=>m[1]);
 const app=scripts.find(s=>s.includes('const RELEASE_VERSION'));
 const first=app.indexOf('function dockWorkLink'),last=app.indexOf('init().catch(fail);');
 assert(first>=0&&last>first,'quick work must be installed before boot in the application scope');
 const quick=fs.readFileSync(require('node:path').join(__dirname,'../src/quick-work-flow.js'),'utf8');
 assert(app.includes(quick),'the exact shared runtime must be bundled');
 assert.equal(app.indexOf(quick),first);
 assert(app.indexOf(quick)+quick.length<last,'shared runtime must be installed before boot');
 const window={},box=vm.createContext({window,URLSearchParams});
 vm.runInContext(`
 (function(){
  const config={mode:'local-secure'},userCan=()=>true,esc=x=>x,currentUser={id:'fixture'},IS_TRAINING=false;
  ${quick}
  window.load=async()=>{
   window.detail=dockWorkLink('bed','bed-6','sample-visit');
   await openQuickWorkLink();
  };
 })();`,Object.assign(box,{location:{href:'https://localhost/'},URL}));
 await window.load();assert.match(window.detail,/dockVisit=sample-visit/);
 assert.equal(typeof window.refoumQuickWorkTarget,'function');
 assert.match(app,/render\(\);tick\(\);processAlerts\(\);setInterval\(tick,500\);setInterval\(refresh,5000\)/);
});
