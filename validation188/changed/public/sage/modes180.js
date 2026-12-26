/* FLOW workspace. Clinical actions stay in the authenticated controllers.
 * Only UI preferences go into localStorage; drafts never cross employee sessions. */
(()=>{
 'use strict';
 const $=(s,p=document)=>p.querySelector(s), all=(s,p=document)=>[...p.querySelectorAll(s)];
 const html=document.documentElement, params=new URLSearchParams(location.search);
 const make=(tag,cls='',text='')=>{const e=document.createElement(tag);e.className=cls;e.textContent=text;return e};
 const btn=(text,act,cls='',label='')=>{const b=make('button',cls,text);b.type='button';b.onclick=act;if(label){b.title=label;b.setAttribute('aria-label',label)}return b};
 const send=name=>window.chrome?.webview?.postMessage('r180:'+name);
 const host=()=>window.__REFOUM_UNIFIED_CONTEXT__, native=()=>!!host()?.modes180&&self===top;
 const fire=(name,data)=>document.dispatchEvent(new CustomEvent('rf180:'+name,{detail:{id,quick:!!quick,...data}}));
 const modes=['flow','signal','mini'],names=['FLOW','SIGNAL','미니'];
 const standalone=params.get('rf180')==='frame'&&top!==self;
 const parentModes=()=>{try{if(standalone&&parent.RFModes180?.user()===id)return parent.RFModes180}catch{}};
 let id='',flow,quick,chatOnly=false,key='',settings,mode='flow',frame,mini,clock,requested,lock,timeKey=0,channel,lastUse=Date.now(),announced=false,lastActivity=0,scopeToken='';
 let timerPopup,chatPopup,activeSheet,autoState='';
 // Only the installed 184+ host requests edge handling. In particular a
 // web-only update must not put hit targets on older Windows clients.
 if(native()&&window.chrome?.webview){
  let expandedByWindow=false,previouslyFolded=false;
  const bus=window.chrome.webview;
  function setFrame184(full){
   if(!html.hasAttribute('data-edge184')){
    html.dataset.edge184='yes';
    // WebView2 consumes WM_NCHITTEST on its own HWND. Forward just the
    // outer five pixels, and leave all underlying controls usable on maximize.
    const edges=make('div','rfEdges184');
    edges.setAttribute('aria-hidden','true');
    for(const edge of ['n','s','e','w','ne','nw','se','sw']){
     const handle=make('i',edge);
     handle.style.cursor=edge+'-resize';
     edges.append(handle)
    }
    edges.addEventListener('pointerdown',e=>{
     if(e.button!==0||html.hasAttribute('data-win-max184'))return;
     e.preventDefault();e.stopPropagation();
     bus.postMessage(host().chatHost?'r180:resize184':'rf181:resize184')
    });
    document.body.append(edges);
    // Keep the content scrollbar discoverable to wheel, keyboard and
    // pointer users without drawing a permanent strip next to the frame.
    let fade;
    function reveal(){
     html.setAttribute('data-scroll184','');
     clearTimeout(fade);
     fade=setTimeout(()=>html.removeAttribute('data-scroll184'),1150)
    }
    document.addEventListener('scroll',reveal,{capture:true,passive:true});
    document.addEventListener('pointermove',e=>{if(e.clientX>=innerWidth-32)reveal()},{passive:true})
   }
   html.toggleAttribute('data-win-max184',full);
   for(const b of all('.rf-max182,.rf-mini-max184')){
    b.hidden=false;
    b.textContent=full?'❐':'□';
    b.title=full?'이전 크기로 복원':'최대화';
    b.setAttribute('aria-label',b.title)
   }
   if(mode==='mini'&&quick&&mini){
    if(full&&!html.dataset.m180Expanded){
     previouslyFolded=$('[data-panel=beds]',quick.shell)?.getAttribute('aria-expanded')==='false';
     expandedByWindow=true;expand('beds')
    }else if(!full&&expandedByWindow&&html.dataset.m180Expanded==='beds'){
     expand('');
     if(previouslyFolded)toggleArea('beds',false)
    }
    ask182(true)
   }
   if(!full)expandedByWindow=false
  }
  bus.addEventListener('message',e=>{
   if(e.data==='rf184:max'||e.data==='rf184:normal')setFrame184(e.data==='rf184:max')
  })
 }
 const shortcuts=['빠른 검색','환자 호출 입력','입실 대기','치료 타이머','화면 가리기','즐겨찾는 호출 문구','마지막 베드 보기'];
 const defaults=['Ctrl+Space','Alt+C','Alt+W','Alt+T','Alt+L','Alt+P','Alt+B'];
 const normal=()=>({last:'flow',width:392,idle:0,keys:[...defaults],profile:'',panels:'keep',bedFirst:false,pinned:[],limit:0,keyboard:true,rememberBed:false,lastBed:''});
 const clamp=(v,min,max,fallback)=>Number.isFinite(v)?Math.max(min,Math.min(max,v)):fallback;
 function get(){
  const s=normal();let raw;
  try{raw=JSON.parse(localStorage.getItem(key))}catch{}
  if(!raw||typeof raw!=='object')return s;
  if(modes.includes(raw.last))s.last=raw.last;
  if(['therapy','frontdesk','admin'].includes(raw.profile))s.profile=raw.profile;
  if(['beds','queue','both','keep'].includes(raw.panels))s.panels=raw.panels;
  s.width=clamp(raw.width,340,540,392);s.idle=[3,5,10,15,30].includes(raw.idle)?raw.idle:0;
  s.bedFirst=raw.bedFirst===true;s.keyboard=raw.keyboard!==false;
  s.rememberBed=raw.rememberBed===true;
  if(s.rememberBed&&typeof raw.lastBed==='string'&&raw.lastBed.length<=96)s.lastBed=raw.lastBed;
  if(Array.isArray(raw.keys))s.keys=s.keys.map((v,i)=>/^(Ctrl|Alt)\+(?:Shift\+)?(?:[A-Z0-9]|Space)$/.test(raw.keys[i])?raw.keys[i]:v);
  if(Array.isArray(raw.pinned))s.pinned=raw.pinned.filter(v=>typeof v==='string'&&v.length<96).slice(0,50);
  if([2,3].includes(raw.limit))s.limit=raw.limit;
  return s;
 }
 function save(changes){
  if(!key)return;
  settings=Object.assign(get(),changes);
  try{localStorage.setItem(key,JSON.stringify(settings))}catch{say('이 브라우저가 설정 저장을 허용하지 않습니다.')}
  paint();
 }
 function say(text){
  const note=$('.m180Toast')||make('div','m180Toast');
  if(!note.isConnected){note.setAttribute('role','status');document.body.append(note)}
  note.textContent=text;clearTimeout(note.dismiss);note.dismiss=setTimeout(()=>note.remove(),3200)
 }
 function sheet(title){
  if(activeSheet?.open)activeSheet.close();
  all('.m180Sheet:not([open])').forEach(d=>d.remove());
  const d=make('dialog','m180Sheet'),head=make('header'),panel=make('div','m180Content');
  head.append(make('h2','',title),btn('×',()=>d.close(),'m180X','닫기'));
  d.setAttribute('aria-label',title);d.append(head,panel);document.body.append(d);activeSheet=d;
  d.onclose=()=>{d.remove();if(activeSheet===d)activeSheet=null;miniSize()};
  d.addEventListener('click',e=>{if(e.target!==d)return;const r=d.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)d.close()});
  d.onkeydown=e=>{if(e.key==='Escape'&&!e.isComposing){e.preventDefault();e.stopPropagation();d.close()}};
  d.showModal();miniSize();
  return {d,panel,head}
 }
 function mount(next){
  if(next===id&&announced)return;
  if(activeSheet?.open)activeSheet.close();frame?.remove();frame=null;channel?.close();channel=null;
  if(id&&id!==next){for(const win of [timerPopup,chatPopup])try{win?.close()}catch{} timerPopup=chatPopup=null}
  transfer=null;returnToken='';outgoing=null;scopeToken='';
  id=next;announced=false;key=id?'refoum-modes-v180:'+id:'';settings=key?get():normal();lastUse=Date.now();
  $('.m180Bar')?.remove();clearInterval(clock);clearInterval(timeKey);
  if(!id){fire('logout');cover(false);delete html.dataset.m180Frame;return}
  try{
   channel=new BroadcastChannel('refoum-desktop180:'+id);
   channel.onmessage=e=>{
    const data=e.data;
    if(!data||!id)return;
    if(data.type==='cover')cover(!!data.on);
    if(data.type==='active')lastUse=Date.now();
    if(data.type==='chat'&&chatOnly)acceptDraft(data);
    if(data.type==='return'&&!chatOnly&&data.target===scopeToken)acceptDraft(data);
    if(data.type==='request'&&chatOnly&&native())draftTo('return',data.token);
    if(data.type==='ready'&&transfer&&Date.now()-transfer.when<7000){draftTo('chat',data.token);transfer=null}
   };
  }catch{}
  scopeToken=String(Date.now())+'-'+Math.random().toString(36).slice(2);
  timeKey=setInterval(()=>{
   if(settings.idle&&!lock&&Date.now()-lastUse>settings.idle*60000&&!document.hidden&&document.hasFocus())lockAll(true);
  },5000);
  announced=true;fire('ready');paint()
 }
 function chatField(){
  if(flow)return $('[data-chat-form="chat"] textarea');
  const panel=$('.chat-inner'),first=panel&&$('[role=tab]',panel);
  if(!panel||first?.getAttribute('aria-selected')!=='true')return;
  return $('.inline-form textarea',panel)
 }
 let transfer=null,returnToken='',outgoing=null;
 function draftTo(type,target){
  const field=chatField();
  if(lock||!target||!channel)return;
  if(type==='return'&&!field)return;
  const text=field?.value||'';
  if(text.length>500)return;
  if(type==='chat')outgoing={field,text,target};
  channel.postMessage({type,target,token:scopeToken,text});
 }
 function acceptDraft(data){
  if(data.target!==scopeToken||lock||typeof data.text!=='string'||data.text.length>500)return;
  const field=chatField();
  if(data.type==='chat'){
   if(field?.value&&field.value!==data.text)return;
   returnToken=data.token;
  }else{
   if(!outgoing||data.token!==outgoing.target)return;
   if(field?.value&&(field!==outgoing.field||field.value!==outgoing.text))return;
   outgoing=null;
   if(!field&&data.text){if(flow&&flow.chat)flow.open('chat');else if(quick&&!$('.chat-inner'))$('.signalChat:not([hidden])')?.click()}
  }
  const fill=()=>{
   if(!id||lock||scopeToken!==data.target)return;
   const f=chatField();if(!f||f.disabled||(f!==field&&f.value))return;
   f.value=data.text;f.dispatchEvent(new Event('input',{bubbles:true}));
  };
  if(field)fill();else setTimeout(fill,350);
 }
 function user(){return id}
 function bindFlow(ctx){
  if(self!==top)return;
  const prev=flow;flow=ctx;
  const changed=prev?.id!==ctx.id||prev?.ctx!==ctx.ctx;
  if(!ctx.id||!ctx.secure){
   if(id)mount('');return
  }
  if(ctx.away()&&prev)return;
  if(changed){if(id)mount('');mode='flow';mount(ctx.id)}
  if(!ctx.active())return;
  if(prev&&prev.quick!==ctx.quick&&frame){frame.remove();frame=null;mode='flow';html.removeAttribute('data-m180-frame')}
  if(!$('.m180Bar')){
   const line=$('#workStatusSurface .work-status-line');if(!line)return;
   const bar=modeBar(false);line.insertBefore(bar,line.firstElementChild);paint();window.RFStandard181?.schedule()
  }
  if(changed&&ctx.quick&&!native()&&settings.last!=='flow'){
   const restore=settings.last;
   requestAnimationFrame(()=>{if(flow?.active()&&flow.id===ctx.id&&mode==='flow'&&!$('dialog[open]'))set(restore)})
  }
 }
 function modeBar(compact){
  const bar=make('div','m180Bar');bar.setAttribute('role','group');bar.setAttribute('aria-label','창 모드');
  for(const [i,m] of modes.entries()){
   const b=btn(names[i],()=>set(m),'',names[i]+' 모드');b.dataset.m180=m;
   if(flow&&!flow.quick)b.hidden=true;
   bar.append(b)
  }
  if(!compact){
   bar.append(btn('업무 웹',web,'m180Web'),btn('⌕',search,'m180Search','빠른 검색'),btn('⋯',menu,'m180More','업무 도구 더보기'));
  }
  return bar
 }
 function showFrame(next){
  if(!flow||!flow.quick||!flow.active())return;
  if(!frame){
   frame=make('iframe','m180Frame');frame.title='SIGNAL 업무창';
   frame.src=flow.quick+'&embedded=1&rf180=frame';
   frame.addEventListener('load',()=>{
    if(!frame?.isConnected)return;
    try{frame.contentWindow?.rf180SetMode?.(mode==='mini'?'mini':'signal')}catch{}
   });
   document.body.append(frame)
  }
  frame.hidden=false;html.dataset.m180Frame=next;
  try{frame.contentWindow?.rf180SetMode?.(next);frame.contentWindow?.refoumMiniVisibility?.(true)}catch{}
 }
 function set(next){
  if(!modes.includes(next)||!id||lock)return;
  if(native()){
   if(quick&&mode==='mini'&&next!=='mini')miniSize(610);
   window.refoumMiniBack?.();send(next);return
  }
  if(standalone){
   const p=parentModes();
   if(p){p.set(next);return}
  }
  if(flow){
   if(next==='flow'){
    if(frame){frame.hidden=true;try{frame.contentWindow.refoumMiniVisibility?.(false)}catch{}}
    delete html.dataset.m180Frame;
   }else if(!flow.quick||!flow.active()){say('간편업무 권한과 연결을 확인해 주세요.');return}
   mode=next;if(next!=='flow')showFrame(next)
  }else if(next==='flow'){
   save({last:'flow'});
   if(host()){window.chrome?.webview?.postMessage('quick-open-flow');return}
   if(window.opener&&!window.opener.closed){try{if(window.opener.RFModes180?.user()===id){window.opener.RFModes180.set('flow');window.opener.focus();window.close();return}}catch{}}
   location.assign('/');return
  }else applyMode(next);
  save({last:next})
 }
 function applyMode(next){
  if(!quick){requested=next;return}
  if(!['signal','mini','timer'].includes(next))return;
  if(next!=='signal')window.refoumMiniBack?.();
  mode=next;html.dataset.m180Mode=next;delete html.dataset.m180Expanded;
  if(mini)mini.hidden=next==='signal';
  autoState='';paint();tick();miniSize();ask182(true)
 }
 function miniSize(force){
  if(!quick)return;
  if(mode!=='timer'){ask182();return}
  const expanded=html.dataset.m180Expanded||$('dialog[open]');
  const h=force||(mode==='timer'?420:expanded?620:autoState?96:62);
  if(standalone)parentModes()?.resize(h);
  else if(native()&&(mode!=='signal'||force))send('height:'+h)
 }
 function resize(h){
  if(frame&&!frame.hidden&&mode==='mini')frame.style.setProperty('--m180-height',clamp(h,62,820,620)+'px')
 }
 function toggleArea(name,on){
  if(!quick)return;const b=$('[data-panel="'+name+'"]',quick.shell);
  if(b&&(b.getAttribute('aria-expanded')==='true')!==on)b.click()
 }
 function paint(open=false){
  if(!settings)return;
  html.style.setProperty('--m180-width',settings.width+'px');
  all('[data-m180]').forEach(e=>e.setAttribute('aria-pressed',String(e.dataset.m180===mode)));
  if(quick){
   quick.shell.classList.toggle('m180BedFirst',settings.bedFirst);
   if(open&&settings.panels!=='keep'){
    toggleArea('queue',settings.panels!=='beds');toggleArea('beds',settings.panels!=='queue')
   }
   if(mini)tick()
  }
 }
 function profile(name){
  if(!id||!['therapy','frontdesk','admin'].includes(name))return;
  save({profile:name,bedFirst:name==='therapy',panels:name==='admin'?'keep':name==='frontdesk'?'queue':'both',width:name==='frontdesk'?372:400});
  paint(true)
 }
 addEventListener('storage',e=>{if(!key||e.key!==key)return;const prev=settings;settings=get();paint(prev.profile!==settings.profile||prev.panels!==settings.panels)});
 function web(){
  if(native())send('web');
  else if(standalone){const p=parentModes();if(p){p.set('flow');p.web()}}
  else if(window.RFWeb180?.open)window.RFWeb180.open();
  else say('FLOW 전체 모드에서 업무 웹을 여세요.')
 }
 function detach(type){
  if(type==='chat')transfer={when:Date.now()};
  if(native()){send(type);return}
  const isChat=type==='chat';
  const url=isChat?'/fix67/index.html?view=chat&rf180=detached':(flow?.quick||('/fix67/index.html?view=quick&mode=all&source='+encodeURIComponent(quick?.source()||'therapy')+(quick?.privacy?'&privacy=1':'')))+'&rf180=timer';
  let target=isChat?chatPopup:timerPopup;
  if(target&&!target.closed){target.focus();if(isChat){try{draftTo('chat',target.RFModes180?.token())}catch{}}return}
  try{target=window.open(url,'_blank','popup,width=398,height='+(isChat?560:440))}catch{}
  if(!target){say('팝업이 차단되었습니다. 이 사이트에서 팝업을 허용해 주세요.');return}
  if(isChat)chatPopup=target;else timerPopup=target
 }
 function reattach(kind){
  if(kind==='chat'&&returnToken)draftTo('return',returnToken);
  if(native())send(kind+'-close');
  else{try{window.opener?.focus()}catch{}setTimeout(()=>window.close(),80)}
 }
 function menu(){
  const {d,panel}=sheet('업무 도구');
  const add=(label,act)=>{const b=btn(label,()=>{d.close();act()},'m180Item');panel.append(b)};
  const modesRow=make('div','m180Tabs');panel.append(modesRow);
  if(quick||flow?.quick)for(const [i,m] of modes.entries())modesRow.append(btn(names[i],()=>{d.close();set(m)},m===mode?'m180On':''));
  if(quick||innerWidth<=490)add('빠른 검색',search);
  if((native()||standalone||window.RFWeb180)&&(quick||innerWidth<=490))add('업무 웹',web);
  if(quick||flow?.canPhrase?.())add(shortcuts[5],phrases);
  if(settings.rememberBed)add(shortcuts[6],lastBedView);
  if(window.RfCare180?.available?.())add('호출과 담당 응답',()=>window.RfCare180.openCalls());
  if(window.RfCare180?.available?.())add('치료 종료 시간표',()=>window.RfCare180.openTimers());
  if(quick||flow?.quick)add('타이머 분리',()=>detach('timer'));
  if(flow?.chat||(quick&&$('.signalChat:not([hidden])')))add('직원채팅 분리',()=>detach('chat'));
  fire('menu',{add});
  add('작업환경 · 단축키',customize);
  add('화면 가리기',()=>lockAll(true))
 }
 function customize(){
  const {d,panel}=sheet('작업환경 · 단축키'),values=structuredClone(settings);
  function select(label,k,opts){
   const row=make('label','m180Field',label),sel=make('select');
   for(const [v,title] of opts)sel.add(new Option(title,v));
   sel.value=String(values[k]);sel.onchange=()=>values[k]=typeof values[k]==='number'?Number(sel.value):typeof values[k]==='boolean'?sel.value==='true':sel.value;row.append(sel);panel.append(row)
  }
  panel.append(make('p','','같은 PC에서 마지막으로 사용한 모드를 자동으로 기억합니다.'));
  select('브라우저 SIGNAL 너비','width',[340,360,372,392,400,420,480,540].map(x=>[x,x+' px']));
  select('열어 둘 위젯','panels',[['keep','기존 설정'],['both','둘 다'],['queue','대기만'],['beds','베드만']]);
  select('먼저 볼 위젯','bedFirst',[[false,'입실 대기'],[true,'베드 현황']]);
  select('마지막 베드 기억','rememberBed',[[false,'끄기'],[true,'이 PC에서 사용']]);
  select('한영 오타 보완','keyboard',[[true,'사용'],[false,'끄기']]);
  select('미사용 시 화면 가리기','idle',[[0,'사용 안 함'],...[3,5,10,15,30].map(x=>[x,x+'분'])]);
  panel.append(make('p','','단축키를 눌러 변경하세요. PC 환경에서 사용하는 기존 단축키는 피하세요.'));
  const keys=shortcuts.map((text,j)=>{
   const row=make('label','m180Field',text),input=make('input');input.readOnly=true;input.value=values.keys[j];input.onkeydown=e=>{
    const k=shortcut(e);if(!k||k==='Alt+F4')return;
    e.preventDefault();e.stopPropagation();values.keys[j]=k;input.value=k
   };row.append(input);panel.append(row);return input
  });
  const error=make('p');error.setAttribute('role','alert');
  panel.append(error,btn('저장',()=>{
   if(new Set(keys.map(x=>x.value)).size!==keys.length){error.textContent='동일한 단축키는 두 번 사용할 수 없습니다.';return}
   const {last,pinned,limit,lastBed,...rest}=values;if(!rest.rememberBed)rest.lastBed='';save(rest);paint(true);d.close()
  },'m180Submit'))
 }
 // Internal finder works against the current, permission-filtered view only.
 const leads='ㄱㄲㄴㄷㄸㄹㅁㅂㅃㅅㅆㅇㅈㅉㅊㅋㅌㅍㅎ';
 function initials(v){
  return Array.from(String(v)).map(c=>{const value=c.charCodeAt(0)-44032;return value>=0&&value<11172?leads[Math.floor(value/588)]:c}).join('')
 }
 const dubeol=['rRseEfaqQtTdwWczxvg'.split(''),'k o i O j p u P h hk ho hl y n nj np nl b m ml l'.split(' '),'- r R rt s sw sg e f fr fa fq ft fx fv fg a q qt t T d w c z x v g'.split(' ')];
 function latin(v){
  return Array.from(String(v)).map(c=>{
   const n=c.charCodeAt(0)-44032;
   if(n<0||n>=11172)return c;
   return dubeol[0][Math.floor(n/588)]+dubeol[1][Math.floor(n/28)%21]+(n%28?dubeol[2][n%28]:'')
  }).join('').toLowerCase()
 }
 function reveal(area){
  if(mode==='mini'&&html.dataset.m180Expanded!==area)expand(area);
  if(quick){
   $('.r9-narrow-tabs [data-tab=work]')?.click();
   if(area==='queue'||area==='beds')toggleArea(area,true);
  }
 }
 function callFill(value){
  reveal('call');
  const field=quick?.field||$('#flowDockCall input');
  if(!field||field.disabled||field.closest('[hidden]')){say('현재 화면에서 호출을 사용할 수 없습니다.');return}
  if(value&&field.value&&field.value!==value){say('작성 중인 호출이 있어 입력을 유지했습니다.');field.focus();return}
  if(value){field.value=value;field.dispatchEvent(new Event('input',{bubbles:true}))}
  field.focus()
 }
 function jump(area){
  if(quick){reveal(area);$('[data-area="'+area+'"]')?.scrollIntoView({block:'nearest'})}
  else if(flow){
   const wait=$('#waitingDock');if(area==='queue'&&wait?.offsetWidth)wait.scrollIntoView({block:'center'});else flow.open('quick')
  }
 }
 function dataMatches(test){
  if(quick){
   const b=quick.board();if(!b||quick.privacy)return [];
   return [...b.queues.filter(row=>row.status==='waiting'&&test(row.name,row.chart)).map(row=>({...row,kind:'queue'})),
    ...b.beds.filter(row=>test(row.name,row.chart,row.label,row.number)).map(row=>({...row,kind:'bed'}))].slice(0,20)
  }return flow?.lookup(test)||[]
 }
 function follow(row){
  if(flow?.masked()||quick?.privacy)return;
  if(row.kind==='queue'){
   const q=CSS.escape(row.id);
   if(quick){reveal('queue');const el=$('[data-queue-id="'+q+'"] .person');if(el){el.scrollIntoView({block:'center'});el.focus();return}}
   else{const b=$('[data-action=assign-queue][data-id="'+q+'"]');if(b&&!b.disabled){b.click();return}}
   return jump('queue')
  }
  if(row.kind==='bed'){
   if(quick){reveal('beds');const el=$('[data-bed-id="'+CSS.escape(row.id)+'"]');if(el){el.scrollIntoView({block:'nearest'});el.focus();quick.openBed(row.id);return}}
   const bed=$('#board [data-bed="'+CSS.escape(row.id)+'"]');
   if(bed){bed.scrollIntoView({block:'center'});bed.classList.add('m180Pulse');setTimeout(()=>bed.classList.remove('m180Pulse'),2400);return}
  }
 }
 function search(){
  if(lock||!id||chatOnly)return;
  const {d,panel}=sheet('빠른 검색'),find=make('input','m180Find'),results=make('div','m180Results');
  find.type='search';find.autocomplete='off';find.placeholder='이름 · 초성 · 차트번호 · 베드 · 메뉴';find.setAttribute('aria-label','업무 빠른 검색');
  const suggestions=[['환자 호출',()=>callFill('')],['입실 대기',()=>jump('queue')],['베드 배정',()=>jump('beds')],['치료 타이머',()=>detach('timer')],['작업환경 · 단축키',customize]];
  if(quick||flow?.canPhrase?.())suggestions.push([shortcuts[5],phrases]);
  if(settings.rememberBed)suggestions.push([shortcuts[6],lastBedView]);
  if(flow?.chat||$('.signalChat:not([hidden])'))suggestions.splice(3,0,['직원채팅',()=>quick?$('.signalChat')?.click():flow.open('chat')]);
  if(native()||window.RFWeb180)suggestions.push(['업무 웹',web]);
  const action=fn=>()=>{d.close();fn()};
  function resultsNow(){
   results.replaceChildren();
   const q=find.value.toLowerCase().replace(/\s/g,'');
   const match=(...parts)=>parts.some(part=>{
    if(part==null)return false;
    const term=String(part).toLowerCase().replace(/\s/g,'');
    return term.includes(q)||initials(term).includes(q)||(settings.keyboard&&/^[a-z]+$/.test(q)&&latin(term).includes(q))
   });
   const items=q?dataMatches(match):[];
   for(const row of items){
    const line=make('div','m180Hit'),text=make('div'),label=row.kind==='queue'?'입실 대기':row.kind==='bed'?row.label:'등록 환자';
    text.append(make('b','',[row.name||'빈 베드',row.chart].filter(Boolean).join(' · ')),make('small','',label));line.append(text);
    if(row.name&&(quick||$('#flowDockCall:not([hidden])')))line.append(btn('입력',action(()=>callFill(row.chart||row.name))));
    if(row.kind!=='patient')line.append(btn(row.kind==='queue'?'대기 보기':'베드 보기',action(()=>follow(row))));
    results.append(line)
   }
   for(const [label,fn] of suggestions)if(match(label))results.append(btn(label,action(fn),'m180Item'));
   if(q)for(const target of all('#workNavSurface .work-menu-link[data-action]')){
    const name=(target.title||target.textContent).trim();
    if(name&&!target.disabled&&!target.closest('[hidden]')&&target.dataset.action!=='logout'&&match(name)&&!suggestions.some(v=>v[0]===name))results.append(btn(name,action(()=>target.isConnected&&!target.disabled&&target.click()),'m180Item'))
   }
   if(!results.childElementCount)results.append(make('p','','현재 화면에서 일치하는 항목을 찾지 못했습니다.'))
  }
  find.oninput=resultsNow;panel.append(find,results);
  if(quick?.privacy||flow?.masked())panel.append(make('p','','개인정보 가림 상태에서는 환자를 검색하지 않습니다.'));
  resultsNow();find.focus()
 }
 // Open only the selector. Clicking a SIGNAL preset would send a call.
 function phrases(){
  if(!id||lock||mode==='timer'||$('dialog[open]'))return;
  if(flow){
   if(!flow.canPhrase?.()){say('현재 화면에서는 호출 문구를 사용할 수 없습니다.');return}
   try{flow.phrases()}catch{say('호출 문구를 열지 못했습니다. 연결을 확인해 주세요.');return}
  }else if(quick)reveal('call');
  const scope=scopeToken;
  requestAnimationFrame(()=>{
   if(!id||scope!==scopeToken||lock)return;
   const saved=$('#savedCallPresets');
   const zone=quick?$('.preset-shelf',quick.shell):saved&&$('button',saved)?saved:$('#deskCallForm .desk-call-presets');
   if(zone?.getClientRects().length)spotlight(zone);
   else if(quick)quick.field.focus();
  })
 }
 function spotlight(el){
  el.scrollIntoView({block:'center',inline:'nearest'});
  if(!el.matches('button,input,select,textarea,a')){
   if(!el.hasAttribute('tabindex'))el.tabIndex=-1;
   el.focus({preventScroll:true})
  }
  el.classList.add('m180Pulse');
  setTimeout(()=>el.classList.remove('m180Pulse'),2400)
 }
 function validBed(value){
  if(!id||lock||!value||value.length>96)return false;
  return !!(flow?flow.hasBed?.(value):quick?.board()?.beds?.some(b=>b.id===value))
 }
 document.addEventListener('click',e=>{
  if(!id||!settings.rememberBed||!e.isTrusted||lock||chatOnly||mode==='timer')return;
  const el=e.target.closest?.(quick?'#work [data-bed-id]':'#board > [data-bed]');
  const value=quick?el?.dataset.bedId:el?.dataset.bed;
  if(validBed(value)&&value!==settings.lastBed)save({lastBed:value});
 },true);
 function lastBedView(){
  if(!id||lock||!settings.rememberBed||mode==='timer')return;
  const value=settings.lastBed;
  if(!value){say('먼저 베드 현황에서 베드를 선택해 주세요.');return}
  if(!validBed(value)){say('현재 현황에서 마지막 베드를 찾지 못했습니다.');return}
  if(quick)reveal('beds');
  const scope=scopeToken;
  requestAnimationFrame(()=>{
   if(scope!==scopeToken||!settings.rememberBed||!validBed(value))return;
   const card=$(quick?'#work [data-bed-id="'+CSS.escape(value)+'"]':'#board > [data-bed="'+CSS.escape(value)+'"]');
   if(card?.getClientRects().length)spotlight(card);
   else say('베드 현황에서 필터와 표시 구역을 확인해 주세요.')
  })
 }
 function shortcut(e){
  if(e.ctrlKey===e.altKey||e.metaKey||e.isComposing||e.repeat||e.keyCode===229||e.getModifierState?.('AltGraph'))return '';
  const code=e.code==='Space'?'Space':e.code.replace(/^(?:Key|Digit)/,'');
  if(!/^(?:[A-Z0-9]|Space)$/.test(code))return '';
  return (e.ctrlKey?'Ctrl+':'Alt+')+(e.shiftKey?'Shift+':'')+code
 }
 document.addEventListener('keydown',e=>{
  if(!id||lock||e.defaultPrevented||e.isComposing)return;
  const k=shortcut(e);
  if(settings.keys[4]===k&&!e.target.closest?.('.m180Field')){
   e.preventDefault();e.stopImmediatePropagation();lockAll(true);return
  }
  if(chatOnly||$('dialog[open]'))return;
  if(e.key==='Escape'&&mode==='mini'&&html.dataset.m180Expanded&&!$('.bed-menu:not([hidden])')){expand('');return}
  const i=settings.keys.indexOf(shortcut(e));if(i<0)return;
  if(e.target.isContentEditable||e.target.closest?.('input,textarea,select,[role=textbox]'))return;
  if(i===6&&!settings.rememberBed||mode==='timer'&&i!==4)return;
  e.preventDefault();e.stopImmediatePropagation();
  [search,()=>callFill(''),()=>jump('queue'),()=>detach('timer'),()=>lockAll(true),phrases,lastBedView][i]()
 },true);
 function cover(on){
  if(!on){if(!lock)return;lock.remove();lock=null;delete html.dataset.m180Cover;lastUse=Date.now();window.refoumMiniVisibility?.(true);return}
  if(lock||!id)return;
  window.refoumMiniBack?.();window.refoumMiniVisibility?.(false);
  lock=make('dialog','m180Cover');lock.addEventListener('cancel',e=>e.preventDefault());
  lock.append(make('strong','','화면을 가렸습니다'),make('p','','환자 정보와 작업 내용을 숨겼습니다.'),make('div','m180Pending'),btn('업무로 돌아가기',()=>lockAll(false),'m180Submit'));
  document.body.append(lock);html.dataset.m180Cover='true';lock.showModal();
 }
 function lockAll(on){
  cover(on);channel?.postMessage({type:'cover',on});
  if(native())send(on?'lock':'unlock')
 }
 function activity(){
  if(!id||lock)return;
  lastUse=Date.now();
  if(lastUse-lastActivity>12000){lastActivity=lastUse;channel?.postMessage({type:'active'})}
 }
 for(const k of ['keydown','pointerdown','wheel'])document.addEventListener(k,activity,{capture:true,passive:true});
 function timerText(ms){
  const s=Math.max(0,Math.ceil(ms/1000));
  return String(Math.floor(s/60)).padStart(2,'0')+':'+String(s%60).padStart(2,'0')
 }
 function timed(){
  if(!quick?.board())return [];
  const now=quick.stamp();
  return quick.board().beds.flatMap(b=>b.therapies.filter(t=>t.mode!=='check'&&((t.status==='running'&&t.deadlineAt)||(t.status==='paused'&&Number.isFinite(t.remainingMs)))).map(t=>({
   key:t.id,bed:b.id,name:b.label||b.number+'번 베드',label:t.label,paused:t.status==='paused',left:t.status==='running'?t.deadlineAt-now:t.remainingMs
  }))).sort((a,b)=>Number(a.paused)-Number(b.paused)||a.left-b.left)
 }
 function renderTimers(rows){
  const list=$('.m180Times',mini);
  const selected=settings.pinned,full=mode==='timer',offline=$('.connection',quick.shell)?.dataset.up==='false';
  const items=full?rows.slice().sort((a,b)=>Number(selected.includes(b.bed))-Number(selected.includes(a.bed))):rows;
  const limit=full?settings.limit:3;
  const shown=limit?items.slice(0,limit):items;
  const signature=JSON.stringify([!!offline,full,selected,limit,shown.map(v=>[v.key,v.name,v.label,v.bed,v.paused])]);
  if(signature!==list.dataset.sig){
   list.dataset.sig=signature;list.replaceChildren();
   if(offline)list.append(make('div','m180Warn','연결 확인 필요 · 마지막 수신 기준'));
   if(!shown.length)list.append(make('p','',quick.board()?'진행 중인 타이머가 없습니다.':'타이머를 불러오는 중입니다.'));
   for(const row of shown){
    const line=make('div','m180Time'),label=make('div'),clock=make('time');
    label.append(make('b','',row.name),make('small','',row.label+(row.paused?' · 일시정지':'')));
    line.append(label,clock);
    if(full){
     const pin=selected.includes(row.bed);
     const b=btn(pin?'고정됨':'고정',()=>save({pinned:pin?selected.filter(x=>x!==row.bed):[...selected,row.bed]}),'',row.name+' 고정');
     b.setAttribute('aria-pressed',String(pin));line.append(b)
    }
    list.append(line)
   }
   if(full){
    const tabs=make('div','m180Tabs');
    for(const [n,s] of [[0,'전체'],[2,'2개'],[3,'3개']])tabs.append(btn(s,()=>save({limit:n}),settings.limit===n?'m180On':''));
    list.append(tabs);
    if(selected.length)list.append(btn('고정 해제',()=>save({pinned:[]}),'m180Item'))
   }
   if(!full)list.append(btn('타이머 분리',()=>detach('timer'),'m180Submit'));
  }
  all('time',list).forEach((el,i)=>{
   const t=shown[i];if(!t)return;
   const txt=!t.paused&&t.left<=0?'종료 확인':timerText(t.left);
   if(el.textContent!==txt)el.textContent=txt;
   el.dataset.phase=t.paused?'pause':!t.left||t.left<=60000?'urgent':t.left<=180000?'soon':'normal'
  })
 }
 function expand(which){
  if(mode!=='mini')return;
  if(which===html.dataset.m180Expanded)which='';
  if(which)html.dataset.m180Expanded=which;else delete html.dataset.m180Expanded;
  if(which==='chat')$('.signalChat:not([hidden])')?.click();
  else if(which&&which!=='timer'){
   $('.r9-narrow-tabs [data-tab=work]')?.click();
   if(which==='call')requestAnimationFrame(()=>quick.field.focus());
   if(['queue','beds'].includes(which)){toggleArea(which,true);requestAnimationFrame(()=>$('[data-area="'+which+'"]')?.scrollIntoView({block:'nearest'}))}
  }
  if(!which)window.refoumMiniBack?.();
  all('[data-m180-open]',mini).forEach(e=>e.setAttribute('aria-pressed',String(e.dataset.m180Open===which)));
  tick();miniSize()
 }
 function tick(){
  if(!quick?.shell?.isConnected||!mini||mini.hidden)return;
  const board=quick.board(),times=timed();
  const fill=(item,text)=>{const node=$('[data-m180-open="'+item+'"] b',mini);if(node&&node.textContent!==text)node.textContent=text};
  const calls=$('.signalChat'),first=times.find(t=>!t.paused),reviews=board?.beds.filter(b=>b.needsReview).length;
  const offline=$('.connection',quick.shell)?.dataset.up==='false';
  const chatButton=$('[data-m180-open=chat]',mini);chatButton.hidden=!calls||calls.hidden;
  fill('queue',board?String(board.queues.filter(v=>v.status==='waiting').length)+'명':'–');
  fill('beds',board?board.beds.filter(v=>v.visitId).length+'/'+board.beds.length:'–');
  fill('timer',reviews?reviews+'건':first?timerText(first.left):'–');
  fill('chat',calls?.dataset.badge||'0');
  const urgent=$('[data-m180-open=timer]',mini);
  const title188=$('span',urgent);
  const timerBed188=first?.name?.replace(/\s*베드$/,'')||'';
  const label188=reviews?'종료 확인':first&&timerBed188?(timerBed188+' · '+first.label.slice(0,2)):'타이머';
  if(title188&&title188.textContent!==label188)title188.textContent=label188;
  urgent.title=reviews?'치료 종료 확인 '+reviews+'건':first?first.name+' · '+first.label:'치료 타이머';
  urgent.dataset.urgent=String(!!reviews||!!first&&first.left<60000);
  const info=$('.m180Note',mini);
  const note=offline?'연결 확인 필요':'';
  if(note!==info.textContent)info.textContent=note;
  info.hidden=!note;
  if(mode==='timer'||html.dataset.m180Expanded==='timer')renderTimers(times);
  if(note!==autoState){autoState=note;if(mode==='mini'&&!html.dataset.m180Expanded&&!$('dialog[open]'))miniSize(note?96:62)}
  $('.m180TimerTitle',mini).hidden=mode!=='timer'
 }
 let measuring182=0,last182='',resize182;
 const mac182=()=>{try{return standalone&&parent.document.documentElement.hasAttribute('data-mac182')}catch{return false}};
 function measure182(){
  measuring182=0;
  if(!quick||mode==='timer'||!quick.shell.isConnected||html.hasAttribute('data-win-max184'))return;
  const prefs=window.RFSage?.settings?.()||{},fit=prefs.fitWindow!==false,pin=prefs.topWindow!==false;
  const layout=$('#r9QuickLayout'),miniMode=mode==='mini',expanded=html.dataset.m180Expanded;
  const h=e=>!e||!e.getClientRects().length?0:Math.ceil(e.getBoundingClientRect().height);
  const total=list=>list.reduce((s,e)=>s+h(e),0);
  if(!layout)return;
  const shell=quick.shell;
  let width=miniMode?424:420;
  const content=total([...shell.children].filter(e=>e.matches('.workbar,.panel-actions,.workspace,.statusbar')));
  const tabs=h($('.r9-narrow-tabs',layout)),header=h($('.r10-shared-header',layout));
  const chat=!!$('.r9-chat-pane:not([hidden])',layout)&&!h(shell);
  let height=Math.max(265,header+tabs+(chat?510:content)+6);
  if(miniMode){
   const extra=expanded==='chat'?504:expanded==='timer'?Math.max(140,h($('.m180Times',mini))):expanded?content+6:0;
   height=62+extra+h($('.m180Note',mini));
  }else{
   const target=window.refoumFix67QuickSize?.();
   if(target?.width>550)width=Math.max(420,Math.ceil(target.width));
   if(!content&&!chat)height=720;
   if($('.r9-chat-pane:not([hidden])',layout)&&h(shell)&&target?.height)height=Math.max(height,target.height);
  }
  if($('dialog[open]'))height=Math.max(height,630);
  height=Math.min(1120,Math.ceil(height));
  const signature=[mode,width,height,fit,pin].join(':');
  if(signature===last182)return;
  last182=signature;
  if(standalone){
   try{
    const frame=window.frameElement;
    if(frame){
     frame.style.setProperty('--rf-height',height+'px');
     frame.style.setProperty('--rf-width',width+'px');
     frame.dataset.rfSize=[mode,width,height,+fit,+pin].join(':');
     if(miniMode)parentModes()?.resize(height)
    }
   }catch{}
  }else if(native()){
   window.refoumFix67Pin?.(pin);
   send('fit182:'+mode+':'+width+':'+height+':'+Number(fit)+':'+Number(pin))
  }
 }
 function ask182(force=false){
  if(force===true)last182='';
  if(!measuring182)measuring182=requestAnimationFrame(measure182)
 }
 function observe182(title){
  const mac=mac182();
  if(mac)html.dataset.mac182='yes';
  if(native()&&title&&!host().timer180){
   html.dataset.win182='yes';send('frame184');
   const tools=$('.title-tools',title);
   const max=btn('□',()=>send('max182'),'icon-btn rf-max182','최대화 또는 이전 크기로 복원');
   const close=$('[aria-label="닫기"]',tools);
   tools.insertBefore(max,close);
   title.addEventListener('dblclick',e=>{if(!e.target.closest('button'))send('max182')});
   title.addEventListener('pointerdown',e=>{if(e.button===0&&!e.target.closest('button,.identity'))window.chrome.webview.postMessage('chat-drag')});
   title.addEventListener('click',e=>{
    if(!e.target.closest('[aria-label="항상 위에 표시"]')||!window.RFSage?.setPin)return;
    e.preventDefault();e.stopImmediatePropagation();
    window.RFSage.setPin(window.RFSage.settings().topWindow===false)
   },true)
  }
  if(mac&&title){
   const pin=btn('⌖',()=>window.RFSage?.setPin(window.RFSage.settings().topWindow===false),'icon-btn macPin','항상 위에 표시');
   $('.title-tools',title).prepend(pin)
  }
  resize182?.disconnect();
  resize182=new ResizeObserver(ask182);
  for(const e of [title,mini,...all('.workbar,.panel-actions,.workspace,.statusbar,.r9-narrow-tabs,.m180Times')])if(e)resize182.observe(e);
  const watch=new MutationObserver(ask182);
  watch.observe(document.body,{subtree:true,attributes:true,attributeFilter:['open','hidden','aria-expanded','data-tab']});
  document.addEventListener('rf182-settings',()=>ask182(true));
  document.addEventListener('click',()=>ask182(),true);
  window.addEventListener('pageshow',()=>ask182(true));
  addEventListener('pagehide',()=>{resize182?.disconnect();watch.disconnect()},{once:true});
  ask182(true)
 }

 function makeMini(){
  mini=make('section','m180Mini');mini.hidden=true;
  const bar=make('div','m180MiniBar'),head=make('div','m180TimerTitle');
  function grip(node){node.onpointerdown=e=>{if(native()&&e.button===0)window.chrome.webview.postMessage('chat-drag')}}
  const drag=make('span','m180Grip','⠿');grip(drag);bar.append(drag);
  for(const [name,text] of [['call','호출'],['queue','대기'],['beds','베드'],['timer','타이머'],['chat','채팅']]){
   const b=btn('',()=>expand(name),'',text);b.dataset.m180Open=name;b.append(make('span','',text),make('b','',name==='call'?'':'–'));bar.append(b)
  }
  bar.append(btn('◫',()=>set('signal'),'rf-jump182','SIGNAL 모드'),btn('⛶',()=>set('flow'),'rf-jump182','FLOW 복원'),btn('⋯',menu,'','업무 도구 더보기'));
  if(native()&&!host().timer180){
   const max=btn('□',()=>send('max182'),'rf-mini-max184','최대화');
   max.hidden=!html.hasAttribute('data-edge184');
   bar.insertBefore(max,bar.lastElementChild);
   drag.addEventListener('dblclick',()=>send('max182'))
  }
  const title=make('strong','','치료 타이머');grip(title);head.append(title);
  if(native())head.append(btn('항상 위',()=>window.chrome.webview.postMessage('chat-pin')));
  head.append(btn('다시 붙이기',()=>reattach('timer')));
  mini.append(head,bar,btn('',()=>{if($('.connection',quick.shell)?.dataset.up==='false')quick.refresh();else if(html.dataset.m180Expanded!=='timer')expand('timer')},'m180Note'),make('section','m180Times'));document.body.prepend(mini);
 }
 function bindQuick(){
  const q=window.rfQuick180;
  if(!q||q.api.preview||q.sidebar||!q.me?.id)return;
  if(q===quick)return;
  quick=q;mode='signal';mount(q.me.id);makeMini();
  const title=$('.titlebar',document.querySelector('#r9QuickLayout'));
  if(title){
   if(standalone)title.hidden=false;
   const bar=modeBar(true);
   title.querySelector('.identity').after(bar);
   title.addEventListener('click',e=>{
    if(!e.target.closest('.signalMore'))return;
    const popup=$('.signalFly:not([hidden])');if(!popup)return;
    const item=btn('업무 도구 · 검색',()=>{$('.signalMore')?.click();menu()});
    popup.prepend(item)
   });
  }
  if(standalone)document.addEventListener('click',e=>{
   if(!e.target.closest('[aria-label="닫기"]')?.closest('.title-tools'))return;
   e.stopImmediatePropagation();e.preventDefault();set('flow')
  },true);
  const ctx=host();
  const initial=ctx?.timer180||params.get('rf180')==='timer'?'timer':ctx?.embedded180?'signal':requested||ctx?.mode180||(!standalone&&settings.last==='mini'?'mini':'signal');
  applyMode(initial);paint(true);observe182(title);
  clock=setInterval(tick,1000);
  const dialogs=new MutationObserver(()=>{if(mode==='mini')miniSize()});
  dialogs.observe(document.body,{subtree:true,attributes:true,attributeFilter:['open']})
 }
 function bindChat(account){
  if(!account||id)return;
  chatOnly=true;mount(account);
  if(params.get('rf180')!=='detached'&&!native())return;
  setTimeout(()=>{
   channel?.postMessage({type:'ready',token:scopeToken});
   const tools=$('.chat .tools');if(!tools)return;
   tools.prepend(btn('다시 붙이기',()=>reattach('chat'),'m180Back'));
  },90)
 }
 addEventListener('rfQuick180',bindQuick);
 addEventListener('rf180:notice',e=>{
  if(lock){$('.m180Pending',lock).textContent=e.detail==='timer'?'치료 종료 확인이 필요합니다.':'호출이 도착했습니다.'}
  window.refoumMiniBack?.()
 });
 window.rf180SetMode=applyMode;
 window.rf180Lock=cover;
 window.RFModes180=Object.freeze({set,resize,user,token:()=>scopeToken,web,profile,customize,flow:bindFlow,chat:bindChat,detach});
})();
