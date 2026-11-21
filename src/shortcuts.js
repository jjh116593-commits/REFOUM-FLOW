/* Two-stroke shortcuts: no OS/browser modifier combinations are captured. */
(function(root){'use strict';
const ITEMS=[
 {id:'register',label:'환자 등록 · 입실 대기',key:'R',permission:'edit',action:'queue',focus:'#queueChart'},
 {id:'call',label:'환자 호출 알림',key:'C',permission:'call',action:'work-call'},
 {id:'search',label:'환자 검색 · 이력',key:'F',permission:'view',action:'history',focus:'#historyQuery'},
 {id:'waiting',label:'대기 환자 검색',key:'Q',permission:'edit',action:'queue',focus:'#queuePatientQuery'},
 {id:'appointments',label:'오늘 예약',key:'A',permission:'view',action:'appointments'},
 {id:'records',label:'일일 치료 기록',key:'D',permission:'view',action:'report'},
 {id:'therapy',label:'물리치료실 화면',key:'1',permission:'view',mode:'board'},
 {id:'manual',label:'도수치료실 화면',key:'2',permission:'view',mode:'manual'},
 {id:'frontdesk',label:'안내데스크 화면',key:'3',permission:'view',mode:'frontdesk'},
 {id:'palette',label:'빠른 실행창',key:'P',permission:'view',action:'work-palette'},
 {id:'queue-nav',label:'대기목록 키보드 조작',key:'W',permission:'view',action:'work-queue-nav'},
 {id:'practice',label:'단축키 연습',key:'T',permission:'view',action:'work-shortcut-practice'},
 {id:'help',label:'단축키 안내 · 설정',key:'H',permission:'view',action:'work-shortcuts'}
];
const KEYS='ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789'.split('');
function normalize(raw){const r=raw&&typeof raw==='object'?raw:{};const bindings={},used=new Set();for(const x of ITEMS){let k=typeof r.bindings?.[x.id]==='string'?r.bindings[x.id]:x.key;if(!KEYS.includes(k)&&k!=='')k=x.key;if(k&&used.has(k))k='';bindings[x.id]=k;if(k)used.add(k);}return {enabled:r.enabled!==false,bindings,showHints:r.showHints!==false,afterRegister:['next','call','assign'].includes(r.afterRegister)?r.afterRegister:'next'};}
function validate(bindings){const used=new Set();for(const x of ITEMS){const k=bindings[x.id];if(k!==''&&!KEYS.includes(k))throw Error('영문 A~Z 또는 숫자 0~9만 선택하세요.');if(k&&used.has(k))throw Error('같은 키를 두 기능에 지정할 수 없습니다: '+k);if(k)used.add(k);}return true;}
function editable(el){return !!el&&(!!el.isContentEditable||!!el.closest?.('input,textarea,select,[contenteditable]:not([contenteditable="false"]),[role="textbox"],[role="combobox"],[role="searchbox"]'));}
function createMachine(){let until=0;return {reset(){until=0;},feed(e,context,prefs,now=Date.now()){
 if(!prefs.enabled||context.blocked||editable(e.target)||e.defaultPrevented||e.repeat||e.isComposing||e.keyCode===229||e.ctrlKey||e.metaKey||e.altKey||e.shiftKey||e.getModifierState?.('AltGraph')){until=0;return null;}
 if(e.key==='Escape'){until=0;return null;}
 const key=/^Key[A-Z]$/.test(e.code)?e.code.slice(3):/^Digit[0-9]$/.test(e.code)?e.code.slice(5):'';
 if(!key){until=0;return null;}
 if(until&&now<=until){until=0;const item=ITEMS.find(x=>prefs.bindings[x.id]===key);return item?{type:'action',item}:{type:'cancel'};}
 until=0;if(key==='G'){until=now+1800;return {type:'prefix'};}return null;
 }};}
function preset(role,current){if(!['frontdesk','therapy','manual'].includes(role))throw Error('업무 역할을 선택하세요.');const p=normalize();p.enabled=current?.enabled!==false;p.showHints=current?.showHints!==false;if(role!=='frontdesk')p.bindings.register='N';if(role==='manual')p.bindings.search='S';p.afterRegister=role==='frontdesk'?'call':'assign';validate(p.bindings);return p;}
function commands(query,items){const q=String(query||'').normalize('NFC').trim().toLocaleLowerCase().split(/\s+/).filter(Boolean);return items.filter(x=>q.every(k=>(x.label+' '+(x.tags||'')).toLocaleLowerCase().includes(k)));}
function moveSelection(ids,current,key){if(!ids.length)return '';let i=ids.indexOf(current);if(key==='Home')return ids[0];if(key==='End')return ids.at(-1);if(i<0)return ids[0];return ids[Math.max(0,Math.min(ids.length-1,i+(key==='ArrowUp'?-1:1)))];}
function practiceStep(stage,id){const steps=['register','call','queue-nav'];return steps[stage]===id?Math.min(3,stage+1):stage;}
const api={ITEMS,KEYS,normalize,validate,editable,createMachine,preset,commands,moveSelection,practiceStep};root.PTShortcuts=api;if(typeof module!=='undefined'&&module.exports)module.exports=api;
})(typeof globalThis!=='undefined'?globalThis:this);
