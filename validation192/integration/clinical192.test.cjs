'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {randomBytes,randomUUID}=require('node:crypto'),path=require('node:path'),fs=require('node:fs/promises'),os=require('node:os');
const C=require('../src/core.js'),A=require('../server/local-auth.cjs'),H=require('../server/history191.cjs');
const {History,readCurrent,FORMAT}=require('../server/archive192.cjs'),{Store}=require('../server/store.cjs');
const parts=require('../server/bundle192.cjs');
async function temp(t){const dir=await fs.mkdtemp(path.join(os.tmpdir(),'rf192-'));t.after(()=>fs.rm(dir,{force:true,recursive:true,maxRetries:6}));return dir}
function data(size=167){
 const t=Date.now()-90000,board=C.createState(t,false);
  const t0=Date.now()-7200000;
  let donor=C.createState(t0,false);
  donor=C.reduce(donor,{type:'ADMIT',name:'시험',chart:'710',bedId:donor.beds[0].id,therapies:['heat','deep','ion'].map(therapyId=>({therapyId,trackingMode:'timer',seconds:180}))},t0,'admin');
  for(let n=0;n<3;n++){
    donor=C.reduce(donor,{type:'START',sessionId:donor.sessions[n].id},t0+n*185000+50,'admin');
    donor=C.reduce(donor,{type:'TICK'},t0+n*185000+181000,'admin');
  }
  assert(donor.sessions.every(x=>x.status==='completed'));
  for(let i=0;i<size;i++){
   const id=randomUUID(),chart='H'+(70000+i),name='기존기록'+(i+1),admittedAt=t-86400000-1800000*i;
   board.patients.push({id,chart,name,createdAt:admittedAt});
   board.visits.push({id:randomUUID(),patientId:id,chart,name,bedId:board.beds[0].id,bedNumber:1,staffId:null,staffName:'',body:'',note:'',admittedAt,dischargedAt:admittedAt+600000});
   for(const sess of donor.sessions){
    const row={...sess,id:randomUUID(),patientId:id,visitId:board.visits.at(-1).id,name,chart};
    for(const f of ['createdAt','startedAt','endedAt'])row[f]+=admittedAt-t0;
    board.sessions.push(row);
   }
  }

 C.validate(board);return board;
}
async function start(t){
 const dir=await temp(t),key=randomBytes(32),state=data(),file=path.join(dir,'board.enc'),bytes=JSON.stringify(A.seal(state,key));
 await fs.mkdir(path.join(dir,'backups'));await fs.writeFile(file,bytes);
 return {state,dir,file,key,bytes,env:{DATA_DIR:dir,APP_MODE:'local-secure',PT_DATA_KEY:key.toString('base64')}};
}
test('192 split is a complete atomic commit, retains prior treatment, correction, backups and a rollback including new care',async t=>{
 const {state,dir,file,key,bytes,env}=await start(t);
 const store=new Store(env);await store.init();
 const saved=path.join(dir,'backups','before-split192.enc');
 assert.equal(await fs.readFile(saved,'utf8'),bytes);
 assert.equal(await fs.readFile(file,'utf8'),bytes);
 const p=state.patients[98];
 assert.equal(C.recentTreatment(store.state,p.chart,p.name).items.length,3);
 assert.equal(C.recentTreatment(store.state,p.chart,'다른이름'),null);
 const bedId=state.beds[0].id;
 const step=async cmd=>{
  const s=store.state,n=H.reduce(s,cmd,Date.now(),'test');
  assert(await store.commit(n,s,'test',cmd.type));assert.deepEqual(await readCurrent(dir,key),JSON.parse(JSON.stringify(n)));
 };
 await step({type:'ADMIT',bedId,chart:p.chart,name:p.name,therapies:[{therapyId:'heat',seconds:180}]});
 const sessionId=store.state.sessions.at(-1).id;
 await step({type:'START',sessionId});
 const reference=await fs.readFile(file,'utf8'),raw=JSON.parse(reference);
 assert.equal(A.unseal(raw,key).format,FORMAT);assert(reference.length<bytes.length/3);
 assert.throws(()=>C.normalizeState(A.unseal(raw,key)));
 const reopened=await new History(dir,key).open(raw);
 assert.deepEqual(reopened,store.state);assert.equal(C.recentTreatment(reopened,p.chart,p.name).items.length,3);
 await assert.rejects(new History(dir,randomBytes(32)).open(raw));
 const s=store.state,updated=C.copy(s);updated.visits[0].note='이전 방문 메모 정정';updated.revision++;
 assert(await store.commit(updated,s,'test','CORRECT'));
 assert.deepEqual(await readCurrent(dir,key),updated);
 assert.deepEqual(await require('../server/archive192.cjs').decode(dir,JSON.parse(reference),key),reopened);
 await store.close();
 assert.deepEqual(C.normalizeState(A.unseal(JSON.parse(await fs.readFile(file)),key)),updated);
 assert.deepEqual(C.normalizeState(A.unseal(JSON.parse(await fs.readFile(path.join(dir,'backups','latest-compatible192.enc'))),key)),updated);
 assert.equal(await fs.readFile(saved,'utf8'),bytes);
});
test('192 corrupted or missing history must not silently create a blank or roll back to stale data',async t=>{
 const {dir,key,file,bytes}=await start(t),h=new History(dir,key),s=await h.open(JSON.parse(bytes));
 await h.save(s,{phase(){}});
 const raw=JSON.parse(await fs.readFile(file,'utf8')),root=A.unseal(raw,key);
 const f=path.join(dir,'history192',root.pages.sessions[0][2]+'.enc'),b=await fs.readFile(f);
 await fs.writeFile(f,b.subarray(0,71));await assert.rejects(new History(dir,key).open(raw));
 await fs.unlink(f);await assert.rejects(new History(dir,key).open(raw));
 assert.deepEqual(JSON.parse(await fs.readFile(file)),raw);
 await fs.writeFile(f,b);assert.deepEqual(await readCurrent(dir,key),s);
});
test('192 publication failure keeps prior commit and incomplete staged blocks have no authority',async t=>{
 const {dir,key,file,bytes}=await start(t),h=new History(dir,key),s=await h.open(JSON.parse(bytes));
 assert(h.ready);assert.equal(await fs.readFile(file,'utf8'),bytes);
 const n=H.draft(s);n.revision++;n.settings.clinicName='시험변경';
 await h.pack(n);assert.deepEqual(await readCurrent(dir,key),s);
 h.file=path.join(dir,'not-a-directory','board.enc');await assert.rejects(h.save(n,{phase(){}}));
 assert.deepEqual(await readCurrent(dir,key),s);
 const bad=new History(dir,key);bad.pack=async()=>{throw Object.assign(Error('no space'),{code:'ENOSPC'})};
 assert.deepEqual(await bad.open(JSON.parse(bytes)),s);assert.equal(bad.info.mode,'deferred');
 assert.equal(await fs.readFile(file,'utf8'),bytes);
});
test('192 encrypted external multi-file restore and checksums fail closed on missing or changed pieces',async t=>{
 const dir=await temp(t),f=path.join(dir,'visit.ptbackup'),password='Synthetic-192-Local!',v=await A.createVault(dir,'owner',password);
 const B=require('../server/portable-backup.cjs'),state=data();
 const raw=JSON.stringify(B.makeBundle(state,v.cfg,v.key));
 await parts.write(f,raw,100);assert.equal(await parts.load(f),raw);
 const dst=path.join(dir,'new');await B.restoreBundle(f,password,dst);
 assert.deepEqual(await readCurrent(dst,v.key),state);await assert.rejects(B.restoreBundle(f,password,dst));
 const b=await fs.readFile(f+'.part001');b[301]^=1;await fs.writeFile(f+'.part001',b);
 await assert.rejects(parts.load(f));await fs.unlink(f+'.part001');await assert.rejects(parts.load(f));
 await parts.write(f,raw);assert.equal(await parts.load(f),raw);
});
