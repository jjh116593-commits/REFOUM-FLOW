'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),os=require('node:os'),crypto=require('node:crypto'),net=require('node:net');
const current=path.resolve(__dirname,'..'),repo=['1.9.144','1.9.145','1.9.146','1.9.147','1.9.148','1.9.149'].includes(require('../package.json').version)?require('./helpers/source142.cjs').materialize(current):current,root=require('./helpers/release139.cjs').materialize(repo),delivery=path.join(repo,'updates/launch-repair-v139'),repair=require('../updates/launch-repair-v139/repair.cjs');
const manifest=require('../updates/launch-repair-v139/repair-manifest.json'),files=require('../updates/v1.9.139/manifest.json').files;
const sha=b=>crypto.createHash('sha256').update(b).digest('hex');
function fixture(t,variant=manifest.controllers[0]){
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'refoum-launch139-')),server=path.join(dir,'서버 폴더'),app=path.join(dir,'App');fs.mkdirSync(server);fs.mkdirSync(app);
 t.after(()=>fs.rmSync(dir,{recursive:true,force:true,maxRetries:10,retryDelay:100}));
 for(const f of files){const p=path.join(server,f.path);fs.mkdirSync(path.dirname(p),{recursive:true});fs.copyFileSync(path.join(root,f.path),p);}
 const fixed=fs.readFileSync(path.join(delivery,variant.payload),'utf8');
 const old=fixed.replace(/\/\/ BEGIN GENERATED V139 LAUNCH PINS\n[\s\S]*?\/\/ END GENERATED V139 LAUNCH PINS\n/,'').replace(' const release139=assertRelease139(root);if(release139)return release139;\n','');
 assert.equal(sha(Buffer.from(old)),variant.before);fs.writeFileSync(path.join(app,'server-start.cjs'),old);
 const exe=Buffer.from('SYNTHETIC EXE - not a real application');fs.writeFileSync(path.join(app,'REFOUM-Flow-Unified.exe'),exe);
 fs.writeFileSync(path.join(app,variant.receipt),JSON.stringify({release:variant.release,controller:variant.before,exe:sha(exe),otherSetting:'keep'}));
 fs.writeFileSync(path.join(server,'.env'),'SYNTHETIC ENV SENTINEL');fs.mkdirSync(path.join(server,'data-secure'));fs.writeFileSync(path.join(server,'data-secure/board.enc'),'SYNTHETIC ENCRYPTED SENTINEL');
 return {dir,server,app,variant};
}
test('Windows PowerShell delivery checks, apply, verify and rollback preserve the installed pair',{skip:process.platform!=='win32'},t=>{
 const f=fixture(t),local=path.join(f.dir,'LocalAppData'),base=path.join(local,'REFOUM-Flow-Integrated'),app=path.join(base,'App'),stage=path.join(f.dir,'Repair');
 fs.mkdirSync(base,{recursive:true});fs.cpSync(f.app,app,{recursive:true});fs.mkdirSync(path.join(base,'OneClick'));
 fs.writeFileSync(path.join(base,'OneClick/server-profile.json'),JSON.stringify({folder:f.server}));fs.writeFileSync(path.join(base,'node-runtime.txt'),process.execPath);
 fs.cpSync(delivery,stage,{recursive:true});const sums=[];
 function walk(d){for(const e of fs.readdirSync(d,{withFileTypes:true})){const p=path.join(d,e.name);if(e.isDirectory())walk(p);else if(e.name!=='SHA256SUMS.txt')sums.push(sha(fs.readFileSync(p))+'  '+path.relative(stage,p).replaceAll('\\','/'));}}
 walk(stage);fs.writeFileSync(path.join(stage,'SHA256SUMS.txt'),sums.sort().join('\n')+'\n');
 const env=Object.fromEntries(Object.entries(process.env).filter(([k])=>k.toUpperCase()!=='LOCALAPPDATA'));env.LOCALAPPDATA=local;
 for(const mode of ['check','apply','verify','apply','rollback']){
  const result=require('node:child_process').spawnSync('powershell.exe',['-NoProfile','-STA','-ExecutionPolicy','Bypass','-File',path.join(stage,'REPAIR.ps1'),'-Mode',mode,'-ServerFolder',f.server],{env,encoding:'utf8',timeout:30000});
  assert.equal(result.status,0,mode+': '+result.stdout+' '+result.stderr);
 }
 assert.deepEqual(fs.readFileSync(path.join(app,'server-start.cjs')),fs.readFileSync(path.join(f.app,'server-start.cjs')));
});
test('shipped v139 launcher reproduces the reported package-lock error',t=>{const f=fixture(t);assert.throws(()=>require(path.join(f.app,'server-start.cjs')).assertQuickWork(f.server),/source integrity mismatch: package-lock.json/);});
for(const variant of manifest.controllers){
 test(variant.payload+': repair, verify, reapply, protected bytes and rollback',t=>{
  const f=fixture(t,variant),before=fs.readFileSync(path.join(f.app,'server-start.cjs')),receipt=fs.readFileSync(path.join(f.app,variant.receipt));
  assert.equal(repair.run('check',f.server,f.app).alreadyApplied,false);assert.deepEqual(fs.readFileSync(path.join(f.app,'server-start.cjs')),before);
  assert.equal(repair.run('apply',f.server,f.app).repaired,true);assert.equal(repair.run('verify',f.server,f.app).alreadyApplied,true);
  assert.equal(repair.run('apply',f.server,f.app).alreadyApplied,true);assert.equal(fs.readdirSync(path.join(f.app,'launch-repair-backups')).length,1);
  assert.equal(fs.readFileSync(path.join(f.server,'.env'),'utf8'),'SYNTHETIC ENV SENTINEL');assert.equal(fs.readFileSync(path.join(f.server,'data-secure/board.enc'),'utf8'),'SYNTHETIC ENCRYPTED SENTINEL');
  repair.run('rollback',f.server,f.app);assert.deepEqual(fs.readFileSync(path.join(f.app,'server-start.cjs')),before);assert.deepEqual(fs.readFileSync(path.join(f.app,variant.receipt)),receipt);
 });
 test(variant.payload+': every release file rejects changed bytes; absent dev tests only are optional',t=>{
  const f=fixture(t,variant),controller=require(path.join(delivery,variant.payload));
  assert.equal(controller.assertQuickWork(f.server).patch,'1.9.139');
  for(const file of files){const p=path.join(f.server,file.path),b=fs.readFileSync(p);fs.appendFileSync(p,'\n ');assert.throws(()=>controller.assertQuickWork(f.server),/source integrity mismatch/,file.path);fs.writeFileSync(p,b);}
  for(const file of files.filter(x=>x.path.startsWith('tests/')))fs.unlinkSync(path.join(f.server,file.path));
  assert.equal(controller.assertQuickWork(f.server).patch,'1.9.139');fs.unlinkSync(path.join(f.server,'package-lock.json'));assert.throws(()=>controller.assertQuickWork(f.server),/package-lock.json/);
 });
}
test('unknown launcher, EXE mismatch, and changed source stop before writes',t=>{
 const f=fixture(t),p=path.join(f.app,'server-start.cjs'),b=fs.readFileSync(p);
 fs.appendFileSync(p,'\nunknown');assert.throws(()=>repair.run('apply',f.server,f.app),/Unknown launcher/);fs.writeFileSync(p,b);
 const exe=path.join(f.app,'REFOUM-Flow-Unified.exe'),e=fs.readFileSync(exe);fs.appendFileSync(exe,'TAMPER');assert.throws(()=>repair.run('apply',f.server,f.app),/receipt\/EXE mismatch/);fs.writeFileSync(exe,e);
 fs.appendFileSync(path.join(f.server,'package-lock.json'),'TAMPER');assert.throws(()=>repair.run('apply',f.server,f.app),/package-lock.json/);
 assert.deepEqual(fs.readFileSync(p),b);assert.equal(fs.existsSync(path.join(f.app,'launch-repair-backups')),false);
});
test('a failed receipt replacement restores the original controller and receipt',t=>{
 const f=fixture(t),p=path.join(f.app,'server-start.cjs'),r=path.join(f.app,f.variant.receipt),before=fs.readFileSync(p),receipt=fs.readFileSync(r),original=fs.renameSync;let failed=false;
 fs.renameSync=function(a,b){if(!failed&&b===r){failed=true;throw Error('simulated write failure');}return original(a,b);};
 try{assert.throws(()=>repair.run('apply',f.server,f.app),/simulated write failure/);}finally{fs.renameSync=original;}
 assert.deepEqual(fs.readFileSync(p),before);assert.deepEqual(fs.readFileSync(r),receipt);
});
test('actual repaired start serves existing synthetic vault and reuses its running process',async t=>{
 const f=fixture(t);for(const dir of ['server','public','src','scripts','node_modules'])fs.cpSync(path.join(root,dir),path.join(f.server,dir),{recursive:true});
 const A=require('../server/local-auth.cjs'),C=require('../src/core.js'),data=path.join(f.server,'data-secure');fs.rmSync(data,{recursive:true});
 const password='Synthetic-Launch139-Only!',vault=await A.createVault(data,'admin',password);fs.writeFileSync(path.join(data,'board.enc'),JSON.stringify(A.seal(C.createState(Date.now(),false),vault.key)));vault.key.fill(0);
 const socket=net.createServer();await new Promise(r=>socket.listen(0,'127.0.0.1',r));const port=socket.address().port;await new Promise(r=>socket.close(r));
 fs.writeFileSync(path.join(f.server,'.env'),`APP_MODE=local-secure\nHOST=127.0.0.1\nPORT=${port}\nPUBLIC_ORIGIN=http://127.0.0.1:${port}\nDATA_DIR=data-secure\n`);
 const account=fs.readFileSync(path.join(data,'accounts.json'));repair.run('apply',f.server,f.app);
 const launcher=require(path.join(delivery,f.variant.payload));let started;
 try{started=await launcher.start({folder:f.server,stateDir:path.join(f.dir,'OneClick'),password});assert.equal(started.ok,true);assert.equal(started.reused,false);assert.equal((await fetch(`http://127.0.0.1:${port}/api/config`)).status,200);const reused=await launcher.start({folder:f.server,stateDir:path.join(f.dir,'OneClick')});assert.equal(reused.reused,true);assert.deepEqual(fs.readFileSync(path.join(data,'accounts.json')),account);}
 catch(e){const log=path.join(f.dir,'OneClick/server-start.log');throw Error(e.message+' / '+(fs.existsSync(log)?fs.readFileSync(log,'utf8'):'no log'));}
 finally{if(started?.pid){process.kill(started.pid);for(let i=0;i<40;i++){try{process.kill(started.pid,0);}catch{break;}await new Promise(r=>setTimeout(r,50));}}}
});
