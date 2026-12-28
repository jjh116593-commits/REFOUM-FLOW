// UI preferences and transient display overlays only. Clinical state stays authoritative.
let r9Scope='',r9Prefs=PTInteraction9.normalize(),r9SettingsDraft=null,r9RefreshBusy=false,r9RefreshPromise=null;
const r9Pending=new Map(),r9Animation=new Map(),r9KnownDone=new Map();
const r9Labels={'work-board':['베드','bed'],queue:['입실 대기','users'],'work-call':['환자 호출','bell'],'today-bookings':['오늘 예약','calendar'],'staff-chat':['직원채팅','message'],report:['일일 기록','sheet'],'batch-queue':['일괄등록','plus'],'r9-settings':['설정','settings']};
function r9Key(){return workspace8Key().replace('workspace-r8','interaction-r9');}
function r9Drawer(on,save=true){r9Prefs.drawer=on;document.body.classList.toggle('r9-drawer-closed',!on);syncSidebarAccess();if(save)r9Save();if(!on)$('#workSidebarToggle')?.focus({preventScroll:true});scheduleFitLines();if(typeof r91Fit==='function')r91Fit();if(booted&&$('#sgIntake'))applyPresentation();}
function r9Save(){try{deviceStorage.setItem(r9Scope,JSON.stringify(PTInteraction9.normalize(r9Prefs)));}catch{toast('화면 설정을 저장하지 못했습니다.',true);}}
function r9Allowed(id){if(id==='staff-chat')return typeof staffChatAllowed==='function'&&staffChatAllowed();if(['queue','work-call','batch-queue'].includes(id))return userCan('edit')||(id==='work-call'&&userCan('call'));return userCan('view');}
let dockCallScope='',dockCallForm=null;
function dockCallAllowed(){
 return !IS_TRAINING&&config.mode==='local-secure'&&config.fix67QuickWork&&
   userCan('view')&&userCan('call')&&!workPrefs.privacy&&!maintenanceStatus.active&&!versionMismatch;
}
function dockCallRoute(){
 // The active work area determines the sender, not this PC's independently chosen receive channel.
 const station=window.__REFOUM_UNIFIED_CONTEXT__?.station;
 const source=currentUser?.role==='radiology'?'radiology':Object.hasOwn(CALL_WORKPLACE_LABELS,station)?station:callWorkplace(),saved=readWorkplaceCalls()[source];
 const target=source==='frontdesk'&&['therapy','manual','radiology'].includes(frontdeskTarget)?frontdeskTarget:
  Object.hasOwn(CALL_WORKPLACE_LABELS,saved?.targetStation)&&saved.targetStation!==source?saved.targetStation:
  source==='frontdesk'?'therapy':'frontdesk';
 return {source,targetStation:target,template:validDeskTemplate(saved?.template)?saved.template:defaultWorkplaceTemplate(source),
   label:stationName(source)+' → '+stationName(target)};
}
function mountDockRoute162(form,base,blocked,current,onApply){
 const expand=form.querySelector('.flow-dock-expand');
 const pop=document.createElement('section');pop.id='glassDockPopover';pop.hidden=true;
 pop.setAttribute('aria-label','호출 방향과 맞춤 문구');
 pop.innerHTML='<strong>호출 방향 · 맞춤 문구</strong><p class="small">이번 호출에만 적용됩니다. 이 PC의 수신 설정은 바뀌지 않습니다.</p><div class="glass-route-line"><label>발신 구역<select class="glass-source"></select></label><button class="btn small glass-swap" type="button" aria-label="발신과 수신 바꾸기">⇄</button><label>수신 구역<select class="glass-target"></select></label></div><label class="glass-preset-name">맞춤 문구<select class="glass-preset"></select></label><p class="small glass-notice" role="status"></p><div class="glass-pop-foot"><button class="btn small glass-cancel" type="button">취소</button><button class="btn small primary glass-apply" type="button">적용</button></div>';
 form.append(pop);
 const q=s=>pop.querySelector(s),source=q('.glass-source'),target=q('.glass-target'),swap=q('.glass-swap'),preset=q('.glass-preset'),ok=q('.glass-apply'),note=q('.glass-notice');
 let valid=null,active={...base},draft=null,loader=0,rows=[],apiForPresets=null;
 const close=(focus=true)=>{++loader;pop.getAnimations().forEach(a=>a.cancel());pop.hidden=true;expand.setAttribute('aria-expanded','false');if(focus&&!expand.disabled)expand.focus({preventScroll:true});};
 const normalize=(v,allowed)=>allowed.includes(v)?v:allowed[0];
 const write=(node,values,label,now)=>node.replaceChildren(...values.map(x=>new Option(label(x),x,false,x===now)));
 const safeLabel=row=>typeof row.label==='string'&&row.label.trim()?row.label.trim().slice(0,24):'맞춤 문구';
 function refresh(keep=true){
  const {sources,targets}=valid;draft.source=normalize(draft.source,sources);
  const allowed=targets.filter(k=>k!==draft.source);
  draft.targetStation=normalize(draft.targetStation,allowed);
  write(source,sources,stationName,draft.source);source.disabled=sources.length<2;
  write(target,allowed,stationName,draft.targetStation);target.disabled=allowed.length<2;
  swap.disabled=!sources.includes(draft.targetStation)||!targets.includes(draft.source);
  swap.title=swap.disabled?'현재 업무 모드에서 이 발신 구역으로 바꿀 수 없습니다.':'발신과 수신 바꾸기';
  const p=apiForPresets.presets(draft.source);
  const primary=draft.source===base.source?base.template:p.primary.template;
  rows=[{label:'기본 문구',template:primary,targetStation:''},...p.custom.filter(r=>validDeskTemplate(r.template)&&(!r.targetStation||allowed.includes(r.targetStation)))];
  let selected=keep?rows.findIndex(r=>r.template===draft.template&&(!r.targetStation||r.targetStation===draft.targetStation)):-1;
  if(selected<0){selected=0;draft.template=rows[0].template;}
  write(preset,rows.map((_,i)=>String(i)),i=>safeLabel(rows[Number(i)])+(rows[Number(i)].targetStation?' · '+stationName(rows[Number(i)].targetStation):''),String(selected));preset.disabled=false;
  ok.disabled=!draft.targetStation||!validDeskTemplate(draft.template);
  note.textContent=swap.disabled?'현재 업무 모드에서 발신 구역이 고정되어 있습니다.':'선택만으로 발송되지 않습니다.';
 }
 const wire=(el,ev,fn)=>el.addEventListener(ev,fn,{signal:form.abort.signal});
 wire(expand,'click',async ()=>{
  if(!pop.hidden){close();return;}
  if(blocked()||!current())return;
  const mark=++loader;pop.hidden=false;expand.setAttribute('aria-expanded','true');draft={...active};
  source.disabled=target.disabled=swap.disabled=preset.disabled=ok.disabled=true;
  note.textContent='사용 가능한 호출 구역을 확인 중…';pop.querySelector('.glass-cancel').focus({preventScroll:true});
  window.RefoumLiquidAppearance?.request();
  if(document.documentElement.classList.contains('liquid-beta')&&!document.documentElement.classList.contains('liquid-reduced')&&!matchMedia('(prefers-reduced-motion: reduce)').matches){
   const r=pop.getBoundingClientRect(),b=expand.getBoundingClientRect(),x=Math.max(0,b.left-r.left),y=Math.max(0,r.height-b.height),z=Math.max(0,r.right-b.right);
   pop.animate([{clipPath:`inset(${y}px ${z}px 0 ${x}px round 18px)`,transform:'translateY(9px)'},{clipPath:'inset(0 0 0 0 round 17px)',transform:'translateY(0px)'}],{duration:235,easing:'cubic-bezier(.17,.85,.3,1)'});
  }
  try{
   const [raw,helpers]=await Promise.all([api('/api/fix67/quick-routes'),import('/fix67/transport.js')]);
   if(mark!==loader||!current()||pop.hidden)return;
   const baseKeys=Object.keys(CALL_WORKPLACE_LABELS);
   if(!Array.isArray(raw?.sources)||!Array.isArray(raw?.targets))throw Error();
   const locked=baseKeys.includes(window.__REFOUM_UNIFIED_CONTEXT__?.station)?window.__REFOUM_UNIFIED_CONTEXT__.station:null;
   valid={sources:baseKeys.filter(x=>raw.sources.includes(x)&&(!locked||locked===x)),targets:baseKeys.filter(x=>raw.targets.includes(x))};
   if(!valid.sources.length||!valid.targets.some(x=>x!==valid.sources[0]))throw Error();
   apiForPresets=helpers.connect();refresh();(source.disabled?target:source).focus({preventScroll:true});
  }catch{if(mark===loader&&current())note.textContent='호출 구역을 확인하지 못했습니다. 닫고 다시 시도하세요.';}
 });
 wire(source,'change',()=>{draft.source=source.value;refresh(false);});
 wire(target,'change',()=>{draft.targetStation=target.value;refresh(true);});
 wire(swap,'click',()=>{if(swap.disabled)return;[draft.source,draft.targetStation]=[draft.targetStation,draft.source];refresh(false);});
 wire(preset,'change',()=>{const r=rows[Number(preset.value)];if(!r)return;if(r.targetStation)draft.targetStation=r.targetStation;draft.template=r.template;refresh();});
 wire(ok,'click',()=>{
  if(blocked()||!current()||!valid||ok.disabled||!valid.sources.includes(draft.source)||!valid.targets.includes(draft.targetStation)||draft.source===draft.targetStation||!validDeskTemplate(draft.template))return;
  active={...draft,label:stationName(draft.source)+' → '+stationName(draft.targetStation)};onApply(active);close();
 });
 wire(q('.glass-cancel'),'click',()=>close());
 wire(document,'keydown',e=>{if(e.key==='Escape'&&!pop.hidden){e.stopPropagation();e.preventDefault();close();}});
 wire(document,'pointerdown',e=>{if(!pop.hidden&&!form.contains(e.target))close(false);});
 return {reset(){active={...base};},close};
}

