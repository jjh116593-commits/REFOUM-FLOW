// One set of game rules for the board, the dedicated worker and the hospital server.
(function(root){
'use strict';
const N=15,SIZE=N*N,axes=[[1,0],[0,1],[1,1],[1,-1]];
const slot=(x,y)=>x<0||x>=N||y<0||y>=N?-1:y*N+x;
const near=(i,x,y,d)=>slot(i%N+x*d,Math.floor(i/N)+y*d);
function position(moves){
 const board=new Uint8Array(SIZE);
 moves.forEach((p,k)=>{board[p]=k%2+1;});
 return board;
}
function run(board,i,x,y){
 const side=board[i],a=[i];
 for(const s of [-1,1]){
  for(let j=1;j<N;j++){
   const p=near(i,x,y,j*s);
   if(p<0||board[p]!==side)break;
   if(s<0)a.unshift(p);else a.push(p);
  }
 }
 return a;
}
// Evaluate black restrictions in order. Count distinct groups of stones, not open endpoints.
// A real three must be extendible to a straight four by a legal non-winning move.
function judge(board,i,side,rule='free',cache=new Map()){
 if(!Number.isInteger(i)||i<0||i>=SIZE||board[i])return {error:'빈 교차점을 선택해 주세요.'};
 board[i]=side;
 try{
  const lines=axes.map(([x,y])=>run(board,i,x,y));
  const strict=rule==='renju'&&side===1;
  const line=lines.find(a=>strict?a.length===5:a.length>=5);
  if(line)return {line};
  if(!strict)return {};
  if(lines.some(a=>a.length>5))return {error:'장목 금수'};
  const key=i+':'+board.join('');
  if(cache.has(key))return cache.get(key);
  const record=result=>{cache.set(key,result);return result;};
  const fours=new Set(),threes=new Map();
  for(const [x,y] of axes){
   const at=d=>near(i,x,y,d);
   const empty=p=>p>=0&&board[p]===0;
   for(let offset=-4;offset<=0;offset++){
    const cells=Array.from({length:5},(_,k)=>at(offset+k));
    if(cells.some(p=>p<0||board[p]===2))continue;
    const group=cells.filter(p=>board[p]===1);
    if(group.length===4&&board[at(offset-1)]!==1&&board[at(offset+5)]!==1){
     fours.add(group.join(','));
     if(fours.size>1)return record({error:'사사 금수'});
    }
   }
   for(let offset=-3;offset<=0;offset++){
    if(!empty(at(offset-1))||!empty(at(offset+4))||board[at(offset-2)]===1||board[at(offset+5)]===1)continue;
    const seq=Array.from({length:4},(_,k)=>at(offset+k));
    const stones=seq.filter(p=>board[p]===1);
    const hole=seq.find(empty);
    if(stones.length!==3||hole===undefined)continue;
    const id=stones.join(',');
    if(!threes.has(id))threes.set(id,[]);
    threes.get(id).push(hole);
   }
  }
  if(threes.size>1){
   let legal=0;
   for(const choices of threes.values()){
    if(choices.some(p=>{const r=judge(board,p,1,'renju',cache);return !r.error&&!r.line;}))legal++;
    if(legal>1)return record({error:'삼삼 금수'});
   }
  }
  return record({});
 }finally{board[i]=0;}
}
function outcome(moves,cell,rule){
 const result=judge(position(moves),cell,moves.length%2+1,rule);
 if(!result.error&&!result.line&&moves.length===SIZE-1)result.draw=true;
 return result;
}

function tactics(board,i,side){
 let best=0;
 for(const [x,y] of axes){
  let count=1,open=0;
  for(const sign of [-1,1]){
   for(let d=1;d<=5;d++){
    const p=near(i,x,y,sign*d);
    if(p<0||board[p]!==side){if(p>=0&&!board[p])open++;break;}
    count++;
   }
  }
  if(count>=5)return 1e8;
  if(open)best+=[0,2,20,240,4600][count]*(open===2?6:1);
  for(let t=-4;t<=0;t++){
   let score=1;
   for(let step=t;step<t+5;step++){
    if(step===0)continue;
    const p=near(i,x,y,step);
    if(p<0||board[p]===3-side){score=0;break;}
    if(board[p]===side)score++;
   }
   best+=[0,0,8,70,1300,0][score];
  }
 }
 return best;
}

function candidates(board,side,rule){
 const possible=new Set();
 board.forEach((stone,p)=>{
  if(!stone)return;
  for(const [x,y] of axes)for(const step of [-2,-1,1,2]){
   const q=near(p,x,y,step);
   if(q>=0&&!board[q])possible.add(q);
  }
 });
 if(!possible.size)possible.add(112);
 const picks=[];
 for(const cell of possible){
  const a=judge(board,cell,side,rule);
  if(a.error)continue;
  const offense=a.line?1e9:tactics(board,cell,side);
  const other=judge(board,cell,3-side,rule);
  const defense=other.error?0:other.line?5e8:tactics(board,cell,3-side);
  const rank=offense+defense*.93-Math.hypot(cell%N-7,Math.floor(cell/N)-7);
  picks.push({cell,rank,offense,defense});
 }
 return picks.sort((a,b)=>b.rank-a.rank);
}
function reply(moves,level,rule){
 const board=position(moves),side=moves.length%2+1;
 const list=candidates(board,side,rule);
 if(!list.length)return board.findIndex((x,i)=>!x&&!judge(board,i,side,rule).error);
 if(list[0].offense>=1e9||list[0].defense>=5e8)return list[0].cell;
 if(level===0)return list[Math.floor(Math.random()*Math.min(6,list.length))].cell;
 if(level!==2)return list[0].cell;
 // Compare the strongest counterattack at each of the best continuations.
 let high=-Infinity,move=list[0].cell;
 for(const step of list.slice(0,10)){
  board[step.cell]=side;
  const replies=candidates(board,3-side,rule);
  let danger=0;
  for(const counter of replies.slice(0,6)){
   if(counter.offense>=1e9){danger=1e9;break;}
   board[counter.cell]=3-side;
   let next=0;
   for(const p of list.slice(0,15)){
    if(board[p.cell])continue;
    const outcome=judge(board,p.cell,side,rule);
    if(!outcome.error)next=Math.max(next,outcome.line?1e8:tactics(board,p.cell,side));
   }
   board[counter.cell]=0;
   danger=Math.max(danger,counter.offense-.7*next);
  }
  board[step.cell]=0;
  if(step.rank-danger>high){move=step.cell;high=step.rank-danger;}
 }
 return move;
}

// Standard Sudoku. The solver uses row, column and box masks and stops at a second solution.
const row=i=>Math.floor(i/9),col=i=>i%9,box=i=>3*Math.floor(i/27)+Math.floor(col(i)/3);
const tiles=Array.from({length:81},(_,i)=>i);
const units=[row,col,box].flatMap(f=>Array.from({length:9},(_,k)=>tiles.filter(i=>f(i)===k)));
const peers=tiles.map(i=>tiles.filter(j=>j!==i&&(row(i)===row(j)||col(i)===col(j)||box(i)===box(j))));
const digits=[1,2,3,4,5,6,7,8,9];
function solve(grid,limit=2){
 const mask=new Uint16Array(27),cells=grid.slice();
 let count=0,solution=null;
 if(grid.length!==81)return {count,solution};
 for(let i=0;i<81;i++){
  const value=grid[i];if(value===0)continue;
  if(!Number.isInteger(value)||value<1||value>9)return {count,solution};
  const bit=1<<value,a=row(i),b=9+col(i),c=18+box(i);
  if((mask[a]|mask[b]|mask[c])&bit)return {count,solution};
  mask[a]|=bit;mask[b]|=bit;mask[c]|=bit;
 }
 function walk(){
  let best=10,spot=-1,bits=0;
  for(let i=0;i<81;i++)if(!cells[i]){
   const set=1022&~(mask[row(i)]|mask[9+col(i)]|mask[18+box(i)]);
   if(!set)return;
   let n=0;for(let k=set;k;k&=k-1)n++;
   if(n<best){best=n;spot=i;bits=set;if(n===1)break;}
  }
  if(spot<0){if(!solution)solution=cells.slice();count++;return;}
  const a=row(spot),b=9+col(spot),c=18+box(spot);
  while(bits&&count<limit){
   const bit=bits&-bits;bits^=bit;
   cells[spot]=31-Math.clz32(bit);
   mask[a]|=bit;mask[b]|=bit;mask[c]|=bit;
   walk();
   mask[a]^=bit;mask[b]^=bit;mask[c]^=bit;cells[spot]=0;
  }
 }
 walk();return {count,solution};
}
// Score the reasoning needed by the same two single-candidate techniques
// used for hints. A stalled board needs a more advanced deduction.
function reasoning(given,answer){
 const p={values:given.slice(),answer,idx:0};
 let tier=0;
 while(p.values.includes(0)){
  const step=hint(p,true);
  if(!step)return 2;
  if(step.hiddenSingle)tier=1;
  p.values[step.i]=answer[step.i];
 }
 return tier;
}
function puzzle(level,seed,original){
 let state=2166136261;
 for(const k of String(seed))state=Math.imul(state^k.charCodeAt(0),16777619);
 const random=()=>{state=(Math.imul(state,1664525)+1013904223)>>>0;return state/4294967296;};
 function mix(items){
  const xs=items.slice();
  for(let i=xs.length-1;i;i--){const j=Math.floor(random()*(i+1));[xs[i],xs[j]]=[xs[j],xs[i]];}
  return xs;
 }
 const perm=()=>mix([0,1,2]).flatMap(base=>mix([0,1,2]).map(k=>base*3+k));
 const rs=perm(),cs=perm(),ds=mix(digits);
 let answer=tiles.map(i=>ds[(rs[row(i)]*3+Math.floor(rs[row(i)]/3)+cs[col(i)])%9]);
 const target=[48,40,34,29,25][level];
 if(!target)throw Error('난이도를 확인하세요.');
 // Restarts reuse the exact givens, including boards from older generators.
 let given=original?.slice()||answer.slice(),best=Infinity;
 for(let j=0;!original&&j<8&&best>target;j++){
  const board=answer.slice();let left=81;
  for(const i of mix(tiles)){
   board[i]=0;
   if(solve(board).count!==1)board[i]=answer[i];
   else if(--left===target)break;
  }
  const gap=level<3?0:Math.abs(level-2-reasoning(board,answer));
  const rank=left+gap*10;
  if(rank<best){given=board;best=rank;}
 }
 const result=solve(given);
 if(result.count!==1)throw Error('유일한 해를 찾지 못했습니다.');
 return {level,seed,given,answer:result.solution,values:given.slice(),notes:Array(81).fill(0),
  undo:[],idx:given[40]?given.indexOf(0):40,errors:0,hints:0,elapsed:0,pencil:false,paused:false,done:false};
}
function duplicates(p,i){
 return !!p.values[i]&&peers[i].some(j=>p.values[i]===p.values[j]);
}
function canNote(p,n){
 // Old saves may contain a conflicting pencil mark. Always allow its removal.
 return !!(p.notes[p.idx]&(1<<n))||!peers[p.idx].some(j=>p.values[j]===n);
}
const totalErrors=p=>p.errors+(p.uncheckedErrors||0);
function playNumber(p,n,options={}){
 const i=p.idx;
 if(p.done||p.paused||!Number.isInteger(i)||i<0||i>=81||p.given[i]||!Number.isInteger(n)||n<0||n>9)return false;
 const note=p.pencil&&n>0&&!options.hint;
 if(note?(p.values[i]||!canNote(p,n)):p.values[i]===n&&(n||!p.notes[i]))return false;
 p.undo.push({i,value:p.values[i],notes:p.notes.slice()});
 if(note)p.notes[i]^=1<<n;
 else{
  p.values[i]=n;p.notes[i]=0;
  if(n){
   if(options.hint&&!options.hintCounted)p.hints++;
   if(n!==p.answer[i]){
    if(options.check===false)p.uncheckedErrors=(p.uncheckedErrors||0)+1;
    else p.errors++;
   }
   for(const j of peers[i])p.notes[j]&=~(1<<n);
  }
 }
 p.done=p.values.every((x,k)=>x===p.answer[k]);
 return true;
}
function showHint(p,reply){
 if(!reply||p.done||p.paused)return null;
 if(!reply.error)p.hints++;
 p.idx=reply.i;
 return {...reply,step:1};
}
function undo(p){
 if(p.done||p.paused)return;
 const last=p.undo.pop();if(!last)return;
 p.idx=last.i;p.values[p.idx]=last.value;p.notes=last.notes;
}
function hint(p,singlesOnly=false){
 const bad=tiles.find(i=>p.values[i]&&p.values[i]!==p.answer[i]);
 if(bad!==undefined)return {i:bad,error:true,why:'잘못 입력한 수가 있어요. 표시된 수를 지우거나 고친 뒤 다시 눌러 주세요.'};
 const options=tiles.map(i=>p.values[i]?[]:digits.filter(n=>!peers[i].some(j=>p.values[j]===n)));
 const order=[p.idx,...tiles.filter(i=>i!==p.idx)].filter(i=>!p.values[i]);
 for(const i of order)if(options[i].length===1)return {i,why:'가로줄, 세로줄과 3×3 영역의 숫자를 제외하면 '+p.answer[i]+'만 남아요.'};
 for(const i of order){
  const n=p.answer[i];
  for(const [u,name] of [[row(i),'가로줄'],[9+col(i),'세로줄'],[18+box(i),'3×3 영역']]){
   if(units[u].filter(k=>options[k].includes(n)).length===1)return {i,hiddenSingle:true,why:'이 '+name+'에서 '+n+'을 넣을 수 있는 빈칸은 여기뿐이에요.'};
  }
 }
 if(singlesOnly)return null;
 const i=order.sort((a,b)=>options[a].length-options[b].length)[0];
 if(i===undefined)return null;
 // Construct the contradiction on the worker, never on the business UI thread.
 const rejects=options[i].filter(n=>n!==p.answer[i]&&!solve(p.values.map((v,k)=>k===i?n:v),1).count);
 return {i,why:'후보 '+options[i].join('·')+' 중 '+rejects.join('·')+'로 가정하면 끝까지 채울 방법이 없어요. 남는 수는 '+p.answer[i]+'입니다.'};
}
const api={N,SIZE,position,judge,outcome,reply,row,col,box,tiles,peers,digits,solve,puzzle,duplicates,canNote,totalErrors,playNumber,undo,hint,showHint};
if(typeof module==='object'&&module.exports)module.exports=api;
else root.RFGameRules=api;
})(globalThis);
