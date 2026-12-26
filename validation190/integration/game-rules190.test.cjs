'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),os=require('node:os'),path=require('node:path'),crypto=require('node:crypto');
const R=require('../public/fix67/mini/rules.js');
const A=require('../public/fix67/mini/arcade-rules.js');
const T=require('../server/travel.cjs');
const {seal,unseal}=require('../server/local-auth.cjs');

test('Sudoku rejects pencil conflicts without adding undo entries, including after restore',()=>{
 const s=R.puzzle(2,'notes-190'),i=s.idx;
 const occupied=R.peers[i].map(j=>s.values[j]).find(Boolean);
 assert.ok(occupied);
 s.pencil=true;
 assert.equal(R.playNumber(s,occupied),false);
 assert.equal(s.undo.length,0);
 s.notes[i]=1<<occupied;
 assert.ok(R.playNumber(s,occupied)); // a legacy impossible mark can be removed
 assert.equal(s.notes[i],0);
 const candidate=s.answer[i];
 assert.ok(R.playNumber(s,candidate));
 const restored=JSON.parse(JSON.stringify(s));
 assert.equal(restored.notes[i],1<<candidate);
 R.undo(restored);
 assert.equal(restored.notes[i],0);
});
test('Sudoku counts advice even on manual input and counts unchecked attempts only at review',()=>{
 const s=R.puzzle(2,'advice-190');
 assert.ok(R.playNumber(s,s.answer[s.idx]%9+1,{check:false}));
 assert.equal(s.errors,0);
 assert.equal(R.totalErrors(s),1);
 assert.ok(R.showHint(s,R.hint(s)).error);
 assert.equal(s.hints,0);
 R.undo(s);
 const advice=R.showHint(s,R.hint(s));
 assert.equal(advice.step,1);
 assert.equal(s.hints,1);
 R.playNumber(s,s.answer[s.idx]);
 assert.equal(s.hints,1);
 R.showHint(s,R.hint(s));
 R.playNumber(s,s.answer[s.idx],{hint:true,hintCounted:true});
 assert.equal(s.hints,2);
 assert.equal(R.totalErrors(s),1);
});
test('Renju preview is non-mutating, detects all opening-side fouls, and permits exact five',()=>{
 for(const [black,reason] of [[[111,113,97,127],'삼삼'],[[110,111,113,82,97,127],'사사'],[[109,110,111,113,114],'장목']]){
  const moves=black.flatMap((cell,i)=>[cell,i*2]),original=moves.slice();
  assert.equal(R.outcome(moves,112,'renju').error,reason+' 금수');
  assert.deepEqual(moves,original);
  assert.equal(R.outcome(moves,112,'free').error,undefined);
 }
 const exact=[110,0,111,2,113,4,114,6];
 assert.deepEqual(R.outcome(exact,112,'renju').line,[110,111,112,113,114]);
});
test('Bubble wild shot joins two separated singletons and drops the unsupported neighbor',()=>{
 const s=A.makeBubbles('bridge');
 s.board={4:1,6:3,12:4,14:1};
 const shot=A.shoot(s,{angle:.05,power:'wild'});
 assert.equal(shot.spot,13);
 assert.equal(shot.plus,450);
 assert.deepEqual(s.board,{6:3});
 assert.equal(s.power,0);
 assert.equal(A.shoot(s,{angle:.05,power:'wild'}),null);
});
test('Bubble shot survives a new opponent snapshot, never a stale local sequence or another room',async t=>{
 globalThis.RFArcade=A;
 globalThis.RFParty=require('../public/fix67/mini/party-rules.js');
 globalThis.matchMedia=()=>({matches:false});
 t.after(()=>{delete globalThis.RFArcade;delete globalThis.RFParty;delete globalThis.matchMedia;});
 const {createArcadeUI}=await import('../public/fix67/mini/arcade.js');
 const sent=[],callbacks=[];
 t.mock.method(globalThis,'setTimeout',fn=>{callbacks.push(fn);return 0;});
 let room={id:'first',kind:'bubble',phase:'play',seq:0,state:A.makeBubbles('race',18,'race')};
 const arc=createArcadeUI({
  id:'test',cfg:{},db:{get:(k,v)=>v,set(){}},go(){},paint(){},live:()=>true,
  channel:{pull(){},send(cmd){sent.push(cmd);}},net:()=>({data:{arcade:{room}}}),
  root:{querySelector:()=>({animate(){}})}
 });
 arc.lobby('bubble');arc.ingest();
 const shotDuring=delta=>{
  arc.command('arc-fire');
  room={...structuredClone(room),...delta};
  arc.ingest();
  callbacks.shift()();
 };
 shotDuring({messages:[{text:'hello'}]});
 assert.equal(sent.length,1);
 assert.equal(sent[0].action,'shoot');
 shotDuring({seq:1});
 shotDuring({id:'other'});
 assert.equal(sent.length,1);
});
test('Timed links reject a late combo, and all 54 board variants still have a full solution',()=>{
 const s=A.makeLinks('deadline',1,'timed',0,0,60);
 A.pair(s,...A.hint(s).ids,59990);
 const before=s.board.slice();
 assert.equal(A.pair(s,...A.hint(s).ids,60000),null);
 assert.equal(s.outcome,'lost');assert.deepEqual(s.board,before);
 for(const level of A.sizes.keys())for(const shape of A.shapes.keys()){
  const board=A.makeLinks('all-pairs',1,'free',level,shape);
  const order=A.shuffle(board);
  for(const [a,b] of order)assert.ok(A.pair(board,a,b));
  assert.equal(board.remaining,0);
  assert.equal(board.outcome,'won');
 }
});
test('Travel can start after a not-ready player inherits the lobby, including legacy saved lobbies',async t=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'rf-travel-190-'));
 const people=['a','b','c'].map(id=>({id,name:id})),[a,b,c]=people;
 const options={dir,key:crypto.randomBytes(32),clock:()=>1234,online:()=>people.map(u=>u.id)};
 let svc=T.createTravel(options);
 t.after(()=>{svc.close();fs.rmSync(dir,{recursive:true,force:true});});
 const view=async u=>(await svc.request(u,people)).room;
 const send=async(u,action,data={})=>{
  const r=await view(u);
  return (await svc.request(u,people,{action,nonce:crypto.randomUUID(),rev:r?.rev,room:r?.id,...data})).room;
 };
 const {code}=await send(a,'create',{size:2,mode:0,map:0,bots:0,skill:1});
 await send(b,'join',{code});await send(a,'quit');
 const host=await view(b);
 assert.equal(host.host,b.id);assert.ok(host.seats[0].ready);
 svc.close();
 const file=path.join(dir,'staff-travel-v1.enc');
 const stale=unseal(JSON.parse(fs.readFileSync(file,'utf8')),options.key);
 stale.rooms[0].seats[0].ready=false;
 fs.writeFileSync(file,JSON.stringify(seal(stale,options.key)));
 svc=T.createTravel(options);
 assert.ok((await view(b)).seats[0].ready);
 await send(c,'join',{code});await send(c,'ready');
 assert.equal((await send(b,'start')).phase,'play');
});
test('Travel settles postcard bonus arrivals and timeout tolls without a second postcard',()=>{
 const r={mode:0,map:0,log:[],seats:[{id:'A'},{id:'B'}]};
 T.start(r,0,n=>n-1);
 const [a,b]=r.seats,coins=b.cash;
 a.pos=5;r.step='card';r.card={n:6,shift:[2,3]};
 T.resolveCard(r,1000);
 assert.equal(a.pos,10);assert.equal(a.cash,900);assert.equal(r.turn,1);
 b.pos=5;r.step='card';r.card={n:5,shift:2};
 Object.assign(r.tiles[7],{level:1,owner:0,paid:200});
 T.resolveCard(r,r.deadline+1);
 assert.equal(a.cash,980);assert.equal(b.cash,coins-80);
 assert.equal(r.step,'roll');assert.equal(r.turn,0);
 a.pos=5;r.step='card';r.card={n:6,shift:[5,5]};
 T.resolveCard(r,r.deadline-1);
 assert.equal(a.pos,15);assert.equal(r.step,'roll');assert.equal(r.turn,1);
});

