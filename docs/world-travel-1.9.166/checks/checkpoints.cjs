'use strict';
// Usage: node checkpoints.cjs <assembled FLOW files>
const {test}=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),os=require('node:os'),path=require('node:path'),crypto=require('node:crypto');
const R=require(path.resolve(process.argv[2],'server/travel.cjs'));
const people=Array.from('abcde',id=>({id,name:'연습 '+id}));
const [a,b,c,d,observer]=people;
function service(t,dice=[],postcard=0){
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'rf-trip-test-'));
 let now=91234,online=['a','b','c','d'];
 const options={dir,key:crypto.randomBytes(32),clock:()=>now,online:()=>online,rnd:n=>n===6?(dice.shift()??6)-1:n===7?postcard:n-1};
 let svc=R.createTravel(options);
 t.after(()=>{svc.close();fs.rmSync(dir,{recursive:true,force:true});});
 const view=u=>svc.request(u,people,null);
 const get=async u=>(await view(u)).room;
 const send=async(u,action,extra={})=>{
  const r=await get(u);
  return (await svc.request(u,people,{action,room:r?.id,rev:r?.rev,nonce:crypto.randomUUID(),...extra})).room;
 };
 const start=async(n=2,bots=0,mode=1)=>{
  let r=await send(a,'create',{size:n,bots,mode,map:0,skill:2});
  for(const u of people.slice(1,n-bots)){await send(u,'join',{code:r.code});await send(u,'ready');}
  return send(a,'start');
 };
 return {get,send,start,view,dir,disconnect(){online=[];},connect(){online=['a','b','c','d'];},
  restart(){svc.close();svc=R.createTravel(options);},async time(ms){now+=ms;await svc.tick();}};
}

async function freeze(f,stage){
 const {get,send,restart,time}=f;
 await send(a,'pause');
 const after=await send(b,'agree');
 assert.equal(after.phase,'paused');
 assert.equal(after.step,stage);
 restart();await time(45*60*1000);
 assert.deepEqual(await get(a),after);
 await send(a,'resume');await send(b,'resume');
 await time(2999);assert.equal((await get(a)).phase,'countdown');
 await time(1);
 const r=await get(a);
 assert.equal(r.phase,'play');
 for(const key of ['remaining','round','turn','step','offer','tiles','dice','card'])assert.deepEqual(r[key],after[key],key);
 return r;
}
for(let n=0;n<7;n++)test('postcard '+n+' frozen after reveal, restored, resolved once', async t=>{
 const f=service(t,[2,3,1,2],n);
 await f.start(2,0,0);
 await f.send(a,'roll');
 const r=await freeze(f,'card');
 assert.equal(r.card.n,n);
 const key={rev:r.rev,nonce:'postcard-action-0001'};
 const after=await f.send(a,'ok',key);
 assert.deepEqual(await f.send(a,'ok',key),after);
 const s=after.seats[0];
 if(n<2)assert.equal(s.cash,860);
 if(n===2)assert.equal(s.tickets,2);
 if(n===3)assert.equal(s.cash,760);
 if(n===4)assert.deepEqual(after.seats.map(p=>p.pos),[0,5]);
 if(n>=5){assert.equal(after.step,'buy');assert.equal(s.pos,8);}
});
test('paused at a toll, ticket charged once and no second purchase',async t=>{
 const f=service(t);
 await f.start();await f.send(a,'roll');await f.send(a,'buy');await f.send(b,'roll');
 const r=await freeze(f,'toll');
 assert.equal(r.offer.rent,80);
 const data={rev:r.rev,nonce:'ticket-action-01'};
 const after=await f.send(b,'ticket',data);
 assert.deepEqual(await f.send(b,'ticket',data),after);
 assert.equal(after.seats[1].tickets,0);
 assert.equal(after.seats[1].cash,880);
 assert.equal(after.seats[1].pos,13);
 assert.equal(after.step,'roll');
});
test('vote expiration keeps game live, manual input at deadline blocked',async t=>{
 const f=service(t);
 await f.start(2,0,3);
 await f.send(a,'roll');await f.send(b,'pause');
 await f.time(20001);
 const r=await f.get(a);
 assert.equal(r.phase,'play');assert.equal(r.vote,null);
 await f.time(5000);
 await assert.rejects(f.send(a,'buy',{rev:r.rev}));
 assert.equal((await f.get(a)).tiles[12].owner,-1);
});
test('last turn stop and rematch acceptance preserve scores',async t=>{
 const f=service(t,Array(52).fill(1));
 await f.start(2,0,0);
 let stopped=false;
 for(let i=0;i<80;i++){
  let r=await f.get(a);
  if(r.phase==='over')break;
  if(r.round===r.rounds&&r.turn===1&&r.step!=='roll'&&!stopped){
   r=await freeze(f,r.step);stopped=true;
  }
  const action=({roll:'roll',buy:'pass',settled:'ok',card:'ok'})[r.step];
  const payload={rev:r.rev,nonce:'last-turn-nonce-'+i};
  await f.send(people[r.turn],action,payload);
  if(stopped)await f.send(people[r.turn],action,payload);
 }
 assert(stopped);
 const old=await f.get(b);
 assert.equal(old.phase,'over');
 assert.equal((await f.view(a)).stats.finished,1);
 const lobby=await f.send(a,'rematch');
 assert.equal((await f.view(b)).invitations[0].id,lobby.id);
 assert.equal((await f.get(b)).id,old.id);
 await f.send(b,'accept',{room:lobby.id});await f.send(b,'ready');const fresh=await f.send(a,'start');
 assert.equal(fresh.round,1);assert.equal(fresh.mode,old.mode);
 assert.equal((await f.view(b)).stats.finished,1);
});
test('free construction is not paid investment and the route bonus stops at three',()=>{
 const r={mode:2,map:1,seats:[{id:'a'},{id:'b'}],log:[]};R.start(r,0,n=>n-1);
 for(const t of r.tiles.filter(t=>t.kind==='land').slice(0,16))Object.assign(t,{owner:0,paid:200,level:1});
 r.card={n:1,target:1,label:'무료 건설'};const before=R.score(r,r.seats[0]);
 R.resolveCard(r,90);
 assert.equal(r.tiles[1].level,2);assert.equal(before.invested,3200);assert.equal(before.groups,4);assert.equal(before.bonus,240);
 assert.deepEqual(R.score(r,r.seats[0]),before);
});
