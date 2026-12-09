'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto'),net=require('node:net'),{spawnSync,spawn}=require('node:child_process');
const root=path.resolve(__dirname,'..'),sha=b=>crypto.createHash('sha256').update(b).digest('hex');
const delivery=process.env.REFOUM_V149_DELIVERY;
async function fixture(t,baseline=146){
 const legacy=baseline===143;
 const runtime=process.env['REFOUM_V'+(legacy?144:baseline)+'_SOURCE'];
 const build=process.env['REFOUM_V'+baseline+'_BUILD'];
 const dir=fs.mkdtempSync(path.join(process.env.REFOUM_ACCEPTANCE_ROOT,'cycle-')),server=path.join(dir,'가상 서버'),local=path.join(dir,'local'),base=path.join(local,'REFOUM-Flow-Integrated'),app=path.join(base,'App');fs.mkdirSync(server);
 for(const name of ['src','server','public','scripts','node_modules'])fs.cpSync(path.join(name==='node_modules'?root:runtime,name),path.join(server,name),{recursive:true});
 if(legacy){
  fs.cpSync(path.join(root,'tests/fixtures/v143/runtime142'),server,{recursive:true});
  fs.cpSync(path.join(process.env.REFOUM_V143_SOURCE,'flow143/files'),server,{recursive:true});
 }else {fs.cpSync(runtime,server,{recursive:true,filter:p=>!p.includes('node_modules')&&!p.includes('windows')&&!p.includes('tests')&&!p.includes('updates')&&!p.includes('.git')});}
 const built=spawnSync(process.execPath,['scripts/build.cjs'],{cwd:server,encoding:'utf8'});assert.equal(built.status,0,built.stdout+built.stderr);
 fs.cpSync(build,app,{recursive:true});fs.mkdirSync(path.join(base,'OneClick'));fs.writeFileSync(path.join(base,'OneClick/server-profile.json'),JSON.stringify({folder:server}));fs.writeFileSync(path.join(base,'node-runtime.txt'),process.execPath);
 const old=legacy?path.join(process.env.REFOUM_V143_SOURCE,'flow143/controllers/current.cjs'):path.join(runtime,'updates/v1.9.'+baseline+'/controllers/current.cjs');fs.copyFileSync(old,path.join(app,'server-start.cjs'));fs.writeFileSync(path.join(app,'fix67-staff-r10.json'),JSON.stringify({release:'1.9.'+(legacy?142:baseline),controller:sha(fs.readFileSync(old)),exe:sha(fs.readFileSync(path.join(app,'REFOUM-Flow-Unified.exe')))}));
 const A=require('../server/local-auth.cjs'),C=require('../src/core.js'),password='Synthetic144-Only!',data=path.join(server,'data-secure'),v=await A.createVault(data,'owner',password);fs.writeFileSync(path.join(data,'board.enc'),JSON.stringify(A.seal(C.createState(Date.now(),false),v.key)));v.key.fill(0);
 const sock=net.createServer();await new Promise(r=>sock.listen(0,'127.0.0.1',r));const port=sock.address().port;await new Promise(r=>sock.close(r));fs.writeFileSync(path.join(server,'.env'),`APP_MODE=local-secure\nHOST=127.0.0.1\nPORT=${port}\nPUBLIC_ORIGIN=http://127.0.0.1:${port}\nDATA_DIR=data-secure\n`);
 fs.mkdirSync(path.join(base,'UserData/WebProfiles/fake'),{recursive:true});fs.writeFileSync(path.join(base,'UserData/settings.json'),'{"customBedLayout":"preserve","popupSize":24}');fs.writeFileSync(path.join(base,'UserData/WebProfiles/fake/keep.txt'),'SYNTHETIC PROFILE');
 const startupOriginal=fs.readFileSync(path.join(app,'START_ALL.ps1'));
 const preserved=[...['.env','data-secure/accounts.json','data-secure/board.enc'].map(p=>path.join(server,p)),...['UserData/settings.json','UserData/WebProfiles/fake/keep.txt'].map(p=>path.join(base,p))].map(p=>[p,fs.readFileSync(p)]);
 const env=Object.fromEntries(Object.entries(process.env).filter(([k])=>k.toUpperCase()!=='LOCALAPPDATA'));env.LOCALAPPDATA=local;
 const invoke=(mode,expected=0)=>{const r=spawnSync('powershell.exe',['-NoProfile','-STA','-ExecutionPolicy','Bypass','-File',path.join(delivery,'INTEGRATED_R10.ps1'),'-Mode',mode,'-ServerFolder',server],{env,encoding:'utf8',timeout:240000});fs.mkdirSync(path.join(root,'reports/v154/cycles'),{recursive:true});fs.writeFileSync(path.join(root,'reports/v154/cycles',path.basename(dir)+'-'+mode+'-'+crypto.randomUUID()+'.txt'),r.stdout+'\n'+r.stderr);assert.equal(r.status,expected,mode+': '+r.stdout+r.stderr);if(mode==='Apply'&&expected===0){assert.equal(sha(fs.readFileSync(path.join(app,'START_ALL.ps1'))),sha(fs.readFileSync(path.join(delivery,'NativeHost/WindowsApp/StaffRuntime/START_ALL.ps1'))),'installed startup script');const receipt=JSON.parse(fs.readFileSync(path.join(app,'fix67-staff-r10.json'),'utf8').replace(/^\uFEFF/,''));assert.equal(receipt.exe,sha(fs.readFileSync(path.join(app,'REFOUM-Flow-Unified.exe'))));assert.equal(receipt.controller,sha(fs.readFileSync(path.join(app,'server-start.cjs'))));const record=path.join(root,'reports/v154/installed-builds.json'),items=fs.existsSync(record)?JSON.parse(fs.readFileSync(record)):[];items.push({sourceCommit:JSON.parse(fs.readFileSync(path.join(delivery,'SOURCE_INFO.json'))).sourceCommit,phase:process.env.REFOUM_FINAL_ACCEPTANCE==='1'?'final-zip':'candidate',fixture:path.basename(dir),receipt});fs.writeFileSync(record,JSON.stringify(items,null,2));}return r;};
 t.after(()=>fs.rmSync(dir,{recursive:true,force:true,maxRetries:15,retryDelay:100}));return {dir,server,base,app,invoke,password,preserved,env,startupOriginal,old};
}
async function start(f,controller){let p;try{p=await controller.start({folder:f.server,stateDir:path.join(f.base,'OneClick'),password:f.password});assert.equal(p.ok,true);assert.equal((await fetch(p.profile.origin+'/api/config')).status,200);return p;}catch(e){if(p?.pid)process.kill(p.pid);for(const parent of [f.server,f.base,path.join(f.base,'OneClick')]){const file=path.join(parent,'server-start.log');if(fs.existsSync(file))console.error('Synthetic baseline startup log: '+fs.readFileSync(file,'utf8').slice(-3000));}throw e;}}
async function stop(p){if(!p?.pid)return;try{process.kill(p.pid);}catch{}for(let i=0;i<100;i++){try{process.kill(p.pid,0);}catch{return;}await new Promise(r=>setTimeout(r,50));}throw Error('Server did not stop');}
function mixedClient(f, build, server, version){
 const exe=path.join(build,'Mixed149.exe');
 const result=spawnSync(exe,[server.profile.origin,version],{env:f.env,encoding:'utf8',timeout:25000});
 assert.equal(result.status,0,result.stdout+result.stderr+result.error);
 assert.match(result.stdout,/PASS mixed client/);
}
test('actual Windows ZIP: v146 approved -> check/install/oneclick/reapply/rollback/reinstall, preserving data and profile',{skip:process.platform!=='win32'||!delivery},async t=>{
 const f=await fixture(t);const before=require(path.join(process.env.REFOUM_V146_SOURCE,'updates/v1.9.146/controllers/current.cjs')),after=require(path.join(delivery,'controllers/current.cjs'));
 let p=await start(f,before);try{mixedClient(f,process.env.REFOUM_CURRENT_BUILD,p,'1.9.146');}finally{await stop(p);}
 for(const mode of ['Check','Apply','Apply'])f.invoke(mode);
 assert.equal(JSON.parse(fs.readFileSync(path.join(f.server,'package.json'))).version,'1.9.154');
 p=await start(f,after);try{mixedClient(f,process.env.REFOUM_V146_BUILD,p,'1.9.154');}finally{await stop(p);}
 f.invoke('Rollback');assert.deepEqual(fs.readFileSync(path.join(f.app,'START_ALL.ps1')),f.startupOriginal);assert.equal(JSON.parse(fs.readFileSync(path.join(f.server,'package.json'))).version,'1.9.146');p=await start(f,before);await stop(p);
 // Legacy rollback flags are repaired from exact restored bytes; old backups remain archived.
 const journal=path.join(f.base,'Native.before-1.9.154/journal.json'),j=JSON.parse(fs.readFileSync(journal,'utf8').replace(/^\uFEFF/,''));delete j.rolledBack;j.complete=true;fs.writeFileSync(journal,JSON.stringify(j));
 for(const mode of ['Check','Apply','Apply'])f.invoke(mode);
 assert(fs.readdirSync(f.base).some(n=>n.startsWith('Native.before-1.9.154-restored-')));
 p=await start(f,after);await stop(p);
 for(const [p,b]of f.preserved)assert.deepEqual(fs.readFileSync(p),b,p);
 f.invoke('Rollback');for(const [p,b]of f.preserved)assert.deepEqual(fs.readFileSync(p),b,p);
});
test('actual START_ALL.ps1 unlocks saved DPAPI twice, starts updated server and launches installed executable',{skip:process.platform!=='win32'||!delivery},async t=>{
 const f=await fixture(t);f.invoke('Apply');const controller=require(path.join(delivery,'controllers/current.cjs')),profile=await controller.inspect(f.server),stateDir=path.join(f.base,'OneClick');fs.writeFileSync(path.join(stateDir,'server-profile.json'),JSON.stringify(profile));fs.writeFileSync(path.join(f.app,'role.txt'),'server');
 const prepare="$s=ConvertTo-SecureString -String $env:REFOUM_TEST_PASS -AsPlainText -Force;try{($s|ConvertFrom-SecureString)|Set-Content -LiteralPath (Join-Path $env:REFOUM_TEST_STATE 'unlock.dpapi') -Encoding UTF8}finally{$s.Dispose()}";
 const proof=spawnSync('powershell.exe',['-NoProfile','-EncodedCommand',Buffer.from(prepare,'utf16le').toString('base64')],{env:{...f.env,REFOUM_TEST_PASS:f.password,REFOUM_TEST_STATE:stateDir},encoding:'utf8'});assert.equal(proof.status,0,proof.stdout+proof.stderr);
 let started;
 try{
  for(let attempt=1;attempt<=2;attempt++){
  const launch=spawn('powershell.exe',['-NoProfile','-STA','-ExecutionPolicy','Bypass','-File',path.join(f.app,'START_ALL.ps1'),'-Tray'],{env:f.env,stdio:'ignore'});
  let launchError;launch.once('error',e=>launchError=e);
  for(let i=0;i<300&&launch.exitCode===null&&!launchError;i++)await new Promise(r=>setTimeout(r,100));
  if(launch.exitCode===null){
   const ps="Add-Type -AssemblyName UIAutomationClient;Add-Type -AssemblyName UIAutomationTypes;$id=[int]$env:REFOUM_TEST_LAUNCH_PID;Get-CimInstance Win32_Process|Where-Object {$_.ProcessId -eq $id -or $_.ParentProcessId -eq $id}|Select-Object ProcessId,ParentProcessId,Name,CommandLine|Format-List|Out-String;try{$all=[Windows.Automation.AutomationElement]::RootElement.FindAll([Windows.Automation.TreeScope]::Descendants,[Windows.Automation.Condition]::TrueCondition);foreach($e in $all){try{if($e.Current.ProcessId -eq $id){$e.Current.ControlType.ProgrammaticName+' '+$e.Current.Name}}catch{}}}catch{$_|Out-String}";
   const diag=spawnSync('powershell.exe',['-NoProfile','-EncodedCommand',Buffer.from(ps,'utf16le').toString('base64')],{env:{...f.env,REFOUM_TEST_LAUNCH_PID:String(launch.pid)},encoding:'utf8',timeout:20000});
   const out=path.join(root,'reports/v154/oneclick');fs.mkdirSync(out,{recursive:true});fs.writeFileSync(path.join(out,'diagnostics.txt'),diag.stdout+'\n'+diag.stderr+'\n'+JSON.stringify(await controller.inspect(f.server)));
   console.log('START_ALL WINDOW DIAGNOSTICS: '+diag.stdout+' '+diag.stderr);launch.kill();
  }
  assert.equal(launch.exitCode,0,'START_ALL did not complete; '+launchError);
  const actual=await controller.inspect(f.server);started={pid:actual.serverPid};assert(actual.running&&actual.serverPid>0);assert.equal((await (await fetch(actual.origin+'/api/config')).json()).version,'1.9.154');
  const processes=spawnSync('powershell.exe',['-NoProfile','-Command',"@(Get-Process -Name 'REFOUM-Flow-Unified' -ErrorAction Stop).Count"],{encoding:'utf8'});assert.equal(processes.status,0,processes.stderr);assert(Number(processes.stdout.trim())>=1);
  const out=path.join(root,'reports/v154/oneclick');fs.mkdirSync(out,{recursive:true});fs.writeFileSync(path.join(out,'result.json'),JSON.stringify({passed:true,phase:process.env.REFOUM_FINAL_ACCEPTANCE==='1'?'final-zip':'candidate',sourceCommit:JSON.parse(fs.readFileSync(path.join(delivery,'SOURCE_INFO.json'))).sourceCommit,scriptSha256:sha(fs.readFileSync(path.join(f.app,'START_ALL.ps1'))),exeSha256:sha(fs.readFileSync(path.join(f.app,'REFOUM-Flow-Unified.exe'))),serverVersion:'1.9.154',actualExecutableProcess:true,savedCredentialLaunches:attempt},null,2));
  if(attempt===1){spawnSync('powershell.exe',['-NoProfile','-Command',"Get-Process -Name 'REFOUM-Flow-Unified' -ErrorAction SilentlyContinue | Stop-Process -Force"],{stdio:'ignore'});await stop(started);started=null;}
  }
 }finally{spawnSync('powershell.exe',['-NoProfile','-Command',"Get-Process -Name 'REFOUM-Flow-Unified' -ErrorAction SilentlyContinue | Stop-Process -Force"],{stdio:'ignore'});if(!started){try{const state=await controller.inspect(f.server);started={pid:state.serverPid};}catch{}}await stop(started);}
});
for(const phase of ['server-applied','native-first'])test('interrupted install recovers from '+phase+' without losing data',{skip:process.platform!=='win32'||!delivery||process.env.REFOUM_FINAL_ACCEPTANCE==='1'},async t=>{
 const f=await fixture(t),marker=path.join(process.env.REFOUM_ACCEPTANCE_ROOT,'checkpoint-'+process.env.REFOUM_ACCEPTANCE_TOKEN+'.json');fs.rmSync(marker,{force:true});
 const proc=spawn('powershell.exe',['-NoProfile','-STA','-ExecutionPolicy','Bypass','-File',path.join(delivery,'INTEGRATED_R10.ps1'),'-Mode','Apply','-ServerFolder',f.server],{env:{...f.env,REFOUM_ACCEPTANCE_PAUSE:phase},stdio:['ignore','pipe','pipe']});let output='';proc.stdout.on('data',b=>output+=b);proc.stderr.on('data',b=>output+=b);
 try{for(let i=0;i<900&&!fs.existsSync(marker)&&proc.exitCode===null;i++)await new Promise(r=>setTimeout(r,100));assert(fs.existsSync(marker),'Checkpoint not reached: '+output);assert.equal(proc.exitCode,null);const exited=new Promise(r=>proc.once('exit',r));proc.kill();await exited;f.invoke('Rollback');for(const [file,b]of f.preserved)assert.deepEqual(fs.readFileSync(file),b,file);f.invoke('Apply');f.invoke('Rollback');}
 finally{if(proc.exitCode===null)proc.kill();fs.rmSync(marker,{force:true});}
});
test('locked app, failed compilation and missing dependency never change existing files',{skip:process.platform!=='win32'||!delivery},async t=>{
 const f=await fixture(t),exe=path.join(f.app,'REFOUM-Flow-Unified.exe'),before=sha(fs.readFileSync(exe)),ready=path.join(f.dir,'lock-ready');
 const ps="$h=[IO.File]::Open($env:REFOUM_TEST_EXE,[IO.FileMode]::Open,[IO.FileAccess]::Read,[IO.FileShare]::Read);try{[IO.File]::WriteAllText($env:REFOUM_TEST_READY,'ready');Start-Sleep -Seconds 60}finally{$h.Dispose()}";
 const lock=spawn('powershell.exe',['-NoProfile','-EncodedCommand',Buffer.from(ps,'utf16le').toString('base64')],{env:{...f.env,REFOUM_TEST_EXE:exe,REFOUM_TEST_READY:ready},stdio:'ignore'});
 try{for(let i=0;i<100&&!fs.existsSync(ready);i++)await new Promise(r=>setTimeout(r,50));assert(fs.existsSync(ready));f.invoke('Apply',1);}finally{if(lock.exitCode===null){const done=new Promise(r=>lock.once('exit',r));lock.kill();await done;}}
 assert.equal(sha(fs.readFileSync(exe)),before);for(const [file,b]of f.preserved)assert.deepEqual(fs.readFileSync(file),b,file);
 // Package tampering is blocked even before a compiler or dependency loader runs.
 const broken=path.join(f.dir,'broken-package');fs.cpSync(delivery,broken,{recursive:true});fs.appendFileSync(path.join(broken,'NativeHost/WindowsApp/src/ReceiverApp.cs'),'\ninvalid C# syntax');
 const r=spawnSync('powershell.exe',['-NoProfile','-STA','-ExecutionPolicy','Bypass','-File',path.join(broken,'INTEGRATED_R10.ps1'),'-Mode','Apply','-ServerFolder',f.server],{env:f.env,encoding:'utf8',timeout:60000});assert.notEqual(r.status,0);assert.equal(sha(fs.readFileSync(exe)),before);
 const native=path.join(broken,'NativeHost'),rows=[];function sum(dir,rel=''){for(const e of fs.readdirSync(dir,{withFileTypes:true})){const p=rel?rel+'/'+e.name:e.name;if(e.isDirectory())sum(path.join(dir,e.name),p);else if(p!=='SHA256SUMS.txt')rows.push(sha(fs.readFileSync(path.join(dir,e.name)))+'  '+p);}}sum(native);fs.writeFileSync(path.join(native,'SHA256SUMS.txt'),rows.sort((a,b)=>a.slice(66).localeCompare(b.slice(66))).join('\n')+'\n');
 const compilation=spawnSync('powershell.exe',['-NoProfile','-STA','-ExecutionPolicy','Bypass','-File',path.join(native,'STAFF_FIX67_QUICK_WORK.ps1'),'-Mode','BuildIntegrated','-BuildOutput',path.join(f.dir,'failed-build')],{env:f.env,encoding:'utf8',timeout:60000});assert.notEqual(compilation.status,0);assert.match(compilation.stdout+compilation.stderr,/error CS\d+/);assert.equal(sha(fs.readFileSync(exe)),before);
 fs.rmSync(path.join(broken,'NativeHost/WindowsApp/StaffRuntime/WebView2Loader.dll'));const dll=spawnSync('powershell.exe',['-NoProfile','-STA','-ExecutionPolicy','Bypass','-File',path.join(broken,'INTEGRATED_R10.ps1'),'-Mode','Apply','-ServerFolder',f.server],{env:f.env,encoding:'utf8',timeout:60000});assert.notEqual(dll.status,0);assert.equal(sha(fs.readFileSync(exe)),before);
});
test('mixed runtime and damaged backup rejected with original files preserved',{skip:process.platform!=='win32'||!delivery},async t=>{
 const f=await fixture(t),p=path.join(f.server,'server/fix67-quick.cjs'),original=fs.readFileSync(p),pkg=fs.readFileSync(path.join(f.server,'package.json'));
 fs.appendFileSync(p,'\n// unknown');f.invoke('Apply',1);assert.deepEqual(fs.readFileSync(path.join(f.server,'package.json')),pkg);fs.writeFileSync(p,original);
 f.invoke('Apply');f.invoke('Rollback');const backup=path.join(f.base,'Native.before-1.9.154/files/REFOUM-Flow-Unified.exe');fs.appendFileSync(backup,'tamper');f.invoke('Apply',1);assert.deepEqual(fs.readFileSync(path.join(f.server,'package.json')),pkg);
});
test('actual Windows integrated workspace receives server calls minimized and in tray, persists native replies',{skip:process.platform!=='win32'||!delivery},async t=>{
 const f=await fixture(t);f.invoke('Apply');for(const [file,b]of f.preserved)assert.deepEqual(fs.readFileSync(file),b,file);const controller=require(path.join(delivery,'controllers/current.cjs'));let p;
 try{
  p=await start(f,controller);const out=path.join(root,'reports/v154/connected-server');
  fs.copyFileSync(path.join(process.env.REFOUM_CURRENT_BUILD,'Connected149.exe'),path.join(f.app,'Connected149.exe'));
  const r=spawnSync(path.join(f.app,'Connected149.exe'),[p.profile.origin,out,'lunch'],{env:f.env,encoding:'utf8',timeout:180000});fs.mkdirSync(out,{recursive:true});fs.writeFileSync(path.join(out,'process-log.txt'),r.stdout+'\n'+r.stderr);assert.equal(r.status,0,r.stdout+r.stderr);
  // Independently exercise the employee client with a fresh server rate window; keep production request limits unchanged.
  // The same encrypted database remains in place, so this also verifies persistence across the client handoff.
  await stop(p);p=null;p=await start(f,controller);
  const staffEnv={...f.env,LOCALAPPDATA:path.join(f.dir,'employee-local')},staffPackage=path.join(delivery,'NativeHost'),employee=path.join(staffEnv.LOCALAPPDATA,'REFOUM-Flow-Integrated/App');
  const installed=spawnSync('powershell.exe',['-NoProfile','-STA','-ExecutionPolicy','Bypass','-File',path.join(staffPackage,'STAFF_FIX67_QUICK_WORK.ps1'),'-Mode','InstallStaff'],{env:staffEnv,encoding:'utf8',timeout:120000});assert.equal(installed.status,0,installed.stdout+installed.stderr);assert.equal(fs.readFileSync(path.join(employee,'role.txt'),'utf8').replace(/^\uFEFF/,'').trim(),'staff');
  fs.copyFileSync(path.join(process.env.REFOUM_CURRENT_BUILD,'Connected149.exe'),path.join(employee,'Connected149.exe'));const staffOut=path.join(root,'reports/v154/connected-staff');
  const employeeRun=spawnSync(path.join(employee,'Connected149.exe'),[p.profile.origin,staffOut,'lunch'],{env:staffEnv,encoding:'utf8',timeout:180000});fs.mkdirSync(staffOut,{recursive:true});fs.writeFileSync(path.join(staffOut,'process-log.txt'),employeeRun.stdout+'\n'+employeeRun.stderr);assert.equal(employeeRun.status,0,employeeRun.stdout+employeeRun.stderr);
  await stop(p);p=null;
  p=await start(f,controller);const login=await fetch(p.profile.origin+'/api/auth/login',{method:'POST',headers:{Origin:p.profile.origin,'Content-Type':'application/json','X-Care-Version':'1.9.154'},body:JSON.stringify({email:'owner',password:f.password})});assert.equal(login.status,200);const cookie=login.headers.getSetCookie().map(x=>x.split(';')[0]).join('; ');
  const state=await (await fetch(p.profile.origin+'/api/reply-operations?station=therapy&view=history&mask=off',{headers:{Cookie:cookie}})).json();assert(state.rows.some(r=>r.reply?.text==='가상 트레이 답신'));assert(state.rows.some(r=>r.reply?.text==='가상 최소화 답신'));
  // Login deliberately changes connection preferences; installation preservation was checked before the GUI action above.
  for(const [file,b]of f.preserved.filter(([file])=>!file.endsWith('board.enc')&&!file.endsWith('settings.json')))assert.deepEqual(fs.readFileSync(file),b,file);
  // The following explicit account creation changes accounts.json after preservation has been checked.
  const origin=p.profile.origin;
  async function post(route,body,cookie=''){
   return fetch(origin+route,{method:'POST',headers:{Origin:origin,'Content-Type':'application/json','X-Care-Version':'1.9.154',Cookie:cookie},body:JSON.stringify(body)});
  }
  assert.equal((await post('/api/accounts',{action:'create',role:'staff',permissions:['view','call'],username:'synthetic.caller',password:f.password},cookie)).status,200);
  const staffLogin=await post('/api/auth/login',{email:'synthetic.caller',password:f.password});assert.equal(staffLogin.status,200);
  const staffCookie=staffLogin.headers.getSetCookie().map(s=>s.split(';')[0]).join('; ');
  const dispatch=await post('/api/desk/announce',{callKind:'patient',name:'가상취소환자',chart:'1053',requestId:crypto.randomUUID(),template:'{name}님 들어오세요.',targetStation:'therapy'},staffCookie);
  assert.equal(dispatch.status,200);const notice=await dispatch.json();
  const sync=async()=> (await fetch(origin+'/api/signal/sync',{headers:{Cookie:staffCookie}})).json();
  const sent=(await sync()).sent.find(r=>r.callId===notice.id);assert(sent);
  const cancellation={op:'cancel',calledAt:sent.calledAt,callId:sent.callId,requestId:crypto.randomUUID()};
  assert.equal((await post('/api/signal/team',cancellation,staffCookie)).status,200);
  assert.equal((await post('/api/signal/team',cancellation,staffCookie)).status,200);
  assert((await sync()).changes.some(r=>r.id===sent.callId&&r.closed==='cancel'));
  const firstDir=path.join(root,'reports/v154/first-frame-staff');
  const staffQueue=spawnSync(path.join(employee,'Connected149.exe'),[origin,firstDir,'queue154'],{env:staffEnv,encoding:'utf8',timeout:180000});
  fs.mkdirSync(firstDir,{recursive:true});fs.writeFileSync(path.join(firstDir,'process-log.txt'),staffQueue.stdout+'\n'+staffQueue.stderr);
  assert.equal(staffQueue.status,0,staffQueue.stdout+staffQueue.stderr);
 }finally{await stop(p);}
});