function travelSession(t){
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'rf-trip-pause-'));
 const staff=['a','b','c','d'].map(id=>({id,name:id}));
 let now=100;
 const svc=T.createTravel({dir,key:crypto.randomBytes(32),clock:()=>now,
  online:()=>staff.map(s=>s.id),rnd:n=>n-1});
 t.after(()=>{svc.close();fs.rmSync(dir,{recursive:true,force:true});});
 const view=async i=>(await svc.request(staff[i],staff)).room;
 const send=async(i,action,r={},data={})=>(await svc.request(staff[i],staff,
  {nonce:crypto.randomUUID(),room:r.id,rev:r.rev,action,...data})).room;
 return {view,send,elapse:ms=>{now+=ms;},tick:svc.tick};
}
test('Solo Travel pauses at the auto-roll boundary and never reapplies an old away request after resume',async t=>{
 const {view,send,elapse,tick}=travelSession(t);
 const lobby=await send(0,'create',{}, {size:2,mode:1,map:0,bots:1,skill:2});
 const before=await send(0,'start',lobby);
 elapse(4000);
 const paused=await send(0,'away',before);
 assert.equal(paused.phase,'paused');
 assert.equal(paused.step,'buy');
 assert.equal(paused.remaining,11000);
 elapse(30000);await tick();
 assert.deepEqual(await view(0),paused);
 const countdown=await send(0,'resume',paused);
 elapse(3000);await tick();
 const play=await view(0);
 assert.equal(play.phase,'play');
 assert.deepEqual(play.dice,paused.dice);
 assert.equal(play.remaining,paused.remaining);
 await assert.rejects(send(0,'away',before),{status:409});
 await assert.rejects(send(0,'buy',before),{status:409});
 assert.equal((await send(0,'away',countdown)).phase,'paused');
});
test('Travel players can ready, consent and resume concurrently without replaying stale toggles',async t=>{
 const {view,send,elapse,tick}=travelSession(t);
 const {code}=await send(0,'create',{}, {size:4,mode:0,map:0,bots:0,skill:1});
 for(const i of [1,2,3])await send(i,'join',{}, {code});
 const lobby=await view(0);
 await Promise.all([1,2,3].map(i=>send(i,'ready',lobby)));
 await assert.rejects(send(1,'ready',lobby),{status:409});
 const play=await send(0,'start',await view(0));
 const first=await send(0,'pause',play);
 await send(1,'reject',first);
 const request=await send(0,'pause',await view(0));
 await assert.rejects(send(1,'agree',first),{status:409});
 await Promise.all([1,2,3].map(i=>send(i,'agree',request)));
 const paused=await view(0);
 assert.equal(paused.phase,'paused');
 await send(2,'resume',paused);
 await assert.rejects(send(2,'resume',paused),{status:409});
 await Promise.all([0,1,3].map(i=>send(i,'resume',paused)));
 assert.equal((await view(0)).phase,'countdown');
 elapse(3000);await tick();
 assert.equal((await view(0)).phase,'play');
});