function dockCallScopeKey(route){return [sessionEpoch,currentUser?.id,route.source,route.targetStation,queueCallStation,route.template].join('|');}
function syncDockCall(access){
 const base=dockCallRoute(),scope=dockCallScopeKey(base);
 if(!dockCallAllowed()||scope!==dockCallScope){
  dockCallForm?.abort?.abort();dockCallForm?.remove();dockCallForm=null;dockCallScope=scope;
 }
 if(!dockCallAllowed())return;
 if(!dockCallForm){
  const form=document.createElement('form');dockCallForm=form;form.id='flowDockCall';form.autocomplete='off';
  form.abort=new AbortController();
  let route={...base};
  form.setAttribute('aria-label','하단 환자 호출');
  form.innerHTML='<div class="flow-dock-row"><label class="flow-dock-input"><span class="flow-dock-route" id="flowDockRoute"></span><input aria-label="환자명 또는 차트번호" aria-describedby="flowDockRoute" maxlength="40" placeholder="환자명 또는 차트번호" required></label><button type="submit" class="btn primary small">호출</button><button type="button" class="btn small flow-dock-expand" aria-label="호출 방향과 맞춤 문구" aria-expanded="false" aria-controls="glassDockPopover">…</button></div><output role="status" aria-live="polite"></output>';
  document.body.append(form);window.RFSageWorkspace?.dock(form,r91Schedule);
  form.querySelector('.flow-dock-route').textContent=route.label;
  const input=form.querySelector('input'),send=form.querySelector('button[type=submit]'),status=form.querySelector('output'),expand=form.querySelector('.flow-dock-expand');
  const journalKey='refoum-dock-last-request:'+currentUser.id+':'+base.source+':'+base.targetStation;
  let sending=false,pending=null,composing=false,sequence=0,recovered=null,previousCall=null;
  const current=()=>form===dockCallForm&&dockCallAllowed()&&scope===dockCallScopeKey(dockCallRoute())&&!form.abort.signal.aborted;
  const set=(text,kind='')=>{status.title='';form.dataset.delivery=kind;status.textContent=text;status.dataset.state=kind;if(kind==='stored'||kind==='received'){status.dataset.receipt='true';window.RFSpeed189?.receipt(kind,()=>{if(current()){void verify191(watching);input.focus({preventScroll:true})}})}else delete status.dataset.receipt;r91Schedule();};
  const update=()=>{send.disabled=sending||!input.value.trim();input.readOnly=sending;expand.disabled=sending||Boolean(pending||recovered);};
  const setRoute=r=>{route={...r};form.querySelector('.flow-dock-route').textContent=route.label;r91Schedule();};
  const editor=mountDockRoute162(form,base,()=>sending||Boolean(pending||recovered),current,setRoute);
  const resetRoute=()=>{editor.reset();setRoute(base);};
  const remember=id=>{try{sessionStorage.setItem(journalKey,JSON.stringify({id,at:Date.now(),station:pending?.body.targetStation||base.targetStation,custom:route.source!==base.source||route.targetStation!==base.targetStation||route.template!==base.template}));}catch{}};
  const clear=id=>{try{if(JSON.parse(sessionStorage.getItem(journalKey)||'null')?.id===id)sessionStorage.removeItem(journalKey);}catch{}};
  const read=id=>api('/api/desk/call-receipt?id='+encodeURIComponent(id)+'&status=1');
  const currentReceipt=(record,target,show=sequence)=>current()&&show===sequence&&record?.found&&record.station===target&&typeof record.callId==='string';
  let watching=null,early192=null;
  function showArrival191(id,mark,target,receipt){
   if(!currentReceipt(receipt,target,mark)||!receipt.received)return false;
   watching=null;clear(id);set('수신 확인','received');
   status.title='기기 도착'+(receipt.popup?' · 팝업 표시':'')+(receipt.audioDispatched?' · 소리 재생 요청':' · 소리 미확인')+' · 직원 확인은 답신에서 확인하세요.';
   window.dispatchEvent(new CustomEvent('rf189-call',{detail:{stage:'ack',kind:'desk'}}));return true;
  }
  async function verify191(w){
   if(!w||w!==watching||!current()||w.mark!==sequence||Date.now()>w.until||w.busy)return;
   w.busy=true;
   try{const r=await read(w.id);if(w===watching)showArrival191(w.id,w.mark,w.target,r)}catch{}finally{w.busy=false}
  }
  const opts={signal:form.abort.signal};
  window.addEventListener('dock-receipt191',e=>{
   if(pending&&pending.body.requestId===e.detail?.id&&pending.body.targetStation===e.detail.station&&e.detail.received)early192={...e.detail,found:true};
   const w=watching;if(w&&w.id===e.detail?.id&&e.detail.station===w.target)showArrival191(w.id,w.mark,w.target,{...e.detail,found:true});
  },opts);
  const resume191=()=>{if(!document.hidden)void verify191(watching)};
  for(const ev of ['online','dock-reconnect191','focus'])window.addEventListener(ev,resume191,opts);
  document.addEventListener('visibilitychange',resume191,opts);
  const solve=async(id,mark,target)=>{
   const w=watching={id,mark,target,until:Date.now()+600000};
   void verify191(w);
   for(let n=0;n<25;n++){
    await new Promise(resolve=>setTimeout(resolve,[450,1150,2200,4300,10000][n]||30000));
    if(w!==watching||!current()||mark!==sequence||Date.now()>w.until)return;
    if(!document.hidden)await verify191(w);
    // This is evidence of transport only. Never re-submit the call on a late receipt.
    if(n>=2&&w===watching&&current()&&mark===sequence&&!document.hidden&&!input.value&&!sending&&status.dataset.state==='stored'){
     const lost=navigator.onLine===false;
     const text=lost?'저장됨 · 내 연결 확인':target==='frontdesk'&&window.RF186?.station?.()==='therapy'&&window.RF186?.online?.()===false?'저장됨 · 데스크 연결 확인':'저장됨 · 수신 미확인';
     if(status.textContent!==text)set(text,'stored');
     status.title='서버에 저장됐습니다. 중복 호출 전에 수신 기기와 직원 답신을 확인하세요.';
    }
   }
  };
  try{
   const old=JSON.parse(sessionStorage.getItem(journalKey)||'null');
   if(/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(old?.id||'')&&Date.now()-old.at<10*60000){
    recovered=old;sending=true;update();set('이전 호출 결과 확인 중…','pending');
    const mark=sequence;
    void read(old.id).then(r=>{
     if(!current()||mark!==sequence)return;
     if(currentReceipt(r,old.station||base.targetStation,mark)){recovered=null;if(r.received)clear(old.id);set(r.received?'수신 확인':'저장됨 · 수신 미확인',r.received?'received':'stored');if(!r.received)void solve(old.id,mark,old.station||base.targetStation);}
     else if(r?.found){set('이전 호출 정보가 일치하지 않습니다.','error');}
     else set('전송 결과 미확인 · 같은 환자 확인','pending');
    }).catch(()=>{if(current()&&mark===sequence)set('전송 결과 미확인 · 같은 환자 확인','pending');}).finally(()=>{if(current()){sending=false;update();}});
   }
  }catch{}
  input.addEventListener('input',()=>{sequence++;set(pending||recovered?'전송 결과 미확인 · 같은 환자 확인':'',pending||recovered?'pending':'');update();});
  input.addEventListener('compositionstart',()=>{composing=true;});input.addEventListener('compositionend',()=>{composing=false;});
  input.addEventListener('keydown',e=>{if(e.key==='Enter'&&(e.isComposing||composing||e.keyCode===229||e.repeat))e.preventDefault();});
  form.addEventListener('submit',async e=>{
   e.preventDefault();e.stopPropagation();const query=input.value.trim().normalize('NFC');
   if(!query||sending||composing||!current())return;
   if(pending&&pending.query!==query){set('이전 호출의 같은 환자를 확인하세요.','pending');return;}
   editor.close(false);const mark=++sequence;sending=true;update();set('환자 확인 중…','pending');
   try{
    const helpers=await import('/fix67/transport.js');
    if(!current())return;
    if(!pending){
     // Reload may interrupt the response. Reconcile by the original UUID before any new POST.
     if(recovered){
      const previous=await read(recovered.id);
      if(!current())return;
      if(previous.found){
       if(!currentReceipt(previous,recovered.station||base.targetStation,mark))throw Error('이전 호출 정보가 일치하지 않습니다.');
       const id=recovered.id,target=recovered.station||base.targetStation;recovered=null;if(previous.received)clear(id);input.value='';resetRoute();
       set(previous.received?'수신 확인':'저장됨 · 수신 미확인',previous.received?'received':'stored');
       if(!previous.received)void solve(id,mark,target);return;
      }
      if(recovered.custom){
       clear(recovered.id);recovered=null;
       set('이전 지정 호출이 저장되지 않았습니다. 방향과 문구를 다시 확인하세요.','error');return;
      }
     }
     const result=await api('/api/desk/patient-match',{method:'POST',body:JSON.stringify({name:query,chat:true,quick:true})});
     if(!current())return;
     const row=await helpers.selectCallRow(query,result,{route:route.label,signal:form.abort.signal,template:route.template});
     if(!current())return;
     if(!row){set('호출을 취소했습니다.');requestAnimationFrame(()=>{if(current())input.focus({preventScroll:true});});return;}
     const key=JSON.stringify([row.chart,row.name,route.label,route.template]);
     if(!recovered&&previousCall?.key===key&&Date.now()-previousCall.at>=10000&&Date.now()-previousCall.at<30000&&!confirm('같은 환자와 경로로 방금 요청했습니다. 다시 호출할까요?')){set('추가 호출 취소');return}
     const id=recovered?.id||requestNonce();
     pending={query,key,fromReload:Boolean(recovered),body:{...helpers.callBody(row,route,route.source,id),fix67Quick:true,dockCall:true}};
     recovered=null;
     remember(id);
    }
    const id=pending.body.requestId,target=pending.body.targetStation;
    set('호출 전송 중…','pending');
    const result=await helpers.sendPatientCall(body=>api('/api/desk/chat-call',{method:'POST',body:JSON.stringify(body)}),read,pending.body,current);
    if(!current())return;
    if(!result.ok)throw Error('전송 결과를 확인해 주세요.');
    previousCall={key:pending.key,at:Date.now()};pending=null;input.value='';resetRoute();
    set('저장됨 · 수신 미확인','stored');
    const receipt=early192?.id===id?early192:null;early192=null;
    if(!current()||mark!==sequence)return;
    if(!showArrival191(id,mark,target,receipt))void solve(id,mark,target);
   }catch(error){
    if(!current())return;
    if(!error.callOutcomeUnknown&&error.status>=400&&error.status<500&&error.status!==408&&pending){
     // Preserve a reload journal on an identity conflict until its original receipt can be checked.
     if(error.status===409&&pending.fromReload)recovered={id:pending.body.requestId,station:pending.body.targetStation,custom:false};
     else clear(pending.body.requestId);
     pending=null;
    }
    set(pending||recovered?'전송 결과 미확인 · 같은 환자 확인':error.message,pending||recovered?'pending':'error');
   }finally{sending=false;update();if(current())r91Fit();}
  });update();
 }
 dockCallForm.hidden=false;
}

