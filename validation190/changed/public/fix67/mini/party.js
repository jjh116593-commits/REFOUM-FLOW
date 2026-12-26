import './party-rules.js';
import {spotBoard} from './spot-scenes.js';
import {face,ic,pic} from './arcade-art.js';
const P=globalThis.RFParty;
import {mafiaBoard,mafiaGuide,mafiaDetail} from './mafia190.js';
const instructions={memory:'두 장씩 눌러 같은 그림을 찾으세요. 짝이 맞으면 한 번 더 뒤집을 수 있어요. 다른 짝은 잠시 뒤 자동으로 닫혀요.',spot:'두 그림에서 다른 부분을 찾아 누르세요. 혼자 할 때는 오답마다 기록에 3초가 더해져요. 확대하면 두 그림이 같은 위치로 이동해요.',mafia:mafiaGuide};
const hints={memory:'번갈아 같은 판에서 짝을 많이 찾는 사람이 이겨요.',spot:'같은 풍경에서 차이점을 함께 찾으면 두 명 모두 성공해요.',mafia:'2~8명이 참여해요. 자리가 비면 AI가 합류하며 인원에 따라 마피아 수가 달라요.'};
const desc={memory:'1~2인 · 기억력',spot:'1~2인 · 함께 찾기',mafia:'1~8인 · 추리'};
const off=x=>x?'disabled':'';
const sprite=i=>'<i class="sticker" style="background-position:'+i%5*25+'% '+Math.floor(i/5)*25+'%"></i>';
const extra=[[10,13,15,16,18,21],[0,3,7,20,21,24],[1,2,10,12,14,16],[0,3,6,10,15,20]];
const icon=(theme,v)=>v<12?pic(theme,v):sprite(extra[theme][v-12]);
const pictures=['꽃','물고기','털실','네잎클로버','발바닥','선물','곰','하트','도토리','나비','딸기','브로콜리','주먹밥','당근','포도','푸딩','음료','체리','달걀','귤','로켓','행성','구름','우주선','해'];
const cardNames=[
 ['꽃','고양이','강아지','발바닥','물고기','네잎클로버','선물','하트','도토리','털실','곰','나비'],
 ['딸기','김밥','달걀말이','브로콜리','주먹밥','당근','포도','푸딩','음료','체리','달걀','귤'],
 ['별','달','로켓','행성','구름','우주선','해','선물','하트','나비','꽃','네잎클로버'],
 ['조개','하얀 친구','파란 친구','노란 친구','불가사리','튜브','물고기','히비스커스','수달','해파리','파도','레몬']
];
function levelInfo(k,l,n=0){
 if(k==='memory')return P.sizes[l].join(' × ')+'장 · '+P.sizes[l][0]*P.sizes[l][1]/2+'쌍';
 if(k==='spot')return (l+3)+'곳 찾기 · 힌트 '+P.hints(l)+'회'+(l>=3?' · 개수와 방향도 확인하세요':'');
 const seats=Math.max(5+l,n);
 return seats+'명'+(n&&seats>n?' (AI '+(seats-n)+'명)':'')+' · 마피아 '+(seats<7?1:2)+'명 · 경찰 1명 · 의사 1명';
}
function cover(k,i){
 const a=face(i,1),b=face(i,2);
 if(k==='memory')return '<span class="pmFan"><i>'+a+'</i><i class="pmBack">'+ic('fav')+'</i><i>'+a+'</i></span>';
 if(k==='spot')return '<span class="pmTwin"><i>'+a+'</i><i>'+b+'</i><u></u></span>';
 return '<span class="pmCrew"><i>'+a+'</i><i>'+b+'</i><i>'+icon(i,6)+'</i><b>?</b></span>';
}
function setup(k,l,btn,has){
 return '<section class="sheet pmSetup"><div class="pmHero">'+cover(k,l.theme)+'</div><h2>'+P.names[k]+'</h2><p>'+instructions[k]+'</p><h3>난이도</h3>'+options(k,l.level,btn)+(k==='mafia'?'<p>혼자 할 때는 AI와 함께합니다. '+mafiaDetail+'</p>':'')+
  (has?btn('local','이전 판 이어하기','primary')+'<small>새로 시작하면 저장한 이전 판이 바뀝니다.</small>':'')+btn('begin','혼자 새로 시작',has?'line':'primary')+
  btn('room-'+k,ic('users')+(k==='spot'?' 동료와 함께 찾기':' 직원 초대하기'),'line')+'</section>';
}
function options(k,l,btn){
 return '<div class="pmLevels">'+P.levelsFor(k).map((n,i)=>btn('difficulty-'+i,n,'opt','','aria-pressed="'+(i===l)+'"')).join('')+'</div><div class="pmNote">'+levelInfo(k,l)+'</div>';
}
function memory(s,i,btn,me,who,locked){
 const myTurn=s.turn===me&&!s.outcome&&s.open.length!==2;
 const body=s.deck.map((v,j)=>{
  const gone=s.matched.includes(j),shown=gone||s.open.includes(j),disabled=locked||!myTurn||gone||shown&&s.open.length===1;
  return btn('flip-'+j,shown?icon(i,v):ic('fav'),'pmCard '+(shown?'pmShown':'pmBack')+(gone?' pmGone':''),(j+1)+'번 '+(shown?(gone?'짝 찾음 ':'')+(cardNames[i][v]||pictures[extra[i][v-12]]):'뒤집기'),off(disabled));
 }).join('');
 const status=s.outcome?'모든 짝을 찾았어요!':s.open.length===2?'다른 그림이에요. 위치를 기억해 두세요.':s.open.length===1?'같은 그림을 한 장 더 찾아보세요.':s.lastMatched?(myTurn?'짝을 찾았어요. 한 번 더 뒤집으세요!':'상대가 짝을 찾아 한 번 더 진행해요.'):'두 장씩 열어 같은 그림을 찾으세요.';
 return '<div class="pmStats"><b>'+(s.count===1?'시도 '+s.tries+'회':s.outcome?'최종 점수':myTurn?'내 차례':who(s.turn)+' 차례')+'</b><span>'+(s.count===1?s.points[0]+' / '+s.deck.length/2+'쌍':'나 '+s.points[me]+'쌍 · 상대 '+s.points[1-me]+'쌍')+'</span></div>'+
 '<div class="pmTray" style="--cols:'+s.cols+'">'+body+'</div><p role="status" class="pmCaption">'+status+'</p>';
}
export function partyUI({btn,theme,id,esc,clock,composer}){
 let reveal=false,large=0,target=-1,key='';
 function reset(){target=-1;reveal=false;large=0;key='';}
 function extras(a,i,s){
  if(a==='reveal'){reveal=!reveal;if(!reveal)target=-1;}
  else if(a==='big'){
   const [x,y]=P.spots[s.scene][s.mark]||[0,0];
   large=large?0:1+Number(x>240)+2*Number(y>150);
  }
  else if(a==='sector'&&i>=1&&i<=4)large=i;
  else if(a==='clue'){large=0;return false;}
  else if(a==='pick'&&s.options?.includes(i))target=i;
  else return false;
  return true;
 }
 function display(s,m,blocked){
  const me=m?m.seats.findIndex(u=>u.id===id):0;
  const who=i=>esc(s.seats?.[i]?.name??m?.seats?.[i]?.name??'나');
  const i=theme(),locked=!!m&&blocked;
  const next=[m?.id,s.round,s.stage,s.outcome].join(':');
  if(key!==next){key=next;target=-1;if(s.kind==='mafia')reveal=false;}
  const left=s.seconds?s.seconds*1000-s.elapsed-s.miss*3000:0;
  const stats='<div class="pmHead"><b>'+P.levelsFor(s.kind)[s.level]+'</b>'+(m?'<span>'+m.seats.length+'인</span>':'<time data-arc-time class="'+(s.seconds&&left<=15000?'spLow':'')+'">'+clock(s.seconds?Math.max(0,left+999):s.elapsed)+'</time>')+(s.outcome?'':btn('pause',ic('pause'),'icon','일시정지',off(locked)))+'</div>';
  const board=s.kind==='memory'?memory(s,i,btn,me,who,locked||!!s.outcome):s.kind==='spot'?spotBoard(s,i,btn,locked||!!s.outcome,s.outcome?0:large):mafiaBoard({s,m,btn,me,who,locked,reveal,target,esc,portrait:j=>icon(i,i===2?j:j+1),composer});
  const controls=m||s.outcome?'':'<div class="pmOptions">'+btn('setup','난이도 · 새 게임','line')+btn('room-'+s.kind,ic('users')+' 직원 초대','line')+'</div>';
  const dimensions=s.kind==='memory'?' style="--board-ratio:'+s.cols/s.rows+'"':'';
  return '<section class="pmPanel pmGame-'+s.kind+'"'+dimensions+'>'+(s.outcome&&!m?'':stats)+board+controls+'</section>';
 }
 return {reset,extras,display,get selection(){return target;}};
}
export {P,desc,hints,levelInfo,cover,setup,options};