test('Sudoku filters trivial high-level boards but preserves legacy restarts and the daily grid',()=>{
 // Solve independently using only naked and hidden singles. The two
 // original fixtures previously required naked singles alone.
 function levelOf(s){
  const board=s.given.slice();
  let tier=0;
  while(board.includes(0)){
   const options=board.map((v,i)=>v?[]:R.digits.filter(n=>!R.peers[i].some(k=>board[k]===n)));
   let cell=options.findIndex(nums=>nums.length===1);
   if(cell<0){
    tier=1;
    cell=R.tiles.findIndex(i=>options[i].some(n=>[R.row,R.col,R.box].some(group=>
     !R.peers[i].some(k=>group(k)===group(i)&&options[k].includes(n)))));
    if(cell<0)return 2;
   }
   board[cell]=s.answer[cell];
  }
  return tier;
 }
 for(const [level,seed,old] of [
  [3,'logic4','004050079000400021012700640000140000009873406060000000100000867000080000070504000'],
  [4,'logic5','689040270500000000400702000000000000000394000102006400000009053000000000890501060']
 ]){
  const current=R.puzzle(level,seed),reset=R.puzzle(level,seed,Array.from(old,Number));
  assert.equal(reset.given.join(''),old);
  assert.equal(levelOf(reset),0);
  assert.equal(levelOf(current),level-2);
  assert.equal(R.solve(current.given).count,1);
  assert.deepEqual(R.puzzle(level,seed),current);
 }
 assert.equal(R.puzzle(2,'seoul:2030-05-21').given.join(''),'001008000400090102600712000506000400030000051004500723000986007068107004175000090');
});