// The same-origin, authenticated QuickWork iframe can fill a draft only.
function sgOpenClinicalForm(req){
 if(!booted||IS_TRAINING||!currentUser||req?.account!==currentUser.id||work19Away||workPrefs.privacy||frontdeskMode||largeView||busy||clientDirty||effInline||!userCan('view')||!userCan('edit')||document.querySelector('dialog[open]'))return false;
 if(!['add','away','discharge','admit','memo','caution','delete'].includes(req.op)||(req.op==='delete'&&!canManageStaff()))return false;
 const b=state.beds.find(x=>x.id===req.bed);
 if(!b||(b.visitId||'')!==req.visit||!boardCommands(b,state.patients.find(p=>p.id===b.patientId),state.visits.find(v=>v.id===b.visitId),false).some(x=>x.id===req.op))return false;
 const target=document.createElement('button');
 Object.assign(target.dataset,{id:b.id,visit:b.visitId||'',patient:b.patientId||'',command:req.op});
 void boardRunCommand(target).catch(fail);
 return true;
}
// The Windows host forwards only the selected bed, visit, actor and operation to its own board.
if(window.__REFOUM_UNIFIED_CONTEXT__&&window.top===window)window.rfOpenForm181=req=>{
 if(!booted||!currentUser||!state?.beds?.length||busy)return null;
 if(!Number.isSafeInteger(req?.at)||Math.abs(Date.now()-req.at)>15000||req.account!==currentUser.id)return false;
 return sgOpenClinicalForm(req);
};
window.refoumBedForm=(child,req)=>{
 const frame=document.getElementById('flowQuickFrame');
 return Boolean(frame&&!frame.hidden&&frame.contentWindow===child&&sgOpenClinicalForm(req));
};
if(window.__REFOUM_UNIFIED_CONTEXT__&&window.top===window&&typeof BroadcastChannel==='function'){
 const receiver=new BroadcastChannel('refoum-sage-forms-v1');
 const handled=new Set();
 receiver.onmessage=({data})=>{
  if(data?.type!=='request'||!document.hasFocus()||document.hidden||!booted||!currentUser||typeof data.request!=='string'||Date.now()-data.at>8000||handled.has(data.request))return;
  handled.add(data.request);setTimeout(()=>handled.delete(data.request),8500);
  receiver.postMessage({type:'result',request:data.request,opened:sgOpenClinicalForm(data)});
 };
}
window.refoumEmbeddedDockDraft=(child,value)=>{
 const frame=document.getElementById('flowQuickFrame');
 if(!frame||frame.hidden||frame.contentWindow!==child||!dockCallAllowed()||!dockCallForm||dockCallForm.hidden)return false;
 if(value===undefined)return true;
 if(typeof value!=='string'||!value.trim()||value.length>40)return false;
 const f=dockCallForm.querySelector('input');
 if(!f||f.readOnly)return false;
 f.value=value.trim();f.dispatchEvent(new Event('input',{bubbles:true}));f.focus({preventScroll:true});return true;
};
document.addEventListener('change',e=>{if(e.target.id==='fdCallTarget'&&booted)queueMicrotask(r9Sync);});

