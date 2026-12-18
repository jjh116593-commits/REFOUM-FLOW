import {createDuelChannel} from './channel.js';
import {moveTabs} from './catalog.js';
import {signalTools} from './signal.js';

// The embedded FLOW work frame has no games, no event stream and no extra title bar.
export function bindMini(root,api,me,sidebar){
 const wrap=root.querySelector('#r9QuickLayout'),shell=root.querySelector('.quick-green');
 if(sidebar||!wrap||wrap.querySelector('#rfMini'))return;
 const css=document.createElement('link');css.rel='stylesheet';css.href=new URL('bridge.css',import.meta.url).href;document.head.append(css);
 const toolbar=wrap.querySelector('.title-tools'),tabs=wrap.querySelector('.r9-narrow-tabs');
 const chat=toolbar.querySelector('[aria-label="직원채팅"]'),work=tabs.querySelector('[data-tab=work]');
 const permitted=api.gameRequest&&(me.role==='owner'||!Array.isArray(me.permissions)||['message','view','call'].every(p=>me.permissions.includes(p)));
 const source=permitted?new EventSource('/api/events?chatOnly=1&duel=1'):null;
 let instance,active=false,nativeHidden=false,closed=false,sub,interval,prior=null,epoch=0;
 let mode=me.workFocus;
 const paused=()=>!!(mode?.enabled||mode?.offline);
 const link=permitted?createDuelChannel(async cmd=>{
  if(paused())throw Object.assign(Error('미니게임이 일시 중지되었습니다.'),{status:423});
  const data=await api.gameRequest(cmd&&{...cmd,actor:me.id});
  if(data.me.id!==me.id){close();throw Object.assign(Error('계정을 확인하세요.'),{status:403});}
  return data;
 }):null;
 const dispose=signalTools(root,me,link);
 const host=document.createElement('section'),games=document.createElement('button');
 games.type='button';games.className='rfPad';games.setAttribute('aria-label','미니게임');
 games.innerHTML='<img src="/fix67/mini/controller.svg" width="18" height="18" alt="">미니게임';
 games.hidden=!permitted;
 host.id='rfMini';host.hidden=true;host.setAttribute('aria-label','미니게임');
 wrap.append(host);wrap.classList.add('signalShell');
 tabs.replaceChildren(work,chat,games);tabs.setAttribute('aria-label','직원 화면');tabs.setAttribute('role','group');
 work.innerHTML='<span aria-hidden="true">▦</span>간편업무';
 chat.dataset.tab='chat';chat.className='signalChat';chat.append('직원채팅');
 const identity=wrap.querySelector('.identity');identity.lastChild.textContent='SIGNAL';
 const pane=wrap.querySelector('.r9-chat-pane');
 function mark(){
  const chosen=active?games:!pane.hidden&&wrap.dataset.tab==='chat'?chat:work;
  for(const b of [work,chat,games])b.setAttribute('aria-pressed',String(chosen===b));
  if(!active&&!pane.hidden&&chosen===chat)chat.removeAttribute('data-badge');
 }
 const monitor=new MutationObserver(mark);monitor.observe(wrap,{attributes:true,attributeFilter:['data-tab','data-dock']});
 moveTabs(tabs,()=>[work,chat,games]);mark();
 const native=action=>{if(api.host)window.chrome?.webview?.postMessage(action);};
 const ready=()=>active&&!closed&&!nativeHidden&&!paused();
 function back(){
  epoch++;
  if(!active)return;
  active=false;instance?.hide();host.hidden=true;wrap.classList.remove('showGames');
  native('mini-close');mark();
  if(prior?.isConnected)prior.focus({preventScroll:true});
 }
 function fail(){
  back();games.title='불러오지 못했습니다. 다시 시도하세요.';games.dataset.badge='!';
  instance?.destroy();instance=null;
 }
 async function open(target){
  if(!permitted||closed||paused())return;
  const key=++epoch;
  try{
   const {mountMini}=await import('./app.js');
   if(key!==epoch||closed||paused())return;
   instance??=mountMini(host,{id:me.id,channel:link,ready,back:()=>{back();work.click();},onFailure:fail});
   if(!active){active=true;prior=document.activeElement;host.hidden=false;wrap.classList.add('showGames');native('mini-open');}
   mark();instance.show(target);
  }catch{if(key===epoch&&!closed&&!paused())fail();}
 }
 work.onclick=()=>{back();wrap.dataset.tab='work';mark();};
 chat.addEventListener('click',()=>{back();wrap.dataset.tab='chat';mark();},true);
 games.onclick=()=>open(link.data?.arcade?.invite?'race':link.data?.travel?.invitations?.length?'travel':link.data?.room?.phase==='invite'?'online':undefined);
 toolbar.addEventListener('click',e=>{if(e.target.closest('[aria-label="환경설정"],[aria-label="닫기"]'))back();},true);
 if(permitted){
  const refresh=()=>{if(!paused()&&!closed&&!document.hidden&&!nativeHidden)link.pull();};
  function setMode(value){
   if(closed||typeof value?.enabled!=='boolean'||!Number.isSafeInteger(value.revision)||(mode&&mode.instance===value.instance&&mode.revision>value.revision))return;
   const was=paused();
   mode=value;games.disabled=paused();
   games.title=mode.enabled?'업무집중모드 중에는 미니게임을 사용할 수 없습니다.':mode.offline?'서버 연결 확인 중':'미니게임';
   games.setAttribute('aria-label',games.title);
   games.lastChild.textContent=mode.enabled?'집중 모드':mode.offline?'연결 대기':'미니게임';
   games.querySelector('img').hidden=paused();
   games.style.opacity='1';
   games.style.cursor=paused()?'not-allowed':'';
   if(paused()){
    back();instance?.destroy();instance=null;host.replaceChildren();delete games.dataset.badge;
   }else if(was)refresh();
  }
  setMode(mode);
  source.addEventListener('work-focus',e=>{try{setMode(JSON.parse(e.data));}catch{}});
  source.addEventListener('error',()=>{if(mode)setMode({...mode,offline:true});});
  for(const type of ['open','gomoku'])source.addEventListener(type,refresh);
  source.addEventListener('gomoku-list',()=>{if(active)refresh();});
  for(const type of ['signal-chat','staff-message'])source.addEventListener(type,()=>{
   if(active||pane.hidden||wrap.dataset.tab!=='chat')chat.dataset.badge=String(Math.min(99,Number(chat.dataset.badge||0)+1));
  });
  sub=link.subscribe(({data})=>{
   const t=data?.travel,m=t?.room;
   const notify=data?.arcade?.invite||t?.invitations?.length||data?.room?.phase==='invite'&&data.room.white.id===me.id||m?.phase==='play'&&m.seats[m.turn].id===me.id;
   if(notify&&!paused())games.dataset.badge='•';else delete games.dataset.badge;
  });
  interval=setInterval(()=>{if(link.data?.room||link.data?.arcade?.room||link.data?.travel?.room?.phase==='play'||source.readyState===2&&active)refresh();},12000);
 }
 window.refoumMiniVisibility=value=>{nativeHidden=!value;instance?.awake();if(value&&active)link?.pull();};
 window.refoumMiniBack=back;window.refoumMiniOpen=open;
 function close(){
  if(closed)return;
  closed=true;back();instance?.destroy();source?.close();sub?.();clearInterval(interval);
  link?.dispose();dispose();monitor.disconnect();host.remove();
 }
 const target=new URLSearchParams(location.search).get('tab');
 if(target==='games')void open();if(target==='chat'&&!chat.hidden)chat.click();
 addEventListener('pagehide',e=>{if(!e.persisted)close();});
 addEventListener('fix67-auth-required',close,{once:true});
}

