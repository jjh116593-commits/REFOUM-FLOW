import {attachChat} from './dock.js';
import {sortedMenuBeds} from './bed-order.js';
import {callOutcomeUnknown, chooseCallChart, nonce, stations} from './transport.js';

const labels = stations;
const icons = {
  gear:'<circle cx="12" cy="12" r="4"/><path d="M10 2h4l1 2 3 1 2 3-1 3v2l1 3-2 3-3 1-1 2h-4l-1-2-3-1-2-3 1-3v-2L4 8l2-3 3-1Z"/>',
  edit:'<path d="m5 15 11-11 4 4L9 19l-5 1 1-5Z"/>',
  bed:'<path d="M3 19V7m18 12v-7a2 2 0 0 0-2-2H3m0 5h18M7 7h3v3"/>',
  pin:'<path d="m15 3 6 6-4 1-3 5-2 2-5-5 2-2 5-3 1-4Zm-5 13-6 5"/>',
  close:'<path d="m6 6 12 12m0-12L6 18"/>',
  minus:'<path d="M6 12h12"/>'
};
const native = action => window.chrome?.webview?.postMessage(action);
function el(tag, className, value) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (value !== undefined) node.textContent = value;
  return node;
}
function button(label, action, css) {
  const node = el('button', css, label);
  node.type = 'button';
  node.addEventListener('click', action);
  return node;
}
function icon(key) {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  for (const [name,value] of Object.entries({viewBox:'0 0 24 24',fill:'none',stroke:'currentColor','stroke-width':'1.65','stroke-linecap':'round','aria-hidden':'true'})) svg.setAttribute(name,value);
  svg.innerHTML = icons[key];
  return svg;
}
function tool(label, glyph, action) {
  const node = button('', action, 'icon-btn');
  node.title = label;
  node.setAttribute('aria-label', label);
  node.append(glyph === 'chat' ? el('span','chat-icon') : icon(glyph));
  return node;
}
function control(label, element) {
  const row = el('label','setting-field');
  row.append(el('span','',label),element);
  return row;
}
function select(options, value) {
  const node = el('select');
  for (const [key,label] of options) {
    const option = el('option','',label);
    option.value = key;
    node.append(option);
  }
  node.value = value;
  return node;
}
const time = ms => {
  const seconds = Math.ceil(Math.max(0,ms)/1000);
  return [Math.floor(seconds/60),seconds%60].map(n=>String(n).padStart(2,'0')).join(':');
};
const allowed = (values,key) => values.includes(key) ? key : '';
const callTemplate = value => value.length>=9 && value.length<=120 && value.split('{name}').length===2 && !/[<>\x00-\x1f\x7f]/.test(value);

function getPreferences(api, me, routes) {
  const baseKey = 'refoum-fix67-quick-green-v1:' + me.id;
  const lockedSource = allowed(routes.sources,api.callStation);
  const key = lockedSource ? baseKey+':'+lockedSource : baseKey;
  const storage = localStorage;
  const read = id => {try{return JSON.parse(storage.getItem(id));}catch{return null;}};
  const saved = read(key);
  const legacy = saved || (lockedSource ? read(baseKey) : null);
  const source = lockedSource || allowed(routes.sources,saved?.source) || allowed(routes.sources,api.station) || routes.sources[0];
  const fallback = api.presets(source);
  const targets = routes.targets.filter(id=>id!==source);
  const savedTarget = legacy?.source===source ? legacy.target : '';
  const rows = Array.isArray(legacy?.presets) ? legacy.presets : fallback.custom;
  return {
    save(value) {storage.setItem(key,JSON.stringify(value));},
    current: {
      presets:rows.filter(row=>row && typeof row.template==='string').map(row=>({
        id: row.id || nonce(), label: String(row.label || [...row.template.replace('{name}','').trim()].slice(0,12).join('') || '빠른 호출'),
        template: row.template, targetStation:allowed(targets,row.targetStation)
      })),
      source,
      target:allowed(targets,api.launchTarget) || allowed(targets,savedTarget) || allowed(targets,fallback.primary.targetStation) || targets[0],
      style:['soft','outline','solid'].includes(legacy?.style) ? legacy.style : 'soft',
      font:['small','standard','large'].includes(legacy?.font) ? legacy.font : 'standard',
      density:legacy?.density==='tight' ? 'tight' : 'standard',
      presetRows:String(legacy?.presetRows)==='2'?'2':'1',
      bedView:legacy?.bedView==='detail' ? 'detail' : 'simple',
      display:['tiny','normal','full'].includes(legacy?.display)?legacy.display:'previous',
      peek:legacy?.peek==='on'?'on':'off'
    }
  };
}

