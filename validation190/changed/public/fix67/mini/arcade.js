import {guide as spotGuide,steer,aimPoint,setupSpot,spotOptions,sceneTitle} from './spot-scenes.js';
import {mafiaComposer,soloMafiaSave} from './mafia190.js';
import {ic,themes,themeNames,face,assist,newCover,pic,mahjong,mahjongTypes,bubble,tileLine} from './arcade-art.js';
const R=globalThis.RFArcade;
import {P,desc as partyDesc,hints as partyHints,levelInfo,cover as partyCover,setup as partySetup,options as partyOptions,partyUI} from './party.js';
const names={bubble:'버블팡',links:'사천성',...P.names};
const random=n=>crypto.getRandomValues(new Uint32Array(1))[0]%n;
const modes={stage:'스테이지',endless:'무한 도전',daily:'오늘의 도전',free:'자유 연습',timed:'시간 도전',race:'직원 대전'};
const powers={wild:'무지개',bomb:'폭탄',bolt:'번개'};
const off=x=>x?'disabled':'';
const artKey=k=>({bubble:'bub',links:'pair'})[k]||k;
const fmt=x=>x.toLocaleString('ko-KR');
const pad=x=>String(x).padStart(2,'0');
const flightAngle=.233;
export function createArcadeUI({id,cfg,db,button,esc,uid,today,clock,root,channel,net,go,paint,live,tone,celebration}){
 const theme=()=>Math.max(0,themes.indexOf(cfg.theme));
 const btn=(k,...args)=>button('arc-'+k,...args);
 const wrap=(cls,html)=>`<div class="island"><div class="scene ${cfg.theme} ${cls}">${html}</div></div>`;
 const remote=()=>net().data?.arcade||{};
 const room=()=>remote().room;
 const blocked=()=>!channel||net().pending||net().down;
 const dailyKey=k=>k+'-day';
 const saved=k=>db.get('board-'+k,null);
 const scores=()=>db.get('arcade-best',{});
 const last=k=>db.get('slot-'+k,k);
 const keyFor=k=>last(k)===dailyKey(k)&&saved(dailyKey(k))?.date===today()?dailyKey(k):k;
 const choose=(cmd,labels,k)=>`<div class="choices">${labels.map((l,i)=>btn(cmd+'-'+i,l,'opt','','aria-pressed="'+(i===k)+'"')).join('')}</div>`;
 let group=0,kind='bubble',view='',state=null,slot='',race=false,ident='',pos=-1;
 let backView='',msg='',angle=flightAngle,swap=false,power='',picked=[],path=null,flash=null;
 let elapsedFrom=null,timer=0,delay=0,text='',code='',flying=false,history=[],confirm=false;
 let style=db.get('tile-style',0),level=2,shape=0,seconds=1,stage=1,mode='stage';
 const discussion=()=>race?room():state?.kind==='mafia'?{
  kind:'mafia',id:'solo',seats:[{id}],state,phase:state.outcome?'over':state.paused?'hold':'play'
 }:null;
 const composer=mafiaComposer({id,root,uid,room:discussion,paint,live,send(op,data){
  if(race)return send(op,data);
  if(!canPlay()||kind!=='mafia'||!P.speak(state,0,data))return false;
  save();return true;
 }});
 let cursor=null,hideTimer=0,peekKey='',closed=false;
 const duration=s=>s.elapsed+(s.kind==='spot'?s.miss*3000:0);
 const party=partyUI({btn,theme,id,esc,clock,composer});
 const difficulty=k=>db.get('difficulty-'+k,1);
 let skill=1,scene=12,album=2,challenge=false;
 const spotSettings=()=>({level:skill,theme:theme(),scene,album,challenge,clears:scores().spot?.clears||{}});
 const stars=s=>1+Number(!s.miss)+Number(s.tips===P.hints(s.level));
 function selectScene(n){scene=n;album=n>=12?2:n>=4?1:0;}
 function restoreSpot(s){selectScene(s.scene);challenge=!!s.seconds;skill=s.level;}
 function newEntries(){
  return Object.entries(P.names).map(([k,name],i)=>({id:k,name,order:3+i,modes:3,cover:()=>partyCover(k,theme()),launch:()=>open(k),suspend:stop,status:()=>status(k)}));
 }
 function roomButtons(){return Object.entries(P.names).map(([k,n])=>button('arc-room-'+k,n+' · '+(k==='mafia'?'2~8인':k==='spot'?'2인 협동':'2인'),'line')).join('');}
 function reset(){
  // Pause and return to the same online room without losing a draft.
  if(room()?.kind==='mafia')composer.sync(room());else composer.clear();
  peekKey='';closed=false;cursor=null;clearTimeout(hideTimer);hideTimer=0;
  party.reset();
  clearTimeout(delay);delay=0;flying=false;flash=null;power='';picked=[];path=null;msg='';swap=false;angle=flightAngle;
 }
 function recent(k){
  if(k in names||['go','su','travel'].includes(k))db.set('recent',[k,...db.get('recent',[]).filter(x=>x!==k)].slice(0,20));
 }
 function menu(all,shown,search,extras){
  const fav=db.get('favorites',[]),list=db.get('recent',[]);
  const entries=group===2?list.map(k=>shown.find(t=>t.id===k)).filter(Boolean):shown.filter(t=>!group||fav.includes(t.id));
  const cards=entries.map(t=>{
   const [desc,active]=t.status(),k=t.id,n=artKey(k),on=fav.includes(k);
   const cover=['bubble','links','go','su','travel'].includes(k)?newCover(n,theme()):t.cover();
   return `<div class="gamecard ${n} ${active?'resumed':''}" data-id="${n}">
    ${button(k,(P.supports(k)?'<i class="fresh">NEW</i>':'')+`<span class="illustration">${cover}</span><span class="cardtext"><b>${esc(t.name)}</b><small>${esc(desc)}</small><span class="cardgo">${active?'이어하기':'시작하기'} ${ic('chevron-right')}</span></span>`,'cardmain')}
    ${btn('fav-'+k,ic('fav'),'fav '+(on?'on':''),t.name+' 즐겨찾기 '+(on?'해제':'추가'),'aria-pressed="'+on+'"')}
   </div>`;
  }).join('');
  const tabs=['전체','즐겨찾기','최근'].map((l,i)=>btn('group-'+i,l+(i?'':'<b>'+all.length+'</b>'),i===group?'on':'','','aria-pressed="'+(i===group)+'"')).join('');
  const invite=remote().invite;
  const pending=invite?btn('race',esc(invite.name)+'님의 '+names[invite.kind]+' 초대 확인','row'):room()?btn('race',names[room().kind]+' · '+(room().phase==='over'?'대전 결과':'대전방으로'),'row'):'';
  return wrap('library',`<div class="menutop"><div class="filters">${tabs}</div>${button('codes',ic('user-plus')+'초대 코드','invite')}</div>
   ${search}${pending?'<div class="arMore">'+pending+'</div>':''}
   <div class="collection">${cards||'<p class="empty">'+(group===1?'카드의 별을 눌러 즐겨찾기에 추가하세요.':group===2?'아직 최근에 연 게임이 없어요.':'조건에 맞는 게임이 없습니다.')+'</p>'}</div>
   <div class="footmenu">${button('challenges',ic('calendar')+'오늘의 도전')}${button('theme',ic('palette')+'테마 설정')}${button('stats',ic('trophy')+'기록과 배지')}${button('settings',ic('settings')+'게임 설정')}</div>
   ${extras.trim()?'<div class="arMore">'+extras+'</div>':''}`);
 }
 function status(k){
  if(room()?.kind===k&&room().phase!=='over')return ['직원 대전 · '+room().seats.length+'인',true];
  const current=saved(keyFor(k)),s=current?.outcome?saved(k):current;
  if(P.supports(k))return s&&!s.outcome?[P.levelsFor(s.kind)[s.level]+' · '+(s.seconds?'남은 시간 ':'')+time(s),true]:[partyDesc[k],false];
  return s&&!s.outcome?[s.mode==='stage'?s.stage+'단계 · '+fmt(s.score)+'점':modes[s.mode],true]:
    [k==='bubble'?'1~2인 · 버블 슈팅':'1~4인 · 짝 맞추기',false];
 }
 function stats(){
  const best=scores();
  return Object.entries(names).map(([k,n])=>{
   const r=best[k]||{};
   if(P.supports(k)){
    const feat={memory:'실수 없이',spot:'힌트 없이',mafia:'끝까지 생존'}[k];
    const badges=[[r.wins,'첫 성공'],[r.feat,feat],[r.best?.[4]||r.sprint?.[4],'전문가'],[r.races,'동료와 성공']];
    if(k==='spot'){
     const album=Object.values(r.clears||{});
     badges.push([r.best?.[8]||r.sprint?.[8],'전설'],[Object.keys(r.sprint||{}).length,'90초 완주'],
      [album.length===P.spots.length,'그림책 완성'],[album.includes(3),'별 세 개']);
    }
    const times=(book,heading)=>book&&Object.keys(book).length?heading+
     P.levelsFor(k).map((l,i)=>book[i]?'<p class="spread">'+l+'<b>'+clock(book[i])+'</b></p>':'').join(''):'';
    return '<h3>'+n+'</h3><p>혼자 '+(r.wins||0)+'회 성공 · 동료와 '+(r.races||0)+'회 성공</p>'+
     times(r.best,k==='spot'?'<b>시간 제한 없이</b>':'')+
     (k==='spot'?times(r.sprint,'<b>90초 도전</b>')+'<p>그림 '+Object.keys(r.clears||{}).length+' / '+P.spots.length+'장 완성 · 오답과 힌트 없이 찾으면 별 3개</p>':'')+
     '<div class="awards">'+badges.map(([ok,label])=>'<span class="'+(ok?'earned':'')+'">'+ic('medal')+label+' '+(ok?'획득':'미획득')+'</span>').join('')+'</div>';
   }
   return `<h3>${n} · ${r.wins||0}회 성공</h3><p class="spread">최고 점수 <b>${fmt(r.high||0)}점</b></p>
    <p>${r.level||0}단계 완료 · 직원 대전 ${r.races||0}승</p><div class="awards">${[[r.wins,'첫 성공'],[r.combo>=3,'3연속'],[r.day,'오늘의 도전'],[r.races,'대전 승리']].map(([ok,l])=>`<span class="${ok?'earned':''}">${ic('medal')}${l} ${ok?'획득':'미획득'}</span>`).join('')}</div>`;
  }).join('')+'<small>이 기기의 내 계정에만 저장됩니다.</small>';
 }
 function record(s,match=null){
  const all=scores(),r=all[s.kind]||={};
  if(match){
   if(r.last===match.id)return;
   r.last=match.id;
   if(match.winners.includes(id)&&!(s.kind==='memory'&&match.winners.length>1))r.races=(r.races||0)+1;
  }else if(P.supports(s.kind)){
   if(s.winners.includes(0)){
    r.wins=(r.wins||0)+1;r.best??={};
    r.feat ||= s.kind==='memory'?s.tries===s.deck.length/2:
     s.kind==='spot'?s.tips===P.hints(s.level):s.seats[0].alive;
    const best=s.kind==='spot'&&s.seconds?(r.sprint??={}):r.best;
    best[s.level]=Math.min(best[s.level]??Infinity,Math.max(1000,duration(s)));
   }
  }else{
   r.high=Math.max(r.high||0,s.score);
   r.combo=Math.max(r.combo||0,s.bestCombo||0);
   if(s.outcome==='won'){
    r.wins=(r.wins||0)+1;
    if(s.mode==='daily')r.day=s.date;
    if(s.mode==='stage')r.level=Math.max(s.stage,r.level||0);
   }
  }
  if(s.kind==='spot'&&s.outcome==='done'){
   r.clears??={};r.clears[s.scene]=Math.max(r.clears[s.scene]||0,stars(s));
  }
  db.set('arcade-best',all);
 }
 function restore(k){
  const s=saved(k);if(!s)return;
  reset();slot=k;state=s;kind=s.kind;race=false;view='play';mode=s.mode;stage=s.stage;
  if(kind==='spot')restoreSpot(s);
  level=s.level??2;shape=s.shape??0;seconds=s.limit??1;
  if(!P.supports(kind)){history=s.history||[];delete state.history;}angle=s.angle??flightAngle;swap=!!s.swap;
  db.set('slot-'+kind,k);recent(kind);go('arcade');
 }
 function fresh(k,m,st=1){
  stop();reset();kind=k;mode=m;stage=st;race=false;history=[];
  const daily=m==='daily',date=today(),seed=daily?k+date:m==='stage'?k+'-stage-'+st:uid();
  slot=daily?dailyKey(k):k;
  const num=daily?12+Number(date.slice(-2))%8:st;
  if(P.supports(k)){
   state=P.create(k,skill,['나'],random,k==='spot'?scene:-1);state.mode='free';
   if(k==='spot'){
    const lastScene=saved(slot)?.scene;
    if(scene===-1&&lastScene===state.scene)P.drawSpot(state,(state.scene+1+random(P.spots.length-1))%P.spots.length,random);
    state.seconds=challenge?90:0;
   }
  }else if(k==='bubble')state=R.makeBubbles(seed,num,m);
  else{
   const lev=daily?2:m==='stage'?Math.min(4,2+Math.floor((st-1)/30)):level;
   const mask=daily?Number(date.slice(-2))%9:m==='stage'?Math.floor((st-1)/3)%9:shape;
   state=R.makeLinks(seed,num,m,lev,mask,m==='timed'?[60,180,300][seconds]:0);
  }
  Object.assign(state,{elapsed:0,date,paused:false,limit:seconds});
  view='play';db.set('slot-'+k,slot);recent(k);save();go('arcade');
 }
 function open(k,m=''){
  stop();race=false;kind=k;
  if(!m&&room()?.kind===k&&room().phase!=='over')return lobby(k);
  if(P.supports(k)){
   skill=difficulty(k);const own=saved(k);
   if(own&&!own.outcome)return restore(k);
   reset();slot=k;state=null;view='setup';go('arcade');return;
  }
  const key=m==='daily'?dailyKey(k):keyFor(k),s=saved(key);
  if(s&&(key===k||s.date===today())&&(m==='daily'||!s.outcome))return restore(key);
  if(!m&&key!==k&&saved(k)&&!saved(k).outcome)return restore(k);
  if(!m&&saved(k)?.outcome==='won'&&saved(k).mode==='stage')return fresh(k,'stage',Math.min(120,saved(k).stage+1));
  fresh(k,m||'stage');
 }
 function save(){
  if(!state||race||state.kind!==kind)return;
  if(kind==='mafia'){db.set('board-'+slot,soloMafiaSave(state));return;}
  db.set('board-'+slot,P.supports(kind)?state:{...state,history,angle,swap});
 }
 function tick(){
  if(elapsedFrom===null||race||!state)return;
  const t=performance.now();
  state.elapsed+=Math.max(0,t-elapsedFrom);elapsedFrom=t;
  if(state.seconds&&duration(state)>=state.seconds*1000&&!state.outcome){
   state.outcome='lost';record(state);save();
  }
 }
 function stop(){
  clearTimeout(hideTimer);hideTimer=0;cursor=null;
  party.reset();
  if(elapsedFrom!==null){tick();elapsedFrom=null;save();}
  clearInterval(timer);timer=0;clearTimeout(delay);delay=0;flying=false;flash=null;
 }
 const time=s=>clock(s.seconds?Math.max(0,s.seconds*1000-duration(s)+999):s.elapsed);
 function sync(){
  if(live()&&race)return;
  if(!live()||view!=='play'||race||!state||state.paused||state.outcome){stop();return;}
  if(timer)return;
  elapsedFrom=performance.now();
  timer=setInterval(()=>{
   if(!live()){stop();return;}
   tick();save();
   if(state.outcome){stop();paint();return;}
   root.querySelectorAll('[data-arc-time]').forEach(el=>{el.textContent=time(state);
    if(kind==='spot'&&state.seconds)el.classList.toggle('spLow',state.seconds*1000-duration(state)<=15000);
   });
  },1000);
 }
 function setup(){
  const isB=kind==='bubble',options=['stage',isB?'endless':'free',...isB?[]:['timed'],'daily'];
  const daily=saved(dailyKey(kind)),old=saved(kind);
  const day=mode==='daily'&&daily?.date===today();
  return `<section class="sheet">
   <div class="spread"><h2>${names[kind]} · 모드 선택</h2>${btn('back',ic('x'),'icon','닫기')}</div>
   ${choose('mode',options.map(k=>modes[k]),options.indexOf(mode))}
   ${mode==='stage'?`<div class="spread">${btn('prev','−','line','이전 스테이지',off(stage<=1))}<b>${stage} / 120 단계</b>${btn('next','＋','line','다음 스테이지',off(stage>=120))}</div>
   <input aria-label="스테이지 선택" class="levelSlider" type="range" min="1" max="120" value="${stage}" name="arcStage">`:mode==='daily'?`<p>${today()} · 오늘은 같은 문제에 도전합니다. 일반 게임은 따로 저장됩니다.</p>`:isB?'<p>세 번 연속 터뜨리지 못하면 두 줄이 내려와요. 점선에 닿기 전까지 최고 점수에 도전하세요.</p>':`<h3>게임판 크기</h3>${choose('size',R.sizes.map(([w,h])=>w+'×'+h),level)}
   <h3>모양</h3>${choose('shape',R.shapes,shape)}
   ${mode==='timed'?choose('limit',['1분','3분','5분'],seconds):''}`}
   <p>${isB?'누르거나 좌우 키로 조준한 뒤 발사하세요. 같은 버블이 3개 이상 연결되면 터져요. 터진 버블은 100점, 천장에서 떨어진 버블은 150점입니다.':'같은 패 두 장을 직선이나 두 번 이하로 꺾이는 빈 길로 이으세요. 판 바깥쪽도 사용할 수 있어요. 막히면 무료로 다시 섞습니다. 4.5초 안에 연속으로 맞추면 보너스 점수'+(mode==='timed'?'와 1~3초':'')+'를 받아요.'}</p>
   ${mode!=='daily'&&old&&!old.outcome?'<small>새로 시작하면 진행 중인 일반 게임을 교체합니다.</small>':''}
   ${btn('begin',day?(daily.outcome?'오늘의 결과':'오늘의 도전 이어하기'):'새 게임 시작','primary')}
   ${mode==='daily'&&day&&daily.outcome?btn('retry','오늘의 문제 다시 하기','line'):''}
   ${slot!==kind&&old&&!old.outcome?btn('local','일반 게임 이어하기','line'):''}
   ${btn('room-'+kind,ic('users')+' 직원 대전 · 초대 코드','line')}
   ${btn('back','돌아가기','quiet')}</section>`;
 }

 function tiles(i,s){
  const classic=style===1;
  const body=s.board.map((v,j)=>{
   const gone=flash?.ids?.includes(j);
   if(gone)v=flash.v;
   if(v===null)return '<span class="void"></span>';
   const sel=picked.includes(j)||gone;
   const desc=classic?mahjongTypes[v]:'그림 '+(v+1);
   return btn('tile-'+j,classic?mahjong(v):pic(i,v),'piece'+(sel?' focus':'')+(gone?' hit':''),
    (Math.floor(j/s.w)+1)+'행 '+(j%s.w+1)+'열 '+desc+' 패','aria-pressed="'+!!sel+'" '+off(gone));
  }).join('');
  return `<div class="tray tiletray"><div class="arena"><div class="tilemat" style="grid-template-columns:repeat(${s.w},minmax(0,1fr));grid-template-rows:repeat(${s.h},minmax(0,1fr));aspect-ratio:${s.w}/${s.h*.972}">${body}${tileLine(flash?.path||path,s)}</div></div></div>`;
 }
 function arena(s){
  const i=theme(),b=kind==='bubble',m=race?room():null,held=race?m.phase==='hold':s.paused;
  const stat=(label,value,cls='')=>`<div class="stat ${cls}"><small>${label}</small><b>${value}</b></div>`;
  const disabled=off(held||flying||race&&blocked()||s.outcome);
  const stats=`<div class="arStats">${stat(modes[s.mode],race?m.seats.length+'인':s.mode==='stage'?pad(s.stage):fmt(s.score)+(b?'':'점'))}
   ${b?stat(s.mode==='stage'?'점수':'연속',s.mode==='stage'?fmt(s.score):s.combo)+stat('남은 발사',s.mode==='endless'?'∞':s.ammo,'left'):
   stat('남은 쌍',s.remaining,'left')+(race?stat('점수',fmt(s.score)):stat(s.seconds?'남은 시간':'경과 시간','<span data-arc-time>'+time(s)+'</span>','time'))}
   ${btn('pause',ic('pause'),'arPause','일시정지',disabled)}</div>`;
  const actions=b?`<div class="bact">${btn('swap',ic('swap')+'버블 교체','swap','',disabled)}${btn('fire',ic('fire')+'발사','fire','',disabled)}</div>
    ${race?'':`<div class="arPower">${Object.entries(powers).map(([k,n])=>btn('power-'+k,n,'','','aria-pressed="'+(power===k)+'" '+off(!s.power||flying))).join('')}</div>
     <small class="arTip">${power?{bomb:'닿은 곳과 주변 버블을 터뜨려요.',bolt:'닿은 가로줄을 모두 지워요.',wild:'가장 큰 이웃 그룹의 색으로 바뀌어요.'}[power]:s.power?'특수 버블은 한 판에 한 번 쓸 수 있어요.':'특수 버블을 사용했어요.'}</small>`}`:
   `<div class="arFaces">${btn('style-0',ic('sparkles')+'그림패',style===0?'selected':'','','aria-pressed="'+(style===0)+'"')}${btn('style-1',ic('tile')+'전통 마작패',style===1?'selected':'','','aria-pressed="'+(style===1)+'"')}</div>
    ${race?'':`<div class="actrow">${btn('hint',ic('bulb')+'힌트 '+s.hints,'','',off(!s.hints||!!path))}${btn('shuffle',ic('shuffle')+'섞기 '+s.shuffles,'','',off(!s.shuffles||s.remaining<2))}${btn('undo',ic('arrow-back-up')+'무르기','','',off(!history.length))}</div>`}`;
  const panel=`<div class="wideends"><div class="themechoose">${themes.map((t,j)=>button('theme-'+t,face(j,1)+themeNames[j],j===i?'selected':'','','aria-pressed="'+(j===i)+'"')).join('')}</div></div>`;
  const alert=`<div role="status" class="arTip">${esc(msg||(!s.turn?(b?'판을 눌러 조준한 뒤 발사하세요.':'같은 패를 두 번 이내로 꺾어 연결하세요.'):(s.combo>1?s.combo+'연속 · ':'')+fmt(s.score)+'점'))}</div>`;
  const ctl=race?'':`<div class="arNav">${btn('setup',ic('refresh')+' 모드 · 새 게임')}${btn('room-'+kind,ic('users')+' 직원 대전')}</div>`;
  const board=b?bubble(i,s,angle,swap,btn,flash?.plus,flash?.spot):tiles(i,s);
  return wrap(b?'bub':style?'classic':'pair',`<div class="playwrap"><div class="slimtop">${stats}</div>
   <div class="leftboard">${board}</div><div class="panelRight"><div class="bigtop">${assist(i,b?'bub':'pair')}${stats}</div>
    ${actions}${alert}${panel}${ctl}</div></div>`);
 }
 function result(s){
  if(P.supports(kind)){
   const success=s.winners.includes(0),title=s.outcome==='draw'?'무승부':success?'성공했어요!'+(kind==='spot'?' '+'★'.repeat(stars(s)):''):kind==='spot'?'시간이 끝났어요':'다음 판에 다시 도전해요';
   const detail=P.levelsFor(s.kind)[s.level]+' · '+clock(s.seconds?Math.min(duration(s),s.seconds*1000):duration(s))+(kind==='memory'?' · '+s.tries+'회 시도':kind==='spot'?' · 오답 '+s.miss+'회 · 힌트 '+(P.hints(s.level)-s.tips)+'회':'');
   return '<section class="sheet waiting">'+(success?celebration(title,detail):'<h2>'+title+'</h2><p>'+detail+'</p>')+ (kind==='spot'&&success?btn('nextScene','다음 그림','primary'):'')+btn('retry','다시 하기',kind==='spot'&&success?'line':'primary')+btn('setup',kind==='spot'?'그림 · 난이도 변경':'난이도 변경','line')+button('menu','게임 목록','quiet')+'</section>'+(['mafia','spot'].includes(kind)?party.display(P.project(s,0),null,false):'');
  }
  const success=s.outcome==='won';
  const title=success?kind==='bubble'?'모두 터뜨렸어요!':'모두 연결했어요!':s.seconds?'시간이 끝났어요':s.ammo?'점선에 닿았어요':'발사를 모두 썼어요';
  const detail=fmt(s.score)+'점 · '+clock(s.elapsed);
  return `<div class="sheet waiting">${success?celebration(title,detail):'<div class="friends">'+facePair()+'</div><h2>'+title+'</h2><p>'+detail+'</p>'}
   ${success&&s.mode==='stage'&&s.stage<120?btn('advance','다음 스테이지','primary'):''}
   ${btn('retry','다시 하기','line')}${btn('setup','모드 선택','line')}${button('menu','게임 목록','quiet')}</div>`;
 }
 const facePair=()=>[1,2].map(k=>`<span class="arFace">${face(theme(),k)}</span>`).join('');
 function lobby(k){
  stop();reset();kind=remote().invite?.kind||room()?.kind||k||'bubble';race=true;state=null;view='race';
  skill=difficulty(kind);recent(kind);go('arcade');channel?.pull();
 }
 function invitation(){
  const inv=remote().invite;
  return inv?`<div class="arInvitation"><h3>${esc(inv.name)}님의 ${names[inv.kind]} 초대</h3>
   <div class="choices">${btn('decline','거절','line','',off(blocked()))}${btn('accept','수락','primary','',off(blocked()))}</div></div>`:'';
 }
 function online(){
  const m=room(),err=net().error;
  if(m)kind=m.kind;
  const variant=P.supports(kind);
  const alert=err?`<div role="alert" class="notice">${esc(err)} ${btn('pull','새로고침','line')}</div>`:'';
  const desc=variant?partyHints[kind]:kind==='bubble'?'두 명에게 같은 판과 같은 순서의 버블 20개가 주어집니다. 둘 다 끝나면 점수가 높은 사람이 승리합니다.':'2~4명이 같은 그림 배치로 시작합니다. 먼저 모든 패를 연결하면 이깁니다.';
  if(!m)return alert+`<section class="sheet">${invitation()}<h2>직원 대전</h2>${choose('kind',Object.values(names),Object.keys(names).indexOf(kind))}
    <p>${desc}</p>${kind==='spot'?spotOptions(spotSettings(),btn,false):variant?partyOptions(kind,skill,btn):''}${btn('create',names[kind]+' 대전방 만들기','primary','',off(blocked()))}
    <form class="arJoin"><input name="arcCode" placeholder="초대 코드 6자리" aria-label="대전 초대 코드" maxlength="6" inputmode="numeric" pattern="[0-9]{6}" autocomplete="off" value="${esc(code)}" required><button type="submit" class="line" ${off(blocked())}>참가</button></form>
    <small>방은 5분 뒤 만료됩니다. 시작 후 30분간 진행이 없으면 대전이 종료됩니다.</small>
    ${btn('solo',names[kind]+' 혼자 하기','line')}</section>`;
  const waiting=m.phase==='wait',over=m.phase==='over',host=m.host===id,me=m.seats.find(x=>x.id===id);
  const seats=m.seats.map((x,k)=>`<div class="arPlayer"><span class="arFace">${face(theme(),k%2+1)}</span><b>${esc(x.name)}${x.id===id?' (나)':''}</b><small>${x.out?'나감':!x.online?'재접속 대기':waiting?x.id===m.host?'방장':'참가':variant?kind==='mafia'?'참여':(m.state?.points[k]||0)+(kind==='memory'?'쌍':'곳'):kind==='bubble'?fmt(x.score)+'점 · '+x.ammo+'발':x.remaining+'쌍'}</small></div>`).join('');
  const list=(net().data?.peers||[]).map((x,k)=>m.seats.some(p=>p.id===x.id)?'':`<div class="person"><b>${esc(x.name)}</b>${btn('invite-'+k,m.invited?.includes(x.id)?'초대 중':'초대','line','',off(blocked()||m.invited?.includes(x.id)))}</div>`).join('');
  const resultText=variant?(m.reason==='done'?kind==='mafia'?({town:'시민 승리',mafia:'마피아 승리',draw:'무승부'})[m.state.outcome]:kind==='spot'?'함께 모두 찾았어요!':m.winners.length>1?'무승부':m.winners.includes(id)?'내가 이겼어요!':'상대 승리':'승패 없이 종료'):'';
  const actions=waiting?`<p>${desc}</p>${variant?'<small>'+(kind==='spot'?sceneTitle(m.scene)+' · ':'')+P.levelsFor(kind)[m.level]+' · '+levelInfo(kind,m.level,m.seats.length)+'</small>':''}<strong class="code">${m.code}</strong><small>초대 코드 · ${m.seats.length} / ${m.max}명</small>
   ${host?btn('start','대전 시작','primary','',off(blocked()||m.seats.length<2)):'<p>방장이 시작하면 함께 플레이합니다.</p>'}
   ${host&&m.seats.length<m.max?'<div class="spread"><h3>접속 직원</h3>'+btn('pull',ic('refresh'),'icon','직원 목록 새로고침')+'</div>'+list:''}`:
   over?`${variant?kind==='mafia'&&m.reason==='done'?'':'<h3>'+resultText+'</h3>':m.winners.includes(id)?celebration(m.winners.length>1?'공동 우승!':'대전 승리!',fmt(me.score)+'점'):'<h3>'+esc(m.seats.filter(x=>m.winners.includes(x.id)).map(x=>x.name).join(', '))+' 승리</h3>'}
   <p>${m.reason==='left'?'상대가 대전에서 나갔습니다.':m.reason==='timeout'?'30분간 진행이 없어 종료했습니다.':'대전이 끝났습니다.'}</p>${btn('rematch','다시 초대하기','primary','',off(blocked()))}`:
   m.phase==='hold'?`<h3>대전 일시정지</h3>${host||m.pausedBy===id?btn('resume','함께 계속하기','primary','',off(blocked())):'<p>방장 또는 일시정지한 동료가 재개할 수 있어요.</p>'}`:me.done?'<p>다른 직원이 마칠 때까지 기다려 주세요.</p>':'';
  const chat=kind==='mafia'&&!waiting&&!over?'':`<div class="talk"><h3>대전 채팅</h3><div class="messages" role="log">${m.messages.map(x=>`<p><b>${esc(x.name)}</b> ${esc(x.text)}</p>`).join('')||'<small>참가자만 볼 수 있어요.</small>'}</div><form class="arSay"><input aria-label="대전 메시지" name="arcText" autocomplete="off" maxlength="160" placeholder="메시지 입력" value="${esc(text)}" required><button class="line" ${off(blocked())}>전송</button></form></div>`;
  const playing=m.phase==='play'||['mafia','spot'].includes(kind)&&over&&m.reason==='done';
  return alert+(playing&&!me.done?(variant?party.display(visibleCards(m.state),m,blocked()):arena(m.state)):'')+`<section class="sheet">${invitation()}${kind==='mafia'&&playing?'':'<div>'+seats+'</div>'}${actions}${chat}
   ${confirm?'<p>'+(variant?'나가면 모두의 게임이 승패 없이 종료됩니다.':'진행 중에 나가면 기권합니다.')+'</p><div class="choices">'+btn('cancel','취소','line')+btn('leave',variant?'종료하고 나가기':'기권하고 나가기','primary')+'</div>':btn('exit',over?'대전 결과 닫기':'대전방 나가기','quiet','',off(blocked()))}</section>`;
 }
 // A refresh (including an incoming chat) must never restart the reveal.
 function visibleCards(s){
  if(s.kind!=='memory'||s.open.length!==2)return s;
  const key=[room()?.id||slot,s.tries,s.open.join('.')].join(':');
  if(key!==peekKey){clearTimeout(hideTimer);hideTimer=0;peekKey=key;closed=false;}
  if(closed||!s.holdMs)return {...s,open:[]};
  if(!hideTimer)hideTimer=setTimeout(()=>{
   hideTimer=0;closed=true;
   if(live()&&kind==='memory')paint('arc-flip-'+s.open[1]);
  },s.holdMs+5);
  return s;
 }
 function screen(){
  if(race)return online();
  if(view==='setup'&&kind==='spot')return setupSpot(spotSettings(),btn,!!state&&!state.outcome);
  if(view==='setup')return P.supports(kind)?partySetup(kind,{level:skill,theme:theme()},btn,!!state&&!state.outcome):setup();
  if(!state)return '';
  if(state.outcome)return result(state);
  if(P.supports(kind)&&!state.paused)return party.display(visibleCards(P.project(state,0)),null,false);
  if(state.paused)return `<section class="sheet"><h2>일시정지</h2><p>${P.supports(kind)?P.levelsFor(kind)[state.level]:modes[state.mode]+' · '+fmt(state.score)+'점'} · ${time(state)}</p>${btn('resume',ic('player-play')+' 계속하기','primary')}${btn('setup','모드 · 새 게임','line')}</section>`;
  return arena(state);
 }

 function send(action,data={}){
  if(blocked())return Promise.resolve(false);
  const r=room();
  return channel.send({op:'arcade',action,room:r?.id,seq:r?.seq,...data});
 }
 function ingest(){
  composer.sync();
  const r=room(),key=r?.id||'';
  if(r?.phase==='over'&&r.state)record(r.state,r);
  if(!race)return;
  if(ident!==key){
   ident=key;pos=-1;text='';confirm=false;reset();
   if(r){kind=r.kind;recent(kind);}
  }
  if(r&&pos!==r.seq){pos=r.seq;swap=false;picked=[];path=null;}
  if(r&&r.phase!=='play')reset();
 }
 const current=()=>race?room()?.state:state;
 const canPlay=()=>live()&&!flying&&!!current()&&!current().outcome&&(race?room()?.phase==='play'&&!blocked():view==='play'&&!state.paused);
 function completed(){
  if(!P.supports(kind))state.bestCombo=Math.max(state.bestCombo||0,state.combo);
  save();tone(state.outcome==='won'||!!state.winners?.includes(0));
  if(state.outcome)record(state);
 }
 function burst(info,ms){
  clearTimeout(delay);
  if(cfg.reduced||matchMedia('(prefers-reduced-motion: reduce)').matches){flash=null;return;}
  flash=info;
  delay=setTimeout(()=>{flash=null;if(live())paint();},ms);
 }
 function fire(){
  if(!canPlay()||kind!=='bubble')return;
  const s=current(),{pts,spot}=R.trace(s,angle);
  const match=race?room():null,shot={angle,swap};
  if(spot<0)return;
  const done=()=>{
   flying=false;if(!canPlay())return;
   if(match){
    // A chat event or the opponent's shot replaces the state object.
    // Only our own sequence number determines if this shot is stale.
    if(race&&match.id===room()?.id&&match.seq===room().seq)void send('shoot',shot);
    return;
   }
   if(race||s!==current())return;
   const result=R.shoot(s,{angle,swap,power});
   if(result){swap=false;power='';burst(result,735);completed();paint('arc-fire');}
  };
  const el=root.querySelector('.loaded');
  if(cfg.reduced||!el||matchMedia('(prefers-reduced-motion: reduce)').matches){done();return;}
  clearTimeout(delay);flash=null;flying=true;
  const path=pts.concat([R.hex(spot)]),dist=[0];
  path.slice(1).forEach(([x,y],k)=>dist.push(dist[k]+Math.hypot(x-path[k][0],y-path[k][1])));
  const duration=Math.max(100,Math.min(350,dist.at(-1)/4));
  el.animate(path.map(([x,y],k)=>({left:x/9+'%',top:y/11.9+'%',offset:dist[k]/dist.at(-1)})),{duration,fill:'forwards'});
  delay=setTimeout(done,duration);
 }
 function tile(n){
  const s=current();if(!canPlay()||kind!=='links'||s.board[n]==null)return;
  msg='';path=null;flash=null;
  const a=picked[0];
  if(picked.length!==1||a===n){picked=a===n&&picked.length===1?[]:[n];paint('arc-tile-'+n);return;}
  const route=R.link(s,a,n);
  if(!route){msg=s.board[a]===s.board[n]?'길이 막혀 있어요. 다른 패를 선택하세요.':'같은 그림의 패를 찾아보세요.';picked=[n];paint('arc-tile-'+n);return;}
  const effect={ids:[a,n],v:s.board[n],path:route};picked=[];
  if(race){burst(effect,310);void send('match',{a,b:n});return;}
  history.push({board:s.board.slice(),remaining:s.remaining,turn:s.turn,score:s.score,seconds:s.seconds,combo:s.combo,last:s.last,refreshes:s.refreshes});
  const res=R.pair(s,a,n,s.elapsed);
  if(!res){history.pop();if(s.outcome){completed();paint();}return;}
  if(res.mixed)msg='연결할 패가 없어 무료로 다시 섞었어요.';
  else burst(effect,310);
  completed();paint();
 }
 function aim(el,e){
  if(!canPlay()||kind!=='bubble')return;
  const r=el.getBoundingClientRect(),x=(e.clientX-r.left)/r.width*900-450,y=1082-(e.clientY-r.top)/r.height*1190;
  if(y<75)return;
  setAngle(Math.atan2(x,y));root.querySelector('.range')?.focus({preventScroll:true});
 }
 function setAngle(value){
  angle=Math.max(-1.13,Math.min(1.13,value));flash=null;save();paint();
 }
 function guide(el,event){spotGuide(el,event?aimPoint(el,event):null);}
 function spot(el,e){
  if(!canPlay()||kind!=='spot')return;
  const v=el.querySelector('.pmLandscape').viewBox.baseVal;
  const point=e.detail?aimPoint(el,e):(cursor||{x:v.x+v.width/2,y:v.y+v.height/2});
  const s=current();
  if(s.found.includes(P.locate(s.scene,point.x,point.y)))return;
  if(race){void send('find',{target:point});return;}
  tick();
  if(state.outcome){paint();return;}
  if(P.move(state,0,'find',point,random)){
   if(state.seconds&&duration(state)>=state.seconds*1000)state.outcome='lost';
   completed();paint(el.dataset.m);
  }
  if(!e.detail&&cursor){
   const scene=root.querySelector('.pmScene');if(scene)spotGuide(scene,cursor);
  }
 }
 function keydown(e){
  if(P.supports(kind)&&canPlay()&&e.key.startsWith('Arrow')){
   const board=e.target.closest('.pmTray,.pmScene,.pmPeople');
   if(!board)return;
   if(kind==='spot'){e.preventDefault();cursor=steer(board,e,cursor);return;}
   const cells=Array.from(board.querySelectorAll('button'));
   const cols=kind==='memory'?current().cols:3;
   const step={ArrowLeft:-1,ArrowRight:1,ArrowUp:-cols,ArrowDown:cols}[e.key];
   if(!step)return;
   e.preventDefault();
   for(let i=cells.indexOf(e.target)+step;i>=0&&i<cells.length;i+=step){
    if(!cells[i].disabled){cells[i].focus();break;}
   }
   return;
  }
  if(kind!=='bubble'||!canPlay())return;
  if(['ArrowLeft','ArrowRight'].includes(e.key)){
   e.preventDefault();setAngle(angle+(e.key==='ArrowLeft'?-1:1)*(e.shiftKey ? .08 : .026));root.querySelector('.range')?.focus({preventScroll:true});
  }else if(e.key===' '&&!e.target.closest('button')){e.preventDefault();fire();}
 }
 function command(raw){
  const k=raw.slice(4),[a,x]=k.split('-'),i=+x;
  if(a==='group'){group=i;paint();return;}
  if(a==='fav'){
   const set=new Set(db.get('favorites',[]));if(set.has(x))set.delete(x);else set.add(x);
   db.set('favorites',[...set]);paint();return;
  }
  if(a==='daily'){open(x,'daily');return;}
  if(a==='room'||a==='race'){lobby(x||kind);return;}
  if(a==='pull'){channel?.pull();return;}
  if(kind==='mafia'&&['ask','doubt','trust','plan'].includes(a)){
   if(!canPlay())return;
   const s=current(),target=party.selection;
   const data={phrase:a,target,channel:a==='plan'?'team':'day',round:s.round};
   if(race){void send('say',{...data,nonce:uid()});return;}
   if(P.speak(s,0,data)){save();paint(raw);}
   return;
  }
  if(P.supports(kind)){
   if(kind==='spot'&&['album','gallery','pace','random'].includes(a)){
    if(a==='gallery'&&P.spots[i])selectScene(i);
    if(a==='album'&&album!==i&&i>=0&&i<=2)selectScene([0,4,12][i]);
    if(a==='random')scene=-1;
    if(a==='pace')challenge=i===1;
    paint(raw);return;
   }
   if(a==='nextScene'&&!race&&kind==='spot'&&state?.outcome){
    restoreSpot(state);selectScene((scene+1)%P.spots.length);fresh(kind,'free');return;
   }
   if(a==='difficulty'&&P.levelsFor(kind)[i]){skill=i;db.set('difficulty-'+kind,skill);paint();return;}
   if(!race&&['retry','begin'].includes(a)){
    if(a==='retry'){skill=state.level;if(kind==='spot')restoreSpot(state);}
    fresh(kind,'free');return;
   }
   if(['reveal','big','sector','pick','flip','vote','clue'].includes(a)){
    if(!canPlay())return;
    if(a==='flip'&&hideTimer)return;
    if(['sector','big','clue'].includes(a))cursor=null;
    if(party.extras(a,i,race?current():P.project(state,0))){paint(raw);return;}
    const target=a==='vote'?party.selection:i;
    if(race){void send(a,{target});return;}
    tick();
    if(state.outcome){paint();return;}
    if(P.move(state,0,a,target,random)){completed();paint(raw);}
    return;
   }
  }
  if(race){
   const r=room(),invite=remote().invite;
   if(a==='kind'){kind=Object.keys(names)[i]||'bubble';skill=difficulty(kind);paint();return;}
   if(a==='solo'){open(kind);return;}
   if(a==='exit'&&r&&['play','hold'].includes(r.phase)){confirm=true;paint();return;}
   if(a==='cancel'){confirm=false;paint();return;}
   if(a==='exit'||a==='leave'){void send('leave').then(ok=>{if(ok&&live()&&race&&!room())go('menu');});return;}
   if(a==='create'){void send(a,kind==='spot'?{kind,level:skill,scene}:{kind,level:skill});return;}
   if(a==='invite'){void send(a,{to:net().data?.peers?.[i]?.id});return;}
   if(a==='accept'||a==='decline'){if(invite)void send(a,{room:invite.room});return;}
   if(['start','pause','resume','rematch'].includes(a)){void send(a);return;}
  }else{
   if(a==='setup'){stop();if(kind==='spot')restoreSpot(state);backView=view;view='setup';mode=state.mode;stage=state.stage;paint();return;}
   if(a==='back'){view=backView||'play';paint();return;}
   if(a==='mode')mode=['stage',...kind==='bubble'?['endless']:['free','timed'],'daily'][i];
   if(a==='size')level=i;
   if(a==='shape')shape=i;
   if(a==='limit')seconds=i;
   if(a==='next'||a==='prev')stage=Math.max(1,Math.min(120,stage+(a==='prev'?-1:1)));
   if(a==='begin'){if(mode==='daily')open(kind,'daily');else fresh(kind,mode,stage);return;}
   if(a==='local'){restore(kind);return;}
   if(a==='advance'){fresh(kind,'stage',state.stage+1);return;}
   if(a==='retry'){
    if(view!=='setup'&&kind==='links'){level=state.level;shape=state.shape;seconds=state.limit??1;}
    fresh(kind,view==='setup'?'daily':state.mode,state.stage);return;
   }
   if(view==='setup'){paint();return;}
   tick();
   if(state?.outcome){paint();return;}
   if(a==='pause'||a==='resume'){state.paused=a==='pause';stop();save();paint();return;}
  }
  if(!canPlay())return;
  if(kind==='bubble'){
   if(a==='swap')swap=!swap;
   if(a==='fire'){fire();return;}
   if(!race&&a==='power'&&state.power)power=power===x?'':x;
  }else{
   if(a==='tile'){tile(i);return;}
   if(a==='style'){style=i;db.set('tile-style',i);paint();return;}
   if(race)return;
   if(a==='hint'&&path||a==='shuffle'&&state.remaining<2)return;
   flash=null;picked=[];path=null;msg='';
   if(a==='undo'&&history.length){Object.assign(state,history.pop());tick();}
   if(a==='hint'&&state.hints){
    const h=R.hint(state);
    if(h){state.hints--;picked=h.ids;path=h.path;}
   }
   if(a==='shuffle'&&state.shuffles){R.shuffle(state);history=[];msg='남은 패를 다시 섞었어요.';}
  }
  save();paint(raw);
 }
 async function submit(form){
  if(form==='arJoin'){if(await send('join',{code:code.trim()}))code='';}
  if(form==='arSay'&&root.querySelector('[name=arcText][data-audience]'))return composer.submit();
  if(form==='arSay'&&text.trim()){
   const line=text;
   if(await send('say',{text:line.trim(),...kind==='mafia'?{channel:room()?.phase}:{}})&&line===text){text='';if(live())paint();}
  }
 }
 function edit(name,value){
  if(name==='arcCode')code=value;
  if(name==='arcText'&&!composer.edit(value))text=value;
  if(name==='arcStage'){stage=Number(value);root.querySelector('.levelSlider').previousElementSibling.querySelector('b').textContent=stage+' / 120 단계';}
 }
 function external(k){
  if(!race&&state&&view==='play'&&k===db.prefix+'board-'+slot){
   elapsedFrom=null;stop();view='';state=null;return true;
  }
  return false;
 }
 return {newEntries,roomButtons,status,menu,stats,open,recent,screen,stop,sync,command,aim,keydown,guide,spot,ingest,submit,edit,external,lobby,
  title:()=>themeNames[theme()]+' '+names[kind],online:()=>race};
}

