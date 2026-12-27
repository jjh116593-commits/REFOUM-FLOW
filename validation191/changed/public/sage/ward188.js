/* FLOW and SIGNAL share the same rules for the next timer.
   Selection is ephemeral. Admission and undo still use the existing review,
   permission checks, transactions and audit trail. */
(()=>{
 'use strict';
 function nextTimer(rows,review,away){
  if(review||away||!rows.some(t=>['completed','stopped'].includes(t.status))||
     rows.some(t=>['running','paused'].includes(t.status)))return null;
  return rows.find(t=>t.status==='ready'&&(t.mode||t.trackingMode||'timer')==='timer'&&t.plannedSec>0)||null;
 }
 const make=(tag,cls,value)=>{
  const n=document.createElement(tag);n.className=cls;
  if(value!=null)n.textContent=value;
  if(tag==='button')n.type='button';
  return n;
 };
 let context,selection=null,expiry;
 const current=()=>{
  if(!context||!selection)return null;
  const c=context();
  if(c.can&&selection.epoch===c.sessionEpoch){
   const q=c.state.queue.find(q=>q.id===selection.id&&q.status==='waiting'&&!q.away&&q.identityStatus!=='unresolved'&&q.chart);
   if(q&&selection.name===q.name&&selection.chart===q.chart)return q;
  }
  selection=null;return null;
 };
 const eligible=(state,id,queueId)=>state.beds.some(b=>b.id===id&&!b.visitId&&(b.readiness||'ready')==='ready')&&
   !state.queue.some(q=>q.id!==queueId&&q.status==='waiting'&&q.admission186?.bedId===id);
 function picker(q,esc){
  if(!context||!context().can||!q.chart||q.away||q.identityStatus==='unresolved')return '';
  const chosen=selection?.id===q.id&&!!current();
  return `<button type="button" class="btn small wardPick" data-ward-pick="${esc(q.id)}" aria-label="${esc(q.name)} 바로 배정" aria-pressed="${chosen}">${chosen?'배정 중':'바로 배정'}</button>`;
 }
 function choose191(label,timers,start){
  if(!timers.length)return;
  const d=make('dialog','perf189 perfTasks'),head=make('h3','',label+' · 함께 시작');
  d.setAttribute('aria-label','함께 시작할 치료 선택');d.append(head);
  const choices=timers.map(t=>{
   const line=make('label','choose191'),check=document.createElement('input');check.type='checkbox';
   line.append(check,document.createTextNode(t.label+(t.status==='paused'?' · 재개':' · 시작')));d.append(line);return {check,t};
  });
  const go=make('button','perfBtn','선택한 치료 시작');go.disabled=true;
  d.onchange=()=>{go.disabled=!choices.some(x=>x.check.checked)};
  const cancel=make('button','perfBtn','취소');cancel.onclick=()=>d.close();
  go.onclick=()=>{
   const picked=choices.filter(x=>x.check.checked).map(x=>x.t);
   if(!picked.length||!confirm(label+' · '+picked.map(t=>t.label).join(', ')+'\n치료 대상과 장비 준비를 확인하셨나요?'))return;
   d.close();start(picked.map(t=>t.id));
  };
  d.append(cancel,go);d.onclose=()=>d.remove();document.body.append(d);d.showModal();
 }
 function boardPaint(){
  if(!context)return;
  const board=document.getElementById('board');
  if(!board)return;
  const c=context(),q=current(),enabled=board.classList.contains('rb-board');
  const cards=board.querySelectorAll('.rb-card[data-bed]');
  const prior=document.getElementById('wardChoice');
  if(!enabled||!q)prior?.remove();
  document.querySelectorAll('#waitingDock [data-ward-pick]').forEach(btn=>{
   const chosen=btn.dataset.wardPick===q?.id;
   btn.setAttribute('aria-pressed',String(chosen));
   if(btn.textContent!==(chosen?'배정 중':'바로 배정'))btn.textContent=chosen?'배정 중':'바로 배정';
   btn.closest('.waiting-ticket')?.classList.toggle('wardPicked',chosen);
  });
  document.querySelectorAll('#sgStrip [data-id]').forEach(btn=>{
   const show=q&&enabled&&eligible(c.state,btn.dataset.id,q.id);
   btn.classList.toggle('wardTarget',!!show);
   if(show&&!btn.querySelector('.wardTo')){
    const to=make('span','wardTo','여기 배정 →');
    btn.append(to);
   }else if(!show)btn.querySelector('.wardTo')?.remove();
  });
  clearTimeout(expiry);
  const recent=c.can&&enabled?c.undo():null;
  const r=recent?.ok&&recent.record?.type==='ADMIT'?recent.record:null;
  const visitId=r?.deltas.find(d=>d.key==='queue'&&d.before?.status==='waiting'&&d.after?.status==='admitted')?.after.visitId;
  for(const card of cards){
   const id=card.dataset.bed,bed=c.state.beds.find(b=>b.id===id);
   const show=q&&eligible(c.state,id,q.id);
   card.classList.toggle('wardTarget',!!show);
   const empty=card.querySelector('.rb-empty');
   if(show&&empty&&!empty.querySelector('.wardAssign')){
    const btn=make('button','wardAssign',c.bedTitle(bed)+'에 배정');
    btn.dataset.wardAssign=id;btn.title='환자와 오늘 치료를 확인한 뒤 입실을 확정합니다.';
    empty.append(btn);
   }else if(!show)empty?.querySelector('.wardAssign')?.remove();
   const footer=card.querySelector('.rb-card-tools');
   card.querySelector('.wardSuccess')?.remove();
   const old=card.querySelector('.actions191'),visit=bed?.visitId&&c.state.visits.find(v=>v.id===bed.visitId);
   const timers=footer&&c.can&&visit&&!visit.away?c.timers(bed):[],undo=footer&&c.can&&visit?c.revertible(bed):[];
   if(timers.length>1||undo.length){
    const signature=JSON.stringify([c.state.revision,bed.visitId,undo.map(t=>t.id),timers.map(t=>t.id)]);
    if(old?.dataset.key!==signature){
     old?.remove();const box=make('div','actions191');box.dataset.key=signature;
     const guard=()=>{const latest=context();return latest.can&&latest.state.revision===c.state.revision&&latest.sessionEpoch===c.sessionEpoch};
     const target=c.bedTitle(bed)+' · '+visit.name;
     if(timers.length>1){
      const go=make('button','wardUndo','선택 시작');go.type='button';
      go.onclick=()=>choose191(target,timers,ids=>{if(guard())void c.start(bed,ids).catch(e=>c.toast(e.message,true));else c.toast('최신 환자와 치료를 다시 확인하세요.',true)});box.append(go);
     }
     for(const t of undo){
      const btn=make('button','wardUndo',t.label+' 시작 정정');btn.type='button';
      btn.onclick=()=>{const reason=prompt(target+' · '+t.label+' 시작을 되돌리는 사유');if(reason?.trim()&&guard())void c.undoStart(bed,t,reason).catch(e=>c.toast(e.message,true))};
      box.append(btn);setTimeout(()=>{btn.remove();if(!box.childElementCount)box.remove()},Math.max(0,t.runStartedAt+30000-c.now()));
     }
     footer.before(box);
    }
   }else old?.remove();
   if(!q&&footer&&visitId&&bed?.visitId===visitId){
    const note=make('div','wardSuccess','✓ 배정 완료 · 치료 시작 전');
    const undo=make('button','wardUndo','배정 취소');
    undo.dataset.wardUndo=r.id;
    note.append(undo);footer.before(note);
    expiry=setTimeout(()=>note.remove(),Math.max(0,600000-(c.now()-r.at)));
   }
  }
  if(!enabled||!q)return;
  const notice=prior||make('div','wardChoice');
  notice.id='wardChoice';notice.setAttribute('role','status');
  const count=c.state.beds.filter(b=>eligible(c.state,b.id,q.id)).length;
  const conflict=selection.bed&&!eligible(c.state,selection.bed,q.id);
  const message=count?(conflict?'선택한 베드를 사용할 수 없습니다. 다른 빈 베드를 선택하세요.':'빈 베드를 선택하세요.'):'지금 배정할 수 있는 빈 베드가 없습니다.';
  const cancel=make('button','wardCancel','선택 취소');
  cancel.dataset.wardCancel='';
  notice.classList.toggle('wardWarn',!!conflict||!count);
  notice.replaceChildren(make('strong','',q.name),make('span','',q.chart),make('span','wardGuide',message),cancel);
  if(!prior)board.before(notice);
 }
 function select(id){
  const c=context();
  if(!c.can)return;
  const row=c.state.queue.find(q=>q.id===id&&q.status==='waiting'&&!q.away&&q.identityStatus!=='unresolved');
  selection=row&&selection?.id!==id?{id,name:row.name,chart:row.chart,epoch:c.sessionEpoch}:null;
  if(selection&&!document.querySelector('#board.rb-board .rb-card')){
   selection=null;c.showFlowAdmission(id);return;
  }
  boardPaint();
  if(selection){
   const target=document.querySelector('#sgStrip:not([hidden]) .wardTarget')||document.getElementById('wardChoice');
   target?.scrollIntoView({block:'nearest',inline:'nearest'});
  }
 }
 function handle(e){
  if(!context)return;
  const el=e.target.closest?.('[data-ward-pick],[data-ward-assign],[data-ward-cancel],[data-ward-undo],#sgStrip .wardTarget');
  if(!el)return;
  e.preventDefault();e.stopImmediatePropagation();
  const c=context();
  try{
   if(!c.can||document.querySelector('dialog[open]')){selection=null;boardPaint();return}
   if(el.hasAttribute('data-ward-pick'))return select(el.dataset.wardPick);
   if(el.hasAttribute('data-ward-cancel'))return select(null);
   if(el.dataset.wardUndo){
    const u=c.undo();
    if(u.ok&&u.record.type==='ADMIT'&&u.record.id===el.dataset.wardUndo)c.showNextUndo();
    else {boardPaint();c.toast('치료 시작 또는 기록 변경으로 이 배정을 취소할 수 없습니다.',true)}
    return;
   }
   const id=el.dataset.wardAssign||el.dataset.id,q=current();
   if(!q||!eligible(c.state,id,q.id)){boardPaint();c.toast('최신 대기 목록과 빈 베드를 확인하세요.',true);return}
   selection.bed=id;c.showFlowAdmission(q.id,id);
  }catch(error){c.toast(error.message,true)}
 }
 document.addEventListener('click',handle,true);
 document.addEventListener('keydown',e=>{
  if(selection&&e.key==='Escape'&&!document.querySelector('dialog[open]')&&!e.target.closest?.('input,textarea,[contenteditable]')){
   selection=null;boardPaint();
  }
 });
 window.RFWard188={nextTimer,choose191,bind:fn=>{context=fn},picker,boardPaint};
})();
