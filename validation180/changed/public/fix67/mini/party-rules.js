// Shared rules. Only project() output may leave the referee in a staff room.
(function(root){
'use strict';
const names={memory:'캐릭터 카드 뒤집기',spot:'틀린 그림 찾기',mafia:'마피아'};
const levels=['입문','쉬움','보통','어려움','전문가'];
const faces=['유자','도토리','단추','푸딩','바다','솜이','노을','초코','솔이'];
const sizes=[[3,4],[4,4],[4,5],[4,6],[6,6]];
const supports=k=>typeof k==='string'&&Object.hasOwn(names,k);
const hints=level=>Math.max(1,3-Math.floor(level/2));
const capacity=k=>k==='mafia'?8:2;
const idx=(i,n)=>Number.isInteger(i)&&i>=0&&i<n;
function shuffled(n,rand){
 const a=Array.from({length:n},(_,i)=>i);
 for(let i=n-1;i>0;--i){const j=rand(i+1);[a[i],a[j]]=[a[j],a[i]];}
 return a;
}
function create(kind,level,users,rand){
 if(!supports(kind)||!idx(level,levels.length)||!users.length||users.length>capacity(kind))throw Error('게임 설정을 확인하세요.');
 const count=users.length;
 const s={kind,level,count,points:users.map(()=>0),outcome:'',winners:[],steps:0};
 if(kind==='memory'){
  const [cols,rows]=sizes[level],n=cols*rows;
  return Object.assign(s,{cols,rows,deck:shuffled(n,rand).map(i=>i>>1),matched:[],open:[],turn:0,tries:0});
 }
 if(kind==='spot'){
  const palette=shuffled(12,rand).slice(0,6);
  return Object.assign(s,{targets:shuffled(18,rand).slice(0,level+3),found:[],palette,scene:rand(4),tips:hints(level),mark:-1,wrong:-1,miss:0});
 }
 const total=Math.max(count,level+5),roles=['mafia','police','doctor'];
 if(total>=7)roles.push('mafia');
 const seats=shuffled(total,rand).map((v,i)=>({name:i<count?users[i]:faces[i]+' AI',role:roles[v]||'citizen',alive:true}));
 Object.assign(s,{seats,stage:'day',round:1,picks:{},history:[],reports:[],evidence:[],roles:roles.length===4?2:1});
 discuss(s,rand);
 return s;
}
function flip(s,i,t){
 if(s.turn!==i||!idx(t,s.deck.length)||s.matched.includes(t))return false;
 if(s.open.length===2)s.open=[];
 if(s.open.includes(t))return false;
 s.open.push(t);
 if(s.open.length===2){
  s.tries++;
  if(s.deck[s.open[0]]===s.deck[t]){
   s.matched.push(...s.open);s.open=[];s.points[i]++;
   if(s.matched.length===s.deck.length){
    s.outcome='done';s.winners=s.points.flatMap((v,j)=>v===Math.max(...s.points)?[j]:[]);
   }
  }else s.turn=(i+1)%s.count;
 }
 return true;
}
function find(s,i,t,tip,rand){
 if(tip){
  if(!s.tips||s.mark!==-1)return false;
  const rest=s.targets.filter(v=>!s.found.includes(v));
  s.tips--;s.wrong=-1;s.mark=rest[rand(rest.length)];return true;
 }
 if(!idx(t,18)||s.found.includes(t))return false;
 if(!s.targets.includes(t)){s.miss++;s.wrong=t;return true;}
 s.wrong=-1;s.found.push(t);s.points[i]++;
 if(s.mark===t)s.mark=-1;
 if(s.found.length===s.targets.length){s.outcome='done';s.winners=s.points.map((_,j)=>j);}
 return true;
}
const living=s=>s.seats.flatMap((p,i)=>p.alive?[i]:[]);
const bad=(s,i)=>s.seats[i].role==='mafia';
function possible(s,i){
 if(!s.seats[i].alive||Object.hasOwn(s.picks,i)||s.outcome)return [];
 const day=s.stage==='day',role=s.seats[i].role;
 if(!day&&role==='citizen')return [-1];
 return living(s).filter(j=>day?i!==j:role==='mafia'?!bad(s,j):role==='doctor'||i!==j);
}
function discuss(s,rand){
 s.evidence=[];
 for(const i of living(s)){
  if(i<s.count)continue;
  const subjects=living(s).filter(j=>i!==j);
  const suspects=subjects.filter(j=>bad(s,j));
  const pool=bad(s,i)?subjects.filter(j=>!bad(s,j)):rand(100)<[78,55,34,22,8][s.level]?suspects:subjects;
  s.evidence.push([i,pool[rand(pool.length)]]);
 }
}
function ai(s,i,rand){
 const choices=possible(s,i);
 if(s.stage==='night')return choices[rand(choices.length)];
 const suspects=choices.filter(j=>bad(s,j));
 const targets=choices.filter(j=>!bad(s,j));
 if(bad(s,i))return targets[rand(targets.length)];
 const clue=s.evidence.find(([j])=>i===j);
 return clue?clue[1]:suspects[rand(suspects.length)];
}
function verdict(s){
 const active=living(s),enemies=active.filter(i=>bad(s,i)).length;
 if(!enemies)s.outcome='town';
 else if(enemies*2>=active.length)s.outcome='mafia';
 else if(s.round>=14)s.outcome='draw';
 if(s.outcome)s.winners=s.seats.slice(0,s.count).flatMap((p,i)=>s.outcome!=='draw'&&bad(s,i)===(s.outcome==='mafia')?[i]:[]);
}
function resolve(s,rand){
 const day=s.stage==='day',alive=living(s);
 for(const j of alive)if(j>=s.count)s.picks[j]=ai(s,j,rand);
 let target;
 if(day){
  const counts=alive.map(i=>alive.filter(j=>s.picks[j]===i).length);
  const first=alive.filter((_,i)=>counts[i]===Math.max(...counts));
  if(first.length===1)target=first[0];
 }else{
  const team=alive.filter(i=>bad(s,i));
  target=s.picks[team[rand(team.length)]];
  const doctor=alive.find(i=>s.seats[i].role==='doctor');
  if(doctor!==undefined&&s.picks[doctor]===target)target=undefined;
  for(const i of alive)if(i<s.count&&s.seats[i].role==='police')s.reports.push({to:i,round:s.round,who:s.picks[i],mafia:bad(s,s.picks[i])});
 }
 if(target!==undefined)s.seats[target].alive=false;
 s.history.push({round:s.round,stage:s.stage,out:target??-1,...day?{votes:alive.map(i=>[i,s.picks[i]])}:{}});
 s.picks={};verdict(s);
 if(s.outcome)return;
 s.stage=day?'night':'day';
 if(!day){s.round++;discuss(s,rand);}else s.evidence=[];
}
function ballot(s,i,t,rand){
 if(!possible(s,i).includes(t))return false;
 s.picks[i]=t;
 while(!s.outcome&&living(s).every(j=>j>=s.count||Object.hasOwn(s.picks,j)))resolve(s,rand);
 return true;
}
function move(s,i,op,t,rand){
 if(!s||s.outcome||!idx(i,s.count))return false;
 const ok=s.kind==='memory'?op==='flip'&&flip(s,i,t):
  s.kind==='spot'?['find','clue'].includes(op)&&find(s,i,t,op==='clue',rand):
  op==='vote'&&ballot(s,i,t,rand);
 if(ok)s.steps++;
 return ok;
}
function project(s,i){
 const {kind,level,count,points,outcome,winners,steps}=s;
 const base={kind,level,count,elapsed:s.elapsed||0,points:[...points],outcome,winners:[...winners],steps};
 if(kind==='memory'){
  const {cols,rows,turn,matched,open,tries}=s;
  return {...base,cols,rows,turn,matched:[...matched],open:[...open],tries,deck:s.deck.map((v,j)=>matched.includes(j)||open.includes(j)?v:null)};
 }
 if(kind==='spot')return structuredClone(s);
 const {round,stage,seats,roles,evidence,history}=s;
 return {...base,round,stage,roles,history:structuredClone(history),evidence:structuredClone(evidence),
  options:possible(s,i),reports:s.reports.filter(v=>v.to===i).map(v=>({...v})),
  seats:seats.map(({name,role,alive},j)=>({name,alive,role:outcome||i===j||!alive||bad(s,i)&&bad(s,j)?role:null}))};
}
const api={names,levels,sizes,supports,hints,capacity,create,move,project};
if(typeof module!=='undefined'&&module.exports)module.exports=api;else root.RFParty=api;
})(globalThis);
