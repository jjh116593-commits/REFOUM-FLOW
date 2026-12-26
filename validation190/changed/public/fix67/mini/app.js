import {createArcadeUI} from './arcade.js';
import {waveSprite} from './arcade-art.js';
import {catalogue,pushPrefs} from './catalog.js';
import './rules.js';
import {icons as I} from './icons.js';
const R=globalThis.RFGameRules;
const themes={cozy:'포근한',lunch:'도시락',night:'별밤',wave:'파도섬'};
const levels=['입문','쉬움','보통','어려움','전문가'],ais=['쉬움','보통','어려움'];
const file=name=>new URL('./'+name,import.meta.url).href;
const esc=value=>String(value??'').replace(/[<>&"']/g,c=>({'<':'&lt;','>':'&gt;','&':'&amp;','"':'&quot;',"'":'&#39;'}[c]));
const uid=()=>Array.from(crypto.getRandomValues(new Uint32Array(3)),x=>x.toString(16).padStart(8,'0')).join('');
const today=()=>new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Seoul'}).format(new Date());
const clock=ms=>[Math.floor(ms/60000),Math.floor(ms/1000)%60].map(n=>String(n).padStart(2,'0')).join(':');
const art=(name,cls='')=>name.startsWith('wave-')?waveSprite(name.slice(5),cls):`<img decoding="async" draggable="false" class="${cls}" src="${file(name+'.webp')}" alt="">`;
const button=(cmd,text,cls='',label='',attr='')=>`<button type="button" data-m="${cmd}" class="${cls}" ${label?'aria-label="'+esc(label)+'" title="'+esc(label)+'"':''} ${attr}>${text}</button>`;
const ico=(key,name,label)=>button(key,I[name],'icon',label);
const off=b=>b?'disabled':'';
const choice=(cmd,list,sel)=>`<div class="choices">${list.map((item,i)=>button(cmd+i,item,'opt','','aria-pressed="'+(i===sel)+'"')).join('')}</div>`;
function preferences(id){
 const prefix='refoum-mini-165:'+encodeURIComponent(id)+':';
 let offline=false;
 const get=(name,fallback)=>{try{const raw=localStorage.getItem(prefix+name);return raw?JSON.parse(raw):fallback;}catch{return fallback;}};
 const set=(name,data)=>{try{localStorage.setItem(prefix+name,JSON.stringify(data));}catch{offline=true;}};
 const pref={theme:'cozy',sound:false,reduced:false,auto:true,ai:1,level:2,rule:'free',...get('config',{})};
 if(!get('config',null)){
  const aliases={warm:'cozy',picnic:'lunch',bento:'lunch',star:'night',starry:'night',1:'cozy',2:'lunch',3:'night'};
  for(const key of ['refoum-gomoku-theme:'+id,'refoum-gomoku-theme-v1:'+id,'refoum-omok-theme:'+id,'refoum-gomoku:'+id]){
   try{const raw=localStorage.getItem(key);if(!raw)continue;
    let prior=raw;try{prior=JSON.parse(raw);}catch{}
    const old=prior?.theme??prior;
    const theme=aliases[old]||old;
    if(Object.hasOwn(themes,theme)){pref.theme=theme;break;}
   }catch{}
  }
  set('config',pref);
 }
 if(!Object.hasOwn(themes,pref.theme))pref.theme='cozy';
 return {prefix,pref,get,set,get offline(){return offline;}};
}
export function mountMini(host,{id,channel,back,onFailure=()=>{},ready=()=>true}){
 if(!id)throw Error('직원 계정이 필요합니다.');
 if(typeof FontFace==='function'&&![...document.fonts].some(f=>f.family==='RFNumbers')){
  const font=new FontFace('RFNumbers','url("'+file('nunito.woff2')+'")',{weight:'300 950',display:'swap'});
  document.fonts.add(font);font.load().catch(()=>{});
 }
 const root=host.shadowRoot||host.attachShadow({mode:'open'});
 const db=preferences(id),cfg=db.pref;
 const firstRank=()=>({wins:0,solved:0,best:{},today:'',perfect:0,online:0,completed:[]});
 let records={...firstRank(),...db.get('records',{})};
 let g=db.get('go',null),p=db.get('puzzle',null),daily=db.get('daily',null),dailyMode=false;
 let page='menu',pane='',active=false,visible=false,focus=112,blink=-1,notice='',onlineCell=null,roomKey='',lastPly=-1;
 let finished='',task=null,workId=0,load='',tip=null,interval=0,t0=null,audio=null,net={},draft='',code='',voice=false,queued=false,ended=false;
 let talkId='',inviteUntil=0;
 const pic=(key,cls='')=>art(cfg.theme+'-'+key,cls);
 const current=()=>dailyMode?daily:p;
 const find=sel=>root.querySelector(sel);
 const all=sel=>[...root.querySelectorAll(sel)];
 const playing=()=>active&&visible&&!document.hidden&&ready()&&!ended&&host.isConnected;
 const room=()=>net.data?.room;
 const self=()=>room()?.black.id===id?1:2;
 const ongoing=m=>m&&m.phase!=='over';
 const kind=()=>page==='sudoku'?'스도쿠':page==='menu'?'미니게임':'오목';
 function savePuzzle(){
  if(current())db.set(dailyMode?'daily':'puzzle',current());
 }
 function saveBoard(){if(g)db.set('go',g);}
 function writeSettings(){
  db.set('config',cfg);
  if(!channel)return;
  const change=++settingChange;preferencePending=true;
  void pushPrefs(channel,id,cfg).then(ok=>{
   if(change!==settingChange)return;
   preferencePending=false;
   if(ok){remote=JSON.stringify(channel.data?.travel?.prefs);return}
   if(!ok){notice='이 기기에 저장했습니다. 다른 PC와의 동기화를 다시 확인하세요.';if(playing())paint();}
  });
 }
 function updateRecords(key,won=false){
  if(!key||records.completed.includes(key))return;
  records.completed=[key,...records.completed].slice(0,80);
  if(key.startsWith('su:')){
   const s=current();records.solved++;
   if(!R.totalErrors(s)&&!s.hints)records.perfect++;
   const ms=Math.max(1000,Math.round(s.elapsed));
   records.best[s.level]=Math.min(records.best[s.level]??Infinity,ms);
   if(dailyMode)records.today=s.date;
  }else if(won){records.wins++;if(key.startsWith('net:'))records.online++;}
  db.set('records',records);
 }
 function tick(){
  const s=current(),now=performance.now();
  if(t0!==null&&s){s.elapsed+=Math.max(0,now-t0);t0=now;}
 }
 function clocks(){
  const s=current();
  const on=playing()&&page==='sudoku'&&s&&!s.paused&&!s.done&&!pane&&!load;
  if(!on&&t0!==null){tick();t0=null;savePuzzle();}
  if(on&&t0===null)t0=performance.now();
  const waiting=playing()&&page==='online'&&['code','invite'].includes(room()?.phase);
  if((on||waiting)&&!interval)interval=setInterval(()=>{
   if(!playing()){suspend();return;}
   if(t0!==null){tick();const label=find('[data-clock]');if(label)label.textContent=clock(current().elapsed);savePuzzle();}
   const countdown=find('[data-deadline]');
   if(countdown){const left=inviteUntil-Date.now();countdown.textContent=clock(Math.max(0,left+999));if(left<=0&&inviteUntil){inviteUntil=0;channel?.pull();}}
  },1000);
  if(!on&&!waiting){clearInterval(interval);interval=0;}
 }
 function stopAudio(){if(audio){audio.close().catch(()=>{});audio=null;}}
 function tone(win=false){
  if(!cfg.sound||!playing())return;
  try{
   audio??=new AudioContext();
   if(audio.state==='suspended')audio.resume().catch(()=>{});
   const start=audio.currentTime;
   (win?[523,659,784]:[page==='sudoku'?590:340]).forEach((hz,i)=>{
    const osc=audio.createOscillator(),gain=audio.createGain(),t=start+.093*i;
    osc.frequency.value=hz;gain.gain.setValueAtTime(.032,t);gain.gain.exponentialRampToValueAtTime(.0001,t+.11);
    osc.connect(gain);gain.connect(audio.destination);osc.start(t);osc.stop(t+.12);
   });
  }catch{}
 }
 function stopWork(){workId++;task?.terminate();task=null;load='';}
 function work(name,args,callback){
  if(task||!playing())return;
  const stamp=++workId;
  const failed=()=>{
   if(stamp!==workId)return;
   stopWork();notice='계산을 마치지 못했습니다. 다시 시도해 주세요.';paint();
  };
  try{
   task=new Worker(file('worker.js'));load=name;
   task.onerror=failed;
   task.onmessage=e=>{
    if(stamp!==workId)return;
    if(e.data.error){failed();return;}
    stopWork();
    if(!playing())return;
    callback(e.data.result);
   };
   task.postMessage({task:name,args});paint();
  }catch{failed();}
 }
 function suspend(){
  if(!visible)return;
  arc.stop();opening++;if(page==='travel')registry.entry('travel').suspend();
  visible=false;tick();t0=null;savePuzzle();saveBoard();stopWork();stopAudio();clocks();
 }
 function schedule(){
  if(!playing()||page!=='go'||!g||g.done||g.pair||g.moves.length%2!==1||pane||task)return;
  const n=g.moves.length;
  work('reply',[g.moves,g.ai,g.rule],cell=>{
   if(page==='go'&&n===g.moves.length&&!g.done){
    if(cell<0){g.done=true;g.winner=1;saveBoard();paint();return;}
    place(cell,true);
   }
  });
 }
 function go(next){
  tick();t0=null;savePuzzle();saveBoard();stopWork();stopAudio();
  arc.stop();opening++;if(page==='travel'&&next!=='travel')registry.entry('travel').suspend();
  page=next;pane='';notice='';tip=null;blink=-1;
  if(page==='online')channel?.pull();
  paint();host.scrollTop=0;find('.game')?.scrollIntoView({block:'nearest'});schedule();
 }
 function freshGo(mode){
  g={id:uid(),pair:mode==='pair',moves:[],rule:cfg.rule,ai:cfg.ai,done:false,focus:112,selected:null};
  focus=112;go('go');
 }
 function freshSudoku(which){
  const date=today(),dailyGame=which==='daily',reset=which==='reset';
  const level=reset?current().level:dailyGame?2:cfg.level;
  const seed=reset?current().seed:dailyGame?'seoul:'+date:uid();
  const oldDate=reset?current().date:null;
  tick();t0=null;savePuzzle();stopWork();pane='';notice='';
  work('puzzle',[level,seed,reset?current().given:null],s=>{
   dailyMode=dailyGame||!!oldDate;
   if(dailyMode){s.date=oldDate||date;daily=s;}else p=s;
   tip=null;go('sudoku');
  });
 }
 function number(n,isHint=false){
  const s=current();if(!s||s.done||s.paused||load||pane)return;
  tick();const before=s.errors;
  if(!isHint&&n&&s.pencil&&!s.values[s.idx]&&!R.canNote(s,n)){
   notice='같은 행, 열 또는 3×3 영역에 이미 있는 숫자예요.';paint('sq-'+s.idx);return;
  }
  if(!R.playNumber(s,n,{hint:isHint,hintCounted:tip?.step===2,check:cfg.auto}))return;
  blink=s.idx;tip=null;notice=s.errors>before?'다른 숫자를 확인해 보세요.':'';
  if(s.done){t0=null;updateRecords('su:'+s.seed);finished=s.seed;}
  savePuzzle();tone(s.done);paint('sq-'+s.idx);
 }
 function hintStep(){
  const s=current();if(!s||s.done||s.paused||load)return;
  if(tip?.error){notice=tip.why;paint();return;}
  if(tip?.step===2){number(s.answer[s.idx],true);return;}
  if(tip){tip.step=2;paint('hint');return;}
  work('hint',[{idx:s.idx,values:s.values,answer:s.answer}],reply=>{
   tip=R.showHint(s,reply);
   if(!tip){paint();return;}
   notice='';savePuzzle();paint('hint');
   find('.hint:not(.tool)')?.scrollIntoView({block:'nearest'});
  });
 }
 function place(cell,cpu=false){
  if(g.done||!cpu&&!g.pair&&g.moves.length%2)return;
  const result=R.outcome(g.moves,cell,g.rule);
  if(result.error){notice=result.error;paint();return;}
  g.moves.push(cell);g.selected=null;g.focus=cell;focus=cell;g.line=result.line;
  g.done=!!(result.line||result.draw);
  if(g.done){g.winner=result.line?1+(g.moves.length-1)%2:0;updateRecords('go:'+g.id,g.winner===1&&!g.pair);finished=g.id;}
  notice='';blink=cell;saveBoard();tone(g.done);paint('pt-'+cell);schedule();
 }
 function takeBack(){
  if(!g||g.done||!g.moves.length)return;
  stopWork();g.moves.splice(-(g.pair||g.moves.length%2?1:2));g.selected=null;g.focus=g.moves.at(-1)??112;
  focus=g.focus;notice='';saveBoard();paint('pt-'+focus);
 }
 function gameHead(){
  if(page==='menu'&&!pane)return '';
  const title=page==='arcade'?arc.title():page==='travel'?'두근두근 세계여행':page==='menu'?'미니게임':themes[cfg.theme]+' '+kind();
  return `<div class="head"><div>${button('work',I['chevron-left']+'업무로','work')}</div>
   ${button('theme',title+I['chevron-down'],'title',title+' 테마 선택','aria-expanded="'+(pane==='theme')+'"')}
   <div>${page!=='menu'?ico('menu','home','게임 선택'):''}${ico('sound',cfg.sound?'volume':'volume-off',cfg.sound?'효과음 끄기':'효과음 켜기')}</div></div>`;
 }
 const worldNames=['세계 도시','세계 나라','대한민국','우주 탐험','판타지 왕국','바닷속 탐험'],modeNames=['초고속','일반','여유','세계 대장정'];
 let trip,opening=0,filter=0,search='',remote,preferencePending=false,settingChange=0;
 const arc=createArcadeUI({id,cfg,db,button,esc,uid,today,clock,root,channel,net:()=>net,go,paint,
  live:()=>playing()&&!pane&&page==='arcade',tone,celebration});
 const registry=catalogue([
  ...arc.newEntries(),
  ...['bubble','links'].map((k,i)=>({id:k,name:i?'사천성':'버블팡',order:i+1,modes:3,cover:()=>'',launch:()=>arc.open(k),suspend:arc.stop,status:()=>arc.status(k)})),
  {id:'go',name:'오목',order:10,modes:3,cover:()=>art('cover-go'),launch:()=>input('go'),suspend:stopWork,
   status(){const live=ongoing(room()),has=g&&!g.done&&(g.moves.length||g.selected!==null);
    return [live?'직원 대전 · '+(room().phase==='play'?room().moves.length+'수':'초대 중'):has?(g.pair?'한 기기 2인':'AI '+ais[g.ai])+' · '+g.moves.length+'수':'AI · 직원 대전',live||has];}},
  {id:'su',name:'스도쿠',order:20,modes:1,cover:()=>art('cover-su'),launch:()=>input('su'),suspend:savePuzzle,
   status(){const day=daily?.date===today()&&!daily.done;return [p&&!p.done?levels[p.level]+' · '+clock(p.elapsed):day?'오늘의 문제 · '+clock(daily.elapsed):'9×9 · 난이도 5단계',p&&!p.done||day];}},
  {id:'travel',name:'두근두근 세계여행',order:30,modes:3,cover:()=>'<i class="jPlane"></i>',launch:()=>visit(),suspend:()=>trip?.leave(),
   status(){const t=net.data?.travel,m=t?.room;return [m?[worldNames[m.map],modeNames[m.mode],m.phase==='lobby'?'준비 중':m.phase==='over'?'결과':m.round+'/'+m.rounds+'R',m.size+'인'].join(' · '):t?.invitations?.length?'받은 초대 '+t.invitations.length+'건':'2~4인 · 4가지 모드',!!m||!!t?.invitations?.length];}}
 ]);
 async function visit(){
  const turn=++opening;
  try{
   const j=await import('./journey.js');
   if(turn!==opening||!playing())return;
   trip??=j.journey({modes:modeNames,id,button,esc,uid,art,cfg,channel,paint,back,icons:I,tone,go,visible:()=>playing()&&page==='travel',celebration});
   trip.ingest(net);go('travel');channel.pull();
  }catch{go('menu');notice='여행을 열 수 없어요. 다시 시도하세요.';paint();}
 }
 function menu(){
  const all=registry.list(),many=all.length>=6,canGo=g&&!g.done&&g.moves.length;
  const inDay=daily?.date===today()&&!daily.done;
  const shown=all.filter(t=>!many||(!filter||(filter&t.modes))&&t.name.replaceAll(' ','').includes(search.replaceAll(' ','')));
  const lookup=many?'<div class="jSearch"><input name="findGame" placeholder="게임 검색" aria-label="게임 검색" value="'+esc(search)+'">'+choice('filter-',['전체','혼자','함께'],filter)+'</div>':'';
  return arc.menu(all,shown,lookup,`${canGo&&ongoing(room())?button('resume-go','AI · 한 기기 오목 이어하기','row'):''}
  ${p&&!p.done&&inDay?button('resume-su','일반 스도쿠 이어하기','row'):''}
  ${room()?.phase==='over'?button('online','최근 직원 대전 결과 보기','row'):''}`);
 }

 function hero(){
  return cfg.theme==='lunch'?pic('a','garden'):`<div class="friends">${pic('a')}${pic('b')}</div>`;
 }
 function sheet(){
  if(!pane)return '';
  let body='',title='';
  if(pane==='challenges'){
   title='오늘의 도전';body=button('arc-daily-bubble','오늘의 버블팡','line')+button('arc-daily-links','오늘의 사천성','line')+button('daily','오늘의 스도쿠'+(records.today===today()?' ✓':''),'line');
  }else if(pane==='codes'){
   title='초대 코드';body=arc.roomButtons()+button('arc-room-bubble','버블팡 · 2인','line')+button('arc-room-links','사천성 · 2~4인','line')+button('online','오목 · 직원 대전','line')+button('travel','두근두근 세계여행','line');
  }else if(pane==='theme'){
   title='공통 테마';
   body=`<p>모든 게임에 함께 적용됩니다. 진행 중인 판은 그대로 유지됩니다.</p><div class="themes">${Object.entries(themes).map(([key,label])=>button('theme-'+key,
    `<span>${art(key+'-1')}${art(key+'-2')}</span><b>${label}</b>${key===cfg.theme?'<em>사용 중</em>':I['chevron-right']}`,
    'select '+key,'','aria-pressed="'+(key===cfg.theme)+'"')).join('')}</div>`;
  }else if(pane==='stats'){
   title='내 기록과 배지';
   body=`<p>오목 ${records.wins}승 · 스도쿠 ${records.solved}회 완성</p>
   <div class="awards">${[[records.wins,'첫 승'],[records.online,'동료 대전 승리'],[records.solved,'퍼즐 완성'],[records.perfect,'실수·힌트 없이'],[records.today,'오늘의 도전']].map(([ok,label])=>`<span class="${ok?'earned':''}">${I.medal}${label} ${ok?'획득':'미획득'}</span>`).join('')}</div>
   <h3>스도쿠 개인 최고 기록</h3>${levels.map((l,k)=>`<p class="spread">${l}<b>${records.best[k]?clock(records.best[k]):'–'}</b></p>`).join('')}<small>오목과 스도쿠 기록은 이 기기의 내 계정에 저장됩니다.</small>`;
   body+=arc.stats();
   const t=net.data?.travel?.stats;
   if(t)body+=`<h3>세계여행 · ${t.wins}승 / ${t.finished}회 완주</h3><small>${t.wins?"우승 배지 · ":""}첫 여행 완주 배지</small>`+["초고속","일반","여유","세계 대장정"].map((k,i)=>`<p class="spread">${k}<b>${t.best[i]||"–"} 코인</b></p>`).join("");
  }else if(pane==='settings'){
   title='게임 설정';
   body=`<p>업무 알림의 소리 설정은 그대로 유지됩니다.</p>${[['sound','게임 효과음'],['reduced','애니메이션 최소화'],['auto','스도쿠 자동 검사']].map(([k,v])=>button('toggle-'+k,`<span>${v}</span><b>${cfg[k]?'켬':'끔'}</b>`,'switch','','aria-pressed="'+!!cfg[k]+'"')).join('')}
    <p>자동 검사를 끄면 중복만 표시합니다. 실수 횟수는 완성 후에 공개합니다. 힌트는 추천 칸을 볼 때 한 번씩 집계합니다.</p>`;
  }else if(pane==='go'){
   title='새 대국';
   body=`<h3>규칙</h3>${choice('rule-',['자유룰','렌주룰'],+(cfg.rule==='renju'))}
    <p>${cfg.rule==='renju'?'선공은 정확히 다섯 개, 후공은 다섯 개 이상 이으면 이깁니다. 선공의 삼삼·사사·장목은 금수입니다.':'가로·세로·대각선으로 다섯 개 이상 이으면 승리합니다.'}</p>
    <h3>AI 난이도</h3>${choice('ai-',ais,cfg.ai)}
    ${g&&!g.done&&g.moves.length?'<p>새 AI 대전이나 한 기기 대전을 시작하면 기존 판이 바뀝니다.</p>':''}
    ${button('ai','AI와 대국 시작','primary')}${button('online','직원과 대전 · 초대 코드','line')}${button('pair','한 기기에서 둘이서','line')}`;
  }else if(pane==='su'){
   title='새 스도쿠';
   body=`<h3>난이도</h3>${choice('level-',levels,cfg.level)}
   <p>${p&&!p.done?'새 문제를 시작하면 진행 중인 일반 퍼즐이 교체됩니다.':'가로, 세로, 3×3 영역에 1부터 9까지 한 번씩 채우세요.'}</p>
   ${button('new-su','새 문제 시작','primary')}${button('daily','오늘의 스도쿠','line')}
   ${page==='sudoku'?button('reset-su','이 문제 처음부터 다시 풀기','line'):''}${button('settings',I.settings+' 자동 검사 설정','line')}`;
  }else if(pane==='resign'){
   title='기권하고 나갈까요?';body='<p>상대의 승리로 대국이 끝납니다. 업무로 돌아가면 대국을 유지할 수 있어요.</p>'+button('resign','기권하고 나가기','primary');
  }
  return `<section class="sheet" role="region" aria-label="${title}"><div class="spread"><h2>${title}</h2>${ico('close','x','닫기')}</div>${body}${button('close','돌아가기','quiet')}</section>`;
 }


 function celebration(text,extra){
  return `<div class="yay" role="status">${pic(1)}<div><strong>${text}</strong><small>${extra}</small></div>${pic(2)}
    ${Array.from({length:14},(_,i)=>`<i style="--x:${i*7+2}%;--d:${(i*27)%138}ms;--h:${i*43}">${i%3?'':I.sparkles}</i>`).join('')}</div>`;
 }
 function sudoku(){
  const s=current();if(!s)return menu();
  const index=s.idx,value=s.values[index],paused=s.paused,done=s.done;
  const stats=`<div class="stats">${button('su-options',levels[s.level],'level','난이도와 새 문제')}<i></i><span>${cfg.auto||done?'실수 '+R.totalErrors(s):'검사 끔'}</span><i></i><span>${I.stopwatch}<b data-clock>${clock(s.elapsed)}</b></span>${done?'':ico('pause',paused?'player-play':'player-pause',paused?'계속 풀기':'일시정지')}</div>`;
  const puzzle=`<div class="frame"><div class="squares" role="group" aria-label="스도쿠 9행 9열">${R.tiles.map(i=>{
   const n=s.values[i],given=!!s.given[i];
   const clash=R.duplicates(s,i),bad=n&&!given&&(clash||cfg.auto&&s.answer[i]!==n||tip?.error&&tip.i===i);
   const cls=['sq',given?'given':'fill',R.peers[index].includes(i)?'peer':'',value&&n===value?'same':'',bad?'bad':'',i===index?'selected':'',tip?.i===i?'lit':'',blink===i?'pop':'',R.row(i)%3===2?'bottom':'',R.col(i)%3===2?'right':''].join(' ');
   const notes=R.digits.filter(k=>s.notes[i]&(1<<k));
   const display=n?String(n):notes.length?`<span class="pencil">${R.digits.map(k=>`<i>${notes.includes(k)?k:''}</i>`).join('')}</span>`:'';
   const label=(R.row(i)+1)+'행 '+(R.col(i)+1)+'열 '+(n?((given?'기본 ':'입력 ')+n+(bad?' 오류':'')):notes.length?'메모 '+notes.join(','):'빈칸');
   return button('sq-'+i,display,cls,'','aria-label="'+label+'" aria-pressed="'+(i===index)+'" tabindex="'+(i===index?0:-1)+'" '+off(done||paused));
  }).join('')}</div>${paused?'<div class="pause">'+button('pause',I['player-play']+' 계속 풀기','primary')+'</div>':''}</div>`;
  const tools=`<div class="tools">${[['undo','arrow-back-up','되돌리기'],['clear','eraser','지우기'],['pencil','pencil','메모'],['hint','bulb','힌트']].map(([cmd,icon,label])=>button(cmd,I[icon]+label,'tool '+cmd,'',(cmd==='pencil'?'aria-pressed="'+s.pencil+'" ':'')+off(paused||done||!!load||cmd==='undo'&&!s.undo.length||cmd==='clear'&&(s.given[index]||!s.values[index]&&!s.notes[index])))).join('')}</div>`;
  const clue=tip?`<div class="hint">${pic(1)}<div>${esc(tip.error||tip.step===2?tip.why:(R.row(index)+1)+'행 '+(R.col(index)+1)+'열을 살펴보세요.')}${tip.error?button('clear','틀린 수 지우기','line'):button('hint',tip.step===1?'이유 보기':'정답 입력','line')}</div>${ico('hideTip','x','힌트 닫기')}</div>`:'';
  const pad=`<div class="pad">${R.digits.map(k=>button('key-'+k,k,'key','숫자 '+k,off(paused||done||!!load))).join('')}</div>`;
  const complete=done?celebration(dailyMode?'오늘의 도전 성공!':'스도쿠 완성!',clock(s.elapsed)+' · 실수 '+R.totalErrors(s)+' · 힌트 '+s.hints):'';
  return `<div class="layout sudoku ${paused?'paused':''}">${puzzle}<div class="rightZone"><div class="info">${hero()}${stats}</div>
   <div class="actions">${dailyMode?'<small class="day">오늘의 스도쿠 · '+s.date+'</small>':''}
   ${done?complete:tools+(paused?'':clue)+pad}
   ${button('su-options',I['circle-plus']+'새 게임','new')}</div></div></div>`;
 }
 function lobby(){
  const users=net.data?.peers||[];
  return `<section class="sheet"><h2>직원과 대전</h2>${choice('rule-',['자유룰','렌주룰'],+(cfg.rule==='renju'))}
   ${button('create',I['user-plus']+'초대 코드 만들기','primary','',off(net.pending))}
   <form class="join"><input aria-label="초대 코드" name="code" inputmode="numeric" autocomplete="off" pattern="[0-9]{6}" maxlength="6" placeholder="초대 코드 6자리" value="${esc(code)}" required>
   <button type="submit" class="line" ${off(net.pending)}>참여</button></form>
   <div class="spread"><h3>접속 직원 ${users.length}명</h3>${ico('reload','refresh','직원 목록 새로고침')}</div>
   ${users.map((u,i)=>`<div class="person">${pic(i%2+1)}<b>${esc(u.name)}</b>${button('invite-'+i,u.busy?'대국 중':'초대','line',u.name+' 초대',off(u.busy||net.pending))}</div>`).join('')||'<p>접속한 동료가 있으면 바로 초대할 수 있습니다.</p>'}
   <p>초대는 2분 동안 유효합니다. 초대한 직원이 먼저 둡니다.</p>${button('menu','게임 선택으로','quiet')}</section>`;
 }
 const rulesText=m=>m.rule==='renju'?'렌주룰':'자유룰';
 function invitation(m){
  const mine=self()===1,them=mine?m.white:m.black;
  const pending=off(net.pending);
  const end={declined:mine?'상대가 거절했습니다.':'초대를 거절했습니다.',expired:'초대 시간이 지났습니다.',cancelled:'초대를 취소했습니다.',idle:'30분간 착수가 없어 종료했습니다.'}[m.reason];
  return `<section class="sheet waiting">${hero()}<h2>${end|| (m.phase==='code'?'초대 코드':esc(them.name)+(mine?'님의 응답을 기다리고 있어요.':'님이 대국을 신청했어요.'))}</h2>
   ${end?button('dismiss','직원 목록','primary','',pending):`${m.code?`<b class="code">${m.code}</b><p>상대 직원에게 코드를 알려 주세요.</p>`:''}
   <p>${rulesText(m)} · ${mine?'선공':'후공'} · 남은 시간 <b data-deadline>${clock(m.remaining+999)}</b></p>
   <div class="choices">${mine?button('cancel','초대 취소','line','',pending):button('decline','거절','line','',pending)+button('accept','수락','primary','',pending)}</div>`}
   ${button('menu','게임 선택으로','quiet')}</section>`;
 }
 function talk(m){
  return `<section class="talk"><div class="spread"><h3>대국 채팅</h3><small>두 사람에게만 표시</small></div>
   <div class="messages" role="log" aria-label="대국 메시지">${m.messages.map(post=>`<div class="${post.color===self()?'mine':'other'}">${pic(post.color)}<span>${esc(post.text)}</span><time>${new Date(post.at).toLocaleTimeString('ko-KR',{hour:'2-digit',minute:'2-digit',hour12:false})}</time></div>`).join('')||'<small>대국 상대에게 인사를 건네 보세요.</small>'}</div>
   ${m.phase==='play'?`<form class="say"><input aria-label="대국 메시지" name="talk" autocomplete="off" placeholder="메시지 입력" maxlength="160" value="${esc(draft)}" required><button type="submit" class="primary" ${off(net.pending)}>전송</button></form>`:''}</section>`;
 }
 function grid(m,selected,allowed,side){
  const board=R.position(m.moves),tail=m.moves.at(-1),line=m.line;
  const pos=i=>((i%15+.5)/15*100)+'% '+((Math.floor(i/15)+.5)/15*100)+'%';
  let stroke='';
  if(line){
   const a=line[0],b=line.at(-1),[left,top]=pos(a).split(' '),x=b%15-a%15,y=Math.floor(b/15)-Math.floor(a/15);
   stroke=`<span class="victory" style="left:${left};top:${top};width:${Math.hypot(x,y)/15*100}%;transform:rotate(${Math.atan2(y,x)}rad)"></span>`;
  }
  return `<div class="frame"><div class="crosses" role="group" aria-label="오목판 15줄">${Array.from(board,(c,i)=>{
   const star=[3,11].includes(i%15)&&[3,11].includes(Math.floor(i/15))||i===112;
   const cls=['pt',star?'dot':'',tail===i?'last':'',selected===i?'picked':'',blink===i?'pop':'',line?.includes(i)?'win':'',c?'occupied':''].join(' ');
   const name=String.fromCharCode(65+i%15)+(Math.floor(i/15)+1)+' '+(c?c===1?'선공':'후공':'빈 자리')+(tail===i?' 마지막 착수':'');
   return button('pt-'+i,c?pic(c):selected===i?pic(side,'ghost'):'',cls,'','aria-label="'+name+'" aria-pressed="'+(selected===i)+'" aria-disabled="'+(!allowed||!!c)+'" tabindex="'+(focus===i?0:-1)+'"');
  }).join('')}${stroke}</div></div>`;
 }
 function gomoku(live){
  const m=live?room():g;
  if(!m)return live?lobby():menu();
  if(live&&(m.phase==='code'||m.phase==='invite'||['cancelled','declined','expired','idle'].includes(m.reason)))return invitation(m);
  const done=live?m.phase==='over':m.done,side=m.moves.length%2+1,me=live?self():1;
  const can=!done&&!load&&!(live?net.pending||net.down||side!==me:!m.pair&&side===2);
  const selected=live?onlineCell:m.selected;
  const names=live?[m.black.name,m.white.name]:m.pair?['1P','2P']:['나','AI'];
  const status=done?(m.winner?names[m.winner-1]+' 승리':'무승부'):m.pair?names[side-1]+' 차례':side===me?'내 차례':live?'상대 차례':'AI 차례';
  const player=k=>`<div class="side">${pic(k)}<div><b>${esc(names[k-1])}</b><small>${k===1?'선공':'후공'}${live&&k===me?' · 나':''}</small></div></div>`;
  const result=done?(m.winner===me||m.pair?celebration(esc(status),m.reason==='resign'?'상대 기권':m.moves.length+'수 · '+rulesText(m)):`<div class="yay">${pic(m.winner||2)}<b>${m.winner?'아쉬운 패배':'무승부'}</b></div>`):'';
  const forbidden=can&&selected!=null&&side===1&&m.rule==='renju'?R.outcome(m.moves,selected,m.rule).error:'';
  const confirm=button('put',pic(side)+(forbidden||'여기 두기'),'primary put',forbidden||'여기 두기',off(!can||selected==null||!!forbidden));
  return `<div class="layout gomoku">${grid(m,selected,can,side)}<div class="rightZone"><div class="info">${hero()}<div class="faces">${player(1)}<span role="status">${esc(status)}</span>${player(2)}</div></div>
   <div class="actions">${result}<div class="caption">${rulesText(m)} · ${m.moves.length}수 ${live?(m.online?'':'· 상대 재접속 대기'):m.pair?'· 한 기기 2인':'· AI '+ais[m.ai]}</div>
    ${!done?confirm:''}
    ${live?(done?`<div class="choices">${button('dismiss','나가기','line')}${button('again','재대국 신청','primary','',off(net.pending||!m.online))}</div>`:button('resignAsk','기권 및 나가기','quiet'))+talk(m):
      `<div class="choices">${done?button('again-local',I.refresh+'다시 하기','line'):button('undo-go',I['arrow-back-up']+'한 수 무르기','quiet','',off(!m.moves.length))}${button('go-options',I['circle-plus']+'새 대국','quiet')}</div>`}
   </div></div></div>`;
 }


 const surface=document.createElement('section');
 surface.className='game';surface.setAttribute('aria-label','미니게임');
 const style=document.createElement('link');style.rel='stylesheet';style.href=file('games.css');
 const extra=style.cloneNode();extra.href=file('arcade.css');
 const partyStyle=style.cloneNode();partyStyle.href=file('party.css');
 const mafiaStyle=style.cloneNode();mafiaStyle.href=file('mafia190.css');
 root.replaceChildren(style,extra,partyStyle,mafiaStyle,surface);
 function paint(target=''){
  if(!active||ended)return;
  clocks();arc.sync();
  if(voice){queued=true;return;}
  const old=root.activeElement,keyboard=old?.matches(':focus-visible'),field=old?.getAttribute('name'),cursor=old?.selectionStart;
  const log=find('.messages'),nearEnd=!log||log.scrollHeight-log.scrollTop-log.clientHeight<24,scroll=log?.scrollTop;
  const live=page==='online';
  const msg=(live?net.error:'')||notice||(db.offline?'이 기기에 저장할 공간을 확인해 주세요.':'');
  surface.dataset.theme=cfg.theme;surface.dataset.page=page;
  surface.classList.toggle('reduce',!!cfg.reduced);
  const body=pane?sheet():load==='puzzle'?'<div class="sheet" role="status">정답을 확인하고 있어요…</div>':page==='menu'?menu():page==='arcade'?arc.screen():page==='travel'?trip.screen():page==='sudoku'?sudoku():gomoku(live);
  surface.innerHTML=gameHead()+(msg?`<div class="notice" role="alert">${esc(msg)}</div>`:'')+'<div class="fit-view">'+body+'</div>';
  if(page==="travel")trip.clock(root);
  blink=-1;
  const dest=find('.messages');
  if(dest)dest.scrollTop=nearEnd?dest.scrollHeight:scroll;
  if(field&&['talk','code','findGame','tripCode','tripText','arcCode','arcText'].includes(field)){
   const n=find('input[name='+field+']');
   if(n){n.focus({preventScroll:true});if(cursor!=null)n.setSelectionRange(cursor,cursor);}
  }else{
   const k=target||old?.dataset?.m;
   if(k){
    let next=all('button[data-m]').find(b=>b.dataset.m===k);
    if(next?.disabled&&next.matches('.pmCard,.pmSpot')&&keyboard){
     const cells=Array.from(next.parentNode.querySelectorAll('button')),index=cells.indexOf(next);
     next=cells.slice(index+1).concat(cells.slice(0,index)).find(b=>!b.disabled);
    }
    next?.focus({preventScroll:true});
   }
  }
 }
 function openPanel(key){
  tick();t0=null;savePuzzle();stopWork();tip=null;notice='';pane=key;paint('close');host.scrollTop=0;
  if(key)find('.sheet')?.scrollIntoView({block:'nearest'});
  else schedule();
 }
 function chooseCell(i){
  const s=current();
  if(!s||s.paused||s.done||load)return;
  tip=null;notice='';s.idx=i;savePuzzle();paint('sq-'+i);
 }
 function selectPoint(i){
  const live=page==='online',match=live?room():g;
  if(!match||!playing()||match.moves.includes(i)||load||live&&(match.phase!=='play'||self()!==match.moves.length%2+1||net.pending)||!live&&(g.done||!g.pair&&g.moves.length%2))return;
  focus=i;notice='';if(live){onlineCell=i;channel.clear();}else{g.selected=i;g.focus=i;saveBoard();}
  paint('pt-'+i);
 }
 function day(){
  if(daily?.date===today()){tick();t0=null;savePuzzle();dailyMode=true;go('sudoku');}
  else freshSudoku('daily');
 }
 function input(cmd){
  if(!playing())return;
  if(cmd.startsWith('filter-')){filter=+cmd.slice(7);paint();return;}
  if(cmd.startsWith('arc-')){arc.command(cmd);return;}
  if(cmd==='codes'||cmd==='challenges'){openPanel(cmd);return;}
  if(cmd==='travel'){void visit();return;}
  if(cmd.startsWith('t-')){void trip?.command(cmd).catch(()=>{notice='여행 상태를 확인해 주세요.';channel.pull();paint();});return;}
  if(cmd==='work'){back();return;}
  if(cmd==='menu'){go('menu');return;}
  if(cmd==='theme'){openPanel(pane==='theme'?'':'theme');return;}
  if(cmd==='close'){openPanel('');return;}
  if(cmd.startsWith('theme-')){
   cfg.theme=cmd.slice(6);writeSettings();openPanel('');return;
  }
  if(cmd==='sound'||cmd.startsWith('toggle-')){
   const key=cmd==='sound'?'sound':cmd.slice(7);cfg[key]=!cfg[key];
   writeSettings();if(key==='sound'){if(cfg.sound)tone();else stopAudio();}paint(cmd);return;
  }
  if(['settings','stats'].includes(cmd)){openPanel(cmd);return;}
  if(cmd==='go'){
   if(ongoing(room()))go('online');
   else if(g&&!g.done&&(g.moves.length||g.selected!==null)){focus=g.focus;go('go');}
   else openPanel('go');return;
  }
  if(cmd==='resume-go'){focus=g.focus;go('go');return;}
  if(cmd==='su'||cmd==='resume-su'){
   if(p&&!p.done){dailyMode=false;go('sudoku');}
   else if(daily?.date===today()&&!daily.done)day();
   else openPanel('su');return;
  }
  if(cmd==='go-options'||cmd==='su-options'){openPanel(cmd.slice(0,2));return;}
  if(cmd==='daily'){day();return;}
  if(cmd==='new-su'||cmd==='reset-su'){freshSudoku(cmd==='new-su'?'normal':'reset');return;}
  if(cmd==='ai'||cmd==='pair'){freshGo(cmd);return;}
  if(cmd==='again-local'){cfg.rule=g.rule;cfg.ai=g.ai;writeSettings();freshGo(g.pair?'pair':'ai');return;}
  if(cmd.startsWith('level-')||cmd.startsWith('ai-')||cmd.startsWith('rule-')){
   const [k,v]=cmd.split('-');cfg[k]=k==='rule'?(+v?'renju':'free'):+v;writeSettings();paint(cmd);return;
  }
  if(cmd==='online'){go('online');return;}
  if(cmd.startsWith('pt-')){selectPoint(+cmd.slice(3));return;}
  if(cmd==='put'){
   if(page==='online'){
    const r=room();
    if(r?.phase==='play'&&onlineCell!==null&&!net.pending)channel.send({op:'move',room:r.id,cell:onlineCell,ply:r.moves.length});
   }else if(g.selected!==null)place(g.selected);
   return;
  }
  if(cmd==='undo-go'){takeBack();return;}
  if(page==='online'){
   if(!channel||net.pending)return;
   const r=room();
   if(cmd==='reload')channel.pull();
   if(cmd==='create')channel.send({op:'create',rule:cfg.rule});
   if(cmd.startsWith('invite-')){const peer=net.data?.peers[+cmd.slice(7)];if(peer)channel.send({op:'invite',rule:cfg.rule,to:peer.id});}
   if(cmd==='resignAsk'){openPanel('resign');return;}
   if(cmd==='again'&&r)channel.send({op:'invite',to:(self()===1?r.white:r.black).id,rule:r.rule});
   if(r&&['cancel','dismiss','accept','decline','resign'].includes(cmd)){
    pane='';
    channel.send({op:cmd,room:r.id}).then(ok=>{if(ok&&cmd==='resign'&&active)go('menu');});
   }
   return;
  }
  if(page!=='sudoku')return;
  if(cmd.startsWith('sq-')){chooseCell(+cmd.slice(3));return;}
  if(cmd.startsWith('key-')){number(+cmd.slice(4));return;}
  if(cmd==='clear'){number(0);return;}
  if(cmd==='hint'){hintStep();return;}
  if(cmd==='hideTip'){tip=null;paint();return;}
  const s=current();if(!s||s.done)return;
  if(cmd==='pause'){tick();t0=null;s.paused=!s.paused;tip=null;stopWork();}
  else if(s.paused||load)return;
  if(cmd==='undo'){R.undo(s);tip=null;}
  if(cmd==='pencil'){s.pencil=!s.pencil;tip=null;}
  notice='';savePuzzle();paint(cmd);
 }
 function guard(fn){try{return fn();}catch(error){suspend();active=false;onFailure(error);}}
 surface.addEventListener('pointermove',e=>{
  if(e.pointerType==='touch')return;
  const el=e.target.closest('.pmScene');
  if(el&&!el.disabled)arc.guide(el,e);
 });
 surface.addEventListener('pointerout',e=>{
  const el=e.target.closest('.pmScene');
  if(el&&!el.contains(e.relatedTarget))arc.guide(el,null);
 });
 surface.addEventListener('click',e=>{
  const scene=e.target.closest('.pmScene');
  if(scene){e.stopPropagation();if(!scene.disabled)guard(()=>arc.spot(scene,e));return;}
  if(e.target.closest('.range')&&!e.target.closest('button')){guard(()=>arc.aim(e.target.closest('.range'),e));return;}
  const b=e.target.closest('button[data-m]');if(!b||b.disabled||b.getAttribute('aria-disabled')==='true')return;
  e.stopPropagation();guard(()=>{const item=registry.entry(b.dataset.m);if(item){arc.recent(item.id);item.launch();}else input(b.dataset.m);});
 });
 surface.addEventListener('input',e=>{
  if(e.target.name==='findGame'){search=e.target.value;paint();return;}
  arc.edit(e.target.name,e.target.value);
  trip?.edit(e.target.name,e.target.value);
  if(e.target.name==='talk'){draft=e.target.value;talkId='';}
  if(e.target.name==='code')code=e.target.value;
 });
 surface.addEventListener('compositionstart',()=>voice=true);
 surface.addEventListener('compositionend',()=>{voice=false;if(queued){queued=false;setTimeout(()=>paint(),0);}});
 surface.addEventListener('submit',async e=>{
  e.stopPropagation();e.preventDefault();
  if(!playing()||voice)return;
  if(page==='arcade'&&!arc.online()){await arc.submit(e.target.className);return;}
  if(net.pending||!channel)return;
  if(page==='arcade'){await arc.submit(e.target.className);return;}
  if(page==='travel'){await trip.submit(e.target.className);return;}
  if(e.target.className==='join'){
   if(await channel.send({op:'join',code:code.trim()}))code='';
  }else if(room()?.phase==='play'&&draft.trim()){
   const text=draft,roomId=room().id;
   if(!talkId)talkId=uid();
   const ok=await channel.send({op:'say',room:roomId,text:text.trim(),nonce:talkId});
   if(ok&&draft===text&&room()?.id===roomId){draft='';talkId='';paint();find('input[name=talk]')?.focus({preventScroll:true});}
  }
 });
 surface.addEventListener('keydown',e=>{
  e.stopPropagation();if(e.isComposing||e.keyCode===229||e.ctrlKey||e.altKey||e.metaKey)return;
  if(e.key==='Escape'){e.preventDefault();guard(()=>pane?openPanel(''):page==='menu'?back():go('menu'));return;}
  if(e.target.matches('input')||pane||!playing())return;
  if(page==='arcade'){guard(()=>arc.keydown(e));return;}
  const su=page==='sudoku';
  if(su&&/^[1-9]$/.test(e.key)){e.preventDefault();number(+e.key);return;}
  if(su&&['Delete','Backspace','0'].includes(e.key)){e.preventDefault();number(0);return;}
  if(su&&e.key.toLowerCase()==='m'){e.preventDefault();input('pencil');return;}
  const delta={ArrowUp:[0,-1],ArrowDown:[0,1],ArrowLeft:[-1,0],ArrowRight:[1,0]}[e.key];
  const cell=e.target.closest('.pt,.sq');
  if(!delta||!cell)return;
  e.preventDefault();
  const n=su?9:15,i=+cell.dataset.m.slice(3),x=i%n+delta[0],y=Math.floor(i/n)+delta[1];
  if(x<0||x>=n||y<0||y>=n)return;
  const j=y*n+x;
  if(su)chooseCell(j);else{focus=j;paint('pt-'+j);}
  root.activeElement?.scrollIntoView({block:'nearest',inline:'nearest'});
 });
 function ingest(state){
  const prevTheme=cfg.theme;
  net=state;arc.ingest();
  const serverPref=state.data?.travel?.prefs;
  if(!preferencePending&&!state.pending&&serverPref&&remote!==JSON.stringify(serverPref)){
   remote=JSON.stringify(serverPref);
   for(const k of ['theme','sound','reduced','auto'])cfg[k]=serverPref[k];
   db.set('config',cfg);if(!cfg.sound)stopAudio();
  }
  trip?.ingest(state);
  const m=room();
  if(roomKey!==(m?.id||'')){
   roomKey=m?.id||'';lastPly=-1;onlineCell=null;draft='';talkId='';code='';focus=112;
   if(page==='online')pane='';
  }
  if(m){
   if(m.phase==='invite'||m.phase==='code')inviteUntil=Date.now()+m.remaining;
   if(m.moves.length!==lastPly){
    if(lastPly>=0&&playing()&&page==='online'){blink=m.moves.at(-1);tone(!!m.winner);}
    lastPly=m.moves.length;onlineCell=null;focus=m.moves.at(-1)??112;
   }
   if(m.phase==='over'){
    if(pane==='resign')pane='';
    if(m.winner&&m.winner===self())updateRecords('net:'+m.id,true);
   }
  }
  if(playing()&&(prevTheme!==cfg.theme||page==='arcade'&&arc.online()&&!pane||page==='online'||page==='travel'||page==='menu'&&!pane))paint();
 }
 const offNet=channel?.subscribe(s=>guard(()=>ingest(s)));
 function restore(){
  if(!preferencePending)Object.assign(cfg,db.get('config',{}));records=db.get('records',records);
  g=db.get('go',g);p=db.get('puzzle',p);daily=db.get('daily',daily);
  if(page==='go'&&g)focus=g.focus;
 }
 function awake(){
  if(!active||ended||!ready()||document.hidden||!host.getClientRects().length){suspend();return;}
  if(host.clientHeight>0)host.style.setProperty('--rf-game-height',host.clientHeight+'px');
  if(visible)return;
  restore();visible=true;paint();schedule();channel?.pull();
 }
 function updates(e){
  if(!e.key?.startsWith(db.prefix))return;
  if(arc.external(e.key)&&page==='arcade'){go('menu');return;}
  if(e.key===db.prefix+'config'){Object.assign(cfg,db.get('config',{}));if(!cfg.sound)stopAudio();if(playing())paint();}
  else if(e.key===db.prefix+'records')records=db.get('records',records);
  else if(playing()&&((e.key.endsWith(':go')&&page==='go')||(page==='sudoku'&&e.key.endsWith(dailyMode?':daily':':puzzle')))){
   // Another window took over this local board. Release the clock and the AI without writing over it.
   t0=null;stopWork();restore();page='menu';pane='';notice='다른 창에서 진행한 기록을 불러왔습니다.';paint();clocks();
  }else restore();
 }
 surface.addEventListener('toggle',e=>{if(e.target.matches('.jHistory'))trip?.history(e.target.open);},true);
 const watcher=new ResizeObserver(awake);
 watcher.observe(host);
 document.addEventListener('visibilitychange',awake);window.addEventListener('pagehide',suspend);
 window.addEventListener('pageshow',awake);window.addEventListener('storage',updates);
 return {
  show(target){active=true;if(target==='race'){awake();arc.lobby();return;}if(target==='travel'){awake();void visit();return;}if(target==='online'){arc.stop();if(page==='travel')trip?.leave();tick();savePuzzle();t0=null;stopWork();pane='';page='online';}if(visible)paint();else awake();},
  hide(){suspend();active=false;},awake,
  destroy(){suspend();active=false;ended=true;offNet?.();watcher.disconnect();document.removeEventListener('visibilitychange',awake);
   window.removeEventListener('pagehide',suspend);window.removeEventListener('pageshow',awake);window.removeEventListener('storage',updates);root.replaceChildren();}
 };
}
