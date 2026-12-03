'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto'),net=require('node:net'),{spawnSync}=require('node:child_process');
const root=path.resolve(__dirname,'..'),sha=b=>crypto.createHash('sha256').update(b).digest('hex');
const delivery=process.env.REFOUM_V144_DELIVERY;
async function fixture(t){
 const dir=fs.mkdtempSync(path.join(process.env.REFOUM_ACCEPTANCE_ROOT,'cycle-')),server=path.join(dir,'가상 서버'),local=path.join(dir,'local'),base=path.join(local,'REFOUM-Flow-Integrated'),app=path.join(base,'App');fs.mkdirSync(server);
 for(const name of ['src','server','public','scripts','node_modules'])fs.cpSync(path.join(root,name),path.join(server,name),{recursive:true});
 fs.cpSync(path.join(root,'tests/fixtures/v143/runtime142'),server,{recursive:true});
 fs.cpSync(path.join(process.env.REFOUM_V143_SOURCE,'flow143/files'),server,{recursive:true});
 const built=spawnSync(process.execPath,['scripts/build.cjs'],{cwd:server,encoding:'utf8'});assert.equal(built.status,0,built.stdout+built.stderr);
 fs.cpSync(process.env.REFOUM_V143_BUILD,app,{recursive:true});fs.mkdirSync(path.join(base,'OneClick'));fs.writeFileSync(path.join(base,'OneClick/server-profile.json'),JSON.stringify({folder:server}));fs.writeFileSync(path.join(base,'node-runtime.txt'),process.execPath);
 // Match the actual release142 receipt + repair143 controller combination.
 const old=path.join(process.env.REFOUM_V143_SOURCE,'flow143/controllers/current.cjs');fs.copyFileSync(old,path.join(app,'server-start.cjs'));fs.writeFileSync(path.join(app,'fix67-staff-r10.json'),JSON.stringify({release:'1.9.142',controller:sha(fs.readFileSync(old)),exe:sha(fs.readFileSync(path.join(app,'REFOUM-Flow-Unified.exe')))}));
 const A=require('../server/local-auth.cjs'),C=require('../src/core.js'),password='Synthetic144-Only!',data=path.join(server,'data-secure'),v=await A.createVault(data,'owner',password);fs.writeFileSync(path.join(data,'board.enc'),JSON.stringify(A.seal(C.createState(Date.now(),false),v.key)));v.key.fill(0);
 const sock=net.createServer();await new Promise(r=>sock.listen(0,'127.0.0.1',r));const port=sock.address().port;await new Promise(r=>sock.close(r));fs.writeFileSync(path.join(server,'.env'),`APP_MODE=local-secure\nHOST=127.0.0.1\nPORT=${port}\nPUBLIC_ORIGIN=http://127.0.0.1:${port}\nDATA_DIR=data-secure\n`);
 fs.mkdirSync(path.join(base,'UserData/WebProfiles/fake'),{recursive:true});fs.writeFileSync(path.join(base,'UserData/settings.json'),'{"customBedLayout":"preserve","popupSize":24}');fs.writeFileSync(path.join(base,'UserData/WebProfiles/fake/keep.txt'),'SYNTHETIC PROFILE');
 const preserved=[...['.env','data-secure/accounts.json','data-secure/board.enc'].map(p=>path.join(server,p)),...['UserData/settings.json','UserData/WebProfiles/fake/keep.txt'].map(p=>path.join(base,p))].map(p=>[p,fs.readFileSync(p)]);
 const env=Object.fromEntries(Object.entries(process.env).filter(([k])=>k.toUpperCase()!=='LOCALAPPDATA'));env.LOCALAPPDATA=local;
 const invoke=(mode,expected=0)=>{const r=spawnSync('powershell.exe',['-NoProfile','-STA','-ExecutionPolicy','Bypass','-File',path.join(delivery,'INTEGRATED_R10.ps1'),'-Mode',mode,'-ServerFolder',server],{env,encoding:'utf8',timeout:240000});fs.mkdirSync(path.join(root,'reports/v144/cycles'),{recursive:true});fs.writeFileSync(path.join(root,'reports/v144/cycles',path.basename(dir)+'-'+mode+'-'+crypto.randomUUID()+'.txt'),r.stdout+'\n'+r.stderr);assert.equal(r.status,expected,mode+': '+r.stdout+r.stderr);return r;};
 t.after(()=>fs.rmSync(dir,{recursive:true,force:true,maxRetries:15,retryDelay:100}));return {dir,server,base,app,invoke,password,preserved,env};
}
async function start(f,controller){let p;try{p=await controller.start({folder:f.server,stateDir:path.join(f.base,'OneClick'),password:f.password});assert.equal(p.ok,true);assert.equal((await fetch(p.profile.origin+'/api/config')).status,200);return p;}catch(e){if(p?.pid)process.kill(p.pid);throw e;}}
async function stop(p){if(!p?.pid)return;try{process.kill(p.pid);}catch{}for(let i=0;i<100;i++){try{process.kill(p.pid,0);}catch{return;}await new Promise(r=>setTimeout(r,50));}throw Error('Server did not stop');}
test('actual Windows ZIP: v143 receipt142 -> check/install/oneclick/reapply/rollback/reinstall, preserving data and profile',{skip:process.platform!=='win32'||!delivery},async t=>{
 const f=await fixture(t);const before=require(path.join(process.env.REFOUM_V143_SOURCE,'flow143/controllers/current.cjs')),after=require(path.join(delivery,'controllers/current.cjs'));
 let p=await start(f,before);await stop(p);
 for(const mode of ['Check','Apply','Apply'])f.invoke(mode);
 assert.equal(JSON.parse(fs.readFileSync(path.join(f.server,'package.json'))).version,'1.9.144');
 p=await start(f,after);await stop(p);
 f.invoke('Rollback');assert.equal(JSON.parse(fs.readFileSync(path.join(f.server,'package.json'))).version,'1.9.142');p=await start(f,before);await stop(p);
 // Legacy rollback flags are repaired from exact restored bytes; old backups remain archived.
 const journal=path.join(f.base,'Native.before-1.9.144/journal.json'),j=JSON.parse(fs.readFileSync(journal,'utf8').replace(/^\uFEFF/,''));delete j.rolledBack;j.complete=true;fs.writeFileSync(journal,JSON.stringify(j));
 for(const mode of ['Check','Apply','Apply'])f.invoke(mode);
 assert(fs.readdirSync(f.base).some(n=>n.startsWith('Native.before-1.9.144-restored-')));
 p=await start(f,after);await stop(p);
 for(const [p,b]of f.preserved)assert.deepEqual(fs.readFileSync(p),b,p);
 f.invoke('Rollback');for(const [p,b]of f.preserved)assert.deepEqual(fs.readFileSync(p),b,p);
});
test('mixed runtime and damaged backup rejected with original files preserved',{skip:process.platform!=='win32'||!delivery},async t=>{
 const f=await fixture(t),p=path.join(f.server,'server/fix67-quick.cjs'),original=fs.readFileSync(p),pkg=fs.readFileSync(path.join(f.server,'package.json'));
 fs.appendFileSync(p,'\n// unknown');f.invoke('Apply',1);assert.deepEqual(fs.readFileSync(path.join(f.server,'package.json')),pkg);fs.writeFileSync(p,original);
 f.invoke('Apply');f.invoke('Rollback');const backup=path.join(f.base,'Native.before-1.9.144/files/REFOUM-Flow-Unified.exe');fs.appendFileSync(backup,'tamper');f.invoke('Apply',1);assert.deepEqual(fs.readFileSync(path.join(f.server,'package.json')),pkg);
});
test('actual Windows integrated workspace receives server calls minimized and in tray, persists native replies',{skip:process.platform!=='win32'||!delivery},async t=>{
 const f=await fixture(t);f.invoke('Apply');const controller=require(path.join(delivery,'controllers/current.cjs'));let p;
 try{
  p=await start(f,controller);const out=path.join(root,'reports/v144/connected-server');
  fs.copyFileSync(path.join(process.env.REFOUM_V144_BUILD,'Connected144.exe'),path.join(f.app,'Connected144.exe'));
  const r=spawnSync(path.join(f.app,'Connected144.exe'),[p.profile.origin,out],{env:f.env,encoding:'utf8',timeout:180000});fs.mkdirSync(out,{recursive:true});fs.writeFileSync(path.join(out,'process-log.txt'),r.stdout+'\n'+r.stderr);assert.equal(r.status,0,r.stdout+r.stderr);
  await stop(p);p=null;
  p=await start(f,controller);const login=await fetch(p.profile.origin+'/api/auth/login',{method:'POST',headers:{Origin:p.profile.origin,'Content-Type':'application/json','X-Care-Version':'1.9.144'},body:JSON.stringify({email:'owner',password:f.password})});assert.equal(login.status,200);const cookie=login.headers.getSetCookie().map(x=>x.split(';')[0]).join('; ');
  const state=await (await fetch(p.profile.origin+'/api/state',{headers:{Cookie:cookie}})).json();assert(JSON.stringify(state).includes('가상 트레이 답신'));assert(JSON.stringify(state).includes('가상 최소화 답신'));
  for(const [file,b]of f.preserved.filter(([file])=>!file.endsWith('board.enc')))assert.deepEqual(fs.readFileSync(file),b,file);
 }finally{await stop(p);}
});
