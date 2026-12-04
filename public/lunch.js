const groups = {
  '한식': ['국밥','찌개','비빔밥','제육볶음','도시락','냉면','찜닭','족발','보쌈','죽'],
  '분식': ['김밥','떡볶이','라면','순대','쫄면','만두'],
  '중식': ['짜장면','짬뽕','볶음밥','탕수육','마라탕'],
  '일식': ['돈까스','초밥','덮밥','우동','라멘','카레'],
  '양식·간편식': ['햄버거','치킨','피자','파스타','샌드위치','토스트','샐러드','포케','타코'],
  '아시아 음식': ['쌀국수']
};
const statuses = {
  'unknown':'미확인', 'delivery':'배달 가능 · 결제 미확인',
  'card':'만나서 카드결제 확인 완료', 'no-card':'만나서 카드결제 불가',
  'no-delivery':'배달 불가', 'closed':'영업 종료 또는 주문 불가'
};
const clean = value => String(value || '').normalize('NFC').trim();
const list = value => [...new Set(clean(value).split(/[,\n]/).map(clean).filter(s=>s.length&&s.length<=30))].slice(0,30);
const dateKey = time => new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Seoul'}).format(time);
export function recommend(choices, excluded, history, weeks, previous, now=Date.now(), random=Math.random){
  const cutoff=dateKey(now-weeks*7*86400000);
  const avoided=new Set([...excluded,...(weeks?history.filter(row=>row.date>=cutoff).map(row=>row.food):[])]);
  const available=[...new Set(choices)].filter(food=>!avoided.has(food)&&!previous.includes(food));
  const selected=[];
  while(available.length&&selected.length<3)selected.push(...available.splice(Math.floor(random()*available.length),1));
  return selected;
}

const mapUrl = value => 'https://map.naver.com/p/search/'+encodeURIComponent(value);
const isFinal = (record, mustCard) => record.mapConfirmed && (record.status==='card'||!mustCard&&['delivery','no-card'].includes(record.status));
function el(doc, tag, text, cls){
  const node=doc.createElement(tag);
  if(text)node.textContent=text;
  if(cls)node.className=cls;
  return node;
}
function button(doc, text, fn){
  const node=el(doc,'button',text);
  node.type='button';
  node.addEventListener('click',fn);
  return node;
}

