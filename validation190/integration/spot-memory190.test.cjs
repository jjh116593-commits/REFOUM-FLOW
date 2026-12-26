'use strict';
const {test}=require('node:test'), assert=require('node:assert/strict');
const P=require('../public/fix67/mini/party-rules.js');
function random(seed){
 let x=seed;
 return n=>{x=(Math.imul(x,1664525)+1013904223)>>>0;return Math.floor(n*x/4294967296);};
}
test('Every contour has its own coordinates including touch allowance',()=>{
 assert.equal(P.spots.length,20);
 for(const [scene,zones] of P.spots.entries()){
  assert.equal(zones.length,18);
  zones.forEach(([x,y,r],j)=>{
   assert.equal(P.locate(scene,x,y),j);
   for(const [a,b,k] of zones.slice(j+1))assert.ok(Math.hypot(x-a,y-b)>r+k+8);
   for(const angle of [0,1,2,3,4,5]){
    assert.equal(P.locate(scene,x+Math.cos(angle)*(r+3.5),y+Math.sin(angle)*(r+3.5)),j);
   }
   assert.equal(P.locate(scene,x+r+4.01,y),-1);
  });
 }
});
test('1,800 generated boards cover all levels, both layers and the intended number of answers',()=>{
 const scenes=new Set();
 for(let lv=0;lv<9;lv++)for(let k=0;k<200;k++){
  const rng=random(k*19+lv),s=P.create('spot',lv,['A','B'],rng);
  scenes.add(s.scene);
  assert.equal(s.variants.length,18);
  assert.equal(new Set(s.targets).size,3+lv);
  assert(s.targets.some(t=>t<9)&&s.targets.some(t=>t>=9));
  assert(P.move(s,0,'clue',-1,rng));
  assert(!P.move(s,1,'clue',-1,rng));
  const first=s.mark;
  const points=[first,...s.targets.filter(t=>t!==first)];
  for(const [j,t] of points.entries()){
   const [x,y]=P.spots[s.scene][t];
   assert(P.move(s,j%2,'find',{x,y},rng));
   assert(!P.move(s,(j+1)%2,'find',{x,y},rng));
   assert.equal(s.mark,-1);
   assert.equal(s.found.length,j+1);
  }
  assert.deepEqual(s.winners,[0,1]);
  assert.equal(s.miss,0);assert.equal(s.points[0]+s.points[1],3+lv);
  assert(!P.move(s,0,'clue',-1,rng));
 }
 assert.equal(scenes.size,20);
});
test('Out-of-board requests do not alter the state. A hit on blank space is a miss.',()=>{
 const rng=random(10),s=P.create('spot',2,['A'],rng);
 const before=structuredClone(s);
 for(const t of [undefined,null,{},[],{x:0,y:-2},{x:481,y:100},{x:3,y:301},{x:'2',y:4},{x:NaN,y:0},-1,99]){
  assert(!P.move(s,0,'find',t,rng));
 }
 assert.deepEqual(s,before);
 assert(P.move(s,0,'find',{x:4,y:4},rng));
 assert.equal(s.miss,1);assert.deepEqual(s.wrong,{x:4,y:4});
 assert.deepEqual(s.points,[0]);
 assert(P.move(s,0,'clue',-1,rng));
 assert.equal(s.wrong,-1);
});
test('189 saved positions, including a marked location and previous miss, remain playable',()=>{
 const rng=random(188),s={kind:'spot',level:0,count:1,points:[1],outcome:'',winners:[],steps:3,targets:[7,12,15],found:[7],palette:[9,2,1,5,3,0],scene:2,tips:2,mark:12,wrong:9,miss:1};
 for(const t of [12,15]){
  const [x,y]=P.spots[s.scene][t];
  assert(P.move(s,0,'find',{x,y},rng));
 }
 assert.deepEqual(s.winners,[0]);assert.equal(s.points[0],3);assert.equal(s.miss,1);assert.equal(s.tips,2);
});
test('An unmatched pair expires on both clients, including across pause and reload',()=>{
 const rng=random(29);
 for(let lv=0;lv<5;lv++){
  const s=P.create('memory',lv,['A','B'],rng);
  const j=s.deck.findIndex(k=>k!==s.deck[0]);
  assert(P.move(s,0,'flip',0,rng));assert(!P.move(s,0,'flip',0,rng));
  assert(P.move(s,0,'flip',j,rng));assert.equal(s.turn,1);
  const before=s.hideAt;
  assert(before>Date.now());
  for(const player of [0,1])assert.equal(P.project(s,player).deck.filter(n=>n!=null).length,2);
  const loaded=JSON.parse(JSON.stringify(s));loaded.hideAt=Date.now()-1;
  for(const player of [0,1]){
   const m=P.project(loaded,player);
   assert.deepEqual(m.open,[]);assert(m.deck.every(v=>v===null));
  }
  assert(!P.move(loaded,0,'flip',0,rng));
  assert(P.move(loaded,1,'flip',0,rng));
  assert(P.move(loaded,1,'flip',loaded.deck.lastIndexOf(loaded.deck[0]),rng));
  assert.equal(loaded.turn,1);assert.deepEqual(loaded.points,[0,1]);assert.equal(loaded.tries,2);
 }
});
test('A solo user can ask without a name and each available bot answers at most once each day',()=>{
 const s=P.create('mafia',0,['A'],random(5));
 const say=()=>P.speak(s,0,{channel:'day',round:1,text:'누가 의심돼요?'});
 const from=new Set();
 for(let j=1;j<s.seats.length;j++){assert(say());from.add(s.talk.at(-1).from);}
 assert.equal(from.size,s.seats.length-1);assert(!from.has(0));assert(say());assert.equal(s.talk.at(-1).from,0);
});