for(const baseline of [143,144,145,148,149,151,152,153])test('Windows direct update, launch and rollback from v1.9.'+baseline,{skip:process.platform!=='win32'||!delivery},async t=>{
 const f=await fixture(t,baseline);
 const old=require(f.old),after=require(path.join(delivery,'controllers/current.cjs'));
 let child;
 try{
  child=await start(f,old);await stop(child);child=null;
  f.invoke('Check');f.invoke('Apply');f.invoke('Apply');
  assert.equal(JSON.parse(fs.readFileSync(path.join(f.server,'package.json'))).version,'1.9.154');
  child=await start(f,after);mixedClient(f,process.env['REFOUM_V'+baseline+'_BUILD'],child,'1.9.154');await stop(child);child=null;
  f.invoke('Rollback');
  assert.equal(JSON.parse(fs.readFileSync(path.join(f.server,'package.json'))).version,'1.9.'+(baseline===143?142:baseline));
  assert.deepEqual(fs.readFileSync(path.join(f.app,'START_ALL.ps1')),f.startupOriginal);
  assert.equal(fs.existsSync(path.join(f.server,'public/lunch.js')),baseline>=149);
  child=await start(f,old);mixedClient(f,process.env.REFOUM_CURRENT_BUILD,child,'1.9.'+(baseline===143?142:baseline));await stop(child);child=null;
  f.invoke('Apply');child=await start(f,after);await stop(child);child=null;
  for(const [file,bytes] of f.preserved)assert.deepEqual(fs.readFileSync(file),bytes,file);
  f.invoke('Rollback');
  const report=path.join(root,'reports/v154','baseline-'+baseline+'-result.json');
  fs.writeFileSync(report,JSON.stringify({baseline,mixedVersions:true,rollback:true,checked:true,final:process.env.REFOUM_FINAL_ACCEPTANCE==='1'}));
 }finally{await stop(child);}
});

