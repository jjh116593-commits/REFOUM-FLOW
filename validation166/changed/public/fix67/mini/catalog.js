// Shared by both hosts. Game modules register metadata and lifecycle callbacks here.
export function catalogue(existing) {
 const registry=new Map();
 function register({id,name,modes,cover,order,status,launch,suspend,allowed=()=>true}){
  if(!id||registry.has(id))throw Error('중복된 게임');
  registry.set(id,{id,name,modes,cover,order,status,launch,suspend,allowed});
 }
 existing.forEach(register);
 return {register,entry:key=>registry.get(key),list:()=>Array.from(registry.values()).filter(x=>x.allowed()).sort((a,b)=>a.order-b.order)};
}
export function prefs(id) {
 let saved={};
 try{saved=JSON.parse(localStorage.getItem('rf-tools166:'+id)||'{}');}catch{}
 return {pin:'menu',flow:'menu',replay:'menu',order:['pin','flow','replay'],...saved};
}
export function storePrefs(id,data){
 const {pin,flow,replay,order}=data;
 localStorage.setItem('rf-tools166:'+id,JSON.stringify({pin,flow,replay,order}));
}
export function pushPrefs(channel,id,config,toolbar=prefs(id)){
 return channel.send({op:'travel',action:'prefs',nonce:crypto.randomUUID?.()||Array.from(crypto.getRandomValues(new Uint32Array(4))).join(''),prefs:{...toolbar,theme:config.theme||'cozy',sound:!!config.sound,reduced:!!config.reduced,auto:config.auto!==false}});
}
export function gameConfig(id){
 try{return JSON.parse(localStorage.getItem('refoum-mini-165:'+encodeURIComponent(id)+':config')||'{}');}catch{return {};}
}
export function applyRemote(id,remote){
 if(!remote)return;
 const {theme,sound,reduced,auto}=remote;
 const key='refoum-mini-165:'+encodeURIComponent(id)+':config';
 const before=gameConfig(id),after={...before,theme,sound,reduced,auto};
 if(JSON.stringify(before)!==JSON.stringify(after))localStorage.setItem(key,JSON.stringify(after));
 storePrefs(id,remote);
}
export function moveTabs(container,buttons){
 container.addEventListener('keydown',e=>{
  const tabs=buttons().filter(b=>!b.hidden&&!b.disabled),i=tabs.indexOf(e.target);
  if(i<0)return;
  const index={ArrowLeft:i-1,ArrowRight:i+1,Home:0,End:tabs.length-1}[e.key];
  if(index!=null){e.preventDefault();e.stopPropagation();const next=tabs[(index+tabs.length)%tabs.length];next.focus();next.click();}
 });
}

