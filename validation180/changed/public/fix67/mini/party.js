import './party-rules.js';
import {face,ic,pic} from './arcade-art.js';
const P=globalThis.RFParty;
const labels={mafia:'마피아',police:'경찰',doctor:'의사',citizen:'시민'};
const instructions={memory:'두 장씩 눌러 같은 그림을 찾으세요. 짝이 맞으면 한 번 더 뒤집을 수 있어요. 다르면 다음 카드를 누를 때 두 장이 닫혀요.',spot:'두 풍경에서 다른 곳을 찾아 한쪽 그림을 누르세요. 함께 찾을 때는 발견한 위치가 모두에게 표시돼요.',mafia:'낮에는 토론 후 한 명에게 투표해요. 최다 득표가 동률이면 탈락자는 없어요. 밤에는 각자 역할을 수행합니다.'};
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
 if(k==='spot')return (l+3)+'곳 찾기 · 힌트 '+P.hints(l)+'회';
 const seats=Math.max(5+l,n);
 return seats+'명'+(n&&seats>n?' (AI '+(seats-n)+'명)':'')+' · 마피아 '+(seats<7?1:2)+'명 · 경찰 1명 · 의사 1명';
}
const detail='7명부터 마피아는 2명입니다. 의견이 다르면 한 명의 선택을 무작위로 적용해요. 마피아가 모두 탈락하면 시민 승리, 절반 이상 남으면 마피아 승리입니다. 14일째 낮까지 미결이면 무승부예요.';
function cover(k,i){
 const a=face(i,1),b=face(i,2);
 if(k==='memory')return '<span class="pmFan"><i>'+a+'</i><i class="pmBack">'+ic('fav')+'</i><i>'+a+'</i></span>';
 if(k==='spot')return '<span class="pmTwin"><i>'+a+'</i><i>'+b+'</i><u></u></span>';
 return '<span class="pmCrew"><i>'+a+'</i><i>'+b+'</i><i>'+icon(i,6)+'</i><b>?</b></span>';
}
function setup(k,l,btn,has){
 return '<section class="sheet pmSetup"><div class="pmHero">'+cover(k,l.theme)+'</div><h2>'+P.names[k]+'</h2><p>'+instructions[k]+'</p><h3>난이도</h3>'+options(k,l.level,btn)+(k==='mafia'?'<p>혼자 할 때는 AI와 함께합니다. 어려울수록 AI의 추리가 부정확해요. '+detail+'</p>':'')+
  (has?btn('local','이전 판 이어하기','primary')+'<small>새로 시작하면 저장한 이전 판이 바뀝니다.</small>':'')+btn('begin','혼자 새로 시작',has?'line':'primary')+
  btn('room-'+k,ic('users')+(k==='spot'?' 동료와 함께 찾기':' 직원 초대하기'),'line')+'</section>';
}
function options(k,l,btn){
 return '<div class="pmLevels">'+P.levels.map((n,i)=>btn('difficulty-'+i,n,'opt','','aria-pressed="'+(i===l)+'"')).join('')+'</div><div class="pmNote">'+levelInfo(k,l)+'</div>';
}
function memory(s,i,btn,me,who,locked){
 const myTurn=s.turn===me&&!s.outcome;
 const body=s.deck.map((v,j)=>{
  const gone=s.matched.includes(j),shown=gone||s.open.includes(j),disabled=locked||!myTurn||gone||shown&&s.open.length===1;
  return btn('flip-'+j,shown?icon(i,v):ic('fav'),'pmCard '+(shown?'pmShown':'pmBack')+(gone?' pmGone':''),(j+1)+'번 '+(shown?(gone?'짝 찾음 ':'')+(cardNames[i][v]||pictures[extra[i][v-12]]):'뒤집기'),off(disabled));
 }).join('');
 const status=s.outcome?'모든 짝을 찾았어요!':s.open.length===2?'다음 카드를 누르면 두 장이 닫혀요.':s.open.length===1?'같은 그림을 한 장 더 찾아보세요.':s.tries?'짝을 찾았어요!':'두 장씩 열어 같은 그림을 찾으세요.';
 return '<div class="pmStats"><b>'+(s.count===1?'시도 '+s.tries+'회':s.outcome?'최종 점수':myTurn?'내 차례':who(s.turn)+' 차례')+'</b><span>'+(s.count===1?s.points[0]+' / '+s.deck.length/2+'쌍':'나 '+s.points[me]+'쌍 · 상대 '+s.points[1-me]+'쌍')+'</span></div>'+
 '<div class="pmTray" style="--cols:'+s.cols+'">'+body+'</div><p role="status" class="pmCaption">'+status+'</p>';
}
const svg=html=>'<svg viewBox="0 0 72 72" class="pmDrawing" aria-hidden="true">'+html+'</svg>';
function house(c,j){
 return svg('<rect x="11" y="31" width="50" height="35" fill="#fff4ca" rx="5"/><path d="M5 34L36 7l31 27Z" fill="'+c+'"/><rect x="29" y="44" width="15" height="22" rx="4" fill="#975836"/><rect x="16" y="41" width="9" height="10" rx="2" fill="#7bc6df"/>'+(j?'<rect x="48" y="41" width="9" height="10" rx="2" fill="#7bc6df"/>':''));
}
function tree(c,j){
 return svg('<path d="M31 32h10v35H31z" fill="#916040"/><path d="M36 4L12 36h9L6 54h60L51 36h9Z" fill="'+c+'"/><circle cx="32" cy="32" r="4" fill="#ffcf6a"/>'+(j?'<circle cx="43" cy="44" r="5" fill="#fdf0a4"/>':''));
}
function scenic(s,i,btn,right,locked){
 const sunny=i!==2,theme=s.scene,ground=['#99c870','#ffe496','#6976b2','#9de0d2'][i],hills=['#71b28f','#a7ca83','#3c568a','#52bcb9'][i];
 const sky='<svg class="pmHills" viewBox="0 0 420 232" preserveAspectRatio="none"><path d="M0 126Q84 46 180 109T324 97T449 92V233H0Z" fill="'+hills+'"/><path d="M0 148Q110 125 220 153T420 142V233H0Z" fill="'+ground+'"/><path d="M0 170Q130 134 220 170T420 169" fill="none" stroke="#fff5c8" opacity=".45" stroke-width="5" stroke-linecap="round" stroke-dasharray="10 16"/></svg>';
 let cells='';
 for(let j=0;j<18;j++){
  const k=j%6,row=Math.floor(j/6),found=s.found.includes(j),changed=right&&s.targets.includes(j),a=(k+theme)%6;
  const alt=changed?1:0;let art;
  const v=((s.palette[k]??5)+theme*3)%12;
  if(!row){
   art=[()=>sprite(changed?21:sunny?24:23),()=>sprite(changed?20:22),()=>sprite(changed?9:7),()=>sprite(changed?23:20),()=>sprite(changed?24:21),()=>sprite(changed?0:9)][a]();
  }else if(row===1){
   if(k===2||k===3)art=face(i,(k+alt)%2+1);
   else if(k===1||k===5)art=house(changed?'#4b80cc':['#da6256','#e8974c','#ee5683','#e89259'][theme],!changed);
   else art=tree(changed?'#e5855b':'#248567',changed);
  }else art=icon(i,(v+alt*6)%12);
  const cls='pmSpot pmR'+row+(found?' pmFound':s.mark===j?' pmMarked':s.wrong===j?' pmWrong':'');
  cells+=btn('find-'+j+(right?'-comparison':''),art,cls,(right?'비교':'원본')+' '+(row+1)+'행 '+(k+1)+'열'+(found?' 찾음':s.mark===j?' 힌트':''),off(locked||found));
 }
 return '<div role="group" aria-label="'+(right?'비교 그림':'원본 그림')+'" class="pmScene pmSky'+i+'">'+sky+cells+'</div>';
}
function spot(s,i,btn,locked,large){
 return '<div class="pmStats"><b>'+s.found.length+' / '+s.targets.length+'곳 발견</b><span>다시 시도 '+s.miss+'번</span></div><div class="pmPictures'+(large?' pmSingle':'')+'">'+scenic(s,i,btn,false,locked)+scenic(s,i,btn,true,locked)+'</div><p class="pmCaption" role="status">'+(s.outcome?'다른 곳을 모두 찾았어요!':s.mark!==-1?'금색 테두리 안을 확인해 보세요.':s.wrong>=0?'여기는 같은 그림이에요. 다른 곳을 찾아보세요.':'다른 곳을 찾으면 두 그림 중 한 곳을 누르세요.')+'</p><div class="pmOptions">'+btn('clue',ic('bulb')+'힌트 '+s.tips,'line','',off(!s.tips||locked||s.mark!==-1||s.outcome))+btn('big',large?'기본 크기':'확대 보기','line','',off(s.outcome))+'</div>';
}
function mafia(s,i,btn,me,who,locked,reveal,target){
 const day=s.stage==='day',self=s.seats[me],role=self.role,options=s.options;
 const action=day?'마피아로 의심되는 사람을 골라 투표하세요.':({mafia:'지목할 시민을 선택하세요.',doctor:'보호할 한 명을 선택하세요. 본인도 가능합니다.',police:'정체를 조사할 한 명을 고르세요.',citizen:'준비되면 잠들기를 누르세요.'})[role];
 const show=s.outcome||reveal;
 const seatInfo=(p,j)=>{
  if(s.outcome)return labels[p.role]+(p.alive?'':' · 탈락');
  if(!p.alive)return labels[p.role]+' · 탈락';
  if(j===me)return s.count===1?'생존':'나';
  return show&&p.role?labels[p.role]:'생존';
 };
 const status='<div class="pmStats"><b>'+s.round+'일차 · '+(day?'낮':'밤')+'</b><span>마피아 '+s.roles+'명으로 시작</span></div>';
 const reports=s.reports.map(r=>'<p>'+r.round+'일차 조사 · '+who(r.who)+(r.mafia?' 님은 마피아입니다.':' 님은 마피아가 아닙니다.')+'</p>').join('');
 const secret=s.outcome?'':'<div class="pmSecret">'+btn('reveal',show?labels[role]+' · 역할 가리기':'내 역할 확인','line')+(show?reports:'')+'</div>';
 const last=s.history.at(-1);
 const win=s.outcome?'<h2>'+({mafia:'마피아 승리',town:'시민 승리',draw:'무승부'})[s.outcome]+'</h2>':'';
 const record=v=>v.round+'일차 '+(v.stage==='day'?'낮':'밤')+' · '+(v.out===-1?v.stage==='day'?'동률로 탈락 없음':'모두 무사해요':who(v.out)+' 탈락 · '+labels[s.seats[v.out].role]);
 const intro=s.outcome?'':!self.alive?'관전 중이에요. 탈락 후에는 토론과 투표에 참여할 수 없어요.':!options.length?'다른 참가자의 선택을 기다려 주세요.':!show&&!day?'내 역할을 확인해 밤 행동을 선택하세요.':action;
 const users=s.seats.map((p,j)=>btn('pick-'+j,icon(i,i===2?j:j+1)+'<b>'+who(j)+'</b><small>'+seatInfo(p,j)+'</small>','pmSeat'+(!p.alive?' pmOut':''),'',off(locked||!options.includes(j)||!show&&!day)+' aria-pressed="'+(target===j)+'"')).join('');
 const aliveVotes=day&&!s.outcome&&s.evidence.length?'<div class="pmClues"><b>AI 의견 · 추측일 뿐이에요</b>'+s.evidence.map(([j,t])=>'<span>'+who(j)+' → '+who(t)+' 의심</span>').join('')+'</div>':'';
 const hist=s.history.length?'<details class="pmRecord"><summary>지난 투표와 밤 기록</summary>'+s.history.slice().reverse().map(v=>'<p><b>'+record(v)+'</b>'+(v.votes?'<br>'+v.votes.map(([j,t])=>who(j)+' → '+who(t)).join('　'):'')+'</p>').join('')+'</details>':'';
 const decisions=options.length&&(day||show)?btn('vote',options.includes(-1)?'잠들기':target>=0?who(target)+' · '+(day?'투표 확정':'선택 확정'):'대상을 선택하세요','primary','',off(locked||!options.includes(target))):'';
 return status+win+secret+(last?'<div class="pmNote">'+record(last)+'</div>':'')+(intro?'<p class="pmCaption">'+intro+'</p>':'')+aliveVotes+'<div class="pmPeople">'+users+'</div>'+decisions+hist+(s.outcome?'':'<details><summary>규칙 보기</summary><p>'+instructions.mafia+' '+detail+'</p></details>');
}
export function partyUI({btn,theme,id,esc,clock}){
 let reveal=false,large=false,target=-1,key='';
 function reset(){target=-1;reveal=large=false;key='';}
 function extras(a,i,s){
  if(a==='reveal'){reveal=!reveal;if(!reveal)target=-1;}
  else if(a==='big')large=!large;
  else if(a==='pick'&&s.options?.includes(i))target=i;
  else return false;
  return true;
 }
 function display(s,m,blocked){
  const me=m?m.seats.findIndex(u=>u.id===id):0;
  const who=i=>esc(s.seats?.[i]?.name??m?.seats?.[i]?.name??'나');
  const i=theme(),locked=!!m&&blocked;
  const next=[m?.id,s.round,s.stage,s.outcome].join(':');
  if(key!==next){key=next;target=-1;}
  const stats='<div class="pmHead"><b>'+P.levels[s.level]+'</b>'+(m?'<span>'+m.seats.length+'인</span>':'<time data-arc-time>'+clock(s.elapsed)+'</time>')+(s.outcome?'':btn('pause',ic('pause'),'icon','일시정지',off(locked)))+'</div>';
  const board=s.kind==='memory'?memory(s,i,btn,me,who,locked||!!s.outcome):s.kind==='spot'?spot(s,i,btn,locked||!!s.outcome,large):mafia(s,i,btn,me,who,locked,reveal,target);
  const controls=m||s.outcome?'':'<div class="pmOptions">'+btn('setup','난이도 · 새 게임','line')+btn('room-'+s.kind,ic('users')+' 직원 초대','line')+'</div>';
  const dimensions=s.kind==='memory'?' style="--board-ratio:'+s.cols/s.rows+'"':'';
  return '<section class="pmPanel pmGame-'+s.kind+'"'+dimensions+'>'+(s.outcome&&!m?'':stats)+board+controls+'</section>';
 }
 return {reset,extras,display,get selection(){return target;}};
}
export {P,desc,hints,levelInfo,cover,setup,options};
