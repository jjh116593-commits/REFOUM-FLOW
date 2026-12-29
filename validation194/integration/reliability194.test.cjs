'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const {scheduler}=require('../server/priority191.cjs');
const fs=require('node:fs/promises'),path=require('node:path'),os=require('node:os'),vm=require('node:vm');
const {randomBytes,randomUUID}=require('node:crypto');

test('194 delayed queue alternates traffic without jumping dependent assignments, restore or prior calls',async()=>{
 let now=0;
 const enqueue=scheduler(()=>now),order=[];
 const a={kind:'assign',queue:'a',bed:'a'},q={kind:'request',queue:'a',bed:'b'};
 const jobs=['timer','timer','timer','call','call',a,q,'barrier','call'].map((kind,i)=>enqueue(()=>order.push(i),kind));
 now=1000;
 await Promise.all(jobs);
 assert.deepEqual(order,[3,0,4,1,2,5,6,7,8]);
});

test('194 retry a failed archived request write before the next batch, even with IDs cached in memory',async t=>{
 const {Confirmations}=require('../server/clinical193.cjs');
 const dir=await fs.mkdtemp(path.join(os.tmpdir(),'rf194-'));
 t.after(()=>fs.rm(dir,{recursive:true,force:true}));
 const rows=Array.from({length:4096},(_,i)=>({id:randomUUID(),actor:'fixture',revision:i+1,at:Date.now()}));
 const store={secure:true,key:randomBytes(32),dir,state:{requests:rows}};
 const a=new Confirmations();await a.open(store);
 const dest=a.path;
 a.path=path.join(dir,'missing','test.enc');
 await a.retain(store.state);assert.equal(a.error,true);
 const first=rows.shift();rows.push({...first,id:randomUUID(),revision:4097});
 a.path=dest;a.retryAt=0;
 await a.retain(store.state);assert.equal(a.error,false);
 const reopened=new Confirmations();await reopened.open(store);
 assert.deepEqual(reopened.get(first.id),first);
});

test('194 an unknown save survives a rejected lookup; positive receipt and failed refresh never repost',async()=>{
 const js=await fs.readFile(path.join(__dirname,'../public/sage/recovery188.js'),'utf8');
 const storage=new Map(),window={addEventListener(){}};
 const localStorage={setItem:(k,v)=>storage.set(k,v),removeItem:k=>storage.delete(k)};
 vm.runInNewContext(js,{window,localStorage,setTimeout,clearTimeout});
 const {send}=window.RFRecovery188;
 let posts=0;
 const options={id193:randomUUID(),actor193:'fixture',bed:'b',valid:()=>true,
  post:async()=>{posts++;throw Error('lost')},read:async()=>{throw Error('offline')}};
 await assert.rejects(send({...options,check:async()=>{throw Object.assign(Error(),{status:429})}}),{uncertain188:true});
 assert.equal(posts,1);assert.equal(storage.size,1);
 await assert.rejects(send({...options,id193:randomUUID(),check:async()=>({committed:true,revision:3})}),{confirmed188:true});
 assert.equal(posts,2);assert.equal(storage.size,2);
 const id=randomUUID();
 const result=await send({...options,id193:id,check:async()=>({committed:false}),
  post:async()=>{if(++posts===3)throw Error('lost');return 7}});
 assert.equal(posts,4);assert.equal(result,7);assert.equal(storage.size,2);
});
test('194 slow diagnostics carry timing and backup state only, excluding URL parameters and request content',async()=>{
 const metrics=require('../server/metrics189.cjs'),{EventEmitter}=require('node:events');
 const res=new EventEmitter();res.statusCode=200;
 await metrics.run(async()=>{
  metrics.phase('reduce',17);metrics.phase('changes',9);
  await new Promise(r=>setTimeout(r,520));res.emit('finish');
 },()=>true)({url:'/api/signal/action?private-identifier',body:'patient-name'},res);
 const last=metrics.recent().at(-1);
 assert.equal(last.backupObserved,true);assert.equal(last.reduce,17);assert.equal(last.changes,9);
 assert.doesNotMatch(JSON.stringify(last),/private-identifier|patient-name/);
});
