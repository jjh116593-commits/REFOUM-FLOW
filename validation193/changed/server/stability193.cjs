'use strict';
// Diagnostic state is independent of the board. A damaged marker cannot
// invalidate patient data or turn an interrupted stop into a successful one.
const fs=require('node:fs/promises'),path=require('node:path');
const {seal,unseal}=require('./local-auth.cjs'),{atomicWrite}=require('./durable-io.cjs');
const metrics=require('./metrics189.cjs');
const MiB=1024*1024,DAY=86400000;
const pause=ms=>new Promise(resolve=>setTimeout(resolve,ms));
async function retry(fn){
 for(let n=0;;n++)try{return await fn()}catch(e){
  if(n>=2||!['EBUSY','EMFILE','ENFILE','EAGAIN','ETIMEDOUT','EINTR','EPERM'].includes(e.code))throw e;
  await pause([85,350][n]);
 }
}
async function finish(store,monitor){
 let ok=false;
 try{
  if(!store.cloud)ok=await store.backup(await store.read(),'shutdown-'+Date.now());
  else ok=true;
 }finally{
  // Release the lock after reconstructing the standalone compatible board.
  // Even a backup failure must not prevent materialization.
  await store.close(monitor?()=>monitor.mark(ok?'clean':'backup-error'):undefined);
 }
 if(!ok)throw Error('종료 백업 실패. 운영 자료와 기존 백업을 보존하고 서버 자동 점검을 확인하세요.');
}
function forecast(rows,now,free){
 const first=rows.find(x=>now-x.at>=DAY&&now-x.at<=7*DAY);
 if(!first||first.free-free<MiB)return null;
 return Math.max(0,Math.floor(free*(now-first.at)/(first.free-free)/DAY));
}
function sampleStats(){
 const stats=metrics.report()[0].stats;
 const group=keys=>{
  const rows=keys.map(k=>stats[k]).filter(Boolean),n=rows.reduce((n,x)=>n+x.n,0);
  return {n,ms:n?Math.round(rows.reduce((n,x)=>n+x.avg*x.n,0)/n):null,slow:rows.reduce((n,x)=>n+x.slow,0)}
 };
 return {work:group(['work']),call:group(['call','deskSend','admission']),faults:stats.failed?.n||0};
}
class Monitor{
 constructor(store,delivery,external){
  this.store=store;this.delivery=delivery;this.external=external;
  this.file=path.join(store.dir,'operations193.enc');
  this.rows=[];this.samples=0;this.previous='first';this.at=Date.now();
 }
 async mark(last){
  if(this.blocked)return;
  try{
   await atomicWrite(this.file,JSON.stringify(seal({format:193,last,at:Date.now(),rev:this.store.state.revision,rows:this.rows},this.store.key)));
   this.writeError=false;
  }catch{this.writeError=true;console.error('서버 점검 기록 저장 실패. 디스크와 폴더 권한을 확인하세요.')}
 }
 async start(){
  try{
   const o=unseal(JSON.parse(await fs.readFile(this.file,'utf8')),this.store.key);
   if(o.format!==193||!['running','clean','backup-error'].includes(o.last)||!Array.isArray(o.rows))throw Error('format');
   this.previous=o.last;this.priorAt=o.at;this.rows=o.rows.slice(-672);
   if(o.rev>this.store.state.revision)this.previous='older';
  }catch(e){if(e.code!=='ENOENT'){this.previous='unknown';this.blocked=true}}
  await this.mark('running');
  await this.sample(false);
  this.timer=setInterval(()=>{void this.sample(true)},60000);this.timer.unref();
 }
 async sample(auto){
  if(this.busy||this.stopping)return this.busy;
  this.busy=this.read(auto).catch(()=>{this.error=true}).finally(()=>{this.busy=null});
  return this.busy;
 }
 async read(auto){
  const s=this.store,now=Date.now(),mem=Math.round(process.memoryUsage().rss/MiB);
  const space=await fs.statfs(s.dir),free=space.bavail*space.bsize;
  const board=(await fs.stat(path.join(s.dir,'board.enc'))).size;
  // Reserve space for the full snapshot, verified fallback and atomic rename.
  const full=Math.max(board,s.history?.fullSize193||0,s.lastFull193||0);
  const reserve=Math.max(128*MiB,full*4+16*MiB);
  const at=now,stats=sampleStats(),days=forecast(this.rows,now,free);
  const lag=Object.values(stats).some(x=>x.n>=5&&x.slow>=x.n/3);
  if(auto)this.samples=lag?this.samples+1:0;
  this.info={at,free,reserve,days,mem,stats,slow:this.samples>=3,low:free<reserve||days!=null&&days<7};
  this.error=false;
  const recent=this.rows.at(-1);
  if(!recent||now-recent.at>=900000||recent.at>now){
   this.rows=this.rows.filter(x=>x.at>now-7*DAY&&x.at<=now).slice(-671);
   this.rows.push({at,free,mem,...stats});
   await this.mark('running');
  }
  // Verify a portable snapshot with the existing isolated recovery tool
  // outside active hours. Defer if the last write was recent.
  const ext=this.external,hour=new Date(now+32400000).getUTCHours();
  if(auto&&ext?.enabled&&ext.lastAt&&!ext.running&&!ext.verifyRunning&&
    hour<5&&now-s.state.updatedAt>120000&&!s.backupJobs189&&!this.info.low&&
    !s.state.sessions.some(t=>t.status==='running'||t.status==='paused')&&
    now-(ext.lastVerifiedAt||0)>DAY&&now-(this.tried||0)>3600000){
   this.tried=now;await ext.verifyLatest();
  }
 }
 report(){
  const {store:s,delivery:d}=this;
  return {...this.info,stats:sampleStats(),previous:this.previous,priorAt:this.priorAt||0,
   error:!!(this.writeError||this.error||this.blocked),ackError:!!d.fault193,
   ackAt:d.saved193||0,auditError:!!s.auditError193,backupError:!!s.lastBackupError,
   checked:s.verified193||0,prior:this.rows.slice(-96)};
 }
 async stop(){this.stopping=true;clearInterval(this.timer);await this.busy;await this.delivery.tail193}
}
module.exports={Monitor,retry,finish,forecast};
