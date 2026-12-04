'use strict';
// One read-only source of truth for preflight, diagnostics, apply and verify.
const fs=require('node:fs'),path=require('node:path'),{createHash}=require('node:crypto'),{execFileSync}=require('node:child_process');
const manifest=require('./manifest.json');
const sha=b=>b===null?null:createHash('sha256').update(b).digest('hex');
const canon='fix67-staff-r10.json';
const exeName='REFOUM-Flow-Unified.exe';
const runtimeNames=['Microsoft.Web.WebView2.Core.dll','Microsoft.Web.WebView2.WinForms.dll','WebView2Loader.dll'];
const known141=new Set(fs.readFileSync(path.join(__dirname,'NativeHost','KNOWN_141_CONTROLLERS.txt'),'utf8').trim().split(/\s+/));
const recoveryBaseline='1.9.141-delivered';
const records=[...Object.entries(manifest.controllers).map(([before,c])=>({...c,before})),...(manifest.controllerVariants||[])];
const receiptNames=[...new Set([canon,...records.map(r=>r.receipt),'fix67-staff-r9.json','fix67-staff-r6.json','fix67-staff-quick-work.json','cumulative-verified-fix66-r4.json','cumulative-verified-fix66-r3.json','cumulative-verified-fix66-r2.json','cumulative-verified-fix66.json'])];
const knownControllers=new Set(records.flatMap(r=>[r.before,r.after]));
const validHex=x=>typeof x==='string'&&/^[a-f0-9]{64}$/i.test(x);
const evidenceControllers=new Set(knownControllers);
const winSource=path.join(__dirname,'NativeHost','WindowsApp');
if(fs.existsSync(winSource))for(const entry of fs.readdirSync(winSource,{withFileTypes:true})){if(entry.isFile()&&entry.name.endsWith('CONTROLLER_SHA256.txt'))for(const h of fs.readFileSync(path.join(winSource,entry.name),'utf8').trim().split(/\s+/))if(validHex(h))evidenceControllers.add(h.toLowerCase());}
function normHash(x){return validHex(x)?x.toLowerCase():null;}
function safeRead(root,rel){let p=root;for(const seg of rel.split('/')){if(!seg||seg==='.'||seg==='..'||/[\\:]/.test(seg))throw Error('잘못된 실행기 파일 경로');p=path.join(p,seg);const st=fs.lstatSync(p,{throwIfNoEntry:false});if(!st)return null;if(st.isSymbolicLink())throw Error('연결된 실행기 파일/폴더는 사용하지 않습니다: '+rel);}if(!fs.statSync(p).isFile())throw Error('일반 실행기 파일이 필요합니다: '+rel);return fs.readFileSync(p);}
function parseReceipt(raw){if(raw===null)return {status:'missing',value:null};try{let t;if(raw[0]===0xff&&raw[1]===0xfe)t=raw.subarray(2).toString('utf16le');else if(raw[0]===0xfe&&raw[1]===0xff){const b=Buffer.from(raw.subarray(2));b.swap16();t=b.toString('utf16le');}else t=raw.toString('utf8').replace(/^\uFEFF/,'');const v=JSON.parse(t);if(!v||typeof v!=='object'||Array.isArray(v))throw Error();return {status:'parsed',value:v};}catch{return {status:'invalid-json',value:null};}}
function receiptRecord(root,rel,source){const raw=safeRead(root,rel),parsed=parseReceipt(raw);return {name:rel.split('/').at(-1),relative:rel,source,raw,...parsed};}
function publicReceipt(r,current,exe){const v=r.value;return {name:r.name,source:r.source,status:r.status,release:typeof v?.release==='string'&&/^[\w. -]{1,80}$/.test(v.release)?v.release:null,controllerMatches:normHash(v?.controller)===current,controllerKnown:evidenceControllers.has(normHash(v?.controller)),exeMatches:!!exe&&normHash(v?.exe)===exe,receiptHash:sha(r.raw)};}
function oldExeEvidence(app,expectedVersion){
 // This is identity checking for an explicitly bounded *replacement*, not proof
 // that the old binary is authentic. Never load or execute the old program.
 if(process.platform!=='win32')return {ok:false,reason:'Windows 파일 버전 검사는 Windows에서만 가능'};
 const exe=path.join(app,exeName);
 const script="$ErrorActionPreference='Stop';$p=$env:REFOUM_CHECK_EXE;$v=(Get-Item -LiteralPath $p).VersionInfo;$a=[Reflection.AssemblyName]::GetAssemblyName($p);@{fileVersion=$v.FileVersion;description=$v.FileDescription;assembly=$a.Name;assemblyVersion=$a.Version.ToString()}|ConvertTo-Json -Compress";
 let info;try{const cmd=Buffer.from(script,'utf16le').toString('base64');const ps=path.join(process.env.SystemRoot||'C:\\Windows','System32','WindowsPowerShell','v1.0','powershell.exe');info=JSON.parse(execFileSync(ps,['-NoProfile','-NonInteractive','-EncodedCommand',cmd],{env:{...process.env,REFOUM_CHECK_EXE:exe},encoding:'utf8',windowsHide:true,timeout:15000}).trim().replace(/^\uFEFF/,''));}catch{return {ok:false,reason:'기존 Windows 앱 파일 버전/어셈블리 읽기 실패'};}
 const runtimeMatches=runtimeNames.every(n=>{const expected=safeRead(path.join(__dirname,'NativeHost','WindowsApp','StaffRuntime'),n),actual=safeRead(app,n);return !!expected&&!!actual&&sha(actual)===sha(expected);});
 const ok=info.fileVersion===expectedVersion&&/^REFOUM-Flow-Unified(?:\.new)?$/i.test(info.assembly||'')&&info.assemblyVersion==='0.1.2.0'&&runtimeMatches;
 return {ok,fileVersion:info.fileVersion||null,assemblyMatches:/^REFOUM-Flow-Unified(?:\.new)?$/i.test(info.assembly||''),runtimeMatches,reason:ok?'known-version-and-runtime':'기존 앱 버전·어셈블리·WebView 런타임 중 불일치'};
}
function collectEvidence(launcher,current,exe){
 const active=receiptNames.map(n=>receiptRecord(launcher,'App/'+n,'installed'));
 const historical=[];
 // Only known application backup locations; do not read settings, accounts or DB.
 const backupFolders=new Set(['App.before-1.9.140','App.before-1.9.141','App.before-1.9.142','Native.before-1.9.140','Native.before-1.9.141','Native.before-1.9.142','Native.before-1.9.143']);
 for(const entry of fs.readdirSync(launcher,{withFileTypes:true}).filter(e=>e.isDirectory()&&/^(?:App|Native)\.before-1\.9\.14[0-3]-restored-[a-zA-Z0-9-]+$/.test(e.name)).sort((a,b)=>b.name.localeCompare(a.name)).slice(0,16))backupFolders.add(entry.name);
 for(const folder of backupFolders){
  const dir=path.join(launcher,folder),st=fs.lstatSync(dir,{throwIfNoEntry:false});if(!st||!st.isDirectory()||st.isSymbolicLink())continue;
  for(const n of folder.startsWith('Native.')?['receipt.after-server.json']:receiptNames){try{const r=receiptRecord(launcher,folder+'/'+n,folder);if(r.raw!==null)historical.push(r);}catch{/* An untrusted backup is not used as evidence. */}}
 }
 return {active,historical,report:[...active,...historical].map(r=>publicReceipt(r,current,exe))};
}
// Pure policy, used both by real file-backed inspection and synthetic regression tests.
function choose(current,exe,baseline,active,historical){
 const before=records.filter(r=>r.before===current),after=records.filter(r=>r.after===current);
 const match=(r,s,release)=>s.name===r.receipt&&s.value&&s.value.release===release&&normHash(s.value.controller)===current&&normHash(s.value.exe)===exe;
 for(const r of before){const p=active.find(s=>match(r,s,r.release));if(p)return {kind:'verified',item:r,target:p,proof:p};}
 for(const r of after){const p=active.find(s=>match(r,s,r.afterRelease||r.release));if(p){if(p.value.nativeRevision==='pending-native-rebuild')return {kind:'blocked',reason:'이전 통합 앱 교체가 완료되지 않았습니다. 자동 적용하지 않습니다.'};return {kind:'applied',item:r,target:p,proof:p};}}
 // This exact server+controller combination is the reported delivered 1.9.141.
 // The receipt name or release label may have been carried over by the earlier updater.
 // Never generalize this repair to other controller hashes or unknown server inventories.
 const item=before.find(r=>r.release==='1.9.141'&&known141.has(current));
 if(baseline!==recoveryBaseline||!item)return {kind:'blocked',reason:before.length||after.length?'설치 확인 파일 이름·버전·실행기/앱 SHA-256 검사 불일치':'등록되지 않은 원클릭 실행기 SHA-256'};
 const target=active.find(s=>s.name===canon);
 const proof=[...active,...historical].find(s=>s.value&&normHash(s.value.exe)===exe&&evidenceControllers.has(normHash(s.value.controller)));
 if(proof)return {kind:'metadata-repair',item,target,proof};
 // No self-consistent old receipt. A verified *new* native build must be staged,
 // and exact legacy runtime + Windows binary identity must be checked before replacement.
 return {kind:'replacement-candidate',item,target,proof:null};
}
function startupAllowed(kind,baseline,actual,current){
 if(kind==='verified'&&['1.9.144-approved','1.9.145-approved','1.9.146-approved','1.9.148-approved'].includes(baseline))return validHex(current)&&actual===current;
 if(kind==='applied')return validHex(current)&&actual===current;
 if(kind==='verified'&&baseline==='1.9.143-startup-integrity-repair')return actual==='f0ed14230f93ab167bd90ba4c1e8d259d98912c397ca6318ec5701d6886a46d8';
 return null;
}
function resolveLauncher(launcher,baseline,{inspectExe=oldExeEvidence}={}){
 const original=safeRead(launcher,'App/server-start.cjs'),exeBytes=safeRead(launcher,'App/'+exeName),current=sha(original),exe=sha(exeBytes);
 if(!original||!exeBytes)throw Error('원클릭 실행기 또는 기존 앱 파일이 없습니다.');
 const evidence=collectEvidence(launcher,current,exe);
 let selection=choose(current,exe,baseline,evidence.active,evidence.historical);
 let identity=null;
 if(selection.kind==='replacement-candidate'){
  identity=inspectExe(path.join(launcher,'App'),'1.9.141.0');
  if(!identity.ok)selection={kind:'blocked',reason:'기존 설치 확인 정보의 SHA-256 증거가 없고 '+identity.reason};
  else selection.kind='native-rebuild';
 }
 const startupHash=sha(safeRead(launcher,'App/START_ALL.ps1'));
 const startupKnown=startupAllowed(selection.kind,baseline,startupHash,sha(safeRead(path.join(__dirname,'NativeHost','WindowsApp','StaffRuntime'),'START_ALL.ps1')));
 if(startupKnown===false)selection={...selection,kind:'blocked',reason:'원클릭 시작 스크립트 START_ALL.ps1의 SHA-256이 해당 배포 기준과 다릅니다.'};
 const summary={startupHash,startupKnown,status:selection.kind,controllerHash:current,controllerKnown:knownControllers.has(current),exeHash:exe,receipt:selection.target?.name||null,receiptHash:selection.target?sha(selection.target.raw):null,proofSource:selection.proof?.source||null,proofName:selection.proof?.name||null,originalExeReceiptVerified:!!selection.proof,identity,receipts:evidence.report,reason:selection.reason||null};
 return {original,exeBytes,selection,summary};
}
function checkStage(launcher,stage){
 if(!stage)throw Error('설치 확인 정보 복구는 통합 설치기에서 새 앱 빌드/가상 호출 검사 후에만 가능합니다.');
 const real=fs.realpathSync(stage),base=fs.realpathSync(launcher);if(path.dirname(real).toLowerCase()!==base.toLowerCase()||!path.basename(real).startsWith('R10-native-stage-')||fs.lstatSync(stage).isSymbolicLink())throw Error('검증된 통합 앱 임시 빌드 폴더가 아닙니다.');
 const stageExe=safeRead(real,exeName),stageController=safeRead(real,'server-start.cjs'),receipt=parseReceipt(safeRead(real,canon)).value;
 if(!stageExe||!stageController||receipt?.nativeRevision!=='lunch-149'||receipt.release!=='1.9.149'||receipt.nativeFileVersion!=='1.9.149.0'||normHash(receipt.exe)!==sha(stageExe)||normHash(receipt.controller)!==sha(stageController)||sha(stageController)!==sha(safeRead(path.join(__dirname,'NativeHost','WindowsApp'),'server-start.cjs')))throw Error('새 앱 빌드 설치 확인 정보의 SHA-256이 맞지 않습니다.');
 if(!oldExeEvidence(real,'1.9.149.0').ok)throw Error('새 앱 Windows 버전 및 WebView 런타임 검사 실패');
}
function assertPreparedNativeBackup(launcher,summary,stage){
 const journal=parseReceipt(safeRead(launcher,'Native.before-1.9.149/journal.json')).value;
 if(!journal||journal.complete!==false||journal.rolledBack!==false||journal.newExe!==sha(safeRead(stage,exeName))||journal.receipt!==summary.receipt)throw Error('복구용 네이티브 백업 또는 교체 검사 기록을 확인할 수 없습니다. 통합 설치기로 적용하세요.');
 const saved=journal.launcherState;
 for(const key of ['status','controllerHash','exeHash','receipt','receiptHash'])if(!saved||saved[key]!==summary[key])throw Error('기존 실행기/앱이 백업 검사 이후 변경되었습니다: '+key);
 const entry=Array.isArray(journal.files)&&journal.files.find(f=>f.name===exeName);
 if(!entry||entry.existed!==true||entry.before!==summary.exeHash||sha(safeRead(launcher,'Native.before-1.9.149/files/'+exeName))!==summary.exeHash)throw Error('기존 앱 원본 백업 SHA-256 불일치');
}
module.exports={startupAllowed,resolveLauncher,choose,checkStage,assertPreparedNativeBackup,parseReceipt,receiptNames,sha,known141,recoveryBaseline};