export function openLunch({anchor, userId, active, share}){
  const doc=anchor.ownerDocument;
  if(!active()||doc.querySelector('.refoum-lunch'))return;
  if(!doc.querySelector('link[href="/lunch.css"]')){
    const link=doc.createElement('link');link.rel='stylesheet';link.href='/lunch.css';doc.head.append(link);
  }
  const key='refoum-lunch-v1:'+userId;
  let saved={};
  try{saved=JSON.parse(doc.defaultView.localStorage.getItem(key)||'{}')||{};}catch{}
  let history=Array.isArray(saved.history)?saved.history.filter(row=>row&&typeof row.date==='string'&&typeof row.food==='string').slice(0,80):[];
  let previous=Array.isArray(saved.previous)?saved.previous:[];
  const dayAllowed=()=>field('workdays').checked||['Sat','Sun'].includes(seoulClock().weekday);
  let preview='', sending=false;
  const lifetime=new AbortController();
  const dialog=el(doc,'dialog','','refoum-lunch');
  dialog.setAttribute('aria-label','오늘 뭐 먹지?');
  dialog.innerHTML=`
    <header><div><h2>오늘 뭐 먹지?</h2><p>점심 메뉴와 배달 매장 고르기</p></div><button type="button" data-close aria-label="점심 추천 닫기">×</button></header>
    <form autocomplete="off">
      <details data-settings><summary>사업장 및 식사 설정</summary><div class="lunch-grid">
        <label>사업장명<input name="place" maxlength="80"></label>
        <label>검색 지역 <input name="area" maxlength="100" placeholder="예: 대구 수성구 범어동"></label>
        <label>사업장 도로명주소<input name="road" maxlength="160"></label>
        <label>사업장 상세주소<input name="detail" maxlength="80"></label>
        <label>식사 인원<input name="people" type="number" min="1" max="100" value="4"></label>
        <label>1인당 예산 (원)<input name="budget" type="number" min="0" max="999999" value="12000"></label>
        <label>최근 음식 제외 (주)<input name="weeks" type="number" min="0" max="52" value="3"></label>
        <label>추천 제외 음식<input name="excluded" maxlength="400" placeholder="쉼표로 구분"></label>
        <label>내 음식 종류<input name="custom" maxlength="400" placeholder="쉼표로 구분"></label>
        <label>강조 요일 <select name="weekday"><option value="Sat">토요일</option><option value="Fri">금요일</option><option value="Thu">목요일</option><option value="Wed">수요일</option><option value="Tue">화요일</option><option value="Mon">월요일</option><option value="Sun">일요일</option></select></label>
        <label>강조 시작 <input name="highlight" type="time" value="11:00"></label>
        <label class="lunch-check"><input name="mustCard" type="checkbox" checked> 만나서 카드결제 필수</label>
        <label class="lunch-check"><input name="workdays" type="checkbox" checked> 평일 수동 사용</label>
        <button type="button" data-save>이 기기에 설정 저장</button>
      </div></details>
      <section><h3>메뉴 추천</h3><div class="lunch-actions">
        <select name="group" aria-label="음식 분류"><option value="">모든 종류</option></select>
        <select name="food" aria-label="음식 종류"></select>
        <button type="button" data-draw>추천 3개 뽑기</button></div><div class="lunch-actions" data-options></div></section>
      <section><h3>네이버 지도에서 매장 찾기</h3><div class="lunch-actions">
        <a target="_blank" rel="noopener noreferrer" data-map>네이버 지도에서 검색 ↗</a>
        </div><p>지도에서 확인한 매장명과 지점을 아래에 입력하세요.</p></section>
      <section><h3>배달의민족에서 직원 확인</h3><div class="lunch-grid">
        <label>확인할 매장명<input name="store" maxlength="100"></label>
        <label>지점·주소<input name="branch" maxlength="160"></label>
        <label class="lunch-check"><input name="mapConfirmed" type="checkbox"> 지도에서 매장과 지점을 확인했습니다</label>
        <label>현재 배달·결제 상태<select name="status"></select></label></div>
        <p>배민에서 사업장 주소를 선택하고 주문 단계의 ‘만나서 카드결제’를 확인하세요. 이전 기록은 현재 상태로 승격되지 않습니다.</p>
        <div class="lunch-actions"><button type="button" data-copy>매장명 복사</button><a href="https://www.baemin.com/" target="_blank" rel="noopener noreferrer">배달의민족 열기 ↗</a></div>
        <details><summary>식사 이력 남기기</summary><div class="lunch-grid">
          <label>식사 날짜<input name="date" type="date"></label><label>실제 결제액 (원)<input name="paid" type="number" min="0" max="9999999"></label>
          <label>평가<input name="rating" maxlength="100"></label><label class="lunch-check"><input name="favorite" type="checkbox"> 즐겨찾기</label>
          <button type="button" data-record>식사 기록 저장</button></div><div data-history></div></details>
      </section>
      <section><h3>직원 채팅 공유</h3><div class="lunch-actions"><button type="button" data-preview>공유 문구 미리보기</button><button type="button" data-share disabled>공용 채팅에 보내기</button></div>
        <pre data-message hidden></pre></section>
      <p data-status role="status" aria-live="polite"></p>
    </form>`;
  doc.body.append(dialog);
  const q=selector=>dialog.querySelector(selector);
  const form=q('form'), field=name=>form.elements.namedItem(name);
  const value=name=>clean(field(name).value);
  const say=text=>{q('[data-status]').textContent=text;};
  const names=['place','area','road','detail','people','budget','weeks','excluded','custom','weekday','highlight','mustCard','workdays'];
  const notes=()=>Object.fromEntries(names.map(name=>[name,field(name).type==='checkbox'?field(name).checked:value(name)]));
  for(const name of names)if(Object.hasOwn(saved,name)){
    if(field(name).type==='checkbox')field(name).checked=saved[name]===true;
    else field(name).value=typeof saved[name]==='string'?saved[name]:'';
  }
  field('date').value=dateKey(Date.now());
  for(const group of [...Object.keys(groups),'내 음식'])field('group').add(new Option(group,group));
  for(const [state,label] of Object.entries(statuses))field('status').add(new Option(label,state));
  function save(){
    try{doc.defaultView.localStorage.setItem(key,JSON.stringify({...notes(),history,previous}));return true;}
    catch{say('기기 저장소를 사용할 수 없어 이 설정을 저장하지 못했습니다.');return false;}
  }
  function choices(){
    const local=list(value('custom')), group=value('group');
    return [...new Set(group==='내 음식'?local:group?groups[group]||[]:[...Object.values(groups).flat(),...local])];
  }
  function updateFoods(){
    const old=value('food');
    field('food').replaceChildren();
    for(const food of choices())field('food').add(new Option(food,food));
    if(choices().includes(old))field('food').value=old;
    updateMapLink();
  }
  function updateMapLink(){
    const query=[value('area')||value('road'),value('food')].filter(Boolean).join(' ');
    q('[data-map]').href=mapUrl(query||'음식점');
  }
  function invalidate(){
    preview='';q('[data-message]').hidden=true;q('[data-share]').disabled=true;
  }
  function newConfirmation(){
    field('mapConfirmed').checked=false;field('status').value='unknown';
    invalidate();
  }
  function record(){
    return {date:value('date'),food:value('food'),store:value('store'),branch:value('branch'),
      address:[value('road'),value('detail')].filter(Boolean).join(' '),
      people:Number(value('people')),paid:value('paid')?Number(value('paid')):null,status:value('status'),
      checkedAt:Date.now(),mapConfirmed:field('mapConfirmed').checked,rating:value('rating'),favorite:field('favorite').checked};
  }
  function formatHistory(){
    const container=q('[data-history]');
    container.replaceChildren(...history.slice(0,8).map(row=>el(doc,'p',row.date+' · '+row.food+' · '+row.store+(row.favorite?' ★':'')+' · 이전 확인 기록 · 재확인 필요')));
  }
  function prefsOkay(){
    if(!value('road')){q('[data-settings]').open=true;say('사업장 도로명주소를 먼저 입력하세요.');field('road').focus();return false;}
    if(!field('people').checkValidity()||!field('budget').checkValidity()||!value('people')){say('식사 인원과 예산을 확인하세요.');return false;}
    return true;
  }
  q('[data-close]').onclick=()=>dialog.close();
  q('[data-save]').onclick=()=>{
    if(prefsOkay()&&save()){markLunchButton(anchor,userId);say('이 직원의 기기 설정을 저장했습니다.');}
  };
  q('[data-copy]').onclick=async()=>{
    try{if(!value('store')){say('먼저 확인할 매장명을 입력하세요.');return;}await doc.defaultView.navigator.clipboard.writeText(value('store'));say('매장명을 복사했습니다.');}
    catch{field('store').focus();field('store').select();say('선택한 매장명을 복사하세요.');}
  };
  q('[data-draw]').onclick=()=>{
    if(!dayAllowed()){say('설정에서 평일 수동 사용을 켜 주세요.');return;}
    const next=recommend(choices(),list(value('excluded')),history,Math.min(52,Math.max(0,Number(value('weeks'))||0)),previous);
    if(!next.length){previous=[];q('[data-options]').replaceChildren();say('추천 가능한 새 메뉴가 없습니다. 필터를 조정하거나 다시 눌러 주세요.');return;}
    previous=next;save();say(next.length+'개 메뉴를 골랐습니다.');
    q('[data-options]').replaceChildren(...next.map(food=>button(doc,food,()=>{
      field('food').value=food;field('food').dispatchEvent(new Event('change',{bubbles:true}));
    })));
  };
  form.addEventListener('submit',event=>event.preventDefault());
  form.addEventListener('input',event=>{
    if(event.target.name==='custom')updateFoods();
    if(['store','branch','road','detail','food'].includes(event.target.name))newConfirmation();
    else invalidate();
    updateMapLink();
  });
  field('group').addEventListener('change',()=>{updateFoods();newConfirmation();});
  field('food').addEventListener('change',()=>{updateMapLink();newConfirmation();});
  q('[data-record]').onclick=()=>{
    const row=record();
    if(!prefsOkay())return;
    if(!row.date||row.date>dateKey(Date.now())||!row.store||!row.food||!field('paid').checkValidity()){say('날짜, 음식 종류, 매장명과 결제액을 확인하세요.');return;}
    const latest=[row,...history.filter(old=>!(old.date===row.date&&old.store===row.store&&old.branch===row.branch&&old.food===row.food))].slice(0,80);
    const old=history;history=latest;
    if(save()){formatHistory();say('식사 기록을 이 기기에 저장했습니다.');}else history=old;
  };
  q('[data-preview]').onclick=()=>{
    if(!prefsOkay())return;
    const row=record();
    if(!row.food){say('공유할 음식 종류를 고르세요.');return;}
    if(!dayAllowed()){
      say('설정에서 평일 사용을 켜면 공유할 수 있습니다.');return;
    }
    const chosen=row.store&&row.branch&&isFinal(row,field('mustCard').checked);
    const lines=['[오늘 뭐 먹지?] '+row.food,row.people+'명 · 1인 '+Number(value('budget')).toLocaleString('ko-KR')+'원 예상'];
    if(chosen)lines.push('선정 매장 · '+row.store+(row.branch?' ('+row.branch+')':''),'직원 확인 · '+statuses[row.status],mapUrl(row.store+' '+row.branch));
    else if(row.store)lines.push('음식 종류만 공유 · 배달·결제 조건을 확인한 매장이 없습니다.');
    const message=lines.join('\n');
    if(message.length>1000){say('매장명이나 지점 주소를 줄여 1,000자 이내로 공유하세요.');return;}
    preview=message;
    q('[data-message]').textContent=preview;q('[data-message]').hidden=false;q('[data-share]').disabled=false;
  };
  q('[data-share]').onclick=async()=>{
    if(sending||!active()||!preview)return;
    sending=true;q('[data-share]').disabled=true;
    const text=preview;
    try{await share(text);if(preview===text)invalidate();say('기존 채팅을 통해 공유했습니다.');}
    catch(error){if(preview===text)q('[data-share]').disabled=false;say(error.message||'전송을 확인하지 못했습니다. 다시 시도하세요.');}
    finally{sending=false;}
  };
  const observer=new MutationObserver(()=>{if(!active()||!anchor.isConnected)dialog.close();});
  observer.observe(doc.body,{childList:true,subtree:true});
  dialog.addEventListener('close',()=>{
    lifetime.abort();observer.disconnect();dialog.remove();if(anchor.isConnected)anchor.focus({preventScroll:true});
  },{once:true});
  updateFoods();formatHistory();q('[data-settings]').open=!value('road');dialog.showModal();
  void fetch('/api/lunch/settings',{signal:AbortSignal.any([lifetime.signal,AbortSignal.timeout(5000)])}).then(async response=>{
    if(!response.ok)throw Error('설정 연결');
    const data=await response.json();
    for(const name of ['place','road','detail'])if(!value(name)&&typeof data[name]==='string')field(name).value=data[name];
    q('[data-settings]').open=!value('road');updateMapLink();
  }).catch(()=>{if(dialog.open)say('공용 설정을 불러오지 못했습니다. 사업장 설정을 직접 입력할 수 있습니다.');});
}
function seoulClock(){
  return Object.fromEntries(new Intl.DateTimeFormat('en-GB',{timeZone:'Asia/Seoul',weekday:'short',hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).formatToParts(Date.now()).map(p=>[p.type,p.value]));
}
export function markLunchButton(anchor,userId){
  let settings={};
  try{settings=JSON.parse(anchor.ownerDocument.defaultView.localStorage.getItem('refoum-lunch-v1:'+userId)||'{}')||{};}catch{}
  const {weekday,hour,minute}=seoulClock();
  anchor.toggleAttribute('data-lunch-emphasis', weekday===(settings.weekday||'Sat')&&hour+':'+minute>=(settings.highlight||'11:00'));
}
