'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const R=require('./changed/public/fix67/mini/arcade-rules.js');
const {createArcade}=require('./changed/server/arcade.cjs');
const users='ABCDE'.split('').map(id=>({id,name:'사용자 '+id}));
function fixture(kind,n=2){
 let t=1000000;
 const svc=createArcade({now:()=>t});
 const get=i=>svc.view(users[i],users);
 const act=(i,action,opts={})=>{
  const m=get(i).room;
  svc.command(users[i],users,{action,room:m?.id,seq:m?.seq,...opts});
 };
 act(0,'create',{kind});
 const code=get(0).room.code;
 for(let i=1;i<n;i++)act(i,'join',{code});
 return {get,act,advance:d=>{t+=d;svc.sweep();}};
}
test('all sizes and masks have legal solution paths including after a shuffle',()=>{
 for(const level of R.sizes.keys())for(const shape of R.shapes.keys()){
  const s=R.makeLinks('grid',1,'free',level,shape);
  const target=s.remaining;
  const replay=structuredClone(s);
  const order=R.deal(replay,Array.from({length:target},(_,k)=>k%Math.min(12,7+level*2)),s.seed);
  assert.deepEqual(replay.board,s.board);
  for(const [a,b] of order){
   const path=R.link(s,a,b);
   assert.ok(path&&path.length<=4);
   assert.equal(R.pair(s,a,b).mixed,false);
  }
  assert.equal(s.outcome,'won');
  const before=replay.board.slice().sort();
  const shuffled=R.shuffle(replay);
  assert.deepEqual(before,replay.board.slice().sort());
  for(const [a,b] of shuffled)assert.ok(R.pair(replay,a,b));
  assert.equal(replay.remaining,0);
 }
});
test('outside path, duplicates, blocked path, invalid ids and timed combo',()=>{
 const s={kind:'links',board:[0,1,0,2,3,4,5,6,5],w:3,h:3,remaining:4,seconds:60,turn:0,combo:0,score:0};
 assert.equal(R.link(s,0,2).length,4);
 for(const pair of [[0,0],[1,2],[-1,20],['0',2]])assert.equal(R.link(s,...pair),null);
 const grid={board:[0,1,2,3,4,5,6,7,8,9,10,11,12,13,14,15],w:4,h:4};
 assert.equal(R.link(grid,5,10,true),null);
 assert.ok(R.pair(s,0,2,10));assert.ok(R.pair(s,6,8,200));assert.ok(s.seconds>60);
});
test('120 reproducible stages, legal collision slots, banks, finite and endless rounds',()=>{
 let bank=false;
 for(let stage=1;stage<=120;stage++){
  const s=R.makeBubbles('bubble-stage-'+stage,stage);
  assert.deepEqual(s,R.makeBubbles(s.seed,stage));
  for(const angle of [-1.11,-.3,0,.4,1.13]){
   const {pts,spot}=R.trace(s,angle);
   assert.ok(spot>=0&&!(spot in s.board));
   bank||=pts.length>2;
  }
  for(let k=0;k<25&&!s.outcome;k++)assert.ok(R.shoot(s,{angle:k%2?.35:-.45}));
  assert.ok(['won','lost'].includes(s.outcome));
 }
 assert.ok(bank);
 const s=R.makeBubbles('relax',1,'endless');
 s.board={0:1,1:1};s.miss=2;s.current=2;
 R.shoot(s,{angle:0});assert.equal(s.miss,0);assert.ok(s.board[18]!=null);
});
test('bursting a roof group drops unsupported orbs, rejects forged shots and consumes one power',()=>{
 const s=R.makeBubbles('sample');s.board={3:0,4:0,11:2};s.current=0;
 for(const angle of [undefined,NaN,1.14,-1.2,'0',null])assert.equal(R.shoot(s,{angle}),null);
 assert.equal(s.turn,0);
 assert.ok(R.shoot(s,{angle:0}).plus>=450);
 assert.equal(s.outcome,'won');
 for(const power of ['bolt','bomb','wild']){
  const x=R.makeBubbles(power);
  assert.ok(R.shoot(x,{angle:0,power}));
  assert.equal(R.shoot(x,{angle:0,power}),null);
 }
});
test('staff races isolate boards and chat, reject stale moves, enforce pause and turn a full clear into a rematch',()=>{
 const {act,get}=fixture('links',4);
 assert.throws(()=>act(4,'join',{code:get(0).room.code}));
 assert.throws(()=>act(1,'start'));act(0,'start');
 assert.equal(get(4).room,null);assert.ok(!('code' in get(1).room));
 act(1,'say',{text:'대전 확인'});assert.equal(get(0).room.messages.length,1);
 const s=get(2).room.state;
 act(1,'pause');assert.throws(()=>act(2,'resume'));assert.throws(()=>act(0,'match',{a:2,b:3}));act(0,'resume');
 const [a,b]=R.hint(s).ids;
 act(2,'match',{a,b});assert.throws(()=>act(2,'match',{a,b,seq:0}));
 assert.equal(get(0).room.state.remaining,s.remaining);
 while(get(2).room.phase==='play'){
  const [a,b]=R.hint(get(2).room.state).ids;
  act(2,'match',{a,b});
 }
 assert.deepEqual(get(2).room.winners,['C']);
 act(2,'rematch');const room=get(2).room.id;
 assert.equal(get(1).invite.room,room);
 act(1,'decline',{room});assert.equal(get(1).invite,null);
 act(3,'accept',{room});assert.equal(get(3).room.id,room);assert.equal(get(3).room.messages.length,0);
});
test('same bubble draw, score computed on server and no replay or forged bonus',()=>{
 const {act,get}=fixture('bubble');act(0,'start');
 for(let turn=0;turn<20&&get(0).room.phase==='play';turn++){
  const x=get(0).room.state,y=get(1).room.state;
  if(!x.outcome&&!y.outcome){assert.equal(x.current,y.current);assert.equal(x.next,y.next);}
  for(const i of [0,1]){
   if(get(i).room.state.outcome)continue;
   const {seq}=get(i).room;
   act(i,'shoot',{angle:i?-.62:.5,score:100000,power:'bomb'});
   assert.throws(()=>act(i,'shoot',{angle:0,seq}));
   assert.ok(get(i).room.state.score<100000);
  }
 }
 assert.equal(get(1).room.phase,'over');assert.ok(get(1).room.winners.length);
});
test('entry expiry, chat validation, reconnect, timeout and final membership cleanup',()=>{
 const {act,get,advance}=fixture('links',1);
 act(0,'invite',{to:'B'});const before=get(0).room.code;
 advance(301000);assert.equal(get(1).invite,null);assert.throws(()=>act(1,'join',{code:before}));
 act(0,'create',{kind:'links'});act(1,'join',{code:get(0).room.code});
 assert.throws(()=>act(0,'say',{text:'\n'}));
 act(0,'start');advance(10);assert.equal(get(0).room.state.remaining,40);
 advance(1800001);assert.equal(get(1).room.reason,'timeout');
 advance(600001);assert.equal(get(1).room,null);
});

