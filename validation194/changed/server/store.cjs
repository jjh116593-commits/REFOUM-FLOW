'use strict';
const fs=require('node:fs/promises'),path=require('node:path');
const {seal,unseal}=require('./local-auth.cjs');
const {atomicWrite}=require('./durable-io.cjs');
const metrics189=require('./metrics189.cjs');
const C=require('../src/core.js'),{eventsForCommit}=require('./routing.cjs');
class Store {
 constructor(env){this.cloud=env.APP_MODE==='cloud';this.secure=env.APP_MODE==='local-secure';this.key=this.secure?Buffer.from(env.PT_DATA_KEY||'','base64'):null;this.lastBackupAt=null;this.lastBackupError=null;this.env=env;this.dir=path.resolve(env.DATA_DIR||path.join(__dirname,'../data'));this.url=(env.SUPABASE_URL||'').replace(/\/$/,'');this.clinic=env.CLINIC_ID;this.state=null;}
 async storagePreview(install=path.resolve(__dirname,'..')){
  const totals={data:0,backup:0,patch:0,staging:0,logs:0};
  const candidates=[];
  let partial=false,count=0;
  async function walk(dir,kind,depth=0){
   if(depth>16||count>=50000){partial=true;return;}
   let entries;
   try{if(!(await fs.lstat(dir)).isDirectory())return;entries=await fs.readdir(dir,{withFileTypes:true});}
   catch(e){if(e.code!=='ENOENT')partial=true;return;}
   for(const e of entries){
    if(++count>50000){partial=true;break;}
    if(e.isSymbolicLink())continue;
    const file=path.join(dir,e.name);
    let category=kind;
    if(kind==='root'){
     if(/^REFOUM.*_BACKUP-staging-/i.test(e.name))category='staging';
     else if(/^REFOUM.*_BACKUP$/i.test(e.name))category='backup';
     else if(/^REFOUM.*\.zip$/i.test(e.name))category='patch';
     else if(/^logs?$|\.log(?:\.\d+)?$/i.test(e.name))category='logs';
     else continue;
    }else if(kind==='data'&&e.isDirectory()&&e.name==='backups')category='backup';
    if(e.isDirectory()){await walk(file,category,depth+1);continue;}
    if(!e.isFile())continue;
    try{const st=await fs.lstat(file);if(!st.isFile())continue;
     totals[category]+=st.size;
     if(category==='logs'&&/\.log\.\d+$|\.old\.log$/i.test(e.name)&&Date.now()-st.mtimeMs>30*86400000)
      candidates.push({file:path.relative(install,file),bytes:st.size});
    }catch{partial=true;}
   }
  }
  await walk(this.dir,'data');
  if(path.resolve(install)!==path.resolve(this.dir))await walk(install,'root');
  return {totals,candidates,partial};
 }
 async rest(route,method='GET',body,extra={}){
  const r=await fetch(this.url+'/rest/v1/'+route,{method,headers:{apikey:this.env.SUPABASE_SERVICE_ROLE_KEY,Authorization:'Bearer '+this.env.SUPABASE_SERVICE_ROLE_KEY,'Content-Type':'application/json',...extra},body:body===undefined?undefined:JSON.stringify(body),signal:AbortSignal.timeout(12000)});
  const raw=await r.text();let data;try{data=raw?JSON.parse(raw):null;}catch{data=null;}
  if(!r.ok){const e=new Error('데이터베이스 요청 실패 ('+r.status+'). 서버 설정과 권한을 확인하세요.');e.status=503;e.dbCode=data?.code;throw e;}return data;
 }
 async init(){
  if(this.secure&&this.key.length!==32)throw Error('암호화 키가 없습니다. scripts/launch.cjs로 실행하세요.');
  if(this.cloud){
   for(const k of ['SUPABASE_URL','SUPABASE_ANON_KEY','SUPABASE_SERVICE_ROLE_KEY','CLINIC_ID','PUBLIC_ORIGIN'])if(!this.env[k])throw new Error('Missing '+k);
   if(!/^https:\/\/[a-z0-9.-]+(?::\d+)?$/i.test(this.url))throw new Error('SUPABASE_URL must be HTTPS.');
   if(!/^[a-f0-9-]{36}$/i.test(this.clinic))throw new Error('Invalid CLINIC_ID');
   if(!this.env.PUBLIC_ORIGIN.startsWith('https://')&&this.env.NODE_ENV==='production')throw new Error('Production requires HTTPS PUBLIC_ORIGIN.');
   const rows=await this.rest('pt_boards?clinic_id=eq.'+this.clinic+'&select=data');
   if(!rows.length)await this.rest('pt_boards','POST',{clinic_id:this.clinic,revision:0,data:C.createState()},{Prefer:'resolution=ignore-duplicates'});
   await this.read();
  }else{
   await fs.mkdir(this.dir,{recursive:true,mode:0o700});await fs.mkdir(path.join(this.dir,'backups'),{recursive:true,mode:0o700});
   await this.acquireLock();
   const prior=(await fs.readdir(path.join(this.dir,'backups'))).filter(n=>/^(hourly|daily)-/.test(n));if(prior.length){const stats=await Promise.all(prior.map(n=>fs.stat(path.join(this.dir,'backups',n))));this.lastBackupAt=Math.max(...stats.map(x=>x.mtimeMs));}
   try{const raw=JSON.parse(await fs.readFile(path.join(this.dir,this.secure?'board.enc':'board.json'),'utf8'));if(this.secure){
    this.history=new (require('./archive192.cjs').History)(this.dir,this.key,this.env.LOCAL_AUTH_FILE);
    this.state=await this.history.open(raw);
   }else this.state=C.normalizeState(raw);}catch(e){if(e.code!=='ENOENT')throw new Error('Existing demo data could not be read. Restore a verified backup; refusing to overwrite.');const backups=await fs.readdir(path.join(this.dir,'backups'));const evidence=await fs.access(path.join(this.dir,'history192')).then(()=>true,()=>false)||backups.some(n=>/\.(enc|json)$/.test(n))||await fs.access(path.join(this.dir,'audit.ndjson')).then(()=>true,()=>false);if(evidence)throw new Error('기존 기록 파일이 누락되었지만 백업/감사 기록이 있습니다. 빈 현황판을 만들지 않습니다. 원래 자료를 보존하고 RECOVER로 복구하세요.');this.state=C.createState(Date.now(),!this.secure);await this.atomic(path.join(this.dir,this.secure?'board.enc':'board.json'),this.state);}
  }
 }
 async acquireLock(){const f=path.join(this.dir,'server.lock');try{await fs.writeFile(f,String(process.pid),{flag:'wx',mode:0o600});}catch(e){if(e.code!=='EEXIST')throw e;const pid=Number(await fs.readFile(f,'utf8'));let alive=true;try{process.kill(pid,0);}catch(ex){if(ex.code==='ESRCH')alive=false;}if(alive)throw Error('같은 자료 폴더에서 다른 서버가 실행 중입니다.');await fs.unlink(f);await fs.writeFile(f,String(process.pid),{flag:'wx',mode:0o600});}this.lockFile=f;}
 async close(after193){await this.backups189;if(this.history?.split&&this.state)await this.history.materialize(this.state);if(after193)await after193();if(this.lockFile){const f=this.lockFile;this.lockFile=null;try{if(Number(await fs.readFile(f,'utf8'))===process.pid)await fs.unlink(f);}catch(e){if(e.code!=='ENOENT')throw e;}}}
 async atomic(file,value,background=false){
  const start=performance.now();
  let bytes;
  if(this.secure&&value?.visits?.length>=128){
   const history=require('./history191.cjs');
   bytes=background?await history.encodeBackup(value,this.key):history.encodeBoard(value,this.key);
  }else bytes=JSON.stringify(this.secure?seal(value,this.key):value);
  metrics189.phase('prepare',performance.now()-start);
  const t=performance.now();await atomicWrite(file,bytes);
  metrics189.phase('write',performance.now()-t);
  return bytes;
 }
 async read(){if(!this.cloud)return C.copy(this.state);const rows=await this.rest('pt_boards?clinic_id=eq.'+this.clinic+'&select=data,revision');if(!rows.length)throw new Error('병원 현황판이 없습니다.');return rows[0].data;}
 async commit(next,previous,actor,command){
  if(next.revision===previous.revision)return true;
  if(!this.cloud){if(this.state.revision!==previous.revision)return false;
   if(C.day(previous.updatedAt)!==C.day(next.updatedAt)){
    // Keep the immutable pre-midnight state; the new treatment does not queue
    // behind the entire previous day's backup.
    this.scheduleBackup189(previous,'daily-'+C.day(previous.updatedAt));
   }
   const frozen=this.secure&&next.visits?.length>=128?require('./history191.cjs').draft(next):C.copy(next);
   const split=this.history?.ready&&frozen.visits?.length>=128;
   let encoded189;
   if(split)await this.history.save(frozen,metrics189);
   else{
    encoded189=await this.atomic(path.join(this.dir,this.secure?'board.enc':'board.json'),next);
    if(this.history){this.history.split=false;if(this.history.ready)this.history.info.mode='single'}
   }
   this.state=frozen;const hour=new Date(next.updatedAt+32400000).toISOString().slice(0,13).replace('T','-');if(this.backupHour!==hour){
    // Reuse exactly the immutable bytes from the durable commit, never a live state reference.
    this.backupHour=hour;
    this.scheduleBackup189(split?frozen:null,'hourly-'+hour,encoded189).then(ok=>{if(!ok&&this.backupHour===hour)this.backupHour=null});
   }
   await fs.appendFile(path.join(this.dir,'audit.ndjson'),JSON.stringify({at:next.updatedAt,actor,command,revision:next.revision})+'\n',{mode:0o600}).catch(()=>{this.auditError193=true;console.error('감사 기록 추가 실패. 업무 저장 완료. 저장 공간을 확인하세요.')});return true;
  }
  const alerts=eventsForCommit(previous,next,command);
  const result=await this.rest('rpc/pt_commit','POST',{p_clinic:this.clinic,p_revision:previous.revision,p_data:next,p_actor:actor==='worker'?null:actor,p_command:command,p_alerts:alerts});
  return result===true;
 }
 async backup(value,label){return this.scheduleBackup189(value,label)}
 scheduleBackup189(value,label,encoded){
  this.backupJobs189=(this.backupJobs189||0)+1;
  const work=async()=>{
   const start=performance.now();
   try{const file=path.join(this.dir,'backups',label+(this.secure?'.enc':'.json'));if(this.secure&&value?.visits?.length>=128)await new Promise(resolve=>setImmediate(resolve));
    await require('./stability193.cjs').retry(async()=>{
     let bytes=encoded;
     if(bytes)await atomicWrite(file,bytes);else bytes=await this.atomic(file,value,true);
     const chunks=Array.isArray(bytes)?bytes:[bytes];
     const size=chunks.reduce((n,part)=>n+Buffer.byteLength(part),0);
     if((await fs.stat(file)).size!==size)throw Error('백업 길이 불일치');
     if(!label.startsWith('hourly-')){
      const saved=await fs.readFile(file);
      let offset=0;
      for(const part of chunks){
       const buf=Buffer.isBuffer(part)?part:Buffer.from(part,'utf8');
       if(!buf.equals(saved.subarray(offset,offset+buf.length)))throw Error('백업 검증 실패');
       offset+=buf.length;
      }
      if(offset!==saved.length)throw Error('백업 검증 실패');
      this.verified193=Date.now();
     }
     this.lastFull193=size;
    });
    this.lastBackupAt=Date.now();this.lastBackupError=null;const names=(await fs.readdir(path.join(this.dir,'backups'))).filter(n=>/^(daily|hourly|shutdown)-/.test(n)).sort();for(const type of ['daily','hourly','shutdown']){const rows=names.filter(n=>n.startsWith(type+'-'));for(const n of rows.slice(0,Math.max(0,rows.length-(type==='daily'?30:type==='hourly'?48:7))))await fs.unlink(path.join(this.dir,'backups',n));}return true}catch(e){this.lastBackupError='자동 백업에 실패했습니다. 외부 백업과 디스크 공간을 확인하세요.';console.error(this.lastBackupError);return false}
   finally{this.backupJobs189--;metrics189.phase('backup',performance.now()-start)}
  };
  this.backups189=(this.backups189||Promise.resolve()).then(work,work);
  return this.backups189;
 }
 async restore(next,previous,actor){await this.backups189;if(this.cloud)throw Error('클라우드 복원은 별도 검증 절차가 필요합니다.');await this.atomic(path.join(this.dir,'backups','before-restore-'+Date.now()+(this.secure?'.enc':'.json')),previous);return this.commit(next,previous,actor,'RESTORE');}
 async member(userId){return (await this.rest('pt_members?clinic_id=eq.'+this.clinic+'&user_id=eq.'+encodeURIComponent(userId)+'&select=role'))[0];}
 async subscribe(userId,subscription){
  const rows=await this.rest('pt_push_subscriptions?on_conflict=endpoint','POST',{clinic_id:this.clinic,user_id:userId,endpoint:subscription.endpoint,subscription},{Prefer:'resolution=merge-duplicates,return=representation'});
  if(rows?.[0])await this.requeueSubscription(rows[0].id);
 }
 async updateRoute(userId,endpoint,routing){
  const query='pt_push_subscriptions?clinic_id=eq.'+this.clinic+'&user_id=eq.'+encodeURIComponent(userId)+'&endpoint=eq.'+encodeURIComponent(endpoint);
  const rows=await this.rest(query+'&select=id,subscription');if(!rows?.length)throw new Error('현재 계정의 푸시 구독이 없습니다. 알림을 다시 등록하세요.');
  await this.rest(query,'PATCH',{subscription:{...rows[0].subscription,routing}});await this.requeueSubscription(rows[0].id);
 }
 async requeueSubscription(id){
  // Only unacknowledged alerts are retried; delivery performs another account
  // and assignment check. Already-sent entries never restart here.
  const state=await this.read(),pending=state.alerts.filter(a=>!a.ackAt);
  if(!pending.length)return;
  const rows=pending.map(a=>({clinic_id:this.clinic,event_id:a.id,subscription_id:id,payload:{eventId:a.id,bedNumber:a.bedNumber,therapy:a.therapy,at:a.at}}));
  await this.rest('pt_push_outbox?on_conflict=event_id,subscription_id','POST',rows,{Prefer:'resolution=ignore-duplicates'});
  await this.rest('pt_push_outbox?clinic_id=eq.'+this.clinic+'&subscription_id=eq.'+id+'&status=eq.cancelled&last_error=eq.route-filtered','PATCH',{status:'pending',attempts:0,next_attempt:new Date().toISOString(),last_error:null,leased_until:null});
 }
 async unsubscribe(userId,endpoint){await this.rest('pt_push_subscriptions?clinic_id=eq.'+this.clinic+'&user_id=eq.'+userId+'&endpoint=eq.'+encodeURIComponent(endpoint),'DELETE');}
}
module.exports={Store};
