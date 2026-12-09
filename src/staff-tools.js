const staffMessageHistory=[];
function rememberStaffMessage(msg){staffMessageHistory.push(msg);if(staffMessageHistory.length>50)staffMessageHistory.shift();}
function staffMessageHistoryHTML(){return `<details><summary>이번 로그인 메시지 ${staffMessageHistory.length}건</summary><div class="staff-message-history">${staffMessageHistory.slice().reverse().map(m=>`<article class="staff-message-entry"><strong>${esc(m.sender)}</strong> · ${esc(time(m.at))}<p>${esc(m.message)}</p></article>`).join('')||'받거나 보낸 메시지가 없습니다.'}</div><small>최근 50건 · 로그아웃/새로고침 시 사라집니다. 오프라인 메시지는 보관하지 않습니다.</small></details>`;}
function userCan(scope){if(!authenticatedMode())return true;if(!currentUser)return false;if(currentUser.role==='owner')return true;const defaults={staff:['view','edit','call','message'],viewer:['view'],caller:['view','call'],radiology:['view','call']};return (currentUser.permissions||defaults[currentUser.role]||[]).includes(scope);}
function renderAccessControls(){
 const edit=userCan('edit'),view=userCan('view');document.body.dataset.canEdit=String(edit);
 const quickEntry=$('#fix67QuickEntry');
 if(quickEntry){
  quickEntry.hidden=!(config.mode==='local-secure'&&config.fix67QuickWork&&view&&userCan('call'));
  const updateQuickLink=()=>{
   quickEntry.href='/fix67/index.html?view=quick'+(workPrefs.privacy?'&privacy=1':'');
  };
  updateQuickLink();
  quickEntry.onclick=updateQuickLink;
 }
 for(const el of $$('[data-action="staff-accounts"]'))el.hidden=!(config.mode==='local-secure'&&currentUser?.role==='owner');
 for(const el of $$('[data-action="staff-chat"]'))el.hidden=!staffChatAllowed();
 for(const el of $$('[data-action="staff-message"]'))el.hidden=!(authenticatedMode()&&userCan('message'));
 for(const el of $$('[data-action="desk-call-open"]'))el.disabled=authenticatedMode()&&!userCan('call');
 let note=$('#accessNote');if(!note){note=document.createElement('div');note.id='accessNote';note.className='access-note';$('#boardArea').before(note);}
 note.hidden=!authenticatedMode()||!currentUser||edit&&view;
 note.textContent=view?'조회 모드 · 치료 기록을 변경할 수 없습니다. 허용된 호출·메시지 기능만 사용할 수 있습니다.':'현황 조회 권한이 없습니다. 허용된 호출·메시지 기능만 사용할 수 있습니다.';
 $('#boardArea').hidden=authenticatedMode()&&!!currentUser&&!view;
}
/* Internal staff tools (encrypted local server only for account mutation). */
function staffToolsEsc(text){return esc(String(text??''));}
async function staffAction(action,el){
 if(action==='staff-message'){
  if(authenticatedMode()&&!currentUser?.permissions?.includes('message')&&currentUser?.role!=='owner'){toast('이 계정에는 직원 메시지 권한이 없습니다.',true);return true;}
  let directory=[];try{const r=await api('/api/staff/directory');directory=r.accounts||[];}catch(e){toast(e.message,true);return true;}
  const opts=directory.filter(u=>u.id!==currentUser?.id).map(u=>`<option value="${staffToolsEsc(u.id)}">${staffToolsEsc(u.username)}</option>`).join('');
  openModal('직원 간 메시지',`${staffMessageHistoryHTML()}<form id="staffMessageForm"><p>같은 서버에 연결된 직원 PC로만 전달됩니다. 수신 중인 PC가 없으면 별도 보관하지 않습니다.</p><label>수신 대상<select id="staffMsgTarget"><option value="all">전체 직원</option>${opts}</select></label><label>메시지<textarea id="staffMsgText" maxlength="400" rows="4" required placeholder="업무 전달 사항을 입력하세요"></textarea></label><div class="modal-footer"><button type="button" class="btn" data-action="close-modal">취소</button><button class="btn primary" type="submit">메시지 보내기</button></div></form>`,'staff-message');return true;
 }
 if(action==='staff-accounts'){
  if(currentUser?.role!=='owner'||config.mode!=='local-secure'){toast('Windows 암호화 서버의 관리자 계정에서만 이용할 수 있습니다.',true);return true;}
  const r=await api('/api/accounts');const users=r.accounts||[];
  openModal('직원 계정 · 권한 관리',`<div class="notice">계정 변경 시 모든 직원의 로그인이 해제됩니다. 새 비밀번호는 12자 이상으로 설정하세요.</div><form id="staffAccountForm"><label>계정 작업<select id="accountAction"><option value="create">신규 직원 계정</option>${users.filter(x=>x.role!=='owner').map(x=>`<option value="${staffToolsEsc(x.id)}">기존 직원 수정: ${staffToolsEsc(x.username)}</option>`).join('')}</select></label><label>신규 로그인 ID<input id="newAccountName" minlength="3" maxlength="60" placeholder="영문·숫자"></label><label>비밀번호 (신규: 필수 / 수정: 선택)<input id="newAccountPassword" type="password" minlength="12" autocomplete="new-password"></label><label>역할<select id="newAccountRole"><option value="staff">일반 직원</option><option value="viewer">조회 전용</option><option value="caller">호출 담당</option><option value="radiology">방사선실 (조회·호출 전용)</option></select></label><fieldset class="staff-scopes"><legend>관리자 직접 지정 권한</legend>${[['view','현황 조회'],['edit','치료 기록 수정'],['call','환자 음성 호출'],['message','직원 메시지']].map(([id,label])=>`<label><input type="checkbox" name="permission" value="${id}" ${['view','edit','call','message'].includes(id)?'checked':''}> ${label}</label>`).join('')}</fieldset><label><input type="checkbox" id="accountActive" checked> 계정 사용 가능</label><p class="notice">조회 전용은 조회만, 호출 담당은 조회+호출이 기본입니다. 체크박스로 4개 권한을 개별 변경할 수 있습니다. 조회 없이 호출만 허용하면 이름을 직접 입력해 안내합니다. 비밀번호·인증서는 다른 PC에 복사되지 않습니다.</p><button type="submit" class="btn primary full">계정 저장 · 직원 재로그인</button></form>`,'staff-accounts');
  const selector=$('#accountAction'),role=$('#newAccountRole'),scopes=()=>$$('#staffAccountForm [name="permission"]');
  function update(){const u=users.find(x=>x.id===selector.value);$('#newAccountName').value=u?.username||'';$('#newAccountName').disabled=!!u;$('#newAccountPassword').required=!u;$('#accountActive').checked=u?.active!==false;role.value=u?.role||'staff';const perms=u?.permissions||(role.value==='viewer'?['view']:['caller','radiology'].includes(role.value)?['view','call']:['view','edit','call','message']);scopes().forEach(x=>x.checked=perms.includes(x.value));}
  selector.addEventListener('change',update);role.addEventListener('change',()=>{const perms=role.value==='viewer'?['view']:['caller','radiology'].includes(role.value)?['view','call']:['view','edit','call','message'];scopes().forEach(x=>x.checked=perms.includes(x.value));});update();return true;
 }
 return false;
}
async function staffSubmit(form){
 if(form.id==='staffMessageForm'){
  const r=await api('/api/staff/message',{method:'POST',body:JSON.stringify({target:$('#staffMsgTarget').value,message:$('#staffMsgText').value})});
  rememberStaffMessage({sender:'나 → '+($('#staffMsgTarget').selectedOptions?.[0]?.textContent||'직원'),message:$('#staffMsgText').value,at:Date.now()});closeModal();toast(r.delivered?`${r.delivered}개 연결 화면에 메시지를 전달했습니다.`:'현재 연결된 수신 직원이 없습니다. 메시지는 저장되지 않았습니다.');return true;
 }
 if(form.id==='staffAccountForm'){
  if(!confirm('계정을 저장하면 현재 로그인한 모든 직원이 다시 로그인해야 합니다. 계속하시겠습니까?'))return true;
  const act=$('#accountAction').value,perms=$$('#staffAccountForm [name="permission"]:checked').map(x=>x.value);
  const data={action:act==='create'?'create':'update',id:act==='create'?undefined:act,username:$('#newAccountName').value,password:$('#newAccountPassword').value,role:$('#newAccountRole').value,permissions:perms,active:$('#accountActive').checked};
  await api('/api/accounts',{method:'POST',body:JSON.stringify(data)});closeModal();clearSessionView();showLogin();toast('계정이 저장됐습니다. 새 권한으로 다시 로그인하세요.');return true;
 }return false;
}
function receiveStaffMessage(e){try{const msg=JSON.parse(e.data);if(!msg||typeof msg.message!=='string')return;rememberStaffMessage(msg);if(config.mode==='local-secure'&&msg.target!=='station:frontdesk'){inboxPollAt=0;if(staffChatWindow?.tab==='notes'&&!staffChatWindow.el.hidden&&(!staffChatWindow.el.dataset.embedded||flowToolsTab==='chat'))void staffChatNotes(staffChatWindow);toast('새 쪽지가 도착했습니다.');return;}const wrapper=document.createElement('div');wrapper.className='staff-message-popup';wrapper.setAttribute('role','status');const name=document.createElement('strong');name.textContent='직원 메시지 · '+String(msg.sender||'직원');const p=document.createElement('p');p.textContent=workPrefs.privacy?'직원 메시지 도착 · 본문 가림':msg.message;const close=document.createElement('button');close.type='button';close.className='btn small';close.textContent='읽음 확인';close.addEventListener('click',async()=>{try{await api('/api/staff/message/read',{method:'POST',body:JSON.stringify({id:msg.id})});inboxPollAt=0;wrapper.remove();}catch(e){fail(e);}});wrapper.append(name,p,close);document.body.append(wrapper);toast('직원 메시지가 도착했습니다.');}catch{}}

