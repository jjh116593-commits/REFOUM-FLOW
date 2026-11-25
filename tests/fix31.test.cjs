'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),os=require('node:os');
const root=path.resolve(__dirname,'..');
const release=require('../scripts/release-check.cjs');
test('cumulative build preserves journal counts, comparison and work menu entry points',()=>{assert.equal(release.assertSources(root),18);assert(release.assertBuilt(fs.readFileSync(path.join(root,'public/index.html'),'utf8')));assert.throws(()=>release.assertBuilt('<html></html>'),/누락/);});
test('every local script and stylesheet referenced by served role pages is reachable',()=>{assert(release.assertAssets(root));});
async function staticRequest(source,pathname){
 const start=source.indexOf("  if(!pathname.startsWith('/api/'))"),end=source.indexOf("  if(req.method!=='GET')originCheck(req)",start);
 const reply={headers:{},setHeader(k,v){this.headers[k]=v},writeHead(n){this.status=n},end(b){this.content=b;return this}};
 const box={pathname,req:{method:'GET'},res:reply,fs:fs.promises,path,root:path.join(root,'public'),csp:'test',hashes:[],html:'',secureLocal:true,cloud:false,error:(status,message)=>Object.assign(Error(message),{status})};
 await vm.runInNewContext('(async()=>{'+source.slice(start,end)+'})()',box);return reply;
}
test('staff common workspace is returned as JavaScript instead of 404',async()=>{
 const source=fs.readFileSync(path.join(root,'server/server.cjs'),'utf8');
 const r=await staticRequest(source,'/room-workspace.js');assert.equal(r.status,200);assert.match(r.headers['Content-Type'],/javascript/);assert.match(r.content.toString(),/PTRoomWorkspace/);
 const previous=source.replace("'/room-workspace.js':'room-workspace.js',",'');
 await assert.rejects(staticRequest(previous,'/room-workspace.js'),e=>e.status===404);
});
test('connection detail distinguishes current, previous, unknown and training releases',()=>{
 const source=fs.readFileSync(path.join(root,'src/work-nav.js'),'utf8');const a=source.indexOf('function workReleaseLabel'),b=source.indexOf('function updateWorkStatus',a);
 const box={IS_TRAINING:false};vm.runInNewContext(source.slice(a,b),box);
 assert.match(box.workReleaseLabel(require('../package.json').version,'local-secure'),/버전 일치/);assert.match(box.workReleaseLabel('Fix29','local-secure'),/적용 상태/);assert.match(box.workReleaseLabel(null,'local-secure'),/확인 불가/);box.IS_TRAINING=true;assert.match(box.workReleaseLabel('Fix53','training'),/운영 서버 미연결/);
});
