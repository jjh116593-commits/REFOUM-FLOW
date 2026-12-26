// The board uses existing FLOW entities, action routing and timer updates.
const BED_BOARD_KEY='refoum-bed-board-v1', GLASS_BED_BOARD_KEY='refoum-bed-board-glass-v2';
const bedBoardOverrides=new Map();
const bedBoardStatus={
 occupied:['사용 중','#F04444'],available:['사용 가능','#22B36D'],
 admitting:['입실 중','#168AF5'],cleaning:['정리 필요','#FFA51F'],review:['종료 확인','#FFA51F'],inactive:['비활성','#94A6B8']
};
const bedBoardDefaults={mode:'legacy',beds:'2',treatments:'2',shape:'auto',space:12,chart:true,treatmentBody:false};
function normalizeBedBoard(raw={}){
 return {
  mode:['legacy','summary','standard'].includes(raw.mode)?raw.mode:'legacy',
  beds:['auto','1','2','3','4'].includes(raw.beds)?raw.beds:'2',
  treatments:['auto','1','2','3','4'].includes(raw.treatments)?raw.treatments:'2',
  shape:['auto','square','tall','wide'].includes(raw.shape)?raw.shape:'auto',
  space:Math.min(16,Math.max(8,Number(raw.space)||12)),chart:raw.chart!==false,treatmentBody:raw.treatmentBody===true
 };
}
let bedBoardPrefs=bedBoardDefaults;
function loadBedBoard(){
 try{bedBoardPrefs=normalizeBedBoard(JSON.parse(deviceStorage.getItem(BED_BOARD_KEY)||'{"mode":"standard","beds":"2","shape":"tall","space":8}')||{});}catch{}
}
function betaBedLayout(){return typeof document!=='undefined' && !!document.documentElement?.classList?.contains('liquid-beta');}
function visibleBedPrefs(){
 if(!betaBedLayout())return bedBoardPrefs;
 try{const p=JSON.parse(deviceStorage.getItem(GLASS_BED_BOARD_KEY)||'null');if(p)return normalizeBedBoard(p);}catch{}
 return {...bedBoardPrefs,mode:'standard',beds:'2',shape:'tall'};
}
function bedBoardEnabled(prefs=visibleBedPrefs()){return prefs.mode!=='legacy'&&layout==='grid';}
function boardState(b,v,rows){
 if(!v)return b.readiness==='cleaning'?'cleaning':(b.readiness||'ready')==='ready'?'available':'inactive';
 if(state.alerts.some(a=>a.visitId===v.id&&!a.ackAt))return 'review';
 if(rows.some(t=>t.status!=='ready'))return 'occupied';
 return 'admitting';
}
function boardTherapyState(t){
 if(C.trackingMode(t)==='check')return C.checked(t)?['done','✓','시행 완료']:['waiting','대기','시행 대기'];
 if(t.status==='running'&&C.remaining(t,now())===0)return ['ended','종료','타이머 종료',true];
 if(t.status==='completed')return ['ended','종료','타이머 종료'];
 if(t.status==='stopped')return ['ended','중단','중도 종료'];
 if(t.status==='ready')return ['waiting','준비','치료 준비'];
 const clock=fmt(C.remaining(t,now()));
 return [t.status==='paused'?'waiting':'running',clock,t.status==='paused'?'일시정지':'남은 시간',true];
}
function wardNextRing188(t){
 const value=rb65Clock(t.plannedSec*1000);
 return `<div class="wardPlan"><div class="sgRing wardRing" style="--pct:0%"><small>시작 전</small><strong data-long="${value.length>5}">${value}</strong><span class="sgTreatment" title="${esc(t.label)}">${esc(t.label)}</span></div>
 <button type="button" class="rb-control wardStart" data-action="board-therapy-primary" data-rb65-primary="run" data-status="ready" ${sessionAttrs(t)} aria-label="${esc(t.label)} 다음 치료 시작">${icon('play')}다음 치료 시작</button></div>`;
}
function sageRing(t){
 const paused=t.status==='paused',remaining=C.remaining(t,now()),value=rb65Clock(remaining);
 const editable=userCan('edit'),pause=rb65Available(t,'pause',editable);
 const control=paused?rb65PrimaryHTML(t,editable):pause?rb65QuickButton(t,{id:'pause',label:true}):'';
 const pct=Math.max(0,Math.min(100,remaining/(t.plannedSec*10)));
 return `<div class="sgRing" data-phase="${window.RFSage?.phase(remaining,paused)||'normal'}" data-paused="${paused}" style="--pct:${pct}%" data-session="${esc(t.id)}"><strong data-sg-time data-long="${value.length>5}" data-remain="${esc(t.id)}" data-rb-treatment-status="${paused?'waiting':'running'}" aria-label="${paused?'일시정지':'남은 시간'}">${value}</strong><button type="button" class="sgTreatment" data-action="board-treatment-menu" ${sessionAttrs(t)} title="${esc(t.label)}">${esc(t.label)}</button>${control}</div>`;
}
function updateBedBoardTimer(el,t){
 if(el.hasAttribute('data-sg-time')){
  const rem=C.remaining(t,now()),value=rb65Clock(rem);
  const phase=window.RFSage?.phase(rem,t.status==='paused');
  if(phase&&el.parentElement.dataset.phase!==phase)el.parentElement.dataset.phase=phase;
  if(el.textContent!==value){el.textContent=value;el.dataset.long=String(value.length>5);
   el.parentElement.style.setProperty('--pct',Math.max(0,Math.min(100,rem/(t.plannedSec*10)))+'%');
   if(rem<=0){el.dataset.rbTreatmentStatus='ended';const pause=el.parentElement.querySelector('[data-rb65-quick]');if(pause)pause.disabled=true;}
  }
  return;
 }
 const [kind,raw,hint]=boardTherapyState(t),value=el.closest?.('.rb65-time')?rb65ClockText(t,raw):raw;
 if(el.textContent!==value)el.textContent=value;el.dataset.rbTreatmentStatus=kind;el.setAttribute('aria-label',hint);rb65UpdateProgress(el,t);
}
function boardTreatmentGlyph(t){
 const tone=/^#[0-9a-f]{6}$/i.test(t.color||'')?t.color:'#168af5';
 return `<span aria-hidden="true" class="rb-glyph" style="--rb-therapy:${tone}">${esc(C.therapyInitial(t.label))}</span>`;
}
function boardEffectiveFree(t){return !!(t.isFree||state.visits.find(v=>v.id===t.visitId)?.isFree);}
function boardFreeTarget(el){const t=state.sessions.find(t=>t.id===el.dataset.id&&t.visitId===el.dataset.visit),v=t&&state.visits.find(v=>v.id===t.visitId);return t&&v&&(!t.patientId||t.patientId===v.patientId)&&!v.dischargedAt&&!['removed','cancelled'].includes(t.status)&&state.beds.some(b=>b.visitId===v.id&&b.patientId===v.patientId)?{t,v}:null;}
function boardEditFree(el,fromMenu=false){const x=boardFreeTarget(el);if(!x||!userCan('edit')||work19Away||largeView||clientDirty||effInline||busy||($('#modal')?.open&&!fromMenu))return;if(x.v.isFree){if(fromMenu)showVisitFree(x.v.id);else toast('전체 Free 방문은 더보기의 방문 Free 설정에서 변경하세요.',true);return;}showSessionFree(x.t.id,!x.t.isFree);}
function boardFreeMenu(t){return `<button type="button" class="btn" data-action="board-treatment-free" ${sessionAttrs(t)}>${state.visits.find(v=>v.id===t.visitId)?.isFree?'전체 Free 설정':boardEffectiveFree(t)?'치료 Free 해제':'치료 Free 설정'}</button>`;}
// Fix65: treatment-specific appearance and actions; use existing audited mutations only.
const RB65_ACTIONS=[['record','기록','sheet'],['site','부위','bone'],['timer','시간','clock'],['pause','일시정지','pause'],['details','치료 상세','list']];
function rb65Default(){return {progress:true,rows:RB65_ACTIONS.map(([id])=>({id,place:'more',label:true}))};}
function rb65Normalize(raw){const d=rb65Default(),seen=new Set(),rows=[];for(const x of Array.isArray(raw?.rows)?raw.rows:[]){if(!x||!RB65_ACTIONS.some(r=>r[0]===x.id)||seen.has(x.id))continue;seen.add(x.id);rows.push({id:x.id,place:x.id!=='record'&&x.place==='direct'?'direct':'more',label:x.label!==false});}return {progress:raw?.progress!==false,rows:rows.concat(d.rows.filter(x=>!seen.has(x.id)))};}
function rb65StoreKey(){if(typeof authenticatedMode==='function'&&authenticatedMode())return currentUser?.id?'refoum-treatment-actions-v1:'+currentUser.id:'';return 'refoum-treatment-actions-v1:local';}
function rb65Store(){try{const key=rb65StoreKey(),data=key?JSON.parse(deviceStorage.getItem(key)||'{}'):{};return data&&typeof data==='object'&&!Array.isArray(data)?data:{};}catch{return {};}}
function rb65Scope(t,scoped=true){return (scoped?(typeof hyMode==='function'?hyMode():'therapy')+'|'+(typeof hyPlatform==='function'?hyPlatform():'web'):'common')+'|'+(t?.therapyId?'therapy:'+t.therapyId:'all');}
function rb65Prefs(t){const s=rb65Store();return rb65Normalize(s[rb65Scope(t)]||s[rb65Scope(t,false)]||s[rb65Scope(null)]||s[rb65Scope(null,false)]);}
function rb65Progress(t,at){if(C.trackingMode(t)!=='timer'||!Number.isFinite(t.plannedSec)||t.plannedSec<=0||!['ready','running','paused','completed','stopped'].includes(t.status)||t.serviceDetails?.kind==='spray'&&!t.serviceDetails.durationMinutes)return null;if(t.status==='ready')return 0;if(t.status==='completed')return 100;const used=C.elapsed(t,at);return Number.isFinite(used)?Math.max(0,Math.min(100,used/(t.plannedSec*1000)*100)):null;}
function rb65Clock(ms){const seconds=Math.ceil(Math.max(0,Number(ms)||0)/1000),pad=x=>String(x).padStart(2,'0');return seconds>=3600?`${pad(Math.floor(seconds/3600))}:${pad(Math.floor(seconds/60)%60)}:${pad(seconds%60)}`:`${pad(Math.floor(seconds/60))}:${pad(seconds%60)}`;}
function rb65ClockText(t,fallback){if(C.trackingMode(t)!=='timer'||(t.serviceDetails?.kind==='spray'&&!t.serviceDetails.durationMinutes))return fallback;if(t.status==='running'||t.status==='paused')return rb65Clock(C.remaining(t,now()));if(t.status==='completed')return '00:00';return fallback;}
function rb65PendingAlerts(t){return (state.alerts||[]).filter(a=>a.sessionId===t.id&&a.visitId===t.visitId&&!a.ackAt);}
function rb65Primary(t){if(C.trackingMode(t)==='check'){if(C.checked(t))return {id:'done',label:'완료',glyph:'check',tone:'done'};if(t.status==='ready')return {id:'perform',label:'대기',glyph:'check',tone:'waiting'};return {id:'record',label:'기록',glyph:'sheet',tone:'neutral'};}
 if(t.status==='ready')return {id:'run',label:'시작',glyph:'play',tone:'waiting'};
 if(t.status==='paused')return {id:'run',label:'재개',glyph:'play',tone:'waiting'};
 if(t.status==='running')return C.remaining(t,now())<=0?{id:'await',label:'종료',glyph:'clock',tone:'ended'}:{id:'stop',label:'종료',glyph:'check',tone:'running'};
 if(t.status==='completed')return rb65PendingAlerts(t).length?{id:'ack',label:'확인',glyph:'check',tone:'ended'}:{id:'confirmed',label:'완료',glyph:'check',tone:'confirmed'};
 return {id:'record',label:'기록',glyph:'sheet',tone:'neutral'};}