function r9Sync(){
 if(!booted)return;const key=r9Key();if(key!==r9Scope){r9Pending.clear();r9Animation.clear();r9KnownDone.clear();r9Scope=key;try{r9Prefs=PTInteraction9.normalize(JSON.parse(deviceStorage.getItem(key)||'{"drawer":false}'));}catch{r9Prefs=PTInteraction9.normalize();}r9Drawer(false,false);}
 for(const t of state.sessions)if(!r9KnownDone.has(t.id))r9KnownDone.set(t.id,r9Confirmed(t));
 $('#workNavSurface [data-r9="close-drawer"]')?.remove();
 let access=$('#r9Access');if(!access){access=document.createElement('nav');access.id='r9Access';access.setAttribute('aria-label','빠른 업무 접근');document.body.append(access);}
 const p=r9SettingsDraft||r9Prefs;document.body.classList.remove('r9-access-bar');document.body.classList.toggle('r91-access-visible',p.access!=='off');access.hidden=p.access==='off';access.dataset.mode=p.access;access.dataset.size=p.size;
 const html=(id,extra='')=>`<button type="button" class="r91-item" data-r9-action="${id}" ${extra} title="${r9Labels[id][0]}" aria-label="${id==='r9-settings'?'빠른 접근 설정':r9Labels[id][0]}" ${id===r91Active?'aria-current="page"':''}>${icon(r9Labels[id][1])}${p.labels?`<span>${r9Labels[id][0]}</span>`:''}</button>`;
 let pendingStatus=$('#r9PendingStatus');if([...r9Pending.values()].some(p=>p.uncertain)){if(!pendingStatus){pendingStatus=document.createElement('div');pendingStatus.id='r9PendingStatus';document.body.append(pendingStatus);}pendingStatus.innerHTML='<span>완료 저장 결과 확인 필요</span><button type="button" class="btn small" data-r9="reconcile">저장 결과 확인</button>';}else pendingStatus?.remove();
 const direct=p.items.filter(r9Allowed),all=PTInteraction9.actions.filter(id=>id!=='r9-settings'&&r9Allowed(id));
 const content=direct.map(id=>html(id,'data-r91-direct')).join('')+`<details class="r91-more"><summary class="r91-item" title="더보기" aria-label="빠른 업무 더보기">${icon('more')}${p.labels?'<span>더보기</span>':''}</summary><div class="r91-more-list">${all.map(id=>html(id,`data-r91-more="${id}"`)).join('')}</div></details>`+html('r9-settings');
 const signature=p.access+'|'+p.size+'|'+p.labels+'|'+content;if(access.dataset.signature!==signature){access.dataset.signature=signature;access.innerHTML=content;}
 syncDockCall(access);r91Observe();r91Fit();window.RefoumLiquidAppearance?.request();
 const top=$('#workStatusSurface .work-status-line');if(top&&!$('#r9Refresh')){const b=document.createElement('button');b.id='r9Refresh';b.type='button';b.className='btn small';b.dataset.r9='refresh';b.textContent='↻ 새로고침';top.append(b);}
}
function r9Settings(){r9SettingsDraft=PTInteraction9.normalize(r9Prefs);r9SettingsDraft.items=r9SettingsDraft.items.filter(r9Allowed);openModal('빠른 접근 설정',`<form id="r9AccessSettings"><label>표시 방식<select name="access">${screenOptions(r9SettingsDraft.access,[['float','작은 플로팅 메뉴'],['off','숨기기']])}</select></label><label>베드 번호 더블클릭<select name="bedNumberAction">${screenOptions(r9SettingsDraft.bedNumberAction,[['transfer','베드 이동 열기'],['detail','기존 상세 보기 유지']])}</select></label><label>메뉴 크기<select name="size">${screenOptions(r9SettingsDraft.size,[['small','작게'],['normal','기본'],['large','크게']])}</select></label><label><input name="labels" type="checkbox" ${r9SettingsDraft.labels?'checked':''}>아이콘과 이름 표시</label><p>바로 표시할 기능을 최대 6개 선택하세요. 폭이 부족하면 더보기로 이동합니다. 나머지 허용 기능도 더보기에서 열 수 있습니다.</p><div id="r9AccessItems"></div><p id="r9SettingsError" role="status"></p><div class="modal-footer"><button type="button" class="btn" data-r9="access-default">기본값</button><button type="button" class="btn" data-r9="access-cancel">취소</button><button type="submit" class="btn primary">저장</button></div></form>`,'r9-access');r9PaintItems();}
function r9PaintItems(){const host=$('#r9AccessItems');if(!host)return;const order=[...r9SettingsDraft.items,...PTInteraction9.actions.filter(id=>!r9SettingsDraft.items.includes(id))].filter(id=>id!=='r9-settings'&&r9Allowed(id));host.innerHTML=order.map(id=>`<div class="r9-pref-item"><label><input type="checkbox" data-r9-item="${id}" ${r9SettingsDraft.items.includes(id)?'checked':''}>${r9Labels[id][0]}</label><button type="button" class="btn small" data-r9-up="${id}" aria-label="${r9Labels[id][0]} 위로">↑</button><button type="button" class="btn small" data-r9-down="${id}" aria-label="${r9Labels[id][0]} 아래로">↓</button></div>`).join('');}
async function r9Refresh(){if(r9RefreshPromise)return r9RefreshPromise;r9RefreshPromise=(async()=>{
 const button=$('#r9Refresh');if(button){button.disabled=true;button.textContent='↻ 갱신 중';}
 try{if(IS_TRAINING||config.mode==='local'){render();return true;}if(busy||clientDirty||effInline)throw Error('저장 또는 편집 중입니다. 완료 후 갱신하세요.');const epoch=sessionEpoch,start=Date.now(),r=await api('/api/state');if(epoch!==sessionEpoch)return false;if(PTInteraction9.current(state,r.state)){syncClock(r.serverTime+(Date.now()-start)/2);applyState(r.state);}online=true;lastSync=Date.now();updateStorage();return true;}catch(e){toast(e.message||'갱신하지 못했습니다. 기존 내용을 유지합니다.',true);return false;}finally{if(button){button.disabled=false;button.textContent='↻ 새로고침';}r9RefreshPromise=null;}
 })().finally(()=>{r9RefreshPromise=null;});return r9RefreshPromise;}
