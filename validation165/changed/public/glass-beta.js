/* Local appearance preference only; no clinical data or network effects. */
(()=>{'use strict';
const KEY='refoum-flow-glass-design-v2', PHOTO='refoum-flow-glass-photo-v2', root=document.documentElement;
const backgrounds=['white','waves','custom'], defaultColor='#E9F1FB';
const validColor=value=>typeof value==='string'&&/^#[0-9a-f]{6}$/i.test(value);
const validPhoto=value=>typeof value==='string'&&value.length<=780000&&/^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/.test(value);
function photo(){try{const p=localStorage.getItem(PHOTO);return validPhoto(p)?p:'';}catch{return '';}}

const get=()=>{try{const p=JSON.parse(localStorage.getItem(KEY)||'{}');return {on:p?.on===true,reduce:p?.reduce===true,bg:backgrounds.includes(p?.bg)?p.bg:'white',color:validColor(p?.color)?p.color:defaultColor};}catch{return {on:false,reduce:false,bg:'white',color:defaultColor};}};
const less=()=>root.dataset.contrast==='high'||['(forced-colors:active)','(prefers-contrast:more)','(prefers-reduced-transparency:reduce)'].some(q=>matchMedia(q).matches);
const motion=matchMedia('(prefers-reduced-motion: reduce)');
const capable=CSS.supports('backdrop-filter','url("#x")')&&/(Chromium|Chrome|Edg)\//.test(navigator.userAgent);
const surfaces='#workNavSurface,.unified-sidebar,#r9Access,#flowDockCall,.mobile-nav,#glassDockPopover';
const NS='http://www.w3.org/2000/svg', lenses=new WeakMap(), keys=['on','reduce'];
let svg=null,uid=0,raf=0,obs=null,photoEpoch=0;
const v=(tag,props)=>{const d=document.createElementNS(NS,tag);Object.entries(props).forEach(([k,x])=>d.setAttribute(k,x));return d;};
function refract(el,rect){
 if(!svg){svg=v('svg',{width:0,height:0,'aria-hidden':true});svg.classList.add('liquid-defs');document.body.append(svg);}
 let m=lenses.get(el);
 if(!m){
  const id='flow-liquid-lens-'+(++uid);
  const filter=v('filter',{id,filterUnits:'objectBoundingBox',primitiveUnits:'objectBoundingBox',x:0,y:0,width:1,height:1,'color-interpolation-filters':'sRGB'});
  const image=v('feImage',{x:0,y:0,width:1,height:1,result:'rimmap',preserveAspectRatio:'none'});
  filter.append(image,v('feDisplacementMap',{in:'SourceGraphic',in2:'rimmap',scale:'.24',xChannelSelector:'R',yChannelSelector:'G'}));
  svg.append(filter);m={image,filter,w:0,h:0};lenses.set(el,m);
  const s=el.localName==='dialog';
  el.style.setProperty('--flow-liquid-lens',`url("#${id}") saturate(${s?104:112}%)`);
  if(obs)obs.observe(el);
 }
 const w=Math.round(rect.width),h=Math.round(rect.height);
 if(m.w===w&&m.h===h)return;
 const bw=Math.max(24,Math.min(320,Math.round(w*.52))),bh=Math.max(24,Math.min(360,Math.round(h*.52)));
 const c=document.createElement('canvas');c.width=bw;c.height=bh;
 const x=c.getContext('2d');if(!x)return;
 const d=x.createImageData(bw,bh),a=d.data;
 const rr=Math.min(w/2,h/2,Math.max(9,parseFloat(getComputedStyle(el).borderTopRightRadius)||20));
 const beam=w<500?14:10, rim=19;
 for(let j=0,i=0;j<bh;j++){const y=(j+.5)*h/bh-h/2,yy=Math.abs(y)-(h/2-rr);
  for(let k=0;k<bw;k++,i+=4){const z=(k+.5)*w/bw-w/2,xx=Math.abs(z)-(w/2-rr);
   const bx=Math.max(0,xx),by=Math.max(0,yy),l=Math.hypot(bx,by),distance=rr-l-Math.min(0,Math.max(xx,yy));
   const b=distance< -2?0:beam*Math.pow(Math.max(0,Math.min(1,1-distance/rim)),1.6),dx=l?bx/l:xx>yy?1:0,dy=l?by/l:yy>=xx?1:0;
   a[i]=128+255*Math.max(-.49,Math.min(.49,-Math.sign(z)*dx*b/(w*.24)));
   a[i+1]=128+255*Math.max(-.49,Math.min(.49,-Math.sign(y)*dy*b/(h*.24)));a[i+2]=128;a[i+3]=255;
  }
 }
 x.putImageData(d,0,0);m.image.setAttribute('href',c.toDataURL('image/png'));m.w=w;m.h=h;el.dataset.glassLens='on';
}
function syncLenses(){
 raf=0;const p=get();
 if(!p.on||p.reduce||less()||!capable||!document.body)return;
 svg?.querySelectorAll('filter').forEach(f=>{if(!document.querySelector('[style*="'+f.id+'"]'))f.remove();});
 document.querySelectorAll(surfaces).forEach(el=>{
  const r=el.getBoundingClientRect();if(r.width>1&&r.height>1)refract(el,r);
 });
}
function request(){if(!raf&&root.classList.contains('liquid-beta')&&!root.classList.contains('liquid-reduced'))raf=requestAnimationFrame(syncLenses);}
function clearLenses(){
 if(raf){cancelAnimationFrame(raf);raf=0;}
 obs?.disconnect();
 document.querySelectorAll('[data-glass-lens]').forEach(el=>{el.style.removeProperty('--flow-liquid-lens');delete el.dataset.glassLens;lenses.delete(el);});
 svg?.remove();svg=null;
}
function sync(){
 const p=get();root.classList.toggle('liquid-beta',p.on);root.classList.toggle('liquid-reduced',p.reduce||less());root.classList.toggle('liquid-lite',!capable);
 if(p.on){
  root.dataset.flowGlassBg=p.bg;
  root.style.setProperty('--flow-glass-custom',p.color);
  const img=p.bg==='custom'?photo():'';
  if(img)root.style.setProperty('--flow-glass-photo','url("'+img+'")');else root.style.removeProperty('--flow-glass-photo');
 }else{
  delete root.dataset.flowGlassBg;root.style.removeProperty('--flow-glass-custom');root.style.removeProperty('--flow-glass-photo');
 }
 document.querySelectorAll('.liquid-options').forEach(section=>{
  section.querySelectorAll('[data-liquid-pref]').forEach(b=>{if(keys.includes(b.dataset.liquidPref))b.checked=p[b.dataset.liquidPref];if(b.dataset.liquidPref==='reduce')b.disabled=!p.on;});
  const fields=section.querySelector('[data-liquid-bg-fields]');if(!fields)return;
  fields.hidden=!p.on;fields.querySelector('[data-liquid-background]').value=p.bg;
  const custom=fields.querySelector('[data-liquid-custom]');custom.hidden=p.bg!=='custom';
  custom.querySelector('[data-liquid-accent]').value=p.color;
  custom.querySelector('[data-liquid-reset-photo]').disabled=!photo();
 });
 if(!p.on||p.reduce||less())clearLenses();else request();
}
function toggle(key,on){
 if(!keys.includes(key)&&!(key==='bg'&&backgrounds.includes(on))&&!(key==='color'&&validColor(on)))return false;
 try{localStorage.setItem(KEY,JSON.stringify({...get(),[key]:keys.includes(key)?on===true:on}));sync();return true;}catch{sync();return false;}
}
function settings(){
 const p=get();
 return '<section class="screen-settings-group liquid-options"><h3>리퀴드 글래스 <small>베타</small></h3><label class="checkbox-line"><input type="checkbox" data-liquid-pref="on" '+(p.on?'checked':'')+'>리퀴드 글래스 베타</label><label class="checkbox-line"><input type="checkbox" data-liquid-pref="reduce" '+(p.reduce?'checked':'')+' '+(p.on?'':'disabled')+'>투명도 줄이기</label><p class="small">끄면 바로 기존 디자인으로 돌아갑니다. 호출·치료·편집 중인 내용은 그대로 유지됩니다.</p>'+backgroundSettings(p)+'<p class="small liquid-save-status" role="status"></p></section>';
}
function backgroundSettings(p){
 return '<fieldset data-liquid-bg-fields '+(p.on?'':'hidden')+'><legend>베타 배경 · 이 기기 전용</legend><label>배경 선택<select data-liquid-background><option value="white" '+(p.bg==='white'?'selected':'')+'>펄 화이트 (기본)</option><option value="waves" '+(p.bg==='waves'?'selected':'')+'>푸른 물결</option><option value="custom" '+(p.bg==='custom'?'selected':'')+'>직접 지정</option></select></label><div data-liquid-custom '+(p.bg==='custom'?'':'hidden')+'><label>배경색<input type="color" data-liquid-accent value="'+p.color+'"></label><label>배경 이미지 (선택)<input type="file" data-liquid-photo accept="image/jpeg,image/png,image/webp"></label><button type="button" class="btn small" data-liquid-reset-photo '+(photo()?'':'disabled')+'>이미지 지우기</button><p class="small">사진은 이 브라우저에만 저장됩니다. 환자 정보가 있는 이미지는 선택하지 마세요.</p></div></fieldset>';
}
const status=(node,value)=>{const el=node.closest('.liquid-options')?.querySelector('.liquid-save-status');if(el)el.textContent=value;};
async function savePhoto(node){
 const f=node.files?.[0];if(!f)return;
 const turn=++photoEpoch;
 try{
  if(!['image/png','image/jpeg','image/webp'].includes(f.type)||f.size>8*1024*1024)throw Error('JPG·PNG·WebP 이미지를 8MB 이하로 선택하세요.');
  if(typeof createImageBitmap!=='function')throw Error('이 브라우저에서는 배경 사진을 지원하지 않습니다.');
  const img=await createImageBitmap(f,{resizeWidth:1200,resizeQuality:'medium'});
  let data;
  try{
   const ratio=Math.min(1,1200/Math.max(img.width,img.height)),canvas=document.createElement('canvas');
   canvas.width=Math.max(1,Math.round(img.width*ratio));canvas.height=Math.max(1,Math.round(img.height*ratio));const ctx=canvas.getContext('2d',{alpha:false});
   if(!ctx)throw Error('이미지를 처리하지 못했습니다.');ctx.fillStyle='#fff';ctx.fillRect(0,0,canvas.width,canvas.height);ctx.drawImage(img,0,0,canvas.width,canvas.height);
   data=canvas.toDataURL('image/jpeg',.76);
  }finally{img.close?.();}
  if(turn!==photoEpoch||!get().on||get().bg!=='custom')return;
  if(!validPhoto(data))throw Error('이미지가 너무 큽니다. 더 작은 사진을 선택하세요.');
  try{localStorage.setItem(PHOTO,data);}catch{throw Error('이 기기에 사진을 저장하지 못했습니다.');}
  sync();status(node,'이 기기에 배경 사진을 저장했습니다.');
 }catch(error){if(turn===photoEpoch)status(node,error.message||'이미지를 읽지 못했습니다.');}
 finally{node.value='';}
}
document.addEventListener('click',e=>{
 const b=e.target.closest?.('[data-liquid-reset-photo]');if(!b)return;
 ++photoEpoch;
 try{localStorage.removeItem(PHOTO);sync();status(b,'배경 사진을 지웠습니다.');}catch{status(b,'이 기기의 사진을 지우지 못했습니다.');}
});
document.addEventListener('change',e=>{
 const source=e.target;
 if(source.matches?.('[data-liquid-background],[data-liquid-accent]')){
  ++photoEpoch;const key=source.matches('[data-liquid-background]')?'bg':'color';
  const ok=toggle(key,source.value);status(source,ok?'':'이 브라우저에서 설정을 저장하지 못했습니다.');return;
 }
 if(source.matches?.('[data-liquid-photo]')){void savePhoto(source);return;}
 const b=source.closest?.('[data-liquid-pref]');if(!b)return;
 if(b.dataset.liquidPref==='on')++photoEpoch;
 const ok=toggle(b.dataset.liquidPref,b.checked),out=b.closest('.liquid-options')?.querySelector('.liquid-save-status');
 if(out)out.textContent=ok?'':'이 브라우저에서 설정을 저장하지 못했습니다.';
 if(ok&&b.dataset.liquidPref==='on')window.dispatchEvent(new Event('refoum-liquid-layout'));
 if(ok&&e.isTrusted&&typeof window.refoumNativeGlassDesignV2==='function'){
  const config=get();window.refoumNativeGlassDesignV2(config.on,config.reduce);
 }
});
document.addEventListener('pointermove',e=>{
 if(!root.classList.contains('liquid-beta')||root.classList.contains('liquid-reduced')||motion.matches)return;
 const n=e.target.closest?.('#flowDockCall,#r9Access');if(!n)return;
 const r=n.getBoundingClientRect();
 n.style.setProperty('--liquid-light-x',(100*(e.clientX-r.left)/r.width)+'%');
 n.style.setProperty('--liquid-light-y',(100*(e.clientY-r.top)/r.height)+'%');
},{passive:true});
window.addEventListener('storage',e=>{
 if(e.key===KEY||e.key===PHOTO||e.key===null){
  const wasOn=root.classList.contains('liquid-beta');
  sync();if(wasOn!==get().on)window.dispatchEvent(new Event('refoum-liquid-layout'));
 }
});
window.addEventListener('resize',request,{passive:true});
for(const q of ['(forced-colors:active)','(prefers-contrast:more)','(prefers-reduced-transparency:reduce)'])matchMedia(q).addEventListener?.('change',sync);
function start(){
 obs=typeof ResizeObserver==='function'?new ResizeObserver(request):null;
 new MutationObserver(sync).observe(root,{attributes:true,attributeFilter:['data-contrast']});
 matchMedia('(prefers-color-scheme:dark)').addEventListener?.('change',()=>root.dataset.liquidSystemDark=String(matchMedia('(prefers-color-scheme:dark)').matches));
 root.dataset.liquidSystemDark=String(matchMedia('(prefers-color-scheme:dark)').matches);
 sync();if(get().on)window.dispatchEvent(new Event('refoum-liquid-layout'));
}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',start,{once:true});else start();
window.RefoumLiquidAppearance=Object.freeze({get,settings,request});
})();