// The chat and persistent notes share one window, but retain their separate storage and permissions.
let staffChatWindow=null;
function staffChatAllowed(){return config.mode==='local-secure'&&!!currentUser&&userCan('message');}
function staffChatCanTalk(){return staffChatAllowed()&&userCan('view')&&userCan('call');}
function closeStaffChatSession(){if(typeof window!=='undefined')window.__REFOUM_UNIFIED_CONTEXT__?.eventSource?.close();if(staffChatWindow){staffChatWindow.observer.disconnect();window.removeEventListener('resize',staffChatWindow.fit);staffChatWindow.el.remove();}staffChatWindow=null;}
function staffChatCurrent(w){return w===staffChatWindow&&staffChatAllowed();}
function staffChatMode(w,mode){

 if(w.el.dataset.layout==='popup'&&mode==='sidebar')w.popupSize={width:w.el.style.width,height:w.el.style.height};
 if(mode==='sidebar')for(const key of ['width','height'])w.el.style.removeProperty(key);
 if(mode==='popup'&&w.popupSize){w.el.style.width=w.popupSize.width;w.el.style.height=w.popupSize.height;}
 w.el.dataset.layout=mode;
 for(const key of ['left','top','right','bottom'])w.el.style.removeProperty(key);
 try{deviceStorage.setItem('refoum-chat-layout',mode);}catch{}
 if(w.el.dataset.host==='window')window.chrome?.webview?.postMessage(mode==='sidebar'?'chat-dock':'chat-float');
}
function staffGameCard(row){
 const g=row.game,r=row.gameResult,n=g?.entries?.length;
 if(!r||!Number.isInteger(n)||n<2||n>8)return '';
 if(g.kind==='draw'&&Number.isInteger(r.winner)&&r.winner>=0&&r.winner<n){
  return `<section class="staff-game draw${Date.now()-row.at<10000?' playing':''}"><span class="game-eyebrow">LUCKY DRAW</span><strong>제비뽑기</strong><div class="game-tickets">${g.entries.map((x,i)=>`<span class="${i===r.winner?'winner':''}" style="--ticket-order:${i}"><b>${String(i+1).padStart(2,'0')}</b>${esc(x)}</span>`).join('')}</div><p class="game-result">당첨 · <strong>${esc(g.entries[r.winner])}</strong></p><button type="button" class="btn small" data-game-replay>연출 다시 보기</button></section>`;
 }
 if(g.kind!=='ladder'||!Array.isArray(r.bridges)||r.bridges.length>16||r.bridges.some(i=>!Number.isInteger(i)||i<0||i>=n-1)||g.prizes?.length!==n)return '';
 const x=i=>24+i*(352/(n-1)),y=i=>14+(i+1)*132/(r.bridges.length+1);
 const tracks=Array.from({length:n},(_,i)=>`M${x(i)} 14V146`).join(' ');
 const links=r.bridges.map((left,i)=>`M${x(left)} ${y(i)}H${x(left+1)}`).join(' ');
 const paths=g.entries.map((_,start)=>{
  let col=start,d=`M${x(col)} 14`;
  r.bridges.forEach((left,i)=>{if(col===left||col===left+1){col=col===left?left+1:left;d+=`V${y(i)}H${x(col)}`;}});
  return {d:d+'V146',col};
 });
 const labels=(entries,attr)=>`<div class="game-labels" style="--game-count:${n}">${entries.map((name,i)=>attr?`<button type="button" data-game-path="${i}" aria-label="${esc(name)} 경로 보기" title="${esc(name)}">${esc(name)}</button>`:`<span title="${esc(name)}">${esc(name)}</span>`).join('')}</div>`;
 return `<section class="staff-game ladder"><span class="game-eyebrow">LADDER GAME</span><strong>사다리타기</strong><small>참가자를 눌러 결과까지 내려가는 경로를 보세요.</small>
 ${labels(g.entries,true)}<svg viewBox="0 0 400 160" preserveAspectRatio="none" aria-hidden="true"><path class="game-grid" d="${tracks} ${links}"/>${paths.map(({d},i)=>`<path class="game-route" data-route="${i}" d="${d}" pathLength="1"/>`).join('')}</svg>${labels(g.prizes,false)}
 <div class="game-route-results">${paths.map(({col},i)=>`<span data-route-result="${i}" hidden>${esc(g.entries[i])} → <strong>${esc(g.prizes[col])}</strong></span>`).join('')}</div><details><summary>전체 결과</summary><p>${esc(row.text.split('\n').slice(1).join('\n'))}</p></details></section>`;
}
function staffChatPaint(w){
 const list=w.el.querySelector('[data-chat-lines]');
 const history=list.parentElement;
 const atEnd=history.scrollHeight-history.scrollTop-history.clientHeight<60;
 const anchor=!atEnd?[...list.querySelectorAll("[data-chat-row]")].find(el=>el.getBoundingClientRect().bottom>history.getBoundingClientRect().top):null;
 const anchorTop=anchor?anchor.getBoundingClientRect().top:0;
 const rows=[...w.lines.values()].sort((a,b)=>a.at-b.at||a.id.localeCompare(b.id)).slice(-200);
 list.dataset.empty=String(!rows.length);
 const signature=rows.map(m=>m.id).join('|');
 if(list.dataset.signature===signature)return;
 list.dataset.signature=signature;
 const existing=new Map([...list.querySelectorAll('[data-chat-row]')].map(el=>[el.dataset.chatRow,el]));
 if(!existing.size)list.replaceChildren();
 for(const [index,m] of rows.entries()){
  let el=existing.get(m.id);
  if(!el){
   el=document.createElement('article');el.className='staff-chat-item';el.classList.toggle('is-own',m.senderId===currentUser?.id);el.dataset.chatRow=m.id;
   el.innerHTML=`<header><strong>${esc(m.nickname||m.sender||'직원')}</strong><time datetime="${esc(new Date(m.at).toISOString())}" title="${esc(new Date(m.at).toLocaleString('ko-KR'))}">${esc(time(m.at))}</time></header>${staffGameCard(m)||`<p>${esc(m.text)}</p>`}`;
  }
  const current=list.children[index];
  if(current!==el)list.insertBefore(el,current||null);
  existing.delete(m.id);
 }
 for(const el of existing.values())el.remove();
 if(!rows.length)list.innerHTML='<p class="small">최근 24시간 동안 대화가 없습니다.</p>';
 if(atEnd)history.scrollTop=history.scrollHeight;
 else if(anchor&&anchor.isConnected)history.scrollTop+=anchor.getBoundingClientRect().top-anchorTop;
 const jump=w.el.querySelector("[data-chat-jump]");if(jump)jump.hidden=atEnd||!rows.length;
}
function staffChatRemember(w,row){
 if(typeof row?.id!=='string'||typeof row.text!=='string'||!Number.isFinite(row.at)||Math.abs(row.at)>8640000000000000||w.lines.has(row.id))return false;
 w.lines.set(row.id,row);
 if(w.lines.size>2000)w.lines.delete(w.lines.keys().next().value);
 return true;
}
async function staffChatLoad(w){
 if(w.loading||!staffChatCanTalk())return;
 w.loading=true;
 try{
  const data=await api('/api/signal/chat');
  if(!staffChatCurrent(w))return;
  for(const row of data.messages||[])staffChatRemember(w,row);
  staffChatPaint(w);
 }catch(error){if(staffChatCurrent(w))w.status.textContent=error.message;}
 finally{w.loading=false;}
}
async function staffChatNotes(w,before=''){
 if(w.notesLoading){if(!before)w.notesRefresh=true;return;}
 w.notesLoading=true;
 try{
  const data=await api('/api/staff/messages'+(before?'?before='+encodeURIComponent(before):''));
  if(!staffChatCurrent(w))return;

  for(const note of data.messages||[])w.notes.set(note.id,note);
  const host=w.el.querySelector('[data-note-lines]'),scroll=host.parentElement.scrollTop;
  host.innerHTML=[...w.notes.values()].sort((a,b)=>b.at-a.at||b.id.localeCompare(a.id)).map(m=>{
   const unread=m.recipients?.some(r=>r.id===currentUser.id&&!r.readAt),own=m.senderId===currentUser.id;
   const readCount=(m.recipients||[]).filter(r=>r.readAt).length;
   return `<article class="staff-chat-item${own?' is-own':''}"><header><strong>${esc(own?'보낸 쪽지':m.sender||'직원')}</strong><time>${esc(time(m.at))}</time></header><p>${esc(m.message)}</p>${unread?`<button type="button" class="btn small" data-note-read="${esc(m.id)}">읽음 확인</button>`:own?`<small>읽음 ${readCount}/${m.recipients?.length||0}</small>`:''}</article>`;
  }).join('')||'<p class="small">받거나 보낸 쪽지가 없습니다.</p>';
  if(before)host.parentElement.scrollTop=scroll;
 const noteTab=w.el.querySelector('[data-chat-tab="notes"]');const count=Number.isSafeInteger(data.unread)&&data.unread>=0?data.unread:null;noteTab.textContent=count?"쪽지 · "+(count>99?"99+":count):"쪽지";noteTab.title=count===null?"전체 미확인 건수 확인 필요":"전체 미확인 쪽지 "+count+"건";
 const older=w.el.querySelector('[data-chat-control="older"]');
  if(before||!w.notesCursor){older.hidden=!data.next;older.dataset.cursor=data.next||'';w.notesCursor=true;}
  if(!w.directory){
   const directory=await api('/api/staff/directory');
   if(!staffChatCurrent(w))return;
   const select=w.el.querySelector('[name="target"]');
   for(const u of directory.accounts||[])if(u.id!==currentUser.id)select.add(new Option(u.username,u.id));
   w.directory=true;
  }
 }catch(error){if(staffChatCurrent(w))w.status.textContent=error.message;}
 finally{w.notesLoading=false;if(w.notesRefresh&&staffChatCurrent(w)){w.notesRefresh=false;void staffChatNotes(w);}}
}
function staffChatTab(w,tab){
 w.tab=tab;
 for(const el of w.el.querySelectorAll('[data-chat-tab]'))el.setAttribute('aria-pressed',String(el.dataset.chatTab===tab));
 for(const el of w.el.querySelectorAll('[data-chat-page]'))el.hidden=el.dataset.chatPage!==tab;
 const input=w.el.querySelector('[data-chat-page]:not([hidden]) textarea[name=message]');
 if(input?.offsetWidth)staffChatSizeInput(input);
 if(tab==='notes')void staffChatNotes(w);else void staffChatLoad(w);
}
async function staffChatSend(w,form,lunchText){
 if(!staffChatCurrent(w)||w.sending)return;
 const fd=new FormData(form),kind=lunchText?'lunch':form.dataset.chatForm;
 const lines=k=>String(fd.get(k)||'').split(/\r?\n/).map(s=>s.trim()).filter(Boolean);
 const text=String(lunchText||fd.get('message')||'').trim();
 const body=kind==='game'?{game:{kind:fd.get('kind'),entries:lines('entries'),...(fd.get('kind')==='ladder'?{prizes:lines('prizes')}:{})}}:
  kind==='notes'?{target:fd.get('target'),message:text}:{text};
 if(kind!=='game'&&!text){w.status.textContent='내용을 입력하세요.';return;}
 const key=JSON.stringify({kind,body}),previous=w.pending[kind];
 if(previous&&previous.key!==key&&!confirm('이전 전송 결과를 확인하지 못했습니다. 새 내용으로 보낼까요?'))return;
 const requestId=previous?.key===key?previous.requestId:requestNonce();
 w.pending[kind]={key,requestId};w.sending=true;
 const controls=kind==='lunch'?[]:[...form.elements].filter(el=>!el.disabled);
 controls.forEach(el=>el.disabled=true);
 w.status.textContent='전송 중…';
 try{
  const data=await api(kind==='notes'?'/api/staff/message':'/api/signal/chat',{method:'POST',body:JSON.stringify({...body,requestId})});
  if(!staffChatCurrent(w))return;
  if(kind==='notes'?!data.stored:!data.ok)throw Error('서버 저장 응답을 확인하지 못했습니다.');
  delete w.pending[kind];
  if(kind==='notes'){form.elements.message.value='';void staffChatNotes(w);}
  else{staffChatRemember(w,data.message);staffChatPaint(w);if(kind==='chat')form.elements.message.value='';else if(kind==='game')form.closest('details').open=false;}
  if(kind!=='lunch')for(const field of form.querySelectorAll('textarea[name=message]'))staffChatSizeInput(field);
  w.status.textContent=kind==='notes'?'쪽지를 저장했습니다.':'공용 채팅에 전송했습니다.';
  return true;
 }catch(error){
  if(staffChatCurrent(w)){
   if(error.status>=400&&error.status<500&&error.status!==429)delete w.pending[kind];
   w.status.textContent=error.status?error.message:'전송 결과 미확인 · 같은 내용으로 재시도할 수 있습니다.';
  }
 }finally{w.sending=false;controls.forEach(el=>el.disabled=false);}
}
function staffChatSizeInput(field){
 field.style.height='0px';
 const border=field.offsetHeight-field.clientHeight;
 field.style.height=(field.scrollHeight+border)+'px';
}
function staffChatFit(el){
 if(el.hidden||el.dataset.embedded||el.dataset.host==='window'||el.dataset.layout!=='popup')return;
 const rect=el.getBoundingClientRect();
 if(el.style.left||rect.left<0||rect.right>innerWidth){
  const left=Math.max(0,Math.min(rect.left,innerWidth-rect.width))+'px';
  if(el.style.left!==left)el.style.left=left;el.style.right='auto';
 }
 if(el.style.top||rect.top<0||rect.bottom>innerHeight){
  const top=Math.max(0,Math.min(rect.top,innerHeight-rect.height))+'px';
  if(el.style.top!==top)el.style.top=top;el.style.bottom='auto';
 }
}
function staffChatEnter(e,composing){
 return e.key==='Enter'&&!e.shiftKey&&!e.altKey&&!e.metaKey&&!e.isComposing&&e.keyCode!==229&&!composing;
}
function staffChatCallCandidates(result,query){
 return [...(result.matches||[]).map(row=>({...row,queue:false})),
  ...(result.queueMatches||[]).map(row=>({...row,queue:true}))]
  .filter(row=>row.id).map(row=>({...row,name:result.resolvedName||query}));
}
function staffChatCallDefaults(){
 const defaults=quickCallDefaults();
 const host=window.__REFOUM_UNIFIED_CONTEXT__;
 if(!host?.chatHost)return defaults;
 const saved=readWorkplaceCalls()[callWorkplace()];
 const hasNativeTemplate=host.configured||host.template!=='{name}님 물리치료 대기 중입니다.';
 return {
  template:validDeskTemplate(saved?.template)?saved.template:hasNativeTemplate&&validDeskTemplate(host.template)?host.template:defaults.template,
  targetStation:CALL_WORKPLACE_LABELS[saved?.targetStation]&&saved.targetStation!==queueCallStation?defaults.targetStation:
   Object.hasOwn(CALL_WORKPLACE_LABELS,host.target)&&host.target!==queueCallStation?host.target:defaults.targetStation
 };
}
function staffChatCallBody(row,defaults,sourceMode,requestId){
 return {name:row.name,template:defaults.template,targetStation:defaults.targetStation,sourceMode,
  requestId,callKind:'patient',matchedOnly:true,...(row.queue?{queueId:row.id,queueChart:row.chart||''}:
   {identityStatus:'confirmed',patientId:row.id,chart:row.chart})};
}
function bindStaffChatCall(w,form){
 const input=form.elements.patient,send=form.elements.sendCall,choice=form.elements.patientChoice;
 let candidates=[],pending=null,busy=false;
 const update=()=>{send.disabled=busy||!input.value.trim()||candidates.length>1&&choice.value==='';};
 const resetChoices=()=>{candidates=[];choice.hidden=true;choice.replaceChildren();};
 input.addEventListener('input',()=>{resetChoices();update();});
 choice.addEventListener('change',update);
 form.addEventListener('submit',async e=>{
  e.preventDefault();e.stopPropagation();
  const query=input.value.normalize('NFC').trim();
  if(busy||!query||!staffChatCurrent(w)||!queueCallCanUse()||!userCan('call')||!userCan('view'))return;
  if(pending&&pending.query!==query){w.status.textContent='이전 호출 결과가 미확인입니다. 이전 입력으로 다시 시도하세요.';return;}
  busy=true;input.readOnly=choice.disabled=true;update();w.status.textContent='환자 확인 중…';
  try{
   if(!pending){
    if(!candidates.length)candidates=staffChatCallCandidates(await api('/api/desk/patient-match',{method:'POST',body:JSON.stringify({name:query,chat:true})}),query);
    if(!staffChatCurrent(w))return;
    if(!candidates.length)throw Error('일치하는 환자가 없습니다. 이름 또는 차트번호를 확인하세요.');
    if(candidates.length>1&&choice.hidden){
     choice.replaceChildren(new Option('차트번호 선택',''),...candidates.map((row,i)=>new Option(
      (row.chart?'차트 '+row.chart:'차트번호 없음')+(row.queue?' · 대기':''),String(i))));
     for(const [i,row] of candidates.entries())if(!row.chart)choice.options[i+1].disabled=true;
     choice.hidden=false;w.status.textContent='동명이인입니다. 차트번호를 선택하세요.';return;
    }
    if(candidates.length>1&&(choice.value===''||choice.selectedOptions[0]?.disabled)){
     w.status.textContent='차트번호를 선택하세요.';return;
    }
    const defaults=staffChatCallDefaults();
    if(!validDeskTemplate(defaults.template))throw Error('업무 모드의 기본 호출 문구를 설정하세요.');
    pending={query,body:staffChatCallBody(candidates[Number(choice.value)||0],defaults,queueCallStation,requestNonce())};
   }
   w.status.textContent='호출 중…';
   const result=await api('/api/desk/chat-call',{method:'POST',body:JSON.stringify(pending.body)});
   if(!result.ok)throw Error('호출 결과를 확인하지 못했습니다. 같은 입력으로 다시 시도하세요.');
   pending=null;
   if(!staffChatCurrent(w))return;
   input.value='';resetChoices();
   w.status.textContent=result.replayed?'이미 처리된 호출입니다.':result.delivered?'호출을 보냈습니다.':'호출을 기록했습니다. 수신 PC 연결을 확인하세요.';
  }catch(error){
   if(error.status>=400&&error.status<500&&error.status!==429){pending=null;resetChoices();}
   if(staffChatCurrent(w))w.status.textContent=pending&&!error.status?'호출 결과 미확인 · 같은 입력으로 재시도하세요.':error.message||'호출에 실패했습니다.';
  }finally{busy=false;input.readOnly=choice.disabled=false;update();}
 });
 update();
}
function makeStaffChat(){
 const el=document.createElement('aside');if(document.body.dataset.staffChatHost==='window')el.dataset.host='window';el.id='staffChatWindow';el.hidden=true;el.setAttribute('role','dialog');el.setAttribute('aria-label','직원 채팅과 쪽지');
 el.innerHTML=`<header class="staff-chat-heading"><strong>직원 채팅</strong><div><label>표시 <select aria-label="채팅 표시 방식"><option value="popup">팝업</option><option value="sidebar">사이드바</option></select></label><button type="button" class="btn small" data-chat-control="close" aria-label="직원 채팅 닫기">×</button></div></header>
 <form class="chat-quick-call" aria-label="환자 간이 호출" autocomplete="off"><input name="patient" aria-label="환자 이름 또는 차트번호" maxlength="40" placeholder="환자 이름 또는 차트번호"><button type="submit" name="sendCall" class="btn primary small" disabled>호출</button><select name="patientChoice" aria-label="동명이인 차트번호" hidden></select></form><nav aria-label="직원 채팅 메뉴"><button type="button" class="btn small" data-chat-tab="chat">실시간 채팅</button><button type="button" class="btn small" data-chat-tab="notes">쪽지</button></nav>
 <section data-chat-page="chat"><div class="staff-chat-history"><div data-chat-lines class="staff-chat-lines" role="log" aria-live="polite"></div></div><button type="button" class="btn small" data-chat-jump hidden>최신 메시지 ↓</button>
 <details class="staff-chat-games"><summary>사다리타기 · 제비뽑기</summary><div class="staff-chat-aux"><button type="button" class="btn small" data-chat-control="nickname">내 닉네임</button><button type="button" class="btn small" data-chat-control="last-game">최근 놀이 결과</button></div><form data-chat-form="nickname" hidden><label>채팅 닉네임<input name="nickname" maxlength="48" autocomplete="off"></label><button class="btn small" type="submit">저장</button></form><form data-chat-form="game"><label>놀이<select name="kind"><option value="ladder">사다리타기</option><option value="draw">제비뽑기</option></select></label><label>참가자 또는 후보<textarea name="entries" rows="3" maxlength="330" placeholder="한 줄에 하나씩, 2~8개" required></textarea></label><label data-game-prizes>결과 항목<textarea name="prizes" rows="3" maxlength="330" placeholder="참가자와 같은 개수" required></textarea></label><button class="btn small" type="submit">결과를 채팅에 공유</button></form></details>
 <form data-chat-form="chat"><label><span class="chat-input-label">공용 채팅</span><textarea name="message" maxlength="1000" rows="1" placeholder="메시지 입력" required></textarea></label><button class="btn primary small" type="submit">전송</button></form></section>
 <section data-chat-page="notes" hidden><div class="staff-chat-history"><div data-note-lines class="staff-chat-lines"></div><button class="btn small" type="button" data-chat-control="older" hidden>이전 쪽지</button></div><form data-chat-form="notes"><label>받는 직원<select name="target"><option value="all">전체 직원</option></select></label><label class="staff-note-quick"><select aria-label="빠른 업무 문구" name="notePhrase"><option value="">빠른 업무 문구</option><option>환자 입실 가능합니다.</option><option>접수 확인 부탁드립니다.</option><option>잠시 대기 부탁드립니다.</option><option>치료가 종료되었습니다.</option><option>확인했습니다.</option></select></label><label><span class="chat-input-label">쪽지</span><textarea name="message" maxlength="1000" rows="1" placeholder="쪽지 입력" required></textarea></label><button type="submit" class="btn primary small">쪽지 보내기</button></form></section>
 <p class="staff-chat-status" role="status"></p>`;
 document.body.append(el);
 const jump=el.querySelector("[data-chat-jump]"),history=el.querySelector("[data-chat-lines]").parentElement;
 jump.addEventListener("click",()=>{history.scrollTop=history.scrollHeight;jump.hidden=true;});
 history.addEventListener("scroll",()=>{if(history.scrollHeight-history.scrollTop-history.clientHeight<60)jump.hidden=true;});
 el.addEventListener('input',e=>{if(e.target.matches('textarea[name=message]'))staffChatSizeInput(e.target);});
 const handle=el.querySelector('.staff-chat-heading');
 let move=null;
 handle.style.touchAction='none';
 handle.addEventListener('pointerdown',e=>{
  if(el.dataset.host==='window'||e.button!==0||el.dataset.layout!=='popup'||e.target.closest('button,input,select,label'))return;
  const r=el.getBoundingClientRect();move={id:e.pointerId,x:e.clientX-r.left,y:e.clientY-r.top};handle.setPointerCapture(e.pointerId);e.preventDefault();
 });
 handle.addEventListener('pointermove',e=>{
  if(!move||move.id!==e.pointerId)return;
  el.style.left=Math.max(0,Math.min(innerWidth-el.offsetWidth,e.clientX-move.x))+'px';
  el.style.top=Math.max(0,Math.min(innerHeight-el.offsetHeight,e.clientY-move.y))+'px';el.style.right='auto';el.style.bottom='auto';
 });
 const endMove=()=>{move=null;};handle.addEventListener('pointerup',endMove);handle.addEventListener('pointercancel',endMove);
 const w={el,status:el.querySelector('[role="status"]'),lines:new Map(),notes:new Map(),pending:{},tab:'chat'};
 if(config.lunch===true&&staffChatCanTalk()){
  const lunch=document.createElement('button'), userId=currentUser.id;
  lunch.type='button';lunch.textContent='오늘 뭐 먹지?';lunch.className='btn small lunch-entry';
  lunch.addEventListener('click',async()=>{
   if(lunch.disabled)return;
   lunch.disabled=true;
   try{
    const module=await import('/lunch.js');
    module.openLunch({anchor:lunch,userId,active:()=>staffChatCurrent(w)&&currentUser.id===userId,share:async text=>{
     if(!await staffChatSend(w,el.querySelector('[data-chat-form="chat"]'),text))throw Error(w.status.textContent||'채팅 전송을 다시 시도하세요.');
    }});
   }catch{w.status.textContent='점심 추천을 열지 못했습니다. 다시 시도하세요.';}
   finally{lunch.disabled=false;}
  });
  el.querySelector('nav').append(lunch);
  lunch.addEventListener('focus',()=>{void import('/lunch.js').then(module=>module.markLunchButton(lunch,userId)).catch(()=>{});},{once:true});
 }

 const layout=el.querySelector('[aria-label="채팅 표시 방식"]');try{layout.value=deviceStorage.getItem('refoum-chat-layout')==='sidebar'?'sidebar':'popup';}catch{}
 const notes=el.querySelector('[data-chat-form="notes"]');
 notes.elements.notePhrase.addEventListener('change',e=>{
  if(!e.target.value)return;
  notes.elements.message.value=e.target.value;staffChatSizeInput(notes.elements.message);
  e.target.value='';notes.elements.message.focus();
 });
 const quick=notes.querySelector(".staff-note-quick"),select=notes.elements.notePhrase;const grid=document.createElement("details");grid.className="r3-quick-replies";const title=document.createElement("summary");title.textContent="빠른 답장";grid.append(title);const buttons=document.createElement("div");for(const option of [...select.options].slice(1)){const b=document.createElement("button");b.type="button";b.className="btn small";b.textContent=option.textContent;b.addEventListener("click",()=>{notes.elements.message.value=option.value;staffChatSizeInput(notes.elements.message);notes.elements.message.focus();});buttons.append(b);}grid.append(buttons);quick.append(grid);select.hidden=true;
 const fieldWidths=new WeakMap();
 const observer=new ResizeObserver(()=>{
  staffChatFit(el);
  for(const field of el.querySelectorAll('textarea[name=message]')){
   const width=field.offsetWidth;
   if(width&&width!==fieldWidths.get(field)){fieldWidths.set(field,width);staffChatSizeInput(field);}
  }
 });
 observer.observe(el);w.observer=observer;
 w.fit=()=>staffChatFit(el);window.addEventListener('resize',w.fit);
 staffChatMode(w,layout.value);layout.addEventListener('change',()=>staffChatMode(w,layout.value));
 const game=el.querySelector('[data-chat-form="game"]');
 game.elements.kind.addEventListener('change',()=>{const ladder=game.elements.kind.value==='ladder';game.querySelector('[data-game-prizes]').hidden=!ladder;game.elements.prizes.disabled=!ladder;});
 const call=el.querySelector('.chat-quick-call');
 bindStaffChatCall(w,call);
 call.hidden=!userCan('call')||!userCan('view');
 for(const field of el.querySelectorAll('textarea[name=message]')){
  let composing=false;
  field.addEventListener('compositionstart',()=>{composing=true;});
  field.addEventListener('compositionend',()=>{composing=false;});
  field.addEventListener('blur',()=>{composing=false;});
  field.addEventListener('keydown',e=>{
   if(!staffChatEnter(e,composing))return;
   e.preventDefault();
   if(!e.repeat&&!w.sending&&field.value.trim())field.form.requestSubmit();
  });
 }
 el.addEventListener('submit',e=>{if(!e.target.dataset.chatForm)return;e.preventDefault();e.stopPropagation();if(e.target.dataset.chatForm==='nickname'){void staffChatSaveNickname(w,e.target);return;}void staffChatSend(w,e.target);});
 el.addEventListener('click',async e=>{
  const b=e.target.closest('button');if(!b)return;
  if(b.hasAttribute('data-game-replay')){
   const game=b.closest('.staff-game');game.classList.remove('playing');void game.offsetWidth;game.classList.add('playing');return;
  }
  if(b.hasAttribute('data-game-path')){
   const game=b.closest('.staff-game'),i=b.dataset.gamePath;
   for(const path of game.querySelectorAll('[data-route]'))path.classList.remove('active');
   void game.offsetWidth;game.querySelector('[data-route="'+i+'"]').classList.add('active');
   for(const result of game.querySelectorAll('[data-route-result]'))result.hidden=result.dataset.routeResult!==i;
   for(const button of game.querySelectorAll('[data-game-path]'))button.setAttribute('aria-pressed',String(button===b));
   return;
  }
  if(b.dataset.chatTab){staffChatTab(w,b.dataset.chatTab);return;}
  if(b.dataset.chatControl==='close'){closeStaffChat(w);return;}
  if(b.dataset.chatControl==='nickname'){
   const form=el.querySelector('[data-chat-form="nickname"]');form.hidden=!form.hidden;
   if(!form.hidden){form.elements.nickname.value=currentUser.nickname||'';form.elements.nickname.focus();}return;
  }
  if(b.dataset.chatControl==='last-game'){
   const latest=[...w.lines.values()].filter(row=>row.gameResult).sort((a,b)=>b.at-a.at||b.id.localeCompare(a.id))[0];
   const card=latest&&[...el.querySelectorAll('[data-chat-row]')].find(node=>node.dataset.chatRow===latest.id);
   if(card){game.closest("details").open=false;card.scrollIntoView({block:'nearest'});}
   else w.status.textContent='표시할 최근 놀이 결과가 없습니다.';
   return;
  }
  if(b.dataset.chatControl==='older'){void staffChatNotes(w,b.dataset.cursor);return;}
  if(b.dataset.noteRead){
   b.disabled=true;
   try{const result=await api('/api/staff/message/read',{method:'POST',body:JSON.stringify({id:b.dataset.noteRead})});if(staffChatCurrent(w)){const row=w.notes.get(b.dataset.noteRead);if(row&&result.readAt)for(const recipient of row.recipients||[])if(recipient.id===currentUser.id)recipient.readAt=result.readAt;inboxPollAt=0;window.chrome?.webview?.postMessage('chat-note-read');void staffChatNotes(w);}}
   catch(error){if(staffChatCurrent(w)){w.status.textContent=error.message;b.disabled=false;}}
  }
 });
 el.addEventListener('keydown',e=>{if(e.key==='Escape'&&!e.isComposing){e.stopPropagation();closeStaffChat(w);}});
 return w;
}
function openStaffChat(tab='chat',opener=null){
 if(!staffChatAllowed()){toast('병원 내부망의 직원 메시지 권한이 필요합니다.',true);return;}
 const w=staffChatWindow||(staffChatWindow=makeStaffChat());
 if(w.el.dataset.embedded&&document.body.dataset.staffChatHost!=='window'){
  showFlowTools('chat',opener);staffChatTab(w,staffChatCanTalk()?tab:'notes');return;
 }
 w.el.hidden=false;staffChatFit(w.el);
 w.el.querySelector('[data-chat-tab="chat"]').hidden=!staffChatCanTalk();
 staffChatTab(w,staffChatCanTalk()?tab:'notes');
 if(opener){w.opener=opener;w.el.querySelector('[data-chat-tab][aria-pressed="true"]').focus();}
}
function receiveLiveStaffChat(e){
 if(!staffChatCanTalk()||work19Away)return;
 try{
  const row=JSON.parse(e.data);
  if(row.senderId===currentUser.id)return;
  const w=staffChatWindow||(staffChatWindow=makeStaffChat());
  if(!staffChatRemember(w,row))return;
  staffChatPaint(w);
  if(w.el.hidden&&!window.__REFOUM_UNIFIED_CONTEXT__)openStaffChat();
  else if(w.tab==='notes')w.status.textContent='새 실시간 채팅이 도착했습니다.';
 }catch{}
}


