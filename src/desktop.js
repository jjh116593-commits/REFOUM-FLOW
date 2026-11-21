/* OS-level notifications while the page is alive. Not background push scheduling.
 * Never includes patient name, chart number, body area, or free-text notes.
 * A banner click navigates only: it NEVER acknowledges a treatment. */
(function(root){'use strict';
function payload(alerts){
 const label=a=>a.bedLabel|| (Number.isInteger(a.bedNumber)?a.bedNumber+'번 베드':'베드 확인');
 const first=alerts[0];if(!first)return null;
 const lines=alerts.slice(0,3).map(a=>`${label(a)} · ${String(a.therapy||'치료').slice(0,55)}`);
 return {title:alerts.length===1?'치료 종료 · '+label(first):`치료 종료 · ${alerts.length}건`,
  body:lines.join('\n')+(alerts.length>3?`\n외 ${alerts.length-3}건`:'')+'\n현황판에서 환자·장비를 확인하세요.',
  ids:alerts.map(a=>a.id),bedNumber:Number.isInteger(first.bedNumber)?first.bedNumber:null};
}
class Manager {
 constructor(env,focus){this.env=env;this.focus=focus;this.enabled=false;this.generation=0;this.seen=new Set();this.handles=new Map();this.active=new Set();this.lastError='';this.lastAttempt=null;}
 get supported(){return !!(this.env.Notification&&this.env.isSecureContext&&this.env.location?.protocol!=='file:');}
 get permission(){return this.supported?this.env.Notification.permission:'unsupported';}
 async enable(){
  if(!this.supported)throw Error('바탕화면 알림은 서버 주소(HTTPS 또는 localhost)와 지원 브라우저가 필요합니다. HTML 파일을 직접 열지 마세요.');
  const result=await this.env.Notification.requestPermission();
  if(result!=='granted'){this.enabled=false;throw Error(result==='denied'?'브라우저에서 알림이 차단되었습니다. 주소창의 사이트 설정과 운영체제 알림 설정에서 허용하세요.':'알림 허용을 선택해야 바탕화면 팝업을 사용할 수 있습니다.');}
  this.enabled=true;this.lastError='';return result;
 }
 setEnabled(value){this.enabled=!!value;if(!this.enabled)this.clear();}
 async notify(p,isTest=false){
  if(!this.enabled||this.permission!=='granted'||!p)return false;
  const generation=this.generation,tag='care-board-desktop-'+(isTest?'test':p.ids[0]),options={body:p.body,tag,icon:'./icon-192.png',requireInteraction:true,renotify:false,silent:true,data:{bedNumber:p.bedNumber,careDesktop:true,test:isTest}};
  this.lastAttempt=Date.now();
  try{
   let handle;
   // Desktop browsers support the constructor and a direct click callback.
   try{handle=new this.env.Notification(p.title,options);handle.onclick=e=>{e?.preventDefault?.();if(generation!==this.generation)return;try{this.env.focus?.();}catch{}this.focus(p.bedNumber,isTest);handle.close();};handle.onerror=()=>{if(generation===this.generation)this.lastError='운영체제가 알림 표시를 거절했거나 표시 중 오류가 발생했습니다. 알림·집중 모드를 확인하세요.';};}
   catch(constructorError){
    // Mobile implementations may require showNotification on a service worker.
    const reg=await this.env.navigator?.serviceWorker?.getRegistration?.();
    if(generation!==this.generation||!this.enabled)return false;
    if(!reg?.showNotification)throw constructorError;
    await reg.showNotification(p.title,options);handle={close:()=>reg.getNotifications({tag}).then(list=>list.forEach(n=>n.close())).catch(()=>{})};
   }
   if(generation!==this.generation||!this.enabled||!isTest&&!p.ids.some(id=>this.active.has(id))){handle.close();return false;}
   this.handles.get(tag)?.handle.close();this.handles.set(tag,{handle,ids:p.ids,isTest});this.lastError='';return true;
  }catch(e){this.lastError='바탕화면 알림을 표시하지 못했습니다. 브라우저·운영체제 알림 권한을 확인하세요.';return false;}
 }
 sync(alerts){
  this.active=new Set(alerts.map(a=>a.id));
  for(const [tag,item]of this.handles){if(!item.isTest&&!item.ids.some(id=>this.active.has(id))){item.handle.close();this.handles.delete(tag);}}
  if(!this.enabled||this.permission!=='granted')return;
  const fresh=alerts.filter(a=>!this.seen.has(a.id));if(!fresh.length)return;
  fresh.forEach(a=>this.seen.add(a.id));void this.notify(payload(fresh));
  // Bound per-page memory without re-showing still-pending alerts.
  if(this.seen.size>4096)this.seen=new Set([...this.active,...[...this.seen].slice(-2048)]);
 }
 test(){return this.notify({title:'리포움 플로우 · 바탕화면 알림 시험',body:'다른 창을 보고 있어도 이 알림이 보이는지 확인하세요.\n클릭하면 현황판으로 돌아갑니다.',ids:['test'],bedNumber:null},true);}
 clear(){this.generation++;for(const x of this.handles.values())try{x.handle.close();}catch{}this.handles.clear();this.active.clear();this.seen.clear();}
}
const api={Manager,payload};if(typeof module!=='undefined'&&module.exports)module.exports=api;else root.PTDesktop=api;
})(typeof window!=='undefined'?window:globalThis);