test('managed stop and reboot lock recovery preserve an unrelated live process', {skip:process.platform!=='win32'||!delivery}, async t=>{
 const f=await fixture(t);
 f.invoke('Apply');
 const controller=require(path.join(delivery,'controllers/current.cjs'));
 const file=path.join(f.server,'data-secure','server.lock');
 const other=spawn('powershell.exe',['-NoProfile','-NonInteractive','-Command','Start-Sleep -Seconds 240'],{stdio:'ignore'});
 let child;
 try {
  const original=String(other.pid);
  fs.writeFileSync(file,original);
  const previousDay=new Date(Date.now()-86400000);
  fs.utimesSync(file,previousDay,previousDay);
  assert.equal((await controller.inspect(f.server)).staleServerLock.pid,other.pid);
  child=await start(f,controller);
  const backups=fs.readdirSync(path.dirname(file)).filter(n=>n.startsWith('server.lock.stale-'));
  assert.equal(backups.length,1);
  assert.equal(fs.readFileSync(path.join(path.dirname(file),backups[0]),'utf8'),original);
  const stopped=await controller.stop({folder:f.server,stateDir:path.join(f.base,'OneClick'),expected:child.profile});
  assert.equal(stopped.ok,true);
  assert.equal(fs.existsSync(file),false);
  assert.equal(other.exitCode,null);
  child=null;
 } finally {await stop(child);other.kill();}
});

