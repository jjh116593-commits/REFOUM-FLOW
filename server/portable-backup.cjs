'use strict';
// Offline recovery bundle: patient data is encrypted with the vault's data key;
// the key is wrapped by the administrator password. No plaintext patient data.
const fs=require('node:fs/promises'),path=require('node:path'),crypto=require('node:crypto');
const {seal,unseal,unlockVault}=require('./local-auth.cjs'),{atomicWrite}=require('./durable-io.cjs'),C=require('../src/core.js');
const FORMAT='PT-PORTABLE-RECOVERY-1';
function isWithin(a,b){const relative=path.relative(a,b);return relative===''||(!relative.startsWith('..'+path.sep)&&relative!=='..'&&!path.isAbsolute(relative));}
async function validateTarget(source,target){
 if(!path.isAbsolute(target))throw Error('외부 백업은 기존 폴더의 절대 경로를 지정하세요.');
 const src=await fs.realpath(source),dst=await fs.realpath(target);
 if(!(await fs.stat(dst)).isDirectory())throw Error('백업 위치가 폴더가 아닙니다.');
 if(isWithin(src,dst)||isWithin(dst,src))throw Error('백업 폴더와 운영 자료 폴더는 서로 포함되지 않아야 합니다. 별도 폴더를 선택하세요.');
 return dst;
}
function makeBundle(state,vault,key,messages,dockWork){C.validate(state);return {format:FORMAT,version:1,createdAt:new Date().toISOString(),vault,board:seal(state,key),...(messages?{messages}:{}),...(dockWork?{dockWork}:{})};}
function checkDockWork(envelope,key){if(!envelope)return;const data=unseal(envelope,key);if(data.version!==1||!Number.isSafeInteger(data.serial)||!data.memos||!data.users)throw Error("간편 업무 백업 오류");}
function readBundle(raw,password){
 let bundle;try{bundle=typeof raw==='string'?JSON.parse(raw):raw;}catch{throw Error('복구 묶음 JSON 형식 오류');}
 if(bundle?.format!==FORMAT||bundle.version!==1||bundle.vault?.version!==1||!Array.isArray(bundle.vault.users))throw Error('지원하지 않는 전체 복구 묶음입니다.');
 let key,state;
 try{key=unlockVault(bundle.vault,password);state=unseal(bundle.board,key);C.validate(state);if(bundle.messages&&!Array.isArray(unseal(bundle.messages,key).messages))throw Error('메시지 백업 오류');checkDockWork(bundle.dockWork,key);}
 catch{throw Error('생성 당시 관리자 비밀번호가 다르거나 복구 묶음이 손상되었습니다.');}
 finally{key?.fill(0);}
 return {bundle,state};
}
class PortableBackups{
 constructor(store,env){this.store=store;this.target=env.EXTERNAL_BACKUP_DIR?path.resolve(env.EXTERNAL_BACKUP_DIR):null;this.enabled=store.secure&&!!this.target;this.lastAt=null;this.lastError=null;this.lastRevision=-1;this.lastAttempt=0;this.running=null;this.closed=false;this.intervalMs=15*60000;this.keep=30;this.timer=null;this.loaded=false;this.lastVerifiedAt=null;this.lastVerifyError=null;this.lastFile=null;this.verifyRunning=null;}
 async loadStatus(){
  if(this.loaded)return;this.loaded=true;
  try{const data=JSON.parse(await fs.readFile(path.join(this.store.dir,'external-backup-status.json'),'utf8'));if(data.targetHash===crypto.createHash('sha256').update(this.target||'').digest('hex')){for(const k of ['lastAt','lastError','lastRevision','lastVerifiedAt','lastVerifyError','lastFile'])if(data[k]!==undefined)this[k]=data[k];}}catch{}
 }
 async saveStatus(){
  try{await atomicWrite(path.join(this.store.dir,'external-backup-status.json'),JSON.stringify({targetHash:crypto.createHash('sha256').update(this.target||'').digest('hex'),lastAt:this.lastAt,lastError:this.lastError,lastRevision:this.lastRevision,lastVerifiedAt:this.lastVerifiedAt,lastVerifyError:this.lastVerifyError,lastFile:this.lastFile}));}catch{this.lastError='백업 상태 이력 저장 실패. 자료 폴더 쓰기 권한·공간을 확인하세요.';}
 }
 async verifyLatest(){
  if(!this.enabled)throw Error('외부 백업 경로가 미설정입니다.');
  if(this.verifyRunning)return this.verifyRunning;
  this.verifyRunning=this.verifyFile().finally(()=>this.verifyRunning=null);return this.verifyRunning;
 }
 async verifyFile(){
  let temp;
  try{await this.loadStatus();await this.running;const dir=await validateTarget(this.store.dir,this.target);
   if(!this.lastFile||path.basename(this.lastFile)!==this.lastFile)throw Error('먼저 외부 백업을 생성하세요.');
   const file=path.join(dir,this.lastFile),stat=await fs.stat(file);if(stat.size>64*1024*1024)throw Error('64MB 파일 한도 초과');
   const raw=await fs.readFile(file,'utf8'),bundle=JSON.parse(raw);if(bundle.format!==FORMAT)throw Error('전체 백업 형식 오류');
   const state=unseal(bundle.board,this.store.key);C.validate(state);if(bundle.messages&&!Array.isArray(unseal(bundle.messages,this.store.key).messages))throw Error('메시지 백업 오류');
   checkDockWork(bundle.dockWork,this.store.key);
   temp=await fs.mkdtemp(path.join(this.store.dir,'.backup-test-'));await fs.chmod(temp,0o700);
   await atomicWrite(path.join(temp,'board.enc'),JSON.stringify(bundle.board));if(bundle.messages){await atomicWrite(path.join(temp,'messages.enc'),JSON.stringify(bundle.messages));const m=unseal(JSON.parse(await fs.readFile(path.join(temp,'messages.enc'),'utf8')),this.store.key);if(!Array.isArray(m.messages))throw Error('메시지 파일 복원 검사 오류');}await atomicWrite(path.join(temp,'accounts.json'),JSON.stringify(bundle.vault));
   if(bundle.dockWork){const file=path.join(temp,'dock-work.enc');await atomicWrite(file,JSON.stringify(bundle.dockWork));checkDockWork(JSON.parse(await fs.readFile(file,'utf8')),this.store.key);}
   const read=unseal(JSON.parse(await fs.readFile(path.join(temp,'board.enc'),'utf8')),this.store.key);C.validate(read);
   if(JSON.stringify(read)!==JSON.stringify(state)||await fs.readFile(path.join(temp,'accounts.json'),'utf8')!==JSON.stringify(bundle.vault))throw Error('시험 파일 재읽기 불일치');
   this.lastVerifiedAt=Date.now();this.lastVerifyError=null;return true;
  }catch(e){this.lastVerifyError='검사 실패: 백업 파일·폴더 연결·여유 공간·현재 서버 키를 확인하세요.';return false;}
  finally{if(temp)await fs.rm(temp,{recursive:true,force:true});await this.saveStatus();}
 }
 async tick(force=false){
  if(!this.enabled||this.closed)return false;
  if(this.running)return this.running;
  if(!force&&Date.now()-this.lastAttempt<this.intervalMs)return false;
  this.lastAttempt=Date.now();this.running=this.run(force).finally(()=>this.running=null);return this.running;
 }
 async run(force){
  try{
   await this.loadStatus();
   const dir=await validateTarget(this.store.dir,this.target),state=await this.store.read();
   const messagesRaw=await fs.readFile(path.join(this.store.dir,'messages.enc'),'utf8').catch(e=>{if(e.code==='ENOENT')return '';throw e;});const messageHash=crypto.createHash('sha256').update(messagesRaw).digest('hex');if(messagesRaw&&!Array.isArray(unseal(JSON.parse(messagesRaw),this.store.key).messages))throw Error('메시지 파일 형식 오류');
   const dockRaw=await fs.readFile(path.join(this.store.dir,'dock-work.enc'),'utf8').catch(e=>{if(e.code==='ENOENT')return '';throw e;});
   const dockWork=dockRaw?JSON.parse(dockRaw):null;checkDockWork(dockWork,this.store.key);
   const dockHash=crypto.createHash('sha256').update(dockRaw).digest('hex');
   if(!force&&state.revision===this.lastRevision&&messageHash===this.lastMessageHash&&dockHash===this.lastDockHash)return false;
   const vault=JSON.parse(await fs.readFile(this.store.env.LOCAL_AUTH_FILE||path.join(this.store.dir,'accounts.json'),'utf8'));
   const bytes=JSON.stringify(makeBundle(state,vault,this.store.key,messagesRaw?JSON.parse(messagesRaw):undefined,dockWork));if(Buffer.byteLength(bytes)>64*1024*1024)throw Error('복구 도구의 64MB 파일 한도를 초과했습니다.');
   const stamp=new Date().toISOString().replace(/[:.]/g,'-');
   // Scope retention by stable owner UUID: another installation's backups are
   // never removed merely because a common external directory was selected.
   const owner=vault.users.find(u=>u.role==='owner')?.id;
   if(!/^[a-f0-9-]{36}$/i.test(owner||''))throw Error('백업 소유 계정 식별자를 확인하세요.');
   const prefix='care-'+owner+'-';const file=path.join(dir,prefix+stamp+'.ptbackup');
   await atomicWrite(file,bytes);
   const reread=await fs.readFile(file,'utf8');
   if(crypto.createHash('sha256').update(reread).digest('hex')!==crypto.createHash('sha256').update(bytes).digest('hex'))throw Error('백업 저장 후 검증 실패');
   const check=JSON.parse(reread),decoded=unseal(check.board,this.store.key);C.validate(decoded);
   if(JSON.stringify(decoded)!==JSON.stringify(state))throw Error('백업 복호화 검증 실패');
   this.lastMessageHash=messageHash;this.lastDockHash=dockHash;this.lastAt=Date.now();this.lastRevision=state.revision;this.lastError=null;this.lastFile=path.basename(file);await this.saveStatus();
   const files=(await fs.readdir(dir)).filter(n=>n.startsWith(prefix)&&n.endsWith('.ptbackup')).sort();
   for(const name of files.slice(0,Math.max(0,files.length-this.keep)))await fs.unlink(path.join(dir,name));
   return true;
  }catch(e){this.lastError='외부 백업 실패: 대상 폴더·연결·쓰기 권한·공간 및 64MB 파일 한도를 확인하세요. 운영 기록 저장과는 별개입니다.';this.lastError+=' 오류 분류: '+(e.code||'검증/설정');await this.saveStatus();console.error(this.lastError);return false;}
 }
 start(){if(!this.enabled)return;this.tick();this.timer=setInterval(()=>this.tick(),30000);}
 async stop(){clearInterval(this.timer);await this.running;await this.verifyRunning;await this.tick(true);this.closed=true;}
 status(){return {enabled:this.enabled,lastAt:this.lastAt,error:this.lastError,intervalMinutes:15,retain:30,lastRevision:this.lastRevision,lastVerifiedAt:this.lastVerifiedAt,verifyError:this.lastVerifyError};}
}
async function restoreBundle(file,password,destination){
 const stat=await fs.stat(file);if(!stat.isFile()||stat.size>64*1024*1024)throw Error('64MB 이하 전체 복구 묶음을 선택하세요.');
 const original=await fs.readFile(file,'utf8'),{bundle,state}=readBundle(original,password);
 const parent=await fs.realpath(path.dirname(path.resolve(destination)));const dest=path.join(parent,path.basename(destination));
 if(dest===path.parse(dest).root)throw Error('시스템 루트에 복원할 수 없습니다.');
 // mkdir without recursive/exclusive creation: never overwrite or merge a
 // pre-existing data directory, including a symlink.
 await fs.mkdir(dest,{mode:0o700});
 try{
  await atomicWrite(path.join(dest,'accounts.json'),JSON.stringify(bundle.vault));
  await atomicWrite(path.join(dest,'board.enc'),JSON.stringify(bundle.board));
  if(bundle.messages)await atomicWrite(path.join(dest,'messages.enc'),JSON.stringify(bundle.messages));
  if(bundle.dockWork)await atomicWrite(path.join(dest,'dock-work.enc'),JSON.stringify(bundle.dockWork));
  const key=unlockVault(JSON.parse(await fs.readFile(path.join(dest,'accounts.json'),'utf8')),password);
  try{const read=unseal(JSON.parse(await fs.readFile(path.join(dest,'board.enc'),'utf8')),key);if(JSON.stringify(read)!==JSON.stringify(state))throw Error('복원 후 일치 검사 실패');if(bundle.dockWork)checkDockWork(JSON.parse(await fs.readFile(path.join(dest,'dock-work.enc'),'utf8')),key);}
  finally{key.fill(0);}
  if(await fs.readFile(file,'utf8')!==original)throw Error('시험 중 원본 파일이 변경되었습니다.');
  return {destination:dest,counts:{patients:state.patients.length,treatments:state.sessions.length},verified:true};
 }catch(e){await fs.rm(dest,{recursive:true,force:true});throw e;}
}
module.exports={FORMAT,PortableBackups,validateTarget,makeBundle,readBundle,restoreBundle};
