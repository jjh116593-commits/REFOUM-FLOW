'use strict';
const {test}=require('node:test'), assert=require('node:assert/strict');
const path=require('node:path');
const base=process.env.REFOUM_RUNTIME||path.resolve(__dirname,'../app');
const P=require(path.join(base,'public/fix67/mini/party-rules.js'));
const {createArcade}=require(path.join(base,'server/arcade.cjs'));
const people=Array.from({length:9},(_,i)=>({id:'u'+i,name:'player'+i}));
const rand=n=>Math.floor(Math.random()*n);
function room(kind,level,n=2){
 let time=0;
 const svc=createArcade({now:()=>time});
 const read=i=>svc.view(people[i],people).room;
 const go=(i,action,args={})=>{
  const r=read(i);svc.command(people[i],people,{action,room:r?.id,seq:r?.seq,...args});
 };
 go(0,'create',{kind,level});
 const code=read(0).code;
 for(let i=1;i<n;i++)go(i,'join',{code});
 go(0,'start');
 return {read,go,advance:d=>time+=d};
}
test('memory and spot boards complete at all five levels',()=>{
 for(let l=0;l<5;l++){
  const s=P.create('memory',l,['A'],rand),d=P.create('spot',l,['A'],rand);
  assert.equal(s.deck.length,[12,16,20,24,36][l]);
  assert.equal(new Set(s.deck).size,s.deck.length/2);
  assert.equal(new Set(d.targets).size,3+l);
  for(let j=0;j<s.deck.length;j++)if(!s.matched.includes(j)){
   assert(P.move(s,0,'flip',j,rand));
   assert(!P.move(s,0,'flip',j,rand));
   assert(P.move(s,0,'flip',s.deck.lastIndexOf(s.deck[j]),rand));
  }
  assert.deepEqual(s.winners,[0]);
  assert(P.move(d,0,'clue',-1,rand));
  assert(!P.move(d,0,'clue',-1,rand));
  assert(d.targets.includes(d.mark));
  for(const t of d.targets)assert(P.move(d,0,'find',t,rand));
  assert.deepEqual(d.winners,[0]);
 }
});
test('memory server never sends hidden cards, enforces turn and replay protection',()=>{
 const {read,go}=room('memory',0);
 assert.equal(read(2),null);
 assert(read(0).state.deck.every(v=>v===null));
 assert.throws(()=>go(1,'flip',{target:0}));
 go(0,'flip',{target:0});
 assert.equal(read(1).state.deck.filter(v=>v!==null).length,1);
 assert.throws(()=>go(0,'flip',{target:0}));
 assert.throws(()=>go(0,'flip',{target:1,seq:0}));
 go(1,'pause');
 assert.throws(()=>go(0,'flip',{target:1}));
 go(0,'resume');
 const known={};
 for(let k=0;k<40&&read(0).phase==='play';k++){
  const s=read(0).state;
  s.deck.forEach((v,i)=>{if(v!==null)known[i]=v});
  const left=s.deck.map((_,i)=>i).filter(i=>!s.matched.includes(i));
  const pair=left.find(i=>left.some(j=>j!==i&&known[i]!=null&&known[i]===known[j]));
  let target=pair;
  if(s.open.length===1)target=left.find(i=>i!==s.open[0]&&known[i]===known[s.open[0]]);
  if(target==null)target=left.find(i=>known[i]==null);
  go(s.turn,'flip',{target});
 }
 assert.equal(read(0).phase,'over');assert.equal(read(1).state.matched.length,12);
 go(0,'rematch');assert.equal(read(0).level,0);
});
test('spot collaborators share hints, results, pause, timeout',()=>{
 const {read,go}=room('spot',4);
 go(0,'clue');const t=read(1).state.mark;
 go(1,'find',{target:t});assert.equal(read(0).state.mark,-1);
 assert.throws(()=>go(0,'find',{target:t}));
 for(const v of read(0).state.targets)if(v!==t)go(0,'find',{target:v});
 assert.deepEqual(read(0).winners,['u0','u1']);
 const m=room('mafia',4);m.go(0,'pause');m.advance(1800001);
 assert.equal(m.read(1).reason,'timeout');assert.deepEqual(m.read(0).winners,[]);
});
test('mafia team disclosure, closed ballots, night chat, doctor saves and private police reports',()=>{
 const {read,go}=room('mafia',3,8);
 const actors=Array.from({length:8},(_,i)=>i);
 const roles=actors.map(i=>read(i).state.seats[i].role);
 for(const i of actors){
  const s=read(i).state;
  assert.equal(s.picks,undefined);assert.equal(s.seats.filter(u=>u.role).length,roles[i]==='mafia'?2:1);
  go(i,'vote',{target:(i+1)%8});
  if(i<7)assert.throws(()=>go(i,'vote',{target:(i+1)%8}));
 }
 assert.equal(read(0).state.stage,'night');
 assert.throws(()=>go(0,'say',{text:'blocked'}));
 const mafia=roles.indexOf('mafia'),civilian=roles.indexOf('citizen');
 assert.throws(()=>go(mafia,'vote',{target:mafia}));
 for(const i of actors)go(i,'vote',{target:roles[i]==='citizen'?-1:roles[i]==='police'?mafia:civilian});
 for(const i of actors){
  const s=read(i).state;assert(s.seats.every(p=>p.alive));
  assert.equal(s.reports.length,roles[i]==='police'?1:0);
  if(s.reports.length)assert(s.reports[0].mafia);
 }
 for(const i of actors)go(i,'vote',{target:i===mafia?civilian:mafia});
 assert(!read(0).state.seats[mafia].alive);
 assert.throws(()=>go(mafia,'say',{text:'blocked'}));
 go(1,'leave');assert.equal(read(0).reason,'left');assert.equal(read(1),null);
});
test('mafia resolves for one through eight players, every difficulty and bot-only last rounds',()=>{
 for(let l=0;l<5;l++)for(let n=1;n<=8;n++)for(let round=0;round<5;round++){
  const s=P.create('mafia',l,people.slice(0,n).map(v=>v.name),rand);
  assert.equal(s.seats.length,Math.max(5+l,n));
  while(!s.outcome){
   assert(s.steps<240);
   const i=s.seats.findIndex((p,i)=>i<n&&P.project(s,i).options.length);
   assert(i>=0);
   const choices=P.project(s,i).options;
   assert(P.move(s,i,'vote',choices[rand(choices.length)],rand));
  }
  assert(['mafia','town','draw'].includes(s.outcome));
 }
});
test('slow preference writes preserve only newest queued settings and never replay game actions',async()=>{
 const src=require('node:fs').readFileSync(path.join(base,'public/fix67/mini/channel.js'));
 const {createDuelChannel}=await import('data:text/javascript;base64,'+src.toString('base64'));
 const seen=[],idle=[];
 let release;
 const gate=new Promise(resolve=>{release=resolve});
 const c=createDuelChannel(async cmd=>{
  seen.push(cmd.prefs.theme);
  await gate;
  return {travel:{prefs:cmd.prefs}};
 });
 c.subscribe(s=>{if(!s.pending&&s.data)idle.push(s.data.travel.prefs.theme)});
 const select=theme=>c.send({op:'travel',action:'prefs',prefs:{theme}});
 const promises=[select('night'),select('cozy'),select('wave')];
 assert.equal(await c.send({op:'move',index:42}),false);
 assert.deepEqual(seen,['night']);
 release();
 assert.deepEqual(await Promise.all(promises),[true,true,true]);
 assert.deepEqual(seen,['night','wave']);
 assert.deepEqual(idle,['wave']);
 assert.equal(c.data.travel.prefs.theme,'wave');c.dispose();
});
