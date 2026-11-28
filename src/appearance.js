/* Appearance-only preferences. No patient data, commands, HTML or executable CSS.
 * Presets are suggestions, not status colors. Status colors are deliberately fixed.
 */
(function(root){'use strict';
const KEY='pt-board-appearance-v15';
const PRESETS=Object.freeze([
 {id:'radiology',name:'방사선실 공통',accent:'#246e62',tint:'#eef1f5'},
 {id:'blue',name:'클리닉 블루',accent:'#2563eb',tint:'#6696d8'},
 {id:'mint',name:'민트 그린',accent:'#087e70',tint:'#68a999'},
 {id:'violet',name:'라벤더',accent:'#7653ba',tint:'#a295c7'},
 {id:'sand',name:'웜 베이지',accent:'#926523',tint:'#b69c73'},
 {id:'slate',name:'슬레이트',accent:'#526780',tint:'#8c9bab'},
 {id:'rose',name:'로즈',accent:'#b34669',tint:'#ca90a5'}
].map(Object.freeze));
const DEFAULTS=Object.freeze({preset:'radiology',accent:'#246e62',tint:'#eef1f5',mode:'system',cardStyle:'soft',radius:12,density:'compact',contrast:'normal',logoColorMode:'theme',logoColor:'#234d42',headingStyle:'brand',menuFill:'tint',menuColor:'#ffffff'});
const oneOf=(v,a,f)=>a.includes(v)?v:f;
const hex=(v,f)=>typeof v==='string'&&/^#[0-9a-f]{6}$/i.test(v)?v.toLowerCase():f;
function normalize(p){p=p&&typeof p==='object'&&!Array.isArray(p)?p:{};const base=PRESETS.find(x=>x.id===p.preset)||PRESETS[0];return {
 menuFill:oneOf(p.menuFill,['tint','surface','white','custom'],'tint'),menuColor:hex(p.menuColor,'#ffffff'),
 preset:oneOf(p.preset,PRESETS.map(p=>p.id).concat('custom'),'radiology'),accent:hex(p.accent,base.accent),tint:hex(p.tint,base.tint),
 mode:oneOf(p.mode,['light','dark','system'],'system'),cardStyle:oneOf(p.cardStyle,['soft','flat','outline'],'soft'),
 radius:oneOf(p.radius,[4,12,20],12),density:oneOf(p.density,['compact','standard','comfortable'],'compact'),contrast:oneOf(p.contrast,['normal','high'],'normal'),
 logoColorMode:oneOf(p.logoColorMode,['theme','custom','original'],'theme'),logoColor:hex(p.logoColor,'#234d42'),headingStyle:oneOf(p.headingStyle,['brand','clean','strong'],'brand')
};}
function rgb(c){return [1,3,5].map(i=>parseInt(c.slice(i,i+2),16));}
function mix(a,b,t){const x=rgb(a),y=rgb(b);return '#'+x.map((v,i)=>Math.round(v*(1-t)+y[i]*t).toString(16).padStart(2,'0')).join('');}
function luminance(c){const a=rgb(c).map(v=>{v/=255;return v<=.04045?v/12.92:((v+.055)/1.055)**2.4;});return .2126*a[0]+.7152*a[1]+.0722*a[2];}
function ratio(a,b){const x=luminance(a),y=luminance(b);return (Math.max(x,y)+.05)/(Math.min(x,y)+.05);}
function contrastColor(color,bg,min=4.5){if(ratio(color,bg)>=min)return color;const end=ratio('#000000',bg)>ratio('#ffffff',bg)?'#000000':'#ffffff';for(let i=1;i<=100;i++){const c=mix(color,end,i/100);if(ratio(c,bg)>=min)return c;}return end;}
function tokens(input,systemDark=false){const p=normalize(input),dark=p.mode==='dark'||p.mode==='system'&&systemDark,high=p.contrast==='high';
 const radio=p.preset==='radiology';
 const surface=radio?(dark?'#222a34':'#eef1f5'):dark?'#182230':'#ffffff',bg=radio?(dark?'#222a34':'#eef1f5'):dark?mix('#0d1521',p.tint,.07):mix('#ffffff',p.tint,.085),raised=radio?(dark?'#283340':'#f5f7fa'):dark?'#202e40':mix('#ffffff',p.tint,.045);
 const text=radio?(dark?'#e4edf4':'#253b42'):dark?'#edf3fc':'#182b43',muted=radio?(dark?'#a1b0be':'#647681'):dark?'#b9c9df':'#536780',soft=radio?(dark?'#293c3e':'#dfe9e8'):dark?mix(surface,p.accent,.17):mix('#ffffff',p.accent,.09);
 const accent=radio&&dark?'#75c6b3':p.accent;
 const primary=contrastColor(accent,'#ffffff'),accentText=contrastColor(accent,dark?[surface,raised,soft].sort((a,b)=>luminance(b)-luminance(a))[0]:surface,high?7:4.5);
 const baseLogo=p.logoColorMode==='original'?(dark?'#ffffff':high?'#171918':'#234d42'):p.logoColorMode==='custom'?p.logoColor:p.accent;
 const brandLogoColor=contrastColor(baseLogo,surface,high?7:4.5);
 const brandInk=ratio('#ffffff',brandLogoColor)>=4.5?'#ffffff':'#172330';
 const headingMeta=p.headingStyle==='clean'?['700','-.025em']:p.headingStyle==='strong'?['900','-.060em']:['820','-.045em'];
 const menuBg=p.menuFill==='white'?'#ffffff':p.menuFill==='surface'?surface:p.menuFill==='custom'?p.menuColor:soft;
 const menuText=contrastColor(text,menuBg),menuBorder=contrastColor(muted,menuBg,3);
 return {dark,vars:{
 '--menu-bg':menuBg,'--menu-text':menuText,'--menu-border':menuBorder,
 '--bg':bg,'--surface':surface,'--surface-raised':raised,'--surface-soft':soft,'--text':text,'--muted':contrastColor(muted,surface,high?7:4.5),
 '--rf-accent':accentText,'--blue':primary,'--blue-dark':mix(primary,'#000000',.15),'--accent-text':accentText,'--accent-border':contrastColor(p.accent,surface,3),
 '--navy':dark?'#091321':mix('#142a43',p.accent,.12),'--nav-active':mix('#142a43',p.accent,.38),'--nav-text':'#c7d8ed',
 '--line':high?(dark?'#a0b1c9':'#687e98'):radio?(dark?'#3c4754':'#d9e1e9'):(dark?'#40526b':mix('#c6d1df',p.tint,.07)),
 '--green':dark?'#7be3b5':'#116840','--good-bg':dark?'#15382e':'#eaf7f0','--good-line':dark?'#3b8a6a':'#91bda7',
 '--red':dark?'#ff9eb5':'#b22043','--danger-bg':dark?'#452534':'#fff0f4','--danger-line':dark?'#b46b83':'#db9aad',
 '--orange':dark?'#ffd080':'#855510','--warning-bg':dark?'#3d3220':'#fff7e7','--warning-line':dark?'#9c7e45':'#d9bd80',
 '--radius':p.radius+'px','--control-radius':Math.min(p.radius,10)+'px','--card-border-width':p.cardStyle==='outline'||high?'2px':'1px',
 '--shadow':p.cardStyle==='soft'?(dark?'0 5px 16px #00000026':'0 5px 18px #193d7512'):'none',
 '--focus-ring':contrastColor(p.accent,surface,3),
 '--brand-logo-color':brandLogoColor,'--brand-icon-bg':brandLogoColor,'--brand-icon-fg':brandInk,
 '--brand-heading-color':brandLogoColor,'--brand-heading-weight':headingMeta[0],'--brand-heading-spacing':headingMeta[1]
 }};
}
function preset(id,current={}){const found=PRESETS.find(p=>p.id===id);if(!found)throw Error('알 수 없는 색상 프리셋입니다.');return normalize({...current,preset:id,accent:found.accent,tint:found.tint});}
function serialize(p){return JSON.stringify({type:'CARE_BOARD_APPEARANCE',version:1,settings:normalize(p)},null,2);}
function parse(text){if(typeof text!=='string'||text.length>16384)throw Error('테마 설정 파일은 16KB 이내여야 합니다.');let v;try{v=JSON.parse(text);}catch{throw Error('올바른 JSON 테마 파일이 아닙니다.');}
 if(!v||v.type!=='CARE_BOARD_APPEARANCE'||v.version!==1||!v.settings||typeof v.settings!=='object'||Array.isArray(v.settings))throw Error('CARE BOARD 테마 설정 파일만 가져올 수 있습니다. 환자 백업 파일은 선택하지 마세요.');
 if(Object.keys(v).some(k=>!['type','version','settings'].includes(k))||Object.keys(v.settings).some(k=>!Object.hasOwn(DEFAULTS,k)))throw Error('알 수 없는 항목이 있는 테마 파일입니다.');
 const originalKeys=['preset','accent','tint','mode','cardStyle','radius','density','contrast'];
 if(originalKeys.some(k=>!Object.hasOwn(v.settings,k)))throw Error('테마 설정 파일에 필수 항목이 없습니다.');
 const normalized=normalize(v.settings);for(const k of Object.keys(v.settings)){if(v.settings[k]!==normalized[k])throw Error('지원하지 않는 테마 설정값: '+k);}return normalized;
}
function upgradeDefault(input){const p=normalize(input);return !input||p.preset==='blue'&&p.accent==='#2563eb'&&p.tint==='#6696d8'?preset('radiology',p):p;}
function readSettings(storage){try{const saved=JSON.parse(storage.getItem(KEY)||'null');let p=normalize(saved);if(!storage.getItem('pt-radiology-visual-r4')){p=upgradeDefault(saved);storage.setItem(KEY,JSON.stringify(p));storage.setItem('pt-radiology-visual-r4','1');}return p;}catch{return normalize();}}
function applyRoot(root,input,systemDark=false){const p=normalize(input),t=tokens(p,systemDark);Object.entries(t.vars).forEach(([key,value])=>root.style.setProperty(key,value));Object.assign(root.dataset,{theme:t.dark?'dark':'light',appearancePreset:p.preset,cardStyle:p.cardStyle,density:p.density,contrast:p.contrast,logoColorMode:p.logoColorMode,headingStyle:p.headingStyle});root.style.colorScheme=t.dark?'dark':'light';return t;}
const RADIOLOGY_KEY='pt-board-radiology-appearance-v16';
function readRadiologySettings(storage){
 try{const p=JSON.parse(storage.getItem(RADIOLOGY_KEY)||'null');if(p)return normalize(p);}catch{}
 return readSettings(storage);
}
const api={RADIOLOGY_KEY,readRadiologySettings,readSettings,applyRoot,upgradeDefault,KEY,PRESETS,DEFAULTS,normalize,hex,mix,luminance,ratio,contrastColor,tokens,preset,serialize,parse};
if(typeof module!=='undefined'&&module.exports)module.exports=api;else root.PTAppearance=api;
})(typeof window!=='undefined'?window:globalThis);

