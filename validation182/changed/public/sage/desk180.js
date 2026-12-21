/* FLOW v180, per-account workspace options and secure-LAN device review. */
(()=>{
'use strict';
if(window.self!==window.top||location.pathname.includes('training'))return;
let account='',owner=false,session=0,pulse,dialog,web,announced=0,device,pet;
const $=s=>document.querySelector(s),native=()=>window.__REFOUM_UNIFIED_CONTEXT__;
const node=(t,c='',v='')=>{const el=document.createElement(t);if(c)el.className=c;el.textContent=v;return el};
function btn(label,action,c=''){const el=node('button',c,label);el.type='button';el.onclick=action;return el}
const line=(...a)=>{const l=node('div','d18line');l.append(...a);return l};
function pref(k,v){try{const key='rf180desk:'+account+':'+k;if(arguments.length>1)localStorage.setItem(key,JSON.stringify(v));return JSON.parse(localStorage.getItem(key))}catch{return null}}
const currently=()=>account&&String(window.RFModes180?.user()||'')===account;
function box(title){
 dialog?.close();const el=dialog=node('dialog','d18box');
 el.setAttribute('aria-label',title);
 el.append(line(node('strong','d18title',title),btn('닫기',()=>el.close())));
 el.onclose=()=>el.remove();document.body.append(el);el.showModal();return el
}
function profile(){
 const el=box('개인 화면 설정');
 el.append(node('h3','','업무별 기본 배치'));
 const row=line();el.append(row);
 for(const [v,name] of [['therapy','물리치료실'],['frontdesk','안내데스크'],['admin','관리자']]){
  const a=btn(name,()=>{if(!currently())return;pref('layout',v);window.RFModes180?.profile(v);el.close()});
  if(pref('layout')===v)a.className='d18ok';row.append(a)
 }
 const edit=btn('색상 · 유리 효과 · 타이머',()=>{el.close();window.RFSage?.edit(false)});
 el.append(node('h3','','화면 설정'),line(edit,btn('위젯 · 단축키',()=>{el.close();window.RFModes180?.customize()})));
 el.append(node('h3','','화면 구석에 둘 캐릭터'));
 const pets=line();el.append(pets);
 for(const [i,name] of ['숨김','고양이','강아지','별','달'].entries()){
  const choose=btn(name,()=>{pref('pet',i);paintPet();for(const p of pets.children)p.classList.toggle('d18ok',p===choose)});
  if((pref('pet')||0)===i)choose.className='d18ok';pets.append(choose);
 }
 el.append(node('p','','현재 직원의 이 PC에만 적용됩니다. 캐릭터를 누르면 숨길 수 있습니다.'))
}
function paintPet(){
 pet?.remove();const f=[null,'cozy-1','cozy-2','night-1','night-2'][pref('pet')];if(!f||!currently())return;
 pet=btn('',()=>{pref('pet',0);pet.remove()},'d18pet');pet.title='캐릭터 숨기기';pet.setAttribute('aria-label',pet.title);
 const pic=node('img');pic.alt='';pic.src='/fix67/mini/'+f+'.webp';pet.append(pic);document.body.append(pet)
}
const stamp=t=>new Date(t).toLocaleString('ko-KR',{month:'numeric',day:'numeric',hour:'2-digit',minute:'2-digit'});
async function api(cmd){
 const mark=session;
 const r=await fetch('/api/staff/pc180',{method:cmd?'POST':'GET',cache:'no-store',headers:{'Content-Type':'application/json','X-Care-Version':'1.9.182'},body:cmd?JSON.stringify({...cmd,actor:account}):undefined});
 const v=await r.json();if(mark!==session||!currently())throw Error('다시 로그인하세요.');
 if(!r.ok)throw Error(v.message||v.error||'관리자 권한과 업무 상태를 확인하세요.');return v
}
function notice(text){
 const bar=node('div','d18notice');bar.setAttribute('role','status');bar.append(node('span','',text),btn('확인',()=>bar.remove()));document.body.append(bar);setTimeout(()=>bar.remove(),30000)
}
function sound(){
 const ac=new AudioContext(),osc=ac.createOscillator(),gain=ac.createGain();
 gain.gain.setValueAtTime(.07,ac.currentTime);gain.gain.exponentialRampToValueAtTime(.0001,ac.currentTime+.54);
 osc.connect(gain).connect(ac.destination);osc.frequency.value=660;osc.start();osc.stop(ac.currentTime+.6);osc.onended=()=>ac.close()
}
async function ping(){
 if(!currently())return;
 const fields=Array.from(document.querySelectorAll('#flowDockCall input,.query input,textarea')).some(t=>t.value?.trim()&&t.offsetWidth&&!t.closest('.d18box'));
 const r=await api({op:'status',id:device,station:native()?.station||localStorage.getItem('pt-board-station-v1910'),app:native()?.installedBuild,sound:pref('test')>Date.now()-86400000,dirty:fields});
 if(r.due&&Date.now()>=r.due&&r.due!==announced&&!r.hold){
  announced=r.due;notice('업데이트 점검 예약 시각입니다. 작업을 저장하고 관리자와 설치 시간을 확인하세요.')
 }
}
async function admin(){
 const d=box(owner?'직원 PC 관리':'이 PC 점검');
 const msg=node('p','d18status','연결 확인 중…');msg.setAttribute('role','status');
 const test=btn('테스트 소리 재생',()=>{
  try{sound();const yes=btn('들렸어요',async()=>{pref('test',Date.now());await admin()},'d18ok');
  test.replaceWith(yes,btn('안 들려요',async()=>{pref('test',0);await admin()}))}catch{msg.textContent='출력 장치와 브라우저 소리 권한을 확인하세요.'}
 });
 const actions=line(test,btn('버전 확인',()=>{d.close();window.RFSage.edit(false)}));
 const backup=$('[data-action="safe-update"]');
 if(owner&&backup)actions.append(btn('백업 · 업데이트 준비',()=>{d.close();backup.click()}));
 d.append(node('p','','이 화면의 기기 번호 '+device.slice(-6).toUpperCase()+' · 소리 확인은 24시간 동안 유효합니다. 실제 수신·스피커는 별도 확인하세요.'),actions,msg);
 try{
  await ping();msg.textContent='서버 연결 정상 · '+(pref('test')>Date.now()-86400000?'테스트 소리 확인':'소리 점검 필요');
  if(!owner)return;
  const info=await api();
  if(info.policy){
   const rule=info.policy,control=node('section','stdPolicy');
   const enabled=node('input');enabled.type='checkbox';enabled.checked=rule.enabled;enabled.setAttribute('role','switch');enabled.setAttribute('aria-label','직원용 자동 설치');
   const hour=node('select');hour.setAttribute('aria-label','설치 시작 시각');
   for(let i=0;i<24;i++){const opt=node('option','',String(i).padStart(2,'0')+':00 이후');opt.value=i;hour.append(opt)}
   hour.value=rule.hour;
   const idle=node('input');idle.type='number';idle.min=10;idle.max=120;idle.value=rule.idle;idle.setAttribute('aria-label','미사용 시간(분)');
   const status=node('p','d18status');
   const apply=btn('예약 설정 저장',async()=>{
    if(!idle.checkValidity()||!idle.value){idle.reportValidity();return}
    apply.disabled=true;
    try{
     await api({op:'policy',id:device,enabled:enabled.checked,hour:+hour.value,idle:+idle.value});
     status.textContent=enabled.checked?'직원 PC가 연결되면 자동 설치 조건을 확인합니다.':'자동 설치를 껐습니다.';
    }catch(e){status.textContent=e.message}finally{apply.disabled=false}
   },'d18ok');
   control.append(line(node('strong','','직원 PC 자동 업데이트'),enabled),
    node('p','','직원용 1.9.181 이상에서 사용합니다. 서버 버전에 맞는 검증된 직원용 패치만 미리 받습니다.'),
    line(node('b','','설치 시작'),hour),line(node('b','','PC 미사용 시간(분)'),idle),
    node('p','','치료·대기·호출, 작성 중인 내용, 업무 웹 또는 연결 문제가 있으면 보류합니다. 설치 1분 전 알려 드리며 앱만 다시 시작합니다.'),
    line(apply),status);
   d.append(control);
   const stages={current:'적용 완료',waiting:'설치 대기',working:'업무 중',downloading:'패치 받는 중',ready:'설치 준비 완료',deferred:'내일로 연기',installing:'설치 중',error:'업데이트 확인 필요',login:'자동 로그인 필요',recovered:'이전 버전 복구',offline:'연결 확인 필요'};
   const list=node('section','stdAgents'),agents=info.agents||[];
   list.append(line(node('strong','','직원용 앱 · '+agents.filter(a=>a.online&&a.stage==='current').length+' / '+agents.length+'대 최신'),btn('새로고침',admin)));
   if(!agents.length)list.append(node('p','','자동 업데이트를 지원하는 직원용 앱의 연결을 기다립니다.'));
   for(const a of agents){
    const group=node('article','d18item'),station=({therapy:'물리치료실',frontdesk:'안내데스크',manual:'도수치료실',radiology:'방사선실'})[a.station]||'직원';
    group.append(line(node('b','',station+' · '+a.id.slice(-6).toUpperCase()),node('span','',a.app),node('strong','',a.online?stages[a.stage]:'연결 확인 필요')),node('p','',[a.hold,stamp(a.at)].filter(Boolean).join(' · ')));
    list.append(group);
   }
   d.append(list,node('h3','','화면별 수동 점검 예약'));
  }
  msg.textContent='서버 '+info.version+' · '+(info.stop||'예약 가능')+' · '+(info.verified?'백업 검증 '+stamp(info.verified):'준비 백업 전');
  d.append(node('p','','최근 24시간 접속한 화면을 기준으로 표시합니다. 같은 PC라도 브라우저 프로필마다 번호가 다를 수 있습니다. 예약 시각에 접속·업무 상태를 다시 확인하고 설치 준비 알림을 보냅니다. 실제 설치는 관리자가 승인된 파일로 진행하세요.'));
  const input=node('input');input.type='datetime-local';input.setAttribute('aria-label','업데이트 점검 시각');
  const n=new Date(Date.now()+3600000);input.value=new Date(+n-n.getTimezoneOffset()*60000).toISOString().slice(0,16);
  d.append(line(node('strong','','점검 시각'),input));
  for(const c of info.rows){
   const station=({therapy:'치료실',frontdesk:'데스크',radiology:'방사선실',manual:'도수실'})[c.station]||'직원';
   const a=btn(c.due?'예약 취소':'점검 예약',async()=>{
    a.disabled=true;
    try{await api({op:c.due?'cancel':'plan',due:input.value?new Date(input.value).getTime():null,id:c.id});await admin()}
    catch(e){a.disabled=false;msg.textContent=e.message;msg.scrollIntoView({block:'nearest'})}
   });
   a.disabled=!c.due&&!!c.hold;
   const group=node('div','d18item');
   group.append(line(node('b','',station+' · '+c.id.slice(-6).toUpperCase()),node('span','',c.online?'연결됨':'오프라인'),a),node('p','',['화면 '+(c.screen||'미확인'),'설치 '+(c.app||'확인 불가'),c.sound?'소리 확인':'소리 미확인',c.hold||'',c.due?stamp(c.due)+' 예약':''].filter(Boolean).join(' · ')));d.append(group)
  }
 }catch(e){msg.textContent=e.message}
}
// Browser embeds are sandboxed without origin or access to FLOW. Native external profiles use WebView2.
function address(value){
 const s=String(value||'').trim();if(!s||s.length>2048||/[\x00-\x1f]/.test(s))return null;
 try{
  const a=new URL(/^[\w+.-]+:/.test(s)?s:/\./.test(s)&&!/[\s]/.test(s)?'https://'+s:'https://search.naver.com/search.naver?query='+encodeURIComponent(s));
  if(a.protocol!=='https:'||a.username||a.password||a.origin===location.origin)return null;
  return a.href
 }catch{return null}
}
function browser(){
 if(!currently())return;
 if(native()?.modes180&&window.chrome?.webview){window.chrome.webview.postMessage('r180:web');return}
 if(web){web.hidden=false;web.querySelector('input')?.focus();return}
 web=node('aside','d18web');web.setAttribute('aria-label','업무 웹');document.body.append(web);
 const w=web,home=node('div','d18home'),frames=node('div','d18frames'),strip=node('div','d18strip'),msg=node('div','d18msg');
 const box=node('input');box.type='search';box.placeholder='웹 주소 또는 검색어';box.setAttribute('aria-label',box.placeholder);box.maxLength=2048;box.autocomplete='off';
 const range=node('input');range.type='range';range.min='30';range.max='93';range.value=Number(pref('split'))||52;range.setAttribute('aria-label','웹 너비');
 range.oninput=()=>{w.style.width=range.value+'vw';pref('split',Number(range.value))};range.oninput();
 const pages=[],closed=[];let cur=null;
 function select(p){
  cur=p;home.hidden=!!p;box.value=p?.link||'';msg.textContent=p?'화면이 비거나 로그인이 필요하면 새 탭에서 여세요.':'환자 정보는 외부 검색창에 입력하지 마세요.';
  for(const q of pages){q.frame.hidden=q!==p;q.bt.className=q===p?'d18ok':''}
  if(p){clearTimeout(p.sleep);if(!p.frame.hasAttribute('src'))p.frame.src=p.link}
 }
 function open(href,external){
  if(!currently())return;
  const link=address(href);if(!link){msg.textContent='검색어나 HTTPS 주소를 입력하세요.';return}
  if(external){window.open(link,'_blank','noopener,noreferrer');return}
  if(pages.length>=8){msg.textContent='열어 둔 탭 한 개를 먼저 닫으세요.';return}
  const frame=node('iframe');frame.setAttribute('sandbox','allow-scripts allow-forms');frame.referrerPolicy='no-referrer';frame.setAttribute('allow','camera \'none\'; microphone \'none\'; geolocation \'none\'');
  frame.title=new URL(link).hostname;
  const p={link,frame};p.bt=btn(frame.title,()=>select(p));p.bt.title=link;
  const close=btn('×',()=>{closed.unshift(link);closed.splice(8);pages.splice(pages.indexOf(p),1);frame.remove();part.remove();if(cur===p)select(pages.at(-1))});close.setAttribute('aria-label',frame.title+' 닫기');
  const part=line(p.bt,close);pages.push(p);frames.append(frame);strip.append(part);select(p)
 }
 const presets=[['구글 시트','https://sheets.google.com/'],['네이버','https://www.naver.com/'],['유튜브','https://www.youtube.com/'],['구글','https://www.google.com/'],['네이버 지도','https://map.naver.com/']];
 function draw(){
  home.replaceChildren(node('h3','','자주 쓰는 사이트'));
  const quick=line();home.append(quick);
  for(const [name,url] of presets)quick.append(btn(name+' ↗',()=>open(url,true)));
  const saved=pref('links');const pinned=Array.isArray(saved)?saved.filter(x=>typeof x?.title==='string'&&address(x.link)).slice(0,24):[];
  home.append(node('h3','','고정 문서와 사이트'));
  for(const x of pinned)home.append(line(btn(x.title+' ↗',()=>open(x.link,true)),btn('해제',()=>{pref('links',pinned.filter(y=>y!==x));draw()})));
  const name=node('input');name.placeholder='바로가기 이름';name.maxLength=40;name.setAttribute('aria-label',name.placeholder);
  const url=node('input');url.placeholder='https://…';url.setAttribute('aria-label','고정할 주소');url.autocomplete='off';
  home.append(line(name,url,btn('고정',()=>{
   const link=address(url.value);
   if(!link||!/^https:\/\//i.test(url.value)||!name.value.trim()||/[?&](code|key|access_token|auth|token)=/i.test(link)||pinned.length>=24){msg.textContent='이름과 공유 가능한 HTTPS 주소를 입력하세요. 최대 24개까지 등록할 수 있습니다.';return}
   pref('links',[{title:name.value.trim(),link},...pinned.filter(x=>x.link!==link)]);draw()
  })),node('p','','개인정보나 접근 토큰을 포함한 주소는 저장하지 마세요. ↗ 표시는 브라우저에서 열립니다.'))
 }
 box.onkeydown=e=>{if(e.key==='Enter'&&!e.isComposing)open(box.value,e.ctrlKey)};
 w.append(line(node('strong','d18title','업무 웹'),range,btn('접기',()=>{w.hidden=true}),btn('닫기',()=>{w.remove();web=null})),line(box,btn('열기',()=>open(box.value,false),'d18ok'),btn('새 탭 ↗',()=>open(box.value,true))),line(btn('홈',()=>select(null)),btn('닫은 탭 복원',()=>{if(closed.length)open(closed.shift());else msg.textContent='복원할 탭이 없습니다.'})),strip,msg,home,frames);
 draw();select(null);box.focus()
}
window.RFWeb180={open:browser,pc:()=>{if(device&&currently())admin()}};
function clear(){
 clearInterval(pulse);session++;account='';owner=false;web?.remove();web=null;pet?.remove();dialog?.close();announced=0
}
document.addEventListener('rf180:menu',({detail:{add}})=>{
 add('개인 화면 설정',profile);
 if(device)add(owner?'직원 PC 관리':'이 PC 점검',admin)
});
document.addEventListener('rf180:ready',async({detail:{id}})=>{
 if(!id||account===String(id))return;
 clear();account=String(id);
 const rev=session;device=null;paintPet();
 try{
  const config=await (await fetch('/api/config')).json();
  if(config.mode!=='local-secure'||session!==rev)return;
  const u=await(await fetch('/api/me')).json();
  if(session!==rev||String(u.id)!==account)return;owner=u.role==='owner';
  let v=localStorage.getItem('rf180-browser-id');
  if(!/^[0-9a-f]{24}$/.test(v)){v=Array.from(crypto.getRandomValues(new Uint8Array(12)),x=>x.toString(16).padStart(2,'0')).join('');localStorage.setItem('rf180-browser-id',v)}
  device=v;const report=()=>{if(!currently())return clear();ping().catch(()=>{})};report();pulse=setInterval(report,30000)
 }catch{}
});
document.addEventListener('rf180:logout',clear);
addEventListener('pagehide',()=>{web?.remove();web=null});
})();
