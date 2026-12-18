import { mountQuick } from './quick.js';
import { nonce, stations } from './transport.js';

const drawings = {
  chat:'<path d="M20 11a7.5 7.5 0 0 1-7.5 7.5H5l1.6-3A7.5 7.5 0 1 1 20 11Z"/><path d="M8 11h8m-8 3h5"/>',
  pin:'<path d="m15 3 6 6-4 1-3 5-2 2-5-5 2-2 5-3 1-4Zm-5 13-6 5"/>',
  gear:'<circle cx="12" cy="12" r="4"/><path d="M12 3v3m0 12v3M3 12h3m12 0h3M6 6l2 2m8 8 2 2M6 18l2-2m8-8 2-2"/>',
  minus:'<path d="M6 12h12"/>', close:'<path d="m6 6 12 12M18 6 6 18"/>',
  bed:'<path d="M3 19V7m18 12v-7a2 2 0 0 0-2-2H3m0 5h18M7 7h3v3"/>',
  call:'<path d="M6 17v-2l2-3V9a4 4 0 0 1 8 0v3l2 3v2H6m4 3h4"/>',
  wait:'<circle cx="12" cy="12" r="8"/><path d="M12 7v5l3 2"/>',
  check:'<path d="m5 12 5 5 9-10"/>',
  edit:'<path d="m5 15 11-11 4 4L9 19l-5 1 1-5Z"/>'
};
function icon(key) {
  const el = document.createElementNS('http://www.w3.org/2000/svg','svg');
  el.setAttribute('viewBox','0 0 24 24');
  el.setAttribute('fill','none');
  el.setAttribute('stroke','currentColor');
  el.setAttribute('stroke-width','1.7');
  el.setAttribute('stroke-linecap','round');
  el.setAttribute('stroke-linejoin','round');
  el.setAttribute('aria-hidden','true');
  el.classList.add('icon');
  el.innerHTML = drawings[key];
  return el;
}
function make(tag, cls, label) {
  const el = document.createElement(tag);
  if (cls) el.className = cls;
  if (label !== undefined) el.textContent = label;
  return el;
}
const text = (root, selector, value) => { root.querySelector(selector).textContent = value; };
function button(label, fn, cls) {
  const el = make('button',cls,label);
  el.type = 'button';
  el.addEventListener('click',fn);
  return el;
}
function tool(key, label, fn) {
  const el = button('',fn,'icon-button');
  el.title = label;
  el.setAttribute('aria-label',label);
  el.append(icon(key));
  return el;
}
function option(label,value) {
  const el = make('option','',label);
  el.value = value;
  return el;
}
function status(el, label, error=false) {
  el.textContent = label;
  el.toggleAttribute('data-error',error);
}
const native = action => window.chrome?.webview?.postMessage(action);
function closeWindow(host) {
  if (host) native('chat-close');
  else if (window.opener) window.close();
  else location.assign('/');
}
function header(title, chat, backend) {
  const el = make('header','titlebar');
  const identity = make('div','identity');
  identity.append(make('small','',chat?'RE:FOUM SIGNAL':'RE:FOUM'),make('h1','',title));
  const tools = make('div','tools');
  if(backend.host&&!backend.embedded)identity.addEventListener('pointerdown',event=>{if(event.button===0)native('chat-drag');});
  el.append(identity,tools);
  return {el,tools,close:tool('close','닫기',()=>closeWindow(backend.host))};
}
function ime(field, submit) {
  let composing = false;
  field.addEventListener('compositionstart',()=>{composing=true;});
  field.addEventListener('compositionend',()=>{composing=false;});
  field.addEventListener('keydown',event=>{
    if (event.key !== 'Enter' || event.isComposing || composing || event.keyCode===229 || event.shiftKey || event.ctrlKey || event.altKey || event.metaKey) return;
    event.preventDefault();
    if (!event.repeat) submit();
  });
}
function prefsFor(id, preview) {
  const key = 'refoum-fix67-style-v1:' + id;
  const storage = preview ? sessionStorage : localStorage;
  let saved;
  try { saved = JSON.parse(storage.getItem(key)); } catch {}
  return {values:saved || {}, store(values) { storage.setItem(key,JSON.stringify(values)); this.values=values; }};
}
const themes = [
  ['paper','전체 배경','#edf3f5'],['surface','상단바·카드','#fafcfc'],['brand','기본 호출·전송','#17675c'],
  ['ink','기본 글자','#1c343f'],['muted','보조 글자','#47616b'],['line','테두리','#ccdde1']
];
const sizes = [['round','모서리',6,18,12],['space','영역 간격',6,14,10]];
const hex = /^#[0-9a-f]{6}$/i;
const masked = '개인정보 가림';
function applyTheme(root, data) {
  const target=document.documentElement.style;
  for (const [key,,value] of themes) target.setProperty('--'+key,hex.test(data[key])?data[key]:value);
  for (const [key,,min,max,value] of sizes) {
    const n=Number(data[key]);
    target.setProperty('--'+key,(n>=min&&n<=max?n:value)+'px');
  }
  root.dataset.density = data.density === 'detail' ? 'detail' : 'compact';
}
function settings(root, preferences, onChange) {
  const dialog=make('dialog','dialog');
  dialog.setAttribute('aria-label','화면 설정');
  const top=make('div','line');
  top.append(make('h2','','화면 설정'),tool('close','취소',()=>dialog.close()));
  const form=make('form');
  const fields=make('div','settings-grid');
  const feedback=make('p','message-status');
  feedback.setAttribute('role','status');
  function field(key, label, value, props) {
    const wrap=make('label','',label);
    const input=make('input');
    Object.assign(input,{name:key,value,...props});
    wrap.append(input);
    fields.append(wrap);
  }
  for(const [key,label,val] of themes) field(key,label,val,{type:'color'});
  for(const [key,label,min,max,val] of sizes) field(key,label,val,{type:'range',min,max});
  const density=make('label','','베드 표시');
  const select=make('select'); select.name='density';
  select.append(option('간편','compact'),option('상세','detail'));
  density.append(select);fields.append(density);
  function fill(data) {
    for(const [key,,val] of themes) form.elements[key].value=hex.test(data[key])?data[key]:val;
    for(const [key,,,,val] of sizes) form.elements[key].value=data[key]??val;
    select.value=data.density==='detail'?'detail':'compact';
  }
  function values(){return Object.fromEntries(new FormData(form));}
  function apply(data){applyTheme(root,data);onChange?.();}
  const footer=make('div','line');
  const submit=make('button','primary','저장');
  footer.append(button('기본값',()=>{fill({});apply(values());}),button('취소',()=>dialog.close()),submit);
  form.append(fields,feedback,footer);
  dialog.append(top,form);
  root.append(dialog);
  form.addEventListener('input',()=>apply(values()));
  form.addEventListener('submit',event=>{
    event.preventDefault();
    try { preferences.store(values()); dialog.close(); } catch { status(feedback,'이 기기에 설정을 저장할 수 없습니다.',true); }
  });
  dialog.addEventListener('close',()=>apply(preferences.values));
  return () => {fill(preferences.values);status(feedback,'');dialog.showModal();};
}
export function chat(root, api, me, preferences, params) {
  const title=header('직원채팅',true,api);
  const screen=make('div','chat'), inner=make('div','chat-inner');
  inner.innerHTML=`
    <div class="line"><div class="tabs" role="tablist" aria-label="메시지 유형"></div><span class="connection message-status" data-link></span></div>
    <div class="line"><label data-target hidden>수신자 <select aria-label="수신자"></select></label><button type="button" data-float hidden>표시: 팝업</button><details data-game><summary>사다리타기 · 제비뽑기</summary></details></div>
    <div class="chat-body"><aside class="threads" hidden aria-label="대화 대상"></aside><section class="history" role="region" aria-label="메시지 기록" tabindex="0"></section></div>
    <div class="compose">
      <details data-replies><summary>빠른 답장</summary><div class="reply-grid"></div></details>
      <form class="inline-form"><textarea aria-label="메시지" placeholder="메시지 입력" rows="1" maxlength="500"></textarea><button class="primary">전송</button></form>
      <p class="message-status" role="status"></p>
    </div>`;
  screen.append(title.el,inner);root.replaceChildren(screen);
  const openSettings=settings(root,preferences);
  if(api.host&&!api.embedded) {
    const pin=tool('pin','항상 위에 표시',()=>native('chat-pin'));
    pin.setAttribute('aria-pressed',String(Boolean(api.host.topMost)));
    window.refoumFix67Pin=active=>pin.setAttribute('aria-pressed',String(Boolean(active)));
    title.tools.append(pin,tool('minus','최소화',()=>native('chat-minimize')));
  }
  title.tools.append(tool('gear','화면 설정',openSettings),title.close);
  const history=inner.querySelector('.history'), feedback=inner.querySelector('[role=status]');
  const tabs=inner.querySelector('.tabs'), field=inner.querySelector('textarea'), form=field.form;
  const targetLabel=inner.querySelector('[data-target]'), target=targetLabel.querySelector('select');
  const threadList=inner.querySelector('.threads');
  const connection=inner.querySelector('[data-link]'), game=inner.querySelector('[data-game]');
  const floats=inner.querySelector('[data-float]');
  if(api.host&&!api.embedded) {floats.hidden=false;floats.addEventListener('click',()=>{
    const docked=floats.getAttribute('aria-pressed')!=='true';
    native(docked?'chat-dock':'chat-float');
    floats.setAttribute('aria-pressed',String(docked));floats.textContent=docked?'표시: 고정':'표시: 팝업';
  });}
  const replies=['확인했습니다.','완료했습니다.', '확인 후 연락드릴게요.','잠시만 기다려주세요.','곧 연락드리겠습니다.','지금 가능합니다.'];
  inner.querySelector('.reply-grid').append(...replies.map(value=>button(value,()=>{
    if(sending)return;field.value=(field.value+value).slice(0,field.maxLength);adjust();field.focus();
  })));
  const timeFmt=new Intl.DateTimeFormat('ko-KR',{hour:'2-digit',minute:'2-digit',hour12:false});
  const dayFmt=new Intl.DateTimeFormat('ko-KR',{dateStyle:'medium'});
  const messages={chat:new Map(),notes:new Map()}, drafts={chat:'',notes:''}, pending={};
  const selectedScroll={chat:null,notes:null};
  let tab, sending=false, next=null, loadingHistory=false;
  let choices=[['all','전체 직원'],['station:frontdesk','연결된 안내데스크']];
  const tabButtons=Object.fromEntries([['chat','실시간 채팅'],['notes','쪽지']].map(([id,label])=>{
    const el=button(label,()=>switchTab(id));el.setAttribute('role','tab');tabs.append(el);return [id,el];
  }));
  function setTarget() {
    const value=target.value || 'all';
    target.replaceChildren(...choices.map(([key,label])=>option(label,key)));
    target.value=value;
    if(!target.value) target.value='all';
    threadList.replaceChildren(...choices.map(([key,label])=>{
      const el=button(label,()=>{target.value=key;setTarget();});
      el.setAttribute('aria-pressed',String(target.value===key));return el;
    }));
  }
  target.addEventListener('change',setTarget);
  function merge(kind,rows) {for(const row of rows) if(row?.id && Number.isFinite(row.at) && Math.abs(row.at)<=8640000000000000) messages[kind].set(row.id,row);}
  function readCount(unread) {
    tabButtons.notes.textContent='쪽지';
    if(Number.isInteger(unread)&&unread>0) tabButtons.notes.append(make('span','count',unread>99?'99+':unread));
  }
  async function markRead(id) {
    try {
      const result=await api.read(id);
      if(!result.readAt) throw Error('읽음 결과를 확인하지 못했습니다.');
      const row=messages.notes.get(id);
      for(const recipient of row?.recipients || []) if(recipient.id===me.id) recipient.readAt=result.readAt;
      native('chat-note-read');
      await load('notes');
    } catch(error){status(feedback,error.message,true);}
  }
  const prefKey='rf-chat-tools:'+me.id;
  let prefs={},needle='',filter='all',dateFilter='',draftRows=[],remoteReady=false;
  try{prefs=JSON.parse(localStorage.getItem(prefKey))||{}}catch{}
  const pinned=kind=>Array.isArray(prefs[kind])?prefs[kind]:[];
  function storePrefs(){try{localStorage.setItem(prefKey,JSON.stringify(prefs))}catch{status(feedback,'설정을 저장하지 못했습니다.',true)}}
  const tray=make('dialog','dialog careChatTools');tray.setAttribute('aria-label','채팅 도구');
  root.append(tray);
  const tools=button('⋯',openTools,'careMore');tools.setAttribute('aria-label','채팅 검색 및 도구');
  const summary=make('button','careFilter');summary.type='button';summary.hidden=true;
  summary.onclick=()=>{needle='';filter='all';dateFilter='';paint('bottom')};
  game.after(summary,tools);
  let chatFocus=me.workFocus;
  function visibility(){
    const hide=!!prefs.quiet;
    const lunch=inner.querySelector('.lunch-entry');if(lunch)lunch.hidden=hide;
    game.hidden=tab!=='chat'||hide||!!chatFocus?.enabled||!!chatFocus?.offline;
    const head=root.closest('.r9-chat-pane')?.querySelector('.r9-dock-head');
    if(head)head.hidden=hide;
  }
  async function readDrafts(){
    if(!api.staffDraft)return;
    const data=await api.staffDraft();
    if(data.actor!==me.id)throw Error('계정을 다시 확인하세요.');
    draftRows=data.drafts;remoteReady=true;
  }
  function draftFor(kind){return draftRows.find(d=>d.tab===kind)}
  async function saveDraft(kind,text,dest,key=draftFor(kind)?.key||''){
    const result=await api.staffDraft({tab:kind,text,target:dest,key,actor:me.id});
    if(result.actor!==me.id)throw Error('계정이 변경되었습니다.');
    draftRows=result.drafts;
  }
  function openTools(){
    if(tray.open)return;
    const header=make('header','dialog-head');
    header.append(make('strong','','채팅 도구'),button('닫기',()=>tray.close()));
    const body=make('section','settings-content');
    const search=make('input','');search.type='search';search.value=needle;
    search.placeholder='불러온 메시지 · 직원 또는 내용';search.setAttribute('aria-label','메시지 검색');
    const day=make('input','');day.type='date';day.value=dateFilter;day.setAttribute('aria-label','대화 날짜');
    const group=make('div','careOptions');
    const show=(value,kind=tab)=>{switchTab(kind);needle=search.value.trim();dateFilter=day.value;filter=value;tray.close();paint('bottom')};
    group.append(button('검색',()=>show('all')),button('내 고정',()=>show('pin')),button('업무 공지',()=>show('notice','notes')),button('받은 멘션',()=>show('mention','notes')));
    search.onkeydown=e=>{if(e.key==='Enter'&&!e.isComposing)show('all')};
    body.append(search,day,group);
    const insert=(prefix,to)=>{
      if(sending||drafts.notes.trim()&&tab!=='notes'||tab==='notes'&&field.value.trim()){
       status(hint,'작성 중인 쪽지를 먼저 저장하거나 정리하세요.',true);return;
      }
      tray.close();switchTab('notes');target.value=to;
      if(!target.value){status(feedback,'수신자를 다시 선택하세요.',true);return}
      setTarget();field.value=prefix;adjust();field.focus();
    };
    const dest=make('select','');dest.setAttribute('aria-label','멘션 받을 직원');
    dest.append(option('직원 선택',''),...choices.slice(2).map(([id,label])=>option(label,id)));
    const actions=make('div','careOptions');
    actions.append(button('전체 공지 작성',()=>insert('[공지] ','all')),dest,button('@ 멘션',()=>{if(dest.value)insert('@'+dest.selectedOptions[0].textContent+' ',dest.value)}));
    const hint=make('p','message-status');hint.setAttribute('role','status');
    body.append(actions,make('small','','공지와 멘션은 쪽지로 전송합니다. 멘션은 선택한 직원만 받습니다.'));
    if(api.staffDraft){
      const shelf=make('div','careOptions');body.append(shelf,make('small','','직접 저장한 초안은 이 계정에서 24시간 동안 불러올 수 있습니다.'));
      const run=fn=>async e=>{
       e.target.disabled=true;try{await fn()}catch(err){status(hint,err.message,true)}finally{e.target.disabled=false}
      };
      const update=()=>{
       const d=draftFor(tab);shelf.replaceChildren(button('임시 저장',run(async()=>{
        if(!field.value.trim())throw Error('저장할 내용을 입력하세요.');
        if(d&&!confirm('기존 초안을 덮어쓸까요?'))return;
        await saveDraft(tab,field.value,tab==='notes'?target.value:'');status(hint,'초안을 저장했습니다.');update();
       })));
       if(d)shelf.append(button('초안 불러오기',()=>{
        if(field.value.trim()&&!confirm('작성 중인 내용을 초안으로 바꿀까요?'))return;
        if(tab==='notes'){
         if(!choices.some(([id])=>id===d.target)){status(hint,'초안의 수신자를 확인할 수 없습니다.',true);return}
         target.value=d.target;setTarget();
        }
        field.value=d.text;adjust();tray.close();field.focus();
       }),button('초안 삭제',run(async()=>{await saveDraft(tab,'','');update();status(hint,'초안을 삭제했습니다.')})));
      };
      void readDrafts().then(update).catch(e=>status(hint,e.message,true));
    }
    body.append(button(prefs.quiet?'배치와 부가 메뉴 보이기':'배치와 부가 메뉴 숨기기',()=>{prefs.quiet=!prefs.quiet;storePrefs();visibility();tray.close()}),hint);
    tray.replaceChildren(header,body);tray.showModal();search.focus();
  }
  function messageMenu(row){
    if(tray.open)return;
    const kind=tab,text=String(row.text??row.message??'');
    const section=make('div','settings-content');
    section.append(make('strong','',row.nickname||row.sender||'직원'),make('p','',text));
    const pin=pinned(kind).includes(row.id);
    section.append(button(pin?'고정 해제':'내 고정에 추가',()=>{
     prefs[kind]=pin?pinned(kind).filter(id=>id!==row.id):[row.id,...pinned(kind)].slice(0,50);
     storePrefs();tray.close();paint();
    }));
    if(kind==='chat'||row.senderId!==me.id&&choices.some(([id])=>id===row.senderId)){
     section.append(button('인용 답장',()=>{
      if(tab!==kind||sending)return;
      if(kind==='notes'){
       if(field.value.trim()&&target.value!==row.senderId&&!confirm('작성 중인 쪽지 수신자를 이 직원으로 변경할까요?'))return;
       target.value=row.senderId;setTarget();
      }
      const quote='↪ '+(row.nickname||row.sender||'직원')+' “'+text.slice(0,60).replace(/\s+/g,' ')+'”\n';
      if(quote.length+field.value.length>field.maxLength){status(feedback,'인용할 공간이 부족합니다.',true);tray.close();return}
      field.value=quote+field.value;tray.close();adjust();field.focus();
     }));
    }
    if(kind==='notes'&&row.senderId===me.id)for(const r of row.recipients||[])section.append(make('small','',(r.name||'직원')+' · '+(r.readAt?'읽음':'미확인')));
    section.append(button('닫기',()=>tray.close()));tray.replaceChildren(section);tray.showModal();
  }
  function bubble(row) {
    const card=make('article','bubble');
    card.dataset.id=row.id;
    if(row.senderId===me.id) card.dataset.own='';
    const header=make('header','bubble-head');
    header.append(make('b','',row.nickname || row.sender || '직원'),make('time','',timeFmt.format(row.at)));
    const more=button(pinned(tab).includes(row.id)?'★':'⋯',()=>messageMenu(row),'careMessage');
    more.setAttribute('aria-label','답장 및 고정');header.append(more);
    const text=row.text??row.message??'';
    if(tab==='notes'&&text.startsWith('[공지]'))card.dataset.notice='true';
    card.append(header,make('p','',text));
    const unread=row.recipients?.some(recipient=>recipient.id===me.id&&!recipient.readAt);
    if(unread) card.append(button('읽음 확인',()=>void markRead(row.id)));
    else if(tab==='notes' && row.senderId===me.id && row.recipients) card.append(make('small','','읽음 '+row.recipients.filter(r=>r.readAt).length+'/'+row.recipients.length));
    return card;
  }
  function paint(position='keep') {
    const previous=history.scrollTop, oldHeight=history.scrollHeight;
    const nearEnd=oldHeight-history.clientHeight-previous<=28;
    const narrowing=!!(needle||dateFilter||filter!=='all');
    summary.hidden=!narrowing;summary.textContent='필터 해제 ×';
    const rows=[...messages[tab].values()].filter(row=>{
      const text=row.message??row.text??'';
      if(dateFilter&&new Date(row.at+32400000).toISOString().slice(0,10)!==dateFilter)return false;
      if(needle&&![row.sender,row.nickname,text].some(x=>x&&x.toLowerCase().includes(needle.toLowerCase())))return false;
      if(filter==='pin')return pinned(tab).includes(row.id);
      if(filter==='notice')return text.startsWith('[공지]');
      if(filter==='mention')return row.target===me.id&&text.startsWith('@');
      return true;
    }).sort((a,b)=>a.at-b.at||a.id.localeCompare(b.id));
    history.replaceChildren();
    const important=pinned(tab).map(id=>rows.find(row=>row.id===id)).filter(Boolean);
    if(important.length&&!narrowing){
      const row=important[0], jump=button('★ '+(row.text||row.message||'고정 메시지').slice(0,55),()=>messageMenu(row),'x18pin');
      jump.title='고정 메시지 보기';history.append(jump);
    }
    if(tab==='notes'&&next) history.append(button('이전 쪽지 보기',async()=>{
      if(loadingHistory)return;loadingHistory=true;
      try {const result=await api.notes(next);next=result.next;merge('notes',result.messages||[]);paint('prepend');}
      catch(error){status(feedback,error.message,true);} finally{loadingHistory=false;}
    }));
    let date='';
    for(const row of rows) {
      const nextDate=dayFmt.format(row.at);
      if(date!==nextDate) {date=nextDate;history.append(make('p','date',date));}
      history.append(bubble(row));
    }
    if(!rows.length)history.append(make('p','empty muted',narrowing?'일치하는 메시지가 없습니다.':tab==='chat'?'아직 대화가 없습니다.':'받거나 보낸 쪽지가 없습니다.'));
    if(position==='prepend')history.scrollTop=previous+history.scrollHeight-oldHeight;
    else if(position==='bottom'||nearEnd)history.scrollTop=history.scrollHeight;
    else history.scrollTop=previous;
  }
  const loading={};
  function load(kind) {
    if(loading[kind])return loading[kind];
    loading[kind]=(async()=>{
      try {
        const result=await (kind==='notes'?api.notes():api.chat());
        const first=messages[kind].size===0;
        if(kind==='notes') {
          if(next===null)next=result.next || null;
          readCount(result.unread);
        }
        merge(kind,result.messages || []);
        if(tab===kind)paint(first?'bottom':'keep');
      } catch(error) {
        if(tab===kind)status(feedback,error.message,true);
      }
    })().finally(()=>{delete loading[kind];});
    return loading[kind];
  }
  function adjust() {
    field.style.height='auto';
    field.style.height=Math.max(38,field.scrollHeight)+'px';
    form.querySelector('button').disabled=sending||!field.value.trim();
  }
  function switchTab(kind) {
    if(tab===kind) return;
    if(tab) {drafts[tab]=field.value;selectedScroll[tab]=history.scrollTop;}
    tab=kind;field.value=drafts[tab];needle='';dateFilter='';filter='all';
    targetLabel.hidden=tab!=='notes';threadList.hidden=tab!=='notes';visibility();
    for(const [key,el] of Object.entries(tabButtons))el.setAttribute('aria-selected',String(key===tab));
    status(feedback,'');adjust();paint('bottom');
    if(selectedScroll[tab]!==null)history.scrollTop=selectedScroll[tab];
    void load(tab);
  }
  async function send(kind, body) {
    if(sending)return;
    const signature=JSON.stringify(body);
    if(pending[kind] && pending[kind].signature!==signature) {
      status(feedback,'이전 전송 결과를 확인하지 못했습니다. 같은 내용·대상으로 재시도하세요.',true);return;
    }
    pending[kind] ||= {signature, id:nonce()};
    sending=true;adjust();status(feedback,'전송 중…');
    try {
      const data=await api.send(['game','lunch'].includes(kind)?'chat':kind,{...body,requestId:pending[kind].id});
      if(kind==='notes'?!data.stored:!data.ok)throw Error('서버 저장을 확인하지 못했습니다.');
      delete pending[kind];
      if(kind==='game')game.open=false;
      else if(kind!=='lunch') {
        if(tab===kind && field.value.trim()===(body.text || body.message))field.value='';
        const d=remoteReady&&draftFor(kind);
        if(d&&d.text.trim()===(body.text||body.message)&&(kind==='chat'||d.target===body.target))void saveDraft(kind,'','',d.key).catch(()=>{});
        if(drafts[kind].trim()===(body.text || body.message))drafts[kind]='';
      }
      if(data.message){merge('chat',[data.message]);if(tab==='chat')paint(kind==='lunch'?'keep':'bottom');}
      else await load('notes');
      status(feedback,api.preview?'교육용 전송 · 발송 없음':'서버에 전송했습니다.');
      return true;
    } catch(error) {
      if(error.status>=400 && error.status<500 && ![408,429].includes(error.status))delete pending[kind];
      status(feedback,error.message || '전송 결과를 확인하지 못했습니다.',true);
    } finally {sending=false;adjust();}
  }
  if(api.lunch&&(me.role==='owner'||me.permissions?.every&&['view','call','message'].every(scope=>me.permissions.includes(scope)))){
    const lunch=button('오늘 뭐 먹지?',async()=>{
      if(lunch.disabled)return;
      lunch.disabled=true;
      try{
        const module=await import('/lunch.js');
        module.openLunch({anchor:lunch,userId:me.id,active:()=>lunch.isConnected,share:async text=>{
          if(!await send('lunch',{text}))throw Error(feedback.textContent||'채팅 전송을 다시 시도하세요.');
        }});
      }catch{status(feedback,'점심 추천을 열지 못했습니다. 다시 시도하세요.',true);}
      finally{lunch.disabled=false;}
    },'lunch-entry');
    lunch.dataset.lunchUser=me.id;
    tabs.after(lunch);
    lunch.addEventListener('focus',()=>{void import('/lunch.js').then(module=>module.markLunchButton(lunch,me.id)).catch(()=>{});},{once:true});
  }
  form.addEventListener('submit',event=>{
    event.preventDefault();
    const message=field.value.trim();
    if(tab==='notes'&&message.startsWith('@')&&(!target.value||!choices.slice(2).some(([id,label])=>id===target.value&&message.startsWith('@'+label+' ')))){status(feedback,'멘션에 맞는 직원 한 명을 선택하세요.',true);return}
    if(tab==='notes'&&message.startsWith('[공지]')&&target.value==='all'&&!confirm('전체 직원에게 업무 공지를 보낼까요?'))return;
    if(message)void send(tab,tab==='notes'?{target:target.value,message}:{text:message});
  });
  field.addEventListener('input',adjust);
  ime(field,()=>form.requestSubmit());
  const gameButton=button('놀이 열기',()=>{if(!game.hidden)gameDialog.showModal();});
  game.append(gameButton);
  const gameDialog=make('dialog','dialog');
  gameDialog.setAttribute('aria-label','사다리타기 · 제비뽑기');
  const gameForm=make('form','game-form');
  gameForm.innerHTML=`<h2>사다리타기 · 제비뽑기</h2><label>놀이 <select name="kind"><option value="draw">제비뽑기</option><option value="ladder">사다리타기</option></select></label><label>참여자 (한 줄에 한 명)<textarea name="entries" required rows="3"></textarea></label><label hidden data-prizes>결과 (한 줄에 하나)<textarea name="prizes" rows="3"></textarea></label><button class="primary">실행</button>`;
  gameForm.append(button('닫기',()=>gameDialog.close()));
  gameForm.elements.kind.addEventListener('change',()=>{gameForm.querySelector('[data-prizes]').hidden=gameForm.elements.kind.value!=='ladder';});
  gameForm.addEventListener('submit',event=>{
    event.preventDefault();
    if(game.hidden)return;
    const fields=gameForm.elements, list=el=>el.value.split(/\r?\n/).map(value=>value.trim()).filter(Boolean);
    const kind=fields.kind.value, entries=list(fields.entries);
    gameDialog.close();
    void send('game',{game:{kind,entries,...(kind==='ladder'?{prizes:list(fields.prizes)}:{})}});
  });
  gameDialog.append(gameForm);root.append(gameDialog);
  setTarget();
  void api.directory().then(rows=>{choices.push(...rows.filter(row=>row.id!==me.id).map(row=>[row.id,row.username]));setTarget();})
    .catch(error=>{status(connection,error.message,true);});
  switchTab(params.get('tab')==='notes'||api.host?.notes?'notes':'chat');
  void load('notes');
  function updateChatFocus(value){
    if(typeof value?.enabled!=='boolean'||!Number.isSafeInteger(value.revision)||(chatFocus&&chatFocus.instance===value.instance&&chatFocus.revision>value.revision))return;
    chatFocus=value;
    visibility();
    if(game.hidden&&gameDialog.open)gameDialog.close();
  }
  const stop=api.events({
    'work-focus':updateChatFocus,
    'signal-chat':row=>{merge('chat',[row]);if(tab==='chat')paint();},
    'staff-message':()=>void load('notes'),
    open:()=>{connection.dataset.up='true';status(connection,api.preview?'교육 모드':'실시간 연결');void load(tab);void load('notes');},
    error:()=>{if(chatFocus)updateChatFocus({...chatFocus,offline:true});connection.dataset.up='false';status(connection,'연결 재시도 중',true);}
  });
  addEventListener('pagehide',stop,{once:true});
  window.refoumStaffChatOpen=(notes,activate=true)=>{if(activate)switchTab(notes?'notes':'chat');else void load(tab);return true;};
  window.refoumStaffChatGeometry=()=>{
    const size=el=>[el.clientWidth,el.clientHeight];
    return {viewport:[innerWidth,innerHeight],dpr:devicePixelRatio,root:size(root),chat:size(screen),history:size(history),composer:size(form)};
  };
  if(api.host&&!api.embedded)native('chat-ready');
  return {openSettings};
}
function notice(root,api,params) {
  const data=api.notice?.(params.get('type'));
  const title=header('알림',false,api);
  root.replaceChildren(title.el);
  if(!data) {root.append(make('p','notice','실제 알림 수신 경로에서 열어 주세요.'));return;}
  const panel=make('div','notice-window'), card=make('article','notice');
  const row=make('header','line');
  const time=make('time','',new Intl.DateTimeFormat('ko-KR',{timeStyle:'short'}).format(data.at));
  row.append(make('h2','',data.title),time);
  card.append(row,make('small','',data.sender),make('p','message-body',data.text));
  const actions=make('div','actions'), feedback=make('p','message-status');
  feedback.setAttribute('role','status');
  let busy=false, selected=null;
  const replies=make('div','reply-grid');
  async function run(fn) {
    if(busy)return;
    busy=true;
    try{await fn();root.replaceChildren(make('p','notice','교육용 동작 확인 · 발송 없음'));}
    catch(error){status(feedback,error.message,true);}finally{busy=false;}
  }
  function dismiss(){root.replaceChildren(make('p','notice','알림을 닫았습니다.'));}
  title.tools.append(tool('close','닫기',dismiss));
  actions.append(button('닫기',dismiss),button(data.replies?'답장 보내기':'확인',()=>{
    if(data.replies&&!selected){status(feedback,'답장을 선택하세요.');return;}
    void run(()=>data.replies?data.reply(selected):data.confirm());
  },'primary'));
  for(const label of data.replies || []) {
    const el=button(label,()=>{selected=label;for(const peer of replies.children)peer.setAttribute('aria-pressed',String(peer===el));});
    el.addEventListener('dblclick',()=>void run(()=>data.reply(label)));
    replies.append(el);
  }
  panel.append(card,replies,feedback,actions);root.append(panel);
}
export async function mount(root, api) {
  const params=new URLSearchParams(location.search);
  const view=params.get('view');
  const sidebar=view==='quick'&&params.get('embedded')==='1'&&params.get('layout')==='flow-sidebar';
  const unavailable=message=>root.replaceChildren(make('p','notice',message));
  if(view==='notice') {notice(root,api,params);root.setAttribute('aria-busy','false');return;}
  root.append(make('p','notice','직원 세션을 확인 중입니다.'));
  let signedIn=false;
  try {
    const me=await api.init();
    signedIn=true;
    if(!me?.id)throw Error('직원 로그인이 필요합니다.');
    const preferences=prefsFor(me.id,api.preview);
    addEventListener('fix67-auth-required',()=>{
      if(sidebar)unavailable('세션이 종료되었습니다. FLOW에서 다시 로그인하세요.');
      else location.replace('/');
    },{once:true});
    applyTheme(root,preferences.values);
    if(view==='chat')chat(root,api,me,preferences,params);
    else {
      await mountQuick(root,api,me,params);
      if(!sidebar)void import('./mini/bridge.js').then(m=>m.bindMini(root,api,me,sidebar)).catch(()=>{});
    }
    if(!sidebar&&!api.preview&&api.gameRequest&&params.get('embedded')!=='1')window.Flow180?.signal(me,api.station);
  } catch(error) {
    if(sidebar){unavailable(error.message);return;}
    const fallback=make('div','notice-window');
    const link=make('a','button','FLOW 로그인으로 이동');link.href='/';
    const network=error instanceof TypeError||error.name==='TimeoutError'||error.status===408||error.status>=500;
    const reason=error.status===401?'로그인이 만료됐습니다. FLOW에서 다시 로그인하세요.':
      error.status===403?'직원 계정과 화면 접근 권한을 확인하세요.':
      !navigator.onLine?'네트워크 연결이 끊겼습니다.':
      error.name==='TimeoutError'?'서버 응답이 늦어지고 있습니다.':
      error.status>=500?'서버 응답 오류 · 서버 상태를 확인하세요.':
      error instanceof TypeError?'서버 연결 실패 · 네트워크와 서버 주소, 인증서 상태를 확인하세요.':error.message;
    fallback.append(make('h1','','RE:FOUM'), make('p','notice',reason),link);
    if(!signedIn&&network){
     const retry=()=>{if(fallback.isConnected)location.reload();};
     const message=make('p','notice','10초 후 다시 연결합니다.');message.setAttribute('role','status');
     fallback.append(message,button('지금 다시 연결',retry));
     const timer=setTimeout(retry,10000);
     window.addEventListener('online',retry,{once:true});
     window.addEventListener('pagehide',()=>{clearTimeout(timer);window.removeEventListener('online',retry);},{once:true});
    }
    if(view!=='chat'&&api.host) fallback.append(button('기존 간편업무',()=>{native('quick-original');native('chat-close');}));
    root.replaceChildren(fallback);
  } finally {root.setAttribute('aria-busy','false');}
}
