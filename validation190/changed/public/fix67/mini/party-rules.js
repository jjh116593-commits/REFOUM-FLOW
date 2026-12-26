// Shared rules. Only project() output may leave the referee in a staff room.
(function(root){
'use strict';
const names={memory:'캐릭터 카드 뒤집기',spot:'틀린 그림 찾기',mafia:'마피아'};
const levels=['입문','쉬움','보통','어려움','전문가'];
const spotLevels=[...levels,'고수','달인','명인','전설'];
const levelsFor=k=>k==='spot'?spotLevels:levels;
const distribution=[[3,0,0],[3,1,0],[2,3,0],[2,3,1],[2,3,2],[1,4,3],[1,4,4],[1,4,5],[1,4,6]];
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
// Each contour is in illustration coordinates, shared by the referee, zoom and both drawings.
const picnic=[[58,165,21],[61,222,19],[129,248,21],[200,234,20],[273,241,20],[219,192,14],[371,191,21],[345,259,16],[436,240,20]];
const spots=[
 [[50,44,25],[146,46,22],[211,85,18],[311,44,24],[412,41,21],[67,106,20],[140,121,17],[338,111,18],[415,119,19]],
 [[53,63,24],[132,38,19],[219,60,25],[292,89,17],[362,43,21],[439,73,20],[107,123,19],[178,104,16],[379,120,18]],
 [[56,51,23],[132,83,21],[203,35,19],[267,86,16],[345,55,25],[423,44,21],[57,116,17],[313,115,16],[410,127,18]],
 [[57,53,22],[151,38,19],[219,71,21],[303,42,21],[383,50,21],[436,103,19],[52,116,16],[118,112,22],[343,116,18]]
].map(row=>row.concat(picnic));
// Coordinates in each 768 x 512 storybook panel. Per half, three large, three
// medium and three small motifs. Each entry drives the picture, hit test and recap.
const stories=[
 [
  [427,148,'sun','설산 위 해'],[631,106,'stripe','선반 담요의 술'],[146,185,'flap','덩굴 옆 나비'],
  [322,39,'heart','갈색 가방의 하트'],[193,80,'star','벽등의 별'],[560,146,'gull','오른쪽 산 위 새'],
  [470,48,'tag','초록 가방의 꼬리표'],[246,186,'bow','왼쪽 커튼 고리'],[714,100,'hands','벽시계의 바늘'],
  [208,299,'note','커피잔 위 음표'],[513,207,'daisy','강아지 모자의 꽃'],[553,282,'flower','강아지 귀의 꽃핀'],
  [421,364,'ribbon','책갈피 끈'],[634,292,'heart','쿠션의 하트'],[171,399,'biscuit','찻잔 옆 쿠키'],
  [325,285,'whisker','고양이 수염'],[688,366,'star','서랍의 별'],[557,453,'mouse','긴 의자 밑 생쥐']
 ],
 [
  [412,95,'sun','돛단배 위 해'],[65,73,'gull','왼쪽 구름 위 갈매기'],[555,108,'cloud','오른쪽 구름'],
  [273,151,'star','모자의 별 배지'],[142,162,'ribbon','유리 부표의 리본'],[723,113,'window','등대 창문'],
  [80,199,'flag','왼쪽 배의 깃발'],[371,207,'drop','물개 얼굴 옆 물방울'],[446,29,'fish','차양의 물고기 무늬'],
  [319,248,'bow','물개의 나비넥타이'],[444,449,'pearl','조개 속 진주'],[661,449,'shell','바구니 옆 조개'],
  [124,448,'fish','양동이 물고기 무늬'],[49,331,'star','밧줄에 매달린 별'],[545,242,'patch','멜빵바지 주머니'],
  [738,323,'rope','구명환 속 가로줄'],[253,399,'crown','게의 왕관'],[159,333,'leaf','레몬 잎사귀']
 ],
 [
  [384,97,'cloud','달 앞 구름'],[315,177,'star','지붕 왼쪽 별'],[725,140,'sparkles','굴뚝 옆 별무리'],
  [176,118,'flap','등나무꽃의 나비'],[138,209,'heart','가로등 하트'],[515,101,'window','버섯 지붕 창문'],
  [60,161,'star','나뭇가지 별 장식'],[610,66,'flag','굴뚝 깃발'],[456,165,'dot','지붕 흰 반점'],
  [252,249,'bow','왼쪽 토끼의 귀 리본'],[619,297,'wreath','현관문의 꽃 고리'],[464,431,'mush','오솔길 옆 버섯'],
  [394,243,'daisy','오른쪽 토끼의 꽃핀'],[283,390,'patch','보라색 앞치마 주머니'],[569,418,'snail','돌 위의 달팽이'],
  [732,289,'dot','빨간 버섯의 흰 점'],[90,367,'leaf','물뿌리개 옆 잎사귀'],[673,457,'sparkles','연못의 반짝임']
 ],
 [
  [95,64,'sun','창밖 햇살'],[295,152,'bow','선반 꽃병의 리본'],[452,153,'heart','요리사 모자 장식'],
  [616,86,'tag','딸기 사탕병의 라벨'],[144,133,'flap','창가의 나비'],[228,52,'star','탑 위의 별'],
  [681,193,'cherry','오렌지 잼 라벨'],[183,185,'note','작은 탑 아래 음표'],[510,67,'heart','가랜드 무늬'],
  [470,247,'heart','곰 볼의 하트'],[669,357,'biscuit','복숭아 위 초코 쿠키'],[362,432,'macaron','크루아상 옆 마카롱'],
  [515,425,'steam','찻주전자 김'],[359,305,'bow','케이크 받침의 리본'],[90,407,'heart','각설탕 통 무늬'],
  [237,287,'candle','케이크 왼쪽 초'],[608,311,'dot','유리 덮개의 반짝임'],[151,367,'berry','컵케이크 딸기']
 ],
 [
  [110,70,'moon','창밖 달'],[522,85,'cane','트리 지팡이 사탕'],[352,122,'stocking','진열장 양말'],
  [257,54,'star','천장 조명의 별'],[655,56,'bell','화환 속 방울'],[74,183,'snow','창문 눈 결정'],
  [409,56,'flag','배 모형 깃발'],[564,173,'bauble','트리의 파란 구슬'],[690,173,'heart','가운데 양말의 하트'],
  [206,202,'bow','레서판다의 귀 리본'],[440,218,'snow','펭귄 모자의 눈 결정'],[190,435,'gift','탁자 아래 선물'],
  [730,309,'crown','곰돌이의 왕관'],[600,286,'star','목마의 별 무늬'],[316,345,'patch','초록 선물의 라벨'],
  [374,418,'steam','기관차의 연기'],[107,371,'heart','머그잔의 하트'],[653,444,'dot','공의 흰 무늬']
 ],
 [
  [498,104,'cloud','큰 열기구 옆 구름'],[155,109,'flap','등불 위 나비'],[331,99,'kite','깃발 위 연'],
  [664,119,'star','관람차 중앙 장식'],[68,196,'heart','팝콘 가게의 하트'],[413,162,'flag','천막 위 깃발'],
  [600,74,'window','노란 곤돌라 유리창'],[233,86,'bell','벚꽃 가지의 방울'],[737,42,'gull','관람차 위 새'],
  [294,217,'star','풍선의 별'],[420,366,'heart','강아지 스카프의 하트'],[308,448,'ball','토끼 발치의 공'],
  [170,315,'bow','사과 사탕 리본'],[490,233,'daisy','강아지 모자 장식'],[647,367,'leaf','바람개비 옆 잎'],
  [535,389,'crown','가운데 오리 왕관'],[266,401,'patch','토끼 원피스 주머니'],[35,357,'bee','꽃밭의 꿀벌']
 ],
 [
  [324,115,'flap','왼쪽 유리창 나비'],[488,69,'sun','온실 지붕 너머 해'],[664,71,'bird','오른쪽 천장의 새'],
  [177,151,'daisy','왼쪽 유리 화분의 꽃'],[72,123,'orange','나무의 귤'],[399,217,'bee','밀짚모자 옆 벌'],
  [580,113,'bow','천장 화분 리본'],[242,77,'leaf','왼쪽 창틀 잎'],[446,160,'gull','튤립 위 새'],
  [362,301,'whisker','고양이 오른쪽 수염'],[488,253,'bow','햄스터의 리본'],[111,413,'snail','화분 옆 달팽이'],
  [625,361,'daisy','큰 선인장 꽃'],[313,373,'heart','정원사 앞치마 하트'],[247,285,'star','모자의 별'],
  [464,420,'bee','씨앗 봉투 옆 꿀벌'],[587,411,'berry','작은 선인장 열매'],[91,261,'flap','화분 위 노란 나비']
 ],
 [
  [355,48,'fish','수면 아래 주황 물고기'],[169,160,'bubbles','줄무늬 물고기 아래 거품'],[520,129,'star','복어 아래 불가사리'],
  [275,113,'flower','거북이 등 꽃무늬'],[695,50,'jelly','작은 해파리'],[202,59,'fish','물고기 떼의 새끼 물고기'],
  [83,60,'pearl','해초의 진주'],[410,153,'heart','거북이 볼 옆 하트'],[622,114,'bubbles','해파리 촉수 아래 거품'],
  [541,261,'specs','문어의 안경'],[170,302,'coin','보물 상자 속 금화'],[473,437,'shell','소라 옆 가리비'],
  [71,351,'fish','왼쪽 산호 옆 물고기'],[377,347,'pearl','두 번째 진주'],[666,381,'rope','닻의 밧줄'],
  [272,455,'heart','불가사리 하트 무늬'],[115,413,'bubbles','노란 산호의 거품'],[515,202,'crown','문어의 왕관']
 ]
];
// Extra albums
stories.push(...[[[327,80,"moon","고리 행성 옆의 달"],
[590,91,"star","우주선 왼쪽 별"],
[421,100,"sun","우주인의 헬멧 위 해"],
[143,82,"stripe","고리 행성의 줄무늬"],
[677,71,"heart","로켓 앞쪽의 하트"],
[520,63,"cloud","푸른 행성의 구름"],
[257,33,"sparkles","행성 고리 끝의 빛"],
[360,146,"flag","먼 산의 깃발"],
[650,137,"dot","로켓 창문의 반사광"],
[63,325,"gift","달 표면의 선물"],
[708,418,"kite","크레이터 위의 연"],
[250,173,"star","고양이 헬멧의 별"],
[457,219,"flower","강아지 이마의 꽃"],
[695,180,"patch","우주선 문 옆 표지"],
[547,368,"heart","우주복의 하트"],
[406,433,"sparkles","월석에 비친 별빛"],
[677,280,"rope","사다리 가로대"],
[202,353,"dot","고양이 소매의 단추"]],
[[425,50,"sun","농장 하늘의 해"],
[722,120,"cloud","탑 옆 구름"],
[165,95,"flap","사과나무 아래 나비"],
[312,46,"bird","가지 옆 파랑새"],
[565,56,"gull","헛간 왼쪽 새"],
[646,87,"window","헛간 다락 창문"],
[202,193,"daisy","토끼 모자의 꽃"],
[109,137,"leaf","사과나무 잎"],
[452,123,"bee","나무 앞 꿀벌"],
[694,428,"ball","트럭 앞 공"],
[324,415,"heart","과일 바구니 무늬"],
[502,292,"bow","곰의 나비넥타이"],
[657,239,"orange","트럭에 실린 귤"],
[146,428,"snail","해바라기 아래 달팽이"],
[284,190,"star","토끼 볼 위의 별"],
[492,357,"patch","곰 멜빵의 주머니"],
[383,261,"flap","트럭 옆 꽃밭 나비"],
[612,336,"dot","자동차 바퀴의 점"]],
[[413,175,"note","마이크 위 음표"],
[112,234,"heart","음반 표지 하트"],
[556,115,"star","작은 액자 속 별"],
[476,76,"sun","큰 액자의 해"],
[295,56,"bell","두 전등 사이 방울"],
[46,120,"tag","음반 가격표"],
[656,158,"ribbon","벽 기타의 리본"],
[173,188,"note","양 오른쪽 귀 옆 음표"],
[724,65,"sparkles","색소폰 위 빛"],
[510,300,"bow","여우 목도리의 리본"],
[663,453,"heart","꽃병의 하트"],
[355,405,"gift","의자 옆 선물"],
[226,168,"daisy","양 머리의 꽃"],
[254,341,"star","연주하는 기타의 별"],
[559,196,"flap","여우 귀 옆 나비"],
[107,448,"dot","맨 앞 음반의 점"],
[471,431,"patch","여우 발의 무늬"],
[682,300,"dot","턴테이블 중심의 점"]],
[[177,81,"snow","하늘에 뜬 눈 결정"],
[399,49,"moon","설산 위의 달"],
[665,166,"window","온천집 작은 창"],
[492,55,"cane","지붕 아래 사탕"],
[115,168,"bird","나뭇가지 아래 파랑새"],
[331,118,"gull","설산 앞의 새"],
[546,125,"star","왼쪽 등불의 별"],
[712,94,"heart","오른쪽 등불의 하트"],
[222,179,"stripe","수건의 줄무늬"],
[272,341,"steam","카피바라 앞의 김"],
[524,454,"orange","나무 대야 오른쪽 유자"],
[86,425,"mush","바위의 버섯"],
[595,230,"bow","원숭이 수건의 리본"],
[368,445,"heart","나무 대야의 하트"],
[679,359,"bubbles","오른쪽 바위 옆 거품"],
[235,426,"leaf","유자 위 잎"],
[412,335,"bubbles","온천 가운데 거품"],
[152,266,"flower","카피바라 귀의 꽃"]],
[[513,51,"sun","한옥 위의 해"],
[65,175,"lantern","왼쪽 창의 등불"],
[665,224,"flap","단풍잎 사이 나비"],
[247,109,"bird","기와 위의 파랑새"],
[582,66,"gull","감나무 가지 옆 새"],
[383,168,"cloud","마당 뒤 작은 구름"],
[528,148,"star","기와 장식"],
[159,210,"tag","기둥의 꼬리표"],
[327,79,"leaf","지붕 위 나뭇잎"],
[527,293,"bow","참새의 나비넥타이"],
[151,449,"heart","떡 반죽 통의 하트"],
[256,181,"daisy","호랑이 귀의 꽃"],
[579,383,"flap","참새의 한복 장식"],
[687,310,"bee","감 바구니 위 꿀벌"],
[58,349,"snail","화분 옆 달팽이"],
[382,378,"cherry","왼쪽 떡의 체리"],
[697,416,"leaf","감 위의 잎"],
[308,308,"star","호랑이 저고리의 별"]],
[[455,80,"cloud","창밖 구름"],
[520,133,"star","부엉이 위 별"],
[167,153,"flower","생쥐 귀의 꽃"],
[203,92,"heart","노란 물약병 무늬"],
[123,213,"ribbon","분홍 물약병 리본"],
[368,82,"sparkles","벽등 오른쪽 반짝임"],
[671,149,"sparkles","보라색 수정의 빛"],
[590,76,"gull","보름달 옆 새"],
[316,66,"stripe","벽등의 줄무늬"],
[615,430,"moon","수정구슬 안의 달"],
[380,411,"star","마법 솥 앞 별"],
[567,305,"bow","책 위 리본"],
[498,205,"crown","부엉이의 왕관"],
[687,270,"patch","빨간 보석 병의 라벨"],
[194,336,"heart","마법사 망토의 하트"],
[388,246,"bubbles","물약 거품"],
[77,326,"dot","책상 위 등불의 점"],
[263,449,"tag","두루마리 꼬리표"]],
[[343,121,"cloud","노을 진 구름"],
[489,66,"kite","해 위의 연"],
[77,174,"heart","파라솔 장식"],
[589,82,"gull","비행기 위 새"],
[666,146,"stripe","수상 비행기 줄무늬"],
[241,95,"flap","야자수 아래 나비"],
[445,175,"fish","햇살 아래 물고기"],
[155,49,"leaf","야자 열매의 잎"],
[694,217,"sparkles","바다의 윤슬"],
[178,319,"star","바구니 위 별"],
[685,438,"shell","파란 양동이의 가리비"],
[365,243,"flower","왼쪽 수달의 꽃"],
[571,348,"bow","오른쪽 수달의 리본"],
[431,362,"window","모래성 창문"],
[144,449,"snail","꽃 옆 달팽이"],
[438,269,"heart","모래성의 깃발 무늬"],
[269,369,"fish","목도리 아래 물고기"],
[392,430,"pearl","모래성 왼쪽 진주"]],
[[594,116,"sun","목장 위 태양"],
[228,50,"heart","파란 차양 하트"],
[65,197,"flap","꽃병 위 나비"],
[655,154,"flag","목장 건물의 깃발"],
[292,99,"star","요리사 모자의 별"],
[467,51,"stripe","하얀 차양 줄무늬"],
[147,116,"dot","유리병의 반짝임"],
[364,46,"cherry","차양의 체리"],
[710,63,"bell","차양 끝 방울"],
[242,452,"heart","딸기 그릇 장식"],
[587,240,"daisy","오리 모자 꽃"],
[434,197,"berry","아이스크림의 딸기"],
[319,303,"star","젖소 앞다리 별"],
[420,452,"macaron","유리병 옆 마카롱"],
[693,323,"flower","오리 모자 리본 장식"],
[148,317,"ribbon","콘 보관함 리본"],
[540,395,"note","오리 옆 음표"],
[42,406,"cherry","녹색 아이스크림 체리"]]]);
// A small gutter keeps neighboring pictures out of the SVG crop.
const radii=[19,19,19,15,15,15,11,11,11];
for(const scene of stories)spots.push(scene.map(([x,y],i)=>[(x-3)*480/762,(y-3)*300/506,radii[i%9]]));

function locate(scene,x,y){
 if(!Number.isFinite(x)||!Number.isFinite(y)||x<0||x>480||y<0||y>300||!idx(scene,spots.length))return -2;
 return spots[scene].findIndex(([cx,cy,r])=>Math.hypot(x-cx,y-cy)<=r+4);
}
function drawSpot(s,scene,rand){
 if(!idx(scene,spots.length)||!idx(s.level,spotLevels.length))throw Error('장면 또는 난이도를 확인하세요.');
 const layers=scene<4?[[0,2,4,5,9,10],[3,6,7,8,11,15],[1,12,13,14,16,17]]:
  [[0,1,2,9,10,11],[3,4,5,12,13,14],[6,7,8,15,16,17]];
 const pick=(list,n)=>shuffled(list.length,rand).slice(0,n).map(i=>list[i]);
 const mix=s.level===8&&rand(2)?[1,5,5]:distribution[s.level];
 const targets=mix.flatMap((n,i)=>pick(layers[i],n));
 // In both albums avoid rounds that only touch one half of the picture.
 for(const half of [0,1])if(targets.every(t=>Number(t>=9)!==half)){
  const set=layers[0].filter(t=>Number(t>=9)===half);targets[0]=set[rand(set.length)];
 }
 const variants=spots[scene].map((_,i)=>rand(scene<4||targets.includes(i)?2:6)===0?1:0);
 return Object.assign(s,{targets,found:[],scene,variants,tips:hints(s.level),mark:-1,wrong:-1,miss:0});
}
function create(kind,level,users,rand,scene=-1){
 if(!supports(kind)||!idx(level,levelsFor(kind).length)||!users.length||users.length>capacity(kind))throw Error('게임 설정을 확인하세요.');
 const count=users.length;
 const s={kind,level,count,points:users.map(()=>0),outcome:'',winners:[],steps:0};
 if(kind==='memory'){
  const [cols,rows]=sizes[level],n=cols*rows;
  return Object.assign(s,{cols,rows,deck:shuffled(n,rand).map(i=>i>>1),matched:[],open:[],turn:0,tries:0});
 }
 if(kind==='spot')return drawSpot(s,scene===-1?rand(spots.length):scene,rand);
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
  s.lastMatched=s.deck[s.open[0]]===s.deck[t];
  if(s.lastMatched){
   s.matched.push(...s.open);s.open=[];s.points[i]++;
   if(s.matched.length===s.deck.length){
    s.outcome='done';s.winners=s.points.flatMap((v,j)=>v===Math.max(...s.points)?[j]:[]);
   }
  }else {s.turn=(i+1)%s.count;s.hideAt=Date.now()+850;}
 }
 return true;
}
function find(s,i,t,tip,rand){
 if(tip){
  if(!s.tips||s.mark!==-1)return false;
  const rest=s.targets.filter(v=>!s.found.includes(v));
  s.tips--;s.wrong=-1;s.mark=rest[rand(rest.length)];return true;
 }
 // Legacy clients submit a numbered object. Updated clients always send board coordinates.
 const point=t&&typeof t==='object'?t:null;
 if(point){t=locate(s.scene,point.x,point.y);if(t===-2)return false;}
 if(!(point&&t===-1)&&!idx(t,18)||s.found.includes(t))return false;
 if(!s.targets.includes(t)){s.miss++;s.wrong=point?{x:point.x,y:point.y}:t;return true;}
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
// Only resolved public votes, a detective's own clues and known teammates
// are available to bots. In particular, a citizen never reads a living role.
function suspect(s,i,rand,ballot=false){
 const observations=s.reports.filter(r=>r.to===i);
 const options=living(s).filter(j=>j!==i&&(!bad(s,i)||!bad(s,j)));
 const prior=s.history.filter(v=>v.votes&&v.out!==-1).slice(-3);
 const scores=options.map(j=>{
  const known=observations.find(r=>r.who===j);
  if(known)return known.mafia?100:-100;
  let score=rand(10);
  for(const v of prior){
   if(v.votes.some(([actor,t])=>actor===j&&t===v.out))score+=bad(s,v.out)?-7:4;
  }
  if(ballot){
   // A player's most recent public statement replaces their previous one.
   for(const [t,value] of Object.values(s.claims||{}))if(j===t)score+=value*(6-s.level);
   if(s.evidence.some(([actor,t])=>actor===i&&t===j))score+=4;
  }
  return score;
 });
 return options[scores.indexOf(Math.max(...scores))];
}
const address=(s,t)=>s.count===1&&t===0?'플레이어':s.seats[t].name;
function explain(s,i,t,question=false){
 const name=address(s,t);
 if(s.reports.some(r=>r.to===i&&r.who===t&&r.mafia))return name+' 님을 지목할게요. 이번엔 꽤 확신이 있어요.';
 const vote=s.history.slice().reverse().find(v=>v.votes&&v.out!==-1&&!bad(s,v.out)&&v.votes.some(([j,k])=>j===t&&k===v.out));
 if(vote)return name+' 님이 '+vote.round+'일차에 시민 편인 '+address(s,vote.out)+' 님에게 투표했어요. 이유가 궁금해요.';
 const last=s.history.slice().reverse().find(v=>v.votes);
 if(last){
  const previous=last.votes.find(([j])=>j===t)?.[1];
  if(previous===i)return name+' 님이 지난번에 저를 지목했어요. 이유를 듣고 싶어요.';
  if(previous!==undefined)return name+' 님은 지난번에 왜 '+address(s,previous)+' 님을 골랐을까요?';
 }
 if(question)return ['지금은 '+name+' 님이 가장 의심돼요. 아직 확실한 근거는 없어요.',name+' 님이요. 오늘 투표를 보고 다시 생각해 볼게요.'][i%2];
 return s.evidence.length===1?name+' 님의 생각부터 듣고 싶어요. 아직은 첫인상이에요.':
  s.evidence[0]?.[1]===t?'저도 '+name+' 님이 궁금해요. 다들 어떻게 생각하세요?':'저는 '+name+' 님을 지켜볼게요. 다른 의견 있나요?';
}
function respond(s,i,[bot,t]){
 s.asked??={};(s.asked[i]??=[]).push(bot);
 line(s,bot,explain(s,bot,t,true));
}
function line(s,from,text,team=false,quick=false){
 const log=team?(s.teamTalk??=[]):(s.talk??=[]);
 log.push({from,round:s.round,text,...s.count===1&&quick?{quick:true}:{}});
 const limit=team?20:64;
 if(log.length>limit)log.splice(0,log.length-limit);
}
function discuss(s,rand){
 s.evidence=[];s.claims={};s.asked={};s.talk??=[];
 for(const i of living(s)){
  if(i<s.count)continue;
  const t=suspect(s,i,rand);
  s.evidence.push([i,t]);
  if(s.evidence.length<=2)line(s,i,explain(s,i,t));
 }
}
function canWhisper(s,i){
 return !s.outcome&&s.stage==='night'&&s.seats[i].alive&&bad(s,i)&&living(s).some(j=>j!==i&&bad(s,j));
}
// The caller must explicitly address the current channel and round. Never
// downgrade a private draft into a public message after a phase change.
function speak(s,i,{channel,round,phrase,text,target}){
 if(s?.kind!=='mafia'||s.outcome||!idx(i,s.count)||!s.seats[i].alive||s.round!==round)return false;
 const team=channel==='team';
 if(team?!canWhisper(s,i):channel!=='day'||s.stage!=='day')return false;
 delete s.discussionHint;
 if(!phrase){
  if(typeof text!=='string'||!text.trim()||[...text].length>160||/[\x00-\x1f\x7f]/.test(text))return false;
  line(s,i,text.trim(),team);
  // Recognize only a direct question to a single living AI. No model, no
  // network request, and no echo of the sender's text in generated replies.
  if(!team&&/[?？]|누구|누가|의심/.test(text)){
   // An explicitly addressed but eliminated AI is not an open question.
   const names=s.seats.flatMap((_,j)=>j>=s.count&&text.includes(faces[j])?[j]:[]);
   const unasked=([j])=>!s.asked?.[i]?.includes(j);
   const addressed=names.length===1?s.evidence.find(([j])=>j===names[0]):null;
   if(addressed&&unasked(addressed))respond(s,i,addressed);
   else if(s.count===1){
    if(names.length>1)s.discussionHint='한 번에 한 명에게 물어보세요.';
    else if(addressed)s.discussionHint='오늘 이미 답한 AI예요. 다른 사람에게 물어보세요.';
    else if(names.length)s.discussionHint='탈락한 AI예요. 생존한 사람에게 물어보세요.';
    else if(/누구|누가/.test(text)){
     const next=s.evidence.find(unasked);
     if(next)respond(s,i,next);else s.discussionHint='오늘은 모두 답했어요. 이제 투표해 보세요.';
    }
   }
  }
  return true;
 }
 if(!idx(target,s.seats.length)||i===target||!s.seats[target].alive)return false;
 const name=s.seats[target].name;
 if(team){
  if(phrase!=='plan'||bad(s,target))return false;
  s.plan=target;
  line(s,i,name+' 님을 함께 지목할까요?',true);
  const ally=living(s).find(j=>j>=s.count&&bad(s,j));
  if(ally!==undefined)line(s,ally,'좋아요. '+name+' 님을 지목할게요.',true);
  return true;
 }
 const clue=s.evidence.find(([j])=>j===target);
 if(phrase==='ask'){
  // One question per bot per speaker and day, including solo games.
  if(clue&&(s.asked?.[i]||[]).includes(target))return false;
  line(s,i,name+' 님, 누가 가장 의심스러운가요?',false,true);
  if(clue)respond(s,i,clue);
 }else if(phrase==='doubt'||phrase==='trust'){
  const value=phrase==='doubt'?1:-1;
  if(s.claims?.[i]?.[0]===target&&s.claims[i][1]===value)return false;
  s.claims??={};s.claims[i]=[target,value];
  line(s,i,name+(value===1?' 님이 의심스러워요. 설명해 주실래요?':' 님은 시민 편 같아요.'),false,true);
  if(clue&&value===1){
   const prior=s.history.slice().reverse().find(v=>v.votes)?.votes.find(([j])=>j===target)?.[1];
   const reply=prior===undefined?'첫날부터 저를 의심한 이유가 궁금해요.':'지난번엔 '+address(s,prior)+' 님을 지목했어요. 제 투표 기록을 확인해 주세요.';
   line(s,target,reply);
  }
 }else return false;
 return true;
}
function ai(s,i,rand){
 let choices=possible(s,i);
 if(s.stage==='day')return suspect(s,i,rand,true);
 if(bad(s,i)&&choices.includes(s.plan))return s.plan;
 if(s.seats[i].role==='police'){
  const unseen=choices.filter(j=>!s.reports.some(r=>r.to===i&&r.who===j));
  if(unseen.length)choices=unseen;
 }
 return choices[rand(choices.length)];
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
  for(const i of alive)if(s.seats[i].role==='police')s.reports.push({to:i,round:s.round,who:s.picks[i],mafia:bad(s,s.picks[i])});
 }
 if(target!==undefined)s.seats[target].alive=false;
 s.history.push({round:s.round,stage:s.stage,out:target??-1,...day?{votes:alive.map(i=>[i,s.picks[i]])}:{}});
 s.picks={};s.teamTalk=[];delete s.plan;delete s.discussionHint;verdict(s);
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
  const {cols,rows,turn,matched,tries}=s;
  const holdMs=s.open.length===2?Math.max(0,Math.min(850,(s.hideAt||0)-Date.now())):0;
  const open=s.open.length===2&&!holdMs?[]:s.open;
  return {...base,cols,rows,turn,holdMs,lastMatched:!!s.lastMatched,matched:[...matched],open:[...open],tries,deck:s.deck.map((v,j)=>matched.includes(j)||open.includes(j)?v:null)};
 }
 if(kind==='spot')return structuredClone(s);
 const {round,stage,seats,roles,evidence,history}=s;
 const whisper=canWhisper(s,i);
 const voters=living(s).filter(j=>j<count);
 const legacy=evidence.map(([from,t])=>({from,round,text:seats[t].name+' 님이 의심스러워요.'}));
 const talk=structuredClone(s.talk||legacy);
 return {...base,round,stage,roles,history:structuredClone(history),
  talk,whisper,teamTalk:whisper?structuredClone(s.teamTalk||[]):[],discussionHint:s.discussionHint,
  asked:[...(s.asked?.[i]||[])],claim:s.claims?.[i]?.slice(),
  submitted:voters.filter(j=>Object.hasOwn(s.picks,j)).length,required:voters.length,
  chosen:s.picks[i],options:possible(s,i),reports:s.reports.filter(v=>v.to===i).map(v=>({...v})),
  seats:seats.map(({name,role,alive},j)=>({name,alive,role:outcome||i===j||!alive||bad(s,i)&&bad(s,j)?role:null}))};
}
const api={levelsFor,distribution,stories,spots,locate,drawSpot,speak,names,levels,sizes,supports,hints,capacity,create,move,project};
if(typeof module!=='undefined'&&module.exports)module.exports=api;else root.RFParty=api;
})(globalThis);
