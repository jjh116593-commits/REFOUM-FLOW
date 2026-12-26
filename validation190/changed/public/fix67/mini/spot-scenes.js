// Original, paired illustrations. Coordinates are owned by RFParty; artwork is local to each contour.
import './party-rules.js';
const P=globalThis.RFParty;
const ink='#593e38',white='#fffbed',red='#ef644d',gold='#ffbf39',teal='#258f87',pink='#ff9eac',blue='#3982ae',green='#6caa55';
const each=(n,f)=>Array.from({length:n},(_,i)=>f(i)).join('');
const path=(d,fill='none',stroke=ink,w=2)=>`<path d="${d}" fill="${fill}" stroke="${stroke}" stroke-width="${w}"/>`;
const dot=(x,y,r,c,stroke='none',w=2)=>`<circle cx="${x}" cy="${y}" r="${r}" fill="${c}" stroke="${stroke}" stroke-width="${w}"/>`;
const oval=(x,y,w,h,c,stroke='none')=>`<ellipse cx="${x}" cy="${y}" rx="${w}" ry="${h}" fill="${c}" stroke="${stroke}"/>`;
const box=(x,y,w,h,r,c,stroke=ink)=>`<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${r}" fill="${c}" stroke="${stroke}"/>`;
const at=(x,y,html,k=1,a=0)=>`<g transform="translate(${x} ${y}) rotate(${a}) scale(${k})">${html}</g>`;
const cloud=path('M-33 7Q-36-5-21-5C-22-23 5-25 11-8Q26-12 27 0Q44 1 37 9Z',white,'none');
const spark=c=>path('M0-9Q1-1 7 0Q1 1 0 9Q-2 1-7 0Q-2-1 0-9',c,'none');
const star=(c=gold)=>path('M0-14L5-5L15-3L8 4L9 14L0 9L-10 14L-8 3L-15-4L-5-6Z',c);
const heart=(c=red)=>path('M0 12Q-19 1-11-8Q-6-13 0-7Q7-15 12-7Q18 0 0 12Z',c);
const flower=c=>each(5,j=>at(0,0,oval(0,-8,5.8,7,c,ink),1,j*72))+dot(0,0,5,gold,ink);
const leaf=path('M-2 0Q1-19 17-14Q16 0-2 0Z',green)+path('M0 0L10-9','none','#386535',1.5);
const cherry=path('M-8 4L-1-13L8 5')+at(-1,-11,leaf,.62,34)+[-8,8].map(x=>dot(x,6,7,red,ink)+dot(x-2,4,2,white)).join('');
const citrus=dot(0,2,13,gold,ink)+at(0,-10,leaf,.7,30)+path('M-9 0L-6-4','none',white,3);
const face=dot(-6,-1,2,ink)+dot(6,-1,2,ink)+path('M-3 3Q0 7 3 3');
const sun=each(10,j=>at(0,0,path('M0-18V-21','none','#cd7331',3),1,36*j))+dot(0,0,14,gold,ink)+face;
const moon=path('M-3-18A18 18 0 1 0 17 7Q-8 8-3-18Z','#ffdc78')+at(10,-8,spark(white));
const gull=path('M-15-5Q-5-6 0 5Q6-6 15-5','none','#3a5362',3);
const plane=path('M-15 1L15-12L6 13L-1 5L-9 10L-6 3Z',white)+path('M-6 3L11-9L-1 5');
const fish=c=>path('M-15-9L-13 9L-6 4Q5 14 16 0Q5-14-6-4Z',c)+dot(8,-1,1.8,ink);
const flag=c=>path('M-11 15V-14L12-6L-11 1Z',c)+dot(-11,-15,2,ink);
const pine=(x,y,k)=>at(x,y,path('M0-47L-16-22H-10L-23 1H23L10-22H16Z','#368667','#2b6654')+path('M0-21V7','none','#6e4e3c',4),k);
const flap=path('M-12-8Q-2-17 0-3Q5-17 13-9Q16-2 7 2Q12 13 0 8Q-13 14-8 1Q-15-3-12-8Z',pink)+path('M0-4V6M-4-10L0-4L4-10');
const clouds=at(14,67,cloud,1.4)+at(244,37,cloud,1.1)+at(372,70,cloud,.8)+at(115,24,cloud,.46);
const ripples=(y,c)=>each(19,j=>box(j*83%490-10,y+j*17%51,12+j%3*8,3,2,c,'none'));
const waves=path('M-20 151Q-5 130 13 145T49 145T85 145T121 145T157 145T193 145T229 145T265 145T301 145T337 145T373 145T409 145T445 145T481 145V201H-20Z','#6ab4be','none');
const ring=dot(0,0,15,red,ink)+path('M0-15V15M-15 0H15','none',white,7)+dot(0,0,8,'#368798',ink);
function harbor(o){
 return clouds+path('M0 109Q48 59 113 101T230 95Q280 67 342 96Q437 54 489 86V130H0Z','#78baa1','none')+
 box(-2,99,484,94,0,'#60c9d6','none')+ripples(103,'#c3f5f2')+waves+
 path('M-20 150Q53 109 104 147L108 160H0M368 142Q410 119 485 141V157H367Z','#658778')+
 path('M36 126V87H96V132Z','#ffedbc')+path('M24 89L60 64L105 89Z','#d65d43')+box(42,98,9,18,2,teal)+box(84,98,7,16,2,teal)+
 path('M393 134L401 67H432L443 134Z',white)+path('M399 83H435L437 98H397Z',red)+box(396,58,39,14,2,'#ffd963')+
 path('M390 71H441M389 58L414 41L442 58Z',red)+
 path('M112 134H169L160 145H122Z',red)+path('M140 104V134')+
 path('M309 126H365L358 135H320Z',gold)+
 at(286,69,gull,.68)+at(174,88,gull,.6)+at(460,24,spark(white))+
 o(0,sun,at(0,0,star(),1.22))+o(1,at(0,0,cloud,.56),at(0,0,plane,1.06))+o(2,gull,plane)+
 o(3,oval(0,-6,13,15,red,ink)+box(-5,12,10,7,2,'#b97442')+path('M-7 8L-4 13M7 8L4 13'),at(0,0,cloud,.56))+
 o(4,flag(red),at(0,-1,fish(gold),1.06))+o(5,dot(0,0,11,blue,ink)+path('M0-11V11M-11 0H11','none',white,3),heart())+
 o(6,path('M0-16L-12 11H0Z',white),path('M0-16L12 11H0Z',gold))+
 o(7,at(0,-1,ring,.85),fish(red))+o(8,box(-6,-12,13,24,6,blue),dot(0,0,7,blue,ink)+path('M-6 0H6M0-6V6','none',white,2));
}
function camp(o){
 const tent=path('M270 140L301 73L340 140Z','#f7a848')+path('M301 73L368 77L403 140H340Z','#ffce60')+path('M288 140L301 103L318 140Z',ink);
 const mushroom=box(-5,-2,10,16,3,white)+path('M-15 1Q-14-14 0-14T15 1Z',red)+dot(-6,-5,3,white)+dot(4,-9,2.6,white);
 return clouds+path('M0 128L91 53L146 99L193 65L254 106L339 48L480 110V180H0Z','#77aaa1','none')+
 path('M62 78L91 53L117 75L99 71L90 80L81 71Z',white,'none')+each(10,j=>pine(5+j*52,117,.72+j%3*.31))+
 path('M0 113Q134 91 247 120L480 108V201H0Z','#a7c966','none')+path('M21 165Q193 129 128 107Q208 118 237 108L340 180Z','#65c3c5','none')+ripples(138,'#eff4ae')+
 path('M34-2Q25 78 2 158H43L51 77L92 36L85 30L47 51L61-2Z','#a66842')+
 each(6,j=>at(j*27-16,j%3*10, dot(0,0,29,j%2?'#69a653':'#43895a','#3a7858')))+pine(464,142,2.35)+tent+
 path('M84 30Q158 82 218 22Q286 75 435 14','none','#725833',2)+
 [at(169,49,flag(red),.56,90),at(257,52,flag(teal),.66,90),at(319,52,flag(pink),.66,90)].join('')+
 o(0,at(0,0,citrus,1.22),at(0,1,flower(pink),1.16))+o(1,at(0,0,flap),at(0,0,heart(gold)))+
 o(2,sun,at(0,0,cloud,.6))+o(3,at(-1,0,heart(red),.92),at(0,0,star(teal),.86))+
 o(4,flag(red),fish(blue))+o(5,at(0,0,star(),1.1),at(0,0,flower(white),1.15))+
 o(6,mushroom,at(0,0,flower(white)))+o(7,at(0,0,gull,.88),at(0,0,flap,.86))+
 o(8,box(-11,-9,22,18,3,'#478369')+path('M0-9V9','none',white,2),dot(0,0,9,teal,ink));
}
function stars(o){
 const planet=dot(0,0,14,'#fc9274',ink)+at(0,0,oval(0,0,22,6,'none','#ffe1aa'),1,-24);
 const comet=path('M-15 8L14-8M-6 8L12-2','none','#fff1b8',2)+at(-8,5,star(),.5);
 return each(57,j=>at(23+j*167%450,6+j*31%127,spark(j%2?'#d2e1ff':'#ffdb91'),.24+j%4*.16))+
 path('M0 130Q49 69 163 126T273 121T484 113V194H0Z','#424880','none')+
 path('M0 149Q65 115 179 144T399 131L490 147V195H0Z','#313961','none')+
 each(10,j=>box(14+j*47,133-j%3*5,29,25,2,'#4e5e93','#303866')+box(22+j*47,135-j%3*5,5,6,0,'#ffe494','none'))+
 box(375,92,90,63,5,'#b4bedf')+path('M368 99Q368 48 420 48Q473 51 473 99Z','#6087b5')+
 path('M379 91H459M426 56V91M385 83Q394 64 404 63','none','#e8edff',3)+
 path('M39 159L56 96L76 159M55 96L61 159','none','#e5aa6e',5)+
 at(56,92,box(-34,-7,62,14,4,blue)+box(-40,-11,14,22,2,gold)+box(17,-13,30,26,4,'#daddf2'),1,-25)+
 o(0,moon,planet)+o(1,at(0,0,planet,.8),at(0,0,star('#fff09b'),1.05))+
 o(2,at(0,0,comet,.88),at(0,0,cloud,.4))+o(3,at(0,0,star(),.83),at(0,0,heart(pink),.98))+
 o(4,at(0,0,moon),at(0,0,star('#ffdc72'),1.35))+o(5,flag(red),at(0,0,star(gold)))+
 o(6,dot(0,0,7,gold,ink),at(0,0,star(gold),.79))+o(7,at(0,0,comet,.7),at(0,0,cloud,.37))+
 o(8,box(-11,-10,22,20,2,'#ffdb93')+path('M0-9V10M-11 0H11'),dot(0,0,10,'#ffdb93',ink));
}
function cafe(o){
 const clock=dot(0,0,19,teal,ink)+dot(0,0,15,white,ink)+path('M0-11V0L8 3','none',ink,3)+dot(0,0,2,red);
 const mug=path('M7-7Q26-7 14 4L6 5',white)+box(-12,-11,23,23,5,teal)+dot(-3,0,4,white);
 const pot=path('M-11 0H11L8 15H-8Z',red)+at(0,1,leaf,.8,0)+at(-1,-1,leaf,.85,-90)+at(0,-2,leaf,.9,-33);
 return each(13,j=>box(j*39,0,20,200,0,'#fff5d3','none'))+
 box(89,9,254,151,10,'#c48658')+box(100,20,232,127,4,'#9ed9e3')+
 at(216,35,cloud)+at(295,65,cloud,.71)+path('M101 103Q145 57 190 107Q277 58 331 98V147H101Z','#86b564','none')+
 [177,258].map(x=>box(x,20,9,125,1,white)).join('')+
 box(-1,130,169,12,3,'#b4784d')+box(322,130,160,12,3,'#b4784d')+
 each(4,j=>box(350+j*34,5,30,36,12,j%2?white:red))+
 path('M0 88H79M357 83H479','none',ink,5)+path('M0 85H79M357 80H479','none','#cb8e55',7)+
 path('M118 130V102M343 129V109')+at(449,53,pot,1.5)+at(19,116,mug,.95)+
 at(390,111,box(-14,-13,28,31,4,'#f3986d')+box(-15,-18,30,7,3,teal)+at(0,4,heart(white),.65))+
 o(0,clock,at(0,0,flower(pink),1.22))+o(1,at(0,0,gull),at(0,0,plane,.91))+
 o(2,at(0,0,sun,.86),at(0,0,cloud,.49))+o(3,at(0,0,flap),at(0,0,plane))+
 o(4,at(0,0,mug,1.06),at(0,0,flower(red),1.06))+o(5,pot,at(0,0,citrus,1.06))+
 o(6,at(0,0,fish(red),.9),at(0,0,heart(pink),.86))+
 o(7,at(0,0,flower(red),1.2),at(0,0,star(),1.07))+o(8,cherry,at(0,0,flower(white),.92));
}
const titles=['등대 옆 바다 소풍','숲속 캠핑의 아침','별빛 천문대','햇살 가득 빵집'];
const names=[
 ['해와 별','작은 구름과 종이비행기','바다 위 갈매기와 종이비행기','열기구와 구름','등대 꼭대기 깃발과 물고기','집 창문과 하트','돛의 방향','보트 위 튜브와 물고기','등대의 문과 창문'],
 ['나무에 달린 귤과 꽃','왼쪽 나비와 하트','해와 구름','텐트의 하트와 별','텐트 위 깃발과 물고기','침엽수의 별과 꽃','버섯과 꽃','갈매기와 나비','텐트 창문 모양'],
 ['왼쪽 달과 행성','행성과 별','꼬리별과 구름','작은 별과 하트','오른쪽 달과 별','지붕 깃발과 별','망원경 다리의 장식','언덕 위 꼬리별과 구름','천문대 창문 모양'],
 ['벽시계와 꽃','창밖 갈매기와 종이비행기','해와 구름','창밖 나비와 종이비행기','선반의 컵과 꽃','화분과 귤','왼쪽 선반의 장식','창가의 꽃과 별','오른쪽 체리와 꽃']
];
const front=['바구니 속 과일','바구니 장식','주스 컵의 무늬','왼쪽 케이크 장식','오른쪽 빵의 무늬','가운데 작은 배지','주전자의 무늬','찻잔의 장식','탁자 끝 소품'];
const themes=['cozy','lunch','night','wave'];
const url=file=>new URL('./'+file+'.webp',import.meta.url).href;
// Optional props in the two picture-book atlases. Paint within a circle of radius 18.
// Opposing images reuse the exact same raster source, crop and sampling grid.
const bow=path('M0-4Q-18-17-15-2Q-15 14 0 3Q16 14 15-2Q17-16 0-4Z',red)+dot(0,0,4,'#ff9674',ink)+path('M-6-2L-10-4M5-2L9-4','none',white,1.4);
const pearl=dot(0,0,12,'#ffcea6',ink)+dot(-1,-2,9,'#fff3d5')+dot(-4,-6,3,'#fff');
const wings=path('M-3 0Q-15-1-12-10Q-5-17 0-5Q5-17 12-10Q15-2 3 1Z',white);
const sparkle=at(-6,-3,spark(gold),1.38)+at(8,4,spark(white),1.1)+at(9,-10,spark('#ffbd43'),.55);
const shell=path('M-3 12Q-20 4-14-4Q-13-11-7-10Q0-17 6-10Q14-12 15-5Q21 2 4 12Z',pink)+path('M-7-7L-2 9M6-7L1 9M11-3L4 9','none','#b7514a',1.5);
const windowPane=box(-10,-12,20,24,6,'#ffd26a')+path('M-10 0H10M0-12V12');
const crown=path('M-12 10L-15-8L-6-2L0-13L6-2L15-8L12 10Z',gold)+path('M-10 5H10','none','#fff4aa',2)+dot(0,1,3,red);
const gift=box(-11,-7,22,20,2,teal)+box(-13,-9,26,6,2,'#7bcabb')+path('M0-7V12','none',white,4)+at(0,-10,bow,.62);
const macaron=box(-14,-5,28,11,5,white)+path('M-14-2Q-14-13 0-13T14-2Z M-14 4Q-14 13 0 13T14 4Z',pink)+path('M-6-8L-3-9','none',white,2);
const cookie=dot(0,0,14,'#f4b56d',ink)+each(5,j=>at(0,0,dot(0,-8,2.75,'#7f4a32'),1,72*j))+dot(0,0,2.6,ink);
const deco={
 lantern:oval(0,0,12,14,red,ink)+path('M-5-14H5M-5 14H5','none',ink,3)+dot(0,-1,7,gold),
 sun:at(0,0,sun,.79),stripe:each(4,j=>path('M'+(j*7-12)+'-10l4 19','none','#8c3c31',3.3)),
 flap,heart:heart(),star:star(),gull:at(0,0,gull,1.05),tag:box(-12,-9,24,18,3,'#fff2c3')+path('M-6-3H6M-6 3H1'),
 bow,hands:path('M9-12L0 0L-13 4','none',ink,5)+dot(0,0,4,red,ink),
 note:path('M-6 7V-9L10-13V4','none',ink,3)+oval(-10,8,6,4,red,ink)+oval(6,6,6,4,red,ink),
 daisy:flower(white),specs:dot(-9,0,7,'#ffffff35',ink,2.5)+dot(9,0,7,'#ffffff35',ink,2.5)+path('M-2 0Q0-2 2 0')+path('M-13-1L-10-4M5-1L8-4','none',white,1.4),
 ribbon:path('M-6-15H6V15L0 9L-6 15Z',red)+dot(0,-7,2,white),biscuit:cookie,
 whisker:path('M-14-8L10-2M-14 8L10 3','none','#361f1c',3.6),
 mouse:dot(-9,-8,6,'#d59191',ink)+dot(9,-8,6,'#d59191',ink)+oval(0,2,12,10,'#c4a392',ink)+face,
 cloud:at(0,0,cloud,.44)+path('M-13 4H15','none','#6896ae',1.3),window:windowPane,flag:flag(red),
 drop:path('M0-15Q-19 10 0 12Q19 10 0-15Z','#82d7f6')+dot(-3,4,2.5,white),
 fish:fish('#ff9842'),pearl,shell,patch:box(-12,-10,24,21,4,'#f1d596')+at(0,0,heart(red),.63),
 rope:path('M-14-5H14M-14 5H14','none','#74412e',6)+path('M-14-5H14M-14 5H14','none','#eeb667',3),
 crown,leaf:at(-8,8,leaf,1.15),sparkles:sparkle,dot:oval(0,0,10,9,white,'#a44e43'),
 wreath:dot(0,0,10,'none','#409055',7)+each(5,j=>at(0,0,dot(0,-10,2.5,gold),1,72*j))+at(0,10,bow,.6),
 mush:box(-6,-3,12,16,4,white)+path('M-15 1Q-13-13 0-13T15 1Z',red)+dot(-6,-5,3,white)+dot(5,-7,2,white),
 snail:path('M-15 9Q-2 6 8-1Q16-7 15 5Q15 12-15 9Z','#ffe39b')+dot(-5,-2,10,'#fba875',ink)+path('M-11-1Q-7-11 0-5Q4 1-4 3Q-9 3-5-2')+dot(12,0,2,ink),
 cherry,macaron,steam:each(3,i=>at(i*9-9,0,path('M0 11Q-6 6 0 0Q6-5 0-11','none','#fff8e4',3.6))),
 candle:box(-4,-5,8,19,1,pink)+path('M-4 1L4-3M-4 10L4 6')+oval(0,-10,4,6,gold,ink),
 berry:path('M0 14Q-22-6-6-10H6Q22-6 0 14Z',red)+at(-4,-7,leaf,.61,15)+dot(-3,0,1.6,white)+dot(3,4,1.6,white),
 moon:at(0,0,moon,.91),cane:path('M-7 13L-3-6Q1-18 9-10L10-5','none',white,7)+path('M-10 6L-4 10M-7-5L-1-1M3-14V-8','none',red,4),
 stocking:path('M-5-12H9V5Q5 15-12 11Q-16 3-5 1Z',red)+box(-7,-14,18,6,2,white),
 bell:path('M-13 8Q-9 4-9-4Q0-20 9-4Q9 4 13 8Z',gold)+dot(0,10,3,ink)+at(0,-10,bow,.5),
 snow:each(6,j=>at(0,0,path('M0 0V-15M-4-12L0-8L4-12','none',white,2.8),1,60*j)),
 bauble:box(-4,-15,8,6,1,gold)+dot(0,2,12,blue,ink)+dot(-4,-2,3,white),
 gift,kite:path('M-8-7L0-15L11-8L4 7Z','#ff6755')+path('M-8-7L11-8M0-15L4 7L-5 15')+at(-4,13,bow,.35),
 ball:dot(0,0,15,'#ffd866',ink)+path('M0-15Q-20 0 0 15Q19 0 0-15Z',blue)+dot(-5,-8,2.8,white),
 bee:wings+oval(0,3,12,8,gold,ink)+path('M-4-4V10M1-4V10','none',ink,2.9)+dot(7,2,2,ink),
 bird:path('M-15-1L-7 1Q-3-14 8-7L16-3L11 1Q4 14-10 7Z','#65bada')+dot(6,-3,2,ink)+oval(-2,3,5,3,white),
 orange:citrus,bubbles:dot(-6,4,8,'#73e7f1aa',white)+dot(7,-8,5,'#73e7f1aa',white)+dot(-9,2,2,white),
 flower:flower(pink),jelly:path('M-13 0Q-12-13 0-13T13 0Z',pink)+path('M-9 0Q-12 6-8 12M-1 0Q-4 5 1 14M8 0Q5 4 9 11','none',white,2.5),
 coin:dot(0,0,14,gold,ink)+dot(0,0,10,'none','#fffcc1')+at(0,0,star(white),.5)
};
const panels=['기차 도서실','항구 시장','달빛 정원','딸기 제과점','장난감 공방','벚꽃 놀이공원','꽃이 핀 온실','산호 정원'];
panels.push(...["달나라 탐사", "해바라기 농장", "숲속 음반점", "눈꽃 온천", "단풍 한옥", "달빛 마법실", "노을빛 모래성", "목장 아이스크림"]);
const atlas=sc=>url(['spot-story','spot-wonder','spot-journey','spot-festival'][Math.floor((sc-4)/4)]);
function backdrop(sc){
 const x=3+sc%2*768,y=3+Math.floor(sc%4/2)*512;
 return `<image width="${1536*480/762}" height="${1024*300/506}" x="${-x*480/762}" y="${-y*300/506}" preserveAspectRatio="none" href="${atlas(sc)}"/>`;
}
// Alternate drawings keep the same centre and hit tolerance. A detail is
// picked independently of the side, so decoration never creates a false hit.
const mirror=shape=>'<g transform="scale(-1 1)">'+shape+'</g>';
const alternates={
 fish:['방향',mirror(deco.fish)],bee:['방향',mirror(deco.bee)],
 flag:['방향',mirror(deco.flag)],leaf:['방향',mirror(deco.leaf)],
 hands:['방향',mirror(deco.hands)],snail:['방향',mirror(deco.snail)],
 rope:['방향',at(0,0,deco.rope,1,90)],whisker:['개수',path('M-14-10L11-4M-14 0H10M-14 10L11 4','none',white,3.3)],
 gull:['마릿수',at(-5,-6,gull,.68)+at(5,6,gull,.68)],
 bubbles:['개수',deco.bubbles+dot(9,7,7,'#83dfed','#13526b',2.8)+dot(7,5,2.5,white)],
 steam:['가닥 수',[-7,7].map(x=>at(x,0,path('M0 11Q-6 6 0 0Q6-5 0-11','none','#fff8e4',3.6))).join('')],
 flap:['날개 무늬',flap+dot(-7,-4,3.8,ink)+dot(7,-4,3.8,ink)],
 heart:['모양',star(red)],star:['모양',heart(gold)],daisy:['모양',star(white)],
 dot:['모양',at(0,0,heart(white),.87)],patch:['무늬',box(-12,-10,24,21,4,'#f1d596')+at(0,0,star(teal),.63)],
 window:['창살',box(-10,-12,20,24,6,'#ffd26a')+path('M-6-8L6 8M-6 8L6-8')],
 pearl:['무늬',pearl+at(0,0,star(gold),.52)],bow:['방향',at(0,0,bow,1,57)]
};
const detailAt=(s,i,type)=>s.level>=3&&i%9>=(s.level>=5?3:6)&&alternates[type];
function story(s,right){
 const rows=P.stories[s.scene-4];
 return backdrop(s.scene)+rows.map(([, ,type],i)=>{
  const visible=!!s.variants[i]!==!!(right&&s.targets.includes(i));
  const detail=detailAt(s,i,type);
  if(!visible&&!detail)return '';
  const [x,y,r]=P.spots[s.scene][i];
  return at(x,y,visible?deco[type]:detail[1],(r/17)*(s.level>=6&&i%9>=6?.88:1));
 }).join('');
}