function r9CheckMarkup(t,editable){const pending=r9Pending.has(t.id),done=C.checked(t)||pending,at=r9Animation.get(t.id),age=at===undefined?1000:Date.now()-at,animate=age>=0&&age<300;return `<button type="button" class="rb-control r9-check ${done?'is-done':''} ${animate?'r9-draw':''}" data-action="${done?'check-detail':'board-therapy-primary'}" data-rb65-primary="perform" data-status="${esc(t.status)}" ${sessionAttrs(t)} aria-pressed="${done}" aria-busy="${pending}" ${pending||(!done&&!editable)?'disabled':''} style="--r9-delay:-${Math.max(0,age)}ms" title="${pending?'저장 결과 확인 중':done?'완료 기록 보기':'치료 시행 확인'}"><svg viewBox="0 0 22 22" aria-hidden="true"><rect x="2" y="2" width="18" height="18" rx="3"/><path d="m6 11 4 4 7-8"/></svg><span>${done?'완료':'대기'}</span>${pending?'<i class="r9-save-indicator" aria-label="저장 중"></i>':''}</button>`;}
async function r9Perform(t,command){if(r9Pending.has(t.id))return;const entry={command,requestId:requestNonce(),epoch:sessionEpoch,uncertain:false};r9Pending.set(t.id,entry);r9Animation.set(t.id,Date.now());renderBoard();try{await dispatch(command,{requestId:entry.requestId});r9Pending.delete(t.id);}catch(e){if(e.notSent||e.status||e.staleSession||IS_TRAINING||config.mode==='local')r9Pending.delete(t.id);else{entry.uncertain=true;toast('저장 결과를 확인하지 못했습니다. 새로고침으로 확인하거나 같은 요청을 다시 확인하세요.',true);await r9Refresh();if(C.checked(state.sessions.find(x=>x.id===t.id)||{}))r9Pending.delete(t.id);}throw e;}finally{renderBoard();r9Sync();}}
function r9Confirmed(t){return C.trackingMode(t)==='check'?C.checked(t):t.status==='completed'&&!rb65PendingAlerts(t).length;}
function r9Reconcile(){for(const t of state.sessions){const done=r9Confirmed(t);if(done&&r9KnownDone.get(t.id)===false&&!r9Pending.has(t.id))r9Animation.set(t.id,Date.now());r9KnownDone.set(t.id,done);}for(const [id,p]of r9Pending){if(p.epoch!==sessionEpoch||C.checked(state.sessions.find(t=>t.id===id)||{}))r9Pending.delete(id);}}
document.addEventListener('click',async e=>{const b=e.target.closest('[data-r9],[data-r9-action],[data-r9-up],[data-r9-down]');if(!b)return;e.preventDefault();e.stopImmediatePropagation();const op=b.dataset.r9;if(op==='close-drawer'){if(innerWidth<=760)setWorkSidebarOpen(false,true);else r9Drawer(false);return;}if(op==='reconcile'){for(const [id,p]of r9Pending){if(!p.uncertain||p.epoch!==sessionEpoch)continue;try{await dispatch(p.command,{requestId:p.requestId});r9Pending.delete(id);}catch(error){if(error.status)r9Pending.delete(id);fail(error);}}renderBoard();r9Sync();return;}if(op==='refresh'){await r9Refresh();return;}if(op==='access-cancel'){r9SettingsDraft=null;closeModal();r9Sync();return;}if(op==='access-default'){r9SettingsDraft=PTInteraction9.normalize();$('#r9AccessSettings [name=access]').value='float';$('#r9AccessSettings [name=size]').value='normal';$('#r9AccessSettings [name=bedNumberAction]').value='transfer';$('#r9AccessSettings [name=labels]').checked=true;r9PaintItems();r9Sync();return;}const moved=b.dataset.r9Up||b.dataset.r9Down;if(moved){r9SettingsDraft.items=PTLayout8.move(r9SettingsDraft.items,moved,b.dataset.r9Up?-1:1);r9PaintItems();r9Sync();return;}const id=b.dataset.r9Action;if(!id)return;if(id==='r9-settings'){r9Settings();return;}if(!r9Allowed(id))return;$('#r9Access details')?.removeAttribute('open');r91Active=id;r9Sync();if(id==='staff-chat'){openStaffChat();return;}if(id==='work-board'){document.querySelector('.beds-region')?.scrollIntoView({block:'start',behavior:'smooth'});return;}await action(id,b).catch(fail);},true);
document.addEventListener('change',e=>{const f=e.target.closest('#r9AccessSettings');if(!f||!r9SettingsDraft)return;if(e.target.dataset.r9Item){const id=e.target.dataset.r9Item;r9SettingsDraft.items=e.target.checked?[...new Set([...r9SettingsDraft.items,id])]:r9SettingsDraft.items.filter(x=>x!==id);}else{r9SettingsDraft.access=f.elements.access.value;r9SettingsDraft.size=f.elements.size.value;r9SettingsDraft.labels=f.elements.labels.checked;r9SettingsDraft.bedNumberAction=f.elements.bedNumberAction.value;}r9Sync();});
document.addEventListener('submit',e=>{if(e.target.id!=='r9AccessSettings')return;e.preventDefault();e.stopImmediatePropagation();if(r9SettingsDraft.items.length>6){$('#r9SettingsError').textContent='최대 6개를 선택하세요.';return;}try{const next=PTInteraction9.normalize(r9SettingsDraft);deviceStorage.setItem(r9Scope,JSON.stringify(next));r9Prefs=next;r9SettingsDraft=null;closeModal();r9Sync();}catch{$('#r9SettingsError').textContent='저장하지 못했습니다. 입력을 유지합니다.';}},true);
// Capture gestures only in the bed scroll area and never on business controls.
let r9Pull=null;document.addEventListener('pointerdown',e=>{if(e.pointerType!=='touch'||e.isPrimary===false||workspace8Draft||drag||e.target.closest('button,input,textarea,select,a,[draggable],.grip,.r8-grip'))return;const area=e.target.closest('.room-scroll');if(!area||area.scrollTop>0||window.scrollY>0)return;r9Pull={id:e.pointerId,start:e.clientY,x:e.clientX,area};},{passive:true});
document.addEventListener('pointermove',e=>{if(!r9Pull||r9Pull.id!==e.pointerId)return;if(Math.abs(e.clientX-r9Pull.x)>25){r9Pull=null;$('#r9PullHint')?.remove();return;}const delta=e.clientY-r9Pull.start;if(delta<0){r9Pull=null;$('#r9PullHint')?.remove();return;}if(delta>10){let hint=$('#r9PullHint');if(!hint){hint=document.createElement('div');hint.id='r9PullHint';hint.setAttribute('role','status');r9Pull.area.prepend(hint);}hint.textContent=delta>=75?'↓ 놓으면 새로고침':'↓ 당겨서 새로고침';r9Pull.ready=delta>=75;}},{passive:true});
document.addEventListener('pointerup',e=>{if(!r9Pull||e.pointerId!==r9Pull.id)return;const ready=r9Pull.ready;r9Pull=null;$('#r9PullHint')?.remove();if(ready)void r9Refresh();},{passive:true});document.addEventListener('pointercancel',()=>{r9Pull=null;$('#r9PullHint')?.remove();});
$('#modal')?.addEventListener('close',()=>{if(r9SettingsDraft&&!$('#modal')?.open){r9SettingsDraft=null;r9Sync();}});

