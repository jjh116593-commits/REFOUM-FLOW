function dockWorkLink(kind,id,visit=''){
 if(config.mode!=='local-secure'||!userCan('call')||!userCan('view'))return '';
 const params=new URLSearchParams({dockKind:kind,dockId:id,dockVisit:visit});
 return '<a class="btn soft" href="/signal.html?'+esc(params.toString())+'" target="refoum-signal" rel="noopener">업무 연결 열기</a>';
}
// All shortcuts open existing FLOW surfaces. Mutation still needs the normal forms.
async function quickWorkTarget(target){
 if(!target||!['bed','queue'].includes(target.kind)||typeof target.id!=='string'||!target.id||target.id.length>128||
  typeof target.visit!=='string'||target.visit.length>128||!['detail','treatment','move','time','memo','messages','assign'].includes(target.action))throw Error('간편 업무 대상을 확인하세요.');
 if(IS_TRAINING||!currentUser||!userCan('view')||clientDirty||busy||hasFrontdeskCallDraft())throw Error('직원으로 로그인하고 작성 중인 작업을 마친 뒤 다시 여세요.');
 const epoch=sessionEpoch,r=await api('/api/state');
 if(epoch!==sessionEpoch||clientDirty||busy||hasFrontdeskCallDraft())return;
 if(r.state.revision>=state.revision)applyState(r.state);
 const {kind,id,visit,action}=target;
 if(kind==='queue'){
  const q=state.queue.find(x=>x.id===id&&x.status==='waiting');
  if(!q)throw Error('대기 상태가 변경되었습니다.');
  if(action==='assign'){
   if(!userCan('edit')||maintenanceStatus.active||q.away)throw Error('현재 배정할 수 없습니다.');
   assignQueue(id);return;
  }
  if(action!=='detail')throw Error('대기 상태에는 이 작업을 사용할 수 없습니다.');
  openModal('입실 대기 상세',`<div class="notice"><strong>${esc(displayName(q.name))}</strong><p>${esc(q.body||'치료 부위 미입력')}</p>${!workPrefs.privacy&&q.note?'<p>'+esc(q.note)+'</p>':''}</div>${dockWorkLink('queue',id)}`,'quick-work-detail');return;
 }
 const b=state.beds.find(x=>x.id===id&&(x.visitId||'')===visit);
 if(!b)throw Error('베드의 환자가 변경되었습니다. 간편 업무에서 다시 선택하세요.');
 if(['move','time','assign'].includes(action)&&(!userCan('edit')||maintenanceStatus.active))throw Error('치료 변경 권한이 없습니다.');
 if(action==='assign'){if(b.visitId||(b.readiness||'ready')!=='ready')throw Error('현재 배정할 수 없습니다.');showFlowNextPatient(id);return;}
 if(['move','time','memo','messages','treatment'].includes(action)&&!b.visitId)throw Error('입실 환자를 확인하세요.');
 if(action==='move'){showTransfer(id);return;}
 if(action==='time'){
  const timers=state.sessions.filter(t=>t.visitId===visit&&C.trackingMode(t)==='timer'&&['running','paused','ready'].includes(t.status)&&!['manual','spray'].includes(t.serviceDetails?.kind));
  if(!timers.length)throw Error('현재 조정할 수 있는 치료 타이머가 없습니다.');
  if(timers.length===1){showTimer(timers[0].id);return;}
  openModal('치료시간 조정',timers.map(t=>`<button type="button" class="btn full" data-action="timer" data-id="${esc(t.id)}">${esc(t.label)}</button>`).join(''),'quick-work-timer');return;
 }
 if(action==='memo'){showReferenceNotes(id);return;}
 if(action==='messages'){if(!userCan('message')||!b.patientId)throw Error('관련 메시지 권한을 확인하세요.');await showPersistentInbox(b.patientId);return;}
 if(action==='detail'&&b.patientId){openReportPatient(b.patientId,b.visitId);return;}
 if(frontdeskMode||nextReceptionMode)await switchWorkMode(C.bedArea(b)==='manual'?'manual':'board');
 if(epoch!==sessionEpoch)return;
 if(!state.beds.some(x=>x.id===id&&(x.visitId||'')===visit))throw Error('베드의 환자가 변경되었습니다.');
 selectBed(id);
}
window.refoumQuickWorkTarget=quickWorkTarget;
async function openQuickWorkLink(){
 if(!currentUser||IS_TRAINING)return;
 const url=new URL(location.href),p=url.searchParams;
 if(!p.has('quickWork'))return;
 const target={action:p.get('quickWork'),kind:p.get('kind'),id:p.get('id'),visit:p.get('visit')||''};
 for(const key of ['quickWork','kind','id','visit'])p.delete(key);
 history.replaceState(history.state,'',url);
 try{await quickWorkTarget(target);}catch(e){toast(e.message,true);}
}
