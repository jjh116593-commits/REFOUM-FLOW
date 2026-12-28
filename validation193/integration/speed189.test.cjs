'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs/promises'),path=require('node:path'),os=require('node:os');
const {Store}=require('../server/store.cjs'),C=require('../src/core.js');
const {unseal}=require('../server/local-auth.cjs');
const {randomBytes}=require('node:crypto');
const m=require('../server/metrics189.cjs');
test('189: hourly task does not hold new writes; immutable encrypted snapshot, close drains backup',async()=>{
 const dir=await fs.mkdtemp(path.join(os.tmpdir(),'speed189-'));
 const store=new Store({DATA_DIR:dir,APP_MODE:'local-secure',PT_DATA_KEY:randomBytes(32).toString('base64')});
 const initial=C.createState(Date.now(),false);
 const next={...initial,revision:initial.revision+1};
 let unblock;
 try{
  await store.init();store.state=initial;store.backups189=new Promise(r=>{unblock=r});
  const result=await store.commit(next,initial,'staff','START');
  assert.equal(result,true);assert.equal(store.backupJobs189,1);
  const bytes=await fs.readFile(path.join(dir,'board.enc'),'utf8');
  const other={...next,revision:next.revision+1};
  assert.ok(await store.commit(other,next,'staff','STOP'));
  assert.equal(store.backupJobs189,1);unblock();await store.close();
  assert.equal(store.backupJobs189,0);
  const name=(await fs.readdir(path.join(dir,'backups'))).find(v=>v.startsWith('hourly-'));
  const former=await fs.readFile(path.join(dir,'backups',name),'utf8');
  assert.equal(former,bytes);assert.equal(unseal(JSON.parse(former),store.key).revision,next.revision);
  assert.equal(unseal(JSON.parse(await fs.readFile(path.join(dir,'board.enc'))),store.key).revision,other.revision)
 }finally{unblock?.();await store.close();await fs.rm(dir,{recursive:true,force:true})}
});
test('189: no arbitrary labels or patient text in short-lived diagnostic counters',()=>{
 m.phase('patient-test-sensitive',400);
 m.phase('wait',502.01);
 for(const {stats} of m.report()){
  assert.ok(stats.wait.slow>0);assert.ok(stats.wait.max>=502);
  assert.ok(!JSON.stringify(stats).includes('sensitive'))
 }
 const {EventEmitter}=require('node:events'),res=new EventEmitter();
 res.setHeader=(k,v)=>{assert.equal(k,'Server-Timing');assert.match(v,/rf-write;dur=23/)};res.statusCode=200;
 m.run(()=>{m.phase('write',23);m.serverTiming(res);res.emit('finish')})({url:'/api/command?test=sensitive'},res);
 assert.equal(m.report()[0].stats.work.n,1);
 assert.ok(!JSON.stringify(m.recent()).includes('sensitive'));
});
test('189: ignore malformed and third-party resource names without interrupting the browser',async()=>{
 const vm=require('node:vm');
 const window={};let notify;
 const noop=()=>{};
 const context={URL,document:{addEventListener:noop},addEventListener:noop,window,location:{origin:'https://clinic.example'},
  PerformanceObserver:class {constructor(cb){notify=cb}observe(){}}};
 vm.runInNewContext(await fs.readFile(path.join(__dirname,'../public/sage/speed189.js'),'utf8'),context);
 notify({getEntries:()=>['','invalid','http://[','https://other.example/api/command','https://clinic.example/api/state?ts=123','https://other.example/api/state'].map((name,i)=>({name,duration:10+i}))});
 assert.equal(window.RFSpeed189.telemetry().response,14);
 assert.equal(window.RFSpeed189.summary(15).trip.n,1)
});
