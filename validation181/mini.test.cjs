'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const R=require('../validation165/changed/public/fix67/mini/rules.js');
const {createGomoku}=require('../validation165/changed/public/fix67/mini/rooms.js');
const black=indices=>{const b=new Uint8Array(225);for(const i of indices)b[i]=1;return b;};
test('15 × 15 crossings, all four axes and no wrap around',()=>{
 for(const step of [1,15,16,-14]){
  const b=black([-2,-1,1,2].map(k=>112+k*step));
  assert.deepEqual(R.judge(b,112,1,'renju').line,[-2,-1,0,1,2].map(k=>112+k*step));
  assert.equal(b[112],0);
 }
 assert(!R.judge(black([12,13,14,15]),16,1).line);
 for(const i of [-1,225,1.2,'3',null])assert(R.judge(black([]),i,1).error);
});
test('Renju opening-side restrictions, free overline, legal edges and false threes',()=>{
 for(const [indices,msg] of [[[111,113,97,127],'삼삼'],[[110,111,113,82,97,127],'사사'],[[109,110,111,113,114],'장목']]){
  const b=black(indices);
  assert.match(R.judge(b,112,1,'renju').error,new RegExp(msg));
  assert(!R.judge(b,112,1,'free').error);
  if(msg==='장목')assert.equal(R.judge(b,112,1,'free').line.length,6);
  assert(!R.judge(b.map(x=>x*2),112,2,'renju').error);
 }
 assert(!R.judge(black([110,111,113]),112,1,'renju').error);
 const b=black([111,113,97,127]);b[110]=2;b[114]=2;
 assert(!R.judge(b,112,1,'renju').error);
 assert(!R.judge(black([15,45,31,32]),30,1,'renju').error);
});
for(const [level,label] of ['easy','normal','hard'].entries())test('AI '+label+' responds, blocks and wins',()=>{
 for(const rule of ['free','renju']){
  const n=R.reply([112],level,rule);
  assert(Number.isInteger(n)&&n!==112&&!R.outcome([112],n,rule).error);
  assert([109,114].includes(R.reply([110,30,111,12,112,7,113],level,rule)));
  assert([109,114].includes(R.reply([7,110,30,111,12,112,55,113,87],level,rule)));
 }
});
for(let level=0;level<5;level++)test('Sudoku level '+level+' has a unique answer on each of 20 seeds',()=>{
 for(let k=0;k<20;k++){
  const s=R.puzzle(level,'qa:'+k),v=R.solve(s.given);
  assert.equal(s.given.length,81);
  assert.equal(v.count,1);assert.deepEqual(s.answer,v.solution);
  assert(s.given.filter(Boolean).length<=[48,40,34,30,28][level]);
  s.idx=s.given.findIndex(Boolean);assert(!R.playNumber(s,1));
  while(!s.done){
   const h=R.hint(s);assert(h&&h.why&&!h.error);
   s.idx=h.i;assert(R.playNumber(s,s.answer[s.idx],{hint:true}));
  }
  assert.deepEqual(s.values,s.answer);assert(s.done);
 }
});
test('Deterministic daily puzzle, candidates, duplicate, undo, pause, mistake, correction and autosave data',()=>{
 const s=R.puzzle(2,'seoul:2030-05-21');assert.deepEqual(s,R.puzzle(2,s.seed));
 const i=s.idx,j=R.peers[i].find(j=>!s.values[j]),n=s.answer[i];
 s.pencil=true;s.idx=j;R.playNumber(s,n);assert(s.notes[j]);s.pencil=false;
 s.idx=i;R.playNumber(s,n);assert(!s.notes[j]);R.undo(s);assert(s.notes[j]);
 const duplicate=R.peers[i].map(j=>s.values[j]).find(Boolean);
 R.playNumber(s,duplicate);assert(R.duplicates(s,i)&&R.hint(s).error&&s.errors===1);
 R.playNumber(s,0);assert(!R.hint(s).error);
 s.paused=true;assert(!R.playNumber(s,n));s.paused=false;
 assert.deepEqual(JSON.parse(JSON.stringify(s)),s);
});
test('Room server owns invitation, expiry, turns, forbidden moves, win, chat isolation, rematch and resignation',()=>{
 let id=0,t=10;
 const M=createGomoku({makeId:()=>String(++id),makeCode:()=>'817329',rules:R,now:()=>t});
 const players=['A','B','C'].map(id=>({id,name:id}));
 const [a,b,c]=players;
 const view=u=>M.view(u,players).room;
 const send=(u,op,p={})=>M.command(u,players,{room:view(u)?.id,op,...p});
 send(a,'create',{rule:'renju'});assert.equal(view(a).code,'817329');assert.equal(view(c),null);
 send(b,'join',{code:'817329'});assert.throws(()=>send(a,'accept'));send(b,'decline');
 assert.equal(view(a).reason,'declined');
 send(a,'invite',{to:'B',rule:'renju'});send(b,'accept');
 const move=(u,cell,ply=view(u).moves.length)=>send(u,'move',{cell,ply});
 assert.throws(()=>move(b,1));assert.throws(()=>move(a,-1));assert.throws(()=>move(a,0,1));
 [111,0,113,3,97,5,127,7].forEach((n,i)=>move(i%2?b:a,n));
 assert.throws(()=>move(a,112),/삼삼/);assert.throws(()=>move(a,111));
 send(a,'say',{text:'좋은 대국이에요',nonce:'abcdefgh'});assert.equal(view(b).messages.length,1);assert.equal(view(c),null);
 send(b,'resign');assert.equal(view(a).winner,1);
 send(b,'invite',{to:'A'});send(a,'accept');
 [0,15,1,16,2,17,3,18,4].forEach((n,i)=>move(i%2?a:b,n));
 assert.deepEqual(view(b).line,[0,1,2,3,4]);assert.equal(view(a).winner,1);
 assert.throws(()=>move(a,21));send(a,'invite',{to:'B'});t+=121000;M.sweep();assert.equal(view(a).reason,'expired');
});