function closeStaffChat(w){
 if(w.el.dataset.host==='window'){window.chrome?.webview?.postMessage('chat-close');return;}
 if(w.el.dataset.embedded){showFlowTools('');return;}
 w.el.hidden=true;w.opener?.focus();
}
async function staffChatSaveNickname(w,form){
 if(!staffChatCurrent(w)||!staffChatCanTalk()||form.elements.nickname.readOnly)return;
 const input=form.elements.nickname,save=form.querySelector('button');
 input.readOnly=save.disabled=true;
 try{
  const result=await api('/api/profile/nickname',{method:'POST',body:JSON.stringify({nickname:input.value.trim()})});
  if(!staffChatCurrent(w))return;
  currentUser.nickname=result.nickname;form.hidden=true;w.status.textContent='닉네임을 저장했습니다.';
 }catch(error){if(staffChatCurrent(w))w.status.textContent=error.message;}
 finally{input.readOnly=save.disabled=false;}
}

async function initStaffChatHost(){
 document.body.dataset.staffChatHost='window';
 initAppearance();
 const status=document.createElement('p');status.className='staff-chat-host-status';status.setAttribute('role','status');
 status.textContent='직원 채팅 연결 중…';document.body.append(status);
 const context=window.__REFOUM_UNIFIED_CONTEXT__;
 window.refoumStaffChatOpen=(notes,activate=true)=>{
  if(!staffChatAllowed())return false;
  if(activate||!staffChatWindow)openStaffChat(notes?'notes':'chat');
  else if(staffChatWindow.tab==='notes')void staffChatNotes(staffChatWindow);
  else void staffChatLoad(staffChatWindow);
  return true;
 };
 window.refoumStaffChatGeometry=()=>{
  const size=el=>el?{width:el.clientWidth,height:el.clientHeight}:null;
  const chat=staffChatWindow?.el,page=chat?.querySelector('[data-chat-page]:not([hidden])');
  return {viewport:[innerWidth,innerHeight],dpr:devicePixelRatio,root:size(document.documentElement),body:size(document.body),
   chat:size(chat),history:size(page?.querySelector('.staff-chat-history')),input:size(page?.querySelector('textarea[name=message]'))};
 };
 config.mode=document.querySelector('meta[name="pt-server-mode"]')?.content||'';
 try{
  currentUser=await api('/api/me');
  if(!staffChatAllowed())throw Error('직원 메시지 권한이 필요합니다.');
  queueCallStation=['frontdesk','therapy','manual','radiology'].includes(context.station)?context.station:'therapy';
  openStaffChat(context.notes?'notes':'chat');
  status.remove();
  window.chrome?.webview?.postMessage('chat-ready');
 }catch(error){status.textContent=error.message;return;}
 const events=new EventSource('/api/events?chatOnly=1');
 context.eventSource=events;
 events.addEventListener('signal-chat',receiveLiveStaffChat);
 events.addEventListener('staff-message',()=>{
  if(staffChatWindow?.tab==='notes')void staffChatNotes(staffChatWindow);
  else if(staffChatWindow)staffChatWindow.status.textContent='새 쪽지가 도착했습니다.';
 });
 events.addEventListener('open',()=>window.refoumStaffChatOpen(false,false));
 events.addEventListener('error',()=>{if(staffChatWindow)staffChatWindow.status.textContent='실시간 연결을 다시 확인 중입니다.';});
 window.addEventListener('pagehide',()=>events.close(),{once:true});
}

