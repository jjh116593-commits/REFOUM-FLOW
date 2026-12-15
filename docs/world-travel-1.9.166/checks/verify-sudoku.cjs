'use strict';
// Run with Node 24 and pass the path to the candidate rules.js.
// Independent solution check via exact cover. Each choice covers one cell,
// one row/value pair, one column/value pair and one box/value pair.
const assert=require('node:assert/strict');
const path=require('node:path');
const game=require(path.resolve(process.argv[2]));
const range=n=>Array.from({length:n},(_,i)=>i);
const choices=range(729).map(x=>{
  const cell=Math.floor(x/9),digit=x%9;
  const row=Math.floor(cell/9),col=cell%9,box=3*Math.floor(row/3)+Math.floor(col/3);
  return [cell,81+9*row+digit,162+9*col+digit,243+9*box+digit];
});
function exactCover(given){
  const columns=new Map(range(324).map(i=>[i,new Set()]));
  for(let i=0;i<729;i++){
    const clue=given[Math.floor(i/9)];
    if(clue && clue!==i%9+1)continue;
    for(const c of choices[i])columns.get(c).add(i);
  }
  const grid=Array(81).fill(0),solutions=[];
  function walk(){
    if(columns.size===0){solutions.push(grid.slice());return;}
    let best=null;
    for(const set of columns.values()){
      if(!best||best.size>set.size)best=set;
      if(best.size<=1)break;
    }
    for(const id of Array.from(best)){
      const saved=[];
      for(const c of choices[id]){
        const rows=columns.get(c);
        columns.delete(c);
        saved.push([c,rows]);
        for(const row of rows)for(const col of choices[row])columns.get(col)?.delete(row);
      }
      grid[Math.floor(id/9)]=id%9+1;
      walk();
      if(solutions.length>1)return;
      for(const [c,rows] of saved.reverse()){
        for(const row of rows)for(const col of choices[row])columns.get(col)?.add(row);
        columns.set(c,rows);
      }
    }
  }
  walk();
  return solutions;
}
assert.equal(exactCover(Array(81).fill(0)).length,2);
assert.equal(exactCover(Array(81).fill(1)).length,0);
let steps=0;
const distinct=new Set();
function check(level,seed){
  const p=game.puzzle(level,seed);
  assert.equal(p.level,level);
  const solutions=exactCover(p.given);
  assert.equal(solutions.length,1,seed);
  assert.deepEqual(solutions[0],p.answer,seed);
  distinct.add(p.given.join(''));
  const count=p.given.filter(Boolean).length;
  for(let i=count;i<81;i++){
    const h=game.hint(p);
    assert.ok(h&&h.why&&!h.error&&!p.values[h.i],seed);
    assert.ok(h.why.includes(String(solutions[0][h.i])));
    p.idx=h.i;
    assert.equal(game.playNumber(p,solutions[0][h.i],{hint:true}),true);
    steps++;
  }
  assert.ok(p.done,seed);
  return count;
}
for(let level=0;level<5;level++){
  const counts=range(100).map(i=>check(level,'verify-165-'+level+'-'+i));
  console.log('PASS level',level,'100 unique solutions, clue range',Math.min(...counts),Math.max(...counts));
}
for(let day=0;day<365;day++){
  const seed='seoul:'+new Date(Date.UTC(2026,0,1+day)).toISOString().slice(0,10);
  check(2,seed);
  assert.deepEqual(game.puzzle(2,seed),game.puzzle(2,seed));
}
console.log('PASS all 365 daily puzzles in 2026, Seoul dates. Unique puzzle layouts',distinct.size,'verified hint steps',steps);