function rb65ActionSpec(t,id){return {record:[C.trackingMode(t)==='check'?'check-detail':'timer','기록','sheet'],site:['fix34-body','부위','bone'],timer:['timer','시간','clock'],pause:['reference-pause','일시정지','pause'],details:['board-therapy-full','치료 상세','list']}[id];}
function rb65Available(t,id,editable){if(id==='record')return true;if(!editable)return false;if(id==='details')return !['removed','cancelled'].includes(t.status);if(id==='site')return !(typeof workPrefs!=='undefined'&&workPrefs.privacy)&&!['removed','cancelled'].includes(t.status);if(id==='timer')return C.trackingMode(t)==='timer'&&['ready','running','paused'].includes(t.status);if(id==='pause')return C.trackingMode(t)==='timer'&&t.status==='running'&&C.remaining(t,now())>0;return false;}
function rb65QuickButton(t,row,preview=false){const [,label,glyph]=rb65ActionSpec(t,row.id);return `<button type="button" class="rb-control rb65-quick rb-control-${row.id}" data-rb65-quick="${row.id}" data-action="board-therapy-quick" ${sessionAttrs(t)} title="${label}" aria-label="${label}" ${preview?'disabled':''}>${icon(glyph)}${row.label?`<span>${label}</span>`:''}</button>`;}
function rb65PrimaryHTML(t,editable,preview=false){if(C.trackingMode(t)==='check'&&(C.checked(t)||t.status==='ready')&&typeof r9CheckMarkup==='function')return r9CheckMarkup(t,editable&&!preview);const v=preview&&t.status==='completed'&&C.trackingMode(t)==='timer'?{id:'ack',label:'확인',glyph:'check',tone:'ended'}:rb65Primary(t),label=esc(v.label);if(v.id==='record')return '';if(['done','confirmed','await'].includes(v.id))return `<span class="rb65-primary rb65-${v.tone} ${v.id==='confirmed'&&typeof r9Animation!=='undefined'&&Date.now()-(r9Animation.get(t.id)||0)<300?'r9-confirmed-animation':''}" title="${label}" aria-label="${label}">${icon(v.glyph)}<span>${label}</span></span>`;if(!editable)return '';const hint=v.id==='stop'?'중도 종료 사유 기록':v.id==='ack'?'이 치료 종료 알림 확인':v.id==='perform'?'실제 시행 확인':label;return `<button type="button" class="rb-control rb65-primary rb65-${v.tone}" data-action="board-therapy-primary" data-rb65-primary="${v.id}" data-status="${esc(t.status)}" ${sessionAttrs(t)} title="${hint}" aria-label="${hint}" ${preview?'disabled':''}>${icon(v.glyph)}<span>${label}</span></button>`;}
function rb65TimerHTML(t,status,prefs){const progress=prefs.progress?rb65Progress(t,now()):null;const chars=Math.max(5,rb65Clock(Math.max((Number(t.plannedSec)||0)*1000,Number(t.remainingMs)||0)).length);return `<div class="rb65-time" style="--rb65-time-chars:${chars}">${status}${progress===null?'':`<div class="rb65-progress" role="progressbar" aria-label="타이머 경과율" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${Math.round(progress)}" data-phase="${esc(t.status)}"><span style="width:${progress}%"></span></div>`}</div>`;}
function rb65UpdateProgress(el,t){const track=el.closest?.('.rb65-time')?.querySelector('.rb65-progress');if(track){const progress=rb65Progress(t,now());track.hidden=progress===null;if(progress!==null){track.setAttribute('aria-valuenow',String(Math.round(progress)));track.firstElementChild.style.width=progress+'%';track.dataset.phase=t.status==='running'&&C.remaining(t,now())<=0?'ended':t.status;}}}
function rb65Name(t,name,freeClass,freeHint){return `<button type="button" class="rb-treatment-name${freeClass}" data-rb-free-name="true" ${sessionAttrs(t)} title="${esc(name+freeHint+' · 더블클릭하여 Free 설정')}" aria-label="${esc(name+freeHint+' · Free 설정')}"><span>${esc(name)}</span></button>`;}
function rb65Body(t,preview=false,showBody=false){if(!showBody)return '';const body=String(t.treatmentBody??t.body??'').trim();if(!body||(!preview&&typeof workPrefs!=='undefined'&&workPrefs.privacy))return '';return `<button type="button" class="rb65-body" data-rb65-body="true" ${sessionAttrs(t)} title="${esc(body)}" aria-label="${esc('치료 부위: '+body)}" ${preview?'disabled':''}>${esc(body)}</button>`;}
function rb65Standard(t,glyph,name,freeClass,freeHint,status,prefs=rb65Prefs(t),preview=false,showBody=bedBoardPrefs.treatmentBody){const editable=userCan('edit');return `<li class="rb-treatment-row rb65-row ${C.trackingMode(t)==='check'?'r9-check-row':''}" data-session="${esc(t.id)}"><div class="rb-treatment-identity">${glyph}<div class="rb65-name-stack">${rb65Name(t,name,freeClass,freeHint)}${rb65Body(t,preview,showBody)}</div></div>${C.trackingMode(t)==='check'?'':rb65TimerHTML(t,status,prefs)}<div class="rb-treatment-tools rb65-tools">${rb65PrimaryHTML(t,editable,preview)}${prefs.rows.filter(x=>x.id!=='record'&&x.place==='direct'&&rb65Available(t,x.id,editable)).map(x=>rb65QuickButton(t,x,preview)).join('')}<button type="button" class="rb-control rb-control-more" data-action="board-treatment-menu" ${sessionAttrs(t)} title="치료 더보기" aria-label="치료 더보기" ${preview?'disabled':''}>${icon('more')}</button></div></li>`;}
// Measure intrinsic text width rather than already-wrapped DOM geometry.
let rb65MeasureCanvas;
function rb65TextWidth(el){
 if(!el)return 0;const cs=getComputedStyle(el);
 rb65MeasureCanvas??=document.createElement('canvas');const context=rb65MeasureCanvas.getContext('2d');
 if(!context)return Math.max(el.scrollWidth,el.getBoundingClientRect().width);
 context.font=cs.font||`${cs.fontWeight} ${cs.fontSize} ${cs.fontFamily}`;
 const text=el.textContent||'',spacing=parseFloat(cs.letterSpacing)||0;
 return context.measureText(text).width+Math.max(0,[...text].length-1)*spacing;
}
function rb65Fit(row){
 const tools=row.querySelector('.rb65-tools'),name=row.querySelector('.rb-treatment-name'),glyph=row.querySelector('.rb-glyph'),timer=row.querySelector('.rb65-time');
 if(!tools||!name||row.clientWidth===0)return;
 const auxiliary=[...tools.querySelectorAll('[data-rb65-quick]')];auxiliary.forEach(button=>{button.hidden=false;});
 row.classList.remove('rb65-micro','rb65-stacked','rb65-compact','rb65-icon-primary');
 const rc=getComputedStyle(row),nc=getComputedStyle(name),tc=getComputedStyle(tools),gap=parseFloat(rc.columnGap)||5;
 const label=rb65TextWidth(name.querySelector('span')||name)+(parseFloat(nc.paddingLeft)||0)+(parseFloat(nc.paddingRight)||0)+2;
 const buttons=[...tools.children].filter(x=>!x.hidden),toolWidth=buttons.reduce((n,x)=>n+x.getBoundingClientRect().width,0)+Math.max(0,buttons.length-1)*(parseFloat(tc.columnGap)||3);
 const required=(glyph?.getBoundingClientRect().width||26)+label+toolWidth+(timer?Math.max(timer.scrollWidth,timer.getBoundingClientRect().width):0)+gap*(timer?3:2)+(parseFloat(rc.paddingLeft)||0)+(parseFloat(rc.paddingRight)||0)+6;
 row.dataset.rbInlineNeed=String(Math.ceil(required));row.dataset.rbLayout='inline';
 const list=row.closest('.rb-treatments,.rb65-preview-list');
 if(list){const need=Math.max(...[...list.querySelectorAll('.rb65-row')].map(r=>Number(r.dataset.rbInlineNeed)||0));const value=Math.ceil(need)+'px';if(list.style.getPropertyValue('--rb-single-row-min')!==value)list.style.setProperty('--rb-single-row-min',value);}
 // Keep primary state and more visible; overflow only the optional user-selected shortcuts.
 const available=row.clientWidth-(parseFloat(rc.paddingLeft)||0)-(parseFloat(rc.paddingRight)||0);
 const minLabel=Math.min(label,Math.max(64,(parseFloat(nc.fontSize)||13)*4));
 const fixed=(glyph?.getBoundingClientRect().width||26)+minLabel+(timer?Math.max(timer.scrollWidth,timer.getBoundingClientRect().width):0)+gap*(timer?3:2);
 const needed=()=>{const visible=[...tools.children].filter(x=>!x.hidden);return fixed+visible.reduce((n,x)=>n+x.getBoundingClientRect().width,0)+Math.max(0,visible.length-1)*(parseFloat(tc.columnGap)||3);};
 for(const button of [...auxiliary].reverse()){if(needed()<=available)break;button.hidden=true;}
}

let rb65Observer=null,rb65Frame=0;
function rb65Watch(){if(typeof document==='undefined'||typeof ResizeObserver==='undefined')return;const rows=[...document.querySelectorAll('#board .rb65-row,#rbSettingsPreview .rb65-row,#rb65Preview .rb65-row')];rb65Observer?.disconnect();if(rb65Frame)cancelAnimationFrame(rb65Frame);rb65Frame=0;const seen=new WeakMap();rb65Observer=new ResizeObserver(es=>{let changed=false;for(const e of es){if(seen.get(e.target)!==e.contentRect.width){seen.set(e.target,e.contentRect.width);changed=true;}}if(changed&&!rb65Frame)rb65Frame=requestAnimationFrame(()=>{rb65Frame=0;rows.forEach(rb65Fit);});});rows.forEach(r=>{rb65Fit(r);rb65Observer.observe(r);});document.fonts?.ready.then(()=>{if(rows.some(r=>r.isConnected))rows.filter(r=>r.isConnected).forEach(rb65Fit);});}
function rb65RouteTarget(el){if(!userCan('edit')||work19Away||largeView||clientDirty||effInline||busy)return null;return boardFreeTarget(el)?.t||null;}
async function rb65RunPrimary(el){const t=rb65RouteTarget(el);if(!t||t.status!==el.dataset.status||Number(el.dataset.revision)!==state.revision||rb65Primary(t).id!==el.dataset.rb65Primary)return;const k=el.dataset.rb65Primary;el.disabled=true;try{if(k==='run')await referenceAction('reference-run',el);else if(k==='perform')await action('perform-check',el);else if(k==='stop')showStop(t.id);else if(k==='ack'){const ids=rb65PendingAlerts(t).map(x=>x.id);if(ids.length&&confirm('환자와 실제 장비 상태를 확인했나요? 이 치료의 종료 알림만 확인합니다.')){await dispatch({type:'ACK_MANY',alertIds:ids,expectedRevision:Number(el.dataset.revision)});if(modalKind==='rb-treatment-menu')closeModal();}}else if(k==='record')C.trackingMode(t)==='check'?showCheckDetail(t.id):showTimer(t.id);}finally{if(el.isConnected)el.disabled=false;}}
async function rb65RunQuick(el){const id=el.dataset.rb65Quick,t=state.sessions.find(x=>x.id===el.dataset.id&&x.visitId===el.dataset.visit);if(!t||!userCan('view')||work19Away||largeView||clientDirty||effInline||busy||!rb65ActionSpec(t,id)||!boardFreeTarget(el))return;if(id==='record'){C.trackingMode(t)==='check'?showCheckDetail(t.id):showTimer(t.id);return;}if(!rb65RouteTarget(el)||Number(el.dataset.revision)!==state.revision||!rb65Available(t,id,true))return;if(id==='details'){showReferenceTreatment(t.id);return;}const [route]=rb65ActionSpec(t,id);await action(route,el);}
function rb65ReadBody(el,edit=false){const t=state.sessions.find(x=>x.id===el.dataset.id&&x.visitId===el.dataset.visit);if(!t||!userCan('view')||workPrefs.privacy||work19Away||largeView||clientDirty||effInline||busy)return;if(edit){if(rb65RouteTarget(el)&&Number(el.dataset.revision)===state.revision)void fix34Action('fix34-body',el).catch(fail);return;}openModal('개별 치료 부위',`<p class="rb-field-full">${esc(t.treatmentBody??t.body??'등록된 부위가 없습니다.')}</p><div class="modal-footer"><button class="btn" data-action="close-modal">닫기</button>${userCan('edit')?`<button class="btn primary" data-action="board-therapy-body-edit" ${sessionAttrs(t)}>수정</button>`:''}</div>`,'rb65-body-info');}
let rb65BodyClick=null;
if(typeof document!=='undefined'){document.addEventListener('click',e=>{const el=e.target.closest?.('[data-rb65-body]');if(!el)return;e.preventDefault();e.stopImmediatePropagation();clearTimeout(rb65BodyClick);if(e.detail>1)return;if(e.detail===0||matchMedia('(pointer: coarse)').matches){rb65ReadBody(el);return;}const proxy={dataset:{...el.dataset}};rb65BodyClick=setTimeout(()=>{if(!$('#modal')?.open)rb65ReadBody(proxy);},450);},true);document.addEventListener('dblclick',e=>{const el=e.target.closest?.('[data-rb65-body]');if(!el)return;clearTimeout(rb65BodyClick);e.preventDefault();e.stopImmediatePropagation();if(!$('#modal')?.open)rb65ReadBody(el,true);},true);}
let rb65Draft=null,rb65DraftScope='common',rb65DraftTherapy='all';
function rb65SettingsKey(){return rb65Scope(rb65DraftTherapy==='all'?null:{therapyId:rb65DraftTherapy},rb65DraftScope!=='common');}
function rb65LoadDraft(){rb65DraftScope=$('#rb65Scope').value;rb65DraftTherapy=$('#rb65Therapy').value;const store=rb65Store();rb65Draft=rb65Normalize(store[rb65SettingsKey()]||rb65Prefs(rb65DraftTherapy==='all'?null:{therapyId:rb65DraftTherapy}));$('#rb65ShowProgress').checked=rb65Draft.progress;rb65PaintSettings();}
function rb65ShowSettings(){openModal('치료 버튼 표시 설정',`<div class="rb-menu-settings"><label>설정 범위<select id="rb65Scope"><option value="common">공통</option><option value="current">현재 업무·플랫폼</option></select></label><label>치료 종류<select id="rb65Therapy"><option value="all">모든 치료</option>${(state.therapies||[]).map(t=>`<option value="${esc(t.id)}">${esc(t.name)}</option>`).join('')}</select></label><label><input type="checkbox" id="rb65ShowProgress">진행률 표시</label><p class="small">직접 표시를 선택하면 대기·완료 버튼 옆 한 줄에 배치됩니다. 폭이 부족하면 치료 목록의 표시 열 수를 먼저 줄이고, 그래도 부족한 보조 버튼만 더보기로 이동합니다. 기록은 더보기에 고정됩니다. 저장 전에는 실제 설정이 바뀌지 않으며 이 기기의 사용자별로 저장됩니다.</p><label>미리보기 폭<select id="rb65PreviewWidth"><option value="wide">넓게</option><option value="narrow">좁게</option></select></label><label>미리보기 상태<select id="rb65PreviewState"><option value="running">진행 중</option><option value="ready">시행 대기</option><option value="paused">일시정지</option><option value="completed">종료 미확인</option><option value="manual-done">시행 완료</option></select></label><label><input type="checkbox" id="rb65PreviewFree" checked>Free 미리보기</label><div id="rb65Preview" class="rb-board"></div><div id="rb65Rows"></div><div class="modal-footer"><button class="btn" data-action="board-therapy-reset">기본값</button><button class="btn" data-action="close-modal">취소</button><button class="btn primary" data-action="board-therapy-save">저장</button></div></div>`,'rb65-settings',true);$('#rb65Scope').addEventListener('change',rb65LoadDraft);$('#rb65Therapy').addEventListener('change',rb65LoadDraft);$('#rb65ShowProgress').addEventListener('change',e=>{rb65Draft.progress=e.target.checked;rb65PaintPreview();});$('#rb65PreviewWidth').addEventListener('change',rb65PaintPreview);$('#rb65PreviewState').addEventListener('change',rb65PaintPreview);$('#rb65PreviewFree').addEventListener('change',rb65PaintPreview);$('#rb65Rows').addEventListener('change',e=>{const row=rb65Draft.rows.find(r=>r.id===e.target.dataset.rb65Pref);if(!row)return;if(e.target.type==='checkbox')row.label=e.target.checked;else row.place=e.target.value;rb65PaintPreview();});rb65LoadDraft();}
function rb65PaintSettings(){$('#rb65Rows').innerHTML=rb65Draft.rows.map((x,i)=>`<div class="rb65-setting-row"><strong>${esc(RB65_ACTIONS.find(a=>a[0]===x.id)[1])}</strong><select data-rb65-pref="${x.id}" aria-label="${x.id==='record'?'기록은 더보기에 고정':'표시 위치'}" ${x.id==='record'?'disabled':''}>${screenOptions(x.place,x.id==='record'?[['more','더보기']]:[['direct','상태 버튼 옆'],['more','더보기 안']])}</select><label><input type="checkbox" data-rb65-pref="${x.id}" ${x.label?'checked':''}>이름</label><div><button class="btn small" data-action="board-therapy-move" data-index="${i}" data-dir="-1" ${i===0?'disabled':''}>↑</button><button class="btn small" data-action="board-therapy-move" data-index="${i}" data-dir="1" ${i===rb65Draft.rows.length-1?'disabled':''}>↓</button></div></div>`).join('');rb65PaintPreview();}
function rb65PaintPreview(){const el=$('#rb65Preview');if(!el)return;const phase=$('#rb65PreviewState').value,free=$('#rb65PreviewFree').checked,manual=phase==='manual-done',chosen=state.therapies?.find(x=>x.id===rb65DraftTherapy),t={id:'preview65',visitId:'preview65',label:chosen?.name||'심층열치료',treatmentBody:'우측 무릎',color:chosen?.color||'#eb4e87',trackingMode:manual?'check':'timer',status:manual||phase==='completed'?'completed':phase,plannedSec:600,activeMs:phase==='paused'?335000:phase==='completed'?600000:0,runStartedAt:phase==='running'?now()-335000:null,deadlineAt:phase==='running'?now()+265000:null,remainingMs:phase==='completed'?0:phase==='ready'?600000:265000,manualCompletedAt:manual?now():null,manualCompletedBy:manual?'training':null};el.style.maxWidth=$('#rb65PreviewWidth').value==='narrow'?'225px':'100%';const [kind,value,hint]=boardTherapyState(t),label=manual?'완료':rb65ClockText(t,value);el.innerHTML=`<ul class="rb65-preview-list">${rb65Standard(t,boardTreatmentGlyph(t),t.label,free?' rb-free-applied':'',free?' · Free 적용':'',`<span class="rb-treatment-status" data-rb-treatment-status="${kind}" aria-label="${esc(hint)}">${esc(label)}</span>`,rb65Draft,true)}</ul>`;el.querySelectorAll('button').forEach(x=>x.disabled=true);rb65Watch();}

function boardTreatment(t,standard,collapsed=false,showBody=bedBoardPrefs.treatmentBody){
 const [kind,value,hint,live]=boardTherapyState(t),name=String(t.label||'치료').replace(/\s*\([A-Za-z][A-Za-z0-9 -]*\)\s*$/,'');
 const status=`<span class="rb-treatment-status" data-rb-treatment-status="${kind}" ${live?`data-remain="${esc(t.id)}"`:''} aria-label="${esc(hint)}">${kind==='done'&&standard&&!collapsed?'✓ 완료':esc(standard&&!collapsed?rb65ClockText(t,value):value)}</span>`;
 const glyph=boardTreatmentGlyph(t),free=boardEffectiveFree(t),freeClass=free?' rb-free-applied':'',freeHint=free?' · Free 적용':'';
 if(!standard||collapsed)return `<li class="rb-treatment-chip"><button type="button" class="rb-chip-info${freeClass}" data-action="board-treatment-info" ${sessionAttrs(t)} ${collapsed?`data-rb-collapsed-session="${esc(t.id)}" data-rb-treatment-status="${kind}"`:''} title="${esc(name+' · '+hint+' · '+value+freeHint)}" aria-label="${esc(name+' · '+hint+' · '+value+freeHint)}">${glyph}${!collapsed&&betaBedLayout()?`<span class="flow-glass-treatment-label">${esc(name)}</span>`:''}${collapsed?'':status}</button></li>`;
 return rb65Standard(t,glyph,name,freeClass,freeHint,status,undefined,false,showBody);
}
// Fix63: independent read-only information, guarded edit commands, no patient data in menu preferences.
function boardField(b,p,kind,copy,css){
 if(!copy)return '';
 const safe=esc(copy),attrs=`data-rb-field="${kind}" data-id="${esc(b.id)}" data-visit="${esc(b.visitId||'')}" data-patient="${esc(p.id)}"`;
 return `<button type="button" class="${css}" ${attrs} title="${safe}" aria-label="${esc(kind==='caution'?'주의사항: ':kind==='body'?'치료 부위: ':'메모: ')}${safe}">${kind==='caution'?'<span aria-hidden="true">⚠</span>':`<span>${safe}</span>`}</button>`;
}
function boardNoteText(b,p,v){const common=String(p?.clinicalMemo||'').trim(),note=String(b.note||v?.note||'').trim();return [common,note].filter(Boolean).filter((x,i,a)=>a.indexOf(x)===i).join(' · ');}
function boardMemory(b,p,v){const note=boardNoteText(b,p,v);if(!note)return '';return boardField(b,p,'memo',workPrefs.privacy?'메모 있음':note,'rb-note');}
function boardWarning(b,p){const tags=NEXT.activeTags(p,now()).map(t=>t.label);return tags.length?boardField(b,p,'caution',workPrefs.privacy?'주의사항 있음':tags.join(' · '),'rb-warning'):'';}
function boardFieldTarget(el){const b=state.beds.find(b=>b.id===el.dataset.id),p=state.patients.find(p=>p.id===b?.patientId),v=state.visits.find(v=>v.id===b?.visitId);if(!b||!p||!v||v.dischargedAt||v.id!==el.dataset.visit||p.id!==el.dataset.patient||!userCan('view'))return null;return {b,p,v};}
function boardEditField(el){const x=boardFieldTarget(el);if(!x||workPrefs.privacy||largeView||work19Away||!userCan('edit'))return;if(clientDirty||effInline)throw Error('작성 중인 내용을 먼저 저장하거나 취소하세요.');if(el.dataset.rbField==='body')showBodyPopup(el);else if(el.dataset.rbField==='memo'){showReferenceNotes(x.b.id);$('#referenceVisitNote')?.focus();}else if(el.dataset.rbField==='caution')showNextTags(x.p.id);}
function boardReadField(el){const x=boardFieldTarget(el);if(!x||workPrefs.privacy||largeView||work19Away||clientDirty||effInline)return;const k=el.dataset.rbField,{b,p,v}=x;const val=k==='body'?b.body||v.body||'':k==='memo'?boardNoteText(b,p,v):NEXT.activeTags(p,now()).map(t=>t.label).join(' · ');openModal(({body:'치료 부위',memo:'메모',caution:'주의사항'})[k],`<p class="rb-field-full">${esc(val||'등록된 정보가 없습니다.')}</p><div class="modal-footer"><button type="button" class="btn" data-action="close-modal">닫기</button>${userCan('edit')?`<button type="button" class="btn primary" data-action="board-field-edit" data-rb-field="${k}" data-id="${esc(b.id)}" data-visit="${esc(v.id)}" data-patient="${esc(p.id)}">수정</button>`:''}</div>`,'rb-field-info');}
let rbFieldClick=null;
if(typeof document!=='undefined'){
 document.addEventListener('click',e=>{const el=e.target.closest?.('[data-rb-free-name]');if(!el)return;e.preventDefault();e.stopImmediatePropagation();if((e.detail===0||matchMedia('(pointer: coarse)').matches)&&!$('#modal')?.open)boardEditFree(el);},true);
 document.addEventListener('dblclick',e=>{const el=e.target.closest?.('[data-rb-free-name]');if(!el)return;e.preventDefault();e.stopImmediatePropagation();boardEditFree(el);},true);
}

if(typeof document!=='undefined'){
 document.addEventListener('click',e=>{const el=e.target.closest?.('[data-rb-field]:not([data-action])');if(!el)return;e.preventDefault();e.stopPropagation();clearTimeout(rbFieldClick);if(e.detail>1)return;if(e.detail===0||matchMedia('(pointer: coarse)').matches){boardReadField(el);return;}const data={dataset:{...el.dataset}};rbFieldClick=setTimeout(()=>{if(!$('#modal')?.open)boardReadField(data);},450);},true);
 document.addEventListener('dblclick',e=>{const el=e.target.closest?.('[data-rb-field]:not([data-action])');if(!el)return;clearTimeout(rbFieldClick);e.preventDefault();e.stopImmediatePropagation();try{boardEditField(el);}catch(err){fail(err);}},true);
}
function cleaningBedIcon(b,cssClass){
 const glyph=workspaceBedIcon();
 return !b.visitId&&!b.patientId&&b.readiness==='cleaning'&&userCan('edit')?`<button type="button" class="${cssClass} rb-clean-icon" data-action="board-clean-ready" data-id="${esc(b.id)}" data-ready-at="${esc(b.readinessAt??'')}" title="베드 정리 완료" aria-label="${esc(bedTitle(b))} 베드 정리 완료">${glyph}</button>`:`<span class="${cssClass}">${glyph}</span>`;
}
async function completeCleaningBed(el){
 const b=state.beds.find(x=>x.id===el.dataset.id);
 if(!b||b.visitId||b.patientId||b.readiness!=='cleaning'||String(b.readinessAt??'')!==el.dataset.readyAt||busy||!userCan('edit'))return;
 el.disabled=true;
 try{await dispatch({type:'SET_BED_READY',bedId:b.id,readiness:'ready',expectedReadiness:'cleaning',expectedReadinessAt:b.readinessAt??null,expectedRevision:state.revision});}
 finally{if(el.isConnected)el.disabled=false;}
}
const RB_MENU_ITEMS=[
 ['detail','베드 상세','bed','view'],['state','베드 상태','settings','view'],['assign','담당 배정','users','edit'],['rename','베드 이름 수정','edit','manage'],['memo','메모 수정','edit','edit'],['caution','주의사항 수정','bell','edit'],['add','치료 추가','plus','edit'],['body','치료 부위','bone','edit'],['inline','부위 · 메모 수정','edit','edit'],['transfer','베드 이동','move','edit'],['free','방문 Free','check','edit'],['delete','입실 삭제','x','manage'],['away','자리 비움·복귀','clock','edit'],['discharge','퇴실','logout','edit'],['visit','방문 기록','sheet','view'],['patient','환자정보 수정','user','edit'],['admit','환자 등록','plus','edit'],['patients','환자 목록','users','edit'],['next','다음 환자 배정','users','edit'],['clean','정리 완료','check','edit'],['maintenance','정리 · 점검 완료','check','edit']
];
const RB_MENU_ICONS=['bed','settings','users','edit','bell','plus','bone','move','check','x','clock','logout','sheet','user','history','list'];
const RB_REQUIRED=new Set(['detail','state','add','discharge','admit','patients','next','clean','maintenance','body','memo','caution','free','transfer','away']);
const RB_OCCUPIED=new Set(['memo','caution','add','body','inline','transfer','free','delete','away','discharge','visit','patient']);
const RB_EMPTY=new Set(['admit','patients','next','clean','maintenance']);
function boardMenuDefaults(view){return RB_MENU_ITEMS.map(([id,label,iconName])=>({id,icon:iconName,place:['admit','patients','next','clean'].includes(id)||(view==='standard'?['memo','caution','add','discharge'].includes(id):view==='summary'&&['add','discharge','away'].includes(id))?'direct':'more',divider:false,emphasis:false}));}
function boardNormalizeMenu(raw,view){const defaults=boardMenuDefaults(view),known=new Map(defaults.map(x=>[x.id,x])),out=[],seen=new Set();for(const x of Array.isArray(raw)?raw:[]){if(!x||!known.has(x.id)||seen.has(x.id))continue;const d=known.get(x.id);seen.add(x.id);out.push({...d,place:['direct','more','hidden'].includes(x.place)?x.place:d.place,icon:RB_MENU_ICONS.includes(x.icon)?x.icon:d.icon,divider:x.divider===true,emphasis:x.emphasis===true});}return out.concat(defaults.filter(x=>!seen.has(x.id)));}
function boardMenuStoreKey(){if(typeof authenticatedMode==='function'&&authenticatedMode())return currentUser?.id?'refoum-bed-actions-v1:'+currentUser.id:'';return 'refoum-bed-actions-v1:local';}
if(typeof window!=='undefined')window.rfPanelScope185=()=>boardMenuStoreKey();
function boardMenuScope(view){return (typeof hyMode==='function'?hyMode():'therapy')+'|'+(typeof hyPlatform==='function'?hyPlatform():'web')+'|'+view;}
function boardMenuStore(){try{const k=boardMenuStoreKey();return k?JSON.parse(deviceStorage.getItem(k)||'{}')||{}:{}}catch{return {};}}
function boardMenuPrefs(view){const store=boardMenuStore();return boardNormalizeMenu(store[boardMenuScope(view)]||store['common|'+view],view);}
function boardCommands(b,p,v,standard,view=standard?'standard':'summary',draft){
 const meta=new Map(RB_MENU_ITEMS.map(x=>[x[0],x])),ready=(b.readiness||'ready')==='ready',occupied=!!(p&&b.visitId);
 const isAllowed=id=>{const m=meta.get(id);if(!m)return false;if(m[3]==='manage'){if(!canManageStaff())return false;}else if(!userCan(m[3]))return false;if(RB_OCCUPIED.has(id)&&!occupied)return false;if(RB_EMPTY.has(id)&&occupied)return false;if(['admit','patients','next'].includes(id)&&!ready)return false;if(id==='clean'&&b.readiness!=='cleaning')return false;if(id==='maintenance'&&(ready||b.readiness==='cleaning'))return false;if(workPrefs.privacy&&['body','memo','caution','inline','visit','patient'].includes(id))return false;return true;};
 return boardNormalizeMenu(draft||boardMenuPrefs(view),view).filter(x=>isAllowed(x.id)).map(x=>{let place=x.place;
 // Required operations remain reachable; fields already present can be edited directly even if hidden.
 if(place==='hidden'&&RB_REQUIRED.has(x.id)&&!(['body','memo','caution'].includes(x.id)&&({body:!!(b.body||v?.body),memo:!!boardNoteText(b,p,v),caution:!!NEXT.activeTags(p,now()).length})[x.id]))place='more';
 return {...x,label:meta.get(x.id)[1],place};});
}
const RB_SHORT_LABELS={detail:'상세',state:'상태',assign:'담당',rename:'이름',memo:'메모',caution:'주의',add:'추가',body:'부위',inline:'수정',transfer:'베드 이동',free:'Free',delete:'삭제',away:'자리',discharge:'퇴실',visit:'기록',patient:'정보',admit:'등록',patients:'목록',next:'다음',clean:'정리',maintenance:'점검'};
function boardCommandButton(x,b,p,direct=false,compact=false){return `${x.divider&&!direct?'<hr class="rb-menu-divider">':''}<button type="button" class="${direct?'rb-control':'btn'} rb-menu-command ${x.emphasis?'rb-menu-emphasis':''} ${['delete','discharge'].includes(x.id)?'danger':''}" data-action="board-command" data-command="${x.id}" data-id="${esc(b.id)}" data-visit="${esc(b.visitId||'')}" data-patient="${esc(b.patientId||'')}" data-ready-at="${esc(b.readinessAt??'')}" title="${esc(x.label)}" aria-label="${esc(x.label)}">${icon(x.icon)}<span>${esc(direct&&x.id==='away'?'자리 비움':(direct&&['memo','caution'].includes(x.id))?RB_SHORT_LABELS[x.id]:compact?(RB_SHORT_LABELS[x.id]||x.label):x.label)}</span></button>`;}
async function boardRunCommand(el){const b=state.beds.find(x=>x.id===el.dataset.id),p=state.patients.find(p=>p.id===b?.patientId),v=state.visits.find(v=>v.id===b?.visitId),id=el.dataset.command;
 if(!b||(b.visitId||'')!==el.dataset.visit||(b.patientId||'')!==el.dataset.patient||!boardCommands(b,p,v,false).some(x=>x.id===id))throw Error('베드 또는 권한이 변경되었습니다. 다시 선택하세요.');
 if(clientDirty||effInline)throw Error('작성 중인 내용을 먼저 저장하거나 취소하세요.');
 const route={detail:'select-bed',state:'board-state',assign:'assign-bed',rename:'rename-bed',memo:'reference-notes',caution:'next-tags',add:'add-treatment',body:'edit-body-popup',inline:'work-eff-inline',transfer:'board-transfer',free:'fit-free',delete:'delete-visit',away:'temp-away-edit',discharge:'discharge',visit:'report-visit-open',patient:'edit-patient',admit:'popup-admit',patients:'patients',next:'flow-next-patient',clean:'board-clean-ready',maintenance:'ready-bed'}[id];
 const target=document.createElement('button');Object.assign(target.dataset,{action:route,id:['caution','patient'].includes(id)?p.id:['visit','inline','delete'].includes(id)?v.id:b.id,bed:b.id,visit:b.visitId||'',patient:b.patientId||'',entity:'visit',readyAt:el.dataset.readyAt||''});
 if(modalKind==='rb-bed-menu'&&['detail','clean','maintenance','next'].includes(id))closeModal();
 await action(route,target);
}
let rbMenuDraft=null,rbMenuScopeDraft='',rbMenuView='summary';
function showBoardMenuSettings(){rbMenuView=visibleBedPrefs().mode;rbMenuScopeDraft='common';const stored=boardMenuStore();rbMenuDraft=boardNormalizeMenu(stored['common|'+rbMenuView],rbMenuView);openModal('베드 업무 메뉴 편집',`<div class="rb-menu-settings"><label>표시 방식<select id="rbMenuView"><option value="summary">요약형</option><option value="standard">표준형</option><option value="legacy">기존 화면</option></select></label><label>설정 범위<select id="rbMenuScope"><option value="common">공통</option><option value="current">현재 업무·플랫폼</option></select></label><p class="small">필수 업무는 숨겨도 더보기에 유지됩니다. 정보가 있는 부위·메모·주의사항은 직접 더블클릭할 수 있습니다. 요약형 1행, 표준형 최대 2행을 넘는 항목은 더보기로 자동 이동합니다. 강조한 메뉴가 우선 표시되며 기존 화면의 기본 업무 버튼은 유지됩니다.</p><h3>실시간 미리보기</h3><div id="rbMenuPreview" class="rb-board"></div><div id="rbMenuRows"></div><div class="modal-footer"><button class="btn" data-action="board-menu-reset">기본값</button><button class="btn" data-action="close-modal">취소</button><button class="btn primary" data-action="board-menu-save">저장</button></div></div>`,'rb-menu-settings',true);
 $('#rbMenuView').value=rbMenuView;$('#rbMenuScope').value=rbMenuScopeDraft;
 const load=()=>{rbMenuView=$('#rbMenuView').value;rbMenuScopeDraft=$('#rbMenuScope').value;const store=boardMenuStore();rbMenuDraft=boardNormalizeMenu(store[rbMenuScopeDraft==='common'?'common|'+rbMenuView:boardMenuScope(rbMenuView)]||store['common|'+rbMenuView],rbMenuView);paintBoardMenuSettings();};
 $('#rbMenuView').addEventListener('change',load);$('#rbMenuScope').addEventListener('change',load);
 $('#rbMenuRows').addEventListener('change',e=>{const el=e.target.closest('[data-rb-menu-prop]');if(!el)return;const row=rbMenuDraft.find(x=>x.id===el.dataset.rbMenuId);if(!row)return;row[el.dataset.rbMenuProp]=el.type==='checkbox'?el.checked:el.value;paintBoardMenuPreview();});
 let dragged='';$('#rbMenuRows').addEventListener('dragstart',e=>{dragged=e.target.closest('[data-rb-menu-row]')?.dataset.rbMenuRow||'';if(dragged)e.dataTransfer?.setData('text/plain',dragged);});$('#rbMenuRows').addEventListener('dragover',e=>{if(dragged)e.preventDefault();});$('#rbMenuRows').addEventListener('drop',e=>{e.preventDefault();const to=e.target.closest('[data-rb-menu-row]')?.dataset.rbMenuRow,from=rbMenuDraft.findIndex(x=>x.id===dragged),idx=rbMenuDraft.findIndex(x=>x.id===to);if(from>=0&&idx>=0&&from!==idx){const [x]=rbMenuDraft.splice(from,1);rbMenuDraft.splice(idx,0,x);paintBoardMenuSettings();}dragged='';});paintBoardMenuSettings();
}
function paintBoardMenuSettings(){const meta=new Map(RB_MENU_ITEMS.map(x=>[x[0],x]));$('#rbMenuRows').innerHTML=rbMenuDraft.map((x,i)=>`<div class="rb-menu-edit-row" data-rb-menu-row="${x.id}"><span class="rb-menu-name"><span draggable="true" title="드래그 정렬">⋮⋮</span> ${esc(meta.get(x.id)[1])}</span><select aria-label="표시 위치" data-rb-menu-id="${x.id}" data-rb-menu-prop="place">${screenOptions(x.place,[['direct','직접 표시'],['more','더보기'],['hidden','숨기기']])}</select><select aria-label="아이콘" data-rb-menu-id="${x.id}" data-rb-menu-prop="icon">${screenOptions(x.icon,RB_MENU_ICONS.map(i=>[i,i]))}</select><div class="rb-menu-flags"><label><input type="checkbox" data-rb-menu-id="${x.id}" data-rb-menu-prop="emphasis" ${x.emphasis?'checked':''}>강조</label><label><input type="checkbox" data-rb-menu-id="${x.id}" data-rb-menu-prop="divider" ${x.divider?'checked':''}>구분선</label></div><div class="rb-menu-order"><button class="btn small" data-action="board-menu-move" data-index="${i}" data-dir="-1" ${i===0?'disabled':''} aria-label="위로">↑</button><button class="btn small" data-action="board-menu-move" data-index="${i}" data-dir="1" ${i===rbMenuDraft.length-1?'disabled':''} aria-label="아래로">↓</button></div></div>`).join('');paintBoardMenuPreview();}
function paintBoardMenuPreview(){const b={id:'preview',visitId:'preview-visit',patientId:'preview-patient',body:'허리',note:'가상 방문 메모'},p={id:b.patientId,name:'가상 환자'},v={id:b.visitId};const rows=boardCommands(b,p,v,rbMenuView==='standard',rbMenuView,rbMenuDraft);$('#rbMenuPreview').innerHTML=`<article class="rb-card"><b>1번 베드 · 가상 환자</b><div class="rb-note">가상 방문 메모</div><footer class="rb-card-tools">${rows.filter(x=>x.place==='direct').map(x=>boardCommandButton(x,b,p,true,rbMenuView==='summary')).join('')}<button class="rb-control" disabled>···</button></footer><p class="small rb-preview-overflow" aria-live="polite"></p><div class="rb-menu">${rows.filter(x=>x.place==='more').map(x=>boardCommandButton(x,b,p)).join('')}</div></article>`;for(const btn of $('#rbMenuPreview').querySelectorAll('button'))btn.disabled=true;$('#rbMenuPreview .rb-card').dataset.rbView=rbMenuView;boardWatchFooters();}
function resolveBedBoardShape(shape,width){return shape!=='auto'?shape:width>=350?'wide':width>=220?'square':'tall';}
function boardCard(b,p,v,rows,prefs=bedBoardPrefs,draft){
 const key=b.id+'|'+(b.visitId||''),id=esc(b.id),name=bedTitle(b);
 const standard=prefs.mode==='standard',collapsed=bedBoardOverrides.get(key)===false;
 const status=boardState(b,v,rows),[label,color]=bedBoardStatus[status],ready=status==='available';
 const folding=p&&status!=='review'&&b.id!=='preview'&&!collapsed;
 const queued=t=>t.status==='ready'&&!t.isFree&&!t.treatmentBody&&(!t.body||t.body===b.body||t.body===v?.body)&&!(t.serviceDetails?.kind)&&!t.alert&&(!t.note||t.note===b.note||t.note===v?.note)&&!(typeof C.checked==='function'&&C.trackingMode(t)==='check'&&C.checked(t));
 const showFirst=rows.every(queued);
 const sage=standard&&!collapsed&&b.id!=='preview';
 const live=sage&&[...rows].sort((x,y)=>Number(y.status==='running')-Number(x.status==='running')).find(t=>C.trackingMode(t)==='timer'&&t.plannedSec>0&&['running','paused'].includes(t.status)&&rb65Prefs(t).progress&&C.remaining(t,now())>0);
 const upcoming=sage&&p&&!live&&userCan('edit')&&!workPrefs.privacy&&!work19Away&&typeof window!=='undefined'&&window.RFWard188?.nextTimer(rows,status==='review',v?.away);
 const next=upcoming&&rb65Prefs(upcoming).progress?upcoming:null;
 const performed=p&&rows.filter(t=>C.trackingMode(t)==='check'&&C.checked(t)).length;
 const boardFlag=sage&&p&& !['review','inactive','cleaning'].includes(status)?
   next?'다음 치료':live?.status==='paused'?'일시정지':live&&C.nearEnd(state,live,now())?'종료 임박':
   rows.length&&rows.every(t=>t.status==='completed')?'치료 종료':live?'치료 중':
   rows.length&&rows.every(t=>C.trackingMode(t)==='check')?performed+' / '+rows.length+' 완료':label:label;
 const compact=false;
 const deferred=folding&&!sage?rows.filter((t,i)=>(i||!showFirst)&&queued(t)):[];
 const chart=p&&(prefs.chart||activeNamesakeChart(p))?displayChart(p.chart):'';
 const body=workPrefs.privacy?'':b.body||v?.body||'';
 const bodyInfo=p&&body?boardField(b,p,'body',body,'rb-body'):'';
 const warning=p?boardWarning(b,p):'';
 const commandRows=boardCommands(b,p,v,standard,prefs.mode==='legacy'?'legacy':standard?'standard':'summary',draft);
 const action=(kind,text,data='')=>`<button type="button" class="rb-control" data-action="${kind}" data-id="${id}" ${data}>${text}</button>`;
 return `<article class="rb-card ${selected===b.id?'selected':''}" data-bed="${id}" data-area-id="${C.bedArea(b)}" data-rb-view="${standard?'standard':'summary'}" data-rb-collapsed="${collapsed}" data-rb-form="${resolveBedBoardShape(prefs.shape,prefs.cardWidth||350)}" data-rb-requested-form="${prefs.shape}" data-rb-status="${status}" data-rb-occupied="${!!p}" data-flag="${esc(boardFlag)}" data-sg-small="${compact}" data-sg-paused="${live?.status==='paused'}" ${ready?'data-queue-drop="true"':''}>
 <header class="rb-head"><button class="rb-bed-name" data-action="select-bed" data-id="${id}" title="${esc(name)}">${esc(sage?name.replace(/^(\d+)번?\s*베드$/,(_,n)=>n):name)}</button>
 ${p?`<div class="rb-identity">${chart?`<small class="rb-chart" title="차트번호 ${esc(chart)}">${esc(chart)}</small>`:''}<button class="rb-patient" draggable="true" data-visit-drag="${id}" data-action="select-bed" data-id="${id}" title="${esc(displayName(p.name))} · 빈 베드에 끌어 이동, 사용 중인 베드에 끌어 맞교환">${esc(displayName(p.name))}</button>${warning}${bodyInfo}</div>`:''}
 <button type="button" class="rb-status" style="--rb-status:${color}" data-action="board-state" data-id="${id}" title="${label}" aria-label="${label}"><span></span>${sage?`<b>${esc(p&&boardFlag==='사용 중'?boardFlag+' · '+(bedStatus(b)[1]==='대기 중'?'치료 대기':bedStatus(b)[1]):boardFlag)}</b>`:''}</button></header>
 ${!p?`<div class="rb-empty">${cleaningBedIcon(b,'rb-empty-icon')}${ready&&b.id!=='preview'&&typeof bedRequest186==='function'?`<div data-arrival-bed="${id}">${bedRequest186(b)}</div>`:''}${ready?'':`<span>${b.readiness==='cleaning'?'정리 필요':'사용 중지'}</span>`}</div>`:''}
 ${p?boardMemory(b,p,v):''}
 ${live||next?`<div class="sgTherapies">${live?sageRing(live):wardNextRing188(next)}`:''}${p&&rows.length?`<ul class="rb-treatments" style="--rb-collapsed-columns:${Math.min(4,rows.length)}" aria-label="치료 현황">${rows.map(t=>{const row=boardTreatment(t,standard,collapsed,prefs.treatmentBody);return next===t?row.replace('<li ','<li data-ward-next ').replace(rb65PrimaryHTML(t,true),'<span class="wardFlag">다음</span>'):live===t?row.replace('<li ','<li data-sg-live '):deferred.includes(t)?row.replace('<li ','<li data-rf-deferred '):row;}).join('')}</ul>`:''}
 ${live||next?'</div>':''}
 ${folding?rfDisclosure(key,name,deferred.length):''}
 <footer class="rb-card-tools">${userCan('edit')?action('board-reorder',icon('grip'),`data-drag="${id}" aria-label="베드 순서 이동" title="드래그 또는 방향키로 위치 변경"`):''}${p?action('board-bed-view',collapsed?'펼치기':'접기',`aria-expanded="${!collapsed}" aria-label="${collapsed?'상세 펼치기':'상세 접기'}" title="${collapsed?'상세 펼치기':'상세 접기'}"`):''}
 ${commandRows.filter(x=>x.place==='direct').map(x=>boardCommandButton(x,b,p,true,!standard)).join('')}
 <button type="button" class="rb-control" data-action="board-bed-menu" data-id="${id}" data-visit="${esc(b.visitId||'')}" data-patient="${esc(b.patientId||'')}" data-view="${standard?'standard':'summary'}" aria-label="베드 더보기" title="베드 더보기">${icon('more')}</button></footer></article>`;
}
// Fix64: use measured button widths, reserve fixed controls, and never mutate stored menu preferences.
function boardRowsFit(widths,width,gap,limit){let rows=1,used=0;for(const w of widths){if(w>width+0.5)return false;if(used&&used+gap+w>width+0.5){rows++;used=w;}else used+=used?gap+w:w;}return rows<=limit;}
function boardFooterSelection(widths,commands,emphasis,width,gap,limit){const chosen=new Set(commands.map((id,i)=>id?null:i).filter(i=>i!==null));const candidates=commands.map((id,i)=>({id,i})).filter(x=>x.id).sort((a,b)=>Number(!!emphasis[b.i])-Number(!!emphasis[a.i])||a.i-b.i);for(const {i} of candidates){chosen.add(i);if(!boardRowsFit(widths.filter((_,j)=>chosen.has(j)),width,gap,limit))chosen.delete(i);}return widths.map((_,i)=>chosen.has(i));}
function boardFooterActualFit(footer,buttons,limit){const box=footer.getBoundingClientRect(),rects=buttons.filter(x=>!x.hidden).map(x=>x.getBoundingClientRect()),lines=[];for(const r of rects){if(r.width>box.width+0.5||r.left<box.left-0.5||r.right>box.right+0.5)return false;const cy=(r.top+r.bottom)/2,line=lines.find(x=>Math.abs(x.cy-cy)<Math.min(x.h,r.height)/2);if(!line)lines.push({cy,h:r.height});}return lines.length<=limit;}
function boardFitFooter(footer){
 if(!footer?.isConnected||footer.clientWidth<=0)return;
 const buttons=Array.from(footer.children).filter(x=>x.tagName==='BUTTON'),card=footer.closest('.rb-card'),limit=card?.dataset.rbView==='standard'?Math.max(2,Math.ceil(800/footer.clientWidth)):1;if(card?.dataset.rbView==='legacy')return;
 const reset=()=>buttons.forEach(x=>{x.hidden=false;delete x.dataset.rbOverflow;});footer.classList.remove('rb-footer-tight');reset();const width=footer.clientWidth;
 const measure=()=>buttons.map(x=>x.getBoundingClientRect().width),getGap=()=>Number.parseFloat(getComputedStyle(footer).columnGap)||0;let widths=measure(),gap=getGap();
 if(!boardRowsFit(widths,width,gap,limit)){footer.classList.add('rb-footer-tight');widths=measure();gap=getGap();}
 const selected=boardFooterSelection(widths,buttons.map(x=>x.dataset.command),buttons.map(x=>x.dataset.command==='discharge'||x.classList.contains('rb-menu-emphasis')),width,gap,limit);
 const hide=x=>{x.hidden=true;x.dataset.rbOverflow='true';};buttons.forEach((x,i)=>{if(!selected[i])hide(x);});
 // The global theme can add visual margins, so verify actual rendered tracks and edges before accepting the selection.
 const removable=buttons.map((x,i)=>({x,i})).filter(({x})=>x.dataset.command&&!x.hidden).sort((a,b)=>Number(a.x.dataset.command==='discharge'||a.x.classList.contains('rb-menu-emphasis'))-Number(b.x.dataset.command==='discharge'||b.x.classList.contains('rb-menu-emphasis'))||b.i-a.i);
 while(removable.length&&!boardFooterActualFit(footer,buttons,limit))hide(removable.shift().x);
 const preview=footer.closest('#rbMenuPreview');if(preview){const overflow=buttons.filter(x=>x.hidden).map(x=>x.title),status=preview.querySelector('.rb-preview-overflow');if(status)status.textContent=overflow.length?'공간 부족 → 더보기: '+overflow.join(' · '):'자동 이동 없음';}
}
let rbFooterObserver=null,rbFooterFrame=0;
function boardWatchFooters(){if(typeof document==='undefined'||typeof document.querySelectorAll!=='function')return;const footers=Array.from(document.querySelectorAll('#board.rb-board .rb-card-tools,#rbMenuPreview .rb-card-tools,#rbSettingsPreview .rb-card-tools'));if(rbFooterObserver)rbFooterObserver.disconnect();if(rbFooterFrame){cancelAnimationFrame(rbFooterFrame);rbFooterFrame=0;}if(typeof ResizeObserver!=='undefined'){const seen=new WeakMap();rbFooterObserver=new ResizeObserver(entries=>{let changed=false;for(const e of entries){const w=e.target.clientWidth;if(seen.get(e.target)!==w){seen.set(e.target,w);changed=true;}}if(changed&&!rbFooterFrame)rbFooterFrame=requestAnimationFrame(()=>{rbFooterFrame=0;footers.forEach(boardFitFooter);});});footers.forEach(f=>{seen.set(f,f.clientWidth);rbFooterObserver.observe(f);});}footers.forEach(boardFitFooter);rb65Watch();}
function boardOverflowRows(rows,el){const footer=el.closest?.('.rb-card-tools'),overflow=new Set(Array.from(footer?.querySelectorAll('[data-rb-overflow=true]')||[]).map(x=>x.dataset.command));return rows.filter(x=>x.place==='more'||overflow.has(x.id));}
function boardUpdateCollapsedTimers(){for(const el of $$('[data-rb-collapsed-session]')){const t=state.sessions.find(t=>t.id===el.dataset.rbCollapsedSession&&t.visitId===el.dataset.visit);if(!t)continue;const [kind,value,hint]=boardTherapyState(t),label=t.label+' · '+hint+' · '+value+(boardEffectiveFree(t)?' · Free 적용':'');el.dataset.rbTreatmentStatus=kind;el.title=label;el.setAttribute('aria-label',label);}}
// Scope disclosure to the current visit. Only untouched waiting rows may fold.
// Never duplicate timers or reconstruct clinical actions from displayed text.
const rfBedOpen=new Set(),rfBoards=new WeakSet();
function rfBindBoard(board){
 if(!board?.addEventListener||rfBoards.has(board))return;
 rfBoards.add(board);
 board.addEventListener('click',event=>{
  const button=event.target.closest?.('button[data-rf-fold]');
  if(!button||!board.contains(button))return;
  event.stopPropagation();
  const key=button.dataset.rfFold,opening=button.getAttribute('aria-expanded')!=='true';
  if(opening)rfBedOpen.add(key);else rfBedOpen.delete(key);
  button.setAttribute('aria-expanded',String(opening));
  if(!opening)button.closest('.rb-card')?.scrollIntoView?.({block:'nearest'});
 });
}
function rfDisclosure(key,name,count){
 return `<button type="button" class="rf-bed-more" data-rf-fold="${esc(key)}" aria-expanded="${rfBedOpen.has(key)}"><span>${count?'대기 '+count+'건':'베드 관리'}</span><b>치료 상세</b><b>상세 접기</b><span aria-hidden="true">⌄</span></button>`;
}

const cardMarkup189=new Map();
let headers189='';
function paintBedBoard(board){
 rfBindBoard(board);
 const toolbar=$('#bedBoardControls'),prefs=visibleBedPrefs();
 const toolbarMarkup=`<div class="rb-segment" aria-label="베드 표시 방식">${[['summary','요약형'],['standard','표준형'],['legacy','기존 화면']].map(([key,label])=>`<button type="button" class="rb-control" data-action="board-view" data-view="${key}" aria-pressed="${prefs.mode===key}">${label}</button>`).join('')}</div><button type="button" class="rb-control" data-action="board-settings">베드 화면 설정</button>`;
 if(toolbar.innerHTML!==toolbarMarkup)toolbar.innerHTML=toolbarMarkup;
 board.classList.toggle('rb-board',bedBoardEnabled(prefs));
 const summaryToggle=$('#sgSummary');
 const shift=$('#careShift');if(shift?.id==='careShift')shift.hidden=largeView||!userCan('view');
 if(summaryToggle){
  summaryToggle.hidden=!bedBoardEnabled(prefs)||displayPrefs.bedSummary==='off'||largeView;
  summaryToggle.onclick=()=>{const expand=summaryToggle.getAttribute('aria-expanded')!=='true';summaryToggle.setAttribute('aria-expanded',String(expand));if(expand){renderBedStatusStrip();$('#bedStatusStrip').hidden=false;}};
 }
 const sgStrip=$('#sgStrip');
 if(sgStrip)sgStrip.hidden=!bedBoardEnabled(prefs)||displayPrefs.bedSummary==='off'||largeView;
 if(!bedBoardEnabled(prefs)){if(typeof window!=='undefined')window.RFWard188?.boardPaint();boardWatchFooters();return false;}
 const wrap=$('.room-scroll');
 const cols=(value,fit)=>value==='auto'?fit:Math.min(Number(value),fit);
 const available=Math.max(0,(wrap?.clientWidth||innerWidth)-16);
 // A narrow, high-detail clinic card keeps its prior minimum. Only the beta
 // summary can use more compact columns; a manually selected column count wins.
 const compact=document.documentElement.classList.contains('liquid-beta')&&prefs.mode==='summary'&&prefs.beds==='auto';
 const minWidth=compact?Math.max(155,Math.ceil(155*displayPrefs.fontScale)):220;
 const gap=betaBedLayout()?8:16;
 const fit=Math.max(1,Math.min(4,Math.floor((available+(betaBedLayout()?gap:10))/minWidth)));
 const columns=betaBedLayout()&&prefs.beds==='auto'&&innerWidth<=620?1:cols(prefs.beds,fit);
 board.style.setProperty('--rb-columns',String(columns));
 board.style.setProperty('--rb-card-target',Math.max(0,(available-(columns-1)*gap)/columns)+'px');
 board.style.setProperty('--rb-treatment-columns',prefs.treatments==='auto'?'4':prefs.treatments);
 board.style.setProperty('--rb-space',prefs.space+'px');
 board.dataset.rbShape=prefs.shape;
 board.classList.remove('care-area-board');
 const strip=$('#bedStatusStrip');if(strip)strip.hidden=summaryToggle?.getAttribute('aria-expanded')!=='true'||displayPrefs.bedSummary==='off';
 const beds=orderedAreaBeds();
 if(sgStrip&&!sgStrip.hidden){
  const summary=orderedStatusBeds();
  const markup=summary.map(b=>{
   const [tone,label]=bedStatus(b),name=bedTitle(b),short=name.replace(/^(\d+)번?\s*베드$/,(_,v)=>v);
   const patient=b.visitId&&state.patients.find(x=>x.id===b.patientId),rows=b.visitId?getBedRows(b):[];
   const key=({'종료 확인':'warn','종료 임박':'near','치료 중':'run','일시정지':'hold','사용 가능':'free','치료 종료':'end','대기 중':'wait','정리 필요':'clean','사용 중지':'off'})[label]||'wait';
   const symbol=({warn:'bell',near:'clock',run:'clock',hold:'pause',free:'bed',end:'check',wait:'user',clean:'settings',off:'x'})[key];
   const stage=label==='대기 중'?'치료 대기':label;const details=[name+' · '+(b.visitId?'사용 중 · ':'')+stage];
   if(patient&&!workPrefs.privacy)details.push('차트 '+displayChart(patient.chart)+' · '+displayName(patient.name));
   if(!workPrefs.privacy)for(const t of rows){const [,value,hint]=boardTherapyState(t);details.push(t.label+'  '+(t.status==='paused'?'일시정지 '+value:t.status==='running'?value:hint));}
   const live=rows.find(t=>t.status==='running'||t.status==='paused');
   return '<button type="button" data-action="bed-status-jump" data-id="'+esc(b.id)+'" data-tone="'+tone+'" data-stage="'+key+'" aria-label="'+esc(details.join(' · '))+'" data-brief="'+esc(details.join('\n'))+'"><b>'+icon(symbol)+esc(short)+'</b>'+(patient&&!workPrefs.privacy?'<span class="stdPatient">'+esc(displayName(patient.name))+'</span>':'')+(live?'<time data-remain="'+esc(live.id)+'">'+esc(fmt(C.remaining(live,now())))+'</time>':'')+'</button>';
  }).join('');
  sgStrip.dataset.count=String(summary.length);
  sgStrip.style.setProperty('--strip-count',summary.length||1);
  if(sgStrip.innerHTML!==markup)sgStrip.innerHTML=markup;
 }
 const valid=new Set(beds.map(b=>b.id+'|'+(b.visitId||'')));
 for(const key of rfBedOpen)if(!valid.has(key))rfBedOpen.delete(key);
 for(const key of bedBoardOverrides.keys())if(!valid.has(key))bedBoardOverrides.delete(key);
 const markup189=new Map(),headers=[];
 const content189=careAreaOrder().map(area=>{
  const group=beds.filter(b=>C.bedArea(b)===area);
  if(!group.length)return '';
  const header=areaHeader(area);headers.push(header);
  return header+group.map(b=>{const html=boardCard(b,state.patients.find(p=>p.id===b.patientId),state.visits.find(v=>v.id===b.visitId),getBedRows(b),{...prefs,position:beds.indexOf(b),cardWidth:(available-(columns-1)*gap)/columns});
   markup189.set(b.id,html);return html}).join('');
 }).join('');
 // Reuse unchanged, verified card markup only. A change of layout, queue, privacy,
 // visit, header, role or rendering context takes the full render path.
 const prior=Array.from(board.querySelectorAll(':scope > article.rb-card[data-bed]'));
 const order=[...markup189.keys()],signature=headers.join('');
 const partial=typeof changed189!=='undefined'&&changed189&&!work19Away&&signature===headers189&&
  !changed189.some(x=>['beds','queue','settings','patients','visits','therapies','staff'].includes(x))&&
  prior.length===order.length&&prior.every((x,i)=>order[i]===x.dataset.bed&&cardMarkup189.has(order[i]))&&
  !board.querySelector('form,input,textarea,[contenteditable=true]');
 if(partial){
  const stable=s=>s.replace(/ data-revision="\d+"/g,' data-revision=""');
  for(const c of prior){
   const id=c.dataset.bed,html=markup189.get(id);
   if(stable(cardMarkup189.get(id))!==stable(html)||c.querySelector('.wardUndo')||c.querySelector(':disabled[data-rb65-primary]'))c.outerHTML=html;
   else for(const b of c.querySelectorAll('[data-revision]'))b.dataset.revision=String(state.revision)
  }
 }else board.innerHTML=content189;
 cardMarkup189.clear();for(const [id,html] of markup189)cardMarkup189.set(id,html);
 headers189=signature;
 if(typeof window!=='undefined')window.RFWard188?.boardPaint();
 boardWatchFooters();
 return true;
}
function saveBedBoard(prefs){
 const beta=betaBedLayout();
 deviceStorage.setItem(beta?GLASS_BED_BOARD_KEY:BED_BOARD_KEY,JSON.stringify(prefs));
 if(!beta)bedBoardPrefs=prefs;
 renderBoard();
}
function formBedBoardPrefs(form){
 const values=Object.fromEntries(new FormData(form));
 return normalizeBedBoard({...values,chart:values.chart==='on',treatmentBody:values.treatmentBody==='on'});
}
function renderBedBoardPreview(){
 const form=$('#rbSettings'),preview=$('#rbSettingsPreview');
 if(!form||!preview)return;
 const prefs=formBedBoardPrefs(form),b={id:'preview',number:1,visitId:'preview-visit',patientId:'preview-patient',readiness:'ready',body:'우측 어깨',note:'가상 메모 · 치료 중 상태 확인'};
 const p={id:b.patientId,name:'예시 환자',chart:'0000',attentionTags:[{label:'가상 주의사항'}]};
 const rows=[
  {id:'sample-heat',visitId:b.visitId,treatmentBody:'목',label:'표층열치료',color:'#ef7046',trackingMode:'timer',status:'ready'},
  {id:'sample-deep',visitId:b.visitId,treatmentBody:'허리',label:'심층열치료',color:'#eb4e87',trackingMode:'check',status:'ready'}
 ];
 const room=document.createElement('template');
 
 for(const button of room.content.querySelectorAll('button'))button.disabled=true;
 const fit=Math.max(1,Math.min(4,Math.floor(Math.max(0,preview.clientWidth-6)/220)));
 const previewColumns=1;
 const previewWidth=Math.max(0,Math.min(580,preview.clientWidth-16));
 room.innerHTML=boardCard(b,p,{id:b.visitId},rows,{...prefs,cardWidth:previewWidth});
 for(const button of room.content.querySelectorAll('button'))button.disabled=true;
 preview.style.setProperty('--rb-card-target',previewWidth+'px');
 room.content.firstElementChild.style.maxWidth=previewWidth+'px';
 preview.style.setProperty('--rb-space',prefs.space+'px');
 preview.style.setProperty('--rb-treatment-columns',prefs.treatments==='auto'?'4':prefs.treatments);
 preview.dataset.rbShape=prefs.shape;
 preview.replaceChildren(room.content);boardWatchFooters();
}
function showBedBoardSettings(){
 const prefs=visibleBedPrefs();
 const select=(key,label,values)=>`<label>${label}<select name="${key}">${screenOptions(prefs[key],values)}</select></label>`;
 openModal('베드 화면 설정',`<form id="rbSettings"><div class="rb-settings-grid">
 ${select('mode','표시 방식',[['summary','요약형'],['standard','표준형'],['legacy','기존 화면']])}
 ${select('beds','베드 열 수',[['auto','자동'],...['1','2','3','4'].map(n=>[n,n+'열'])])}
 ${select('treatments','치료 열 수',[['auto','자동'],...['1','2','3','4'].map(n=>[n,n+'열'])])}
 ${select('shape','카드 형태',[['auto','자동'],['wide','가로형'],['square','정사각형'],['tall','세로형']])}
 <label>카드 여백<input type="range" name="space" min="8" max="16" value="${prefs.space}"></label>
 <label class="rb-setting-check"><input type="checkbox" name="chart" ${prefs.chart?'checked':''}><span>차트번호 표시</span></label><label class="rb-setting-check"><input type="checkbox" name="treatmentBody" ${prefs.treatmentBody?'checked':''}><span>개별 치료 부위 표시<small>대표 부위는 환자 이름 행에 항상 유지</small></span></label></div>
 <div class="rb-settings-actions"><button type="button" class="btn" data-action="board-menu-settings">베드 업무 메뉴 편집</button><button type="button" class="btn" data-action="board-therapy-settings">치료 버튼 표시 설정</button></div><section class="rb-settings-preview"><h3>미리보기</h3><p class="small">변경은 저장할 때 적용됩니다. 취소·닫기·Esc는 기존 설정을 유지합니다.</p><div id="rbSettingsPreview" class="rb-board" aria-label="가상 베드 미리보기"></div></section>
 <div class="modal-footer"><button type="button" class="btn" data-action="board-reset">기본값</button><button type="button" class="btn" data-action="close-modal">취소</button><button class="btn primary" type="submit">저장</button></div></form>`,'rb-settings');
 $('#rbSettings').addEventListener('input',renderBedBoardPreview);
 renderBedBoardPreview();
}
function bedBoardAction(a,el){
 if(a==='board-therapy-full'){const t=rb65RouteTarget(el);if(t&&Number(el.dataset.revision)===state.revision)showReferenceTreatment(t.id);return true;}
 if(a==='board-therapy-settings'){rb65ShowSettings();return true;}
 if(a==='board-therapy-primary'){void rb65RunPrimary(el).catch(fail);return true;}
 if(a==='board-therapy-quick'){void rb65RunQuick(el).catch(fail);return true;}
 if(a==='board-therapy-body-edit'){rb65ReadBody(el,true);return true;}
 if(a==='board-therapy-reset'){rb65Draft=rb65Default();$('#rb65ShowProgress').checked=true;rb65PaintSettings();return true;}
 if(a==='board-therapy-move'){const i=Number(el.dataset.index),j=i+Number(el.dataset.dir);if(rb65Draft&&i>=0&&j>=0&&i<rb65Draft.rows.length&&j<rb65Draft.rows.length){[rb65Draft.rows[i],rb65Draft.rows[j]]=[rb65Draft.rows[j],rb65Draft.rows[i]];rb65PaintSettings();}return true;}
 if(a==='board-therapy-save'){const key=rb65StoreKey();if(!key||!rb65Draft)return true;const store=rb65Store();store[rb65SettingsKey()]=rb65Normalize(rb65Draft);deviceStorage.setItem(key,JSON.stringify(store));closeModal();renderBoard();toast('치료 업무 메뉴를 저장했습니다.');return true;}

 if(a==='board-menu-settings'){showBoardMenuSettings();return true;}
 if(a==='board-menu-reset'){rbMenuDraft=boardMenuDefaults(rbMenuView);paintBoardMenuSettings();return true;}
 if(a==='board-menu-move'){const i=Number(el.dataset.index),j=i+Number(el.dataset.dir);if(rbMenuDraft&&i>=0&&j>=0&&i<rbMenuDraft.length&&j<rbMenuDraft.length){[rbMenuDraft[i],rbMenuDraft[j]]=[rbMenuDraft[j],rbMenuDraft[i]];paintBoardMenuSettings();}return true;}
 if(a==='board-menu-save'){const key=boardMenuStoreKey();if(!key)return true;const store=boardMenuStore();store[rbMenuScopeDraft==='common'?'common|'+rbMenuView:boardMenuScope(rbMenuView)]=boardNormalizeMenu(rbMenuDraft,rbMenuView);deviceStorage.setItem(key,JSON.stringify(store));closeModal();renderBoard();toast('베드 업무 메뉴를 저장했습니다.');return true;}
 if(a==='board-field-edit'){boardEditField(el);return true;}
 if(a==='board-command'){void boardRunCommand(el).catch(fail);return true;}
 if(a==='board-view'){saveBedBoard({...visibleBedPrefs(),mode:el.dataset.view});return true;}
 if(a==='board-settings'){showBedBoardSettings();return true;}
 if(a==='board-reset'){
  const f=$('#rbSettings');
  for(const [key,value] of Object.entries(bedBoardDefaults))if(['chart','treatmentBody'].includes(key))f.elements[key].checked=value;else f.elements[key].value=value;
  renderBedBoardPreview();return true;
 }
 if(a==='board-treatment-info'){
  const t=state.sessions.find(t=>t.id===el.dataset.id&&t.visitId===el.dataset.visit);
  if(t&&userCan('view')){const [,value,hint]=boardTherapyState(t);openModal(String(t.label||'치료').replace(/\s*\([A-Za-z][A-Za-z0-9 -]*\)\s*$/,''),`<p>${esc(hint)} · ${esc(value)}${boardEffectiveFree(t)?' · Free 적용':''}</p><div class="modal-footer"><button class="btn" data-action="close-modal">닫기</button></div>`,'rb-treatment-info');}return true;
 }
 if(a==='board-treatment-free'){if(modalKind==='rb-treatment-menu')boardEditFree(el,true);return true;}
 if(a==='board-treatment-menu'){
  const t=state.sessions.find(t=>t.id===el.dataset.id&&t.visitId===el.dataset.visit);
  if(!t||!userCan('view'))return true;
  const edit=userCan('edit'),check=C.trackingMode(t)==='check',prefs=rb65Prefs(t),row=el.closest?.('.rb65-row'),direct=new Set(Array.from(row?.querySelectorAll('[data-rb65-quick]:not([hidden])')||[]).map(x=>x.dataset.rb65Quick));
  const menus=prefs.rows.filter(x=>rb65Available(t,x.id,edit)&&(x.id==='record'||!direct.has(x.id))).map(x=>rb65QuickButton(t,{...x,label:true})).join('');
  openModal(t.label+' · 치료 조작',`<div class="rb-menu">${edit?boardFreeMenu(t):''}${menus}
  ${edit&&check&&C.checked(t)?`<button class="btn" data-action="undo-check" ${sessionAttrs(t)}>시행 체크 정정</button>`:''}
  ${edit?''+(['completed','stopped'].includes(t.status)&&!check?`<button class="btn" data-action="extend" data-id="${esc(t.id)}">연장</button>`:'')+modeButton(t)+removeSessionButton(t)+(t.serviceDetails?serviceButton(t):''):''}
  </div><button class="btn" data-action="board-therapy-settings">치료 버튼 표시 설정</button>`,'rb-treatment-menu');return true;
 }
 if(!['board-bed-view','board-memo','board-bed-menu','board-state','board-reorder','board-transfer'].includes(a))return false;
 const b=state.beds.find(b=>b.id===el.dataset.id);
 if(!b||!userCan('view'))return true;
 if(a==='board-bed-view'){
  const key=b.id+'|'+b.visitId,expanded=el.getAttribute('aria-expanded')==='true';
  bedBoardOverrides.set(key,!expanded);renderBoard();
  $('#board [data-bed="'+CSS.escape(b.id)+'"] [data-action="board-bed-view"]')?.focus({preventScroll:true});return true;
 }
 if(a==='board-reorder')return true;
 if(a==='board-transfer'){if(userCan('edit'))showTransfer(b.id);return true;}
 if(a==='board-state'){
  const v=state.visits.find(v=>v.id===b.visitId),label=bedBoardStatus[boardState(b,v,getBedRows(b))][0];
  openModal(bedTitle(b)+' · 상태',`<p>${label}</p>${v?.away?'<p>자리 비움</p>':''}${!v&&userCan('edit')?`<button class="btn" data-action="bed-state" data-id="${esc(b.id)}">사용 상태 설정</button>`:''}`,'rb-state');return true;
 }
 if(a==='board-memo'){
  if(workPrefs.privacy){toast('환자정보 가림 상태입니다.');return true;}
  showReferenceNotes(b.id);return true;
 }
 const p=state.patients.find(p=>p.id===b.patientId),v=state.visits.find(v=>v.id===b.visitId),view=['standard','summary','legacy'].includes(el.dataset.view)?el.dataset.view:visibleBedPrefs().mode;
 if(el.dataset.visit!==undefined&&((b.visitId||'')!==el.dataset.visit||(b.patientId||'')!==el.dataset.patient))return true;
 const rows=boardCommands(b,p,v,view==='standard',view);
 openModal(bedTitle(b)+' · 베드 업무',`<div class="rb-menu">${(view==='legacy'?rows.filter(x=>x.place!=='hidden'):boardOverflowRows(rows,el)).map(x=>boardCommandButton(x,b,p)).join('')}<button class="btn" data-action="board-menu-settings">${icon('settings')}메뉴 편집</button></div>`,'rb-bed-menu');return true;
}

function decorateLegacyBoard63(){for(const card of $$('#board > .bed-card')){const b=state.beds.find(x=>x.id===card.dataset.bed),p=state.patients.find(x=>x.id===b?.patientId),v=state.visits.find(x=>x.id===b?.visitId);if(!b)continue;card.querySelector('.rb-legacy-menu')?.remove();const button=document.createElement('div');button.className='rb-legacy-menu';const rows=boardCommands(b,p,v,false,'legacy');button.innerHTML=rows.filter(x=>x.place==='direct'&&!['admit','patients','next','clean'].includes(x.id)).map(x=>boardCommandButton(x,b,p,true)).join('')+`<button class="rb-control" data-action="board-bed-menu" data-id="${esc(b.id)}" data-visit="${esc(b.visitId||'')}" data-patient="${esc(b.patientId||'')}" data-view="legacy" title="베드 더보기">${icon('more')}</button>`;card.append(button);if(!p||!v)continue;const body=card.querySelector('.reference-body,.body-tag');if(body&&!workPrefs.privacy&&(b.body||v.body)){body.outerHTML=boardField(b,p,'body',b.body||v.body,body.classList.contains('reference-body')?'reference-body rb-body':'body-tag rb-body');}const name=card.querySelector('.reference-patient-copy strong,.patient-name-text');if(name&& !card.querySelector('.rb-warning')){card.querySelectorAll('.next-tag-button').forEach(x=>x.remove());(name.closest('button')||name).insertAdjacentHTML('afterend',boardWarning(b,p));}const list=card.querySelector('.reference-bed-bottom,.therapy-stack');if(list){card.querySelector('.rb-legacy-memory')?.remove();const note=boardMemory(b,p,v);if(note)list.insertAdjacentHTML('beforebegin',`<div class="rb-legacy-memory">${note}</div>`);}}}