// Standalone radiology uses the same renderer with its own preferences.
(function(){if(typeof window==='undefined'||typeof document==='undefined'||!document.documentElement?.hasAttribute('data-refoum-radiology'))return;const A=window.PTAppearance;let storage;try{if(document.documentElement.hasAttribute('data-refoum-preview')){const mode=new URLSearchParams(location.search).get('theme'),values=new Map();if(['light','dark','system'].includes(mode))values.set(A.KEY,JSON.stringify(A.normalize({preset:'radiology',mode})));storage={getItem:key=>values.get(key)??null,setItem:(key,value)=>values.set(key,value)};}else storage=window.localStorage;}catch{storage={getItem:()=>null,setItem:()=>{}};}const media=window.matchMedia?.('(prefers-color-scheme: dark)');let preferences=A.readRadiologySettings(storage);function paint(){A.applyRoot(document.documentElement,preferences,!!media?.matches);const control=document.getElementById('workspaceTheme');if(control)control.value=preferences.mode;}
function mount(){paint();document.getElementById('workspaceTheme')?.addEventListener('change',event=>{preferences=A.normalize({...preferences,mode:event.target.value});try{storage.setItem(A.RADIOLOGY_KEY,JSON.stringify(preferences));}catch{}paint();});}
window.addEventListener('storage',event=>{if(event.key===A.RADIOLOGY_KEY||event.key===A.KEY||event.key===null){preferences=A.readRadiologySettings(storage);paint();}});media?.addEventListener?.('change',paint);paint();if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',mount,{once:true});else mount();})();