titles.push(...panels);
function guest(theme,k,x,y,size){
 const pic=theme===3?`<svg style="width:${size}px;height:${size}px" x="${x}" y="${y}" width="${size}" height="${size}" viewBox="${k===1?8:371} 20 360 360" overflow="hidden"><image width="1448" height="1086" href="${url('waveicons')}"/></svg>`:
 `<image x="${x}" y="${y}" width="${size}" height="${size}" href="${url(themes[theme]+'-'+k)}"/>`;
 return oval(x+size/2,y+size-4,size*.4,6,'#5c392c44')+pic;
}
function table(o,theme,scene,cloth){
 const color=[red,'#489869','#8575bf','#e08a41'][scene];
 const chocolate=dot(0,0,15,'#df9248',ink)+each(5,j=>at(0,0,dot(0,-9,2.5,ink),1,72*j))+dot(0,0,3,ink);
 const donut=dot(0,0,16,'#d49254',ink)+dot(0,-2,14,pink,ink)+dot(0,-2,6,white,ink)+each(5,j=>at(0,0,path('M-2-10L1-9','none',j%2?white:ink,2),1,72*j));
 return box(-3,177,486,127,0,'#db9459')+each(4,j=>path('M0 '+(201+j*30)+'H480','none','#b6734a',2))+
 path('M0 205L425 187L488 218V304H-5Z',white)+path('M0 205L425 187L488 218V304H-5Z',`url(#${cloth})`,'none')+
 guest(theme,1,156,117,76)+guest(theme,2,232,118,83)+
 oval(59,248,52,10,'#713a452d')+path('M26 201C12 111 113 112 95 201','none',ink,10)+path('M26 201C12 111 113 112 95 201','none','#f8bc62',6)+
 at(31,173,citrus,.9)+at(85,174,cherry,.87)+o(9,citrus,at(0,0,cherry,1.09))+
 path('M12 187H111L99 245Q97 249 88 249H35Q26 249 25 245Z','#d78741')+
 each(6,j=>path('M'+(22+j*15)+' 194l6 48','none','#f6be71',5))+each(3,j=>path('M'+(20+j*3)+' '+(203+j*15)+'h'+(82-j*5),'none','#955527',2))+
 box(9,181,104,16,7,'#f6bd6c')+o(10,at(0,0,heart(red),1.12),at(0,0,flower(white)))+
 oval(130,279,29,6,'#713a452d')+path('M114 220L109 180L93 170','none',ink,8)+path('M114 220L109 180L93 170','none',teal,5)+
 path('M105 208H154L149 271Q145 278 130 278Q113 278 110 271Z','#ffb137')+oval(129,209,24,6,white,ink)+oval(129,210,18,3,'#ff9940')+at(146,206,citrus,.78)+
 o(11,fish(blue),star(white))+oval(234,272,78,10,'#713a452d')+oval(234,256,78,23,'#96cabb',ink)+oval(234,252,75,19,white,ink)+
 box(171,232,63,28,7,'#d88950')+path('M171 235L182 222H219L234 235Q224 247 213 240Q200 248 190 240Q179 247 171 235Z',white)+path('M175 251H229','none','#ffe8a5',5)+
 o(12,cherry,at(0,0,heart(red),1.13))+path('M239 249Q241 218 274 218Q302 222 303 249Q299 263 271 262Q241 261 239 249Z','#f8b564')+
 o(13,face,at(0,0,chocolate,.89))+o(14,at(0,0,heart(pink),.77),at(0,0,star(gold),.71))+
 oval(371,225,48,8,'#713a452d')+path('M395 169C451 151 437 222 397 205','none',ink,13)+path('M395 169C451 151 437 222 397 205','none',color,9)+
 path('M340 179Q325 180 318 156H301Q307 193 336 201Z',color)+oval(371,188,42,37,color,ink)+
 dot(371,143,7,gold,ink)+path('M342 160Q371 132 400 160Z',white)+path('M336 196Q334 182 341 175','none','#fff6c7',3)+
 o(15,at(0,0,flower(white),1.14),at(0,0,star(),1.09))+
 oval(346,279,40,9,'#eac790',ink)+oval(372,251,12,11,white,ink)+oval(373,251,6,5,'#ffd392',ink)+
 path('M318 236H371Q372 278 345 278Q318 278 318 236Z',white)+oval(345,236,27,8,white,ink)+oval(345,237,22,5,'#a9693e')+
 o(16,at(0,0,heart(red),.8),at(0,0,fish(teal),.85))+o(17,donut,chocolate)+
 at(405,273,leaf,1.1,-4)+at(61,277,leaf,1.24,34)+at(435,285,flower(white),.6)+at(185,185,spark(white),.75);
}