// Compact controls in pearl mobile only. Leave unsent input, server errors,
// connection health and delivery receipts visible when the tray is folded.
(()=>{
 function bind(){
  const status=document.querySelector('#workStatusSurface .work-status-line');
  if(status&&!status.querySelector('#workServerSummary,.rf-tools-switch')){
   const tools=document.createElement('button');tools.type='button';tools.className='rf-tools-switch';
   const paint=expanded=>{tools.textContent=expanded?'접기 ⌃':'더보기 ⌄';tools.setAttribute('aria-expanded',String(expanded))};
   paint(false);
   tools.addEventListener('click',()=>paint(tools.getAttribute('aria-expanded')!=='true'));
   status.append(tools);
   const call=document.createElement('button');call.type='button';call.className='rf-open-call';call.textContent='환자 호출';
   call.setAttribute('aria-controls','flowDockCall');
   call.addEventListener('click',()=>{
    const form=document.getElementById('flowDockCall');
    if(!form||form.hidden)return;
    const button=form.querySelector('.rf-dock-switch');
    if(button?.getAttribute('aria-expanded')==='false')button.click();
    form.querySelector('input')?.focus();
   });
   status.append(call);
  }
  const dock=document.getElementById('flowDockCall');
  if(dock&&!dock.querySelector('.rf-dock-switch')){
   const input=dock.querySelector('input');if(!input)return;
   const show=document.createElement('button');show.type='button';show.className='rf-dock-switch';
   const paint=expanded=>{
    show.setAttribute('aria-expanded',String(expanded));
    show.textContent=expanded?'호출창 접기':'환자 호출';
    if(expanded&&show.matches(':focus'))input.focus();else if(!expanded&&show.matches(':focus'))status?.querySelector('.rf-open-call')?.focus();
   };
   const canFold=()=>!input.value.trim()&&!input.readOnly&&!dock.querySelector('.flow-dock-expand[aria-expanded=true]');
   paint(!canFold());
   show.addEventListener('click',()=>{if(!canFold()){input.focus();return;}paint(show.getAttribute('aria-expanded')!=='true')});
   input.addEventListener('input',()=>{if(!canFold())paint(true)});
   dock.append(show);
  }
 }
 const start=()=>{bind();new MutationObserver(bind).observe(document.body,{childList:true})};
 if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',start,{once:true});else start();
})();
