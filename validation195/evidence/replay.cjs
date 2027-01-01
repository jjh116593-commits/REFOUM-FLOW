'use strict';
// node replay.cjs /path/to/isolated/1.9.195-runtime [--smoke] [--previous-day]
// Dedicated synthetic data and a local-only server. No network requests off loopback.
// First execute all clinical mutations once, then repeat the same requests following a clean restart.
const fs=require('node:fs/promises'),path=require('node:path');
const assert=require('node:assert/strict'),{isDeepStrictEqual}=require('node:util');
const net=require('node:net'),http=require('node:http');
const {randomUUID,createHash}=require('node:crypto'),{spawn}=require('node:child_process');
const {once}=require('node:events'),{setTimeout:sleep}=require('node:timers/promises');
const source=path.resolve(process.argv[2]),smoke=process.argv.includes('--smoke'),previous=process.argv.includes('--previous-day');
const total=smoke?92:5060,clients=12;
const route='/api/fix67/quick-action',checkRoute='/api/clinical-status193';
const indices=Array.from({length:clients},(_,i)=>i),clock=()=>performance.now(),iso=()=>new Date().toISOString();
const output=path.resolve(process.env.RF_PROOF||'.',(previous?'previous-':'today-')+(smoke?'smoke-':'run-')+iso().replace(/[:.]/g,'-')+'.json');
const start=clock(),summary={startedAt:iso(),version:'1.9.195',node:process.version,synthetic:true,previousDay:previous,staffSessions:clients,memory:[],network:'loopback only',
 clinicalEndpoint:route,uniqueTarget:total,successful:0,operations:{start:0,pause:0,check:0,end:0},replayAcknowledged:0,httpStatus:{},paceWaitMs:0};
