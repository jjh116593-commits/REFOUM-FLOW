'use strict';
/* Installation lifecycle data lives outside the patient schema. Only authenticated
   owners can enter/cancel maintenance; clinical commands remain read-only until
   the owner explicitly verifies the new server. No package code is run here. */
const fs=require('node:fs/promises'),path=require('node:path'),crypto=require('node:crypto');
const C=require('../src/core.js'),{makeBundle}=require('./portable-backup.cjs'),{unseal}=require('./local-auth.cjs'),{atomicWrite}=require('./durable-io.cjs');
const digest=v=>crypto.createHash('sha256').update(typeof v==='string'||Buffer.isBuffer(v)?v:JSON.stringify(v)).digest('hex');
const TICKET='maintenance-update.json';
function review(state,now=Date.now()){const r=C.closingReview(state,C.day(now),now);return {counts:r.counts,blocked:r.blocked};}
function validTicket(t){if(t?.format!=='CARE-UPDATE-1'||!['ready','staged'].includes(t.phase)||!/^[a-f0-9-]{36}$/i.test(t.id||'')||!Number.isSafeInteger(t.revision)||!/^[a-f0-9]{64}$/.test(t.stateHash||'')||typeof t.fromVersion!=='string'||!Number.isFinite(t.at))throw Error('업데이트 점검 파일이 손상되었습니다. 원본을 보존하고 관리자 점검이 필요합니다.');return t;}
async function readTicket(dir){try{return validTicket(JSON.parse(await fs.readFile(path.join(dir,TICKET),'utf8')));}catch(e){if(e.code==='ENOENT')return null;throw e;}}
async function verifiedBackup(store,folder,label){
 const state=await store.read(),accountPath=store.env.LOCAL_AUTH_FILE||path.join(store.dir,'accounts.json'),vault=JSON.parse(await fs.readFile(accountPath,'utf8'));
 if(!store.secure)throw Error('업데이트 백업은 로그인 암호화 서버에서만 지원합니다.');
 await fs.mkdir(folder,{recursive:true,mode:0o700});const file=path.join(folder,label+'.ptbackup'),bytes=JSON.stringify(makeBundle(state,vault,store.key));
 if(Buffer.byteLength(bytes)>64*1024*1024)throw Error('전체 복구 묶음 64MB 한도를 초과했습니다. 별도 백업 절차가 필요합니다.');
 await atomicWrite(file,bytes);const checkBytes=await fs.readFile(file),check=JSON.parse(checkBytes),decoded=unseal(check.board,store.key);C.validate(decoded);
 if(digest(checkBytes)!==digest(bytes)||digest(decoded)!==digest(state)||digest(check.vault)!==digest(vault))throw Error('업데이트 백업을 다시 읽어 비교하지 못했습니다.');
 return {file,sha256:digest(bytes),stateHash:digest(state),revision:state.revision,verifiedAt:Date.now(),accountHash:digest(vault)};
}
class Maintenance{
 constructor(store,root,version){this.store=store;this.root=root;this.version=version;this.ticket=null;this.preparing=false;this.clients=new Map();}
 get active(){return this.preparing||!!this.ticket;}
 async init(){if(!this.store.secure)return;this.ticket=await readTicket(this.store.dir);if(this.ticket&&digest(await this.store.read())!==this.ticket.stateHash)throw Error('업데이트 준비 이후 원본 자료가 변경되었습니다. 자동 진행하지 않습니다. 백업과 업데이트 점검 파일을 확인하세요.');}
 heartbeat(user,info){if(!/^[a-f0-9-]{36}$/i.test(info?.id||'')||typeof info.dirty!=='boolean')throw Error('화면 상태 형식 오류');this.clients.set(info.id,{id:info.id,userId:user.id,dirty:info.dirty,at:Date.now()});}
 liveClients(){const t=Date.now()-45000;for(const [id,c]of this.clients)if(c.at<t)this.clients.delete(id);return [...this.clients.values()];}
 status(){const peers=this.liveClients();return {enabled:this.store.secure,active:this.active,phase:this.preparing?'preparing':this.ticket?.phase||'idle',fromVersion:this.ticket?.fromVersion||null,targetVersion:this.ticket?.targetVersion||null,runningVersion:this.version,id:this.ticket?.id||null,preparedAt:this.ticket?.at||null,revision:this.ticket?.revision??null,backupVerifiedAt:this.ticket?.backupVerifiedAt||null,backupName:this.ticket?path.basename(this.ticket.backupFile):null,externalBackup:this.ticket?.externalBackup===true,clients:peers.length,dirtyClients:peers.filter(x=>x.dirty).length};}
 async prepare(user,options){
  if(!this.store.secure||user.role!=='owner')throw Error('로그인 암호화 서버 관리자만 업데이트를 준비합니다.');
  if(this.active)return this.status();
  if(options.confirmedStaff!==true)throw Error('모든 직원이 입력을 마쳤는지 직접 확인하세요.');
  if(this.liveClients().some(c=>c.dirty&&c.id!==options.clientId))throw Error('다른 화면에 저장하지 않은 입력이 있습니다. 저장하거나 취소한 뒤 다시 시도하세요.');
  const state=await this.store.read();if(state.revision!==options.revision)throw Error('준비 중 자료가 변경됐습니다. 최신 현황에서 다시 확인하세요.');if(review(state).blocked)throw Error('진행·미시작·미확인 치료, 미퇴실 환자 또는 대기 환자가 있습니다. 업무를 마친 뒤 업데이트하세요.');
  this.preparing=true;
  try{
   const id=crypto.randomUUID();let folder=path.join(this.store.dir,'backups'),external=false;
   if(this.store.env.EXTERNAL_BACKUP_DIR){const {validateTarget}=require('./portable-backup.cjs');folder=await validateTarget(this.store.dir,path.resolve(this.store.env.EXTERNAL_BACKUP_DIR));external=true;}
   else if(options.confirmSameDisk!==true)throw Error('외부 백업 폴더가 미설정입니다. 내부 백업은 같은 디스크의 사본임을 확인하세요.');
   const b=await verifiedBackup(this.store,folder,'care-update-'+id),ticket={format:'CARE-UPDATE-1',id,phase:'ready',fromVersion:this.version,at:Date.now(),preparedBy:user.id,revision:state.revision,stateHash:b.stateHash,backupFile:b.file,backupHash:b.sha256,backupVerifiedAt:b.verifiedAt,accountHash:b.accountHash,externalBackup:external};
   await atomicWrite(path.join(this.store.dir,TICKET),JSON.stringify(ticket,null,2));this.ticket=ticket;return this.status();
  }finally{this.preparing=false;}
 }
 async finish(user,confirm){if(user.role!=='owner')throw Error('관리자 확인이 필요합니다.');if(!this.ticket)return this.status();if(confirm!==true)throw Error('접속·버전·자료 유지 확인란을 체크하세요.');if(this.ticket.targetVersion&&this.ticket.targetVersion!==this.version)throw Error('준비한 새 버전과 실행 중 버전이 다릅니다. 새 서버를 확인하세요.');if(digest(await this.store.read())!==this.ticket.stateHash)throw Error('업데이트 점검 중 자료가 변경되었습니다. 원본을 먼저 확인하세요.');await this.archive('verified',user.id);return this.status();}
 async cancel(user,confirm){if(user.role!=='owner'||confirm!==true)throw Error('관리자 취소 확인이 필요합니다.');if(this.preparing)throw Error('백업 검증 중입니다. 끝난 후 취소하세요.');if(this.ticket)await this.archive('cancelled',user.id);return this.status();}
 async archive(outcome,actor){const t=this.ticket;if(!t)return;await atomicWrite(path.join(this.store.dir,'backups','update-audit-'+t.id+'.json'),JSON.stringify({...t,outcome,finishedAt:Date.now(),finishedBy:actor,runningVersion:this.version},null,2));await fs.unlink(path.join(this.store.dir,TICKET));this.ticket=null;}
}
module.exports={Maintenance,TICKET,digest,review,readTicket,validTicket,verifiedBackup};
