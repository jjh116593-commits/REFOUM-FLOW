'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {EventEmitter}=require('node:events');
const A=require('../server/admission186.cjs'),C=require('../src/core.js');
const RELEASE=require('../package.json').version;
async function fixture(t){
 let now=1707000000000;
 t.mock.method(Date,'now',()=>now);
 const user={id:'shared',role:'caller',nickname:'검증 데스크'};
 let serialQueue=Promise.resolve(),writes=0,broadcasts=0;
 const serial=task=>{const result=serialQueue.then(task);serialQueue=result.catch(()=>{});return result};
 const store={state:C.reduce(C.createState(now,false),{type:'QUEUE_ADD',name:'가상환자',chart:'1187'},now,'test'),
  read(){throw Error('Unexpected full-state copy')},
  async commit(next,prev){
   assert.equal(prev.revision,this.state.revision);this.state=next;writes++;
   server.commit(next,prev,'ADMISSION186');return true;
  }};
 const server=A.create({store,C,serial,maintenance:{active:false},broadcast(){broadcasts++},
  body:async req=>req.payload,limit(){},json:(res,status,data)=>data,RELEASE});
 const q=store.state.queue[0];
 const stream=async token=>{
  const res=new EventEmitter(),packets=[];
  res.write=str=>{assert.match(str,/^event: admission186\ndata: /);packets.push(JSON.parse(str.split('\ndata: ')[1]))};
  const close=server.connect({token,station:'frontdesk',user,res});
  await Promise.resolve();
  const {view,badge}=packets[0];assert.ok(view&&badge);return {token,view,badge,packets,close};
 };
 const run=(source,action,data={})=>{
  const payload={queueId:q.id,chart:q.chart,calledAt:store.state.queue[0].admission186?.calledAt||0,action,
    station:source?'frontdesk':'therapy',view:source?.view,...data};
  return server.handle({req:{method:'POST',headers:{'x-care-version':RELEASE},payload},res:{},token:source?.token||'therapy',user});
 };
 const a=await stream('same-login-desk-a'),b=await stream('same-login-desk-b');
 const hit=await run(null,'call');assert.equal(hit.rows[0].status,'sent');
 return {a,b,stream,run,store,server,advance:ms=>{now+=ms},counts:()=>[writes,broadcasts]};
}
test('admission187: one transient claim for simultaneous desks, no board write, authorized connection only',async t=>{
 const {a,b,run,store,counts}=await fixture(t);
 const before=JSON.stringify(store.state);
 const race=await Promise.allSettled([run(a,'claim'),run(b,'claim')]);
 assert.deepEqual(race.map(r=>r.status),['fulfilled','rejected']);assert.equal(race[1].reason.status,409);
 const claim=race[0].value.rows[0].claim;
 assert.equal(claim.owner,a.badge);assert.equal(claim.by,'검증 데스크');
 assert.ok(!JSON.stringify(b.packets).includes(a.view));
 assert.equal(JSON.stringify(store.state),before);assert.deepEqual(counts(),[1,1]);
 const p={claimId:claim.id,reason:'안내했어요'};
 await assert.rejects(run(b,'reply',{...p,view:a.view}),{status:409});
 await assert.rejects(run(b,'play',{...p,device:'try'}),{status:409});
 await assert.rejects(run(b,'takeover',p),{status:409});
 await assert.rejects(run(null,'claim'),{status:403});
 const answered=await run(a,'reply',p);
 assert.equal(answered.rows[0].status,'moving');assert.equal(answered.rows[0].claim,undefined);
 await assert.rejects(run(b,'takeover',p),{status:409});
 assert.deepEqual(counts(),[2,2]);
});
test('admission187: elapsed or explicitly handed off, old reply and duplicate takeover are rejected',async t=>{
 const {a,b,run,advance,counts}=await fixture(t);
 const x=(await run(a,'claim')).rows[0].claim;
 advance(59999);await assert.rejects(run(b,'takeover',{claimId:x.id}),{status:409});
 advance(1);
 const y=(await run(b,'takeover',{claimId:x.id})).rows[0].claim;
 assert.equal(y.owner,b.badge);assert.notEqual(x.id,y.id);
 await assert.rejects(run(a,'reply',{claimId:x.id,reason:'안내했어요'}),{status:409});
 await run(b,'yield',{claimId:y.id});
 const z=(await run(a,'takeover',{claimId:y.id})).rows[0].claim;
 await assert.rejects(run(b,'takeover',{claimId:y.id}),{status:409});
 assert.deepEqual(counts(),[1,1]);
 const final=await run(a,'reply',{claimId:z.id,reason:'화장실'});
 assert.equal(final.rows[0].status,'away');
 const back=await run(b,'return');assert.equal(back.rows[0].status,'back');
 const next=await run(null,'call');assert.equal(next.rows[0].claim,undefined);
 await assert.rejects(run(a,'reply',{claimId:z.id,calledAt:z.calledAt,reason:'안내했어요'}),{status:409});
});
test('admission187: closing the owner releases its stream, cancelled or admitted requests cannot revive',async t=>{
 const {a,b,run,stream,store,server}=await fixture(t);
 const x=(await run(a,'claim')).rows[0].claim;
 a.close();await Promise.resolve();
 assert.equal(b.packets.at(-1).rows[0].claim.lost,true);
 const clone=await stream(a.token);
 await assert.rejects(run(clone,'reply',{claimId:x.id,view:a.view,reason:'안내했어요'}),{status:409});
 const y=(await run(b,'takeover',{claimId:x.id})).rows[0].claim;
 assert.equal(y.owner,b.badge);
 await run(null,'cancel');
 await assert.rejects(run(b,'reply',{claimId:y.id,reason:'안내했어요'}),{status:409});
 const fresh=await run(null,'call');assert.equal(fresh.rows[0].claim,undefined);
 const claimed=await run(clone,'claim');
 const old=store.state;
 store.state=C.reduce(old,{type:'ADMIT',bedId:old.beds[0].id,queueId:old.queue[0].id,name:'가상환자',chart:'1187'},Date.now()+100,'test');
 server.commit(store.state,old,'ADMIT');
 assert.equal(b.packets.at(-1).rows.length,0);
 await assert.rejects(run(b,'takeover',{claimId:claimed.rows[0].claim.id}),{status:409});
});
