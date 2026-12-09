import {attachChat} from './dock.js';
import {sortedMenuBeds} from './bed-order.js';
import {nonce, stations} from './transport.js';

const labels = stations;
const icons = {
  gear:'<circle cx="12" cy="12" r="4"/><path d="M12 3v3m0 12v3M3 12h3m12 0h3M6 6l2 2m8 8 2 2M6 18l2-2m8-8 2-2"/>',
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
  const key = 'refoum-fix67-quick-green-v1:' + me.id;
  const storage = localStorage;
  const fallback = api.presets();
  const saved = (()=>{try{return JSON.parse(storage.getItem(key));}catch{return null;}})();
  const rows = Array.isArray(saved?.presets) ? saved.presets : fallback.custom;
  return {
    save(value) {storage.setItem(key,JSON.stringify(value));},
    current: {
      presets:rows.filter(row=>row && typeof row.template==='string').map(row=>({
        id: row.id || nonce(), label: String(row.label || [...row.template.replace('{name}','').trim()].slice(0,12).join('') || '빠른 호출'),
        template: row.template, targetStation:allowed(routes.targets,row.targetStation)
      })),
      source:allowed(routes.sources,saved?.source) || allowed(routes.sources,api.station) || routes.sources[0],
      target:allowed(routes.targets,saved?.target) || allowed(routes.targets,fallback.primary.targetStation) || routes.targets[0],
      style:['soft','outline','solid'].includes(saved?.style) ? saved.style : 'soft',
      font:['small','standard','large'].includes(saved?.font) ? saved.font : 'standard',
      density:saved?.density==='tight' ? 'tight' : 'standard',
      bedView:saved?.bedView==='detail' ? 'detail' : 'simple'
    }
  };
}

