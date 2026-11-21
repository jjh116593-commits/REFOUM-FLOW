// Mobile actions always use authenticated APIs and fresh server state.
let mobileLinkPending=true,workflowPollAt=0,workflowPolling=false,workflowStatus=null,mobileTaskEpoch=0;
let mobileOpening='',mobileOpened='';
const mobileLinkPattern=/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
function showMobilePushStatus(status){
 const messages={completed:['처리 완료','이미 처리된 알림입니다.'],expired:['만료','시간이 지났거나 호출 또는 베드 상황이 변경됐습니다.'],unavailable:['대상 확인 불가','삭제되었거나 현재 계정에서 열 수 없는 알림입니다.'],retry:['연결 확인','병원 네트워크에 연결한 뒤 다시 확인하세요.']};
 const [title,body]=messages[status]||messages.unavailable;
 openModal('모바일 알림',`<article class="mobile-push-card"><strong>${title}</strong><p>${body}</p>${status==='retry'?'<button class="btn primary" data-action="mobile-link-retry">다시 확인</button>':''}</article>`,'mobile-link');
}
function showMobileQuickReply(link,info,target){
 const actor=currentUser.id,epoch=sessionEpoch,privateView=workPrefs.privacy;
 openModal('호출 알림',`<article id="mobileReplyCard" class="mobile-push-card mobile-reply-card"><div id="mobileReplyHeader"></div>
  <p class="small">${esc(info.sender||'발신자 미기록')} · ${esc(time(info.at))}</p>
  ${target.kind==='bed'?'<button class="btn small" data-action="mobile-reply-bed" data-link="'+esc(link)+'">해당 베드 열기</button>':''}
  ${info.canReply?'':'<p class="small">답신할 수 있는 원래 발신자를 확인할 수 없습니다.</p>'}
  <div id="mobileReplyActions"></div></article>`,'mobile-quick-reply');
 const header=$('#mobileReplyHeader'),actions=$('#mobileReplyActions');
 window.PTCallReply.header(header,{sourceStation:info.sourceStation,title:'호출',at:info.at,
  message:privateView?'호출이 도착했습니다.':info.title+' · '+info.body});
 window.PTCallReply.mount(actions,{id:info.ref.callId||'queue:'+info.ref.queueId+':'+info.ref.calledAt,ref:info.canReply?info.ref:null,
  mode:info.station,defaultReply:info.defaultReply,loadPhrases:async()=>info.phrases,close:closeModal,
  canSend:()=>sessionEpoch===epoch&&currentUser?.id===actor&&userCan('view')&&userCan('call')&&modalKind==='mobile-quick-reply',
  send:({replyText})=>api('/api/queue/respond',{method:'POST',body:JSON.stringify({mobileLink:link,replyText})}),result:toast});
}
async function openMobilePush(link,skipReply=false){
 if(!booted||!currentUser||mobileOpening===link||mobileOpened===link&&!mobileLinkPending)return;
 if(clientDirty||busy||drag||hasFrontdeskCallDraft()){toast('작성 중인 작업을 마친 뒤 알림을 다시 눌러주세요.',true);return;}
 const epoch=sessionEpoch;mobileOpening=link;
 const urlStillCurrent=()=>epoch===sessionEpoch&&new URLSearchParams(location.search).get('notice')===link;
 try{
  let endpoint='';
  try{if(typeof mobileSubscription==='function')endpoint=(await mobileSubscription())?.endpoint||'';}catch{}
  const result=await api('/api/push/open',{method:'POST',body:JSON.stringify({link,endpoint})});
  if(!urlStillCurrent())return;
  const t=result.target;
  if(result.status!=='active')showMobilePushStatus(result.status);
  else if(result.reply&&!skipReply)showMobileQuickReply(link,result.reply,t);
  else if(t.kind==='test')openModal('RE:FOUM 푸시 테스트','<p>로그인과 모바일 알림 열기를 확인했습니다.</p>','mobile-link');
  else if(t.kind==='message')openModal('직원 메시지',`<article class="mobile-push-card"><strong>${esc(t.sender||'직원')}</strong><p>${esc(t.message)}</p><small>${esc(time(t.at))}</small></article>`,'mobile-link');
  else {
   // Refresh from the authenticated API instead of opening a possibly stale board.
   const snapshot=await api('/api/state');
   if(!urlStillCurrent())return;
   if(snapshot.state.revision>=state.revision)applyState(snapshot.state);
   if(t.kind==='bed'){
    const b=state.beds.find(b=>b.id===t.bedId&&b.visitId===t.visitId&&b.patientId===t.patientId);
    const v=state.visits.find(v=>v.id===t.visitId&&v.patientId===t.patientId&&!v.dischargedAt);
    const treatment=t.sessionId&&state.sessions.find(x=>x.id===t.sessionId&&x.visitId===t.visitId&&x.status==='completed'&&(!t.completedAt||x.manualCompletedAt===t.completedAt));
    const session=!t.sessionId||!!treatment;
    const alert=t.alertId&&state.alerts.find(a=>a.id===t.alertId&&a.sessionId===t.sessionId);
    const moved=t.occurredAt&&v?.movements?.some(m=>m.at>=t.occurredAt);
    if(alert?.ackAt||!v&&state.visits.some(v=>v.id===t.visitId&&v.dischargedAt))showMobilePushStatus('completed');
    else if(!b||!v||!session||moved||t.alertId&&!alert){showMobilePushStatus('expired');}
    else{
     const openBed=async()=>{
      if(frontdeskMode||nextReceptionMode)await switchWorkMode(C.bedArea(b)==='manual'?'manual':'board');
      if(epoch!==sessionEpoch)return;
      closeModal();selectBed(b.id);
      if(t.sessionId)requestAnimationFrame(()=>{
       const row=$('#detailPanel').querySelectorAll('[data-session]');
       const therapy=[...row].find(x=>x.dataset.session===t.sessionId);
       if(therapy){therapy.classList.add('mobile-push-focus');therapy.scrollIntoView({block:'nearest'});}
      });
     };
     if(!treatment||!t.alertId&&!t.completedAt)await openBed();
     else{
      openModal('치료 종료 알림','<article id="mobileTreatmentNotice" class="call-notice treatment-notice"><div class="call-notice-actions"></div></article>','mobile-treatment');
      const host=$('#mobileTreatmentNotice'),actions=host.querySelector('.call-notice-actions');
      window.PTCallReply.header(host,{title:'치료 종료 알림',at:t.occurredAt||t.completedAt,message:window.PTCallReply.treatment({bedLabel:C.bedLabel(b),name:v.name||'',therapy:treatment.label,completed:!!t.completedAt},workPrefs.privacy)});
      host.append(actions);
      window.PTCallReply.mount(actions,{id:t.alertId||t.sessionId,close:closeModal,canSend:()=>epoch===sessionEpoch&&userCan('edit'),
       ack:t.alertId&&userCan('edit')?()=>dispatch({type:'ACK',alertId:t.alertId}):null,error:text=>toast(text,true)});
      const jump=document.createElement('button');jump.type='button';jump.className='btn small';jump.textContent='관련 베드 열기';
      jump.onclick=()=>void openBed().catch(error=>toast(error.message,true));actions.append(jump);
     }
    }
   }else if(t.kind==='dock-queue'){
    if(state.queue.some(q=>q.id===t.queueId&&q.status==='waiting'))await quickWorkTarget({kind:'queue',id:t.queueId,visit:'',action:'detail'});
    else showMobilePushStatus('expired');
   }else if(t.kind==='call'){
    const ref=t.ref,q=state.queue.find(q=>q.id===t.queueId),desk=(state.deskCallStatuses||[]).find(c=>c.id===ref.id&&c.at===ref.at);
    if(t.queueId&&(!q||q.status!=='waiting'||q.away)||ref.type==='queue'&&q?.lastCalledAt!==ref.at||ref.type==='desk'&&!desk)showMobilePushStatus('expired');
    else if(ref.type==='queue'&&q.callResponse?.calledAt===ref.at||ref.type==='desk'&&desk.status!=='pending')showMobilePushStatus('completed');
    else showMobileCall(ref);
   }else if(t.kind==='urgent'){
    const row=(state.workRequests||[]).find(r=>r.id===t.id&&r.urgent&&!HUB.terminal(r));
    if(!row)showMobilePushStatus('expired');
    else openModal('긴급 업무 요청',`<article class="mobile-push-card"><strong>${esc(row.title)}</strong><p>${esc(row.text)}</p><small>${esc(time(row.createdAt))}</small></article><button class="btn primary" data-action="work-requests">부서 간 업무 요청 보기</button>`,'mobile-link');
   }else if(t.kind==='notice'){
    const n=(state.operationsManagement?.notices||[]).find(n=>n.id===t.id&&n.active&&n.version===t.version);
    if(!n)showMobilePushStatus('expired');else showManagement('notice-detail',t.id);
   }
  }
  // Mode changes may update the URL. Preserve the rest of its current state.
  if(epoch!==sessionEpoch)return;
  const url=new URL(location.href);
  if(url.searchParams.get('notice')===link){
   url.searchParams.delete('notice');history.replaceState(history.state,'',url);
   mobileLinkPending=false;
  }
  mobileOpened=link;
 }catch(e){
  if(!urlStillCurrent()||e.staleSession||e.status===401)return;
  showMobilePushStatus(e.status===403?'unavailable':'retry');
 }finally{if(mobileOpening===link)mobileOpening='';}
}
async function openMobileLink(){
 if(!mobileLinkPending||!booted||authenticatedMode()&&!currentUser)return;
 const p=new URLSearchParams(location.search);
 if(p.has('notice')){
  if(!userCan('view')||!mobileLinkPattern.test(p.get('notice'))){mobileLinkPending=false;showMobilePushStatus('unavailable');return;}
  return openMobilePush(p.get('notice'));
 }
 if(!userCan('view'))return;
 mobileLinkPending=false;
 if(p.has('queue')||p.has('call')||p.has('bed'))showMobilePushStatus('unavailable');
 else if(p.has('bedId')){const b=state.beds.find(b=>b.id===p.get('bedId'));if(!b){toast('이 베드는 삭제되었거나 다른 서버의 QR입니다.',true);return;}if(frontdeskMode||nextReceptionMode)await switchWorkMode('board');selectBed(b.id);toast(b.number+'번 베드 작업 화면을 열었습니다. 현재 환자를 확인하세요.');}
}
function showMobileCall(ref){const q=ref.type==='queue'?state.queue.find(q=>q.id===ref.id&&q.lastCalledAt===ref.at):null,c=ref.type==='desk'?(state.deskCallStatuses||[]).find(c=>c.id===ref.id&&now()-c.at<86400000):null;
 if((!q&&!c)||(q&&q.status!=='waiting')||(c&&c.status==='cancelled')){openModal('호출 확인',`<p>이미 입실했거나 호출이 변경·만료되었습니다. 최신 호출 목록을 확인하세요.</p><button class="btn primary" data-action="flow-calls">최신 호출 보기</button>`,'mobile-call');return;}
 const response=q?q.callResponse:c,label=q?FLOW.callLabel(q):FLOW.CALL_LABELS[c.status];const id=q?q.id:c.id,at=q?q.lastCalledAt:c.at;
 openModal('휴대폰 호출 응답',`<div class="notice"><strong>${q?esc(q.name)+'님 입실 대기':esc(c.callText||'이전 버전 호출: 문구가 저장되지 않았습니다.')}</strong><br>${esc(time(at))} 호출 · ${esc(label+FLOW.responseLabel(state,response))}</div><p>응답은 안내데스크와 다른 직원 화면에 공유됩니다. 입실 가능 응답만으로 환자를 배정하지 않습니다.</p><label>입실 가능 베드 제안 (선택)<select id="mobileReadyBed"><option value="">베드 미지정</option>${sortedMenuBeds(state.beds).filter(b=>!b.visitId&&(b.readiness||'ready')==='ready').map(b=>`<option value="${esc(b.id)}">${esc(bedTitle(b))}</option>`).join('')}</select></label><div class="backup-grid">${[['ready',0,'지금 입실 가능'],['hold',5,'5분 후 가능'],['hold',0,'잠시 보류'],['acknowledged',0,'호출 확인']].map(([status,min,title])=>`<button class="btn ${status==='ready'?'primary':''}" data-action="mobile-call-respond" data-type="${ref.type}" data-id="${esc(id)}" data-called="${at}" data-status="${status}" data-minutes="${min}" ${userCan('call')&&(!q||q.status==='waiting')?'':'disabled'}>${title}</button>`).join('')}</div><button class="btn full" data-action="flow-calls">전체 호출 · 응답 현황</button>`,'mobile-call',true);
}
function bedQRLink(b){const u=new URL('./',location.href);u.search='';u.hash='';u.searchParams.set('view','board');u.searchParams.set('bedId',b.id);return u.href;}
function qrSvg(url){const qr=qrcode(0,'M');qr.addData(url);qr.make();return qr.createSvgTag({cellSize:4,margin:16,scalable:true});}
function bedQRContent(){return `<div class="notice">현재 접속 주소 ${esc(location.origin)}로 생성합니다. 직원 휴대폰이 접속할 수 있는 병원 내부망 주소인지 확인하세요. QR에는 베드 식별값만 넣으며 환자정보나 로그인 권한을 넣지 않습니다.</div><button class="btn primary full" data-action="mobile-qr-download">전체 베드 QR 인쇄용 파일 저장</button><div class="mobile-qr-grid">${sortedMenuBeds(state.beds).map(b=>`<article><h3>${esc(bedTitle(b))}</h3>${qrSvg(bedQRLink(b))}<label>QR / NFC 기록용 주소<input readonly value="${esc(bedQRLink(b))}" aria-label="${esc(bedTitle(b))} 주소"></label><button class="btn" data-action="mobile-qr-copy" data-id="${esc(b.id)}">주소 복사</button></article>`).join('')}</div><p>NFC 태그를 사용하는 경우 위 주소를 태그의 URL로 기록하세요. QR을 스캔하거나 태그를 읽으면 직원 로그인 후 해당 베드의 기존 작업 화면을 엽니다. 치료 추가·조정·퇴실은 기존 권한과 확인 절차를 따릅니다.</p>`;}
function showBedQR(){if(IS_TRAINING||!authenticatedMode())throw Error('운영 서버에 로그인해서 QR을 만드세요.');if(!window.isSecureContext)throw Error('인증서가 정상인 HTTPS 주소에서 생성하세요.');openModal('베드 QR · NFC 바로가기',bedQRContent(),'bed-qr',true);}
function downloadBedQR(){const cards=sortedMenuBeds(state.beds).map(b=>`<article><h2>${esc(bedTitle(b))}</h2>${qrSvg(bedQRLink(b))}<p>직원용 · 스캔 후 로그인</p><small>${esc(location.origin)}</small></article>`).join('');const html='<!doctype html><html lang="ko"><meta charset="utf-8"><title>REFOUM 베드 QR 인쇄</title><style>body{font-family:system-ui;margin:20px;display:grid;grid-template-columns:repeat(2,1fr);gap:12px}article{border:1px solid #aaa;padding:18px;text-align:center;break-inside:avoid}svg{width:220px;height:220px}small{overflow-wrap:anywhere}@page{size:A4;margin:12mm}</style>'+cards+'</html>';const url=URL.createObjectURL(new Blob([html],{type:'text/html;charset=utf-8'})),a=document.createElement('a');a.href=url;a.download='REFOUM_Bed_QR_Print.html';a.click();setTimeout(()=>URL.revokeObjectURL(url),60000);toast('저장한 HTML을 열고 브라우저에서 인쇄하세요.');}
async function pollWorkflow(force=false){if(workflowPolling||IS_TRAINING||config.mode!=='local-secure'||!currentUser||!userCan('view')||!force&&Date.now()-workflowPollAt<10000)return;workflowPolling=true;workflowPollAt=Date.now();const epoch=sessionEpoch;try{const s=await api('/api/automation/status');if(epoch!==sessionEpoch)return;workflowStatus=s;const btn=$('#workNavSurface [data-action="automation-tasks"]');if(btn)btn.textContent='자동 확인 목록 · '+s.tasks.length+'건';const host=$('#workConnectionAlerts');if(host){let bar=$('#mobileAutomationBanner');if(!bar){bar=document.createElement('div');bar.id='mobileAutomationBanner';bar.className='notice amber';host.append(bar);}bar.hidden=!s.tasks.length;bar.innerHTML=s.tasks.length?'<strong>자동 확인 '+s.tasks.length+'건</strong> <button class="btn small" data-action="automation-tasks">확인 · 호출 응답</button>':'';}if($('#automationRows'))paintAutomationTasks();}catch{}finally{workflowPolling=false;}}
async function showAutomationRules(){if(config.mode!=='local-secure'||IS_TRAINING)throw Error('운영 내부망 암호화 서버에서 사용할 수 있습니다.');const epoch=sessionEpoch;const s=await api('/api/automation/status');const directory=currentUser?.role==='owner'?await api('/api/automation/accounts',{method:'POST',body:'{}'}):{accounts:[]};if(epoch!==sessionEpoch)return;workflowStatus=s;const own=currentUser?.role==='owner';openModal('업무 자동화 규칙',`<form id="automationForm" data-revision="${s.revision}"><div class="notice">기본은 꺼짐입니다. 서버가 켜져 있으면 웹페이지를 닫아도 규칙을 확인합니다. 환자 배정·치료·예약 상태는 자동 변경하지 않습니다.${s.error?'<br>'+esc(s.error):''}</div><h3>미응답 호출 재알림</h3><label><input name="callEnabled" type="checkbox" ${s.rules.call.enabled?'checked':''} ${own?'':'disabled'}> 사용</label><label>호출 후 응답이 없으면 (분)<input name="callMinutes" type="number" min="1" max="60" value="${s.rules.call.minutes}" required ${own?'':'disabled'}></label><p>확인·보류·입실 가능 중 어느 응답이든 도착하면 중지됩니다. 새 호출당 한 번 재알림하며, 켜기 이전의 오래된 호출은 재생하지 않습니다.</p>${own?`<label>추가 수신 계정 (선택하지 않으면 해당 장소의 전체 수신자)</label>${directory.accounts.map(u=>`<label class="checkbox-line"><input name="recipient" value="${esc(u.id)}" type="checkbox" ${s.rules.call.recipientUserIds.includes(u.id)?'checked':''}> ${esc(u.username)}</label>`).join('')}`:''}<p>PC는 현황판 접속 중이어야 하며, 휴대폰은 푸시 등록·수신 시간·수신 장소·권한이 일치해야 받습니다.</p><h3>예약 지연 · 내원 확인 목록</h3><label><input name="lateEnabled" type="checkbox" ${s.rules.late.enabled?'checked':''} ${own?'':'disabled'}> 사용</label><label>예약시각이 지난 뒤 (분)<input name="lateMinutes" type="number" min="1" max="60" value="${s.rules.late.minutes}" required ${own?'':'disabled'}></label><p>오늘 예약 중 접수가 확인되지 않은 항목을 목록에 올립니다. 자동 대기 등록은 내원 확인으로 취급하지 않습니다. 실제 노쇼 확정은 직원이 판단합니다.</p><button class="btn primary full" ${own?'':'disabled'}>규칙 저장</button></form><button class="btn full" data-action="automation-tasks">자동 확인 목록 열기</button>`,'automation-rules',true);}
async function showAutomationTasks(){await pollWorkflow(true);if(!workflowStatus)throw Error('운영 서버 연결과 조회 권한을 확인하세요.');openModal('자동 확인 목록','<div id="automationRows"></div>','automation-tasks',true);paintAutomationTasks();}
function paintAutomationTasks(){const el=$('#automationRows');if(!el||!workflowStatus)return;el.innerHTML=workflowStatus.tasks.map(t=>{const a=t.kind==='late'?state.appointments.find(a=>a.id===t.appointmentId):null,q=t.ref?.type==='queue'?state.queue.find(q=>q.id===t.ref.id):null;return `<article class="next-task"><div><strong>${t.kind==='late'?'예약 지연 · 내원 확인':'미응답 호출 · 확인 필요'}</strong><p>${esc(time(t.at))} · ${a?esc(displayName(a.name)):q?esc(displayName(q.name)):'직원 맞춤 호출'}</p></div><div>${t.kind==='call'?`<button class="btn primary" data-action="automation-open-call" data-type="${t.ref.type}" data-id="${esc(t.ref.id)}" data-called="${t.ref.at}">응답</button>`:'<button class="btn" data-action="appointments">예약표 확인</button>'}<button class="btn" data-action="automation-dismiss" data-id="${esc(t.id)}" ${userCan('call')&&(!q||q.status==='waiting')?'':'disabled'}>확인 목록에서 제외</button></div></article>`;}).join('')||'<p>자동 확인 항목이 없습니다. 규칙이 꺼져 있거나 조건에 해당하지 않습니다.</p>';el.insertAdjacentHTML('beforeend','<p class="small">목록 제외는 접수·호출 응답 기록을 바꾸지 않습니다.</p>');}
async function mobileWorkflowAction(a,el){
 if(a==='mobile-reply-bed'){await mobileWorkerMessage({type:'push-open',link:el.dataset.link},null,true);return true;}
 if(a==='mobile-link-retry'){await openMobileLink();return true;}
 if(a==='mobile-call-respond'){const body={status:el.dataset.status,readyMinutes:Number(el.dataset.minutes),preferredBedId:el.dataset.status==='ready'?$('#mobileReadyBed')?.value||null:null};if(el.dataset.type==='queue')Object.assign(body,{queueId:el.dataset.id,calledAt:Number(el.dataset.called)});else body.callId=el.dataset.id;await api('/api/queue/respond',{method:'POST',body:JSON.stringify(body)});await refresh();showMobileCall({type:el.dataset.type,id:el.dataset.id,at:Number(el.dataset.called)});toast('호출 응답을 공유했습니다.');return true;}
 if(a==='bed-qr'){showBedQR();return true;}if(a==='mobile-qr-download'){downloadBedQR();return true;}if(a==='mobile-qr-copy'){const b=state.beds.find(b=>b.id===el.dataset.id);if(!b)throw Error('베드가 변경되었습니다.');await navigator.clipboard.writeText(bedQRLink(b));toast('QR / NFC 주소를 복사했습니다.');return true;}
 if(a==='automation-rules'){await showAutomationRules();return true;}if(a==='automation-tasks'){await showAutomationTasks();return true;}if(a==='automation-open-call'){await refresh();showMobileCall({type:el.dataset.type,id:el.dataset.id,at:Number(el.dataset.called)});return true;}
 if(a==='automation-dismiss'){await api('/api/automation/dismiss',{method:'POST',body:JSON.stringify({id:el.dataset.id})});await pollWorkflow(true);paintAutomationTasks();return true;}return false;
}
async function mobileWorkflowSubmit(f){if(f.id!=='automationForm')return false;const d=new FormData(f),rules={call:{enabled:d.has('callEnabled'),minutes:Number(d.get('callMinutes')),recipientUserIds:d.getAll('recipient')},late:{enabled:d.has('lateEnabled'),minutes:Number(d.get('lateMinutes'))}};await api('/api/automation/configure',{method:'POST',body:JSON.stringify({rules,revision:Number(f.dataset.revision)})});workflowPollAt=0;toast('규칙을 저장했습니다.');await showAutomationRules();return true;}
async function mobileWorkerMessage(data,port,skipReply=false){
 if(data?.type!=='push-open'||!mobileLinkPattern.test(data.link||''))return;
 const u=new URL(location.href);
 for(const k of ['queue','called','call','bed','bedId'])u.searchParams.delete(k);
 u.searchParams.set('notice',data.link);
 history.replaceState(history.state,'',u);
 port?.postMessage(true);
 mobileLinkPending=true;
 if(!booted)return;
 if(authenticatedMode()&&!currentUser){showLogin();return;}
 if(skipReply)await openMobilePush(data.link,true);else await openMobileLink();
}
