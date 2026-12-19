'use strict';
// Usage: node test.cjs <assembled FLOW files>
const {test}=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),os=require('node:os'),path=require('node:path'),crypto=require('node:crypto');
const R=require(path.resolve(process.argv[2],'server/travel.cjs'));
const people=Array.from('abcde',id=>({id,name:'연습 '+id}));
const [a,b,c,d,observer]=people;
function service(t){
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'rf-trip-test-'));
 let now=91234,online=['a','b','c','d'];
 const options={dir,key:crypto.randomBytes(32),clock:()=>now,online:()=>online,rnd:n=>n-1};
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
test('code expiry, private invites, decline and accept, full capacity, host transfer, room-only chat',async t=>{
 const {view,get,send,time}=service(t);
 let room=await send(a,'create',{size:2,bots:0,map:3,mode:3,skill:1});
 await send(a,'invite',{peer:b.id});
 assert.equal((await view(b)).invitations.length,1);
 await send(b,'decline',{room:room.id});
 assert.equal((await view(b)).invitations.length,0);
 await time(301000);await assert.rejects(send(b,'join',{code:room.code}));
 await send(a,'invite',{peer:b.id});await send(b,'accept',{room:room.id});
 await assert.rejects(send(c,'accept',{room:room.id}));
 await send(a,'say',{text:'대화 연습'});
 assert.equal((await get(b)).chat[0].text,'대화 연습');assert.equal(await get(c),null);
 await assert.rejects(send(c,'say',{room:room.id,text:'접근 불가'}),{status:403});
 await send(a,'quit');assert.equal((await get(b)).host,b.id);
});
test('four seats, wrong turn, concurrent roll, vote, durable mid-purchase resume and exactly-once charge',async t=>{
 const {start,get,send,restart,time,dir}=service(t);
 let r=await start(4);
 await assert.rejects(send(b,'roll'));await assert.rejects(send(observer,'roll',{room:r.id}),{status:403});
 await Promise.all([send(a,'roll',{rev:r.rev,nonce:'same-action-000'}),send(a,'roll',{rev:r.rev,nonce:'same-action-000'})]);
 await assert.rejects(send(a,'roll',{rev:r.rev}));
 r=await get(a);assert.deepEqual(r.dice,[6,6]);assert.equal(r.step,'buy');
 await time(2350);await send(b,'pause');await send(c,'reject');
 assert.equal((await get(a)).vote,null);
 await send(a,'pause');await send(b,'agree');await send(c,'agree');
 r=await send(d,'agree');assert.equal(r.phase,'paused');assert.equal(r.remaining,12650);
 await assert.rejects(send(a,'buy'));
 assert(!fs.readFileSync(path.join(dir,'staff-travel-v1.enc'),'utf8').includes('연습'));
 restart();await time(31*60*1000);
 assert.deepEqual(await get(a),r);
 for(const u of [a,b,c,d])await send(u,'resume');
 await time(3000);const v=await get(a);assert.deepEqual(v.dice,r.dice);assert.deepEqual(v.offer,r.offer);assert.equal(v.remaining,r.remaining);
 const req={rev:v.rev,nonce:'payment-once-001'};
 await send(a,'buy',req);r=await send(a,'buy',req);
 assert.equal(r.seats[0].cash,600);assert.equal(r.tiles[12].owner,0);assert.equal(r.turn,1);
 restart();r=await send(a,'buy',req);
 assert.equal(r.phase,'paused');assert.equal(r.seats[0].cash,600);
});
test('auto-roll, decision timeout, everyone offline, explicit AI handoff and final scoring',async t=>{
 const {get,view,send,start,time,disconnect,connect}=service(t);
 await start(3);await time(4000);
 assert.equal((await get(a)).step,'buy');await time(11001);assert.equal((await get(b)).turn,1);
 disconnect();await time(2500);assert.equal((await get(c)).phase,'paused');connect();
 await send(a,'save');assert.equal((await get(c)).host,'b');
 await send(a,'delegate',{confirm:true});assert.equal((await get(c)).seats[0].ai,2);
 assert.equal(await get(a),null);
 await send(c,'quit',{confirm:true});
 assert.equal((await get(b)).seats[2].left,true);
 await send(b,'resume');await time(3001);
 for(let i=0;i<150&&(await get(b)).phase!=='over';i++)await time(20000);
 const result=await view(b);assert.equal(result.room.phase,'over');assert.equal(result.stats.finished,1);
 const room=await send(b,'rematch');assert.notEqual(room.id,result.room.id);assert.equal((await view(b)).stats.finished,1);
});
test('solo suspension while AI is pending and isolated theme and menu persistence',async t=>{
 const {get,send,view,start,time,restart}=service(t);
 await start(2,1);await send(a,'roll');await send(a,'buy');
 let r=await send(a,'away');assert.equal(r.phase,'paused');assert.equal(r.turn,1);
 await send(a,'prefs',{prefs:{theme:'night',pin:'top',flow:'menu',replay:'hide',order:['pin','flow','replay']}});
 await time(80000);restart();
 assert.equal((await view(a)).prefs.theme,'night');assert.equal((await view(b)).prefs,null);
 assert.deepEqual(await get(a),r);
 await send(a,'resume');await time(3000);await time(701);assert.equal((await get(a)).step,'toll');
});
test('all modes, seat counts, maps, AI difficulties, cards, score invariants and caps',()=>{
 let seed=9421;const rnd=n=>(seed=(1664525*seed+1013904223)>>>0,Math.floor(seed*n/4294967296));
 const cards=new Set();
 for(let map=0;map<6;map++)for(let mode=0;mode<4;mode++)for(const n of [2,3,4])for(let ai=1;ai<=3;ai++){
  const r={mode,map,seats:Array.from({length:n},(_,i)=>({id:'s'+i,name:'AI',ai})),log:[]};
  R.start(r,0,rnd);assert.equal(r.tiles.length,R.modes[mode].tiles);
  let steps=0;
  while(r.phase==='play'){
   if(r.card)cards.add(r.card.n);
   R.advance(r,r.due,rnd);assert(++steps<=r.rounds*n*3);
   assert(r.seats.every(s=>s.cash>=0&&s.tickets>=0&&s.tickets<=2&&s.pos<r.tiles.length));
  }
  assert.equal(r.round,r.rounds);assert(r.seats.some(s=>s.rank===1));
  assert(r.seats.every(s=>s.bonus<=240&&s.total===s.cash+s.invested+s.bonus));
 }
 assert.equal(cards.size,7);
});
test('one ticket skips the next property, insufficient balances pay only held cash and ties share rank',()=>{
 const r={mode:0,log:[],seats:[{id:'A'},{id:'B'}]};R.start(r,0,n=>n-1);
 const [s,p]=r.seats;s.pos=19;r.tiles[19].owner=1;r.step='toll';r.offer={rent:160};
 R.decide(r,'ticket',1);assert.equal(s.cash,900);assert.equal(s.pos,0);assert.equal(s.tickets,0);
 p.cash=9;p.pos=2;r.tiles[2].owner=0;r.step='toll';r.offer={rent:160};
 R.decide(r,'pay',2);assert.equal(p.cash,0);assert.equal(s.cash,909);
 p.cash=s.cash;R.finish(r,3);assert.equal(s.rank,p.rank);
});

