'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs/promises'),os=require('node:os'),path=require('node:path'),crypto=require('node:crypto');
const C=require('../src/core.js'),{unpack,verifyExport}=require('../server/backup-verifier.cjs'),{Store}=require('../server/store.cjs');
test('legacy optional arrays validate without input mutation and normalize consistently for recovery',async()=>{
 const s=C.createState();delete s.queue;delete s.templates;const bytes=JSON.stringify(s);assert(C.validate(s));const result=await unpack({app:'PT-CARE-BOARD',state:s});assert.deepEqual(result.queue,[]);assert.deepEqual(result.templates,[]);assert.equal(JSON.stringify(s),bytes);assert.equal(result.schemaVersion,s.schemaVersion);assert.equal(result.revision,s.revision);
 for(const field of ['queue','templates'])for(const value of [null,{},'bad']){const bad={...s,[field]:value};assert.throws(()=>C.normalizeState(bad),/백업 형식/);}
 for(const field of ['patients','visits','sessions','beds']){const bad={...s};delete bad[field];assert.throws(()=>C.normalizeState(bad),/백업 형식/);}
});
test('legacy backup rehearsal and encrypted server restart preserve optional arrays, original bytes and unrelated records',async()=>{
 const dir=await fs.mkdtemp(path.join(os.tmpdir(),'refoum-v138-backup-'));let store;
 try{let state=C.reduce(C.createState(),{type:'QUEUE_ADD',chart:'SYNTHETIC-138',name:'합성환자'});state.queue=[];delete state.queue;delete state.templates;const file=path.join(dir,'source.json'),bytes=JSON.stringify({app:'PT-CARE-BOARD',state});await fs.writeFile(file,bytes);const report=await verifyExport(file);assert(report.passed);assert.equal(await fs.readFile(file,'utf8'),bytes);const env={APP_MODE:'local-secure',DATA_DIR:path.join(dir,'vault'),PT_DATA_KEY:crypto.randomBytes(32).toString('base64')};store=new Store(env);await store.init();const before=await store.read(),next=C.normalizeState(state);next.revision=before.revision+1;await store.restore(next,before,'synthetic');await store.close();store=new Store(env);await store.init();assert.deepEqual(await store.read(),next);}
 finally{if(store)await store.close();await fs.rm(dir,{recursive:true,force:true});}
});
test('new release branches and PRs retain Windows validation and complete regression coverage',async()=>{
 const windows=await fs.readFile(path.resolve(__dirname,'../.github/workflows/windows-validation.yml'),'utf8'),linux=await fs.readFile(path.resolve(__dirname,'../.github/workflows/treatment-ui-v1933.yml'),'utf8');assert(windows.includes("'update/**'"));assert(windows.includes('pull_request:'));assert(linux.includes('--test-concurrency=1 tests/*.test.cjs'));assert(windows.includes('Native Windows menu'));
});
