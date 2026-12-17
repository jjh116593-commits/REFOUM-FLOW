import {icons} from './icons.js';
import './arcade-rules.js';
const R=globalThis.RFArcade;
const img=(name,cls='')=>`<img alt="" draggable="false" class="${cls}" src="${new URL('./'+name+'.webp',import.meta.url).href}">`;
export function waveSprite(key,cls){
 const hero=key==='a'||key==='b',k=Number(key)-1;
 const view=hero?(key==='a'?'0 28 418 575':'418 28 418 575'):[8,371,728,1079].map(x=>x+' 20 360 360')[k];
 const asset=hero?'wave':'waveicons';
 return `<svg aria-hidden="true" class="wavePic ${cls}" viewBox="0 0 ${hero?'418 575':'360 360'}"><svg width="100%" height="100%" overflow="hidden" viewBox="${view}"><image width="${hero?1254:1448}" height="${hero?1254:1086}" href="${new URL('./'+asset+'.webp',import.meta.url).href}"/></svg></svg>`;
}
const paths={
 'grid':'M4 4h16v16H4z M4 9.33h16m-16 5.33h16M9.33 4v16M14.66 4v16',
 'chat':'M5 17Q2 16 2 13V9Q2 5 6 5H18Q22 5 22 9V13Q22 17 18 17H10L5 21Z',
 'fav':'M12 2.8l2.95 6.07 6.71.93-4.87 4.68 1.16 6.65L12 18l-5.95 3.13 1.17-6.65-4.88-4.68 6.71-.93Z',
 'minus':'M5 12h14',
 'calendar':'M7 3V7M17 3V7 M3 10H21M5 5H19Q21 5 21 7V19Q21 21 19 21H5Q3 21 3 19V7Q3 5 5 5Z M8.5 15l2 2 4.4-4.4',
 'shuffle':'M3 6h2c5 0 7 12 12 12h4m-3-3 3 3-3 3M3 18h2c1.7 0 3-1.4 4.4-3.3M14.6 9.4C16 7.4 17 6 18.5 6H21m-3-3 3 3-3 3',
 'swap':'M3 8h17l-4.5-4.5M21 16H4l4.5 4.5',
 'fire':'M12 3v18M5 10l7-7 7 7',
 'pause':'M8 6v12M16 6v12',
 'tile':'M6 3.5h10q2 0 2 2V17q0 2-2 2H6q-2 0-2-2V5.5q0-2 2-2zm2 18h10q3 0 3-3V8M8 11l3-3 3 3-3 3Z',
 'map':'M3 20V5l6-2 6 2 6-2v15l-6 2-6-2-6 2M9 3v15M15 5v15',
 'double':'M5 8H4C2 8 2 7 2 6V4Q2 2 4 2h6q2 0 2 2v1 M7 9q0-2 2-2h9q2 0 2 2v11q0 2-2 2H9q-2 0-2-2Z M11 14l2 2 3.5-4',
}
function ic(n){return icons[n]||`<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${paths[n]||''}"/></svg>`}
const themes=['cozy','lunch','night','wave'],themeNames=['포근한','도시락','별밤','파도섬']
function face(i,side){if(i==3)return tide(side-1);return img(themes[i]+'-'+side,'charface')}
function assist(i,game){
 if(i==3)return '<div class="sideart">'+spray(game==='bub'?0:3)+spray(game==='bub'?1:4)+spray(2)+'</div>'
 const t=themes[i]
 if(i===0)return `<div class="sideart ${game==='bub'?'bub':'pair'}"><div class="coverpic"></div></div>`
 if(i===1)return `<div class="sideart">${img('lunch-a')}</div>`
 return `<div class="sideart blueart">${img('night-a')}${img('night-b')}</div>`
}

