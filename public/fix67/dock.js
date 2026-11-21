import { chat } from './ui.js';
export function attachChat(root,shell,api,me){
 const storage=api.preview?sessionStorage:localStorage,key='refoum-chat-docking-r9:'+me.id+':'+api.station;
 let saved;try{saved=JSON.parse(storage.getItem(key)||'null');}catch{}
 let mode=['right','left','bottom','popup'].includes(saved?.mode)?saved.mode:'right';
 let width=Math.min(560,Math.max(280,Number(saved?.width)||340)),height=Math.min(720,Math.max(300,Number(saved?.height)||440));
 const baseWidth=Math.min(420,Math.max(340,Number(saved?.baseWidth)||root.clientWidth||380));let opened=false,popup=null,mounted=false,dragging=false,component;
 const wrap=document.createElement('div');wrap.id='r9QuickLayout';wrap.dataset.uiRevision='Fix67-Connected-R10-Candidate';root.replaceChildren(wrap);wrap.append(shell);
 const aside=document.createElement('section');aside.className='r9-chat-pane';aside.hidden=true;aside.setAttribute('aria-label','직원채팅 영역');
 const head=document.createElement('header');head.className='r9-dock-head';head.innerHTML='<button type="button" class="r9-dock-grip" draggable="true" aria-label="채팅 배치 손잡이">⠿</button><strong>직원채팅</strong><select aria-label="채팅 배치"><option value="right">오른쪽</option><option value="left">왼쪽</option><option value="bottom">하단</option><option value="popup">별도 팝업</option></select><button type="button" data-r9-settings aria-label="채팅 화면 설정">⚙</button><button type="button" data-r9-close aria-label="직원채팅 접기">접기</button>';
 if(api.host){const fit=document.createElement('button');fit.type='button';fit.textContent='맞춤';fit.title='창을 콘텐츠 크기에 맞춤';fit.setAttribute('aria-label','창 자동 크기 맞춤');fit.addEventListener('click',()=>window.chrome?.webview?.postMessage('quick-auto-fit'));head.append(fit);}
 const content=document.createElement('div');content.className='r9-chat-content';aside.append(head,content);
 const divider=document.createElement('div');divider.className='r9-dock-divider';divider.tabIndex=0;divider.setAttribute('role','separator');divider.setAttribute('aria-label','채팅 영역 크기 조절');
 const tabs=document.createElement('div');tabs.className='r9-narrow-tabs';tabs.innerHTML='<button type="button" data-tab="work">간편업무</button><button type="button" data-tab="chat">직원채팅</button>';
 wrap.prepend(tabs);wrap.append(divider,aside);const select=head.querySelector('select');select.value=mode;
 function save(){try{storage.setItem(key,JSON.stringify({version:2,mode,width,height,baseWidth,opened}));}catch{feedback('채팅 배치 설정을 저장하지 못했습니다.');}}
 function feedback(text){let node=wrap.querySelector('.r9-dock-status');if(!node){node=document.createElement('p');node.className='r9-dock-status';node.setAttribute('role','status');wrap.append(node);}node.textContent=text;}
 function nativeLayout(){if(api.host)window.chrome?.webview?.postMessage('quick-layout');}
 function mount(){if(mounted)return;mounted=true;let values={};try{values=JSON.parse(storage.getItem('refoum-fix67-style-v1:'+me.id)||'{}');}catch{}component=chat(content,{...api,embedded:true},me,{values,store(next){storage.setItem('refoum-fix67-style-v1:'+me.id,JSON.stringify(next));this.values=next;}},new URLSearchParams());}
 function recoverPopup(){if(popup&&!popup.closed){wrap.append(aside);const old=popup;popup=null;old.close();}else{popup=null;if(aside.parentNode!==wrap)wrap.append(aside);}}
 function paint(){wrap.dataset.dock=opened?mode:'closed';wrap.style.setProperty('--r9-chat-width',width+'px');wrap.style.setProperty('--r9-chat-height',height+'px');aside.hidden=!opened;divider.hidden=!opened||mode==='popup';select.value=mode;wrap.dataset.tab=wrap.dataset.tab||'work';save();head.querySelector('.r9-dock-grip').hidden=mode==='popup';divider.setAttribute('aria-orientation',mode==='bottom'?'horizontal':'vertical');}
 function place(next){if(!['right','left','bottom','popup'].includes(next))return false;const previous=mode;if(next==='popup'&&popup&&!popup.closed){popup.focus();return true;}if(next==='popup'){
   // Same DOM/controller is adopted; no second chat subscription or copy of drafts.
   const popupUrl=new URL('./chat-shell.html',import.meta.url).href;
   let target;try{target=window.open(popupUrl,'refoum-chat-'+me.id,'popup,width=420,height=540');}catch{}
   if(!target){select.value=previous;feedback('팝업이 차단되었습니다. 현재 채팅 배치를 유지합니다.');return false;}
   recoverPopup();popup=target;mode='popup';
   const adopt=()=>{if(popup!==target||target.closed)return;const doc=target.document;doc.documentElement.style.cssText=document.documentElement.style.cssText;doc.body.replaceChildren(aside);target.addEventListener('beforeunload',()=>{if(popup===target){popup=null;wrap.append(aside);opened=false;paint();nativeLayout();}},{once:true});target.focus();};
   try{if(target.document.readyState==='complete'&&target.location.href===popupUrl)adopt();else target.addEventListener('load',adopt,{once:true});}catch{feedback('팝업 연결을 확인해 주세요.');}
  }else{recoverPopup();mode=next;wrap.append(aside);}paint();save();nativeLayout();return true;}
 function show(){if(opened){opened=false;recoverPopup();paint();nativeLayout();return;}mount();opened=true;wrap.dataset.tab='chat';if(!place(mode)){mode='right';paint();nativeLayout();}}
 head.querySelector('[data-r9-settings]').addEventListener('click',()=>component?.openSettings());
 select.addEventListener('change',()=>place(select.value));head.querySelector('[data-r9-close]').addEventListener('click',()=>{opened=false;recoverPopup();paint();nativeLayout();});
 tabs.addEventListener('click',e=>{if(e.target.dataset.tab)wrap.dataset.tab=e.target.dataset.tab;});
 const zones=document.createElement('div');zones.className='r9-chat-zones';zones.hidden=true;zones.innerHTML='<span data-dock="left">左 왼쪽</span><span data-dock="right">오른쪽</span><span data-dock="bottom">하단</span>';wrap.append(zones);
 head.querySelector('.r9-dock-grip').addEventListener('dragstart',e=>{dragging=true;e.stopPropagation();e.dataTransfer.setData('application/x-refoum-chat-layout','dock');e.dataTransfer.effectAllowed='move';zones.hidden=false;});
 head.querySelector('.r9-dock-grip').addEventListener('dragend',()=>{dragging=false;zones.hidden=true;});zones.addEventListener('dragover',e=>{if(dragging&&e.target.dataset.dock){e.preventDefault();e.stopPropagation();}});zones.addEventListener('drop',e=>{if(!dragging||!e.target.dataset.dock)return;e.preventDefault();e.stopPropagation();dragging=false;zones.hidden=true;place(e.target.dataset.dock);});
 let resize;
 divider.addEventListener('pointerdown',e=>{if(e.button!==0)return;resize={x:e.clientX,y:e.clientY,width,height};divider.setPointerCapture(e.pointerId);e.preventDefault();});
 divider.addEventListener('pointermove',e=>{if(!resize)return;if(mode==='bottom')height=Math.min(720,Math.max(300,resize.height+resize.y-e.clientY));else width=Math.min(560,Math.max(280,resize.width+(mode==='left'?e.clientX-resize.x:resize.x-e.clientX)));paint();});
 divider.addEventListener('pointerup',()=>{if(!resize)return;resize=null;save();nativeLayout();});divider.addEventListener('pointercancel',()=>{resize=null;});
 divider.addEventListener('keydown',e=>{if(!['ArrowLeft','ArrowRight','ArrowUp','ArrowDown'].includes(e.key))return;e.preventDefault();if(mode==='bottom')height=Math.max(300,Math.min(720,height+(e.key==='ArrowUp'?20:-20)));else width=Math.max(280,Math.min(560,width+(e.key==='ArrowLeft'?20:-20)));paint();save();nativeLayout();});
 window.refoumFix67QuickSize=()=>({width:opened&&['right','left'].includes(mode)?baseWidth+width+6:baseWidth,height:Math.ceil((wrap.querySelector(':scope > .titlebar')?.getBoundingClientRect().height||0)+(opened&&mode==='bottom'?shell.getBoundingClientRect().height+height+6:Math.max(shell.getBoundingClientRect().height,opened&&mode!=='popup'?height:0)))});
 addEventListener('pagehide',()=>{if(popup&&!popup.closed)popup.close();},{once:true});paint();queueMicrotask(()=>{const common=shell.querySelector('.titlebar');if(common){common.classList.add('r10-shared-header');wrap.prepend(common);}if(saved?.opened&&mode!=='popup')show();nativeLayout();});return {show};
}
