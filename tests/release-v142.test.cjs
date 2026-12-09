'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),os=require('node:os'),crypto=require('node:crypto'),net=require('node:net'),{spawnSync}=require('node:child_process');
const current=path.resolve(__dirname,'..'),repo=require('../package.json').version==='1.9.142'?current:require('./helpers/source142.cjs').materialize(current),sha=b=>crypto.createHash('sha256').update(b).digest('hex');
let staging,delivery,historical;
test.before(()=>{
 staging=fs.mkdtempSync(path.join(os.tmpdir(),'flow142-release-'));
 const prebuilt=process.env.REFOUM_TEST_PACKAGES;
 if(!prebuilt){
 const result=spawnSync(process.platform==='win32'?'python':'python3',['scripts/package-v1.9.142.py','--commit',process.env.GITHUB_SHA||'966e1be685d16149aeebbd61673e1f6d315f4dbf','--output',path.join(staging,'packaged')],{cwd:repo,encoding:'utf8',timeout:120000});
 assert.equal(result.status,0,result.stdout+' '+result.stderr);
 }
 const archive=prebuilt?path.join(prebuilt,'REFOUM_FLOW_v1.9.142_Update.zip'):path.join(staging,'packaged/REFOUM_FLOW_v1.9.142_Update.zip'),unpack=path.join(staging,'unzipped');
 const extract=spawnSync(process.platform==='win32'?'python':'python3',['-c','import zipfile,sys; zipfile.ZipFile(sys.argv[1]).extractall(sys.argv[2])',archive,unpack],{encoding:'utf8'});assert.equal(extract.status,0,extract.stderr);
 delivery=path.join(unpack,'FLOW_1.9.142');historical=require('./helpers/release139.cjs').materialize(repo);
 const verified=spawnSync(process.execPath,[path.join(delivery,'VERIFY_PACKAGE.cjs')],{encoding:'utf8'});assert.equal(verified.status,0,verified.stderr);
});
test.after(()=>{if(staging)fs.rmSync(staging,{recursive:true,force:true,maxRetries:10,retryDelay:100});});
async function fixture(t,variant){
 const root=fs.mkdtempSync(path.join(os.tmpdir(),'flow142-install-')),server=path.join(root,'서버 폴더'),base=path.join(root,'Integrated'),app=path.join(base,'App');const baseline=variant.version||'141';const origin=baseline==='139'?historical:require('./helpers/release142-origins.cjs').materialize(repo,baseline);fs.cpSync(origin,server,{recursive:true});fs.mkdirSync(app,{recursive:true});fs.mkdirSync(path.join(base,'OneClick'));
 t.after(()=>fs.rmSync(root,{recursive:true,force:true,maxRetries:10,retryDelay:100}));
 const A=require('../server/local-auth.cjs'),C=require('../src/core.js'),data=path.join(server,'data-secure'),password='Synthetic-140-Only!';const vault=await A.createVault(data,'owner',password);fs.writeFileSync(path.join(data,'board.enc'),JSON.stringify(A.seal(C.createState(Date.now(),false),vault.key)));vault.key.fill(0);
 const socket=net.createServer();await new Promise(r=>socket.listen(0,'127.0.0.1',r));const port=socket.address().port;await new Promise(r=>socket.close(r));fs.writeFileSync(path.join(server,'.env'),`APP_MODE=local-secure\nHOST=127.0.0.1\nPORT=${port}\nPUBLIC_ORIGIN=http://127.0.0.1:${port}\nDATA_DIR=data-secure\n`);
 let script=baseline==='139'?fs.readFileSync(path.join(repo,'updates/launch-repair-v139',variant.native?'native-controller.cjs':'server-controller.cjs'),'utf8'):fs.readFileSync(path.join(repo,'tests/fixtures/controller'+baseline+'.cjs'),'utf8');
 if(baseline==='139'&&!variant.repaired)script=script.replace(/\/\/ BEGIN GENERATED V139 LAUNCH PINS\n[\s\S]*?\/\/ END GENERATED V139 LAUNCH PINS\n/,'').replace(' const release139=assertRelease139(root);if(release139)return release139;\n','');
 fs.writeFileSync(path.join(app,'server-start.cjs'),script);const exe=Buffer.from('SYNTHETIC EXE CHECKSUM FIXTURE');fs.writeFileSync(path.join(app,'REFOUM-Flow-Unified.exe'),exe);
 const receipt=baseline!=='139'?'fix67-staff-r10.json':variant.native?'fix67-staff-r10.json':'cumulative-verified-fix66-r5.json';fs.writeFileSync(path.join(app,receipt),JSON.stringify({release:baseline!=='139'?'1.9.'+baseline:variant.native?'1.9.139':'Fix66-R5-Workflow',controller:sha(Buffer.from(script)),exe:sha(exe)}));fs.writeFileSync(path.join(base,'OneClick/server-profile.json'),JSON.stringify({folder:server}));
 const command=mode=>spawnSync(process.execPath,[path.join(delivery,'patch-server.cjs'),mode,server,base],{encoding:'utf8',timeout:45000});
 return {root,server,app,base,password,command,port,data,baseline};
}
for(const version of ['139','140','141'])for(const native of [false,true])for(const repaired of [false,true])test(`fresh ZIP v${version} ${native?'native':'server'} ${repaired?'repaired':'original'}: check/apply/start/verify/reapply/rollback`,async t=>{
 const f=await fixture(t,{native,repaired,version});const preserved=['.env','data-secure/accounts.json','data-secure/board.enc'].map(p=>[p,fs.readFileSync(path.join(f.server,p))]);
 for(const mode of ['check','apply','check','apply']){const result=f.command(mode);assert.equal(result.status,0,mode+': '+result.stdout+result.stderr);}
 assert.equal(require(path.join(f.server,'package.json')).version,'1.9.142');for(const [p,b] of preserved)assert.deepEqual(fs.readFileSync(path.join(f.server,p)),b,p);
 const launcher=require(path.join(delivery,'controllers/current.cjs'));let started;
 try{started=await launcher.start({folder:f.server,stateDir:path.join(f.base,'OneClick'),password:f.password});assert.equal(started.ok,true);const result=f.command('verify');assert.equal(result.status,0,result.stdout+result.stderr);assert.equal((await launcher.start({folder:f.server,stateDir:path.join(f.base,'OneClick')})).reused,true);}
 finally{if(started?.pid){process.kill(started.pid);for(let i=0;i<60;i++){try{process.kill(started.pid,0);}catch{break;}await new Promise(r=>setTimeout(r,50));}}}
 const result=f.command('rollback');assert.equal(result.status,0,result.stdout+result.stderr);assert.equal(JSON.parse(fs.readFileSync(path.join(f.server,'package.json'))).version,'1.9.'+f.baseline);
});
test('unknown mixed release is rejected before files are changed',async t=>{const f=await fixture(t,{native:false,repaired:true}),p=path.join(f.server,'src/app.js'),before=fs.readFileSync(path.join(f.server,'package.json'));fs.appendFileSync(p,'\nunknown');const result=f.command('apply');assert.notEqual(result.status,0);assert.deepEqual(fs.readFileSync(path.join(f.server,'package.json')),before);});
test('Windows extracted ZIP integrated compile, apply, idempotent reapply and rollback',{skip:process.platform!=='win32'},async t=>{
 const f=await fixture(t,{native:true,repaired:true});
 const local=path.join(f.root,'LOCALAPPDATA'),base=path.join(local,'REFOUM-Flow-Integrated');fs.mkdirSync(local);fs.renameSync(f.base,base);fs.writeFileSync(path.join(base,'node-runtime.txt'),process.execPath);
 const env=Object.fromEntries(Object.entries(process.env).filter(([k])=>k.toUpperCase()!=='LOCALAPPDATA'));env.LOCALAPPDATA=local;
 const envBefore=fs.readFileSync(path.join(f.server,'.env')),accounts=fs.readFileSync(path.join(f.data,'accounts.json')),board=fs.readFileSync(path.join(f.data,'board.enc'));
 for(const mode of ['Check','Apply','Apply','Rollback','Apply','Apply','Rollback']){
  const result=spawnSync('powershell.exe',['-NoProfile','-STA','-ExecutionPolicy','Bypass','-File',path.join(delivery,'INTEGRATED_R10.ps1'),'-Mode',mode,'-ServerFolder',f.server],{env,encoding:'utf8',timeout:180000});
  assert.equal(result.status,0,mode+': '+result.stdout+' '+result.stderr);
  if(mode==='Apply'){assert.equal(JSON.parse(fs.readFileSync(path.join(f.server,'package.json'))).version,'1.9.142');assert.equal(require(path.join(delivery,'controllers/current.cjs')).assertQuickWork(f.server).patch,'1.9.142');}
 }
 assert.equal(JSON.parse(fs.readFileSync(path.join(f.server,'package.json'))).version,'1.9.'+f.baseline);assert.deepEqual(fs.readFileSync(path.join(f.server,'.env')),envBefore);assert.deepEqual(fs.readFileSync(path.join(f.data,'accounts.json')),accounts);assert.deepEqual(fs.readFileSync(path.join(f.data,'board.enc')),board);
});
test('both v142 launcher inventories exactly match every final runtime payload',()=>{
 const m=require('../updates/v1.9.142/manifest.json');for(const name of ['controllers/current.cjs','NativeHost/WindowsApp/server-start.cjs']){const script=fs.readFileSync(path.join(delivery,name),'utf8');const pins=JSON.parse(script.match(/const RELEASE_142_FILES=(\{[^\n]+\});/)[1]);for(const f of m.files)assert.equal(pins[f.path],sha(fs.readFileSync(path.join(delivery,'files',f.path))),name+': '+f.path);}
});
