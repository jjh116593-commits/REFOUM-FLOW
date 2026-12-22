// v1.9.183: the same staff, call and admission records are used in all three modes.
(()=>{
'use strict';
const D=document, W=window;
const labels={frontdesk:'안내데스크',therapy:'물리치료실',manual:'도수치료실',radiology:'방사선실'};
const make=(tag,cls='',text='')=>{const el=D.createElement(tag);el.className=cls;el.textContent=text;return el};
const btn=(text,click,cls='')=>{const el=make('button','c18btn '+cls,text);el.type='button';el.onclick=click;return el};
const time=t=>{const n=Math.max(0,Math.ceil(t/1000));return Math.floor(n/60).toString().padStart(2,'0')+':'+String(n%60).padStart(2,'0')};
let cacheKey='',callDialog,timerDialog,lastSignature='',generation=0,reminder,noticeMounts=new Map(),seen=new Set(),pending=false;
function context(){
 if(D.documentElement.dataset.m180Cover||D.body?.classList.contains('work19-locked'))return null;
 const flow=W.rfCareFlow180?.();
 if(flow)return flow.permit?flow:null;
 const q=W.rfQuick180;if(!q||!q.shell.isConnected||q.api.preview)return null;
 return {owner:q.me.role==='owner',id:q.me.id,station:q.source(),version:q.api.serverBuild,privacy:q.privacy,refresh:q.refresh,edit:q.canEdit()};
}
const key=c=>c?JSON.stringify([c.id,c.station,c.privacy]):'';
function readPref(c,k,alt){
 try{return JSON.parse(localStorage.getItem('rf180:'+k+':'+c.id))??alt}catch{return alt}
}
function writePref(c,k,v){
 try{localStorage.setItem('rf180:'+k+':'+c.id,JSON.stringify(v))}catch{}
}
async function request(c,data,extra=''){
 if(!c||key(c)!==key(context()))throw Error('직원 계정과 호출 구역을 확인하세요.');
 const r=await fetch('/api/care180?station='+encodeURIComponent(c.station)+(c.privacy?'':'&mask=off')+extra,
 {cache:'no-store',credentials:'same-origin',signal:AbortSignal.timeout(9000),...(data?{method:'POST',headers:{'Content-Type':'application/json','X-Care-Version':c.version},body:JSON.stringify({...data,account:c.id})}:{})});
 const body=await r.json();
 if(key(c)!==key(context()))throw Error('직원 계정이 변경되었습니다.');
 if(r.status===401||r.status===403&&!data||body.account&&body.account!==c.id){
  for(const d of D.querySelectorAll('.c18dialog[open]'))d.close();
  resetSession();throw Error('직원 계정을 다시 확인하세요.');
 }
 if(!r.ok)throw Error(body.error||body.message||'현황을 다시 확인하세요.');
 return body;
}
function popup(title,onClose){
 const dialog=make('dialog','c18dialog'),head=make('header'),body=make('div','c18body'),output=make('div','c18output');
 dialog.setAttribute('aria-label',title);dialog.dataset.session=key(context());output.setAttribute('role','status');
 head.append(make('strong','',title),btn('닫기',()=>dialog.close()));
 dialog.append(head,body,output);D.body.append(dialog);
 dialog.onclose=()=>{dialog.remove();onClose?.()};dialog.showModal();return {dialog,body,output};
}
function callOp(parent,row,c,mini=false){
 const zone=make('div','c18row'),info=make('small','c18hint'),b=make('div','c18buttons');
 const active=row.owner&&(row.own?'내가 담당 중':row.owner+' 담당 중');
 const state=row.completed?'안내 완료':active||(row.answered?'응답함':'담당자 없음');
 zone.append(make('b',row.completed?'c18ok':active?'c18active':'c18warn',state));
 if(!mini)zone.append(make('small','',row.received?'PC 수신':'PC 수신 미확인'));
 function add(op,label,cls){
  const action=btn(label,async()=>{
   if(pending)return;
   pending=true;action.disabled=true;info.textContent='저장 중…';
   try{
    await request(c,{op,calledAt:row.calledAt,id:row.id,version:row.version});
    info.textContent='저장했습니다.';await poll();
   }catch(e){info.textContent=e.message;void poll()}
   finally{pending=false;action.disabled=false}
  },cls);b.append(action);
 }
 if(!row.completed&&row.target===c.station){
  if(!row.owner)add('claim','제가 갈게요','c18primary');
  else if(row.own){add('finish','안내 완료','c18primary');add('release','담당 넘기기','');}
  else if(c.owner)add('release','담당 해제','');
 }
 parent.append(zone,b,info);
}
function repaintNotices(c,data){
 const recent=new Map(data.calls.map(x=>[x.id,x]));
 for(const [mount,id] of noticeMounts){
  if(!mount.isConnected){noticeMounts.delete(mount);continue}
  const row=recent.get(id);
  const sig=JSON.stringify([key(c),row?.version,row?.completed,row?.answered,row?.owner]);
  if(mount.signature===sig)continue;
  mount.signature=sig;mount.replaceChildren();
  if(row)callOp(mount,row,c,true);
 }
}
function bindNotice(root,id){
 const mount=make('div','c18notice');root.append(mount);noticeMounts.set(mount,id);
 void poll();
}
function showReminder(c,data){
 const seconds=Number(readPref(c,'remind',60));
 const eligible=data.calls.filter(row=>row.target===c.station&&!row.completed&&!row.answered&&!row.owner&&
  data.serverAt-row.calledAt>=seconds*1000&&data.serverAt-row.calledAt<=600000&&seconds>0);
 const newRows=eligible.filter(row=>!seen.has(row.id+':'+row.version));
 if(!eligible.length||callDialog||D.hidden||W.parent!==W){reminder?.remove();reminder=null;return}
 if(newRows.length){
  newRows.forEach(row=>seen.add(row.id+':'+row.version));
  if(seen.size>600)seen=new Set([...seen].slice(-250));
  if(!reminder){
   reminder=make('div','c18remind');reminder.setAttribute('role','status');
   reminder.append(btn('',openCalls,'c18primary'),btn('닫기',()=>{reminder?.remove();reminder=null}));
   D.body.append(reminder);
  }
 }
 if(reminder)reminder.firstChild.textContent='담당자 없는 호출 '+eligible.length+'건 · 확인';
}
function showCalls(c,data){
 if(!callDialog)return;
 const signature=JSON.stringify(data.calls);
 if(lastSignature===signature)return;
 lastSignature=signature;
 const {list}=callDialog;list.replaceChildren();
 if(!data.calls.length){list.append(make('p','c18empty','최근 한 시간 동안 보낸 호출과 이 구역에 도착한 호출이 없습니다.'));return}
 data.calls.forEach(row=>{
  const article=make('article'),meta=make('div','c18row');
  meta.append(make('small','',(labels[row.source]||'직원')+' → '+labels[row.target]),make('time','',new Date(row.calledAt).toLocaleTimeString('ko-KR',{hour:'2-digit',minute:'2-digit'})));
  article.append(meta,make('strong','c18subject',row.label));
  callOp(article,row,c);list.append(article);
 });
}
function resetSession(){
 generation++;lastSignature='';seen.clear();reminder?.remove();reminder=null;
 for(const d of D.querySelectorAll('.c18dialog[open]'))if(d.dataset.session!==key(context()))d.close();
 for(const n of noticeMounts.keys()){n.replaceChildren();n.signature=''}
}
function paintReviews(ids){
 const pending=new Set(ids);
 for(const bed of D.querySelectorAll('#board article[data-bed],.quick-green .bed[data-bed-id]')){
  if(pending.has(bed.dataset.bed||bed.dataset.bedId))bed.setAttribute('data-rf180-review','배정 검토 중');
  else bed.removeAttribute('data-rf180-review');
 }
 for(const select of D.querySelectorAll('#flowAdmitForm select[name=bedId],#careBatch select[data-queue]')){
  for(const opt of select.options){
   const label=opt.textContent.replace(/ · 동료 검토 중$/,'')+(pending.has(opt.value)?' · 동료 검토 중':'');
   if(label!==opt.textContent)opt.textContent=label;
  }
 }
}
let passiveDue=0;
async function poll(passive=false){
 const c=context();
 if(key(c)!==cacheKey){resetSession();cacheKey=key(c)}
 if(!c||D.hidden||W.rfQuick180?.sidebar&&W.frameElement?.hidden)return;
 // Active notices and explicit actions refresh immediately. A passive embedded
 // panel doesn't need a second stream of reminders from its visible parent.
 if(passive&&(!callDialog&&!noticeMounts.size&&W.parent!==W||Date.now()<passiveDue))return;
 passiveDue=Date.now()+(callDialog||noticeMounts.size?4400:8800);
 const stamp=++generation;
 try{
  const data=await request(c);
  if(generation!==stamp)return;
  paintReviews(data.reviews);repaintNotices(c,data);showCalls(c,data);showReminder(c,data);
  if(callDialog&&!callDialog.output.textContent.startsWith('안내 완료'))callDialog.output.textContent='안내 완료는 입실과 별개입니다. 담당을 넘기면 같은 구역의 동료가 다시 맡을 수 있어요.';
 }catch(e){
  if(generation!==stamp)return;
  if(callDialog)callDialog.output.textContent='최근 수신 확인 실패 · '+e.message;
  reminder?.remove();reminder=null;paintReviews([]);
 }
}
function openCalls(){
 const c=context();if(!c||callDialog)return;
 lastSignature='';reminder?.remove();reminder=null;
 const modal=popup('호출 담당 · 최근 1시간',()=>{callDialog=null});
 const options=make('div','c18row'),select=make('select'),list=make('div','c18list');
 select.setAttribute('aria-label','미담당 호출 재알림');
 for(const [value,text] of [[30,'30초 후'],[60,'1분 후'],[120,'2분 후'],[300,'5분 후'],[0,'사용 안 함']])select.add(new Option(text,value));
 select.value=String(readPref(c,'remind',60));
 select.onchange=()=>{writePref(c,'remind',Number(select.value));void poll()};
 options.append(make('label','',labels[c.station]+' · 미담당 재알림'),select);
 list.textContent='호출 내역을 불러오고 있습니다.';
 modal.body.append(options,list);callDialog={...modal,list};void poll();
}
function review(bed){
 const c=context();
 if(!c?.edit||c.privacy)return;
 const beds=Array.isArray(bed)?bed:bed?[bed]:[];
 request(c,{op:'review',beds}).then(x=>paintReviews(x.reviews)).catch(()=>{});
}
function watchAdmission(form){
 const c=context(),select=form.elements.bedId;
 if(!c?.edit||c.privacy)return;
 const hint=make('small','c18candidate');hint.hidden=true;
 if(select)select.closest('label').append(hint);
 const modal=form.closest('dialog');
 const chosen=()=>Array.from(form.querySelectorAll('select[name=bedId],select[data-queue]'),x=>x.value).filter(Boolean);
 const stop=()=>{
  clearInterval(handle);
  if(key(context())===key(c)&&!D.querySelector('dialog[open] :is(#careBatch,#flowAdmitForm)'))review([]);
  modal?.removeEventListener('close',stop);
 };
 function paint(){
  if(!form.isConnected||modal&&!modal.open||key(context())!==key(c)){stop();return}
  review(chosen());
  if(!select)return;
  loadBoard(c).then(board=>{
   if(!form.isConnected)return;
   const endings=board.beds.filter(b=>b.visitId&&b.therapies.some(t=>t.status==='running')&&
    b.therapies.every(t=>['running','completed','stopped'].includes(t.status)))
    .map(b=>({name:b.label,ms:Math.max(...b.therapies.map(t=>t.status==='running'?t.deadlineAt:0))-board.serverAt}))
    .filter(r=>r.ms>0&&r.ms<=600000).sort((a,b)=>a.ms-b.ms);
   hint.hidden=!endings.length;
   if(endings.length)hint.textContent=endingText(endings[0]);
  }).catch(()=>{hint.hidden=true});
 }
 const handle=setInterval(paint,7000);
 modal?.addEventListener('close',stop,{once:true});
 form.addEventListener('change',e=>{if(e.target.matches('select[name=bedId],select[data-queue]'))review(chosen())});
 paint();
}
function endingText(x){return x.name+' · 마지막 타이머 약 '+Math.ceil(x.ms/60000)+'분 후 종료 예정. 퇴실·정리 후에만 배정하세요.'}
async function reorder(id){
 const c=context();if(!c?.edit||c.privacy)return;
 const {body,dialog,output}=popup('대기 순서 변경');
 try{
  output.textContent='현재 순서를 확인합니다.';
  const data=await request(c,null,'&view=order');
  if(!dialog.open)return;
  const idx=data.order.findIndex(row=>row.id===id),q=data.order[idx];
  if(!q||data.order.length<2)throw Error('순서를 바꿀 대기 환자가 없습니다.');
  const select=make('select'),reason=make('input');
  select.setAttribute('aria-label','이동할 순서');
  data.order.forEach(({name,chart},i)=>select.add(new Option((i+1)+'번'+(i===idx?' · 현재':' · '+name+' '+(chart||'')),String(i))));
  select.value=String(idx);reason.placeholder='순서를 변경하는 사유';reason.maxLength=80;
  reason.setAttribute('aria-label','순서 변경 사유');
  const save=btn('순서 변경',async()=>{
   if(select.value===String(idx)||!reason.value.trim()){output.textContent='다른 순서와 변경 사유를 입력하세요.';return}
   save.disabled=true;
   try{
    await request(c,{op:'reorder',revision:data.revision,queueId:id,to:Number(select.value),reason:reason.value.trim()});
    dialog.close();void c.refresh();
   }catch(e){output.textContent=e.message;save.disabled=false}
  },'c18primary');
  body.append(make('strong','c18subject',q.name+' · '+(q.chart||'차트 미등록')+' · 현재 '+(idx+1)+'번'),select,reason,save);
  output.textContent=(q.reason?'직전 변경 · '+q.reason+' / ':'')+'대기 시작 시각과 대기표 번호는 바뀌지 않습니다.';
 }catch(e){output.textContent=e.message}
}
D.addEventListener('click',e=>{
 const b=e.target.closest?.('[data-rf180-order]');
 if(b){b.closest('[popover]')?.hidePopover?.();void reorder(b.dataset.rf180Order)}
});
async function loadBoard(c){
 const q=W.rfQuick180;
 if(q?.shell.isConnected&&q.board()&&Math.abs(q.stamp()-q.board().serverAt)<12000)return q.board();
 const r=await fetch('/api/fix67/quick-board',{cache:'no-store',credentials:'same-origin',signal:AbortSignal.timeout(8000)});
 if(!r.ok||key(c)!==key(context()))throw Error('베드 현황을 다시 확인하세요.');
 return r.json();
}
function openTimers(){
 const c=context();if(!c||timerDialog)return;
 const modal=popup('치료 종료 예정',()=>{clearInterval(interval);timerDialog=null});
 timerDialog=modal;
 const head=make('div','c18row'),list=make('div','c18list');
 const filter=make('select');
 filter.setAttribute('aria-label','타이머 표시 범위');
 for(const [value,text] of [['ten','10분 내 종료'],['three','가까운 3개'],['all','전체'],['pinned','고정 베드']])filter.add(new Option(text,value));
 const choose=readPref(c,'timerView','ten');if(['ten','three','all','pinned'].includes(choose))filter.value=choose;
 const saved=readPref(c,'pins',[]),pins=new Set(Array.isArray(saved)?saved:[]);
 head.append(make('strong','','남은 시간순'),filter);modal.body.append(head,list);
 let clock=0,data=null,lastFetch=0,busy=false,failed=false,prior='';
 function render(){
  if(!data)return;
  const now=Date.now()+clock;
  const all=data.beds.flatMap(b=>b.therapies.filter(t=>['running','paused'].includes(t.status)).map(t=>({b,t,remaining:t.status==='paused'?t.remainingMs:t.deadlineAt-now})));
  const timers=all.filter(a=>a.t.status==='running').sort((a,b)=>a.remaining-b.remaining);
  const soon=timers.filter(t=>t.remaining>0&&t.remaining<=600000);
  let group=[];
  for(const first of soon){
   const cluster=soon.filter(t=>t.remaining>=first.remaining&&t.remaining-first.remaining<=120000);
   if(cluster.length>group.length)group=cluster;
  }
  const rows=filter.value==='ten'?soon:filter.value==='three'?timers.slice(0,3):[...timers,...all.filter(t=>t.t.status==='paused')].filter(a=>filter.value!=='pinned'||pins.has(a.b.id));
  const signature=JSON.stringify([data.revision,filter.value,rows.map(a=>a.t.id),group.map(a=>a.t.id),[...pins]]);
  if(prior!==signature){
   prior=signature;list.replaceChildren();
   const summary=make('div','c18summary','10분 내 '+soon.length+'건'+(group.length>=2?' · 그중 2분 사이 '+group.length+'건':''));
   list.append(summary);
   // Use only sessions from the currently occupied bed. No treatment is
   // started or acknowledged by this read-only preparation reminder.
   const ready=c.privacy?[]:data.beds.filter(b=>b.visitId&&!b.away&&
    (filter.value!=='pinned'||pins.has(b.id))&&
    b.therapies.some(t=>t.status==='completed')&&b.therapies.some(t=>t.status==='ready')&&
    (b.needsReview||!b.therapies.some(t=>t.status==='running'||t.status==='paused')));
   if(ready.length){
    const prep=make('section','c18prepare');
    prep.append(make('strong','','치료 종료 후 준비'));
    for(const b of ready){
     const names=b.therapies.filter(t=>t.status==='ready').map(t=>t.label);
     prep.append(make('div','',b.label+' · '+names.join(' · ')));
    }
    prep.append(make('small','c18hint','환자와 처방, 치료 부위, 기기 준비 상태를 확인한 후 베드에서 직접 시작하거나 시행을 기록하세요.'));
    list.append(prep);
   }
   if(!rows.length)list.append(make('p','c18empty',filter.value==='pinned'?'전체에서 자주 보는 베드를 고정하세요.':'해당 범위에 타이머가 없습니다.'));
   rows.forEach(({b,t})=>{
    const entry=make('article'),line=make('div','c18row');
    const mark=btn(pins.has(b.id)?'고정 해제':'고정',()=>{
     if(pins.has(b.id))pins.delete(b.id);else pins.add(b.id);
     writePref(c,'pins',[...pins]);render();
    });
    mark.setAttribute('aria-pressed',String(pins.has(b.id)));
    line.append(make('b','',b.label+' · '+t.label),mark);
    const lower=make('div','c18row'),meter=make('div','c18meter'),bar=make('i');
    meter.append(bar);lower.append(meter,make('time'));
    entry.append(line,lower);
    const next=b.therapies.filter(t=>t.status==='ready').map(t=>t.label);
    if(!c.privacy&&next.length&&!ready.includes(b))entry.append(make('small','c18hint','다음 준비 · '+next.join(' · ')));
    list.append(entry);
   });
  }
  list.querySelectorAll('article').forEach((e,i)=>{
   const item=rows[i],paused=item.t.status==='paused',tag=e.querySelector('time');
   e.classList.toggle('c18cluster',group.length>1&&group.includes(item));
   tag.textContent=paused?'일시정지':item.remaining<=0?'종료 확인':time(item.remaining);
   e.querySelector('i').style.width=(paused?0:Math.max(1,Math.min(100,item.remaining/6000)))+'%';
  });
  if(!failed&&!modal.output.textContent)modal.output.textContent='예정 시간입니다. 치료 종료와 다음 치료 시작은 직접 확인하세요.';
 }
 async function tick(){
  if(!modal.dialog.open||key(c)!==key(context())){modal.dialog.close();return}
  if(!busy&&Date.now()-lastFetch>3800){
   busy=true;
   try{
    const q=W.rfQuick180;
    data=await loadBoard(c);lastFetch=Date.now();clock=q?.shell.isConnected&&q.board()===data?q.stamp()-Date.now():data.serverAt-Date.now();
    if(!modal.dialog.open||key(c)!==key(context()))return;
    if(failed)modal.output.textContent='';failed=false;
   }catch{lastFetch=Date.now();data=null;prior='';list.replaceChildren();modal.output.textContent='연결이 지연되고 있습니다. 최신 베드 상태를 확인하세요.';failed=true}
   finally{busy=false}
  }
  render();
 }
 filter.onchange=()=>{writePref(c,'timerView',filter.value);render()};
 const interval=setInterval(tick,1000);void tick();
}
function bindDraft(root,field,id,original){
 const c=context();if(!c||c.privacy||!c.edit)return;
 const tools=make('div','c18draft'),status=make('small','','내 계정에 12시간 보관');
 status.setAttribute('role','status');
 let pending=false;
 const run=async action=>{
  if(pending||!field.isConnected||field.disabled||key(c)!==key(context()))return;
  const text=field.value;
  if(action==='save'&&!text.trim()&&!confirm('이 대기의 내 초안을 지울까요?'))return;
  pending=true;status.textContent='확인 중…';
  try{
   const r=await request(c,{op:'draft',action,queueId:id,...action==='save'?{text,original}:{}});
   if(!field.isConnected||field.disabled)return;
   if(action==='save'){status.textContent=r.saved?'내 초안 보관됨 · 12시간':'내 초안을 지웠습니다.';return}
   if(!r.text){status.textContent='보관한 초안이 없습니다.';return}
   if(field.value!==text||text!==original&&!confirm('입력한 내용을 내 초안으로 바꿀까요?')){status.textContent='입력한 내용을 유지했습니다.';return}
   field.value=r.text;field.focus();status.textContent='불러온 내용을 확인 후 저장하세요.';
  }catch(e){status.textContent=e.message}
  finally{pending=false}
 };
 tools.append(btn('초안 보관',()=>run('save')),btn('불러오기',()=>run('read')),status);
 root.after(tools);
}
W.RfCare180={bindDraft,available:()=>!!context(),openCalls,openTimers,review,watchAdmission,reorder,bindNotice};
setInterval(()=>{void poll(true)},4500);
D.addEventListener('visibilitychange',()=>void poll());
W.addEventListener('rfQuick180',()=>void poll());
W.addEventListener('pagehide',()=>{
 cacheKey='';resetSession();
 for(const d of D.querySelectorAll('.c18dialog[open]'))d.close();
});
const guard=new MutationObserver(()=>{
 if(!context()){cacheKey='';resetSession()}
});
guard.observe(D.documentElement,{attributes:true,attributeFilter:['data-m180-cover']});
if(D.body)guard.observe(D.body,{attributes:true,attributeFilter:['class']});
})();