export async function mountQuick(root, api, me, params) {
  const routes = await api.quickRoutes();
  if (!routes.sources.length || !routes.targets.length) throw Error('사용 가능한 호출 경로가 없습니다.');
  const preferences = getPreferences(api,me,routes);
  let settings = preferences.current;
  let detail = settings.bedView === 'detail';
  let board, clock=0, drag, pointer, ignorePick=false, selected, activeBed, pendingCall;
  let callBusy=false, actionBusy=false, refreshing, refreshAgain=false;
  const panels = new Set(params.get('mode')==='all'?['queue','beds']:params.get('mode')==='beds'?['beds']:params.get('mode')==='wait'?['queue']:[]);
  const privacy = Boolean(api.host?.privacy || params.get('privacy')==='1');
  const name = row => privacy ? '개인정보 가림' : row.name;
  const shell = el('section','quick-green');
  shell.innerHTML = `
    <header class="titlebar"><span class="identity"><img class="brand-mark" alt="" src="/brand-static/symbol.svg">간편업무</span><div class="title-tools"></div></header>
    <div class="workbar">
      <form class="query"><label class="input-frame"><i class="search-icon" aria-hidden="true"></i><input aria-label="환자명 또는 차트번호" placeholder="환자명 또는 차트번호" autocomplete="off" maxlength="40"></label><button class="call" type="submit">호출</button></form>
      <div class="presets"><strong>빠른 호출</strong><div class="preset-items"></div></div>
      <div class="candidates" hidden></div>
    </div>
    <nav class="panel-actions" aria-label="현황 보기">
      <button class="tab" type="button" data-panel="queue" aria-expanded="false">대기 <span class="count">–</span> <span aria-hidden="true" class="chevron">▾</span></button>
      <button class="tab" type="button" data-panel="beds" aria-expanded="false">베드 <span class="count">–</span> <span aria-hidden="true" class="chevron">▾</span></button>
    </nav>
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
  const field = $('.query input'), mainCall = $('.call'), feedback = $('.feedback');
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
    if(privacy||!row.cancellable||!canEdit()||actionBusy||callBusy||dialog.open)return;
    closeMenu();closeQueueMenu();queueMenuRow=row.id;
    const revision=board.revision;
    const head=el('header','bed-menu-head');head.append(el('strong','',name(row)),tool('대기 메뉴 닫기','close',()=>closeQueueMenu(true)));
    const content=el('div','bed-menu-body');
    content.append(button('대기 등록 취소',()=>{closeQueueMenu();openCancelQueue(row,revision);},'row-call'));
    queueMenu.replaceChildren(head,content);queueMenu.hidden=false;
    const rect=anchor.getBoundingClientRect();
    queueMenu.style.left=Math.max(6,Math.min(x??rect.left,innerWidth-queueMenu.offsetWidth-6))+'px';
    queueMenu.style.top=Math.max(6,Math.min(y??rect.bottom,innerHeight-queueMenu.offsetHeight-6))+'px';
    content.querySelector('button')?.focus();
  }
  const toolbar = $('.title-tools');
  const docking=attachChat(root,shell,api,me);
  const chat = tool('직원채팅','chat',()=>docking.show());
  chat.hidden = me.role!=='owner' && Array.isArray(me.permissions) && !me.permissions.includes('message');
  toolbar.append(chat,tool('환경설정','gear',()=>openSettings('screen')));
  if (api.host) {
    const flow = button('FLOW 전체 화면 ↗',()=>{window.refoumFix67FlowOpening(true);native('quick-open-flow');},'open-flow');
    flow.dataset.openFlow='';
    window.refoumFix67FlowOpening = opening=>{
      flow.disabled=opening;
      flow.textContent=opening?'FLOW 연결 중…':'FLOW 전체 화면 ↗';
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

  function message(text,error=false) {
    feedback.textContent = text;
    feedback.toggleAttribute('data-error',error);
  }
  function applyAppearance(value) {
    shell.dataset.style = value.style;
    shell.dataset.font = value.font;
    shell.dataset.density = value.density;
  }
  function drawPresets() {
    $('.preset-items').replaceChildren(...settings.presets.map(row=>button(row.label,()=>void send(row),'preset')));
    $('.presets').querySelector('.icon-btn')?.remove();
    $('.presets').append(tool('빠른 호출 설정','edit',()=>openSettings('presets')));
    $('.statusbar [data-source]').textContent = labels[settings.source];
    drawCallState();
  }
  function drawCallState() {
    for (const btn of [mainCall,...shell.querySelectorAll('.preset-items button')]) btn.disabled=callBusy||!field.value.trim();
    field.readOnly = callBusy;
  }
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
      const intent=JSON.stringify([query,preset.template,preset.targetStation,source]);
      if(pendingCall && pendingCall.intent!==intent) throw Error('이전 호출 결과를 확인하려면 같은 이름과 문구로 다시 호출하세요.');
      const matches=pendingCall ? [pendingCall.person] : exact ? [exact] : await api.match(query);
      if (matches.length>1) {
        candidates.replaceChildren(...matches.map(person=>{
          const choice=button(name(person)+(privacy?'':' · '+(person.chart||'차트 미등록')),()=>{
            candidates.hidden=true;
            void send(row,person);
          },'row-call');
          choice.disabled=privacy||!person.chart;
          return choice;
        }));
        candidates.hidden=false;
        message('호출할 환자를 선택하세요.');
        return;
      }
      const person=matches[0] || {name:query,unresolved:true};
      const key=JSON.stringify([person.name,person.id,person.queue,preset.template,preset.targetStation,source]);
      if (pendingCall && pendingCall.key!==key) throw Error('이전 호출 결과를 확인하려면 같은 환자와 문구로 다시 호출하세요.');
      pendingCall ||= {key,id:nonce(),intent,person};
      const response=await api.quickCall(person,preset,source,pendingCall.id);
      if (!response.ok) throw Error('호출 결과를 확인하지 못했습니다.');
      pendingCall=null;
      field.value='';
      field.dispatchEvent(new Event('input'));
      message(api.preview?'교육용 호출 확인 · 발송 없음':response.delivered?'호출을 보냈습니다.':'호출을 저장했습니다. 수신 PC 연결을 확인하세요.');
      void refresh();
    } catch (error) {
      if (error.status>=400 && error.status<500 && ![408,429].includes(error.status)) pendingCall=null;
      message(error.message||'호출을 완료하지 못했습니다.',true);
    } finally {
      callBusy=false;drawCallState();
    }
  }

  const dialog = el('dialog','dialog');
  dialog.setAttribute('aria-labelledby','quick-settings-title');
  shell.append(dialog);
  function openCancelQueue(row,revision){
    if(dialog.open||privacy||!canEdit()||!row.cancellable||actionBusy||callBusy)return;
    const current=board?.queues.find(q=>q.id===row.id&&q.status==='waiting'&&q.cancellable);
    if(!current||board.revision!==revision){message('대기 현황이 변경되었습니다. 다시 선택하세요.',true);void refresh();return;}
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
      event.preventDefault();if(sending||actionBusy||callBusy||privacy||!canEdit())return;
      if(!reason.value.trim()){hint.textContent='취소 사유를 입력하세요.';return;}
      if(board.revision!==revision){hint.textContent='다른 직원이 현황을 변경했습니다. 닫고 다시 선택하세요.';save.disabled=true;return;}
      sending=true;actionBusy=true;for(const b of dialog.querySelectorAll('button'))b.disabled=true;reason.readOnly=true;
      try{
        const result=await api.quickAction({op:'cancel-queue',queueId:row.id,reason:reason.value.trim(),revision,requestId:nonce()});
        if(selected?.id===row.id)selected=null;adopt(result);paintBoard();dialog.close();message('대기 등록을 취소했습니다.');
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
          const target=select([['','기본 수신자 사용'],...routes.targets.map(id=>[id,labels[id]])],row.targetStation);
          target.addEventListener('change',()=>{row.targetStation=target.value;});
          const rowHead=el('div','preset-edit-head');
          rowHead.append(el('strong','','빠른 호출 '+(index+1)),button('삭제',()=>{draft.presets.splice(index,1);paint();},'row-call'));
          item.append(rowHead,control('버튼 제목',label),control('발송 문구',template),control('수신 대상',target),preview);
          list.append(item);
        }
        const add = button('빠른 호출 추가',()=>{draft.presets.push({id:nonce(),label:'',template:'',targetStation:''});paint();},'row-call');
        add.disabled=draft.presets.length>=20;
        body.append(list,add);
      } else if (tab==='screen') {
        const controls=el('div','appearance-controls');
        controls.append(
          bind('버튼 스타일',[['soft','부드러운 민트'],['outline','테두리'],['solid','진한 청록']],'style',preview),
          bind('글자 크기',[['small','작게'],['standard','기본'],['large','크게']],'font',preview),
          bind('화면 밀도',[['standard','기본'],['tight','촘촘하게']],'density',preview),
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
        body.append(bind('기본 발신자',routes.sources.map(id=>[id,labels[id]]),'source'),
          bind('기본 수신자',routes.targets.map(id=>[id,labels[id]]),'target'),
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
      settings=draft;detail=settings.bedView==='detail';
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
    if (board && board.revision>data.revision) return;
    const changed=!board||board.revision!==data.revision;
    board=data;clock=data.serverAt-Date.now();
    $('.connection').dataset.up='true';
    $('.connection').textContent=api.preview?'교육 모드':'서버 연결';
    if (changed && !drag) paintBoard();
  }
  async function refresh() {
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
    return row.needsReview?'review':row.visitId?'active':row.readiness==='ready'?'empty':'blocked';
  }
  function paintBoard() {
    if (!board) return;
    closeQueueMenu();
    const waiting=board.queues.filter(row=>row.status==='waiting');
    if (selected && !waiting.some(row=>row.id===selected.id&&row.assignable)) selected=null;
    $('.tab[data-panel="queue"] .count').textContent=waiting.length;
    $('.tab[data-panel="beds"] .count').textContent=board.beds.filter(row=>row.visitId).length+'/'+board.beds.length;
    for (const btn of shell.querySelectorAll('.segment button')) btn.setAttribute('aria-pressed',String(detail===(btn.dataset.density==='detail')));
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
      pick.append(el('strong','',name(row)),el('small','',privacy?'':(row.chart||'차트 미등록')+(row.plannedTreatmentLabel?' · '+row.plannedTreatmentLabel:'')));
      pick.setAttribute('aria-pressed',String(selected?.id===row.id));
      const timer=el('time','wait',time(Date.now()+clock-row.createdAt));timer.dataset.since=row.createdAt;
      const rowCall=button('호출',()=>{
        if (callBusy) return;
        field.value=row.chart||row.name;field.dispatchEvent(new Event('input'));
        void send(null,{id:row.id,name:row.name,chart:row.chart,queue:true});
      },'row-call');
      rowCall.disabled=privacy||Boolean(row.away);
      li.append(pick,timer,rowCall);
      if(!privacy&&row.cancellable&&canEdit()){
        pick.setAttribute('aria-description','마우스 오른쪽 버튼 또는 Shift+F10으로 대기 메뉴 열기');
        li.addEventListener('contextmenu',event=>{event.preventDefault();openQueueMenu(row,pick,event.clientX,event.clientY);});
        li.addEventListener('keydown',event=>{if(event.key==='ContextMenu'||(event.key==='F10'&&event.shiftKey)){event.preventDefault();openQueueMenu(row,pick);}});
      }
      li.addEventListener('pointerdown',event=>{
        if (!row.assignable||privacy||actionBusy||event.button!==0||event.target.closest('.row-call')) return;
        pointer={id:event.pointerId,x:event.clientX,y:event.clientY,row,revision:board.revision};
      });
      return li;
    }));
    if (!waiting.length) $('.queue').append(el('li','empty-list','대기 환자가 없습니다.'));
    const counts=[['치료 중','active','#27926d'],['종료 확인','review','#b1782c'],['사용 가능','empty','#81978a']];
    $('.legend').replaceChildren(...counts.map(([title,state,color])=>{
      const item=el('span','',title+' '+board.beds.filter(row=>bedState(row)===state).length);item.style.setProperty('--dot',color);return item;
    }));
    // Numbered menu order only. FLOW main-board coordinates are not modified.
    map.style.setProperty('--bed-columns',2);
    map.replaceChildren(...sortedMenuBeds(board.beds).map(row=>{
      const tile=button('',()=>{
        if (selected && !row.visitId) {
          if (row.actions.assign) void operate(row,'assign',selected.id,board.revision);
          else message('현재 이 베드에는 배정할 수 없습니다.',true);
          return;
        }
        openBed(row.id);
      },'bed');
      tile.dataset.bedId=row.id;tile.dataset.state=bedState(row);
      tile.toggleAttribute('data-free',Boolean(row.free));
      tile.setAttribute('aria-expanded',String(activeBed===row.id));
      tile.setAttribute('aria-controls','quick-bed-menu');
      const identifier=el('span','number',row.station==='manual'?(row.label||('도수'+row.number)):row.number);
      identifier.title=row.label || String(row.number);
      const info=el('span','detail');
      if (!row.visitId) {
        const image=icon('bed');image.classList.add('bed-icon');
        info.append(image);tile.setAttribute('aria-label',identifier.title+(row.actions.assign?' · 배정 가능':''));
      } else {
        const patient=el('strong','',name(row));patient.title=name(row);
        const patientLine=el('span','bed-patient');
        if (detail&&!privacy&&row.chart) patientLine.append(el('small','bed-chart',row.chart));
        patientLine.append(patient);
        if (detail&&!privacy&&row.body) {const part=el('small','bed-part',row.body);part.title=row.body;patientLine.append(part);}
        info.append(patientLine);
        const therapy=el('small','bed-therapy',row.needsReview?'종료 확인':row.therapies.map(item=>[...item.label][0]).join(' · '));
        therapy.title=row.therapies.map(item=>item.label).join(' · ');
        info.append(therapy);
        if (detail) {
          const live=row.therapies.find(item=>item.status==='running'&&item.deadlineAt);
          if (live) info.append(timer(live));
        }
      }
      tile.append(identifier,info);
      return tile;
    }));
    markTargets();
    if (activeBed && !actionBusy) paintMenu();
  }
  function timer(item) {
    const tag=el('time','',time(item.deadlineAt-Date.now()-clock));tag.dataset.until=item.deadlineAt;return tag;
  }
  function markTargets() {
    for (const tile of map.children) {
      const row=board?.beds.find(value=>value.id===tile.dataset.bedId);
      tile.toggleAttribute('data-drop',Boolean((drag||selected)&&row?.actions.assign));
    }
    $('.bed-hint').hidden=!(drag||selected);
    $('.bed-hint').textContent='배정할 베드를 선택하세요.';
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
    if (!row.actions.assign) {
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
  function openBed(id) {
    closeQueueMenu();
    if (activeBed===id) {closeMenu();return;}
    activeBed=id;
    for (const tile of map.children) tile.setAttribute('aria-expanded',String(tile.dataset.bedId===id));
    paintMenu();
    menu.querySelector('button')?.focus();
  }
  function closeMenu(restore=false) {
    const id=activeBed;
    activeBed=null;menu.hidden=true;
    for (const tile of map.children) {
      tile.setAttribute('aria-expanded','false');
      if (restore&&tile.dataset.bedId===id) tile.focus();
    }
  }
  menu.id='quick-bed-menu';
  function paintMenu() {
    const row=board?.beds.find(value=>value.id===activeBed);
    const tile=Array.from(map.children).find(node=>node.dataset.bedId===activeBed);
    if (!row||!tile||!panels.has('beds')) {closeMenu();return;}
    const head=el('header','bed-menu-head');
    head.append(el('strong','',row.label||row.number),tool('베드 메뉴 닫기','close',()=>closeMenu(true)));
    const content=el('div','bed-menu-body');
    if (row.visitId) {
      content.append(el('p','',name(row)+(privacy||!row.chart?'':' · '+row.chart)+(privacy||!row.body?'':' · '+row.body)));
      if (!privacy&&row.memo) content.append(el('small','',row.memo));
      for (const item of row.therapies) {
        const line=el('div','menu-therapy');
        const status={ready:'시작 전',running:'진행 중',paused:'일시정지',completed:'종료',stopped:'중도 종료'}[item.status] || '치료 확인';
        line.append(el('span','',item.label+' · '+status));
        if (item.deadlineAt&&item.status==='running') line.append(timer(item));
        if (!privacy&&canEdit()&&item.mode!=='check'&&['ready','paused','running'].includes(item.status)) {
          const action=item.status==='running'?'pause':'start';
          line.append(button(item.status==='paused'?'재개':action==='pause'?'일시정지':'시작',()=>void operate(row,action,item.id,board.revision),'row-call'));
        }
        content.append(line);
      }
      if (!privacy&&row.actions.acknowledge) content.append(button('치료 종료 확인',()=>void operate(row,'acknowledge',null,board.revision),'row-call'));
    } else if (!privacy&&row.actions.assign) {
      content.append(button('대기 환자 배정',()=>{
        panels.add('queue');openPanels();closeMenu();
        message('입실 대기 환자를 선택한 뒤 배정할 베드를 누르세요.');
        $('.queue .person')?.focus();
      },'row-call'));
    } else if (!privacy&&row.actions.clean) {
      content.append(button('정리 완료',()=>void operate(row,'clean',null,board.revision),'row-call'));
    } else content.append(el('p','','현재 실행할 수 있는 작업이 없습니다.'));
    menu.replaceChildren(head,content);
    menu.hidden=false;
    positionMenu();
  }
  function canEdit() {
    return me.role==='owner'||me.permissions?.includes('edit');
  }
  function positionMenu() {
    if (menu.hidden) return;
    const tile=Array.from(map.children).find(node=>node.dataset.bedId===activeBed);
    if (!tile) return;
    const rect=tile.getBoundingClientRect(), height=menu.offsetHeight;
    menu.style.left=Math.max(6,Math.min(rect.left,innerWidth-menu.offsetWidth-6))+'px';
    menu.style.top=Math.max(6,Math.min(rect.bottom+5,innerHeight-height-6))+'px';
  }
  addEventListener('resize',positionMenu);
  addEventListener('resize',()=>closeQueueMenu());
  addEventListener('scroll',positionMenu,true);
  document.addEventListener('click',event=>{
    if (!menu.hidden&&!menu.contains(event.target)&&!event.target.closest('.bed')) closeMenu();
    if(!queueMenu.hidden&&!queueMenu.contains(event.target))closeQueueMenu();
  });
  document.addEventListener('keydown',event=>{
    if(event.key==='Escape'&&!queueMenu.hidden){event.preventDefault();closeQueueMenu(true);return;}
    if (event.key==='Escape'&&drag) {event.preventDefault();finishDrag();return;}
    if (event.key==='Escape'&&!dialog.open&&activeBed) {event.preventDefault();closeMenu(true);}
  });
  async function operate(row,op,id,revision) {
    if (actionBusy||privacy) return;
    actionBusy=true;
    for (const btn of menu.querySelectorAll('button')) btn.disabled=true;
    try {
      const result=await api.quickAction({op,bedId:row.id,visitId:row.visitId,revision,requestId:nonce(),
        ...(op==='assign'?{queueId:id}:id?{sessionId:id}:{})});
      selected=null;closeMenu();adopt(result);paintBoard();
      message(op==='assign'?'베드에 배정했습니다.':'베드 상태를 갱신했습니다.');
    } catch (error) {
      closeMenu();
      message(error.message||'업무를 완료하지 못했습니다.',true);
      void refresh();
    } finally {actionBusy=false;}
  }

  applyAppearance(settings);drawPresets();openPanels();
  void refresh();
  if (api.host||api.preview) {
    window.refoumFix67QuickHeight=()=>Math.max(window.refoumFix67QuickSize?.().height||root.getBoundingClientRect().height,dialog.open?470:0);
    let frame;
    const observer=new ResizeObserver(()=>{cancelAnimationFrame(frame);frame=requestAnimationFrame(()=>{if(api.preview) window.parent.postMessage('quick-preview-resize',location.origin);else native('quick-content');});});
    observer.observe(root);
    addEventListener('pagehide',()=>{observer.disconnect();cancelAnimationFrame(frame);},{once:true});
    native('chat-ready');
  }
  const ticker=setInterval(()=>{
    const now=Date.now()+clock;
    for (const tag of shell.querySelectorAll('time[data-until],time[data-since]')) {
      tag.textContent=time(tag.dataset.until?tag.dataset.until-now:now-tag.dataset.since);
    }
  },1000);
  const poll=setInterval(refresh,5000);
  addEventListener('pagehide',()=>{clearInterval(ticker);clearInterval(poll);},{once:true});
}
