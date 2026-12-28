'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),os=require('node:os'),fs=require('node:fs/promises'),path=require('node:path');
const {randomBytes,randomUUID}=require('node:crypto');
const {CallDelivery}=require('../server/call-delivery.cjs');
const {Store}=require('../server/store.cjs');
const {reliableEvents}=require('../server/signal-team.cjs');
async function temp(t){
 const dir=await fs.mkdtemp(path.join(os.tmpdir(),'rf193-'));
 t.after(()=>fs.rm(dir,{recursive:true,force:true,maxRetries:5}));
 return {dir,key:randomBytes(32),secure:true}
}
test('193 receipt survives re-open, scoped by destination, device and actor, no text, expires',async t=>{
 const store=await temp(t),d=new CallDelivery(),at=Date.now(),id=randomUUID(),user={id:randomUUID()},device=randomUUID(),event={data:{id,name:'SecretText'}};
 await d.open193(store);
 d.recordDisplay([event],[id],'tab','frontdesk',true,true,at);
 d.nativeAck([event],[id],user,device,'frontdesk',at);
 d.ack([event],[id],user,device,at);
 assert(await d.save193());
 const copy=new CallDelivery();await copy.open193(store);
 assert(copy.displayStatus(id,'frontdesk',at+601000).received);
 assert(!copy.displayStatus(id,'therapy',at+601000).received);
 assert(copy.handled(user,device,'frontdesk',id,at+590000));
 assert(!copy.handled(user,device,'frontdesk',id,at+601000));
 assert(!copy.reserve189(user,device,'frontdesk',id,'app:test',at+601000));
 assert(copy.reserve189(user,device,'therapy',id,'app:test',at+601000));
 assert(!copy.handled(user,device,'therapy',id,at+601000));
 assert(!copy.handled({id:'other'},device,'frontdesk',id,at+601000));
 const bytes=await fs.readFile(path.join(store.dir,'delivery193.enc'),'utf8');
 assert(!bytes.includes(id)&&!bytes.includes('SecretText'));
 assert(!JSON.stringify(require('../server/local-auth.cjs').unseal(JSON.parse(bytes),store.key)).includes('SecretText'));
 assert(!copy.displayStatus(id,'frontdesk',at+86400001).received);
 const wrong=new CallDelivery();await wrong.open193({...store,key:randomBytes(32)});
 assert(wrong.fault193);assert(!wrong.displayStatus(id,'frontdesk').received);
 await wrong.save193();assert.equal(await fs.readFile(path.join(store.dir,'delivery193.enc'),'utf8'),bytes);
});
test('193 no old admission replay once admitted, cancelled, discharged or away',()=>{
 const at=Date.now(),id=randomUUID(),queueId=randomUUID(),q={id:queueId,status:'waiting'};
 const state={queue:[q],deskCallStatuses:[{id,targetStation:'frontdesk',status:'pending',at}],callRegistrationReceipts:[{result:{id,registration:{queueId}}}]};
 const has=()=>reliableEvents(state,{id:'test'},'frontdesk',at+1100).some(e=>e.data.id===id);
 assert(has());q.away=true;assert(!has());q.away=false;
 for(const status of ['admitted','cancelled','discharged']){q.status=status;assert(!has())}
});
test('193 shutdown backup failure still closes the store, never reports clean exit',async()=>{
 let closed=0;
 const store={backup:async()=>false,read:async()=>({}),close:async()=>{closed++}};
 await assert.rejects(require('../server/stability193.cjs').finish(store),/백업/);
 assert.equal(closed,1)
});
test('193 transient backup failure retries exact state, exhausted failure reported',async t=>{
 const {dir,key}=await temp(t),store=new Store({APP_MODE:'local-secure',DATA_DIR:dir,PT_DATA_KEY:key.toString('base64')});
 await store.init();
 const original=store.atomic.bind(store);let n=0;
 store.atomic=async(...a)=>{if(++n===1)throw Object.assign(Error('simulated'),{code:'EBUSY'});return original(...a)};
 assert(await store.backup(store.state,'shutdown-test'));assert.equal(n,2);
 store.atomic=async()=>{throw Object.assign(Error('simulated'),{code:'ENOSPC'})};
 assert.equal(await store.backup(store.state,'shutdown-error'),false);assert(store.lastBackupError);await store.close()
});
test('193 operational history detects a crash, stores no patient fields, records a clean restart',async t=>{
 const {dir,key}=await temp(t),config={APP_MODE:'local-secure',DATA_DIR:dir,PT_DATA_KEY:key.toString('base64')};
 const m=require('../server/stability193.cjs');
 const store=new Store(config);await store.init();const d=new CallDelivery();
 const mon=new m.Monitor(store,d,null);await mon.start();assert.equal(mon.previous,'first');await mon.stop();
 const second=new m.Monitor(store,d,null);await second.start();assert.equal(second.previous,'running');
 assert(Number.isFinite(second.report().free));assert(!JSON.stringify(second.report()).includes('patientId'));
 await second.stop();await m.finish(store,second);
 const reopened=new Store(config);await reopened.init();
 const third=new m.Monitor(reopened,d,null);await third.start();assert.equal(third.previous,'clean');await third.stop();await reopened.close();
 assert.equal(m.forecast([{free:4e9,at:0}],86400000,3e9),3);
});
test('193 oldest request retains actor and fingerprint past 4096, rejects a restored unrelated board',async t=>{
 const {Confirmations}=require('../server/clinical193.cjs'),store=await temp(t),at=Date.now();
 store.state={requests:Array.from({length:4096},(_,i)=>({at,id:randomUUID(),actor:'staff',revision:i+1,fingerprint:'a'.repeat(64)}))};
 const a=new Confirmations();await a.open(store);await a.retain(store.state);
 const first=store.state.requests.shift(),copy=new Confirmations();await copy.open(store);
 assert.deepEqual(copy.get(first.id),first);
 const restored=new Confirmations();store.state.requests=[];await restored.open(store);assert(!restored.get(first.id));
 await copy.clear();assert(!copy.get(first.id));
});
test('193 journal worker produces the same bytes as direct export for both privacy settings',async()=>{
 const vm=require('node:vm'),src=await require('../server/report193.cjs').worker();
 const context={TextEncoder,Blob};context.self=context;
 vm.runInNewContext(src,context);
 const C=require('../src/core.js');global.window=global;global.PTCore=C;require('../src/export.js');const J=require('../src/journal.js');
 const at=Date.now(),state=C.createState(at,true);let b;
 context.postMessage=x=>b=x;
 for(const privacy of [true,false]){
  const report=J.build(state,C.day(at),C.day(at),at,{privacy});
  assert(report.rows.length);
  context.onmessage({data:{report,part:state}});
  assert(b);assert.deepEqual(Buffer.from(await b.arrayBuffer()),Buffer.from(await J.workbook(report,state).arrayBuffer()));
 }
});
