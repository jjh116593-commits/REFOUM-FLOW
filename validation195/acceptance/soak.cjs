'use strict';
const assert=require('node:assert/strict');
// Standalone local-only trial. node soak.cjs smoke | node soak.cjs soak
// Every invocation creates a new runtime copy, encrypted synthetic store and run log.
// No restart, continuation, clock acceleration, production credentials or data.
const fs=require('node:fs/promises'),path=require('node:path'),net=require('node:net');
const {randomUUID,createHash}=require('node:crypto');
const {spawn,execFileSync}=require('node:child_process'),{once}=require('node:events');
const {setTimeout:sleep}=require('node:timers/promises');
const mode=process.argv[2];
if(!['smoke','soak'].includes(mode))throw Error('Choose smoke or soak');
const smoke=mode==='smoke',period=smoke?5000:60000,cycles=smoke?3:480,target=cycles*period;
const source=path.resolve(process.env.RF_CANDIDATE);
const run=mode+'-'+new Date().toISOString().replace(/[:.]/g,'-'),out=path.resolve(process.env.RF_PROOF||'.',run);
const now=()=>performance.now(),iso=()=>new Date().toISOString();
const hash=b=>createHash('sha256').update(b).digest('hex');
let begin=0,stage='initialize',child,exit,stopping=false;
const stopSignal=new AbortController();
const summary={mode,run,version:'1.9.195',targetSeconds:target/1000,intervalSeconds:period/1000,plannedCycles:cycles,
  status:'starting',staffSessions:4,initialPriorVisits:50000,completedCycles:0,clinicalWrites:0,clinicalConfirmations:0,
  replaysVerified:0,callsDelivered:0,deviceReceipts:0,deskReplies:0,returns:0,expectedRevision:null,
  maxCallSseMs:0,maxClinicalHttpMs:0,maxCycleMs:0,maxScheduleLagMs:0,errors:0};
