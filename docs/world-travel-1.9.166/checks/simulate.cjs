'use strict';
const R=require(process.argv[2]||'./live/server/travel.cjs');
const rows=[];
for(let mode=0;mode<4;mode++)for(let n=2;n<=4;n++){
 let seed=47906+mode*30+n;
 const rnd=n=>(seed=(Math.imul(1664525,seed)+1013904223)>>>0,Math.floor(seed*n/4294967296));
 const wins=Array(n).fill(0),times=[];
 let tolls=0,noChoice=0,short=0,total=0,turns=0;
 const runs=+process.argv[3]||2000;
 for(let game=0;game<runs;game++){
  let now=0,round=-1;
  const r={mode,map:game%6,log:[],seats:Array.from({length:n},(_,i)=>({id:i,name:String(i)}))};
  R.start(r,0,rnd);
  while(r.phase==='play'){
   const key=r.round*n+r.turn;
   if(key!==round){turns++;round=key;}
   const action=r.step;
   if(action==='roll'){
    now+=600+rnd(3400);R.roll(r,now,rnd);
    if(['card','settled'].includes(r.step))noChoice++;
   }else if(['card','settled'].includes(action)){
    now=Math.min(r.due,now+850+rnd(1600));R.advance(r,now,rnd);
    if(['buy','build','toll'].includes(r.step))noChoice--;
   }else{
    let choice=action;
    const s=r.seats[r.turn];
    if(action==='toll'){
     if(s.tickets<1&&s.cash<r.offer.rent)short++;
     choice=s.tickets?'ticket':'pay';
     if(choice==='pay')tolls++;
     if(!s.tickets)noChoice++;
    }
    now=Math.min(r.deadline,now+1000+rnd(R.modes[mode].seconds*600));
    if(now>=r.deadline)R.advance(r,now,rnd);else R.decide(r,choice,now);
   }
  }
  total+=now;times.push(now);
  const winners=r.seats.filter(s=>s.rank===1);
  for(const s of winners)wins[s.no]+=1/winners.length;
 }
 times.sort((a,b)=>a-b);
 const f=x=>+x.toFixed(2);
 rows.push({mode,n,runs,wins:wins.map(k=>f(100*k/runs)),mean:f(total/runs/1000),p95:f(times[Math.ceil(.95*runs)-1]/1000),fees:f(tolls/runs),forced:f(noChoice/turns*100),short:f(short/turns*100)});
}
console.log(JSON.stringify(rows,null,1))