const views=[[0,0,480,300],[0,0,288,180],[192,0,288,180],[0,120,288,180],[192,120,288,180]];
const painters=[harbor,camp,stars,cafe];
// On the upper levels the same object can change orientation, quantity or markings.
const details={
 1:['구름 개수','나비 날개 무늬','행성 고리의 방향','갈매기 수'],
 3:['열기구 줄무늬','텐트 하트 무늬','별의 방향','나비 날개 무늬'],
 9:'바구니에 담긴 체리 개수',13:'오른쪽 빵의 칼집 방향',16:'찻잔 물고기가 보는 방향'
};
const label=(s,t)=>{
 if(s.scene>=4){
  const [,,type,name]=P.stories[s.scene-4][t],detail=detailAt(s,t,type);
  return detail?name+' · '+detail[0]:name;
 }
 const d=s.level>=3&&details[t];
 return (Array.isArray(d)?d[s.scene]:d)||names[s.scene][t]||front[t-9];
};
function detailPair(scene,t,a,b){
 const patches=dot(-7,-4,3,ink)+dot(7,-4,3,ink);
 if(t===1){
  if(scene===0)return [at(0,0,cloud,.51),at(-5,-5,cloud,.36)+at(5,7,cloud,.38)];
  if(scene===1)return [flap,flap+patches];
  if(scene===2)return [a,at(0,0,a,1,48)];
  return [gull,at(-5,-5,gull,.65)+at(6,6,gull,.65)];
 }
 if(t===3){
  if(scene===0)return [a,a+path('M-9-11Q0-5 9-11M-9-3Q0 3 9-3','none',white,4)];
  if(scene===1)return [a,a+at(0,0,heart(white),.55)];
  if(scene===2)return [a,at(0,0,a,1,180)];
  return [a,a+patches];
 }
 if(t===9)return [b,path('M0 3L-1-13')+at(-1,-11,leaf,.62,30)+dot(0,6,9,red,ink)+dot(-2,4,2,white)];
 if(t===13)return [-1,1].map(k=>each(3,j=>at((j-1)*9,0,path('M0-7V7','none','#9c562b',4),1,24*k)));
 if(t===16)return [b,at(0,0,b,1,180)];
 return [a,b];
}
function marks(s){
 const map=P.spots[s.scene],wrong=s.wrong;
 let out='';
 if(s.outcome==='lost')for(const t of s.targets){
  if(s.found.includes(t))continue;
  const [x,y,r]=map[t];
  out+=dot(x,y,r+3,'none',white,6)+`<circle class="spReveal" cx="${x}" cy="${y}" r="${r+3}" stroke="#ca4d0e" stroke-width="4" stroke-linecap="butt" stroke-dasharray="7 5" fill="none"/>`;
 }
 if(!s.outcome&&s.mark>=0){
  const [x,y]=map[s.mark];
  const left=Math.min(338,Math.floor(x/96)*96-20),top=Math.min(176,Math.floor(y/78)*78-22);
  out+=at(Math.max(4,left),Math.max(4,top),box(0,0,138,120,20,'#ffee7226',white)+
   '<rect x="0" y="0" width="138" height="120" rx="20" stroke="#b56000" stroke-width="3.4" stroke-linecap="butt" stroke-dasharray="8 6" fill="none"/>');
 }
 for(const t of s.found){
  const [x,y,r]=map[t];
  out+=dot(x,y,r+3,'none',white,6)+dot(x,y,r+3,'none','#007053',3.6);
 }
 if(!s.outcome&&wrong!==-1&&wrong!=null){
  const [x,y]=typeof wrong==='object'?[wrong.x,wrong.y]:map[wrong];
  out+='<g class="pmMiss">'+at(x,y,dot(0,0,10,'#b12931',white)+path('M-4-4L4 4M-4 4L4-4','none',white,3))+'</g>';
 }
 return out+'<g class="pmAim" visibility="hidden">'+dot(0,0,9,'none',white,4)+dot(0,0,9,'none','#234540',2)+dot(0,0,1.8,'#234540')+'</g>';
}
export function drawing(s,theme,right,zoom=0,bare=false){
 const sc=s.scene,tag='spot'+(right?'B':'A'),cloth=tag+'cloth';
 if(sc>=4)return `<svg class="pmLandscape" xmlns="http://www.w3.org/2000/svg" aria-hidden="true" viewBox="${views[zoom].join(' ')}" preserveAspectRatio="none" stroke-width="1.65" stroke-linejoin="round" stroke-linecap="round">${story(s,right)}${bare?'':marks(s)}</svg>`;
 const o=(t,a,b)=>{
  const [x,y]=P.spots[sc][t];
  const choices=s.level>=3?detailPair(sc,t,a,b):[a,b];
  const changed=right&&s.targets.includes(t);
  return at(x,y,choices[Number(Boolean(s.variants?.[t])!==changed)]);
 };
 const sky=[['#7ed6f4','#fff2ce'],['#97dada','#ffffbe'],['#211c51','#97649c'],['#ffe4aa','#fff0c6']][sc];
 return `<svg class="pmLandscape" xmlns="http://www.w3.org/2000/svg" aria-hidden="true" viewBox="${views[zoom].join(' ')}" preserveAspectRatio="none" stroke-width="2" stroke-linejoin="round" stroke-linecap="round">
  <defs><linearGradient id="${tag}" x2="0" y2="100%"><stop stop-color="${sky[0]}"/><stop offset="100%" stop-color="${sky[1]}"/></linearGradient>
   <pattern id="${cloth}" width="26" height="26" patternUnits="userSpaceOnUse" patternTransform="rotate(-4)"><path fill="${[red,green,'#6958c0','#ec8d38'][sc]}" opacity=".33" d="M0 0h12v26H0Z"/><path fill="${[red,green,'#6958c0','#ec8d38'][sc]}" opacity=".33" d="M0 0h26v12H0Z"/></pattern>
  </defs>
  <rect width="480" height="300" fill="url(#${tag})"/>${painters[sc](o)}${table(o,theme,sc,cloth)}${bare?'':marks(s)}</svg>`;
}
export function spotBoard(s,theme,btn,locked,zoom){
 const qty=s.found.length,done=s.outcome,hasHint=s.mark>=0,wrong=s.wrong!==-1;
 const pair=[false,true].map(right=>btn('scene-'+(+right),drawing(s,theme,right,zoom),'pmScene','','aria-label="'+(right?'비교':'원본')+' 그림 · 방향키로 이동하고 Enter로 확인" '+(locked?'disabled':''))).join('');
 const info=done==='lost'?'못 찾은 곳을 주황색 점선으로 표시했어요.':done?'모든 차이를 찾았어요!':wrong?(s.seconds?'같은 부분이에요. 남은 시간이 3초 줄었어요.':s.count===1?'같은 부분이에요. 기록에 3초가 더해져요.':'같은 부분이에요. 다른 곳을 살펴보세요.'):hasHint?'점선 안을 두 그림에서 비교하세요.':qty?'발견 · '+label(s,s.found.at(-1)):'두 그림 중 어느 쪽을 눌러도 돼요.';
 const tools=done?'':`<div class="pmScanTools">${btn('clue','힌트 '+s.tips+'회','line','',s.tips&&!hasHint&&!locked?'':'disabled')}${btn('big',zoom?'전체 보기':'확대 보기','line','', 'aria-pressed="'+!!zoom+'"')}</div>`;
 const tabs=zoom?'<div class="pmSectors">'+['왼쪽 위','오른쪽 위','왼쪽 아래','오른쪽 아래'].map((t,j)=>btn('sector-'+(j+1),t,'opt','','aria-pressed="'+(j+1===zoom)+'"')).join('')+'</div>':'';
 const recap=done?'<ul class="pmAnswers">'+s.targets.map(t=>(s.found.includes(t)?'<li><b>✓</b>':'<li class="spMissed">미발견 · ')+label(s,t)+'</li>').join('')+'</ul>':'';
 return `<div class="pmStats pmScore"><b>${titles[s.scene]}</b><div class="pmCount">${each(s.targets.length,j=>'<i'+(j<qty?' class="pmChecked"':'')+'></i>')}<b>${qty} / ${s.targets.length}</b></div></div>
  ${tabs}<div class="pmPictures">${pair}</div>
  <div class="pmFeedback"><p class="pmCaption" role="status">${info}</p><span>오답 ${s.miss}회${s.miss&&s.count===1?(s.seconds?' · −':' · +')+s.miss*3+'초':''}</span></div>${tools}${recap}`;
}
export function aimPoint(el,event){
 const r=el.querySelector('.pmLandscape').getBoundingClientRect(),v=el.querySelector('.pmLandscape').viewBox.baseVal;
 const x=v.x+(event.clientX-r.left)*v.width/r.width,y=v.y+(event.clientY-r.top)*v.height/r.height;
 return {x:Math.max(0,Math.min(480,Math.round(x))),y:Math.max(0,Math.min(300,Math.round(y)))};
}
export function guide(el,pt){
 for(const aim of el.parentNode.querySelectorAll('.pmAim')){
  aim.setAttribute('visibility',pt?'visible':'hidden');
  if(pt)aim.setAttribute('transform',`translate(${pt.x} ${pt.y})`);
 }
}
export function steer(el,e,pt){
 const view=el.querySelector('.pmLandscape').viewBox.baseVal;
 const step=e.shiftKey?3:12;
 const [dx,dy]={ArrowLeft:[-1,0],ArrowRight:[1,0],ArrowUp:[0,-1],ArrowDown:[0,1]}[e.key];
 const x=Math.min(view.x+view.width-4,Math.max(view.x+4,(pt?.x??view.x+view.width/2)+dx*step));
 const y=Math.min(view.y+view.height-4,Math.max(view.y+4,(pt?.y??view.y+view.height/2)+dy*step));
 guide(el,{x,y});return {x,y};
}

