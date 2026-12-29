'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const path=require('node:path'),os=require('node:os'),fs=require('node:fs/promises');
const {randomBytes}=require('node:crypto');
const C=require('../src/core.js'),H=require('../server/history191.cjs');
const {seal,unseal}=require('../server/local-auth.cjs'),{Store}=require('../server/store.cjs');
const {History,readCurrent}=require('../server/archive192.cjs');

function board(n){
 const now=Date.now(),s=C.createState(now,false);
 for(let i=0;i<n;i++){
  const patientId='p'+i,id='v'+i,chart='C'+i,name='가상'+i,admittedAt=now-3600000-i*10000;
  s.patients.push({id:patientId,name,chart,createdAt:admittedAt});
  s.visits.push({id,patientId,chart,name,admittedAt,dischargedAt:admittedAt+1000,bedId:s.beds[0].id,bedNumber:1,note:'기록 🗓️'});
 }
 C.validate(s);
 return s;
}
async function temp(t){
 const dir=await fs.mkdtemp(path.join(os.tmpdir(),'history194-'));
 t.after(()=>fs.rm(dir,{recursive:true,force:true,maxRetries:4}));
 return {dir,key:randomBytes(32)};
}

test('194 unchanged pages avoid rebuilding, edited, reordered and shorter pages survive re-open',async t=>{
 const {dir,key}=await temp(t);
 const h=new History(dir,key);
 await fs.mkdir(h.root);
 const first=H.draft(board(1081)),metrics={phase(){}};
 await h.save(first,metrics);
 const original=h.block.bind(h),repacked=[];
 h.block=async (...args)=>{repacked.push(args[0]+':'+args[1]);return original(...args)};
 const next=H.draft(first);next.revision++;
 await h.save(next,metrics);
 assert.deepEqual(repacked,[]);
 next.visits[20]={...next.visits[20],note:'기록 정정'};
 [next.visits[514],next.visits[515]]=[next.visits[515],next.visits[514]];
 next.visits.pop();
 const edited=H.draft(next);edited.revision++;
 await h.save(edited,metrics);
 assert.deepEqual(repacked,['visits:0','visits:512','visits:1024']);
 assert.deepEqual(await readCurrent(dir,key),edited);
 assert.equal(first.visits[20].note,'기록 🗓️');
});

test('194 previously frozen treatment and patient rows become private on re-open',()=>{
 const s=board(128);
 s.sessions.push({id:'session',visitId:s.visits[0].id,status:'completed',checks:[{done:true}]});
 const a=H.draft(s);
 assert(H.archived(a.sessions[0]));
 const reopened=H.draft(a);
 reopened.visits[0]={...reopened.visits[0],dischargedAt:null};
 const b=H.draft(reopened);
 b.sessions[0].checks[0].done=false;b.patients[0].name='수정';
 assert.equal(a.sessions[0].checks[0].done,true);
 assert.notEqual(a.patients[0].name,b.patients[0].name);
 assert.equal(a.patients[1],b.patients[1]);
 assert.notEqual(H.draft(a,{sessionId:'session'}).sessions[0],a.sessions[0]);
});

test('194 cooperative backup yields before completion, including across Unicode and base64 boundaries',async()=>{
 const key=randomBytes(32),s=H.draft(board(1025));
 s.audit=Array.from({length:513},(_,i)=>({i,note:'가상 🌿'.repeat(40)}));
 const ivs=new Set();
 for(const suffix of ['','x','xy']){
  s.settings.clinicName='시험'+suffix;
  const expected=JSON.stringify(s);
  assert.equal(H.stringify(s),expected);
  let turn=false;setImmediate(()=>{turn=true});
  const parts=await H.encodeBackup(s,key);
  assert(turn);
  const envelope=JSON.parse(Buffer.concat(parts));
  assert.equal(JSON.stringify(unseal(envelope,key)),expected);
  assert.equal(Buffer.from(envelope.data,'base64').toString('base64'),envelope.data);
  ivs.add(envelope.iv);
 }
 assert.equal(ivs.size,3);
});

test('194 split hourly backup keeps its own revision; daily read-back rejects same-length damage',async t=>{
 const {dir,key}=await temp(t),state=board(600);
 await fs.writeFile(path.join(dir,'board.enc'),JSON.stringify(seal(state,key)));
 const store=new Store({APP_MODE:'local-secure',DATA_DIR:dir,PT_DATA_KEY:key.toString('base64')});
 await store.init();
 const atomic=store.atomic.bind(store);
 let resume,started;
 const hold=new Promise(resolve=>{resume=resolve}),ready=new Promise(resolve=>{started=resolve});
 store.atomic=async(file,...args)=>{
  if(path.basename(file).startsWith('hourly-')){started();await hold}
  const result=await atomic(file,...args);
  if(path.basename(file)==='daily-corrupt.enc'){
   const h=await fs.open(file,'r+');
   try{await h.write(Buffer.from('!'),0,1,0)}finally{await h.close()}
  }
  return result;
 };
 try{
  const first=H.draft(store.state);first.revision++;
  assert(await store.commit(first,store.state,'synthetic','TEST'));
  assert(store.history.split);
  await ready;
  const later=H.draft(store.state);later.revision++;later.settings.clinicName='변경';
  assert(await store.commit(later,store.state,'synthetic','TEST'));
  resume();assert(await store.backups189);
  const file=path.join(dir,'backups','hourly-'+store.backupHour+'.enc');
  assert.deepEqual(unseal(JSON.parse(await fs.readFile(file)),key),first);
  assert.deepEqual(await readCurrent(dir,key),later);
  assert(await store.backup(store.state,'daily-ok'));
  assert.equal(await store.backup(store.state,'daily-corrupt'),false);
  assert(store.lastBackupError);
 }finally{
  resume();await store.close();
 }
});
