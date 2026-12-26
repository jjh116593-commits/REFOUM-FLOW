// Pure, bounded and deterministic. The browser and the staff match referee share this file.
(function(root){
'use strict';
function random(seed){
 let h=2166136261;
 for(const ch of String(seed))h=Math.imul(h^ch.charCodeAt(0),16777619);
 return n=>{h=(Math.imul(h,1664525)+1013904223)>>>0;return Math.floor(h*n/4294967296);};
}
function mix(xs,rnd){
 for(let i=xs.length-1;i;i--){const k=rnd(i+1);[xs[i],xs[k]]=[xs[k],xs[i]];}
 return xs;
}
const hex=k=>[k%9*100+(Math.floor(k/9)%2?100:50),51+Math.floor(k/9)*86.60254];
function near(k){
 const d=Math.floor(k/9)%2?1:-1;
 return [k-1,k+1,k-9,k+9,k-9+d,k+9+d].filter(j=>j>=0&&hex(j)[0]<=850&&Math.abs(hex(k)[0]-hex(j)[0])<=100);
}
function trace(s,angle){
 let x=450,y=1082,vx=Math.sin(angle),vy=-Math.cos(angle);
 const pts=[[x+132*vx,y+132*vy]];
 for(let bounce=0;bounce<8;bounce++){
  const side=vx>0?(850-x)/vx:vx<0?(50-x)/vx:1e9,top=(51-y)/vy;
  let end=Math.min(side,top),hit=-1;
  for(const key in s.board){
   const k=Number(key),[a,b]=hex(k),dx=a-x,dy=b-y,t=vx*dx+vy*dy,det=10000-dx*dx-dy*dy+t*t;
   if(t<=0||det<0)continue;
   const d=t-Math.sqrt(det);
   if(d>=0&&d<=end+.001){end=d;hit=k;}
  }
  x+=end*vx;y+=end*vy;pts.push([x,y]);
  if(hit<0&&end!==top){vx=-vx;continue;}
  let best=Infinity,spot=-1;
  for(const n of hit>=0?near(hit):Array.from({length:9},(_,k)=>k)){
   if(n in s.board)continue;
   const [a,b]=hex(n),dist=Math.hypot(a-x,b-y);
   if(dist<best){best=dist;spot=n;}
  }
  return {pts,spot};
 }
 return {pts,spot:-1};
}
const pattern=['332110044','23102443','122404332','14430022','0233.0011','02....11','.2......1'];
function makeBubbles(seed,stage=1,mode='stage'){
 const rnd=random(seed),colors=stage<6?3:stage<12?4:5;
 const palette=stage===12? [0,1,2,3,4]:mix([0,1,2,3,4],rnd).slice(0,colors);
 const board={};
 const rows=stage===12?7:4+Math.min(2,Math.floor((stage-1)/12))+rnd(2);
 for(let r=0;r<rows;r++){
  let c=palette[rnd(colors)];
  for(let j=0;j<9-r%2;j++){
   const k=r*9+j;
   if(stage===12){if(pattern[r][j]!=='.')board[k]=+pattern[r][j];continue;}
   if(r===rows-1&&rnd(4)===0)continue;
   if(!j||rnd(5)>1)c=palette[rnd(colors)];
   board[k]=c;
  }
 }
 const shots=mode==='race'?20:stage<=5?23:stage<=20?18:21;
 return {kind:'bubble',mode,seed,stage,board,shots,ammo:shots,score:0,turn:0,miss:0,combo:0,
  power:mode==='race'?0:1,current:stage===12?0:board[Number(Object.keys(board).at(-1))],next:stage===12?3:palette[rnd(colors)],outcome:''};
}
function group(board,keys,color){
 const out=new Set(keys);
 for(const k of out)for(const j of near(k))if(j in board&&(color==null||board[j]===color))out.add(j);
 return out;
}
function shoot(s,{angle,swap=false,power=''}){
 if(s.kind!=='bubble'||s.outcome||!Number.isFinite(angle)||Math.abs(angle)>1.13||typeof swap!=='boolean')return null;
 if(power&&(!s.power||!['bomb','wild','bolt'].includes(power)))return null;
 const {spot,pts}=trace(s,angle);
 if(spot<0)return null;
 const board=s.board,ord=s.turn,was=s.score,rand=random(s.seed+'#'+ord);
 let color=swap?s.next:s.current;
 if(power){s.power--;if(power==='wild'){
  // Count the chain through the landing slot. Two isolated singles can
  // become a triplet even if neither is the largest existing cluster.
  let size=0;
  const adjacent=new Set(near(spot).filter(n=>n in board).map(n=>board[n]));
  for(const candidate of adjacent){
   const count=group(board,[spot],candidate).size;
   if(count>size){size=count;color=candidate;}
  }
 }}
 board[spot]=color;
 const chain=group(board,[spot],color);
 let pop=chain.size>=3?[...chain]:[];
 if(power==='bomb')pop=[spot,...near(spot).filter(k=>k in board)];
 if(power==='bolt')pop=Object.keys(board).map(Number).filter(k=>Math.floor(k/9)===Math.floor(spot/9));
 if(pop.length){
  for(const k of pop)delete board[k];
  const roof=group(board,Object.keys(board).map(Number).filter(k=>k<9));
  const lost=Object.keys(board).length-roof.size;
  for(const k in board)if(!roof.has(+k))delete board[k];
  s.score+=pop.length*100+lost*150+Math.min(10,s.combo)*50;
  s.combo++;s.miss=0;
 }else{s.combo=0;s.miss++;}
 s.turn++;
 const endless=s.mode==='endless';
 if(!endless)s.ammo--;
 if(endless&&(s.miss>=3||!Object.keys(board).length)){
  // Keep the alternating rows aligned without dropping the right edge.
  const old=Object.entries(board);for(const [k] of old)delete board[k];
  for(const [k,v] of old)board[+k+18]=v;
  for(let j=0;j<17;j++)board[j]=rand(5);
  s.miss=0;
 }
 const colors=[...new Set(Object.values(board))];
 const reserve=swap?s.current:s.next;
 s.current=s.mode==='race'||colors.includes(reserve)?reserve:(colors[0]??0);
 s.next=s.mode==='race'?random('race:'+s.seed+':'+s.turn)(5):colors[rand(colors.length)]??0;
 if(!colors.length){s.outcome='won';if(s.mode==='race')s.score+=s.ammo*250;}
 else if(!s.ammo||Object.keys(board).some(j=>hex(+j)[1]+49>=796))s.outcome='lost';
 return {spot,pts,plus:s.score-was};
}
const sizes=[[6,6],[8,6],[8,10],[10,12],[12,14],[8,18]];
const shapes=['기본','하트','고양이','강아지','별','달','피라미드','나비','도넛'];
function mask(w,h,shape){
 let spots=[];
 for(let y=0;y<h;y++)for(let x=0;x<w;x++){
  const u=(2*x+1)/w-1,v=(2*y+1)/h-1,a=Math.abs(u),b=Math.abs(v),r=u*u+v*v;
  if([true,(v>-.65||a>.2)&&a+Math.max(0,v)*.85<1,
     (v>-.56||a>.4)&&(v<.55||a<.65),r<.8||(a>.56&&v>-.7&&v<.38),
     Math.sqrt(r)<.78+.26*Math.cos(5*Math.atan2(u,-v)),r<1&&((u-.52)**2+(v+.2)**2>.48),
     a<.3+.74*(v+1)/2,b<.33+.84*a&&!(b<.21&&a>.75),r<1.1&&r>.16][shape])spots.push(y*w+x);
 }
 if(spots.length%2)spots.pop();
 return spots;
}
function link(s,a,b,ignoreKinds=false){
 const {board,w,h}=s;
 if(!Number.isInteger(a)||!Number.isInteger(b)||a===b||board[a]==null||board[b]==null||!ignoreKinds&&board[a]!==board[b])return null;
 const x=a%w,y=Math.floor(a/w),u=b%w,v=Math.floor(b/w),A=[x,y],B=[u,v];
 // Padded border represents the single empty lane outside the rectangle.
 function free(i,j){return i<0||j<0||i>=w||j>=h||board[j*w+i]==null;}
 const straight=(i,j,k,l)=>{
  if(i!==k&&j!==l)return false;
  const dx=Math.sign(k-i),dy=Math.sign(l-j);
  while(i!==k||j!==l){
   i+=dx;j+=dy;
   if((i!==k||j!==l)&&!free(i,j))return false;
  }
  return true;
 };
 if(straight(x,y,u,v))return [A,B];
 for(const [i,j] of [[x,v],[u,y]])if(free(i,j)&&straight(x,y,i,j)&&straight(i,j,u,v))return [A,[i,j],B];
 let path=null,dist=Infinity;
 for(let i=-1;i<=w;i++){
  const d=Math.abs(i-x)+Math.abs(i-u)+Math.abs(v-y);
  if(d<dist&&free(i,y)&&free(i,v)&&straight(x,y,i,y)&&straight(i,y,i,v)&&straight(i,v,u,v)){dist=d;path=[A,[i,y],[i,v],B];}
 }
 for(let j=-1;j<=h;j++){
  const d=Math.abs(j-v)+Math.abs(j-y)+Math.abs(x-u);
  if(d<dist&&free(x,j)&&free(u,j)&&straight(x,y,x,j)&&straight(x,j,u,j)&&straight(u,j,u,v)){dist=d;path=[A,[x,j],[u,j],B];}
 }
 return path;
}
function hint(s){
 for(let a=0;a<s.board.length;a++)if(s.board[a]!=null)for(let b=a+1;b<s.board.length;b++){
  if(s.board[a]!==s.board[b])continue;
  const path=link(s,a,b);if(path)return {ids:[a,b],path};
 }
 return null;
}
// Start with occupied positions. Peel only legal pairs, then deal faces in that order.
// Two outermost occupied tiles on one edge always connect via the empty border.
function deal(s,kinds,seed){
 const rnd=random(seed),board=s.board,steps=[];
 const left=board.map((v,i)=>v!=null?i:-1).filter(i=>i>=0);
 mix(kinds,rnd);
 while(left.length){
  let a,b;
  for(let retry=0;retry<24;retry++){
   const i=rnd(left.length),j=rnd(left.length);
   if(i!==j&&link(s,left[i],left[j],true)){a=left[i];b=left[j];break;}
  }
  if(a==null){
   const top=left.filter((k,i)=>i===0||Math.floor(k/s.w)!==Math.floor(left[i-1]/s.w));
   [a,b]=top.length>=2?top:left;
  }
  board[a]=board[b]=null;steps.push([a,b]);
  left.splice(left.indexOf(b),1);left.splice(left.indexOf(a),1);
 }
 steps.forEach(([a,b],i)=>board[a]=board[b]=kinds[i]);
 return steps;
}
function makeLinks(seed,stage=1,mode='stage',level=2,shape=0,seconds=0){
 const [w,h]=sizes[level],spots=mask(w,h,shape),board=Array(w*h).fill(null);
 const s={kind:'links',mode,seed,stage,level,shape,w,h,board,seconds,remaining:spots.length/2,score:0,turn:0,combo:0,outcome:'',refreshes:0,shuffles:2,hints:3};
 spots.forEach(n=>board[n]=0);
 deal(s,Array.from({length:s.remaining},(_,k)=>k%Math.min(12,7+level*2)),seed);
 return s;
}
function shuffle(s,automatic=false){
 if(s.kind!=='links'||s.outcome||!automatic&&!s.shuffles)return null;
 const kinds=s.board.filter(v=>v!=null).sort((a,b)=>a-b).filter((_,i)=>!(i%2));
 if(!automatic)s.shuffles--;
 const result=deal(s,kinds,s.seed+'!'+ ++s.refreshes);
 s.combo=0;return result;
}
function pair(s,a,b,elapsed=0){
 if(s.kind!=='links'||s.outcome||!Number.isFinite(elapsed)||elapsed<0)return null;
 if(s.seconds&&elapsed>=s.seconds*1000){s.outcome='lost';return null;}
 const path=link(s,a,b);if(!path)return null;
 s.board[a]=s.board[b]=null;s.remaining--;s.turn++;
 s.combo=elapsed>=s.last&&elapsed-s.last<4500?s.combo+1:1;s.last=elapsed;
 s.score+=100+Math.min(s.combo-1,10)*20;
 if(s.seconds&&s.combo>1)s.seconds+=Math.min(3,s.combo-1);
 if(!s.remaining)s.outcome='won';
 const mixed=!s.outcome&&!hint(s);
 if(mixed)shuffle(s,true);
 return {path,mixed};
}
const api={sizes,shapes,hex,near,trace,makeBubbles,shoot,mask,link,hint,deal,makeLinks,shuffle,pair};
if(typeof module!=='undefined'&&module.exports)module.exports=api;else root.RFArcade=api;
})(globalThis);