// Keep one chat instance across popup and split views.
let flowToolsTab='',flowToolsOpener=null,flowToolsKey='',flowToolsWidth=360;
const flowToolsLayout=typeof document!=='undefined'?document.getElementById?.('flowToolLayout'):null;
let flowToolsMainScroll=0;
function flowToolsPreferenceKey(){
 return authenticatedMode()&&!currentUser?'':'refoum-flow-tools:'+(currentUser?.id||'local');
}
function saveFlowTools(){
 if(!flowToolsKey)return;
 try{deviceStorage.setItem(flowToolsKey,JSON.stringify({tab:flowToolsTab,width:flowToolsWidth}));}catch{}
}
function sizeFlowTools(width){
 const bounds=$('#flowToolLayout');
 if(!bounds)return;
 flowToolsWidth=Math.round(Math.max(300,Math.min(480,width)));
 fitFlowTools();
}
function fitFlowTools(){
 const main=$('#flowToolMain');if(!flowToolsLayout||!main)return;
 const usable=flowToolsLayout.clientWidth;
 const compact=usable<950;
 if(compact&&flowToolsTab&&!main.inert)flowToolsMainScroll=main.scrollTop;
 const maxWidth=compact?480:Math.min(480,usable-650);
 flowToolsLayout.dataset.toolsCompact=String(compact);
 const grip=$('#flowToolGrip'),actual=Math.min(maxWidth,flowToolsWidth);
 flowToolsLayout.style.setProperty('--flow-tool-width',actual+'px');
 grip.setAttribute('aria-valuemax',String(maxWidth));grip.setAttribute('aria-valuenow',String(actual));
 const wasInert=main.inert;
 main.inert=Boolean(compact&&flowToolsTab);
 if(!main.inert&&wasInert&&flowToolsTab)main.scrollTop=flowToolsMainScroll;
}
function paintFlowQuick(){
 const panel=$('#flowQuickResults');if(!panel||flowToolsTab!=='quick')return;
 const query=$('#flowQuickSearch').value.trim().normalize('NFC').toLocaleLowerCase();
 const matches=(...labels)=>labels.join(' ').normalize('NFC').toLocaleLowerCase().includes(query);
 const waiting=state.queue.filter(q=>q.status==='waiting'&&matches(displayName(q.name)));
 const beds=state.beds.map(b=>({bed:b,name:displayName(state.patients.find(p=>p.id===b.patientId)?.name||'')}));
 const activeBeds=beds.filter(({bed,name})=>bed.visitId&&matches(bedTitle(bed),name));
 const markup=`<details open><summary>입실 대기 ${waiting.length}명</summary><ul>${waiting.map(q=>`<li><span>${esc(displayName(q.name))}</span>${userCan('edit')&&!q.away?`<button class="btn small" data-action="flow-admit" data-id="${esc(q.id)}">베드 배정</button>`:''}</li>`).join('')}</ul><button class="btn small" data-action="queue">대기 목록</button></details>
 <details open><summary>사용 중 베드 ${activeBeds.length}개</summary><ul>${activeBeds.map(({bed,name})=>`<li><button class="btn small" data-action="flow-open-bed" data-id="${esc(bed.id)}">${esc(bedTitle(bed))}</button><span>${esc(name)}</span></li>`).join('')}</ul></details>
 <div class="flow-tool-shortcuts"><button class="btn small" data-action="appointments">예약표</button>${userCan('call')?'<button class="btn small" data-action="desk-call-open">맞춤 호출</button>':''}</div>`;
 if(panel.dataset.markup===markup)return;
 const expanded=[...panel.querySelectorAll('details')].map(d=>d.open);
 const active=document.activeElement,focus=panel.contains(active)?[active.dataset.action,active.dataset.id]:null;
 panel.innerHTML=markup;panel.dataset.markup=markup;
 panel.querySelectorAll('details').forEach((d,i)=>{if(expanded[i]!==undefined)d.open=expanded[i];});
 if(focus)[...panel.querySelectorAll('button')].find(b=>b.dataset.action===focus[0]&&b.dataset.id===focus[1])?.focus({preventScroll:true});
}
function showFlowTools(tab,opener,save=true){
 const side=$('#flowToolsSide'),layout=$('#flowToolLayout');if(!side||!layout)return;
 if(tab==='chat'&&!staffChatAllowed()||tab==='quick'&&!userCan('view'))return;
 const old=flowToolsTab;if(!old&&tab)flowToolsMainScroll=$('#flowToolMain').scrollTop;
 flowToolsTab=tab;if(opener)flowToolsOpener=opener;
 layout.dataset.tools=tab;
 side.hidden=!tab;$('#flowToolGrip').hidden=!tab;
 $('#flowQuickSide').hidden=tab!=='quick';$('#flowChatSide').hidden=tab!=='chat';
 $('#flowToolTitle').textContent=tab==='chat'?'직원 채팅':'간편업무';
 fitFlowTools();
 for(const name of ['quick','chat'])$(`[data-action="split-tools-${name}"]`).setAttribute('aria-pressed',String(name===tab));
 if(tab==='chat'&&old!=='chat'){
  const w=staffChatWindow||(staffChatWindow=makeStaffChat());
  $('#flowChatSide').append(w.el);w.el.dataset.embedded='true';w.el.hidden=false;
  w.el.querySelector('[data-chat-tab="chat"]').hidden=!staffChatCanTalk();
  staffChatTab(w,staffChatCanTalk()?w.tab:'notes');
 }
 if(tab==='quick')paintFlowQuick();
 if(!tab&&save)flowToolsOpener?.focus({preventScroll:true});
 else if(opener&&$('#flowToolMain').inert)$('#flowToolsSide [data-action=split-tools-close]').focus({preventScroll:true});
 if(save)saveFlowTools();
}
function refreshFlowTools(){
 const quick=$('[data-action="split-tools-quick"]'),chat=$('[data-action="split-tools-chat"]');
 if(!quick||!chat)return;
 quick.hidden=!userCan('view');chat.hidden=!staffChatAllowed()||document.body.dataset.staffChatHost==='window';
 const key=flowToolsPreferenceKey();
 if(key!==flowToolsKey){
  flowToolsKey=key;let saved=null;
  $('#flowQuickSearch').value='';
  const quickResults=$('#flowQuickResults');quickResults.replaceChildren();delete quickResults.dataset.markup;
  try{saved=key?JSON.parse(deviceStorage.getItem(key)||'null'):null;}catch{}
  sizeFlowTools(Number.isFinite(saved?.width)?saved.width:360);
  showFlowTools(!quick.hidden&&saved?.tab==='quick'?'quick':!chat.hidden&&saved?.tab==='chat'?'chat':'',null,false);
 }
 if(flowToolsTab==='quick'&&quick.hidden||flowToolsTab==='chat'&&chat.hidden)showFlowTools('',null,false);
 paintFlowQuick();
}
function flowToolsAction(a,el){
 const tab={'split-tools-quick':'quick','split-tools-chat':'chat','split-tools-close':''}[a];
 if(tab===undefined)return false;
 showFlowTools(tab,tab?el:null);return true;
}
flowToolsLayout?.querySelector('#flowQuickSearch')?.addEventListener('input',paintFlowQuick);
if(flowToolsLayout&&typeof ResizeObserver!=='undefined')new ResizeObserver(fitFlowTools).observe(flowToolsLayout);
const flowToolGrip=flowToolsLayout?.querySelector('#flowToolGrip');
if(flowToolGrip){
 flowToolGrip.addEventListener('pointerdown',e=>{if(e.button===0)flowToolGrip.setPointerCapture(e.pointerId);});
 flowToolGrip.addEventListener('pointermove',e=>{if(flowToolGrip.hasPointerCapture(e.pointerId))sizeFlowTools($('#flowToolLayout').getBoundingClientRect().right-e.clientX);});
 flowToolGrip.addEventListener('lostpointercapture',saveFlowTools);
 flowToolGrip.addEventListener('keydown',e=>{if(!['ArrowLeft','ArrowRight','Home','End'].includes(e.key))return;e.preventDefault();
  const current=Number(flowToolGrip.getAttribute('aria-valuenow'));
  sizeFlowTools(e.key==='Home'?300:e.key==='End'?Number(flowToolGrip.getAttribute('aria-valuemax')):current+(e.key==='ArrowLeft'?16:-16));saveFlowTools();});
}