function sticker(j){return `<i class="sticker" style="background-position:${j%5*25}% ${Math.floor(j/5)*25}%"></i>`}
const mark=[
 '<path d="M50 90Q-16 39 17 17Q35 7 50 28Q67 6 85 18Q115 39 50 90"/>',
 '<path d="M44 12Q50 0 56 12L67 33L90 37Q100 39 92 47L75 64L79 86Q80 97 69 91L50 81L29 92Q19 96 21 85L25 63L8 47Q0 39 12 37L34 33Z"/>',
 '<path d="M24 75C-13 8 64 27 88 8C92 68 68 98 33 83L73 30Z"/><path d="M9 95Q29 67 57 51L26 85Z"/>',
 '<ellipse cx="17" cy="39" rx="10" ry="13" transform="rotate(-22 17 39)"/><ellipse cx="38" cy="23" rx="10" ry="14"/><ellipse cx="62" cy="23" rx="10" ry="14"/><ellipse cx="83" cy="39" rx="10" ry="13" transform="rotate(22 83 39)"/><path d="M50 42Q63 42 74 57C92 80 78 92 61 86Q50 82 39 86C22 92 8 80 26 57Q37 42 50 42Z"/>',
 '<path fill-rule="evenodd" d="M50 19C66-6 95 13 83 35C112 39 103 75 78 70C84 97 55 106 48 82C32 107 4 86 18 66C-7 62 -1 25 24 33C14 6 41-1 50 19ZM50 39A12 12 0 1 0 50 63A12 12 0 1 0 50 39Z"/>',
 '<path d="M52 10C32 26 34 62 62 69Q79 74 92 63C81 99 34 102 15 67C3 39 24 10 52 10Z"/><path d="M73 7L79 26L96 30L79 36L73 55L67 36L50 30L67 26Z"/>',
 '<circle cx="50" cy="50" r="30"/><ellipse cx="50" cy="50" rx="48" ry="11" fill="none" stroke="currentColor" stroke-width="7" transform="rotate(-28 50 50)"/>',
 '<path d="M10 37L28 13H72L91 37L50 89Z"/><path d="M10 37H91M30 13L38 37L50 87L62 37L71 13" fill="none" stroke="#9852dc" stroke-width="4" opacity=".65"/>'
]
const codes=['rose','honey','jade','ocean','lilac']
function orb(i,n,cls=''){
 const k=i==2?[0,1,6,5,7][n]:n
 const icon=i==3?tide([4,6,8,1,11][n]):i==1?sticker([10,19,11,16,14][n]):`<svg viewBox="0 0 100 100" aria-hidden="true">${mark[k]}</svg>`
 return `<span class="orb ${codes[n]} ${cls}">${icon}</span>`
}
function barrel(i,angle){
 const palette=[
 ['#ffefb4','#e19a49','#995529','#ca7940','#89d8a7','#48976f','#105943'],
 ['#fff6b7','#f8ab29','#c7601f','#fb803a','#b4e885','#74b850','#447435'],
 ['#fff8b8','#ffd259','#b46b27','#eaa447','#8ba6ff','#3f61c7','#203581'],['#fff4ba','#ffcb51','#914937','#f29b49','#81fbf4','#399fc1','#2c527d']
 ][i]
 return `<svg class="cannon" viewBox="0 0 260 227" aria-hidden="true">
 <defs>${['wood','body','ring','knob'].map((key,j)=>`<linearGradient id="${key}${i}" x1="0" x2="${j===1||j===2?'100%':'20%'}" y2="${j===1||j===2?'0':'100%'}">
 ${[0,16,37,69,96,100].map((pos,b)=>`<stop offset="${pos}%" stop-color="${palette[[[1,0,1,1,2,3],[6,5,4,5,6,5],[2,1,0,1,2,1],[4,4,5,5,6,6]][j][b]]}"/>`).join('')}</linearGradient>`).join('')}</defs>
 <ellipse cx="130" cy="208" rx="118" ry="14" fill="#3e261d" opacity=".18"/>
 <rect x="17" y="181" width="226" height="28" rx="14" fill="url(#wood${i})"/>
 <path fill="url(#wood${i})" d="M37 181v-42a93 90 0 0 1 186 0v42z"/>
 <g transform="rotate(${angle*180/Math.PI} 130 143)">
 <rect x="68" y="25" width="124" height="143" rx="31" fill="url(#body${i})"/>
 <rect x="56" y="10" width="148" height="45" rx="18" fill="#452d14" opacity=".15"/>
 <rect x="54" y="5" width="152" height="42" rx="18" fill="url(#ring${i})"/>
 <ellipse cx="130" cy="10" rx="68" ry="9" fill="${palette[2]}"/>
 <path d="M68 23h124" stroke="#fff" stroke-width="4" opacity=".32"/>
 </g>
 <circle cx="130" cy="141" r="61" fill="url(#wood${i})"/>
 <circle cx="130" cy="142" r="46" fill="${palette[2]}"/>
 <circle cx="130" cy="140" r="42" fill="url(#knob${i})"/>
 <g transform="translate(101 109) scale(.59)" fill="${palette[0]}">${mark[i===0?3:i===1?4:1]}</g></svg>`
}
function tide(j){let x=[1.1,33.35,66.5,98.65][j%4],y=[5.3,52.0,100][Math.floor(j/4)]
 return `<i class="tide ${j>=4&&j<8?"second":""}" style="background-position:${x}% ${y}%"></i>`}
