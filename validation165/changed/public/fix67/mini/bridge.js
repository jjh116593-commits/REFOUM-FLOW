import {createDuelChannel} from './channel.js';

// Keep the work controls mounted. No patient data or form values cross this boundary.
export function bindMini(root,api,me,sidebar){
 const shell=root.querySelector('.quick-green');
 if(!shell||!api.gameRequest||shell.querySelector('#rfMini')||me.role!=='owner'&&Array.isArray(me.permissions)&&!me.permissions.includes('message'))return;
 const toolbar=root.querySelector('.title-tools'),chat=toolbar?.querySelector('[aria-label="직원채팅"]');
 const nav=shell.querySelector('.panel-actions'),status=shell.querySelector('.statusbar');
 if(!sidebar&&!chat)return;
 const css=document.createElement('link');
 css.rel='stylesheet';css.href=new URL('bridge.css',import.meta.url).href;document.head.append(css);
 const host=document.createElement('section'),opener=document.createElement('button'),info=document.createElement('button');
 host.hidden=info.hidden=true;host.id='rfMini';host.setAttribute('aria-label','직원 미니게임');
 info.type=opener.type='button';info.className='miniInfo';info.setAttribute('aria-live','polite');
 opener.className=sidebar?'tab rfPad':'icon-btn rfPad';opener.title='미니게임';
 opener.setAttribute('aria-label','미니게임');opener.setAttribute('aria-controls',host.id);opener.setAttribute('aria-expanded','false');
 opener.innerHTML='<img width="20" height="20" alt="" src="/fix67/mini/controller.svg">'+(sidebar?'미니게임':'');
 if(sidebar)nav.querySelector('[data-panel=beds]').after(opener);else chat.before(opener);
 status.before(host);shell.prepend(info);
 let instance,visible=false,nativeHidden=false,closed=false,source,unsub,interval,activeBefore=null;
 const ready=()=>!closed&&!nativeHidden&&visible&&(!sidebar||!!frameElement?.getClientRects().length&&!frameElement.hidden);
 const native=action=>{if(api.host&&!sidebar)window.chrome?.webview?.postMessage(action);};
 function back(){
  if(!visible)return;
  visible=false;instance?.hide();host.hidden=true;info.hidden=true;
  if(sidebar)frameElement?.removeAttribute('data-mini');
  shell.classList.remove('rf-game');opener.setAttribute('aria-expanded','false');native('mini-close');
  if(activeBefore?.isConnected)activeBefore.focus({preventScroll:true});
  activeBefore=null;
 }
 const shared=sidebar&&window.parent.refoumQuickGames?.(window,me.id);
 const link=shared||createDuelChannel(async cmd=>{
  const next=await api.gameRequest(cmd&&{...cmd,actor:me.id});
  if(next.me.id!==me.id){close();throw Object.assign(Error('직원 계정을 확인하세요.'),{status:403});}
  return next;
 });
 const signal=(text,fn)=>{
  info.textContent=text;info.hidden=false;
  info.onclick=()=>{info.hidden=true;fn();};
 };
 function failure(){back();signal('미니게임을 열 수 없습니다. 다시 시도',()=>open());}
 async function open(target){
  if(closed)return;
  try{
   if(!instance){
    const {mountMini}=await import('./app.js');
    if(closed)return;
    instance??=mountMini(host,{id:me.id,channel:link,back,onFailure:failure,ready});
   }
   if(!visible){
    activeBefore=document.activeElement;visible=true;host.hidden=false;
    root.querySelector('[data-tab=work]')?.click();shell.classList.add('rf-game');
    if(sidebar)frameElement?.setAttribute('data-mini','');
    opener.setAttribute('aria-expanded','true');native('mini-open');
   }
   instance.show(target);
  }catch{failure();}
 }
 opener.addEventListener('click',()=>visible?back():open());
 nav.addEventListener('click',e=>{if(e.target.closest('[data-panel]'))back();},true);
 toolbar?.addEventListener('click',e=>{
  const btn=e.target.closest('button');
  if(btn&&btn!==opener&&['직원채팅','환경설정','닫기','FLOW 전체화면 열기'].includes(btn.getAttribute('aria-label')))back();
 },true);
 if(!shared){
  source=new EventSource('/api/events?chatOnly=1&duel=1');
  const refresh=()=>{if(!closed&&!document.hidden&&!nativeHidden)link.pull();};
  for(const name of ['open','gomoku'])source.addEventListener(name,refresh);
  source.addEventListener('gomoku-list',()=>{if(visible)refresh();});
  for(const name of ['signal-chat','staff-message'])source.addEventListener(name,()=>{
   if(visible&&!sidebar)signal('직원 메시지 확인하기',()=>{back();chat.click();});
  });
  unsub=link.subscribe(({data})=>{
   const incoming=data?.room?.phase==='invite'&&data.room.white.id===me.id;
   if(incoming&&info.hidden)signal('오목 초대 확인하기',()=>open('online'));
   if(!incoming&&info.textContent==='오목 초대 확인하기')info.hidden=true;
  });
  interval=setInterval(()=>{if(link.data?.room||source.readyState===2&&visible)refresh();},15000);
 }
 window.refoumMiniVisibility=value=>{nativeHidden=!value;instance?.awake();};
 window.refoumMiniBack=back;window.refoumMiniOpen=open;
 function close(){
  if(closed)return;
  closed=true;back();instance?.destroy();source?.close();unsub?.();clearInterval(interval);
  if(!shared)link.dispose();opener.remove();host.remove();info.remove();
 }
 addEventListener('pagehide',e=>{if(!e.persisted)close();});
 addEventListener('fix67-auth-required',close,{once:true});
}