function check(condition,label){if(!condition){const e=Error();e.category=label;throw e}}
async function record(status){
 summary.status=status;summary.at=iso();summary.progressSeconds=begin?Math.floor((now()-begin)/1000):0;
 if(child&&child.exitCode===null)try{
  const s=await fs.readFile('/proc/'+child.pid+'/status','utf8');summary.serverRSSKiB=Number(s.match(/VmRSS:\s+(\d+)/)[1]);
 }catch{}
 const line=JSON.stringify(summary);
 await fs.appendFile(path.join(out,'heartbeats.jsonl'),line+'\n',{flush:true});
 await fs.writeFile(path.join(out,'status.tmp'),JSON.stringify(summary,null,2)+'\n',{flush:true});
 await fs.rename(path.join(out,'status.tmp'),path.join(out,'status.json'));
}
for(const signal of ['SIGINT','SIGTERM'])process.once(signal,()=>stopSignal.abort());
async function stop(){
 if(!child||stopping)return;
 stopping=true;stopSignal.abort();
 if(child.exitCode===null&&child.signalCode===null)child.kill('SIGTERM');
 const timeout=setTimeout(()=>child.kill('SIGKILL'),120000);
 try{const [code]=await exit;check(code===0,'shutdown')}finally{clearTimeout(timeout)}
}
async function main(){
 await fs.mkdir(out,{recursive:false});console.log(out);await record('starting');
 const scratch=await fs.mkdtemp(path.join(require('node:os').tmpdir(),'rf195-'));
 const root=path.join(scratch,'runtime'),dir=path.join(scratch,'data');
 await fs.mkdir(dir,{mode:0o700});await fs.cp(source,root,{recursive:true});
 const delta=await fs.readFile(path.join(__dirname,'delta.json'));
 summary.deltaSHA256=hash(delta);
 summary.uiBase='e9c4413815873aebca74efcae0fb705d2fac925a';
 summary.runnerSHA256=hash(await fs.readFile(__filename));
 for(const [name,pin] of Object.entries(JSON.parse(delta)))check(hash(await fs.readFile(path.join(root,name)))===pin.after,'runtime-delta');
 summary.runtimeSHA256=hash(await fs.readFile(path.join(root,'server/server.cjs')));
 const inventory=await fs.readFile(path.join(__dirname,'runtime.sha256'),'utf8');
 summary.inventorySHA256=hash(inventory);
 const checked=new Set();
 for(const line of inventory.trim().split('\n')){
  const [digest,file]=line.split('  ');
  check(/^[a-f0-9]{64}$/.test(digest)&&!file.includes('..')&&!checked.has(file)&&hash(await fs.readFile(path.join(root,file)))===digest,'input-hashes');
  checked.add(file);
 }
 check(checked.size===302,'input-count');
 const C=require(root+'/src/core.js'),auth=require(root+'/server/local-auth.cjs');
 check(require(root+'/package.json').version===summary.version,'version');
 const file=path.join(dir,'accounts.json'),board=path.join(dir,'board.enc');
 const vault=await auth.createVault(dir,'owner',randomUUID()),local=new auth.LocalAuth(file);await local.init();
 const ids=[0,1,2,3],staff=ids.map(i=>({email:'trial'+i,password:randomUUID()}));
 for(const u of staff)await local.manageAccount({action:'create',username:u.email,password:u.password,role:'staff'});
 const t=Date.now()-1000;
 let s=C.createState(t,false);
 for(const i of ids)s=C.reduce(s,{type:'ADMIT',name:'가상'+i,chart:'A'+(1000+i),bedId:s.beds[i].id,therapies:[
  {therapyId:'heat',trackingMode:'timer',seconds:14400},{therapyId:'deep',trackingMode:'check'}]},t,'fixture');
 s=C.reduce(s,{type:'QUEUE_ADD',name:'가상대기',chart:'Q1000'},t,'fixture');
 const t0=t-86400000;
 let old=C.createState(t0,false);
 old=C.reduce(old,{type:'ADMIT',name:'가상',chart:'X1',bedId:old.beds[0].id,therapies:[{therapyId:'heat',seconds:180,trackingMode:'timer'}]},t0,'fixture');
 old=C.reduce(old,{type:'START',sessionId:old.sessions[0].id},t0,'fixture');
 old=C.reduce(old,{type:'TICK'},t0+181000,'fixture');
 assert.equal(old.sessions[0].status,'completed');
 // Each completed visit has a distinct prior patient and one timer record.
 const prior={patients:[],visits:[],sessions:[]};
 for(let i=0;i<summary.initialPriorVisits;i++){
  const id=randomUUID(),name='가상이력'+i,chart='H'+(100000+i),visitId=randomUUID(),admittedAt=t0-1800000*(i+1);
  prior.patients.push({id,chart,name,createdAt:admittedAt});
  prior.visits.push({id:visitId,patientId:id,chart,name,bedId:s.beds[0].id,bedNumber:1,staffId:null,staffName:'',body:'',note:'',admittedAt,dischargedAt:admittedAt+600000});
  const row={...old.sessions[0],id:randomUUID(),patientId:id,visitId,name,chart};
  for(const key of ['createdAt','startedAt','endedAt'])row[key]+=admittedAt-t0;
  prior.sessions.push(row);
 }
 for(const key of Object.keys(prior))s[key]=prior[key].concat(s[key]);
 C.validate(s);await fs.writeFile(board,JSON.stringify(auth.seal(s,vault.key)));
 const active=ids.map(i=>{
  const b=s.beds[i],rows=s.sessions.filter(x=>x.visitId===b.visitId);
  return {bedId:b.id,visitId:b.visitId,check:rows.find(x=>C.trackingMode(x)==='check').id,timer:rows.find(x=>C.trackingMode(x)==='timer').id};
 });
 const probe=net.createServer();probe.listen(0,'127.0.0.1');await once(probe,'listening');
 const {port}=probe.address();await new Promise(resolve=>probe.close(resolve));
 const origin='http://127.0.0.1:'+port,cookies=[],signal=stopSignal.signal;
 child=spawn(process.execPath,['server/server.cjs'],{cwd:root,env:{
  APP_MODE:'local-secure',HOST:'127.0.0.1',PORT:String(port),PUBLIC_ORIGIN:origin,DATA_DIR:dir,LOCAL_AUTH_FILE:file,
  PT_DATA_KEY:vault.key.toString('base64'),TMPDIR:scratch},stdio:['ignore','ignore','inherit']});
 exit=once(child,'exit');child.once('exit',()=>{if(!stopping)stopSignal.abort()});
 async function send(i,route,body){
  const res=await fetch(origin+route,{method:body?'POST':'GET',headers:{Cookie:cookies[i]||'',Origin:origin,
   'X-Care-Version':summary.version,'X-RF-Target':'187','Content-Type':'application/json'},
   body:body?JSON.stringify(body):undefined,signal:AbortSignal.any([signal,AbortSignal.timeout(20000)])});
  check(res.status===200,'HTTP-'+res.status+'-'+route);
  if(route==='/api/auth/login')cookies[i]=res.headers.getSetCookie().map(v=>v.split(';')[0]).join('; ');
  return res.json();
 }
 stage='start';
 for(let attempt=0;;attempt++){
  try{check((await send(0,'/api/config')).version===summary.version,'config');break}
  catch(e){if(e.cause?.code!=='ECONNREFUSED'||attempt>=1200)throw e;await sleep(100,undefined,{signal})}
 }
 stage='login';await Promise.all(ids.map(i=>send(i,'/api/auth/login',staff[i])));check(new Set(cookies).size===4,'independent-sessions');
 stage='desk-sse';
 const connectDesk=async()=>{const stream=await fetch(origin+'/api/events?station=frontdesk&admission186=1&admissionOnly=1',{headers:{Cookie:cookies[3]},signal});
 check(stream.status===200,'SSE-status');
 return stream.body.pipeThrough(new TextDecoderStream()).getReader();};
 let reader=await connectDesk();
 let buffer='';
 const {id:queueId,chart}=s.queue[0],row=x=>x.rows.find(q=>q.queueId===queueId);
 async function event(prior){
  const timer=setTimeout(()=>stopSignal.abort(),20000);
  try{
   for(;;){
    let end;
    while((end=buffer.indexOf('\n\n'))>=0){
     const frame=buffer.slice(0,end);buffer=buffer.slice(end+2);
     if(!frame.startsWith('event: admission186\n'))continue;
     const snapshot=JSON.parse(frame.split('\ndata: ')[1]);
     if(prior===undefined)return snapshot;
     const q=row(snapshot);if(q.status==='sent'&&q.calledAt>prior)return q;
    }
    const part=await reader.read();check(!part.done,'SSE-closed');buffer+=part.value;
   }
  }finally{clearTimeout(timer)}
 }
 const initial=await event();check(initial.online&&initial.revision===s.revision,'initial-desk');summary.expectedRevision=s.revision;
 const expected=new Set(),quick='/api/fix67/quick-action',admission='/api/admission186';
 async function wave(op){
  stage='clinical-'+op;
  const inputs=active.map(a=>({op,bedId:a.bedId,visitId:a.visitId,sessionId:op==='check'?a.check:a.timer,
   revision:summary.expectedRevision,requestId:randomUUID(),...(op==='end'?{reason:'가상시험'}:{})}));
  await Promise.all(inputs.map(async (body,i)=>{
   const started=now();await send(i,quick,body);
   summary.maxClinicalHttpMs=Math.max(summary.maxClinicalHttpMs,Math.ceil(now()-started));
   expected.add(body.requestId);summary.clinicalWrites++;
  }));
  summary.expectedRevision+=inputs.length;
  await Promise.all(inputs.map(async (body,i)=>{
   const receipt=await send(i,'/api/clinical-receipt',body);
   check(receipt.committed&&receipt.revision>body.revision&&receipt.revision<=summary.expectedRevision,'clinical-receipt');
   summary.clinicalConfirmations++;
  }));
  const replay=await send(0,quick,inputs[0]);
  check(replay.replayed&&replay.revision===summary.expectedRevision,'replay');summary.replaysVerified++;
 }
 let calledAt=0;
 async function admissionTrial(){
  stage='call';const start=now();
  const [hit,created]=await Promise.all([event(calledAt).then(q=>({q,ms:Math.ceil(now()-start)})),send(0,admission,{station:'therapy',action:'call',queueId,chart,calledAt})]);
  calledAt=hit.q.calledAt;check(calledAt===row(created).calledAt,'SSE-identity');
  summary.callsDelivered++;summary.maxCallSseMs=Math.max(summary.maxCallSseMs,hit.ms);
  const body={station:'frontdesk',queueId,calledAt};
  stage='ack';const ack=row(await send(3,admission,{...body,action:'received'}));
  check(ack.receivedAt&&ack.status==='sent','device-only');summary.deviceReceipts++;
  stage='reply';const answer=row(await send(3,admission,{...body,action:'reply',reason:'검사 중'}));
  check(answer.status==='away','reply');summary.deskReplies++;
  stage='return';const restored=row(await send(3,admission,{...body,action:'return'}));
  check(restored.status==='back','return');summary.returns++;summary.expectedRevision+=3;
 }
 async function waitFor(t){
  stage='waiting';
  while(now()<t)await sleep(Math.max(1,Math.ceil(t-now())),undefined,{signal});
  const late=Math.ceil(now()-t);summary.maxScheduleLagMs=Math.max(summary.maxScheduleLagMs,late);
  check(late<(smoke?10000:30000),'excessive-scheduling-gap');
 }
 begin=now();summary.startedAt=iso();summary.earliestEndAt=new Date(Date.now()+target).toISOString();
 await record('running');
 await wave('check');
 for(let i=0;i<cycles;i++){
  await waitFor(begin+i*period);
  const start=now();
  await wave('start');await admissionTrial();await wave('pause');
  stage='read';
  const view=await send(i%4,'/api/fix67/quick-board');
  check(view.revision===summary.expectedRevision,'revision');
  check(active.every((a,n)=>view.beds[n].therapies.some(r=>r.id===a.timer&&r.status==='paused')),'pause');
  // An explicit disconnect/reopen after a completed cycle checks the real SSE path.
  if((i+1)%(smoke?2:60)===0){
   stage='reconnect';await reader.cancel();buffer='';
   for(let n=0;;n++){
    const {live195:live}=await send(3,'/api/health188');
    if(!live.streams)break;
    check(n<8,'stale-stream');await sleep(150);
   }
   reader=await connectDesk();
   const fresh=await event();
   check(fresh.revision===summary.expectedRevision&&row(fresh).status==='back','recovery');
   summary.reconnects=(summary.reconnects||0)+1;
  }
  stage='health';
  const health=await send(3,'/api/health188');
  const live=health.live195;
  check(health.perf189[0].stats.admitReceipt195?.n>0,'admission-metric');
  check(live.sessions===1&&live.streams===1&&live.reconnects===(summary.reconnects||0),'stream-counts');
  check(!health.backupError&&!health.operations193.clinicalError,'health-error');
  check(Object.values(live).every(v=>typeof v==='boolean'||Number.isFinite(v)),'private-health');
  summary.live=live;
  summary.completedCycles++;if(summary.completedCycles%15===0)console.log(summary.completedCycles,iso());summary.maxCycleMs=Math.max(summary.maxCycleMs,Math.ceil(now()-start));await record('running');
 }
 await waitFor(begin+target);
 check(now()-begin>=target,'duration');
 await wave('end');
 await record('verifying');
 stage='shutdown';await stop();
 stage='integrity';
 const read=async f=>auth.unseal(JSON.parse(await fs.readFile(f)),vault.key);
 const saved=await read(board);C.validate(saved);
 check(saved.revision===summary.expectedRevision,'saved-revision');
 check(saved.requests.length===expected.size&&saved.requests.every(r=>expected.delete(r.id))&&!expected.size,'stored-request-set');
 check(saved.visits.length===s.visits.length&&saved.queue[0].admission186.status==='back','history');
 for(const a of active){
  check(saved.sessions.find(r=>r.id===a.check).manualChecks.length===1,'check-count');
  check(saved.sessions.find(r=>r.id===a.timer).status==='stopped','end-state');
 }
 const backups=path.join(dir,'backups'),names=await fs.readdir(backups);
 const hourly=names.filter(n=>n.startsWith('hourly-')),shutdown=names.find(n=>n.startsWith('shutdown-'));
 check(hourly.length>=(smoke?1:8)&&shutdown,'backup-count');
 for(const name of hourly)C.validate(await read(path.join(backups,name)));
 check(JSON.stringify(saved)===JSON.stringify(await read(path.join(backups,shutdown))),'shutdown-backup');
 summary.verifiedHourlyBackups=hourly.length;summary.verifiedShutdownBackup=true;summary.verifiedRequestSet=true;
 check(summary.completedCycles===cycles&&summary.callsDelivered===cycles&&summary.deviceReceipts===cycles&&summary.deskReplies===cycles&&summary.returns===cycles,'all-cycles');
 check(summary.clinicalWrites===8*cycles+8&&summary.clinicalConfirmations===summary.clinicalWrites&&summary.replaysVerified===2*cycles+2,'all-saves');
 await fs.rm(scratch,{recursive:true,force:true});
 await record(smoke?'smoke_passed':'passed');console.log(summary.status);
}
main().catch(async e=>{
 console.error(e.name,e.cause?.code,e.stack?.split('\n').slice(1,3));summary.errors++;summary.failedStage=stage;summary.failure=e.category||e.name||'unclassified';
 try{await stop()}catch{}
 await record('failed');console.log('failed',stage,summary.failure);process.exitCode=1;
});