function spray(j){return `<i class="wavefriend" style="background-position:${j%3*50}% ${Math.floor(j/3)*100}%"></i>`}
function pic(i,v){
 let k=v>0?1+(v-1)%11:0
 if(i===3)return tide([4,0,1,2,6,7,5,10,3,11,8,9][k])
 let idx=[
 [0,'a','b',4,1,3,5,7,8,2,6,9],
 [10,'a','b',11,12,13,14,15,16,17,18,19],
 ['a','b',20,21,22,23,24,5,7,9,0,3]
 ][i][k]
 return typeof idx=='number'?sticker(idx):face(i,idx=='a'?1:2)
}
const blue='#143872',red='#c5212e',jade='#007054'
function dots(n){
 const pos={1:[[50,59]],2:[[50,35],[50,82]],3:[[28,31],[50,59],[72,87]],4:[[30,36],[70,36],[30,82],[70,82]],5:[[24,29],[76,29],[24,88],[76,88],[50,59]],6:[[29,24],[71,24],[29,59],[71,59],[29,94],[71,94]],7:[[22,21],[50,35],[78,50],[33,72],[67,72],[33,103],[67,103]],8:[[32,17],[68,17],[32,45],[68,45],[32,73],[68,73],[32,101],[68,101]],9:[0,1,2,3,4,5,6,7,8].map(k=>[20+k%3*30,24+Math.floor(k/3)*35])}[n]
 const r=n===1?38:n<=2?21:n<=4?16:n<=6?15:12.5
 return pos.map(([x,y],j)=>{
 let c=n==1?jade:n==2?[jade,blue][j]:n==3?[jade,red,blue][j]:n==4?[blue,jade,jade,blue][j]:n===5?j===4?red:blue:n==6?j<=1?jade:red:n==7?j<=2?red:jade:n==8?blue:j<=2?blue:j<=5?red:jade
 return `<g transform="translate(${x} ${y}) scale(${r/20})"><circle r="18" fill="none" stroke="${c}" stroke-width="5"/><circle r="11.3" fill="${c}"/><circle r="4.2" fill="#fff8eb"/>${n==1?'<circle r="11" stroke="#fff5d6" stroke-width="4" stroke-dasharray="3.5 4.12"/><circle r="6.5" fill="#b61122"/>':''}</g>`
 }).join('')
}
function bamboo(n){
 const pos=n===2?[[50,33],[50,86]]:n===3?[[50,31],[27,83],[73,83]]:n===5?[[23,30],[76,30],[23,89],[76,89],[50,59]]:n===6?[[23,30],[50,30],[77,30],[23,89],[50,89],[77,89]]:[[28,31],[72,31],[28,87],[72,87]]
 return pos.map(([x,y],k)=>`<g transform="translate(${x} ${y}) scale(${n==2?1.17:1})" fill="${n==5&&k==4?red:n===3&&!k||n===4&&k>1?blue:jade}">
 <rect x="-7.4" y="-20" width="14.8" height="40" rx="5"/><path d="M-2-17V18" stroke="#dffbe2" stroke-width="2.2"/><rect x="-10" y="-21" width="20" height="6" rx="3"/><rect x="-10" y="-3" width="20" height="6" rx="3"/><rect x="-10" y="15" width="20" height="6" rx="3"/></g>`).join('')
}
function character(s,col,size,y=59){return `<text fill="${col}" font-family="'Noto Serif CJK KR','Batang','Songti SC','Malgun Gothic',serif" font-size="${size}" font-weight="900" text-anchor="middle" x="50" y="${y}" dominant-baseline="central">${s}</text>`}
const mahjongTypes=['中','p5','b3','三萬','發','p1','b5','東','p8','九萬','p3','b4','南','p6','二萬','西']
function mahjong(j){
 const m=mahjongTypes[j]
 return `<svg viewBox="0 0 100 118" class="kanji" aria-hidden="true">${m[0]==='p'?dots(+m[1]):m[0]==='b'?bamboo(+m[1]):m.length==2?character(m[0],blue,58,26)+character('萬',red,64,81):character(m,m=='中'?red:m=='發'?jade:blue,95,55)}</svg>`
}

