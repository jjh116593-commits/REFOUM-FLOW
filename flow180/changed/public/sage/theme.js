/* Shared FLOW/SIGNAL view preferences. No clinical or account data goes in the preference value. */
(() => {
 'use strict';
 const html=document.documentElement, $=s=>document.querySelector(s);
 const colors={
  '포레스트 그린':['#105744','#096546'], '오션 블루':['#20567A','#126F80'],
  '세이지':['#506B59','#48654E'], '모카':['#704F43','#86583E'], '그라파이트':['#343A43','#485463']
 };
 const defaults={title:'#506B59',accent:'#48654E',sync:true,signal:'세이지',glass:true,opacity:25,shine:15,size:100,zoom:112,hover:true,shift:0,flat:false,compactQueue:true,autoDock:true,showAlertText:true,soon:3,urgent:1};
 const fields=Object.keys(defaults);
 const valid=v=>typeof v==='string'&&/^#[a-f0-9]{6}$/i.test(v);
 const clamp=(v,l,h,d)=>Number.isFinite(v)?Math.min(h,Math.max(l,v)):d;
 const limits={opacity:[0,85],shine:[0,70],size:[80,135],zoom:[100,140],shift:[-1,1],soon:[2,15],urgent:[1,10]};
 const mode=()=>Object.keys(colors).find(k=>colors[k][0]===draft.title&&colors[k][1]===draft.accent);
 const ink=hex=>{
  const [r,g,b]=hex.slice(1).match(/../g).slice(-3).map(h=>parseInt(h,16)/255).map(x=>x<=.04045?x/12.92:((x+.055)/1.055)**2.4);
  return (.2126*r+.7152*g+.0722*b)>.18?'#101a15':'#ffffff';
 };
 let key='',quick=false,draft=null,saved={...defaults},activeDialog=null;
 function get(){
  let data;
  try{data=JSON.parse(localStorage.getItem(key))}catch{}
  const out={...defaults};
  if(!data)return out;
  for(const k of fields){
   const v=data[k];
   if(k in limits)out[k]=clamp(v,...limits[k],out[k]);
   else if(typeof out[k]==='boolean'&&typeof v==='boolean')out[k]=v;
   else if(k==='signal'&&Object.hasOwn(colors,v))out[k]=v;
   else if((k==='title'||k==='accent')&&valid(v))out[k]=v.toUpperCase();
  }
  out.urgent=Math.min(out.urgent,out.soon-1);return out;
 }
 function paint(p){
  const [title,accent]=quick&&!p.sync?colors[p.signal]:[p.title,p.accent];
  const t=ink(title),a=ink(accent),glass=p.glass&&!matchMedia('(prefers-reduced-transparency:reduce)').matches;
  for(const [name,value] of Object.entries({title,accent,ti:t,ai:a,logo:t==='#ffffff'?1:0,opacity:glass?1-p.opacity*.0082:1,glow:glass?p.shine/100:0,
    dock:p.size/100,magnify:p.hover?p.zoom/100:1,shift:p.shift})){
   html.style.setProperty('--sg-'+name,String(value));
  }
  html.dataset.sage=glass?'glass':'solid';
  html.dataset.depth=p.flat?'flat':'normal';
  html.dataset.shortQueue=String(p.compactQueue);
  html.dataset.alertText=String(p.showAlertText);
  if(!p.autoDock)document.body?.removeAttribute('data-clear-tools');
  if(!quick&&top===self)window.chrome?.webview?.postMessage('sage-title:'+title);
  document.dispatchEvent(new Event('rf-sage-layout'));
 }
 function store(p){
  try{localStorage.setItem(key,JSON.stringify(p))}catch{return false}
  saved={...p};paint(saved);return true;
 }
 function bind(id,isQuick=false){
  const next='refoum-sage-v1:'+String(id||'local');
  if(next===key&&quick===isQuick)return;
  activeDialog?.close();quick=isQuick;key=next;saved=get();paint(saved);
 }
 addEventListener('storage',e=>{
  if(key&&(!e.key||e.key===key)){saved=get();if(!draft)paint(saved)}
 });
 const screenBuild='1.8.0';
 function versionInfo(container){
  const read=v=>/^\d+\.\d+\.\d+(\.\d+)?$/.test(v||'')?v:'';
  const host=window.__REFOUM_UNIFIED_CONTEXT__;
  const installed=read(host?.installedBuild);
  const screen=read(document.querySelector('meta[name="refoum-ui-revision"]')?.content?.replace(/^v/,""))||screenBuild;
  function row(label,value,note){
   const line=document.createElement('div');
   for(const item of [label,value,note]){
    const cell=document.createElement('span');cell.textContent=item;line.append(cell);
   }
   container.append(line);
  }
  const offline=location.protocol==='file:'||location.pathname.startsWith('/training');
  function fill(server,protocol=server){
   container.replaceChildren();
   row('서버',server||'확인 불가',server?'연결 확인':offline?'교육·로컬':'연결 확인 필요');
   row('현재 화면',screen,!server?'비교 불가':server===screen?'서버와 일치':'저장 후 다시 열기');
   const family=v=>v.split('.').slice(0,3).join('.');
   const different=protocol&&installed&&family(protocol)!==family(installed);
   const newer=different&&protocol.localeCompare(installed,'en',{numeric:true})>0;
   row('이 PC 설치본',installed||'확인 불가',!host?'브라우저만 사용 중':!installed?'설치 정보 없음':!server?'비교 불가':newer?'직원용 패치 권장':different?'서버 버전 확인':server===installed?'서버와 일치':'호환 버전');
  }
  fill('');
  if(!offline)fetch('/api/config',{cache:'no-store',credentials:'same-origin',signal:AbortSignal.timeout(4500)})
    .then(res=>res.ok?res.json():null).then(data=>fill(read(data?.uiRevision?.replace(/^v/,""))||read(data?.version),read(data?.version))).catch(()=>fill(''));
 }

 function edit(dock=false){
  if(activeDialog||!key)return;
  draft={...saved};
  const dialog=document.createElement('dialog');activeDialog=dialog;
  dialog.className='sgDialog';dialog.setAttribute('aria-labelledby','sgHead');
  const group=(k,label)=>`<label class="sgColor"><span>${label}</span><input type="color" data-pick="${k}" aria-label="${label} 색상 선택"><input aria-label="${label} 색상 코드" type="text" data-code="${k}" maxlength="7" spellcheck="false"></label>`;
  const toggle=(k,label)=>`<label class="sgSwitch">${label}<input data-bool="${k}" type="checkbox" role="switch"></label>`;
  const slider=(k,label)=>`<label class="sgScale">${label}<output></output><input data-range="${k}" type="range" min="${limits[k][0]}" max="${limits[k][1]}"></label>`;
  const palette=`<h3>색상 및 유리 효과</h3><b>색상 테마</b>
   <div class="sgSwatches">${Object.entries(colors).map(([name,[col]])=>`<button type="button" data-swatch="${name}" title="${name}" aria-label="${name}" style="--swatch:${col}"></button>`).join('')}
   <label title="사용자 지정 색상"><input type="color" data-pick="both" aria-label="사용자 지정 색상"></label></div>
   <div class="sgName"></div>${group('title','제목 표시줄')}${group('accent','강조색')}<hr>
   ${toggle('glass','리퀴드 글라스')}${slider('opacity','투명도')}${slider('shine','빛 반사')}<hr>
   ${toggle('sync','간편업무에 같은 색상 적용')}
   <label class="sgSeparate">간편업무 테마<select data-signal>${Object.keys(colors).map(n=>'<option>'+n+'</option>').join('')}</select></label>
   <hr><h3>가독성과 조작</h3>${toggle('flat','그림자 줄이기')}${toggle('showAlertText','종료 임박 단계 표시')}
   ${quick?'':toggle('compactQueue','대기 목록 간결하게 보기')+toggle('autoDock','가려지는 베드 조작 시 하단 도구 접기')}
   <hr><h3>치료 타이머</h3>${slider('soon','노란색 · 종료 예정')}${slider('urgent','주황색 · 종료 임박')}<p>화면과 요약에만 적용됩니다. 실제 종료 알림 시간은 유지됩니다.</p>`;
  dialog.innerHTML=`<header><strong id="sgHead">${dock?'호출바 설정':'화면 설정'}</strong><button type="button" aria-label="창 닫기" data-dismiss>×</button></header>
   <div class="sgScroll">${dock?slider('size','기본 크기')+toggle('hover','포인터를 올리면 확대')+slider('zoom','확대 크기')+'<p>왼쪽 손잡이로 위치를 옮기고 오른쪽 손잡이로 크기를 조절하세요. 벨 버튼으로 호출바를 접고 펼칠 수 있습니다.</p>':palette}
   ${dock?'':'<hr><h3>업데이트 확인</h3><div class="careBuild" aria-live="polite"></div><p>서버에서 받은 화면과 PC에 설치한 프로그램의 버전은 다를 수 있습니다.</p>'}
   <div role="alert"></div></div>
   <footer><button data-reset>기본값 복원</button><button data-dismiss>취소</button><button data-apply>적용</button></footer>`;
  const all=s=>[...dialog.querySelectorAll(s)];
  function sync(){
   paint(draft);
   if(!dock){
    const theme=mode();
    dialog.querySelector('.sgName').textContent=(theme||'사용자 지정')+(theme==='세이지'?'   ·   기본':'');
    all('[data-swatch]').forEach(e=>e.setAttribute('aria-pressed',String(e.dataset.swatch===theme)));
    all('[data-code]').forEach(e=>{if(e!==document.activeElement)e.value=draft[e.dataset.code]});
    all('[data-pick]').forEach(e=>e.value=draft[e.dataset.pick]||draft.title);
    dialog.querySelector('[data-signal]').value=draft.signal;
    dialog.querySelector('.sgSeparate').hidden=draft.sync;
   }
   all('[data-bool]').forEach(e=>e.checked=draft[e.dataset.bool]);
   all('[data-range]').forEach(e=>{
    const k=e.dataset.range;e.value=draft[k];const timing=['soon','urgent'].includes(k);
    e.previousElementSibling.textContent=e.value+(timing?'분 전':'%');
    if(timing){e.max=k==='urgent'?Math.min(10,draft.soon-1):15;return}
    e.disabled=dock?(k==='zoom'&&!draft.hover):!draft.glass;
   });
  }
  dialog.oninput=e=>{
   const t=e.target,d=t.dataset;
   if(d.pick==='both')draft.accent=draft.title=t.value.toUpperCase();
   else if(d.pick)draft[d.pick]=t.value.toUpperCase();
   else if(d.code){const v='#'+t.value.trim().replace(/^#/,'');if(!valid(v))return;draft[d.code]=v.toUpperCase()}
   else if(d.bool)draft[d.bool]=t.checked;
   else if(d.range){draft[d.range]=Number(t.value);draft.urgent=Math.min(draft.urgent,draft.soon-1)}
   else if('signal' in d)draft.signal=t.value;
   sync();
  };
  dialog.addEventListener('focusout',e=>{if(e.target.dataset.code)e.target.value=draft[e.target.dataset.code]});
  dialog.onclick=e=>{
   const d=e.target.dataset;
   if(d.swatch){[draft.title,draft.accent]=colors[d.swatch];sync()}
   if('reset' in d){for(const k of fields)if(['size','hover','zoom','shift'].includes(k)===dock)draft[k]=defaults[k];sync()}
   if('dismiss' in d)dialog.close();
   if('apply' in d){
    if(!store(draft)){dialog.querySelector('[role=alert]').textContent='현재 기기에서 설정을 저장할 수 없습니다.';return}
    dialog.close();
   }
  };
  dialog.onclose=()=>{if(dialog===activeDialog){activeDialog=draft=null;paint(saved)}dialog.remove()};
  document.body.append(dialog);dialog.showModal();sync();if(!dock)versionInfo(dialog.querySelector('.careBuild'));
 }
 document.addEventListener('click',e=>{
  const b=e.target.closest?.('[data-sg-edit]');if(b)edit(b.dataset.sgEdit==='dock');
 });
 window.RFSage=Object.freeze({bind,edit,phase:(ms,paused=false)=>paused?'paused':ms<=0?'due':ms<=saved.urgent*60000?'urgent':ms<=saved.soon*60000?'soon':'normal',settings:()=>({...saved}),dock:(size,shift)=>store({...saved,size:clamp(size,80,135,100),shift:clamp(shift,-1,1,0)})});
})();
