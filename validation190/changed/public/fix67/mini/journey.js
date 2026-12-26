// Only invited human seats can enter a room. The browser renders server decisions.
const destinations=[
 ['세계 도시','서울 도쿄 방콕 하노이 런던 파리 로마 베를린 토론토 뉴욕 리우 쿠스코 제주 시드니 카이로 두바이 삿포로 나폴리 리스본 빈 오슬로 마드리드 베이징 홍콩 경주 도하 뭄바이 아테네'],
 ['세계 나라','한국 일본 태국 베트남 영국 프랑스 이탈리아 독일 캐나다 미국 브라질 페루 아이슬란드 호주 이집트 아랍에미리트 중국 몽골 인도 네팔 캄보디아 필리핀 스페인 포르투갈 멕시코 아르헨티나 칠레 쿠바'],
 ['대한민국','서울 부산 경주 전주 제주 여수 군산 춘천 강릉 인천 대구 속초 울릉도 통영 수원 광주 울산 안동 포항 태안 양양 담양 담양읍 순천 무주 공주 평창 대전'],
 ['우주 탐험','달 화성 토성 우주정거장 목성 금성 수성 해왕성 베가 시리우스 알타이르 북극성 오리온 페가수스 은하수 플레이아데스 혜성 고리성운 명왕성 타이탄 유로파 안드로메다 소행성대 천왕성 이오 루나기지 지구 카시오페이아'],
 ['판타지 왕국','구름성 마법도서관 용의숲 별호수 요정마을 버섯숲 달빛탑 사탕섬 바람언덕 거울연못 무지개성 황금들판 달의신전 소원의샘 마법학교 하늘정원 보물동굴 은빛숲 눈꽃성 시간의문 수정정원 신비한우물 인어호수 웃음마을 해님궁전 초록계곡 푸른숲 여왕의성'],
 ['바닷속 탐험','산호정원 해저유적 고래만 진주섬 불가사리숲 심해기지 다시마숲 거북바위 소라동굴 해파리성 돌고래섬 용궁 인어마을 조개해변 흰수염바다 빙하항구 물결정원 등대섬 거품마을 해마골목 푸른협곡 해초마을 비밀암초 난파선 보물섬 무지개만 해류터널 달빛산호']
].map(([label,names])=>({label,names:names.split(' ')}));
const times=['4분 48초','8분','20분','30분'];
const rounds=[[12,8,6],[15,10,8],[30,20,15],[36,24,18]];
const hues=['#137965','#ac4814','#8742b6','#1166b8'];
const seconds=ms=>Math.max(0,Math.ceil(ms/1000));
const minsec=n=>Math.floor(n/60)+':'+String(n%60).padStart(2,'0');
// SVG pips also work when the installed Windows fonts have no dice glyphs.
const die=n=>`<b><svg viewBox="0 0 24 24" aria-hidden="true">${[[4],[0,8],[0,4,8],[0,2,6,8],[0,2,4,6,8],[0,2,3,5,6,8]][n-1].map(k=>`<circle cx="${5+k%3*7}" cy="${5+Math.floor(k/3)*7}" r="2.2" fill="currentColor"/>`).join('')}</svg></b>`;
const spot=(k,x,y)=>`${100*(k%x)/(x-1)}% ${100*Math.floor(k/x)/(y-1)}%`;
const landmark=(r,t)=>{
 if(t.kind==='mail')return 22;
 if(t.kind!=='land')return 23;
 return r.map<2?t.place%16:r.map===2?[0,13,1,3,12,7][t.place%6]:16+2*(r.map-3)+t.place%2;
};
function nameOf(r,t){return t.kind==='land'?destinations[r.map].names[t.place]:({mail:'엽서',air:['공항','공항','역','우주항','선착장','항구'][r.map],start:'출발'})[t.kind];}
export function journey({modes,id,button,esc,uid,art,cfg,channel,paint,back,icons:I,tone,go,visible,celebration}){
 const ride=()=>`<i class="jPlane jRide" style="background-position:${spot(r.map,3,2)}" role="img" aria-label="${['경비행기','여권 비행기','관광 열차','탐사선','열기구','잠수정'][r.map]}"></i>`;
 const estimate=(mode,size)=>mode===1&&size<4?'7분 30초':times[mode];
 const setup={mode:1,map:0,size:2,bots:1,skill:2};
 let panel='',chat='',code='',net={},r,until=0,timer,selected=-1,awayQueued=false,chatPending=false;
 let passport=-1,nextPull=0,setupRules=false;
 const a=(cmd,text,cls='line',disabled=false)=>button('t-'+cmd,text,cls,'',disabled?'disabled':'');
 const avatar=i=>i<2||cfg.theme==='wave'?art(cfg.theme+'-'+(i+1),'jAvatar'):`<i class="jAvatar passenger" style="background-position:${spot(({cozy:3,lunch:5,night:7})[cfg.theme]+i-2,3,3)}"></i>`;
 const choose=(key,list,start=0)=>`<div class="jChoice">${list.map((x,i)=>button('t-'+key+':'+(i+start),x,'opt','','aria-pressed="'+(setup[key]===i+start)+'"')).join('')}</div>`;
 const tr=()=>net.data?.travel;
 const me=()=>r?.seats.find(s=>s.id===id);
 const mine=()=>r?.seats[r.turn]?.id===id;
 const multi=()=>r?.seats.filter(s=>!s.ai&&!s.left).length>1;
 function screen(){
  if(tr()?.unavailable)return '<div class="sheet">여행 데이터를 불러오지 못했습니다.'+a('retry','다시 시도')+'</div>';
  if(!tr())return '<div class="sheet">서버 연결 확인 중…'+a('retry','다시 시도')+'</div>';
  return `<div class="journey">${net.error?'<p role="alert" class="notice">'+esc(net.error)+'</p>':''}${r?session():create()}</div>`;
 }
 function create(){
  const s=setup,m=s.mode;
  const inv=tr().invitations.map(x=>`<div class="jInvite">${esc(x.host)} 님의 초대 · ${destinations[x.map].label} · ${x.size}명<div class="jChoice">${a('accept:'+x.id,'수락','primary')+a('decline:'+x.id,'거절')}</div></div>`).join('');
  return `<div class="jSetup">${inv}
   ${cfg.theme==='wave'?'<div class="waveCrew">'+[0,1,2,3].map(avatar).join('')+'</div>':''}
   <form class="jCode"><input name="tripCode" aria-label="세계여행 초대 코드" placeholder="초대 코드 6자리" inputmode="numeric" maxlength="6" required pattern="[0-9]{6}" value="${esc(code)}"><button class="line">참가</button></form>
   <div class="spread"><h3>여행지 선택</h3><small>${destinations[s.map].names.slice(0,3).join(" → ")} …</small></div>
   <div class="jPlaces">${destinations.map((p,i)=>button('t-map:'+i,`<i class="jWorld" style="background-position:${spot(i,3,2)}"></i>${p.label}`,'jPlace','','aria-pressed="'+(s.map===i)+'"')).join('')}</div>
   <div class="spread"><h3>게임 모드</h3><small>최대 ${estimate(m,s.size)}</small></div>${choose('mode',modes)}
   <small>${rounds[m][s.size-2]}라운드 · 턴당 ${[12,15,20,25][m]}초 · ${[20,20,28,32][m]}칸 · ${m>=2?'코스 보너스':'호텔 건설'}</small>
   <div class="spread"><h3>총인원</h3>${choose('size',['2명','3명','4명'],2)}</div>
   <div class="spread"><h3>AI 인원</h3>${choose('bots',['없음','1명','2명','3명'].slice(0,s.size))}</div>
   ${s.bots?'<div class="spread"><h3>AI 난이도</h3>'+choose('skill',['쉬움','보통','어려움'],1)+'</div>':''}
   ${a('create',(s.size-s.bots>1?'직원 '+(s.size-s.bots)+'명':'나 혼자')+(s.bots?' + AI '+s.bots+'명':'')+' · 방 만들기','primary',net.pending)}
   ${rules()}</div>`;
 }
 function rules(){
  const long=(r?.mode??setup.mode)>=2;
  return `<div class="jRules">${!r?button('t-rules',setupRules?'게임 규칙 접기':'게임 규칙 보기','quiet','','aria-expanded="'+setupRules+'"'):''}
   ${r||setupRules?`<p><b>이동</b> · 4초 뒤 자동으로 굴려 주사위 합만큼 이동합니다. 같은 눈도 추가 턴은 없습니다. 차례가 끝나면 통행료만 자동으로 냅니다.</p>
   <p><b>투자</b> · 구입 200, 통행료 80입니다. ${long?'펜션 60, 호텔 80, 랜드마크 120을 차례로 추가하면 통행료는 110, 150, 200이 됩니다. 코스 네 곳을 모두 모을 때마다 80씩 최대 240점을 받습니다.':'호텔 100을 추가하면 통행료가 160이 됩니다.'}</p>
   <p><b>자금</b> · 첫 주자는 800코인으로 시작하고 뒷순서에는 보정 금액이 더해집니다. 출발 통과와 ${nameOf({map:r?.map??setup.map},{kind:'air'})} 도착 시 각각 100코인을 받습니다.</p>
   <p><b>여행권</b> · 처음 한 장, 최대 두 장입니다. 통행료를 면제받고 한 칸 이동한 뒤 출발 보너스만 받습니다.</p>
   <p><b>엽서</b> · 7종의 확률은 같습니다. 추가 이동으로 도착해도 통행료와 보너스가 적용되며 엽서는 연달아 뽑지 않습니다. 자리 교환은 위치만 바꿉니다. 무료 건설·여행권·자리 교환이 불가능하면 60코인을 받습니다. 간식은 최대 40코인입니다.</p>
   <p><b>순위</b> · 파산 없이 마지막 라운드까지 진행합니다. 잔액과 실제 투자액${long?', 코스 보너스':''}의 합으로 정하고 동점은 공동 순위입니다. 참가자를 누르면 상세 내역을 볼 수 있어요.</p>`:''}</div>`;
 }
 function timeLabel(){
  if(r.phase==='countdown')return '재개 '+seconds(until-Date.now())+'초';
  if(r.phase==='paused')return '남은 '+seconds(r.remaining)+'초';
  const auto=r.step==='roll'&&!r.seats[r.turn].ai&&r.actionRemaining!=null;
  return (auto?'자동 굴림 ':'')+seconds(until-Date.now())+'초';
 }
 function session(){
  const host=id===r.host;
  const label=destinations[r.map].label+' · '+modes[r.mode];
  const invited=net.data.peers?.filter(p=>!r.seats.some(x=>x.id===p.id))||[];
  if(r.phase==='lobby')return `<div class="jSetup">
   <div class="jScene jWorld" style="background-position:${spot(r.map,3,2)}">${ride()}</div>
   <h3>${label} · ${r.seats.length}/${r.size}명</h3>
   <small>최대 ${estimate(r.mode,r.size)} · ${rounds[r.mode][r.size-2]}라운드 · 턴당 ${[12,15,20,25][r.mode]}초</small>
   ${r.mode>=2?'<b>저장하고 나중에 이어 할 수 있어요.</b>':''}
   ${host&&r.seats.length<r.size?`<div class="jInviteCode"><div>초대 코드 <small data-journey-code>${r.code&&r.codeRemaining!=null?minsec(seconds(until-Date.now())):''}</small><strong class="jDigits">${r.code||'만료'}</strong></div>${r.code?a('copy','복사'):''}${a('refresh','재발급','quiet')}</div>`:''}
   ${r.seats.map((s,i)=>`<div class="jGuest">${avatar(i)}<b>${esc(s.name)}</b><span>${s.id===r.host?'방장':s.ai?'AI · 준비 완료':s.ready?'준비 완료':'준비 중'}</span></div>`).join('')}
   ${host?a('start','여행 시작','primary',r.seats.length!==r.size||!r.seats.every(s=>s.ready)):a('ready',me().ready?'준비 취소':'준비 완료','primary')}
   ${a('quit','대기실 나가기','quiet')}
   ${host&&r.seats.length<r.size?'<h3>온라인 직원 초대</h3>'+(invited.map(p=>a('invite:'+encodeURIComponent(p.id),esc(p.name)+' 초대')).join('')||'<small>동료에게 위 코드를 알려 주세요.</small>'):''}
   ${multi()?talk():''}</div>`;
  if(r.phase==='over')return `<div class="jSetup">${celebration(me().rank===1?'여행 우승!':'여행 완료',label)}
    ${r.seats.filter(s=>!s.left).sort((a,b)=>a.rank-b.rank).map(s=>`<div class="jResult"><div class="spread">${avatar(s.no)}<b>${s.rank}위 ${esc(s.name)}</b><strong>${s.total} 코인</strong></div><small>잔액 ${s.cash} + 투자 ${s.invested} + 코스 ${s.bonus}</small></div>`).join('')}
    ${a('rematch',multi()?'같은 조건으로 다시 초대':'같은 조건으로 다시 하기','primary')+a('dismiss','결과 닫기')}</div>`;
  const paused=['paused','countdown'].includes(r.phase),turn=r.seats[r.turn];
  return `<div class="jBar"><b>${r.round} / ${r.rounds} 라운드</b><strong title="${esc(turn.name)}">${paused?'일시정지':mine()?'내 차례':esc(turn.name)+' 차례'}</strong><b data-journey-time>${timeLabel()}</b>${!paused?button('t-pause',I['player-pause'],'icon',multi()?'함께 일시정지 요청':'일시정지',r.vote?'disabled':''):''}</div>
   <div class="jProgress" aria-hidden="true"><i style="width:${100*r.round/r.rounds}%"></i></div>
   ${r.vote?`<div class="jInvite">${esc(r.vote.by)} 님의 정지 요청 · ${r.vote.yes.length}명 동의<div class="jChoice">${r.vote.yes.includes(id)?'':a('agree','동의','primary')}${a('reject',r.vote.yes.includes(id)?'요청 취소':'거절')}</div></div>`:''}
   <div class="jBody">${board()}<div class="jSide">
   <div class="jPlayers">${r.seats.map(player).join('')}</div>
   ${!paused&&r.step==='card'?'<p role="status" class="jNote">'+esc(r.card.story)+' · '+esc(r.card.label)+'</p>':''}
   ${paused?rest():actions(turn)}
   ${passport>=0&&!r.seats[passport].left?ledger(r.seats[passport]):''}
   <div class="jMinor">${(multi()?a('chat',I.users+' 여행 채팅','quiet'):'')+a('rules',panel==='rules'?'규칙 접기':'게임 규칙','quiet')+a('exit','나가기','quiet')}</div>
   ${panel==='exit'?exitPanel(paused):panel==='chat'&&multi()?talk():panel==='rules'?rules():paused||r.step==='card'?'':'<p class="jNote">'+esc(r.log[0])+'</p>'}
   <details class="jHistory" ${panel==='history'?'open':''}><summary>${label} · 진행 기록</summary>${r.log.map(x=>'<p>'+esc(x)+'</p>').join('')}</details>
   <small>${multi()?'나만 업무로 돌아가면 다른 사람의 게임은 계속돼요.':'업무로 돌아가면 자동으로 저장하고 멈춥니다.'}</small>
   </div></div>`;
 }
 function rest(){
  const count=r.seats.filter(s=>!s.ai&&!s.left&&s.ready).length;
  if(r.phase==='countdown')return '<strong>잠시 후 이어서 시작합니다.</strong>';
  return `<div class="jRest"><b>${esc(r.reason)}</b>${multi()?'<small>준비 '+count+'명 · '+r.seats.filter(s=>!s.ai&&!s.left).map(s=>esc(s.name)+(s.ready?' ✓':'')).join(' / ')+'</small>':''}
   ${a('resume',me().ready?'준비 취소':multi()?'이어하기 준비':'이어서 시작','primary')+a('save','저장하고 나가기')}</div>`;
 }
 function exitPanel(paused){
  return `<div class="jRest"><b>지금 여행을 나갈까요?</b>${paused?'위의 저장 버튼으로 여행을 이어갈 수 있어요.':a('pause',multi()?'함께 일시정지 요청':'일시정지')}
   ${multi()?a('delegate','내 자리를 AI에 맡기고 기권'):''}
   ${a('confirm',multi()?'소유지를 반납하고 기권':'이 여행 포기하기','quiet')+a('exit','취소','quiet')}</div>`;
 }
 function player(s){
  const rank=1+r.seats.filter(o=>!o.left&&o.total>s.total).length;
  const label=s.name+(s.left?' · 기권':` · ${rank}위 · 총점 ${s.total} · 잔액 ${s.cash} · 여행권 ${s.tickets}장 · 상세 내역`);
  const html=`${avatar(s.no)}<b>${s.no+1} · ${s.id===id?'나':esc(s.name)}</b>
   ${s.left?'기권':`<strong>${rank}위 · ${s.total}</strong><small>잔액 ${s.cash}</small>`}`;
  return button('t-passport:'+s.no,html,'jPlayer'+(s.no===r.turn?' turn':''),label,`style="--seat:${hues[s.no]}" aria-expanded="${s.no===passport}" ${s.left?'disabled':''}`);
 }
 const course=t=>Math.floor(t.place/4);
 const owned=(s,k)=>r.tiles.filter(t=>t.kind==='land'&&course(t)===k&&t.owner===s.no);
 function ledger(s){
  const count=(r.tiles.length-4)/4;
  const rows=Array.from({length:count},(_,k)=>{
   const ts=owned(s,k);
   if(!ts.length)return '';
   return `<div class="jCourse"><b>코스 ${k+1} · ${ts.length}/4</b><span>${ts.map(t=>nameOf(r,t)).join(' · ')}</span></div>`;
  });
  return `<section class="jLedger"><div class="spread"><b>${esc(s.name)} · 여행권 ${s.tickets}장</b>${a('passport:'+s.no,'닫기','quiet')}</div>
    <p>잔액 ${s.cash} + 투자 ${s.invested}${r.mode>=2?' + 코스 '+s.bonus:''} = <strong>${s.total}점</strong></p>
    ${rows.join('')||'<small>아직 구입한 여행지가 없어요.</small>'}</section>`;
 }
 function description(t){
  if(t.kind==='mail')return '여행 엽서 · 무작위 이벤트';
  if(t.kind!=='land')return (t.kind==='start'?'통과':'도착')+' 보너스 +100';
  if(t.owner<0)return '구입 200 · 통행료 80';
  return r.seats[t.owner].name+' · '+t.level+'단계'+(t.rent?' · 통행료 '+t.rent:'');
 }
 function detail(i){
  const t=r.tiles[i],s=r.seats.filter(s=>!s.left&&s.pos===i);
  const cost=t.owner>=0&&t.cost?'건설 '+t.cost+' → 통행료 '+t.nextRent:'';
  return `<div class="jDetail"><b>${nameOf(r,t)}${t.kind==='land'?' · 코스 '+(course(t)+1):''}</b>
    <p>${esc(description(t))}</p>${cost?'<p>'+cost+'</p>':''}
    ${s.length?'<small>현재 '+s.map(p=>esc(p.name)).join(' · ')+'</small>':''}
    ${a('cell:'+i,'닫기','quiet')}</div>`;
 }
 function board(){
  const side=r.tiles.length/4,n=side+1;
  return `<div class="jBoard" style="--count:${n}">
   <div class="jWorld jCenter" style="background-position:${spot(r.map,3,2)}">${selected>=0?detail(selected):ride()+(r.dice?`<div class="jDice" role="img" aria-label="주사위 ${r.dice.join(' + ')}">${r.dice.map(die).join('')}</div>`:`<strong class="jDestination">${nameOf(r,r.tiles[r.seats[r.turn].pos])} · ${destinations[r.map].label}</strong>`)}</div>
   ${r.tiles.map((t,i)=>{
    const row=i<side?0:i<2*side?i-side:i<3*side?side:4*side-i;
    const col=i<side?i:i<2*side?side:i<3*side?3*side-i:0;
    const pieces=r.seats.filter(s=>s.pos===i&&!s.left);
    const key=landmark(r,t),place=nameOf(r,t),label=place.length>3?place.slice(0,2)+'…':place;
    return button('t-cell:'+i,`<i class="jTilePic" style="background-position:${spot(key,6,4)}"></i><span>${label}</span>
    ${t.owner>=0?'<em>'+(t.owner+1)+'</em>':''}
    ${pieces.length?'<div class="jPieces">'+pieces.slice(0,2).map(p=>avatar(p.no)).join('')+(pieces.length>2?'<b>+'+(pieces.length-2)+'</b>':'')+'</div>':''}`,
     'jTile '+(r.seats[r.turn].pos===i?'here':''),
     place+' · '+description(t)+(pieces.length?' · '+pieces.length+'명':''),`aria-pressed="${selected===i}" style="grid-row:${row+1};grid-column:${col+1};--owner:${hues[t.owner]||'transparent'}"`);
   }).join('')}</div>`;
 }
 function actions(s){
  const offer=r.offer,tile=r.tiles[s.pos],name=nameOf(r,tile);
  const tag=r.dice?r.dice.join(' + ')+' · ':'';
  if(!mine())return `<p class="jWait">${esc(s.name)} · ${tag}${name}${r.step==='roll'?'에서 출발':' 도착'}</p>`;
  if(r.step==='roll')return a('roll',I.sparkles+'주사위 굴리기','primary jRoll',net.pending);
  if(['settled','card'].includes(r.step))return a('ok',tag+name+' · 확인','primary');
  if(r.step==='toll'){
   const paid=Math.min(s.cash,offer.rent),next=nameOf(r,r.tiles[(s.pos+1)%r.tiles.length]);
   return `<div class="jOffer"><b>${name} · ${esc(r.seats[offer.owner].name)}에게 통행료 ${offer.rent}</b>
   <small>지불 후 잔액 ${s.cash-paid}${s.tickets?' · 여행권 사용 시 '+next+' 이동':''}</small>
   <div class="jChoice">${a('pay',paid+' 지불','primary',net.pending)+a('ticket','여행권 '+s.tickets+'장', 'line',!s.tickets||net.pending)}</div></div>`;
  }
  const build=r.step==='buy'?'구입':r.mode<2?'호텔':['','펜션','호텔','랜드마크'][tile.level];
  const bonus=r.step==='buy'&&r.mode>=2&&s.bonus<240&&owned(s,course(tile)).length===3;
  return `<div class="jOffer"><strong>${tag}${name} ${build} · ${offer.cost}</strong>
    <small>잔액 ${s.cash} → ${s.cash-offer.cost} · 통행료 ${offer.nextRent}${bonus?' · 코스 완성 +80':''}</small>
    <div class="jChoice">${a(r.step,build+'하기','primary',net.pending)+a('pass','지나가기','line',net.pending)}</div></div>`;
 }
 function talk(){
  return `<div class="jTalk"><h3>여행 채팅</h3><div class="messages">${r.chat.map(m=>`<p><b>${esc(m.name)}</b> ${esc(m.text)}</p>`).join('')||'방에 있는 동료만 볼 수 있어요.'}</div>
  <form class="jChat"><input name="tripText" maxlength="180" placeholder="대화 입력" aria-label="여행 채팅" value="${esc(chat)}"><button class="line">전송</button></form>
  <div class="jChoice">${['😊','👏','✈️','🎲'].map(k=>a('emoji:'+k,k,'quiet')).join('')}</div></div>`;
 }
 function send(action,other={}){
  return channel.send({op:'travel',action,room:r?.id,rev:r?.rev,nonce:uid(),...other});
 }
 async function command(cmd){
  const [op,arg]=cmd.slice(2).split(':');
  if(Object.hasOwn(setup,op)){
   setup[op]=Number(arg);setup.bots=Math.min(setup.bots,setup.size-1);paint();return;
  }
  if(op==='cell'){selected=selected===+arg?-1:+arg;paint();return;}
  if(op==='passport'){passport=passport===+arg?-1:+arg;paint();host.querySelector('.jLedger')?.scrollIntoView({block:'nearest'});return;}
  if(op==='rules'&&!r){setupRules=!setupRules;paint();host.querySelector('.jRules')?.scrollIntoView({block:'nearest'});return;}
  if(op==='copy'&&r?.code){
   if(until<=Date.now()){channel.pull();return;}
   try{await navigator.clipboard.writeText(r.code);flash('초대 코드를 복사했어요.');}
   catch{
    const digits=host.querySelector('.jDigits');
    if(digits){const range=document.createRange();range.selectNodeContents(digits);const sel=window.getSelection();sel.removeAllRanges();sel.addRange(range);flash('선택한 초대 코드를 복사해 주세요.');}
   }
   return;
  }
  if(['chat','rules','exit'].includes(op)){panel=panel===op?'':op;paint();host.querySelector('.jTalk,.jRules,.jMinor+.jRest')?.scrollIntoView({block:'nearest'});return;}
  if(op==='retry'){channel.pull();return;}
  if(net.pending)return;
  if(op==='create')await send('create',setup);
  else if(op==='invite'){if(await send(op,{peer:decodeURIComponent(arg)}))flash('초대를 보냈습니다.');}
  else if(op==='accept'||op==='decline')await send(op,{room:arg});
  else if(op==='emoji')await send('say',{text:arg});
  else if(op==='confirm'||op==='delegate'){
   if(await send(op==='confirm'?'quit':op,{confirm:true})){panel='';go('menu');}
  }else if(op==='save'||op==='dismiss'){
   if(await send(op))go('menu');
  }else if(await send(op)){
   if(op==='pause')panel='';
   if(op==='quit')go('menu');
  }
 }
 function flash(msg){const n=host.querySelector('.jSetup h3');if(n){host.querySelector('.jToast')?.remove();const toast=document.createElement('small');toast.className='jToast';toast.textContent=msg;toast.setAttribute('role','status');n.after(toast);}}
 let host;
 async function submit(kind){
  if(kind==='jCode'){if(await send('join',{code:code.trim()}))code='';}
  if(kind==='jChat'&&chat.trim()&&!chatPending){
   const text=chat;chatPending=true;
   try{if(await send('say',{text})&&text===chat){chat='';paint();}}finally{chatPending=false;}
  }
 }
 function ingest(state){
  net=state;
  const next=tr()?.room;
  if(r?.id!==next?.id){panel='';selected=passport=-1;chat='';code='';}
  if(r&&next&&r.phase!==next.phase){panel='';selected=-1;}
  if(r&&next&&r.rev!==next.rev&&visible()&&(next.phase==='over'||r.step==='roll'&&next.dice))tone(next.phase==='over');
  if(next!==r){
   if(next?.step!==r?.step||next?.turn!==r?.turn)selected=-1;
   const ms=next?.phase==='lobby'?next.codeRemaining:next?.phase==='countdown'?next.countdown:next?.actionRemaining??next?.remaining;
   until=Date.now()+(ms??300000);
  }
  r=next;
  if(awayQueued&&!state.pending){awayQueued=false;if(!visible())leave();}
 }
 function leave(){
  clearInterval(timer);timer=0;
  if(net.pending){awayQueued=true;return;}
  if(r&&['play','countdown'].includes(r.phase)&&!multi()){
   void send('away');
  }
 }
 function clock(root){
  host=root;
  if(!root.querySelector('link[data-journey]')){
   const style=document.createElement('link');style.rel='stylesheet';style.dataset.journey='';
   style.href=new URL('./journey180.css',import.meta.url).href;root.append(style);
  }
  const ticking=visible()&&(['play','countdown'].includes(r?.phase)||r?.phase==='lobby'&&r.code&&r.seats.length<r.size);
  if(!ticking){clearInterval(timer);timer=0;return;}
  if(!timer)timer=setInterval(()=>{
   if(!visible()){leave();return;}
   if(!r)return;
   const el=root.querySelector('[data-journey-time]');
   if(el)el.textContent=timeLabel();
   const code=root.querySelector('[data-journey-code]');
   if(code)code.textContent=minsec(seconds(until-Date.now()));
   const now=Date.now();
   if(now>until+600&&now>nextPull&&!net.pending){nextPull=now+1800;void channel.pull();}
  },500);
 }
 function edit(field,value){if(field==='tripText')chat=value;if(field==='tripCode')code=value;}
 return {screen,command,ingest,clock,submit,edit,leave,history(open){if(open)panel='history';else if(panel==='history')panel='';}};
}