// Cancel the browser's native top-edge pan only for this accepted downward touch gesture.
document.addEventListener('touchmove',e=>{if(!r9Pull||e.touches.length!==1)return;const t=e.touches[0];if(t.clientY-r9Pull.start>10&&Math.abs(t.clientX-r9Pull.x)<=25&&e.cancelable)e.preventDefault();},{passive:false});

// R9.1: Fit the compact dock to the real content bounds, preserving the clinical layout.
let r91Active='work-board',r91Observer=null,r91Frame=0;
function r91Schedule(){if(r91Frame)return;r91Frame=requestAnimationFrame(()=>{r91Frame=0;r91Fit();});}
function r91Observe(){if(r91Observer||typeof ResizeObserver==='undefined')return;r91Observer=new ResizeObserver(r91Schedule);for(const node of [document.querySelector('.shell'),$('#workNavSurface'),$('#frontdeskSurface'),$('#nextReceptionSurface'),$('#flowToolMain'),$('#flowToolsSide')])if(node)r91Observer.observe(node);}
document.addEventListener('rf-sage-layout',r91Schedule);
function r91Fit(){
 const board=$('#board');if(board){const gap=parseFloat(getComputedStyle(board).rowGap)||0;board.style.setProperty('--r91-board-row-gap',gap+'px');}
 const access=$('#r9Access');if(!access)return;
 if(access.hidden&&(!dockCallForm||dockCallForm.hidden)){document.body.style.setProperty('--r91-access-reserve','0px');return;}
 const nav=$('#workNavSurface'),rect=nav?.getBoundingClientRect(),visible=nav&&getComputedStyle(nav).display!=='none';
 // A desktop drawer occupies a column; an overlay drawer never shifts the dock.
 const left=0; // The menu is a modal overlay at every size.
 const content=$('#flowToolMain'),tools=$('#flowToolsSide');
 const split=tools&&!tools.hidden&&content?.parentElement?.dataset.toolsCompact==='false'&&content.clientWidth>0;
 const right=split?Math.min(document.documentElement.clientWidth,content.getBoundingClientRect().right):document.documentElement.clientWidth;
 const available=Math.max(100,right-left-24);
 access.style.left=(left+(right-left)/2)+'px';access.style.maxWidth=available+'px';
 const direct=[...access.querySelectorAll('[data-r91-direct]')];direct.forEach(b=>b.hidden=false);
 const more=access.querySelector('details'),settings=access.querySelector('[data-r9-action="r9-settings"]'),summary=more?.querySelector('summary');
 const width=()=>{const nodes=[...direct.filter(b=>!b.hidden),summary,settings].filter(Boolean),style=getComputedStyle(access);return nodes.reduce((n,b)=>n+b.getBoundingClientRect().width,0)+Math.max(0,nodes.length-1)*(parseFloat(style.columnGap)||0)+(parseFloat(style.paddingLeft)||0)+(parseFloat(style.paddingRight)||0)+2;};
 while(width()>available&&direct.some(b=>!b.hidden))direct.filter(b=>!b.hidden).at(-1).hidden=true;
 const shown=new Set(direct.filter(b=>!b.hidden).map(b=>b.dataset.r9Action));
 for(const b of access.querySelectorAll('[data-r91-more]'))b.hidden=shown.has(b.dataset.r91More);
 const navRect=access.getBoundingClientRect();let reserve=navRect.height+24;
 if(dockCallForm&&!dockCallForm.hidden){
  dockCallForm.style.maxWidth=available+'px';const shift=parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--sg-shift'))||0;
  const space=Math.max(0,available-dockCallForm.offsetWidth);
  dockCallForm.style.left=(left+(right-left)/2+shift*space/2)+'px';dockCallForm.style.bottom=(access.hidden?16:Math.ceil(innerHeight-navRect.top+8))+'px';
  reserve+=dockCallForm.offsetHeight+12;
 }
 document.body.style.setProperty('--r91-access-reserve',Math.ceil(reserve)+'px');
}
window.addEventListener?.('refoum-liquid-layout',()=>{
 if(booted && state && document.getElementById('board'))renderBoard();
 r91Schedule();
});
window.addEventListener?.('resize',r91Schedule);
// Keep keyboard actions above the floating bar. Do not shift a control under the mouse.
document.addEventListener('focusin',e=>{
 const b=e.target;
 if(!b?.closest?.('#board .rb-card')||!b.matches(':focus-visible'))return;
 requestAnimationFrame(()=>{
  if(document.activeElement!==b||!b.isConnected||!dockCallForm||dockCallForm.hidden)return;
  const port=b.closest('#flowToolMain')||document.scrollingElement;
  const bar=dockCallForm.getBoundingClientRect(),r=b.getBoundingClientRect();
  if(!port||bar.width<1||r.right<=bar.left||r.left>=bar.right||r.bottom<=bar.top-6||r.top>=bar.bottom)return;
  const delta=Math.ceil(r.bottom-bar.top+8);
  if(delta>0&&r.top-delta>=port.getBoundingClientRect().top)port.scrollTop+=delta;
 });
});
document.addEventListener('click',e=>{const details=$('#r9Access details');if(details?.open&&!details.contains(e.target))details.open=false;});
document.addEventListener('keydown',e=>{const details=$('#r9Access details');if(e.key==='Escape'&&details?.open){details.open=false;details.querySelector('summary')?.focus();}});