export const sceneTitle=n=>titles[n]||'무작위';
const pressed=value=>'aria-pressed="'+!!value+'"';
function thumbnail(n,theme){
 if(n<4)return drawing({scene:n,level:0,targets:[],found:[]},theme,false,0,true).replaceAll('spotA','spotThumb'+n);
 return `<svg aria-hidden="true" viewBox="0 0 480 300" preserveAspectRatio="xMidYMid slice">${backdrop(n)}</svg>`;
}
export function spotOptions({level,scene,theme,album,clears={},challenge=false},btn,solo){
 const pictures=Array.from({length:album?8:4},(_,i)=>i+([0,4,12][album]));
 const gallery=pictures.map(n=>{
  const rank=clears[n];
  return btn('gallery-'+n,thumbnail(n,theme)+'<span>'+titles[n]+'</span>'+(rank?'<i aria-label="최고 '+rank+'별">'+('★'.repeat(rank))+'</i>':''),'spTile','',pressed(scene===n));
 }).join('');
 const levels=P.levelsFor('spot').map((l,i)=>btn('difficulty-'+i,l,'opt','',pressed(level===i)+' data-rank="'+(i+1)+'"')).join('');
 const profile=level<=1?'큰 소품 위주':level<=3?'소품과 무늬':level<=5?'세밀한 장식':'방향·개수·무늬';
 const mode=solo?`<div class="spPace">${btn('pace-0','시간 제한 없이','opt','',pressed(!challenge))}${btn('pace-1','90초 도전','opt','',pressed(challenge))}</div>`:'';
 return `<div class="spSelect"><div class="spAlbum">
  <div class="spLabel"><h3>그림 선택</h3>${btn('random','무작위','opt','',pressed(scene===-1))}</div>
  <div class="spPace">${btn('album-2','그림책 2권','opt','',pressed(album===2))}${btn('album-1','그림책 1권','opt','',pressed(album===1))}${btn('album-0','클래식','opt','',pressed(album===0))}</div>
  <div class="spTiles">${gallery}</div>
 </div><div class="spRules"><div class="spLabel"><h3>난이도</h3><span>${level+1} / 9</span></div>
 <div class="spLevels">${levels}</div><div class="spInfo" role="status"><b>${level+3}곳</b> · 힌트 ${P.hints(level)}회 · ${profile}</div>${mode}
 <p>${solo?(challenge?'오답마다 남은 시간이 3초 줄어들어요.':'오답마다 최종 기록에 3초가 더해져요.'):'두 사람이 시간 제한 없이 함께 찾아요.'}</p></div></div>`;
}
export function setupSpot(settings,btn,has){
 const picked=sceneTitle(settings.scene);
 return `<section class="sheet spSetup">
 <div class="spLead"><h2>내 그림책</h2><span>완성 ${Object.keys(settings.clears||{}).length} / ${P.spots.length}</span></div>
 ${spotOptions(settings,btn,true)}
 ${has?btn('local','진행 중인 판 이어하기','line')+'<small>혼자 새로 시작하면 이전 판이 교체됩니다.</small>':''}
 <div class="spStart">${btn('begin',picked+' · 혼자 시작','primary') +btn('room-spot','동료와 함께 찾기','line')}</div>
 </section>`;
}