test('chat and a purchase can overlap without double-spending or losing a turn',async t=>{
 const {get,send,start,time}=service(t);
 const r=await start();
 assert.equal(r.actionRemaining,4000);
 assert.equal(r.remaining,15000);
 await time(850);
 assert.equal((await get(a)).actionRemaining,3150);
 const landing=await send(a,'roll',{rev:r.rev});
 assert.equal(landing.tiles[12].cost,200);
 assert.equal(landing.tiles[12].nextRent,80);
 await send(b,'say',{text:'안녕'});
 const paid=await send(a,'buy',{rev:landing.rev});
 assert.equal(paid.seats[0].cash,600);assert.equal(paid.seats[0].total,800);
 assert.equal(paid.tiles[12].rent,80);assert.equal(paid.tiles[12].cost,100);
 assert.equal(paid.chat[0].text,'안녕');
 await assert.rejects(send(a,'buy',{rev:landing.rev}));
});
test('invite clock is owner-only and full lobby revokes outstanding invites',async t=>{
 const {view,send,time}=service(t);
 const r=await send(a,'create',{size:2,bots:0,map:0,mode:1,skill:2});
 assert.equal(r.codeRemaining,300000);
 await send(a,'invite',{peer:c.id});await time(1000);
 assert.equal((await view(a)).room.codeRemaining,299000);
 const joined=await send(b,'join',{code:r.code});
 assert.equal(joined.code,'');
 assert.equal(joined.codeRemaining,undefined);
 assert.deepEqual((await view(c)).invitations,[]);
 await send(b,'quit');
 await assert.rejects(send(c,'accept',{room:r.id}));
});
test('a repeated random code cannot hang the travel action queue',async t=>{
 const {send,get}=service(t);
 const setup={size:2,bots:0,map:0,mode:1,skill:2};
 const first=await send(a,'create',setup);
 await assert.rejects(send(b,'create',setup),{status:503});
 assert.equal((await get(a)).code,first.code);
 assert.equal(await get(b),null);
});
