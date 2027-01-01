'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),path=require('node:path');
const root=path.resolve(process.env.RF_RUNTIME);
const H=require(path.join(root,'server/history191.cjs'));
const {Confirmations}=require(path.join(root,'server/clinical193.cjs'));
const {unseal}=require(path.join(root,'server/local-auth.cjs'));
const {randomBytes}=require('node:crypto');
test('TTL sweep leaves valid confirmations intact',()=>{
 const c=new Confirmations(),now=Date.now();
 c.rows.set('expired',{at:now-86400001});
 c.rows.set('live',{at:now});
 c.sweep();assert.deepEqual([...c.rows.keys()],['live']);
});
test('archived IDs remain recoverable across 4096 rollover',async t=>{
 const fs=require('node:fs/promises'),dir=await fs.mkdtemp(path.join(require('node:os').tmpdir(),'rf195-'));
 t.after(()=>fs.rm(dir,{recursive:true,force:true}));
 const key=randomBytes(32),at=Date.now();
 const requests=Array.from({length:4096},(_,i)=>({id:String(i),revision:i+1,at}));
 const store={secure:true,dir,key,state:{requests}};
 const c=new Confirmations();await c.open(store);await c.retain(store.state);
 requests.shift();requests.push({id:'4096',at,revision:4097});
 const reopened=new Confirmations();await reopened.open(store);
 assert.equal(reopened.get('0')?.revision,1);
});
for(const count of [0,1,255,256,257,4096,4097]){
 test('JSON equivalence and backup roundtrip '+count,async()=>{
 const x={visits:Array.from({length:128},(_,i)=>({id:i})),requests:Array.from({length:count},(_,i)=>({id:i,label:'치료🩺\\\"\n',extra:null}))};
 assert.equal(H.stringify(x),JSON.stringify(x));
 const key=randomBytes(32);
 const b=Buffer.concat(await H.encodeBackup(x,key));
 assert.deepEqual(unseal(JSON.parse(b),key),x);
 });
}