test('Only spot supports ranks above 5 and room settings must name a real scene',()=>{
 const {createArcade}=require('../server/arcade.cjs');
 const svc=createArcade(),people=[{id:'a',name:'테스트'}];
 const create=(kind,level,scene)=>svc.command(people[0],people,{action:'create',kind,level,scene});
 for(const scene of [null,20,21,4.5,-2,'5'])assert.throws(()=>create('spot',4,scene),{status:400});
 for(const level of [9,10,4.5,-1,'8'])assert.throws(()=>create('spot',level,0),{status:400});
 for(const kind of ['memory','mafia'])assert.throws(()=>create(kind,5),{status:400});
 create('spot',8,19);
 const room=svc.view(people[0],people).room;
 assert.equal(room.level,8);
 assert.equal(room.scene,19);
});
test('All 180 scene / difficulty combinations are replayable and advanced ranks favor fine details',()=>{
 const rand=random(192);
 for(let scene=0;scene<20;scene++)for(let level=0;level<9;level++){
  const arrangements=new Set();
  for(let attempt=0;attempt<24;attempt++){
   const s=P.create('spot',level,['1'],rand,scene);
   assert.equal(s.scene,scene);
   assert.equal(s.targets.length,level+3);
   assert.equal(new Set(s.targets).size,s.targets.length);
   assert.equal(s.tips,Math.max(1,3-Math.floor(level/2)));
   arrangements.add([...s.targets].sort((a,b)=>a-b).join('/'));
   if(scene>=4){
    const fine=s.targets.filter(i=>i%9>=6).length;
    if(level<3)assert.equal(fine,0);
    if(level>5)assert(fine>=4);
   }
   if(attempt===0){
    const saved=JSON.parse(JSON.stringify(s));
    for(const t of saved.targets){
     const [x,y]=P.spots[scene][t];
     assert(P.move(saved,0,'find',{x,y},rand));
    }
    assert.equal(saved.outcome,'done');
    assert.deepEqual(saved.winners,[0]);
   }
  }
  assert(arrangements.size>1);
 }
});
