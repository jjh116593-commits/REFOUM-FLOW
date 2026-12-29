(()=>{
'use strict';
// Only persist identifiers in the DOM. Drafts and request bodies live in this
// authenticated document, never in history, console, URL or persistent storage.
const q=(s,r=document)=>r.querySelector(s);
function make(tag,cls='',text=''){const n=document.createElement(tag);n.className=cls;n.textContent=text;return n}
function button(label,fn,primary=false){
 const b=make('button','r188btn'+(primary?' primary188':''),label);b.type='button';b.onclick=fn;return b
}
const unknown=e=>!e.staleSession&&(!e.status||[408,500,502,503,504].includes(e.status));
const active=new Map();
// A restart leaves only a random request number and timestamp. No names,
// patient identifiers, command parameters or offline mutation queue.
const requestKey=(actor,id)=>'rf193:pending:'+actor+':'+id;
function track193(actor,id,save){
 if(!actor||!/^[a-f0-9-]{36}$/i.test(id||''))return;
 try{const key=requestKey(actor,id);if(save)localStorage.setItem(key,String(Date.now()));else localStorage.removeItem(key)}catch{}
}
const resolving=new Set();
async function resume193(actor,lookup,show,valid){
 if(!actor||resolving.has(actor)||!valid()||document.hidden)return;
 resolving.add(actor);
 try{
  const ids=[],prefix=requestKey(actor,'');
  for(const key of Object.keys(localStorage)){
   if(!key.startsWith('rf193:pending:'))continue;
   const ago=Date.now()-Number(localStorage.getItem(key));
   if(ago>86400000||ago<0||!Number.isFinite(ago)){localStorage.removeItem(key);continue}
   if(ago>1800&&key.startsWith(prefix)&&ids.length<32&&/^[0-9a-f-]{36}$/i.test(key.slice(prefix.length)))ids.push(key.slice(prefix.length));
  }
  if(!ids.length)return;
  const answer=await lookup({ids});if(!valid())return;
  const found=ids.filter(id=>answer.found.includes(id));
  for(const id of found)track193(actor,id,false);
  const unknown=ids.length-found.length;
  if(unknown)show('이전 업무 '+unknown+'건의 저장 여부를 확인하지 못했습니다. 베드와 치료 상태를 먼저 확인하세요.',true);
  else if(found.length)show('이전 업무 '+found.length+'건의 저장을 확인했습니다. 최신 현황을 확인하세요.');
 }catch{}finally{resolving.delete(actor)}
}

const invalid=()=>Object.assign(Error('로그인 상태가 변경됐습니다.'),{staleSession:true});
function clear(){window.RFSpeed189?.reset();active.clear();for(const n of document.querySelectorAll('.r188pending,.r188dialog'))n.remove()}
function pending(on,id){
 if(!id)return;
 const host=q('#board [data-bed="'+CSS.escape(id)+'"]')||q('[data-bed-id="'+CSS.escape(id)+'"]');
 if(!host)return;
 let tip=q('.r188pending',host);
 if(!on){tip?.remove();return}
 if(tip)return;
 tip=make('span','r188pending',host.matches('[data-bed-id]')?'저장 확인 중':'저장 결과 확인 중 · 다시 누르지 않아도 됩니다.');
 tip.setAttribute('role','status');host.append(tip);
}
// One frozen request per clinical intent. A slow successful POST can be
// resolved by a receipt only when the subsequent read includes that revision.
async function send({post,check,read,valid,bed,queue,slow,actor193,id193}){
 const keys=[bed&&'bed/'+bed,queue&&'queue/'+queue].filter(Boolean),token={};
 if(keys.some(k=>active.has(k)))throw Object.assign(Error('같은 대상의 저장 결과를 확인하고 있습니다. 잠시 기다려 주세요.'),{notSent:true});
 keys.forEach(k=>active.set(k,token));
 const guard=()=>{if(!valid()||keys.some(k=>active.get(k)!==token))throw invalid()};
 let timer,late=false,finished=false,uncertain=false;const close189=window.RFSpeed189?.begin(bed);
 // The slow timer and a lost POST can start overlapping receipt checks.
 // Share the first confirmed refresh even if it fails or an older check returns later.
 let confirmed;
 const refresh=async revision=>{
  let fresh;
  try{fresh=await read()}catch{
   guard();throw Object.assign(Error('저장이 확인됐습니다. 최신 현황을 다시 조회하세요.'),{confirmed188:true});
  }
  guard();
  if((fresh?.state||fresh)?.revision>=revision)return {...fresh,confirmed192:true};
  throw Object.assign(Error('저장이 확인됐습니다. 최신 현황을 다시 조회하세요.'),{confirmed188:true});
 };
 const result=async()=>{
  guard();if(confirmed)return confirmed;
  const r=await check();guard();
  if(confirmed)return confirmed;
  if(r?.committed===false)return null;
  if(r?.committed!==true||!Number.isSafeInteger(r.revision))throw Error('저장 확인 응답을 읽을 수 없습니다.');
  confirmed=refresh(r.revision);
  return confirmed;
 };
 const posted=async()=>{
  try{return await post()}catch(e){
   if(!unknown(e))throw e;
   let retrying=false;
   try{
    const r=await result();if(r)return r;
    // Retry only after a successful lookup using the same body and ID.
    guard();if(confirmed)return confirmed;
    retrying=true;return await post();
   }catch(retry){
    if(retry.confirmed188||retry.staleSession)throw retry;
    if(confirmed)return confirmed;
    if(!unknown(retry)){
     // Keep both the original pending ID and any conflict details from the retry.
     if(retrying)throw Object.assign(Error(retry.message),retry,{uncertain188:true});
     // A rejected lookup (including 429) says nothing about the first POST.
     throw Object.assign(Error('이전 요청의 저장 여부를 확인할 수 없습니다. 최신 상태를 확인하세요.'),{uncertain188:true});
    }
    try{const r=await result();if(r)return r}catch(err){if(err.confirmed188||err.staleSession)throw err}
    if(confirmed)return confirmed;
    throw Object.assign(Error('저장 결과를 확인하지 못했습니다. 연결 후 최신 상태를 확인하세요.'),{uncertain188:true});
   }
  }
 };
 try{
  guard();track193(actor193,id193,true);
  const verifySlow=new Promise(resolve=>{
   timer=setTimeout(async()=>{
    if(finished||!valid())return;
    late=true;pending(true,bed);slow?.(true);
    try{const data=await result();if(data&&!finished)resolve(data)}catch{}
   },1000)
  });
  const response=await Promise.race([posted(),verifySlow]);guard();return response;
 }catch(e){
  uncertain=!!(e.uncertain188||e.confirmed188||e.staleSession||unknown(e));throw e;
 }finally{
  if(!uncertain)track193(actor193,id193,false);
  close189?.(uncertain);
  finished=true;clearTimeout(timer);
  if(!keys.length||active.get(keys[0])===token){
   keys.forEach(k=>active.delete(k));if(late){pending(false,bed);if(valid())slow?.(false)}
  }
 }
}
function modal(title){
 const d=make('dialog','r188dialog'),header=make('header'),body=make('section','r188body');
 header.append(make('strong','',title),button('닫기',()=>d.close()));
 d.setAttribute('aria-label',title);d.append(header,body);document.body.append(d);d.onclose=()=>d.remove();d.showModal();
 return {d,body}
}
const time=t=>t?new Date(t).toLocaleTimeString('en-GB',{timeZone:'Asia/Seoul',hour12:false}):'확인 전';
function health(get,detail){
 const {d,body}=modal('서버 자동 점검');
 let loading=false;
 async function refresh(clicked=false){
  if(loading)return;
  loading=true;
  const start=performance.now();
  body.replaceChildren(make('p','r188hint','서버 상태를 확인하고 있습니다.'));
  try{
   const r=await get(clicked);if(!d.open)return;
   const elapsed=Math.round(performance.now()-start),connected=r.frontdesk&&r.therapy,
    safe=r.workerOK&&!r.maintenance&&!!r.updated,backed=!!r.backup&&!r.backupError&&r.at-r.backup<86400000;
   const o=r.operations193;
   const issue193=o&&(o.low||o.error||o.ackError||o.auditError||o.clinicalError||o.slow||['older','unknown','running','backup-error'].includes(o.previous));
   const sub=make('div','r188head'),attention=issue193||!safe||!backed||!connected||elapsed>1000||r.processing>=5||r.pc===null||r.cpu>=90||r.ram>=95||r.pc?.online<r.pc?.total;
   sub.append(make('small','','자동 점검 '+time(r.autoAt)+' · 현재 조회 '+time(r.at)),make('b',attention?'r188warn':'',attention?'확인 필요':'정상'));
   const metrics=make('div','r188metrics');
   for(const [label,v] of [['직원 PC',r.pc?r.pc.total?r.pc.online+' / '+r.pc.total:'등록 전':'확인 필요'],['CPU',r.cpu==null?'측정 중':r.cpu+'%'],['메모리',r.ram+'%'],['응답 시간',elapsed+' ms']]){
    const m=make('div');m.append(make('small','',label),make('b','',v));metrics.append(m)
   }
   body.replaceChildren(sub,metrics);if(r.perf189&&window.RFSpeed189)body.append(window.RFSpeed189.report(r));
   if(o){
    const labels={first:'첫 점검',clean:'정상 종료',running:'비정상 종료 감지','backup-error':'종료 백업 실패',older:'이전 기록 감지',unknown:'종료 상태 확인 필요'};
    const size=n=>Number.isFinite(n)?(n>=1073741824?(n/1073741824).toFixed(1)+' GB':Math.round(n/1048576)+' MB'):'측정 중';
    const warn=[];
    if(o.low)warn.push('공간 부족 위험');
    if(o.error)warn.push('진단 저장 확인');
    if(o.auditError)warn.push('업무 이력 저장 확인');
    if(o.ackError||o.clinicalError)warn.push('수신·저장 확인 기록 점검');
    if(o.slow)warn.push('처리 지연 지속');
    if(['running','backup-error','unknown','older'].includes(o.previous))warn.push('재시작 전후 기록 및 백업을 확인하세요');
    if(warn.length)body.append(make('p','r188notice',warn.join(' · ')));
    for(const [name,value,ok] of [
     ['이전 종료',labels[o.previous]||'확인 중',['first','clean'].includes(o.previous)],
     ['저장 공간',size(o.free)+' 여유'+(o.days!=null?' · 약 '+o.days+'일 예상':''),!o.low&&!o.error],
     ['수신 기록',o.ackError?'원본 보존 · 복원 확인 필요':o.ackAt?'최근 저장 '+time(o.ackAt):'수신 대기',!o.ackError],
     ['외부 백업',!r.storage192?.external?'미설정':r.storage192.problem?'점검 필요':r.storage192.checked?'복원 검사 '+time(r.storage192.checked):'검사 대기',!!r.storage192?.checked&&!r.storage192?.problem]
    ]){
     const line=make('div','r188row');line.append(make('strong','',name),make('span','',value),make('b',ok?'':'r188warn',ok?'정상':'확인'));body.append(line)
    }
   }
   for(const [label,value,state,ok] of [
    ['데이터 저장',r.maintenance?'점검 중 · 읽기 전용':r.updated?'최근 변경 '+time(r.updated):'저장 기록 확인 전',safe?'정상':'확인 필요',safe],
    ['자동 백업',r.backups189?'백업 중':r.backupError?'최근 백업 실패':r.backup?new Date(r.backup).toLocaleString('ko-KR',{timeZone:'Asia/Seoul'}):'기록 없음',backed?'완료':'확인 필요',backed],
    ['호출·알림 연결',[r.frontdesk?'안내데스크':'',r.therapy?'물리치료실':''].filter(Boolean).join(' · ')||'수신 화면 없음',connected?'연결':'확인 필요',connected],
    ['치료 타이머',r.workerOK?'서버 처리 확인':'응답 지연',r.workerOK?'정상':'확인 필요',r.workerOK],
    ['저장 대기','처리 중 포함 '+r.processing+'건',r.processing?'처리 중':'대기 없음',!r.processing]
   ]){
    const row=make('div','r188row');row.append(make('strong','',label),make('span','',value),make('b',ok?'':'r188warn',state));body.append(row)
   }
   body.append(make('p','r188hint','직원 PC는 등록된 기기의 최근 3분 연결 기준입니다. 소리가 실제로 들리는지는 양방향 점검에서 확인하세요.'));
  }catch(e){body.replaceChildren(make('p','r188notice','상태를 확인하지 못했습니다. 서버 연결과 조회 권한을 확인하세요.'))}
  finally{
   loading=false;
   const foot=make('div','r188foot');
   if(detail)foot.append(button('저장·동기화',()=>{d.close();detail()}));
   foot.append(button('양방향 점검',()=>{if(!window.RF186?.online()){body.prepend(make('p','r188notice','안내데스크 또는 물리치료실 호출 연결을 먼저 확인하세요.'));return} d.close();window.RF187?.show()}),button('지금 점검',()=>refresh(true),true));body.append(foot)
  }
 }
 refresh()
}
const conflictSelector={clinicalMemo:'#referencePatientMemo',note:'#referenceVisitNote'};
function warn(form,text,more='',cls=''){
 q('.r188notice',form)?.remove();
 const n=make('section','r188notice '+cls);n.setAttribute('role','status');n.append(make('strong','',text));
 if(more)n.append(make('p','',more));
 form.prepend(n);n.scrollIntoView({block:'nearest'});return n;
}
function memoError(form,e){
 const submit=q('button[type=submit]',form),conflict=e.fieldConflict;
 if(!form.isConnected||!submit)return;
 const selector=conflictSelector[conflict?.field],field=selector&&q(selector,form);
 if(!field){
  warn(form,e.uncertain188?'연결이 끊겨 저장 결과를 확인하지 못했습니다.':e.message,
    '입력 내용은 이 창에 남아 있습니다. 닫거나 새로고침하기 전에 저장 결과를 확인하세요.');
  if(e.uncertain188)submit.textContent='다시 연결 후 저장';
  return;
 }
 const label=conflict.field==='note'?'이번 방문 메모':'환자 공통 특이사항';
 const n=warn(form,label+' 내용이 바뀌었습니다.','비교한 뒤 사용할 내용을 선택하세요.','compare188');
 for(const [name,v] of [['서버에 저장된 내용',conflict.current],['내가 작성한 내용',field.value]]){
  n.append(make('small','',name),make('div','r188value',v||'(비어 있음)'))
 }
 submit.disabled=true;
 function choose(mine){
  if(!mine)field.value=conflict.current;
  form.dataset[conflict.field==='note'?'beforeNote':'beforeMemo']=conflict.current;
  submit.disabled=false;submit.textContent='메모 저장';
  warn(form,mine?'내 입력을 유지했습니다.':'서버 내용을 불러왔습니다.','나머지 항목을 확인한 후 메모 저장을 누르세요.','confirm188')
 }
 const foot=make('div','r188foot');foot.append(button('서버 기록 유지',()=>choose(false)),button('내 메모 유지',()=>choose(true),true));n.append(foot);
}
async function saveMemo(form,save,done){
 if(form.dataset.sending||q('button[type=submit]',form)?.disabled)return;
 const fields=[...form.querySelectorAll('textarea,button')].filter(n=>!n.disabled);
 const submit=q('button[type=submit]',form),original=submit.textContent;
 form.dataset.sending='1';fields.forEach(n=>n.disabled=true);submit.textContent='저장 확인 중';
 const reset=()=>{delete form.dataset.sending;fields.forEach(n=>n.disabled=false);submit.textContent=original};
 const data={type:'EFF_NOTES',expectedPatientMemo:form.dataset.beforeMemo,expectedVisitNote:form.dataset.beforeNote,bedId:form.dataset.bed,patientId:form.dataset.patient,visitId:form.dataset.visit,expectedRevision:Number(form.dataset.revision),patientMemo:q('#referencePatientMemo',form).value,visitNote:q('#referenceVisitNote',form).value};
 try{await save(data)}catch(e){reset();if(!e.staleSession)memoError(form,e);return}
 reset();if(form.isConnected)done()
}
async function signalMemo({row,api,valid,nonce,done,report}){
 const {d,body}=modal(row.label+' · 치료 메모');
 body.textContent='메모를 불러오고 있습니다.';
 const current=()=>d.open&&d.isConnected&&valid();
 try{
  const x=await api.admission186('/api/visit-memo188',{bedId:row.id,visitId:row.visitId});
  if(!current()){d.close();return}
  const form=make('form','r188editor');
  Object.assign(form.dataset,{bed:x.bedId,patient:x.patientId,visit:x.visitId,revision:x.revision,beforeMemo:x.expectedPatientMemo,beforeNote:x.expectedVisitNote});
  form.append(make('h3','',row.name+' · '+row.chart));
  for(const [label,id,value,limit] of [['환자 공통 특이사항','referencePatientMemo',x.expectedPatientMemo,1000],['이번 방문 메모','referenceVisitNote',x.expectedVisitNote,500]]){
   const t=make('textarea'),l=make('label','',label);l.htmlFor=t.id=id;t.value=value;t.maxLength=limit;t.rows=3;
   form.append(l,t)
  }
  const b=button('메모 저장',null,true);b.type='submit';form.append(b);
  let dirty=false;
  form.oninput=()=>{dirty=true};
  d.oncancel=e=>{if(form.dataset.sending||dirty&&!confirm('저장하지 않은 입력을 버릴까요?'))e.preventDefault()};
  q('header button',d).onclick=()=>{if(!form.dataset.sending&&(!dirty||confirm('저장하지 않은 입력을 버릴까요?')))d.close()};
  form.onsubmit=e=>{
   e.preventDefault();
   if(!current())return;
   saveMemo(form,command=>{
    const input={command,revision:x.revision,requestId:nonce()};
    return send({post:()=>api.admission186('/api/command',input),check:()=>api.admission186('/api/clinical-receipt',input),read:()=>api.quickBoard(),valid:current,bed:x.bedId});
   },()=>{d.close();done();report('메모를 저장했습니다.')})
  };
  body.replaceChildren(form)
 }catch(e){if(d.open)body.textContent=e.message}
}
function otherBeds(form){
 if(!form||!form.isConnected)return;
 const group=make('div','r188alternates');
 const sel=form.elements.bedId;
 if(!sel)return;
 for(const option of sel.options){
  if(!option.value||option.disabled)continue;
  const b=button(option.textContent.trim(),()=>{
    sel.value=option.value;sel.dispatchEvent(new Event('change',{bubbles:true}));
    group.remove();sel.focus()
  });
  group.append(b)
 }
 if(!group.childElementCount)return;
 const offer=warn(form,'선택한 베드는 이미 배정됐습니다.','환자는 입실 대기 중입니다. 다른 빈 베드를 선택해 주세요.');
 offer.append(group)
}
window.RFRecovery188={send,resume193,clear,health,saveMemo,signalMemo,otherBeds};
window.addEventListener('fix67-auth-required',clear);
window.addEventListener('pagehide',e=>{if(!e.persisted)clear()});
})();