function newCover(id,i){
 const artname=['go','su'].includes(id)
 if(i===0)return '<i class="coverpic"></i>'
 if(id==='travel'&&i!==3)return `<i class="coverpic" style="background-position:${50*i}% 0"></i>`
 let middle=''
 if(id==='travel'){
  return `<span class="journeyart">${spray(0)}${spray(2)}${spray(1)}<svg viewBox="0 0 170 54"><path d="M8 10H162L145 35Q139 43 131 43H42Q27 43 19 32Z" fill="#fb7661" stroke="#472e2b" stroke-width="3.4"/><path d="M8 13H160" stroke="#fff3db" stroke-width="5"/><path d="M8 42q10 8 19 0q9 7 18 0q11 7 20 0q11 7 20 0q10 8 20 0q10 8 19 0q10 8 19 0q10 8 19 0" stroke="#25b7d7" stroke-width="7"/><circle cx="85" cy="25" r="15" fill="#fff" stroke="#46241b" stroke-width="2"/><circle cx="85" cy="25" r="7" fill="#fb7561" stroke="#472e2b" stroke-width="2"/><path d="M85 14v-4M85 40v-4M72 25h-3M97 25h3" stroke="#f04e63" stroke-width="6"/></svg></span>`
 }
 if(i===3&&!artname){
  return `<span class="mixheads party">${spray(id==='bub'?0:3)}${spray(id==='bub'?1:4)}${spray(2)}</span>`
 }
 if(id==='go'){
  middle=`<span class="tinygo"><svg viewBox="0 0 110 55">
  <g stroke="#794316" stroke-width="1">${Array.from({length:8},(_,k)=>'<path d="M'+(6+14*k)+' 3v48"/>').join('')}<path d="M2 6h106M2 20h106M2 34h106M2 48h106"/></g>${[[2,1],[3,1],[3,2],[4,3],[4,1],[2,3]].map(([x,y],j)=>`<ellipse cx="${6+x*14}" cy="${6+y*14}" rx="6.8" ry="6.2" fill="${j%2?'#fff':'#372723'}" stroke="#654d3a" stroke-width=".7"/>`).join('')}</svg></span>`
 }else if(id==='su'){
  middle='<span class="tinysu">'+['1','','3','','2','','3','','1'].map(x=>'<i>'+x+'</i>').join('')+'</span>'
 }else if(id==='bub'){
  middle='<span class="tinybub">'+[1,0,3].map(n=>orb(i,n)).join('')+'</span>'
 }else if(id==='pair'){
  middle='<span class="tinypair"><b>'+pic(i,0)+'</b><b>'+pic(i,0)+'</b></span>'
 }
 return `<span class="mixheads">${face(i,1)}${face(i,2)}${middle}</span>`
}