export async function mountQuick(root, api, me, params) {
  window.RFSage?.bind(me.id,true);
  const sidebar=params.get('embedded')==='1'&&params.get('layout')==='flow-sidebar';
  const forcedPrivacy=Boolean(api.host?.privacy);
  // The FLOW sidebar owns the window chrome and chat controller. Only mount work here.
  if(sidebar)api={...api,host:null};
  const routes = await api.quickRoutes();
  if (!routes.sources.length || !routes.targets.length) throw Error('사용 가능한 호출 경로가 없습니다.');
  const preferences = getPreferences(api,me,routes);
  let settings = preferences.current;
  let detail = settings.bedView === 'detail';
  let board, clock=0, drag, pointer, ignorePick=false, selected, activeBed, pendingCall;
  let callBusy=false, actionBusy=false, refreshing, refreshAgain=false;
  const panels = new Set(params.get('mode')==='all'?['queue','beds']:params.get('mode')==='beds'?['beds']:params.get('mode')==='wait'?['queue']:[]);
  const privacy = Boolean(forcedPrivacy || params.get('privacy')==='1');
  const name = row => privacy ? '개인정보 가림' : row.name;
  const shell = el('section','quick-green');
  shell.classList.toggle('quick-embedded',sidebar||params.get('embedded')==='1');
  if(sidebar)shell.classList.add('quick-flow-sidebar');
  const panelActions=`<nav class="panel-actions" aria-label="현황 보기">
      <button class="tab" type="button" data-panel="queue" aria-expanded="false">대기 <span class="count">–</span> <span aria-hidden="true" class="chevron">▾</span></button>
      <button class="tab" type="button" data-panel="beds" aria-expanded="false">베드 <span class="count">–</span> <span aria-hidden="true" class="chevron">▾</span></button>
    </nav>`;
  shell.innerHTML = `
    ${sidebar?'':`<header class="titlebar" ${params.get('embedded')==='1'?'hidden':''}><span class="identity"><img class="brand-mark" alt="" src="/brand-static/symbol.svg">간편업무</span><div class="title-tools"></div></header>`}
    <div class="workbar">
      <form class="query"><div class="careRoute"><span></span><button type="button" class="careLast" hidden>최근 입력</button></div><label class="input-frame"><i class="search-icon" aria-hidden="true"></i><input aria-label="환자명 또는 차트번호" placeholder="환자명 또는 차트번호" autocomplete="off" maxlength="40"></label><button class="call" type="submit">호출</button></form>
      ${sidebar?panelActions:''}
      <div class="presets"><strong id="quick-preset-title">빠른 호출</strong><div class="preset-items preset-shelf" role="group" aria-labelledby="quick-preset-title"></div></div>
      <div class="candidates" hidden></div>
    </div>
    ${sidebar?'':panelActions}
    <p class="feedback" role="status"></p>
    <div class="workspace" hidden>
      <section class="card" data-area="queue" hidden><div class="cardhead"><h2>입실 대기</h2><small>대기 순서</small></div><div class="column-labels" aria-hidden="true"><span>환자</span><span>대기</span><span></span></div><ol class="queue"></ol></section>
      <section class="card board" data-area="beds" hidden>
        <div class="cardhead"><h2>베드 현황</h2><div class="segment" aria-label="베드 정보량"><button type="button" data-density="simple">간편</button><button type="button" data-density="detail">상세</button></div></div>
        <div class="legend"></div><div class="map" aria-label="번호순 베드 현황"></div><p class="bed-hint" hidden></p>
      </section>
    </div>
    <footer class="statusbar"><span class="connection">연결 확인 중</span><span data-source></span></footer>`;
  root.replaceChildren(shell);
  root.dataset.quickRevision='Fix67-QuickWork';
  const $ = selector=>shell.querySelector(selector);
  const recovery188=api.preview?null:window.RFRecovery188;
  let signed188=true;
  const current188=()=>signed188&&shell.isConnected&&!privacy&&!document.body.classList.contains('work19-locked');
  window.addEventListener('fix67-auth-required',()=>{signed188=false},{once:true});
  if(recovery188&&api.secure188){
   const link=$('.connection');
   link.tabIndex=0;link.setAttribute('role','button');link.title='서버 자동 점검';
   link.onclick=()=>recovery188.health(manual=>api.admission186('/api/health188'+(manual?'?check=1':'')));
   link.onkeydown=e=>{if(['Enter',' '].includes(e.key)){e.preventDefault();link.click()}}
  }
  const field = $('.query input'), mainCall = $('.call'), feedback = $('.feedback');
  // A FLOW-embedded panel only transfers a draft when the authenticated parent dock is available.
  // A separate QuickWork window keeps its single existing trusted sender path.
  const dockDraft = value => {
    if(!sidebar || privacy || window.parent===window)return false;
    try{const put=window.parent.refoumEmbeddedDockDraft;return typeof put==='function'&&put(window,value)===true;}catch{return false;}
  };
  const hasDock = sidebar&&!privacy&&dockDraft(undefined);
  let admission,combined;
  // A standalone Quick surface already needs the clinic's live channel for
  // chat and invitations. Carry admission events on the same authenticated
  // connection so older HTTP/1.1 WebViews keep a free slot for POSTs.
  const shareLive=!sidebar&&api.gameRequest&&!api.preview&&
    (me.role==='owner'||!Array.isArray(me.permissions)||['message','view','call'].every(k=>me.permissions.includes(k)));
  const channel=shareLive?new EventTarget():null;
  if(channel){
    Object.defineProperty(channel,'readyState',{get:()=>combined?.readyState??2});
    channel.close=()=>{combined?.close();combined=null;};
    addEventListener('fix67-auth-required',channel.close,{once:true});
  }
  function admissionWire(){
    if(!window.RF186||!api.admission186||api.preview)return;
    try{
      if(sidebar&&window.parent!==window&&parent.RF186?.station()===settings.source){
        admission=parent.RF186;
        return;
      }
    }catch{}
    admission=window.RF186;
    if(channel){
      channel.close();
      combined=new EventSource('/api/events?chatOnly=1&duel=1&admission186=1&diag187=1&station='+encodeURIComponent(settings.source));
      combined.addEventListener('call-receipt191',e=>{try{resolve191(JSON.parse(e.data))}catch{}});
      combined.addEventListener('open',()=>void recheck191());
      for(const type of ['open','gomoku','gomoku-list','signal-chat','staff-message']){
        combined.addEventListener(type,()=>channel.dispatchEvent(new Event(type)));
      }
    }
    admission.connect({station:settings.source,source:combined,api:api.admission186,mask:()=>privacy,
      sound:()=>{try{return localStorage.getItem('pt-board-call-voice-v1935')==='false'?0:0.5}catch{return 0}}});
  }
  function admissionPaint(){
    if(!drag&&!pointer&&shell.isConnected)paintBoard();
  }
  document.addEventListener('rf186change',admissionPaint);
  if(sidebar&&window.parent!==window)try{
    parent.document.addEventListener('rf186change',admissionPaint);
    addEventListener('pagehide',()=>parent.document.removeEventListener('rf186change',admissionPaint),{once:true});
  }catch{}
  async function admitOp(r,bedId){
    if(!r||actionBusy||privacy)return;
    try{
      if(r.status==='sent')await admission.send('cancel',r.queueId,{calledAt:r.calledAt});
      else if(r.status==='moving'){
        const q=board.queues.find(q=>q.id===r.queueId&&q.assignable);
        if(!q)throw Error('배정 권한이나 환자 상태를 확인하세요.');
        const b=board.beds.find(b=>b.id===r.bedId&&b.actions.assign);
        if(b)return operate(b,'assign',q.id,board.revision);
        selectQueue(q);message('도착한 환자를 입실할 베드에 배정하세요.');return;
      }else if(!await admission.callRow(r,bedId))return;
      closeMenu();void refresh();
    }catch(err){message(err.message,true)}
  }
  if(hasDock){
    $('.query').hidden=true;
    $('.presets').hidden=true;
    const hint=el('p','dock-only-hint','환자 호출은 통합앱 하단 호출바에서 보냅니다.');
    $('.workbar').append(hint);
  }
  const candidates = $('.candidates'), map = $('.map'), menu = el('div','bed-menu');
  menu.setAttribute('role','region');
  menu.setAttribute('aria-label','베드 조작 메뉴');
  menu.hidden = true;
  shell.append(menu);
  const queueMenu=el('div','bed-menu queue-context-menu');
  queueMenu.hidden=true;queueMenu.setAttribute('role','group');queueMenu.setAttribute('aria-label','대기 환자 메뉴');
  shell.append(queueMenu);
  let queueMenuRow=null;
  function closeQueueMenu(restore=false){
    const id=queueMenuRow;queueMenuRow=null;queueMenu.hidden=true;queueMenu.replaceChildren();
    if(restore&&id) shell.querySelector(`[data-queue-id="${CSS.escape(id)}"] .person`)?.focus();
  }
  function openQueueMenu(row,anchor,x,y){
    if(privacy||!row.cancellable||actionBusy||callBusy||dialog.open)return;
    closeMenu();closeQueueMenu();queueMenuRow=row.id;
    const head=el('header','bed-menu-head');head.append(el('strong','',name(row)+(row.chart?' · '+row.chart:'')),tool('대기 메뉴 닫기','close',()=>closeQueueMenu(true)));
    const close=head.querySelector('button');
    close.prepend(document.createTextNode('상세 접기 '));close.classList.add('sgFold');
    const content=el('div','bed-menu-body');
    if(row.noteEditable&&window.RfCare180?.available()&&board.queues.filter(q=>q.status==='waiting').length>1){
      content.append(button('순서 변경',()=>{closeQueueMenu();window.RfCare180.reorder(row.id);},'row-call'));
    }
    content.append(button('대기 등록 취소',()=>{closeQueueMenu();openCancelQueue(row,board.revision);},'row-call'));
    queueMenu.replaceChildren(head,content);queueMenu.hidden=false;
    const rect=anchor.getBoundingClientRect();
    queueMenu.style.left=Math.max(6,Math.min(x??rect.left,innerWidth-queueMenu.offsetWidth-6))+'px';
    queueMenu.style.top=Math.max(6,Math.min(y??rect.bottom,innerHeight-queueMenu.offsetHeight-6))+'px';
    content.querySelector('button')?.focus();
  }
  if(!sidebar){
    const toolbar = $('.title-tools');
    const docking=attachChat(root,shell,api,me);
    const chat = tool('직원채팅','chat',()=>{if(root.querySelector('.r9-chat-pane')?.hidden||!root.querySelector('.r9-chat-pane'))docking.show();});
    chat.hidden = me.role!=='owner' && Array.isArray(me.permissions) && !me.permissions.includes('message');
    toolbar.append(chat,tool('환경설정','gear',()=>openSettings('screen')));
    if (api.host) {
      const replay=button('↻',()=>native('quick-replay-call'),'icon-btn');
      replay.title='마지막 호출 다시 듣기';replay.setAttribute('aria-label',replay.title);toolbar.append(replay);
      const flow = button('',()=>{window.refoumFix67FlowOpening(true);native('quick-open-flow');},'open-flow');
      flow.dataset.openFlow='';
      flow.title='FLOW 전체화면 열기';
      flow.setAttribute('aria-label',flow.title);
      flow.innerHTML='<span aria-hidden="true">⛶</span>';
      window.refoumFix67FlowOpening = opening=>{
        flow.disabled=opening;
        flow.setAttribute('aria-busy',String(opening));
      };
      toolbar.prepend(flow);
      const pin = tool('항상 위에 표시','pin',()=>native('chat-pin'));
      window.refoumFix67Pin = value=>pin.setAttribute('aria-pressed',String(value));
      window.refoumFix67Pin(Boolean(api.host.topMost));
      toolbar.append(pin,tool('최소화','minus',()=>native('chat-minimize')));
      $('.identity').addEventListener('pointerdown',event=>{if(event.button===0)native('chat-drag');});
    }
    toolbar.append(tool('닫기','close',()=>{
      if (api.host) native('chat-close');
      else if (window.opener) window.close();
      else if (api.preview) location.assign('./');
      else location.assign('/');
    }));
  }

  function message(text,error=false) {
    delete feedback.dataset.delivery;feedback.textContent = text;
    feedback.toggleAttribute('data-error',error);
  }
  function applyAppearance(value) {
    shell.dataset.style = value.style;
    shell.dataset.font = value.font;
    shell.dataset.density = value.density;
  }
  const shelf=$('.preset-shelf');
  const editor=tool('빠른 호출 설정','edit',()=>openSettings('presets'));
  editor.classList.add('preset-edit-trigger');
  const more=button('',()=>openPresetOverflow(),'preset-more');
  more.setAttribute('aria-haspopup','dialog');
  let presetNodes=[],visibleCount=0,presetFrame=0;
  function drawPresets() {
    const focused=shelf.contains(document.activeElement)?document.activeElement:null;
    presetNodes=settings.presets.map(row=>{
      const node=button(row.label,()=>void send(row),'preset');
      const dest=row.targetStation||settings.target;
      node.title=row.label+' · '+labels[settings.source]+' → '+labels[dest];
      if(dest!==settings.target)node.textContent+=' → '+labels[dest];
      return node;
    });
    const empty=!presetNodes.length;
    if(empty&&!editor.querySelector('span.sgEmptyLabel'))editor.append(el('span','sgEmptyLabel','빠른 호출 설정'));
    if(!empty)editor.querySelector('.sgEmptyLabel')?.remove();
    shelf.dataset.rows=settings.presetRows;
    shelf.replaceChildren(...presetNodes,editor,more);
    fitPresets();
    $('.statusbar [data-source]').textContent=labels[settings.source];
    $('.careRoute span').textContent=labels[settings.source]+' → '+(labels[settings.target]||'수신 구역 설정 필요');
    drawCallState();
    if(focused===editor)editor.focus();
    else if(focused===more&&!more.hidden)more.focus();
  }
  function fitPresets() {
    const width=shelf.clientWidth;
    if(!width)return;
    const active=document.activeElement;
    const maxRows=Number(settings.presetRows);
    shelf.style.setProperty('--preset-shelf-width',width+'px');
    for(const node of [...presetNodes,editor,more])node.hidden=false;
    more.textContent='더보기';
    const gap=parseFloat(getComputedStyle(shelf).columnGap)||0;
    const editWidth=editor.getBoundingClientRect().width;
    const moreWidth=more.getBoundingClientRect().width;
    const widths=presetNodes.map(b=>b.getBoundingClientRect().width);
    const fits=(count,overflow)=>{
      let line=1,used=0;
      const tail=(overflow?moreWidth+gap:0)+editWidth+(count?gap:0);
      for(let i=0;i<count;i++){
        const w=widths[i]+(i===count-1?tail:0);
        if(used&&used+gap+w>width+.25){line++;used=0;}
        used+=(used?gap:0)+w;
        if(line>maxRows||used>width+.25)return false;
      }
      return count>0||tail<=width+.25;
    };
    const count=presetNodes.length;
    visibleCount=count;
    while(visibleCount>0&&!fits(visibleCount,visibleCount<count))visibleCount--;
    presetNodes.forEach((b,i)=>{b.hidden=i>=visibleCount;});
    more.hidden=visibleCount===count;
    more.setAttribute('aria-label','빠른 호출 문구 더보기 · '+(count-visibleCount)+'개');
    if(shelf.contains(active)&&active.hidden)(more.hidden?editor:more).focus({preventScroll:true});
  }
  function openPresetOverflow(){
    if(dialog.open||visibleCount===presetNodes.length)return;
    const title=el('h2','','빠른 호출 문구 더보기');
    title.id='quick-settings-title';
    const head=el('header','dialog-head');
    head.append(title,button('닫기',()=>dialog.close(),'row-call'));
    const list=el('div','preset-overflow-list');
    const canSend=!callBusy&&Boolean(field.value.trim());
    if(!canSend)list.append(el('p','setting-note','환자 이름 또는 차트번호를 입력하면 바로 호출할 수 있습니다.'));
    for(const row of settings.presets.slice(visibleCount)){
      const item=el('div','preset-overflow-row');
      const full=el('p','',row.template.replace('{name}',field.value.trim()||'예시 환자'));
      const trigger=button(row.label,()=>{dialog.close('send');queueMicrotask(()=>void send(row));},'preset');
      trigger.disabled=!canSend;
      item.append(trigger,full);list.append(item);
    }
    dialog.replaceChildren(head,list);dialog.returnValue='';
    dialog.addEventListener('close',()=>{if(dialog.returnValue!=='send')(more.hidden?editor:more).focus({preventScroll:true});if(api.host)native('quick-layout');},{once:true});
    dialog.showModal();
    if(api.host)native('quick-layout');
  }
  const presetObserver=new ResizeObserver(()=>{
    cancelAnimationFrame(presetFrame);presetFrame=requestAnimationFrame(fitPresets);
  });
  presetObserver.observe(shelf);
  void document.fonts?.ready.then(()=>{if(shelf.isConnected)fitPresets();});
  addEventListener('pagehide',()=>{presetObserver.disconnect();cancelAnimationFrame(presetFrame);});
  addEventListener('pageshow',event=>{if(event.persisted){presetObserver.observe(shelf);fitPresets();}});
  let checkDelivery=0;
  const reuse=$('.careLast');
  reuse.onclick=()=>{
    if(privacy||pendingCall||callBusy||!field.previousCall||field.value.trim()||Date.now()-field.previousCall.at>600000)return;
    field.value=field.previousCall.chart;field.dispatchEvent(new Event('input'));field.focus();
  };
  function callBadge(unconfirmed,clearing=false){
    if(!clearing)window.RFSpeed189?.receipt(unconfirmed?'stored':'received',()=>shell.querySelector('.careSent')?.click());
    const node=shell.querySelector('.careSent');
    if(node){node.classList.toggle('carePending',unconfirmed);node.title=unconfirmed?'수신 확인이 필요한 호출':'최근 호출과 PC별 수신'}
  }
  function callStage189(stage){
    if(!api.preview)window.dispatchEvent(new CustomEvent('rf189-call',{detail:{stage,kind:'desk'}}));
  }
  let watch191;
  function resolve191(row){
    const w=watch191;
    if(!w||w.mark!==checkDelivery||!shell.isConnected||!row.received||w.id!==row.callId||w.station!==row.station||row.id&&row.id!==w.request||w.source!==settings.source)return;
    watch191=null;callBadge(false);callStage189('ack');
    if(!field.value&&!callBusy&&feedback.dataset.delivery===w.id)message('호출 저장 · 수신 PC 확인'+(row.audioDispatched?' · 재생 시작':' · 소리 미확인'));
  }
  async function recheck191(){
    const w=watch191;
    if(!w||w.busy||Date.now()>w.until||!shell.isConnected||document.hidden)return;
    w.busy=true;
    try{const r=await api.display191(w.request);if(w===watch191&&r.found)resolve191(r)}catch{}finally{w.busy=false}
  }
  // Revalidate the board and the last receipt together on wake.
  async function checkSent(id,request,station){
    const w=watch191={id,request,station,source:settings.source,mark:++checkDelivery,until:Date.now()+600000};
    for(let i=0;i<24;i++){
      await new Promise(resolve=>setTimeout(resolve,[550,2450,9000][i]||30000));
      if(w!==watch191||!shell.isConnected||w.mark!==checkDelivery||Date.now()>w.until)return;
      await recheck191();
      if(i===1&&w===watch191&&!field.value&&!callBusy&&feedback.dataset.delivery===id){
        const delayed=navigator.onLine===false?'내 연결 확인':station==='frontdesk'&&admission?.station?.()==='therapy'&&admission?.online?.()===false?'데스크 연결 확인':'수신 확인 필요';
        message(delayed+' · 보낸 호출에서 확인하세요.',true);
        feedback.dataset.delivery=id;callStage189('missing');
      }
    }
  }
  function drawCallState() {
    for (const btn of [mainCall,...presetNodes]) btn.disabled=callBusy||!field.value.trim();
    field.readOnly = callBusy;
    reuse.hidden=privacy||!field.previousCall?.chart||callBusy||!!pendingCall||!!field.value.trim()||Date.now()-field.previousCall.at>600000;
  }
  const receiptButton=button('전송 결과 확인',async()=>{
    if(!pendingCall||callBusy)return;
    const pending=pendingCall;
    try {
      const receipt=await api.callReceipt(pending.id);
      if(pending!==pendingCall)return;
      if(!receipt.found){message((pending.reason?pending.reason+' · ':'')+'저장 여부 미확인. 같은 호출만 다시 확인할 수 있습니다.',true);return;}
      pendingCall=null;receiptButton.hidden=true;
      if(field.value.trim()===JSON.parse(pending.intent)[0])field.value='';
      drawCallState();message('저장 확인 · '+new Date(receipt.at).toLocaleTimeString('ko-KR'));void refresh();
    }catch(error){message(error.message,true);}
  });
  receiptButton.hidden=true;feedback.after(receiptButton);
  field.addEventListener('input',()=>{
    candidates.hidden=true;
    candidates.replaceChildren();
    drawCallState();
  });
  $('.query').addEventListener('submit',event=>{event.preventDefault();void send(null);});
  let composing=false;
  field.addEventListener('compositionstart',()=>{composing=true;});
  field.addEventListener('compositionend',()=>{composing=false;});
  field.addEventListener('keydown',event=>{
    if (event.key!=='Enter') return;
    if (composing||event.isComposing||event.keyCode===229) return;
    event.preventDefault();
    if (!event.repeat && !event.shiftKey && !event.ctrlKey && !event.altKey && !event.metaKey) void send(null);
  });
  async function send(row, exact) {
    const query=field.value.trim().normalize('NFC');
    if (!query||callBusy) return;
    callBusy=true;drawCallState();
    const source=settings.source;
    const primary=api.presets(source).primary;
    const preset={template:row?.template || primary.template,targetStation:row?.targetStation || settings.target};
    try {
      if(!routes.targets.includes(preset.targetStation)||preset.targetStation===source)throw Object.assign(Error('발신 구역과 다른 수신 구역을 선택하세요. 호출하지 않았습니다.'),{status:400,pendingIntent:Boolean(pendingCall)});
      const intent=JSON.stringify([query,preset.template,preset.targetStation,source]);
      if(pendingCall && pendingCall.intent!==intent) throw Object.assign(Error('이전 호출 결과를 확인하려면 같은 이름과 문구로 다시 호출하세요.'),{pendingIntent:true});
      const matches=pendingCall ? [pendingCall.person] : exact ? [exact] : await api.match(query);
      let person=pendingCall?.person;
      if(person){
        const chart=await chooseCallChart(person.name,[person],{route:labels[source]+' → '+labels[preset.targetStation],template:preset.template});
        if(chart!==person.chart){message('재시도하지 않았습니다. 이전 전송 결과를 확인할 수 있습니다.');return;}
      }
      if(!person){
        const chart=await chooseCallChart(matches[0]?.name||query,matches,{route:labels[source]+' → '+labels[preset.targetStation],template:preset.template});
        if(!chart)return;
        person=matches.find(p=>p.chart===chart)||{name:matches[0]?.name||query,chart,unresolved:true};
      }
      const key=JSON.stringify([person.name,person.chart,person.id,person.queue,preset.template,preset.targetStation,source]);
      if (pendingCall && pendingCall.key!==key) throw Object.assign(Error('이전 호출 결과를 확인하려면 같은 환자와 문구로 다시 호출하세요.'),{pendingIntent:true});
      if(!pendingCall&&field.previousCall?.key===key&&Date.now()-field.previousCall.at>=10000&&Date.now()-field.previousCall.at<30000&&
         !confirm('30초 이내에 같은 대상에게 같은 문구를 보냈습니다. 다시 호출할까요?'))return;
      pendingCall ||= {key,id:nonce(),intent,person};
      pendingCall.sent=true;
      const sent=pendingCall;
      if(!api.preview)message('호출 전송 중…');
      const response=await api.quickCall(person,preset,source,sent.id,()=>pendingCall===sent&&settings.source===source&&field.isConnected);
      if (!response.ok) throw Error('호출 결과를 확인하지 못했습니다.');
      pendingCall=null;
      if(!api.preview)field.previousCall={key,chart:person.chart,at:Date.now()};
      field.value='';
      field.dispatchEvent(new Event('input'));
      message(api.preview?'교육용 호출 확인 · 발송 없음':response.replayed?'호출 저장을 확인했습니다.':response.delivered?new Date().toLocaleTimeString('ko-KR',{hour:'2-digit',minute:'2-digit'})+' · '+labels[preset.targetStation]+'로 보냄':'호출을 저장했습니다. 수신 PC 연결을 확인하세요.');
      if(!api.preview&&response.id){callStage189(response.replayed?'duplicate':'sent');feedback.dataset.delivery=response.id;callBadge(true);void checkSent(response.id,sent.id,preset.targetStation)}
      void refresh();
    } catch (error) {
      const unknown=callOutcomeUnknown(error);
      if (!unknown&&!error.pendingIntent) pendingCall=null;
      else if(pendingCall&&!error.pendingIntent)pendingCall.reason=error.status?error.message:'연결이 끊겼거나 응답이 지연됐습니다.';
      message(error.message||'호출을 완료하지 못했습니다.',true);
    } finally {
      callBusy=false;receiptButton.hidden=!pendingCall;drawCallState();
      if(pendingCall&&pendingCall.sent)receiptButton.click();
    }
  }

  const dialog = el('dialog','dialog');
  dialog.setAttribute('aria-labelledby','quick-settings-title');
  shell.append(dialog);
  if (!api.preview && typeof api.cancelSent === 'function') {
    const open = button('보낸 호출', async () => {
      if (dialog.open || open.disabled) return;
      open.disabled = true;
      try {
        const data = await api.board(true);
        const closed = new Set((data.changes || []).filter(c => c.closed).map(c => c.id));
        const info = new Set(data.information || []);
        const rows = (data.sent || []).filter(r => {
          const id = r.callId || ('queue:'+r.queueId+':'+r.calledAt);
          return !info.has(id) && !closed.has(id);
        }).sort((a,b) => b.calledAt-a.calledAt);
        if (dialog.open) return;
        const heading = el('h2','','보낸 호출 · PC별 수신');
        const list = el('div','settings-content');
        const hint=el('p','delivery-hint',rows.length?'최근 10분간의 PC별 수신 기록':'표시할 호출이 없습니다.');
        const close = button('닫기',()=>dialog.close(),'row-call');
        let sending = false;
        const guard = e => { if (sending) e.preventDefault(); };
        dialog.addEventListener('cancel',guard);
        dialog.addEventListener('close',()=>dialog.removeEventListener('cancel',guard),{once:true});
        for (const row of rows) {
          const stamp = new Date(row.calledAt).toLocaleTimeString('ko-KR');
          const label = stamp+' · '+(labels[row.targetStation] || '')+' · '+(privacy?'환자 호출':row.text);
          const requestId = nonce();
          const item = button(label, async () => {
            if (sending || !window.confirm(label+'\n이 호출을 취소하고 수신 구역에 알릴까요?')) return;
            sending = true; close.disabled = true;
            try {
              await api.cancelSent({op:'cancel',requestId,calledAt:row.calledAt,...(row.callId?{callId:row.callId}:{queueId:row.queueId})});
              dialog.close(); message('호출을 취소했습니다.'); void refresh();
            } catch (error) { hint.textContent = error.message; }
            finally { sending = false; close.disabled = false; }
          },'row-call');
          const id=row.callId||('queue:'+row.queueId+':'+row.calledAt);
          const receipts=(data.delivery||[]).filter(r=>r.id===id);
          const record=el('section','delivery-row');
          record.append(el('small','delivery-meta',stamp+' · '+(labels[row.targetStation]||'')),el('strong','',privacy?'환자 호출':row.text));
          for(const r of receipts){
            const pc=el('div','delivery-pc');
            pc.append(el('small','','PC '+r.device+' · '+new Date(r.at).toLocaleTimeString('ko-KR')),el('span','delivery-status',(r.popup?'팝업 표시':'수신')+' · '+(r.sound?'재생 확인':'재생 미확인')));record.append(pc);
          }
          if(!receipts.length)record.append(el('small','','최근 10분 내 PC 수신 기록 없음'));
          item.textContent='호출 취소';record.append(item);list.append(record);
        }
        const head=el('header','delivery-head');head.append(heading,tool('보낸 호출 닫기','close',()=>dialog.close()));
        dialog.classList.add('delivery-sheet');dialog.setAttribute('aria-label','보낸 호출 · PC별 수신');dialog.removeAttribute('aria-labelledby');
        dialog.addEventListener('close',()=>{dialog.classList.remove('delivery-sheet');dialog.removeAttribute('aria-label');dialog.setAttribute('aria-labelledby','quick-settings-title');},{once:true});
        const search=el('input','careSearch');search.type='search';search.placeholder='최근 10분 · 시간, 수신 구역, 호출 문구';search.setAttribute('aria-label','보낸 호출 검색');
        list.prepend(search);
        search.oninput=()=>{for(const record of list.querySelectorAll('.delivery-row'))record.hidden=!record.textContent.includes(search.value.trim())};
        dialog.replaceChildren(head,hint,list,close);
        dialog.showModal();
      } catch(error) { message(error.message,true); }
      finally { open.disabled = false; }
    },'tab');
    open.classList.add('careSent');shell.querySelector('.panel-actions').append(open);
  }

  function editWaitReason(row){
    if(!row.noteEditable||actionBusy||callBusy||dialog.open||privacy)return;
    const revision=board.revision;
    const head=el('header','dialog-head'),title=el('h2','','대기 사유');
    title.id='quick-settings-title';head.append(title,tool('닫기','close',()=>dialog.close()));
    const form=el('form','settings-form'),body=el('div','settings-content'),footer=el('footer','dialog-footer');
    const field=el('input'),hint=el('p','setting-error'),save=el('button','call','저장');
    hint.setAttribute('role','alert');field.maxLength=80;field.value=row.waitReason||'';
    body.append(el('strong','',[name(row),row.chart,row.body].filter(Boolean).join(' · ')),control('대기 사유',field),hint);
    const reasons=el('div','careReasons');
    for(const text of ['환복 중','주사 중','처방 확인 중','장비 대기','일시 보류'])reasons.append(button(text,()=>{field.value=text;field.focus()},'row-call'));
    body.append(reasons);
    window.RfCare180?.bindDraft(reasons,field,row.id,row.waitReason||'');
    footer.append(button('취소',()=>dialog.close(),'row-call'),save);form.append(body,footer);dialog.replaceChildren(head,form);
    form.onsubmit=async e=>{
      e.preventDefault();
      if(actionBusy||callBusy||privacy)return;
      actionBusy=true;save.disabled=true;
      try{
        const next=await api.quickAction({op:'wait-reason',revision,requestId:nonce(),queueId:row.id,reason:field.value.trim()});
        adopt(next);paintBoard();if(dialog.contains(form))dialog.close();message('대기 사유를 저장했습니다.');
      }catch(err){hint.textContent=err.message||'최신 현황을 확인해 주세요.';}
      finally{actionBusy=false;save.disabled=false;}
    };
    dialog.showModal();field.focus();
  }

  function openCancelQueue(row,revision){
    if(dialog.open||privacy||!row.cancellable||actionBusy||callBusy)return;
    const current=board?.queues.find(q=>q.id===row.id&&q.status==='waiting'&&q.cancellable);
    if(!current||current.name!==row.name||current.chart!==row.chart||board.revision!==revision){message('대기 현황이 변경되었습니다. 다시 선택하세요.',true);void refresh();return;}
    const head=el('header','dialog-head'),title=el('h2','','대기 등록 취소');title.id='quick-settings-title';
    head.append(title,tool('대기 취소 창 닫기','close',()=>dialog.close()));
    const form=el('form','settings-form'),body=el('div','settings-content'),footer=el('footer','dialog-footer');
    const patient=el('p','',name(current)+(current.chart?' · '+current.chart:''));
    const reason=el('input');reason.type='text';reason.maxLength=200;reason.required=true;reason.value='잘못 호출하여 대기 등록 취소';
    const hint=el('p','setting-error');hint.setAttribute('role','alert');
    body.append(patient,el('p','','입실 대기만 취소합니다. 환자 기록은 삭제하지 않으며 이미 전달된 호출은 회수하지 않습니다.'),control('취소 사유',reason),hint);
    const back=button('닫기',()=>dialog.close(),'row-call'),save=el('button','call','대기 등록 취소');save.type='submit';
    footer.append(back,save);form.append(body,footer);dialog.replaceChildren(head,form);
    let sending=false;
    const preventClose=event=>{if(sending)event.preventDefault();};
    dialog.addEventListener('cancel',preventClose);
    dialog.addEventListener('close',()=>{dialog.removeEventListener('cancel',preventClose);if(api.host)native('quick-layout');if(api.preview)window.parent.postMessage('quick-preview-resize',location.origin);shell.querySelector(`[data-queue-id="${CSS.escape(row.id)}"] .person`)?.focus();},{once:true});
    form.addEventListener('submit',async event=>{
      event.preventDefault();if(sending||actionBusy||callBusy||privacy||!current.cancellable)return;
      if(!reason.value.trim()){hint.textContent='취소 사유를 입력하세요.';return;}
      const latest=board.queues.find(q=>q.id===row.id);
      if(!latest||!latest.cancellable||latest.name!==row.name||latest.chart!==row.chart){hint.textContent='대기 상태가 바뀌었습니다. 환자를 다시 확인하세요.';save.disabled=true;return;}
      sending=true;actionBusy=true;for(const b of dialog.querySelectorAll('button'))b.disabled=true;reason.readOnly=true;
      try{
        const result=await api.quickAction({op:'cancel-queue',queueId:row.id,reason:reason.value.trim(),revision,requestId:nonce()});
        if(selected?.id===row.id)selected=null;adopt(result);paintBoard();dialog.close();message('대기 등록을 취소했습니다.');
        if(row.cancellable && row.chart){
          const undo=button('되돌리기',async()=>{
            if(privacy||actionBusy)return;
            const existing=board.queues.find(q=>q.status==='waiting'&&q.chart===row.chart&&q.name===row.name);
            if(existing){selectQueue(existing);undo.remove();message('이미 등록된 대기를 선택했습니다.');return;}
            actionBusy=true;undo.disabled=true;
            try{adopt(await api.quickAction({op:'restore-queue',queueId:row.id,revision:board.revision,requestId:nonce()}));message('원래 접수 시각으로 대기를 복원했습니다.');}
            catch(error){message(error.message,true);void refresh();}
            finally{actionBusy=false;undo.remove();}
          },'row-call');
          feedback.append(undo);setTimeout(()=>undo.remove(),15000);
        }
      }catch(error){hint.textContent=error.message||'대기 등록 취소에 실패했습니다.';void refresh();}
      finally{sending=false;actionBusy=false;for(const b of dialog.querySelectorAll('button'))b.disabled=false;reason.readOnly=false;}
    });
    dialog.showModal();reason.focus();if(api.host)native('quick-layout');if(api.preview)window.parent.postMessage('quick-preview-resize',location.origin);
  }
  function openSettings(initial) {
    if (dialog.open) return;
    const draft = {...settings,presets:settings.presets.map(row=>({...row}))};
    const origin = document.activeElement;
    let tab = initial;
    const head=el('header','dialog-head'), title=el('h2','','환경설정');
    title.id='quick-settings-title';
    head.append(title,tool('설정 닫기','close',()=>dialog.close()));
    const tabs=el('nav','settings-tabs'), body=el('div','settings-content'), form=el('form','settings-form');
    form.noValidate=true;
    const hint=el('p','setting-error');
    hint.setAttribute('role','alert');
    const footer=el('footer','dialog-footer');
    const save=el('button','call','저장');
    save.type='submit';
    if(!sidebar&&window.refoumEditTools)footer.append(button('상단 메뉴 편집',()=>{dialog.close();window.refoumEditTools();},'row-call'));
    footer.append(button('취소',()=>dialog.close(),'row-call'),save);
    for (const [id,label] of [['presets','빠른 호출'],['screen','화면'],['function','기능']]) {
      const tabButton=button(label,()=>{tab=id;paint();});
      tabButton.dataset.tab=id;
      tabs.append(tabButton);
    }
    function bind(label,options,key,update=()=>{}) {
      const input=select(options,draft[key]);
      input.addEventListener('change',()=>{draft[key]=input.value;update();});
      return control(label,input);
    }
    function paint() {
      for (const node of tabs.children) node.setAttribute('aria-pressed',String(node.dataset.tab===tab));
      body.replaceChildren();
      hint.textContent='';
      if (tab==='presets') {
        const list=el('div','preset-editor');
        for (const [index,row] of draft.presets.entries()) {
          const item=el('section','preset-edit-row');
          const label=el('input');label.value=row.label;label.maxLength=20;label.required=true;
          const template=el('input');template.value=row.template;template.maxLength=120;template.required=true;
          const preview=el('output','preset-preview',row.template.replace('{name}','예시 환자'));
          label.addEventListener('input',()=>{row.label=label.value;});
          template.addEventListener('input',()=>{row.template=template.value;preview.textContent=row.template.replace('{name}','예시 환자');});
          const target=select([['','기본 수신자 사용'],...routes.targets.filter(id=>id!==draft.source).map(id=>[id,labels[id]])],row.targetStation);
          target.addEventListener('change',()=>{row.targetStation=target.value;});
          const rowHead=el('div','preset-edit-head');
          rowHead.append(el('strong','','빠른 호출 '+(index+1)),button('삭제',()=>{draft.presets.splice(index,1);paint();},'row-call'));
          item.append(rowHead,control('버튼 제목',label),control('발송 문구',template),control('수신 대상',target),preview);
          list.append(item);
        }
        const add = button('빠른 호출 추가',()=>{draft.presets.push({id:nonce(),label:'',template:'',targetStation:''});paint();},'row-call');
        add.disabled=draft.presets.length>=20;
        body.append(bind('빠른 호출 표시 줄 수',[['1','최대 1줄'],['2','최대 2줄']],'presetRows'),list,add);
      } else if (tab==='screen') {
        const controls=el('div','appearance-controls');
        controls.append(
          button('색상 및 유리 효과',()=>window.RFSage?.edit(),'row-call sgQuickColor'),
          button('설치 버전 확인',()=>{window.RFSage?.edit();document.querySelector('.careBuild')?.scrollIntoView({block:'center'})},'row-call'),
          bind('버튼 스타일',[['soft','부드러운 민트'],['outline','테두리'],['solid','진한 청록']],'style',preview),
          bind('글자 크기',[['small','작게'],['standard','기본'],['large','크게']],'font',preview),
          bind('화면 밀도',[['standard','기본'],['tight','촘촘하게']],'density',preview),
          bind('간편업무 표시',[['previous','기존 열림 상태'],['tiny','초소형 · 호출과 인원'],['normal','기본형 · 대기와 베드'],['full','상세형 · 치료와 시간']],'display',preview),
          bind('초소형 자동 펼침',[['off','사용 안 함'],['on','포인터를 올리면 펼침']],'peek',preview),
          bind('베드 기본 보기',[['simple','간편'],['detail','상세']],'bedView',preview)
        );
        const sequence=el('ol','preset-order');
        draft.presets.forEach((row,index)=>{
          const item=el('li'), move=(step)=>{
            [draft.presets[index],draft.presets[index+step]]=[draft.presets[index+step],draft.presets[index]];
            paint();
          };
          const up=button('↑',()=>move(-1),'row-call'), down=button('↓',()=>move(1),'row-call');
          up.disabled=index===0;down.disabled=index===draft.presets.length-1;
          up.setAttribute('aria-label',(row.label||'항목')+' 앞으로');down.setAttribute('aria-label',(row.label||'항목')+' 뒤로');
          item.append(el('span','',row.label||'제목 미입력'),up,down);sequence.append(item);
        });
        const previewBox=el('div','preset-sample');
        function preview() {
          previewBox.dataset.style=draft.style;previewBox.dataset.font=draft.font;previewBox.dataset.density=draft.density;
          const sample=el('strong','','빠른 호출 미리보기');
          const items=el('div','preset-items');
          for (const row of draft.presets) items.append(el('span','preset',row.label||'제목 미입력'));
          const bedSample=el('div','sample-bed');
          bedSample.append(el('strong','','03 · 예시 환자'),el('small','',draft.bedView==='detail'?'차트 D003 · 어깨 · 08:20':'치료 중'));
          previewBox.replaceChildren(sample,items,bedSample);
        }
        body.append(controls,el('h3','','빠른 호출 표시 순서'),sequence,previewBox);
        preview();
      } else {
        const sourceControl=bind('기본 발신자',routes.sources.map(id=>[id,labels[id]]),'source',()=>{
          const targets=routes.targets.filter(id=>id!==draft.source);
          if(!targets.includes(draft.target))draft.target=allowed(targets,api.presets(draft.source).primary.targetStation)||targets[0];
          for(const row of draft.presets)if(row.targetStation===draft.source)row.targetStation='';
          paint();
        });
        sourceControl.querySelector('select').disabled=Boolean(allowed(routes.sources,api.callStation));
        body.append(sourceControl,
          bind('기본 수신자',routes.targets.filter(id=>id!==draft.source).map(id=>[id,labels[id]]),'target'),
          el('small','setting-note','항목의 수신 대상이 지정되어 있으면 해당 대상을 우선 사용합니다.'));
      }
    }
    form.addEventListener('submit',event=>{
      event.preventDefault();
      const bad=draft.presets.findIndex(row=>!row.label.trim()||!callTemplate(row.template));
      if (bad!==-1) {
        tab='presets';paint();
        hint.textContent=(bad+1)+'번째 빠른 호출의 제목과 발송 문구를 확인하세요. 문구는 {name}을 한 번 포함하며 9~120자여야 합니다.';
        body.querySelectorAll('.preset-edit-row')[bad]?.querySelector('input')?.focus();
        return;
      }
      draft.presets.forEach(row=>{row.label=row.label.trim();});
      try {preferences.save(draft);} catch {hint.textContent='설정을 저장하지 못했습니다.';return;}
      if(settings.display!==draft.display){selected=null;peeking=false;}
      settings=draft;admissionWire();detail=settings.bedView==='detail';useDisplay();
      applyAppearance(settings);drawPresets();paintBoard();
      dialog.close();
    });
    dialog.addEventListener('close',()=>{
      if (api.host) native('quick-layout');
      if (api.preview) window.parent.postMessage('quick-preview-resize',location.origin);
      if (origin?.isConnected) origin.focus();
      else field.focus();
    },{once:true});
    form.append(body,hint,footer);
    dialog.replaceChildren(head,tabs,form);
    paint();
    dialog.showModal();
    if (api.host) native('quick-layout');
    if (api.preview) window.parent.postMessage('quick-preview-resize',location.origin);
  }

  function openPanels() {
    const work=$('.workspace');
    work.hidden=!panels.size;work.dataset.count=panels.size;
    for (const tab of shell.querySelectorAll('[data-panel]')) {
      const id=tab.dataset.panel, visible=panels.has(id);
      tab.setAttribute('aria-expanded',String(visible));
      $(`[data-area="${id}"]`).hidden=!visible;
    }
    if (!panels.has('beds')) closeMenu();
    if (!panels.has('queue')) closeQueueMenu();
    if (api.host) native('quick-layout');
  }
  for (const tab of shell.querySelectorAll('[data-panel]')) tab.addEventListener('click',()=>{
    const id=tab.dataset.panel;
    if (panels.has(id)) panels.delete(id);else panels.add(id);
    openPanels();
  });
  for (const toggle of shell.querySelectorAll('[data-density]')) toggle.addEventListener('click',()=>{
    detail=toggle.dataset.density==='detail';
    paintBoard();
  });

  function adopt(data) {
    const t189=performance.now();if (board && board.revision>data.revision) return;
    const changed=!board||board.revision!==data.revision;
    board=data;clock=data.serverAt-Date.now();
    $('.connection').dataset.up='true';
    $('.connection').textContent=api.preview?'교육 모드':'서버 연결';
    if (changed && !drag){paintBoard();window.RFSpeed189?.count('screen',performance.now()-t189)}
    const reviews=board.beds.filter(b=>b.needsReview).length;
    const tab=shell.querySelector('[data-panel="beds"]');
    tab.classList.toggle('carePending',!!reviews);
    if(reviews)tab.setAttribute('title','치료 종료 확인 '+reviews+'건');else tab.removeAttribute('title');
  }
  async function refresh() {
    if(sidebar&&(!shell.isConnected||window.frameElement?.hidden))return;
    if (refreshing) {refreshAgain=true;return refreshing;}
    refreshing=(async()=>{
      try {adopt(await api.quickBoard());}
      catch {
        $('.connection').dataset.up='false';
        $('.connection').textContent='연결 확인 필요';
      } finally {
        refreshing=null;
        if (refreshAgain) {refreshAgain=false;void refresh();}
      }
    })();
    return refreshing;
  }
  function bedState(row) {
    if(!row.visitId)return row.readiness==='ready'?'empty':'blocked';
    if(row.needsReview)return 'review';
    if(row.therapies.some(t=>t.status==='running'))return 'active';
    if(row.therapies.some(t=>t.status==='paused'))return 'paused';
    return row.finish?.kind==='complete' || (row.therapies.length&&row.therapies.every(t=>['completed','stopped'].includes(t.status)))?'finished':'admitted';
  }
  // The remaining time changes without changing the board revision.
  function updateSoonCount(stamp){
    if(!board)return;
    const node=$('.careSoonCount');
    if(!node)return;
    const minutes=window.RFSage?.settings().soon||3,limit=stamp+minutes*60000;
    let count=0;
    for(const bed of board.beds)for(const t of bed.therapies||[]){
      if(t.status==='running'&&t.deadlineAt>stamp&&t.deadlineAt<=limit)count++;
    }
    const label=count?minutes+'분 내 종료 예정 '+count:'';
    if(node.textContent!==label)node.textContent=label;
    if(node.hidden!==!count)node.hidden=!count;
  }
  function paintBoard() {
    if (!board) return;
    if(queueMenuRow&&!board.queues.some(q=>q.id===queueMenuRow&&q.status==='waiting'&&q.cancellable))closeQueueMenu();
    const waiting=board.queues.filter(row=>row.status==='waiting');
    if (selected) selected=!privacy&&waiting.find(row=>row.id===selected.id&&row.assignable&&row.chart===selected.chart&&row.name===selected.name)||null;
    $('.tab[data-panel="queue"] .count').textContent=waiting.length;
    $('.tab[data-panel="beds"] .count').textContent=board.beds.filter(row=>row.visitId).length+'/'+board.beds.length;
    for (const btn of shell.querySelectorAll('.segment button')) btn.setAttribute('aria-pressed',String(detail===(btn.dataset.density==='detail')));
    const active=[...waiting,...board.beds.filter(b=>b.visitId)];
    const namesake=row=>!privacy&&row.chart&&active.some(other=>other.name===row.name&&other.chart&&other.chart!==row.chart);
    $('.queue').replaceChildren(...waiting.map(row=>{
      const li=el('li');li.dataset.queueId=row.id;
      li.toggleAttribute('data-selected',selected?.id===row.id);
      li.toggleAttribute('data-draggable',Boolean(row.assignable&&!privacy));
      const pick=button('',()=>{
        if (callBusy||privacy||ignorePick) return;
        field.value=row.chart || row.name;field.dispatchEvent(new Event('input'));
        if (!row.assignable) {message('이 대기 환자를 배정할 수 없습니다. 환자 확인 또는 배정 권한을 확인하세요.',true);return;}
        selectQueue(row);
      },'person');
      const identity=el('div','person-info');
      identity.append(pick);pick.append(el('strong','',name(row)));
      if(!privacy){
        const detail=[row.chart||'차트 미등록',row.body].filter(Boolean).join(' · ');
        pick.append(el('span','patient-id',detail));
        if(row.plannedTreatmentLabel)pick.append(el('small','therapy-summary',row.plannedTreatmentLabel));
        const describe=()=>{
          const summary=[Math.max(0,Math.floor((row.frozen191?row.waited191:Date.now()+clock-(Number.isFinite(row.waited191)?board.serverAt-row.waited191:row.createdAt))/60000))+'분 대기',row.origin,row.registrar,detail].filter(Boolean).join(' · ');
          pick.setAttribute('aria-description',summary);
          pick.dataset.tip=summary;
        };
        describe();pick.addEventListener('focus',describe);pick.addEventListener('mouseenter',describe);
        if(row.noteEditable){
          const note=tool(name(row)+' 대기 사유 '+(row.waitReason?'수정':'등록'),'edit',()=>editWaitReason(row));
          note.classList.add('row-call','note-action');identity.append(note);
        }
        if(row.waitReason)identity.append(el('small','wait-reason',row.waitReason));
      }
      pick.setAttribute('aria-pressed',String(selected?.id===row.id));
      const since=Number.isFinite(row.waited191)?board.serverAt-row.waited191:row.createdAt;
      const timer=el('time','wait',time(row.frozen191?row.waited191:Date.now()+clock-since));
      if(!row.frozen191){timer.dataset.since=since;timer.dataset.limit=String(board.waitMinutes||20)}
      timer.title='실제 대기 시간 · 기록된 자리 비움 제외';
      const rowCall=button(hasDock?'입력':'호출',()=>{
        if (callBusy) return;
        if(hasDock){if(!dockDraft(row.chart||row.name))message('하단 호출바를 열고 다시 시도하세요.',true);return;}
        field.value=row.chart||row.name;field.dispatchEvent(new Event('input'));
        void send(null,{id:row.id,name:row.name,chart:row.chart,queue:true});
      },'row-call');
      if(hasDock){
        rowCall.title='하단 호출바에 입력';
        rowCall.setAttribute('aria-label',name(row)+' 호출바에 입력');
      }
      rowCall.disabled=privacy||Boolean(row.away);
      if(settings.source==='therapy'&&admission&&admission.station()==='therapy'&&!privacy){
        const r=admission.find(row.id);
        const btn=button(r?.status==='sent'?'취소':r?.status==='moving'?'입실 확인':r?.status==='back'?'지금 호출':'호출',()=>admitOp(r),'row-call');
        btn.disabled=!r||r.status==='away'||(r.blocked&&!r.automatic)||Boolean(row.away);
        const label=r?admission.label(r):'호출 연결 확인 중';
        if(label)identity.append(el('small','rf186rowstate',label));
        btn.title=label||'안내데스크에 입실 요청';
        if(hasDock){rowCall.className='r186draft';rowCall.textContent='↘';identity.append(rowCall)}
        li.append(identity,timer,btn);
      }else {
        if(settings.source==='frontdesk'&&admission&&admission.station()==='frontdesk'&&!privacy){
          const incoming=admission.find(row.id);
          if(incoming&&['sent','away','moving','back'].includes(incoming.status)){
            identity.append(el('small','rf186rowstate',incoming.status==='sent'?'입실 안내 요청':admission.label(incoming)));
            if(!hasDock){rowCall.disabled=true;rowCall.textContent=incoming.status==='moving'?'이동 중':'호출됨'}
          }
        }
        li.append(identity,timer,rowCall);
      }
      if(!privacy&&row.assignable){
        const chosen=selected?.id===row.id;
        const assign=button(chosen?'배정 중':'바로 배정',()=>{
          if(!actionBusy&&!privacy&&!ignorePick)selectQueue(row);
        },'row-call wardPick');
        assign.setAttribute('aria-pressed',String(chosen));assign.setAttribute('aria-label',name(row)+' 바로 배정');
        identity.append(assign);
      }
      if(!privacy&&row.cancellable){
        const more=button('⋯',()=>openQueueMenu(row,more),'row-call queue-more');
        more.setAttribute('aria-label',name(row)+' 대기 메뉴');more.setAttribute('aria-haspopup','true');li.append(more);
        pick.setAttribute('aria-description','마우스 오른쪽 버튼 또는 Shift+F10으로 대기 메뉴 열기');
        const showWaitingActions=event=>{
          event.preventDefault();
          if(queueMenuRow!==row.id||queueMenu.hidden)openQueueMenu(row,pick,event.clientX,event.clientY);
        };
        li.addEventListener('pointerup',event=>{if(event.button===2)showWaitingActions(event);});
        li.addEventListener('contextmenu',showWaitingActions);
        li.addEventListener('keydown',event=>{if(event.key==='ContextMenu'||(event.key==='F10'&&event.shiftKey)){event.preventDefault();openQueueMenu(row,pick);}});
      }
      li.addEventListener('pointerdown',event=>{
        if (!row.assignable||privacy||actionBusy||event.button!==0||event.target.closest('.row-call')) return;
        pointer={id:event.pointerId,x:event.clientX,y:event.clientY,row,revision:board.revision};
      });
      return li;
    }));
    if (!waiting.length) $('.queue').append(el('li','empty-list','대기 환자가 없습니다.'));
    const counts=[['치료 중','active','#27926d'],['종료 확인','review','#b1782c'],['일시정지','paused','#ae5800'],['입실 중','admitted','#4075b6'],['치료 종료','finished','#97713a'],['점검','blocked','#6c7774'],['사용 가능','empty','#81978a']];
    $('.legend').replaceChildren(...counts.map(([title,state,color])=>{
      const count=board.beds.filter(row=>bedState(row)===state).length;const item=el('span','',title+' '+count);item.hidden=!count;item.style.setProperty('--dot',color);return item;
    }));
    $('.legend').append(el('span','careSoonCount'));
    updateSoonCount(Date.now()+clock);
    // Numbered menu order only. FLOW main-board coordinates are not modified.
    map.style.setProperty('--bed-columns',2);
    map.replaceChildren(...sortedMenuBeds(board.beds).map(row=>{
      const tile=button('',()=>{
        if (selected && !row.visitId) {
          if (assignable188(row,selected)) void operate(row,'assign',selected.id,board.revision);
          else message('현재 이 베드에는 배정할 수 없습니다.',true);
          return;
        }
        openBed(row.id);
      },'bed');
      tile.dataset.compact=String(!detail);tile.dataset.bedId=row.id;tile.dataset.state=bedState(row);
      tile.toggleAttribute('data-free',Boolean(row.free));
      tile.setAttribute('aria-expanded',String(activeBed===row.id));
      tile.setAttribute('aria-controls','quick-bed-menu');
      // Resolve the same display name as FLOW. The immutable ID remains the action key.
      const label=String(row.label||'').trim()||(row.station==='manual'?'도수'+row.number:String(row.number));
      const identifier=el('span','number',label.replace(/^(\d+)번?\s*베드$/,'$1'));
      identifier.classList.toggle('alias183',identifier.textContent.length>2);
      identifier.title=row.label || String(row.number);
      const info=el('span','detail');
      if (!row.visitId) {
        const image=icon('bed');image.classList.add('bed-icon');
        if(row.readiness==='cleaning'||row.readiness==='maintenance'){
          info.append(el('small','service183',row.readiness==='cleaning'?'정리 필요':'점검 중'));
        }
        if(selected&&!privacy&&assignable188(row,selected))info.append(el('span','wardTo','배정 →'));
        else info.append(image);
        tile.setAttribute('aria-label',identifier.title+(assignable188(row,selected)?' · 배정 가능':''));
      } else {
        const patient=el('strong','',name(row));patient.title=name(row);
        const patientLine=el('span','bed-patient');
        if ((detail||namesake(row))&&!privacy&&row.chart) patientLine.append(el('small','bed-chart',row.chart));
        patientLine.append(patient);
        if (detail&&!privacy&&row.body) {const part=el('small','bed-part',row.body);part.title=row.body;patientLine.append(part);}
        info.append(patientLine);
        const therapy=el('small','bed-therapy',row.needsReview?'종료 확인':row.therapies.map(item=>[...item.label][0]).join(' · '));
        therapy.title=row.therapies.map(item=>item.label).join(' · ');
        info.append(therapy);
        const live=activeTimer(row);
        if(live){
          const clockTag=quickTime(live);
          clockTag.title=live.label+(live.status==='paused'?' · 일시정지':' · 남은 시간');
          tile.dataset.paused=String(live.status==='paused');
          if(live.status==='paused'){
            clockTag.setAttribute('aria-label','일시정지 '+clockTag.textContent);
            clockTag.textContent='Ⅱ '+clockTag.textContent;
          }
          info.append(clockTag);
        }else if(!row.needsReview&&!detail)info.append(el('small','sgReady',bedState(row)==='admitted'?'입실 중':'치료 종료'));
      }
      tile.append(identifier,info);
      return tile;
    }));
    markTargets();
    if (activeBed && !actionBusy) paintMenu();
  }
  function activeTimer(row) {
    return [...row.therapies].sort((a,b)=>Number(b.status==='running')-Number(a.status==='running')).find(t=>t.mode!=='check'&&t.plannedSec>0&&((t.status==='running'&&t.deadlineAt)||(t.status==='paused'&&Number.isFinite(t.remainingMs))));
  }
  function quickTime(item){
    const tag=item.status==='paused'?el('time','',time(item.remainingMs)):timer(item);
    tag.dataset.long=String(tag.textContent.length>5);tag.dataset.sec=item.plannedSec;
    return tag;
  }
  function timer(item) {
    const tag=el('time','',time(item.deadlineAt-Date.now()-clock));tag.dataset.until=item.deadlineAt;return tag;
  }
  function assignable188(row,q){
    if(!row?.actions.assign)return false;
    const reserved=window.RF186?.rows().find(r=>r.bedId===row.id);
    return !reserved||reserved.queueId===q?.id;
  }
  function markTargets() {
    for (const tile of map.children) {
      const row=board?.beds.find(value=>value.id===tile.dataset.bedId);
      tile.toggleAttribute('data-drop',Boolean(!privacy&&(drag||selected)&&assignable188(row,drag?.row||selected)));
    }
    $('.bed-hint').hidden=!(drag||selected);
    const hint=$('.bed-hint');
    hint.replaceChildren(el('span','',!privacy&&selected?name(selected)+' · 빈 베드를 선택하세요.':'배정할 베드를 선택하세요.'));
    if(!privacy&&selected)hint.append(button('취소',()=>{selected=null;paintBoard()},'wardCancel'));
  }
  function targetAt(event) {
    return document.elementFromPoint(event.clientX,event.clientY)?.closest('.bed');
  }
  window.addEventListener('pointermove',event=>{
    if (pointer?.id!==event.pointerId) return;
    if (!drag) {
      if (Math.hypot(event.clientX-pointer.x,event.clientY-pointer.y)<7) return;
      if (board.revision!==pointer.revision) {pointer=null;return;}
      drag=pointer;
      panels.add('beds');openPanels();
      shell.setAttribute('data-dragging','');
      markTargets();
    }
    event.preventDefault();
    const target=targetAt(event);
    for (const tile of map.children) tile.toggleAttribute('data-dragover',tile===target);
  },{passive:false});
  window.addEventListener('pointerup',event=>{
    if (pointer?.id!==event.pointerId) return;
    pointer=null;
    if (!drag) return;
    const source=drag;
    const target=targetAt(event);
    const row=board.beds.find(value=>value.id===target?.dataset.bedId);
    finishDrag();
    ignorePick=true;
    setTimeout(()=>{ignorePick=false;},0);
    if (!row) return;
    if (!assignable188(row,source.row)) {
      message(row.visitId?'사용 중인 베드에는 배정할 수 없습니다.':'현재 이 베드에는 배정할 수 없습니다.',true);
      return;
    }
    void operate(row,'assign',source.row.id,source.revision);
  });
  window.addEventListener('pointercancel',finishDrag);
  window.addEventListener('blur',finishDrag);
  function finishDrag() {
    pointer=null;
    if (!drag) return;
    drag=null;
    shell.removeAttribute('data-dragging');
    paintBoard();
  }
  function selectQueue(row) {
    selected=selected?.id===row.id?null:row;
    if (selected) panels.add('beds');
    closeMenu();openPanels();paintBoard();
    shell.querySelector(`[data-queue-id="${CSS.escape(row.id)}"] .person`)?.focus();
  }
  let pendingForm=false;
  function requestForm(row,op){
    if(!canEdit()||privacy||pendingForm||!board?.beds.some(b=>b.id===row.id&&b.visitId===row.visitId))return;
    const req={type:'request',request:nonce(),at:Date.now(),account:me.id,bed:row.id,visit:row.visitId||'',op};
    const fallback=()=>message('FLOW에서 베드와 작성 중인 내용을 확인한 뒤 다시 선택하세요.',true);
    if(sidebar){
      if(!window.parent.refoumBedForm?.(window,req))fallback();
      return;
    }
    const open=root.querySelector('[data-open-flow]');
    if(!api.host||!open||open.disabled){fallback();return;}
    const build=window.__REFOUM_UNIFIED_CONTEXT__?.installedBuild||'';
    if(Number(build.split('.')[2])>=181&&window.chrome?.webview){
      pendingForm=true;
      let expiry;
      window.refoumFormAnswer181=(id,ok)=>{
        if(id!==req.request)return;
        clearTimeout(expiry);pendingForm=false;
        delete window.refoumFormAnswer181;
        if(!ok)fallback();
      };
      expiry=setTimeout(()=>window.refoumFormAnswer181?.(req.request,false),15500);
      native('quick-bed:'+JSON.stringify(req));
      return;
    }
    if(typeof BroadcastChannel!=='function'){fallback();return;}
    const channel=new BroadcastChannel('refoum-sage-forms-v1');
    pendingForm=true;
    const finish=opened=>{
      clearInterval(retry);channel.close();pendingForm=false;
      if(!opened)fallback();
    };
    const retry=setInterval(()=>{
      if(Date.now()-req.at>=8000||!shell.isConnected)return finish(false);
      channel.postMessage(req);
    },250);
    channel.onmessage=({data})=>{if(data?.type==='result'&&data.request===req.request)finish(data.opened);};
    open.click();
  }
  function openBed(id) {
    closeQueueMenu();
    if (activeBed===id) {closeMenu();return;}
    activeBed=id;
    for (const tile of map.children) tile.setAttribute('aria-expanded',String(tile.dataset.bedId===id));
    paintMenu();
    menu.querySelector('button')?.focus({preventScroll:true});
  }
  function closeMenu(restore=false) {
    const id=activeBed;
    activeBed=null;menu.hidden=true;shell.classList.remove("txOpen");
    if(id&&api.host)native('quick-layout');
    for (const tile of map.children) {
      tile.setAttribute('aria-expanded','false');
      if (restore&&tile.dataset.bedId===id) tile.focus();
    }
  }
  menu.id='quick-bed-menu';
  map.after(menu);
  function paintMenu() {
    const row=board?.beds.find(value=>value.id===activeBed);
    const tile=Array.from(map.children).find(node=>node.dataset.bedId===activeBed);
    if (!row||!tile||!panels.has('beds')) {closeMenu();return;}
    const head=el('header','bed-menu-head');
    head.append(el('strong','',row.label||row.number),tool('베드 메뉴 닫기','close',()=>closeMenu(true)));
    if(row.visitId){
      for(const [label,delta] of [['이전 베드',-1],['다음 베드',1]]){
        const next=button(delta<0?'‹':'›',()=>{
          const beds=board.beds.filter(x=>x.visitId),at=beds.findIndex(x=>x.id===row.id);
          const dest=beds[(at+delta+beds.length)%beds.length];
          Array.from(map.children).find(n=>n.dataset.bedId===dest?.id)?.click()
        },'txArrow');next.title=label;next.setAttribute('aria-label',label);
        next.disabled=board.beds.filter(x=>x.visitId).length<2;
        head.append(next);
      }
    }
    const close=head.querySelector('button');
    close.prepend(document.createTextNode('상세 접기 '));close.classList.add('sgFold');
    const content=el('div','bed-menu-body');
    if (row.visitId) {
      content.append(el('p','',name(row)+(privacy||!row.chart?'':' · '+row.chart)+(privacy||!row.body?'':' · '+row.body)));
      if (!privacy&&row.memo) content.append(el('small','',row.memo));
      const revision=board.revision,live=activeTimer(row),editable=!privacy&&canEdit();
      const title=el('strong','txHeading','치료 목록'),list=el('div','sgList txList');
      content.classList.add('txDetail');
      const control=(item,op,label,cls='')=>{
        const ctl=button(label,()=>{
          const extra={},target=row.label+' · '+name(row)+' · '+item.label;
          if(op==='undo-check'){
            const stamp=new Date(item.performedAt).toLocaleString('ko-KR');
            if(!window.confirm(target+'\n시행 완료  '+stamp+' · '+(item.performedBy||'')+'\n체크를 정정할까요?'))return;
          }
          if(op==='stop'||op==='end'||op==='undo-check'){
            const reason=window.prompt(target+'\n'+(op==='undo-check'?'시행 체크 정정':op==='end'?'예정 전 종료 · 중도 종료로 기록':'중지 · 중도 종료로 기록')+' 사유를 입력하세요. (200자 이내)');
            if(reason==null)return;
            if(!reason.trim()||reason.length>200)return message('사유를 200자 이내로 입력하세요.',true);
            extra.reason=reason;
          }
          if(op==='mode'){
            extra.mode=item.mode==='check'?'timer':'check';
            if(!window.confirm(target+'\n기록 방식을 '+(extra.mode==='timer'?'타이머':'시행 체크')+'로 바꿀까요?'))return;
          }
          void operate(row,op,item.id,revision,extra);
        },'row-call txOp '+cls);
        ctl.dataset.tx=op;
        ctl.title=item.label+' · '+(op==='undo-check'?'시행 기록 확인 및 정정':op==='mode'?'기록 방식 변경':label);
        ctl.setAttribute('aria-label',ctl.title);
        return ctl;
      };
      const next=editable&&!live&&window.RFWard188?.nextTimer(row.therapies,row.needsReview,row.away);
      const picks=row.therapies.filter(t=>t.mode!=='check'&&['ready','paused'].includes(t.status));
      if(editable&&!row.away&&picks.length>1&&window.RFWard188?.choose191)content.append(button('선택 시작',()=>{
        window.RFWard188.choose191(row.label+' · '+name(row),picks,ids=>{if(current188())void operate(row,'start-selected',null,revision,{selected191:ids})});
      },'row-call'));
      if(editable)for(const item of row.therapies.filter(t=>t.undoStart191&&Date.now()+clock-t.undoStart191<30000)){
       const btn=button(item.label+' 시작 정정',()=>{
        const reason=prompt(row.label+' · '+name(row)+' · '+item.label+' 시작을 되돌리는 사유');
        if(reason?.trim())void operate(row,'undo-start',item.id,revision,{reason,startedAt:item.undoStart191});
       },'row-call');content.append(btn);setTimeout(()=>btn.remove(),Math.max(0,item.undoStart191+30000-Date.now()-clock));
      }
      if(editable&&row.actions.undoAssignId){
        const undoId=row.actions.undoAssignId;
        const note=el('div','wardSuccess','✓ 배정 완료 · 치료 시작 전');
        note.append(button('배정 취소',()=>{
          if(window.confirm(row.label+' · '+name(row)+' · '+row.chart+'\n입실을 되돌리고 다시 대기 목록에 표시할까요?'))
            void operate(row,'undo-assign',null,revision,{undoId});
        },'wardUndo'));
        content.append(note);
      }
      if(next){
        const box=el('div','txTimer wardPlan'),ring=el('div','sgRing wardRing'),info=el('div','txInfo');
        ring.style.setProperty('--pct','0%');
        const value=el('time','',time(next.plannedSec*1000));value.dataset.long=String(value.textContent.length>5);
        ring.append(value,el('span','sgTreatment','시작 전'));
        info.append(el('strong','',next.label),control(next,'start','▶ 다음 치료 시작','wardStart'));
        box.append(ring,info);content.append(box);
      }
      if(live){
        const box=el('div','txTimer'),ring=el('div','sgRing'),caption=el('div','txInfo');
        ring.dataset.paused=String(live.status==='paused');
        const ms=live.status==='paused'?live.remainingMs:live.deadlineAt-Date.now()-clock;
        ring.style.setProperty('--pct',Math.max(0,Math.min(100,ms/(live.plannedSec*10)))+'%');
        ring.append(quickTime(live),el('span','sgTreatment','남은 시간'));
        caption.append(el('strong','',live.label),el('small','',Math.round(live.plannedSec/60)+'분 기준 · '+(live.status==='paused'?'일시정지':'치료 중')));
        box.append(ring,caption);content.append(box);
      }
      const ops=item=>{
        const bar=el('div','txOps');
        bar.append(item.status==='paused'?control(item,'start','▶ 재개'):control(item,'pause','Ⅱ 일시정지'),control(item,'stop','□ 중지'),control(item,'end','✓ 종료'));
        return bar;
      };
      if(live&&editable)content.append(ops(live));
      content.append(title,list);
      for (const item of row.therapies) {
        const line=el('div','menu-therapy txRow');
        const glyph=el('b','sgLetter',[...item.label][0]);glyph.dataset.initial=glyph.textContent;glyph.setAttribute('aria-hidden','true');
        const label=el('span','sgLabel',item.label);label.title=item.label;line.append(glyph,label);
        const status={ready:'시작 전',running:'진행 중',paused:'일시정지',completed:item.mode==='check'?'시행 완료':'종료',stopped:'중도 종료'}[item.status]||'치료 확인';
        if(editable&&item.mode==='check'&&(item.performedAt||item.status==='ready')){
          const done=!!item.performedAt;
          const c=control(item,done?'undo-check':'check',done?'☑  완료':'☐  대기','txCheck');
          c.setAttribute('aria-pressed',String(done));line.append(c);
        }else if(item===next){line.setAttribute('data-ward-next','');line.append(el('span','wardFlag','다음'))}
        else if(editable&&item.mode!=='check'&&item.status==='ready')line.append(control(item,'start','▶ 시작'));
        else if(item!==live&&['paused','running'].includes(item.status))line.append(quickTime(item));
        else line.append(el('small','',status));
        if(editable&&item.status==='ready'&&(item.mode!=='check'||item.plannedSec>0)){
          const opt=control(item,'mode','⋯');opt.title=item.mode==='check'?'타이머로 변경':'시행 체크로 변경';
          line.append(opt);
        }
        list.append(line);
        if(item!==live&&editable&&['running','paused'].includes(item.status))list.append(ops(item));
      }
      if(row.therapies.some(t=>t.mode==='check')&&editable)content.append(el('small','txNote','시행 후 대기를 누르세요. 완료를 누르면 기록을 확인할 수 있습니다.'));
      if (!privacy&&row.actions.acknowledge) content.append(button('치료 종료 확인',()=>void operate(row,'acknowledge',null,board.revision),'row-call'));
    } else if (!privacy&&row.actions.assign) {
      if(settings.source==='therapy'&&admission?.station()==='therapy'){
        const r=admission.rows().find(q=>q.bedId===row.id);
        const next=admission.rows().find(q=>!q.blocked&&!q.held&&!q.bedId&&['ready','back','cancelled'].includes(q.status));
        if(r){
          content.append(el('span','rf186rowstate',r.name+' · 사전 지정 · '+admission.label(r)));
          if(r.status==='moving')content.append(button('입실 확인',()=>admitOp(r),'row-call'));
          if(r.status==='sent')content.append(button('요청 취소',()=>admitOp(r),'row-call'));
          if(r.status==='back')content.append(button('지금 호출',()=>admitOp(r,row.id),'row-call'));
        }else if(next&&admission.beds().some(b=>b.id===row.id&&b.available)){
          content.append(button('다음 환자 호출 · '+next.name,()=>admitOp(next,row.id),'row-call'));
        }
      }
      content.append(button('대기 환자 배정',()=>{
        panels.add('queue');openPanels();closeMenu();
        message('입실 대기 환자를 선택한 뒤 배정할 베드를 누르세요.');
        $('.queue .person')?.focus();
      },'row-call'));
    } else if (!privacy&&row.actions.clean) {
      content.append(button('정리 완료',()=>void operate(row,'clean',null,board.revision),'row-call'));
    } else content.append(el('p','','현재 실행할 수 있는 작업이 없습니다.'));
    if(!privacy&&canEdit()&&row.visitId&&recovery188){
      const note=button('치료 메모',()=>recovery188.signalMemo({row,api,valid:current188,nonce,done:refresh,report:message}),'row-call');
      note.dataset.memo188='';content.append(note)
    }
    if(!privacy&&canEdit()&&(sidebar||api.host&&root.querySelector('[data-open-flow]'))&&(row.visitId||row.actions.assign)){
      const actions=el('div','sgBedButtons');
      const items=row.visitId?[['memo','메모'],['caution','주의'],['add','＋ 치료 추가'],['away','자리 비움·복귀'],...(me.role==='owner'?[['delete','입실 삭제']]:[]),['discharge','퇴실']]:[['admit','＋ 환자 등록']];
      for(const [op,label] of items){
        const ctl=button(op==='memo'&&recovery188?'메모 상세 ↗':label,()=>requestForm(row,op),'row-call');ctl.title='FLOW에서 '+label+' 화면 열기';ctl.dataset.form=op;
        actions.append(ctl);
      }
      content.append(actions);
    }
    const first=menu.hidden,focus=menu.contains(document.activeElement)?[...menu.querySelectorAll('button')].indexOf(document.activeElement):-1;
    menu.replaceChildren(head,content);
    shell.classList.toggle('txOpen',!!row.visitId);
    if(first&&row.visitId)requestAnimationFrame(()=>{
      if(activeBed!==row.id)return;
      shell.querySelector('.workspace').scrollTop=0;
      if(!sidebar)scrollTo(0,0)
    });
    menu.hidden=false;
    if(focus>=0)menu.querySelectorAll('button')[focus]?.focus({preventScroll:true});
    if(first&&api.host)native('quick-layout');
    positionMenu();
  }
  function canEdit() {
    return me.role==='owner'||me.permissions?.includes('edit');
  }
  function positionMenu() {
    if (menu.hidden||menu.parentElement===map.parentElement) return;
    const tile=Array.from(map.children).find(node=>node.dataset.bedId===activeBed);
    if (!tile) return;
    const rect=tile.getBoundingClientRect(), height=menu.offsetHeight;
    menu.style.left=Math.max(6,Math.min(rect.left,innerWidth-menu.offsetWidth-6))+'px';
    menu.style.top=Math.max(6,Math.min(rect.bottom+5,innerHeight-height-6))+'px';
  }
  addEventListener('resize',positionMenu);
  addEventListener('resize',()=>{
    if(queueMenu.hidden)return;
    const bounds=queueMenu.getBoundingClientRect();
    queueMenu.style.left=Math.max(6,Math.min(bounds.left,innerWidth-bounds.width-6))+'px';
    queueMenu.style.top=Math.max(6,Math.min(bounds.top,innerHeight-bounds.height-6))+'px';
  });
  addEventListener('scroll',positionMenu,true);
  document.addEventListener('click',event=>{
    if (!menu.hidden&&!menu.contains(event.target)&&!event.target.closest('.bed')&&!menu.parentElement?.contains(event.target)&&!shell.contains(event.target)&&!event.target.closest('.sgDialog')) closeMenu();
    if(!queueMenu.hidden&&!queueMenu.contains(event.target)&&!event.target.closest('.queue-more'))closeQueueMenu();
  });
  document.addEventListener('keydown',event=>{
    if(event.key==='Escape'&&!queueMenu.hidden){event.preventDefault();closeQueueMenu(true);return;}
    if (event.key==='Escape'&&drag) {event.preventDefault();finishDrag();return;}
    if (event.key==='Escape'&&!dialog.open&&activeBed) {event.preventDefault();closeMenu(true);}
  });
  async function operate(row,op,id,revision,extra={}) {
    if (actionBusy||privacy) return;
    if(op==='assign'){
      const patient=board.queues.find(q=>q.id===id&&q.assignable);
      if(!patient)return;
      selected=patient;
      window.RfCare180?.review(row.id);
      if(!window.confirm(patient.name+' · 차트 '+patient.chart+(patient.body?' · '+patient.body:'')+(patient.waitReason?'\n대기 사유 · '+patient.waitReason:'')+'\n'+(patient.plannedTreatmentLabel||'예정 치료 없음')+'\n'+row.label+'에 배정할까요?')){window.RfCare180?.review([]);return;}
    }
    const data={...extra,op,bedId:row.id,visitId:row.visitId,revision,requestId:nonce(),
      ...(op==='assign'?{queueId:id}:id?{sessionId:id}:{})};
    if(activeBed===row.id)for (const btn of menu.querySelectorAll('button')) btn.disabled=true;
    try {
      const result=recovery188?await recovery188.send({bed:row.id,queue:data.queueId,valid:current188,actor193:me.id,id193:data.requestId,
        post:()=>api.quickAction(data),check:()=>api.admission186('/api/clinical-receipt',data),
        read:()=>api.quickBoard(),slow:on=>{if(on)message(row.label+' · 저장 결과 확인 중')}}
      ):await api.quickAction(data);
      if(!id||op==='assign'){
        if(!id||selected?.id===id)selected=null;
        if(activeBed===row.id)closeMenu()
      }
      const same189=board?.revision===result.revision;adopt(result);if(same189&&!drag)paintBoard();if(activeBed===row.id)paintMenu();
      message(result.replayed||result.confirmed192?'이미 반영된 요청입니다. 최신 상태를 확인했습니다.':op==='assign'?'베드에 배정했습니다.':'베드 상태를 갱신했습니다.');
    } catch (error) {
      if(error.staleSession||!current188())return;
      if(activeBed===row.id&&!error.notSent)closeMenu();
      message(error.message||'업무를 완료하지 못했습니다.',true);
      if(!error.notSent)void refresh();
    }
  }

  function useDisplay(){
    if(settings.display==='previous'){delete shell.dataset.view;return}
    shell.dataset.view=settings.display;
    panels.clear();
    if(settings.display!=='tiny'){panels.add('queue');panels.add('beds')}
    detail=settings.display==='full';
    openPanels();
    if(api.host)native('quick-auto-fit');
  }
  const peek=()=>settings.display==='tiny'&&settings.peek==='on';
  let peeking=false,peekTimeout;
  shell.addEventListener('pointerenter',e=>{
    clearTimeout(peekTimeout);
    if(e.pointerType!=='mouse'||!peek()||panels.size)return;
    peekTimeout=setTimeout(()=>{if(!peek()||panels.size||dialog.open)return;
      peeking=true;panels.add('queue');panels.add('beds');openPanels()},260);
  });
  shell.addEventListener('pointerleave',()=>{
    clearTimeout(peekTimeout);
    peekTimeout=setTimeout(()=>{
      if(!peeking||dialog.open||actionBusy||callBusy||activeBed||selected||shell.matches(':focus-within')||shell.matches(':hover'))return;
      peeking=false;panels.clear();openPanels();
    },600);
  });
  shell.addEventListener('click',e=>{if(e.target.closest('[data-panel]'))peeking=false},true);
  useDisplay();
  applyAppearance(settings);drawPresets();openPanels();
  admissionWire();
  if(!sidebar&&admission&&['frontdesk','therapy'].includes(settings.source)){
    const log=document.createElement('button');
    log.type='button';log.className='row-call';log.textContent='호출 이력';
    log.onclick=()=>{if(!privacy)admission.history();else message('환자명 가림을 해제한 후 확인하세요.',true)};
    $('[data-area="queue"] .cardhead')?.append(log);
  }
  window.rfQuick180={shell,me,privacy,sidebar,api,field,refresh,live186:combined?channel:null,board:()=>board,stamp:()=>Date.now()+clock,openBed,name,openPanels,getPanels:()=>new Set(panels),source:()=>settings.source,canEdit};
  window.dispatchEvent(new CustomEvent('rfQuick180'));
  void refresh();
  if (api.host||api.preview) {
    window.refoumFix67QuickHeight=()=>Math.max(window.refoumFix67QuickSize?.().height||0,root.getBoundingClientRect().height,dialog.open?470:0);
    let frame;
    const observer=new ResizeObserver(()=>{cancelAnimationFrame(frame);frame=requestAnimationFrame(()=>{if(api.preview) window.parent.postMessage('quick-preview-resize',location.origin);else native('quick-content');});});
    observer.observe(root);
    addEventListener('pagehide',()=>{observer.disconnect();cancelAnimationFrame(frame);});
    addEventListener('pageshow',event=>{if(event.persisted)observer.observe(root);});
    native('chat-ready');
  }
  let last193=0;
  function resync193(){
    if(!current188()||api.preview||document.hidden)return;
    void refresh();
    void recheck191();
    void recovery188?.resume193?.(me.id,b=>api.admission186('/api/clinical-status193',b),message,current188);
  }
  addEventListener('online',resync193);
  document.addEventListener('visibilitychange',resync193);
  setTimeout(()=>{if(current188())void recovery188?.resume193?.(me.id,b=>api.admission186('/api/clinical-status193',b),message,current188)},2250);
  const tick=()=>{
    if(sidebar&&(!shell.isConnected||window.frameElement?.hidden))return;
    const localNow=Date.now();
    if(last193&&(localNow-last193>8000||localNow<last193))resync193();
    last193=localNow;
    const now=Date.now()+clock;
    if(!document.hidden&&board&&window.RFSpeed189)window.RFSpeed189.update(board.beds.filter(b=>b.needsReview).map(b=>({label:b.label+' · 치료 종료 확인',action:()=>openBed(b.id)})));
    updateSoonCount(now);
    if(field.previousCall&&Date.now()-field.previousCall.at>600000){field.previousCall=null;reuse.hidden=true;callBadge(false,true)}
    for (const tag of shell.querySelectorAll('time[data-until],time[data-since]')) {
      const text189=time(tag.dataset.until?tag.dataset.until-now:now-tag.dataset.since);if(tag.textContent!==text189)tag.textContent=text189;
      if(tag.dataset.limit){
        const fraction=(now-tag.dataset.since)/(tag.dataset.limit*60000);
        tag.dataset.delay=fraction>=1?'red':fraction>=.75?'amber':'grey';
      }
      if(tag.dataset.sec){
        const phase=window.RFSage?.phase(tag.dataset.until-now);
        if(phase&&tag.parentElement.dataset.phase!==phase)tag.parentElement.dataset.phase=phase;
        tag.dataset.long=String(tag.textContent.length>5);
        if(tag.parentElement.classList.contains('sgRing'))tag.parentElement.style.setProperty('--pct',Math.max(0,Math.min(100,(tag.dataset.until-now)/(tag.dataset.sec*10)))+'%');
      }
    }
  };
  if(sidebar)window.refoumFlowQuickActivated=()=>{tick();void refresh();};
  let ticker=setInterval(tick,1000),poll=setInterval(refresh,5000);
  addEventListener('pagehide',()=>{clearInterval(ticker);clearInterval(poll);ticker=poll=null;});
  addEventListener('pageshow',event=>{if(event.persisted&&poll===null){tick();void refresh();ticker=setInterval(tick,1000);poll=setInterval(refresh,5000);}});
}