const sha=x=>createHash('sha256').update(x).digest('hex');
const ops={start:'START',pause:'PAUSE',check:'MARK_PERFORMED',end:'STOP'};
const decimal=n=>Math.round(n*10)/10;
function stats(data){
 const a=data.slice().sort((a,b)=>a-b),p=q=>decimal(a[Math.ceil(a.length*q)-1]);
 return {count:a.length,p50:p(.5),p95:p(.95),p99:p(.99),max:p(1)};
}
async function note(stage){
 summary.stage=stage;summary.asOf=iso();summary.elapsedSec=decimal((clock()-start)/1000);
 await fs.writeFile(output+'.tmp',JSON.stringify(summary,null,2)+'\n');
 await fs.rename(output+'.tmp',output);
 console.log(summary.asOf,stage,summary.successful,summary.replayAcknowledged);
}
async function main(tmp){
 const root=path.join(tmp,'runtime'),dir=path.join(tmp,'synthetic');
 await fs.mkdir(dir);await fs.mkdir(root);
 for(const name of ['package.json','package-lock.json','release.json','server','src','public','scripts']){
  await fs.cp(path.join(source,name),path.join(root,name),{recursive:true});
 }
 assert.equal(require(path.join(root,'package.json')).version,summary.version);
 const pins=await fs.readFile(path.join(__dirname,'../acceptance/runtime.sha256'),'utf8');
 summary.inventorySHA256=sha(pins);
 summary.runnerSHA256=sha(await fs.readFile(__filename));
 const paths=new Set();
 for(const line of pins.trim().split('\n')){
  const [digest,file]=line.split('  ');
  assert(!file.includes('..')&&!paths.has(file));
  assert.equal(sha(await fs.readFile(path.join(source,file))),digest,file);
  paths.add(file);
 }
 assert.equal(paths.size,302);
 const C=require(path.join(root,'src/core.js')),auth=require(path.join(root,'server/local-auth.cjs'));
 const loadedFiles=(await Promise.all(['server','src'].map(async sub=>{
  const files=(await fs.readdir(path.join(root,sub),{recursive:true,withFileTypes:true})).filter(file=>file.isFile());
  return files.map(file=>path.relative(root,path.join(file.parentPath,file.name)));
 }))).flat().sort();
 const hash=createHash('sha256');
 for(const file of loadedFiles)hash.update(file+'\0'+sha(await fs.readFile(path.join(root,file)))+'\n');
 summary.serverSrcFiles=loadedFiles.length;
 summary.serverSrcInventorySha256=hash.digest('hex');
 const accountFile=path.join(dir,'accounts.json'),board=path.join(dir,'board.enc');
 const vault=await auth.createVault(dir,'syntheticAdmin',randomUUID()),local=new auth.LocalAuth(accountFile);
 await local.init();
 const users=indices.map(i=>({email:'load195staff'+i,password:randomUUID()}));
 for(const u of users)await local.manageAccount({action:'create',username:u.email,password:u.password,role:'staff'});
 const actors=users.map(u=>local.listAccounts().find(x=>x.username===u.email).id);
 assert.equal(new Set(actors).size,clients);
 const t=Date.now()-(previous?86400000:0);
 let s=C.createState(t,false);
 const apply=command=>{s=C.reduce(s,command,t,'fixture')};
 while(s.beds.length<clients)apply({type:'ADD_BED'});
 for(const i of indices)apply({type:'ADMIT',bedId:s.beds[i].id,chart:'T'+(1000+i),name:'가상시험'+i,therapies:[
  {therapyId:'heat',trackingMode:'timer',seconds:3600},{therapyId:'deep',trackingMode:'check'}]});
 const targets=indices.map(i=>{
  const {id:bedId,visitId}=s.beds[i];
  const tx=s.sessions.filter(row=>row.visitId===visitId);
  return {bedId,visitId,timer:tx.find(x=>C.trackingMode(x)==='timer').id,check:tx.find(x=>C.trackingMode(x)==='check').id};
 });
 C.validate(s);
 summary.activeVisits=s.visits.length;
 summary.activeBeds=targets.length;
 summary.historicalVisits=0;
 summary.restart='clean SIGTERM and new server process with the original encrypted data';
 summary.initialRevision=s.revision;
 await fs.writeFile(board,JSON.stringify(auth.seal(s,vault.key)));
 const free=net.createServer();free.listen(0,'127.0.0.1');await once(free,'listening');
 const port=free.address().port,origin='http://127.0.0.1:'+port;
 await new Promise(resolve=>free.close(resolve));
 let child,exit;
 const cookies=[],traffic=indices.map(()=>[]);
 async function pace(indices){
  // One persistent client identity for each worker. The server allows 300 requests
  // per user per minute. Stay below 297 in 61s, including login and verification traffic.
  const at=clock();let wait=0;
  for(const i of indices){
   const events=traffic[i];while(events.length&&events[0]<at-61000)events.shift();
   if(events.length>=296)wait=Math.max(wait,events[0]+61020-at);
  }
  if(wait>0){summary.paceWaitMs+=Math.ceil(wait);await sleep(Math.ceil(wait))}
 }
 async function request(i,url,data){
  const started=clock();
  const req=http.request(origin+url,{method:data?'POST':'GET',localAddress:'127.0.0.'+(i+2),
   headers:{Origin:origin,'Content-Type':'application/json','X-Care-Version':summary.version,'X-RF-Target':'187',Cookie:cookies[i]||''},
   signal:AbortSignal.timeout(90000)});
  const pending=once(req,'response');req.end(data?JSON.stringify(data):undefined);
  const [res]=await pending;let raw='';res.setEncoding('utf8');
  traffic[i].push(clock());
  for await(const chunk of res)raw+=chunk;
  summary.httpStatus[res.statusCode]=(summary.httpStatus[res.statusCode]||0)+1;
  assert.equal(res.statusCode,200,url+' HTTP '+res.statusCode);
  if(url==='/api/auth/login')cookies[i]=res.headers['set-cookie'].map(line=>line.split(';')[0]).join('; ');
  const body=JSON.parse(raw);return {body,ms:clock()-started};
 }
 async function boot(){
  child=spawn(process.execPath,['server/server.cjs'],{cwd:root,env:{
   APP_MODE:'local-secure',DATA_DIR:dir,LOCAL_AUTH_FILE:accountFile,PT_DATA_KEY:vault.key.toString('base64'),
   PUBLIC_ORIGIN:origin,PORT:String(port),HOST:'127.0.0.1'},stdio:['ignore','ignore','inherit']});
  exit=once(child,'exit');
  for(let i=0;;i++){
   assert(i<300&&child.exitCode===null,'boot failed');
   try{await request(0,'/api/config');break}catch(e){if(e.code!=='ECONNREFUSED')throw e;await sleep(75)}
  }
  await pace(indices);await Promise.all(indices.map(i=>request(i,'/api/auth/login',users[i])));
  assert.equal(new Set(cookies).size,clients);
 }
 async function memory(phase){
  await pace([0]);
  const {body:{live195:live}}=await request(0,'/api/health188');
  assert(live.rssMiB>0&&live.heapMiB>0);
  summary.memory.push({phase,elapsedSec:decimal((clock()-start)/1000),writes:summary.successful,replays:summary.replayAcknowledged,
   rssMiB:live.rssMiB,heapMiB:live.heapMiB});
 }
 async function idle(phase){
  await memory(phase);
  if(!smoke){await sleep(60000);await memory(phase+'-idle60')}
 }
 async function stop(){
  if(!child)return;
  if(child.exitCode===null&&child.signalCode===null)child.kill('SIGTERM');
  const timer=setTimeout(()=>child.kill('SIGKILL'),120000);
  try{const [code]=await exit;child=null;assert.equal(code,0,'shutdown failed')}finally{clearTimeout(timer)}
 }
 const waves=[],expected=new Map(),byStaff=indices.map(()=>[]),first=[],replays=[];
 let revision=s.revision;
 async function status(){
  let count=0;
  for(let n=0;n<byStaff[0].length;n+=32){
   await pace(indices);
   await Promise.all(indices.map(async i=>{
    const ids=byStaff[i].slice(n,n+32);
    const {body}=await request(i,checkRoute,{ids});
    assert.equal(body.revision,revision,'unexpected revision in receipt checks');
    assert(isDeepStrictEqual(body.found,ids),'missing or mismatched receipt IDs');
    count+=body.found.length;
   }));
  }
  assert.equal(count,total);
  return count;
 }
 async function checkDisk(){
  const read=async file=>auth.unseal(JSON.parse(await fs.readFile(path.join(dir,file))),vault.key);
  const saved=await read('board.enc');C.validate(saved);
  const archive=total>4096?(await read('recent-requests193.enc')).rows:[];
  const rows=new Map();let mismatch=0,duplicate=0,overlap=0;
  for(const list of [archive,saved.requests]){
   const once=new Set();
   for(const row of list){
    if(once.has(row.id))duplicate++;
    once.add(row.id);
    if(rows.has(row.id)){
     if(!isDeepStrictEqual(rows.get(row.id),row))mismatch++;
     else overlap++;
    }
    rows.set(row.id,row);
   }
  }
  const log=(await fs.readFile(path.join(dir,'audit.ndjson'),'utf8')).trim().split('\n').map(line=>JSON.parse(line));
  const audits=new Map();
  for(const e of log){if(audits.has(e.revision))duplicate++;audits.set(e.revision,e)}
  let missing=0;
  for(const [id,want] of expected){
   const row=rows.get(id),e=audits.get(want.revision);
   if(!row||!e){missing++;continue}
   if(row.actor!==want.actor||row.base188!==want.base||row.revision!==want.revision||row.fingerprint!==want.digest||
      e.actor!==want.actor||e.command!==want.type)mismatch++;
  }
  const unexpected=[...rows.keys()].filter(id=>!expected.has(id)).length;
  for(const target of targets){
   const timer=saved.sessions.find(x=>x.id===target.timer),check=saved.sessions.find(x=>x.id===target.check);
   if(timer?.status!=='stopped'||check?.manualChecks?.length!==1||!C.checked(check))mismatch++;
  }
  const backupNames=(await fs.readdir(path.join(dir,'backups'))).filter(n=>n.startsWith('shutdown-')).sort();
  assert(backupNames.length>0,'no shutdown backup');
  const backup=await read('backups/'+backupNames.at(-1));
  const result={revision:saved.revision,auditRows:log.length,currentReceipts:saved.requests.length,archiveReceipts:archive.length,
   sameReceiptInBothStorageWindows:overlap,uniqueStoredIDs:rows.size,missing,duplicate,mismatch,unexpected,backupMatches:isDeepStrictEqual(backup,saved)};
  assert(saved.revision===revision&&log.length===total&&rows.size===total&&!missing&&!duplicate&&!mismatch&&!unexpected&&result.backupMatches,
   'stored verification failed '+JSON.stringify(result));
  return result;
 }
 try{
  await boot();await memory('initial');await note('committing');
  const commitStart=clock();
  for(let n=0;n<Math.ceil(total/clients);n++){
   const wave=[];
   for(const i of indices){
    const count=Math.floor(total/clients)+(i<total%clients?1:0);
    if(n>=count)continue;
    const op=n===count-1?'end':n===count-2?'check':n%2?'pause':'start';
    const {bedId,visitId,timer,check}=targets[i];
    const data={requestId:randomUUID(),revision,bedId,visitId,op,sessionId:op==='check'?check:timer,...(op==='end'?{reason:'가상 시험'}:{})};
    wave.push({i,data});
   }
   await pace(wave.map(x=>x.i));
   const numbers=await Promise.all(wave.map(async({i,data})=>{
    const {ms,body}=await request(i,route,data);
    assert(!body.replayed&&!expected.has(data.requestId),'duplicate initial request');
    const bed=body.beds.find(b=>b.id===data.bedId);
    assert(bed&&bed.visitId===data.visitId,'unexpected visit');
    const tx=bed.therapies.find(t=>t.id===data.sessionId);
    assert.equal(tx?.status,({start:'running',pause:'paused',check:'completed',end:'stopped'})[data.op]);
    expected.set(data.requestId,{actor:actors[i],base:revision,revision:body.revision,digest:sha(JSON.stringify(['quick187',data])),type:ops[data.op]});
    byStaff[i].push(data.requestId);summary.successful++;summary.operations[data.op]++;first.push(ms);
    return body.revision;
   }));
   numbers.sort((a,b)=>a-b).forEach((v,k)=>assert.equal(v,revision+k+1,'revision sequence'));
   revision+=wave.length;waves.push(wave);
   if(n%50===49)await memory('writes');
   if(n%25===24)await note('committing');
  }
  summary.commitElapsedSec=decimal((clock()-commitStart)/1000);summary.commitMs=stats(first);
  summary.waves=waves.length;summary.confirmedBeforeRestart=await status();
  await idle('stored');await stop();summary.beforeRestart=await checkDisk();await note('restarting');
  await boot();await memory('restarted');summary.confirmedAfterRestart=await status();await note('replaying');
  for(const [n,wave] of waves.entries()){
   await pace(wave.map(x=>x.i));
   await Promise.all(wave.map(async({i,data})=>{
    const {ms,body}=await request(i,route,data);
    assert(body.replayed===true&&body.revision===revision,'replay changed the board or was not recognized');
    summary.replayAcknowledged++;replays.push(ms);
   }));
   if(n%50===49){await memory('replays');await note('replaying')}
  }
  summary.replayMs=stats(replays);await idle('replayed');await stop();summary.afterReplays=await checkDisk();
  assert(isDeepStrictEqual(summary.beforeRestart,summary.afterReplays),'mismatch after restart and replay');
  await note('passed');
 }finally{await stop()}
}
(async()=>{
 const tmp=await fs.mkdtemp(path.join(require('node:os').tmpdir(),'load195-'));
 console.log(output);
 try{await main(tmp)}
 catch(err){
  summary.failedDuring=summary.stage||'setup';
  summary.failure=err.code||err.name;
  await note('failed');console.error(err.stack);process.exitCode=1;
 }finally{await fs.rm(tmp,{recursive:true,force:true,maxRetries:5})}
})();