function spanBall(i,n,k,extra=''){
 const [x,y]=R.hex(k)
 return `<span class="ball ${extra}" style="left:${x/9}%;top:${y/11.9}%">${orb(i,n)}</span>`
}
function bubble(i,s,angle,swap,bt,plus=0,lastSlot=0){
 const nowOrb=swap?s.next:s.current,nextOrb=swap?s.current:s.next
 const heap=Object.entries(s.board)
 const {pts,spot}=R.trace(s,angle)
 const x=450+132*Math.sin(angle),y=1082-132*Math.cos(angle)
 let balls=Array.from(heap,([k,n])=>spanBall(i,n,k)).join('')
 const dotColor=['#177964','#097959','#ffe894','#0c556d'][i]
 return `<div class="tray shoottray"><div class="range" tabindex="0" role="group" aria-label="누르거나 좌우 방향키로 조준하고 발사 버튼 또는 스페이스 키로 쏘세요."><div class="meadow"></div><div class="lights"></div>
 ${balls}
 <svg class="guide" viewBox="0 0 900 1190">
 <g opacity="${i===2?'.74':'.68'}"><path d="M15 796H885" stroke="${i==2?'#ffb3b4':'#c3705c'}" stroke-width="4.5" stroke-dasharray="14 17"/>
 <path d="M0 781l24 15-24 15zM900 781l-24 15 24 15z" fill="${i==2?'#ffaba4':'#c76b5a'}" stroke="none"/></g>
 <path d="M${pts.map(p=>p.join(' ')).join(' L')}" stroke="${dotColor}" stroke-dasharray="1 34" stroke-width="12"/>
 </svg>
 ${spot<0?'':spanBall(i,nowOrb,spot,'target')}
 ${plus?`<b class="burst" style="left:${Math.max(6,Math.min(73,R.hex(lastSlot)[0]/9-7))}%;top:${R.hex(lastSlot)[1]/11.9}%">+${plus}</b>`:''}
 <div class="buddy leftpal">${i==3?spray(0):face(i,1)}<i></i><i></i></div>
 <div class="buddy rightpal">${i==3?spray(1):face(i,2)}<i></i><i></i></div>
 ${barrel(i,angle)}
 <div class="ball loaded" style="left:${x/9}%;top:${y/11.9}%">${orb(i,nowOrb)}</div>
 ${bt('swap',`<small>다음</small>${orb(i,nextOrb)}`,'nextball','다음 버블과 교체')}
 </div></div>`
}
function tileLine(markPath,{w,h}){
 if(!markPath||!markPath.length)return ''
 const coords=markPath.map(([x,y])=>[Math.min(w*100+10,Math.max(-10,x*100+50)),Math.min(h*100+13,Math.max(-13,y*100+50))])
 if(coords.length>2){
  for(let k of [0,coords.length-1]){
   let p=coords[k],z=coords[k===0?1:k-1]
   p[0]+=Math.sign(z[0]-p[0])*44
   p[1]+=Math.sign(z[1]-p[1])*44
  }
 }
 let line='M'+coords[0].join(' ')
 for(let i=1;i<coords.length-1;i++){
  const [x,y]=coords[i],p=coords[i-1],n=coords[i+1]
  line+='L'+[x+12*Math.sign(p[0]-x),y+12*Math.sign(p[1]-y)].join(' ')+' Q'+[x,y,x+12*Math.sign(n[0]-x),y+12*Math.sign(n[1]-y)].join(' ')
 }
 line+=' L'+coords.at(-1).join(' ')
 return `<svg class="linkLine" viewBox="0 0 ${w*100} ${h*100}" preserveAspectRatio="none"><path d="${line}" stroke="var(--lineout)" stroke-width="16"/><path d="${line}" stroke="var(--linein)" stroke-width="7"/>${[coords[0],coords.at(-1)].map(([x,y])=>`<circle cx="${x}" cy="${y}" r="9" fill="var(--linein)" stroke="var(--lineout)" stroke-width="6"/>`).join('')}</svg>`
}
export {ic,themes,themeNames,face,assist,newCover,pic,mahjong,mahjongTypes,bubble,tileLine,orb};
