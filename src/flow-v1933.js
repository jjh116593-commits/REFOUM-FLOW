/* Shared workflow rules. Estimates never complete a treatment or free a bed. */
(function(root){'use strict';
const fail=(ok,m)=>{if(!ok)throw Error(m);},M=60000;
const CALL_LABELS={pending:'수신 확인 전',acknowledged:'확인',waiting_ready:'준비되면 알려주세요',hold:'잠시 대기',ready:'입실 가능'};
function settings(s){return {cleaningMinutes:3,...s.settings.flow};}
function callLabel(q){return q.lastCalledAt?(CALL_LABELS[q.callResponse?.calledAt===q.lastCalledAt?q.callResponse.status:'pending']||CALL_LABELS.pending):'아직 호출하지 않음';}
function responseExtra(s,c,at){const minutes=c.readyMinutes??0;fail(Number.isInteger(minutes)&&minutes>=0&&minutes<=60&&(minutes===0||c.status==='hold'),'예상 대기는 1~60분 보류 응답에서만 가능합니다.');let preferredBedId=null;if(c.preferredBedId){const b=s.beds.find(b=>b.id===c.preferredBedId);fail(c.status==='ready'&&b&&!b.visitId&&(b.readiness||'ready')==='ready','선택 베드가 변경되었습니다. 다시 확인하세요.');preferredBedId=b.id;}return {readyAt:minutes?at+minutes*60000:null,preferredBedId};}
function responseLabel(s,r){if(!r)return '';const b=s.beds.find(b=>b.id===r.preferredBedId);return (r.readyAt?' · 예상 '+new Date(r.readyAt+9*3600000).toISOString().slice(11,16)+' 이후 가능':'')+(b?' · '+b.number+'번 베드 제안':'');}
function respond(s,c,at,actor){const q=s.queue.find(q=>q.id===c.queueId&&q.status==='waiting');fail(q&&!q.away&&q.lastCalledAt===c.calledAt&&Number.isFinite(c.calledAt),'호출이 변경되었습니다. 최신 호출을 확인하세요.');fail(['acknowledged','hold','ready','waiting_ready'].includes(c.status),'응답 상태를 확인하세요.');q.callResponse={calledAt:q.lastCalledAt,status:c.status,at,actor,...responseExtra(s,c,at)};return true;}
function apply(s,c,at,actor){
 if(c.type==='DESK_CALL_RECORD'){fail(typeof c.callId==='string'&&c.callId.length<=128&&['therapy','frontdesk','manual','radiology'].includes(c.targetStation),'호출 식별자 오류');s.deskCallStatuses=[...(s.deskCallStatuses||[]),{id:c.callId,at,actor,targetStation:c.targetStation,...(['frontdesk','therapy','manual','radiology'].includes(c.sourceMode)?{sourceStation:c.sourceMode}:{}),status:'pending',...(typeof c.callName==='string'?{callName:c.callName.slice(0,50)}:{}),...(typeof c.callText==='string'?{callText:c.callText.slice(0,160)}:{})}].filter(x=>at-x.at<86400000).slice(-100);return true;}
 if(c.type==='DESK_CALL_RESPOND'){const row=(s.deskCallStatuses||[]).find(x=>x.id===c.callId);fail(row&&at-row.at<86400000,'호출 기록이 없거나 하루가 지났습니다.');fail(['acknowledged','hold','ready','waiting_ready'].includes(c.status),'응답 상태 오류');const extra=responseExtra(s,c,at);row.status=c.status;row.responseAt=at;row.responseBy=actor;Object.assign(row,extra);return true;}
 if(c.type==='QUEUE_RESPOND')return respond(s,c,at,actor);
 if(c.type==='ACK_VISIBLE_CALLS'){
  let changed=false;
  for(const ref of c.calls){
   if(ref.callId){
    const row=(s.deskCallStatuses||[]).find(x=>x.id===ref.callId&&x.targetStation===c.station&&x.status==='pending'&&at-x.at<86400000);
    if(!row)continue;
    apply(s,{type:'DESK_CALL_RESPOND',callId:row.id,status:'acknowledged'},at,actor);changed=true;
   }else{
    const q=s.queue.find(x=>x.id===ref.queueId&&x.lastCalledAt===ref.calledAt&&(x.callStation||'therapy')===c.station&&x.status==='waiting'&&!x.away&&x.callResponse?.calledAt!==x.lastCalledAt);
    if(!q)continue;
    respond(s,{...ref,status:'acknowledged'},at,actor);changed=true;
   }
  }
  return changed;
 }
 if(c.type==='SET_FLOW_SETTINGS'){fail(Number.isInteger(c.cleaningMinutes)&&c.cleaningMinutes>=0&&c.cleaningMinutes<=30,'정리 예상 시간은 0~30분입니다.');s.settings.flow={cleaningMinutes:c.cleaningMinutes};return true;}
 if(c.type==='SET_AI_BETA'){fail(c.flags&&['input','search','analysis'].every(k=>typeof c.flags[k]==='boolean'),'AI 기능 설정을 확인하세요.');fail(c.flags.translation===undefined||typeof c.flags.translation==='boolean','번역 설정을 확인하세요.');s.settings.aiBeta={...s.settings.aiBeta,input:c.flags.input,search:c.flags.search,analysis:c.flags.analysis,...(c.flags.translation===undefined?{}:{translation:c.flags.translation})};return true;}
 if(c.type==='SET_CHECK_ESTIMATE'){
 const t=s.sessions.find(t=>t.id===c.sessionId),v=s.visits.find(v=>v.id===t?.visitId&&!v.dischargedAt);fail(t&&v&&t.trackingMode==='check'&&t.status==='ready','현재 입실한 환자의 미체크 치료만 예상 종료를 입력할 수 있습니다.');fail(c.visitId===v.id,'환자가 변경되었습니다.');fail(c.estimatedEndAt===null||Number.isSafeInteger(c.estimatedEndAt)&&c.estimatedEndAt>at&&c.estimatedEndAt<=at+24*60*M,'예상 종료는 현재 이후 24시간 이내로 입력하세요.');t.estimatedEndAt=c.estimatedEndAt;t.estimateAt=at;t.estimateBy=actor;return true;
 }
 if(c.type==='APPEND_FLOW_NOTE'){const b=s.beds.find(b=>b.id===c.bedId&&b.visitId===c.visitId),v=s.visits.find(v=>v.id===c.visitId&&!v.dischargedAt);fail(b&&v,'환자가 변경되었습니다. 다시 요청하세요.');fail(typeof c.note==='string'&&c.note.trim()&&c.note.length<=300&&!/[\x00-\x08\x0b-\x1f]/.test(c.note),'메모는 1~300자로 입력하세요.');const note=[b.note,c.note.trim()].filter(Boolean).join('\n');fail(note.length<=500,'기존 메모를 포함해 500자를 초과합니다. 메모를 정리하세요.');b.note=v.note=note;return true;}
 return null;
}
function estimate(s,b,at){
 const clean=settings(s).cleaningMinutes*M;
 if(!b.visitId){if((b.readiness||'ready')==='ready')return {kind:'ready',at,minutes:0};if(b.readiness==='cleaning'&&Number.isFinite(b.readinessAt)&&b.readinessAt+clean>at)return {kind:'estimated',at:b.readinessAt+clean,minutes:Math.ceil((b.readinessAt+clean-at)/M)};return {kind:'unknown',at:null,reason:b.readiness==='maintenance'?'점검 중':'정리 완료 확인 필요'};}
 const rows=s.sessions.filter(t=>t.visitId===b.visitId&&!['removed','cancelled'].includes(t.status));if(!rows.length)return {kind:'unknown',at:null,reason:'치료 계획 확인 필요'};
 let end=at,hasPending=false;
 for(const t of rows){if(['completed','stopped'].includes(t.status))continue;hasPending=true;
 if(t.trackingMode==='check'){if(!Number.isFinite(t.estimatedEndAt)||t.estimatedEndAt<=at)return {kind:'unknown',at:null,reason:t.estimatedEndAt?'예상 종료 지남 · 확인 필요':'체크 치료 예상 종료 미입력'};end=Math.max(end,t.estimatedEndAt);}
 else if(t.status==='running'&&t.deadlineAt>at)end=Math.max(end,t.deadlineAt);else return {kind:'unknown',at:null,reason:'미시작·일시정지·종료 확인 필요'};
 }
 if(!hasPending)return {kind:'unknown',at:null,reason:'치료 종료 · 퇴실 확인 필요'};
 return {kind:'estimated',at:end+clean,minutes:Math.ceil((end+clean-at)/M)};
}
// Estimates patient treatment finish, separate from bed cleaning and discharge.
function treatmentFinish(rows,at){
 const active=rows.filter(t=>!['removed','cancelled'].includes(t.status));
 if(!active.length)return {kind:'unknown',at:null,reason:'치료 계획 확인 필요'};
 const running=active.filter(t=>t.status==='running');
 const manual=active.filter(t=>t.status==='ready'&&t.trackingMode==='check'&&Number.isFinite(t.estimatedEndAt)&&t.estimatedEndAt>0);
 const waiting=active.filter(t=>t.status==='ready'&&!manual.includes(t));
 const paused=active.filter(t=>t.status==='paused');
 const duration=t=>Number(t.plannedSec)>0?t.plannedSec*1000:null;
 const checkAt=t=>t.actualCheck&&t.actualCheck.forCheckAt===t.manualCompletedAt?t.actualCheck.at:t.manualCompletedAt;
 const last=Math.max(0,...active.filter(t=>['completed','stopped'].includes(t.status)).map(t=>Number(checkAt(t)||t.endedAt)||0));
 if(!running.length&&!manual.length&&!waiting.length&&!paused.length)return {kind:'complete',at:last||null,reason:'치료 종료 · 퇴실 확인'};
 const scheduled=waiting.reduce((sum,t)=>sum+(duration(t)||0),0);
 const remaining=scheduled+paused.reduce((sum,t)=>sum+(Number(t.remainingMs)||0),0);
 if(paused.length)return {kind:'paused',at:null,remainingMs:remaining,reason:'일시정지 · 재개 시 갱신'};
 if(waiting.some(t=>duration(t)===null))return {kind:'unknown',at:null,reason:'남은 치료 시간 미설정'};
 if(running.some(t=>!Number.isFinite(t.deadlineAt)||t.deadlineAt<=at))return {kind:'unknown',at:null,reason:'타이머 종료 상태 확인 필요'};
 if(manual.some(t=>t.estimatedEndAt<=at))return {kind:'overdue',at:Math.min(...manual.map(t=>t.estimatedEndAt)),reason:'입력한 종료 예정 시각 경과 · 실제 상태 확인'};
 const activeAnchor=Math.max(0,...running.map(t=>t.deadlineAt),...manual.map(t=>t.estimatedEndAt));
 const anchor=activeAnchor||last;
 if(!anchor)return {kind:'planned',at:null,remainingMs:remaining,reason:'치료 시작 전'};
 const finish=anchor+scheduled;
 return finish>at?{kind:'estimated',at:finish,remainingMs:finish-at}:{kind:'overdue',at:finish,reason:'예정시간 경과 · 실제 상태 확인'};
}
function availability(s,at){const beds=s.beds.map(b=>({bedId:b.id,...estimate(s,b,at)})),slots=beds.filter(x=>x.at!==null).sort((a,b)=>a.at-b.at),waiting=s.queue.filter(q=>q.status==='waiting'&&!q.away).sort((a,b)=>a.createdAt-b.createdAt);return {beds,waiting:waiting.map((q,i)=>({queueId:q.id,slot:slots[i]||null})),unknown:beds.filter(x=>x.at===null).length};}
function extraTasks(s,at){const out=[];for(const row of (s.deskCallStatuses||[]).filter(x=>x.status==='pending'&&at-x.at<86400000))out.push({id:'desk:'+row.id,kind:'call',title:'맞춤 호출 응답 필요',at:row.at,priority:0,staffId:null});for(const q of s.queue.filter(q=>q.status==='waiting'&&!q.away)){if(q.lastCalledAt&&(!q.callResponse||q.callResponse.calledAt!==q.lastCalledAt))out.push({id:'call:'+q.id,kind:'call',title:'호출 수신·처리 응답 필요',queueId:q.id,name:q.name,at:q.lastCalledAt,priority:0,staffId:null});if(at-q.createdAt>=(s.settings.waitWarningMinutes||20)*M)out.push({id:'wait:'+q.id,kind:'wait',title:'장시간 대기 · 배정 확인',queueId:q.id,name:q.name,at:q.createdAt,priority:1,staffId:null});}
 for(const b of s.beds.filter(b=>b.visitId)){const overdue=s.sessions.filter(t=>t.visitId===b.visitId&&t.trackingMode==='check'&&t.status==='ready'&&t.estimatedEndAt&&t.estimatedEndAt<=at);if(overdue.length)out.push({id:'estimate:'+b.id,kind:'estimate',title:'체크 치료 예상 종료 지남 · 실제 상태 확인',bedId:b.id,bedNumber:b.number,at:Math.min(...overdue.map(t=>t.estimatedEndAt)),staffId:b.staffId||null,priority:1});}return out;}
function metrics(s,at,days=7){const start=at-days*86400000,groups=new Map(),bucket=t=>{const d=new Date(t+9*3600000),k=d.toISOString().slice(0,10)+' '+String(d.getUTCHours()).padStart(2,'0')+'시';if(!groups.has(k))groups.set(k,{period:k,arrivals:0,admitted:0,waitingNow:0,waitMinutes:[],stayMinutes:[]});return groups.get(k);};
 for(const q of s.queue){if(q.createdAt<start||q.createdAt>at)continue;const g=bucket(q.createdAt);g.arrivals++;if(q.status==='waiting')g.waitingNow++;if(q.status==='admitted'&&q.admittedAt>=q.createdAt){g.admitted++;g.waitMinutes.push((q.admittedAt-q.createdAt)/M);}}
 for(const v of s.visits){if(v.admittedAt<start||v.admittedAt>at||!v.dischargedAt)continue;bucket(v.admittedAt).stayMinutes.push((v.dischargedAt-v.admittedAt)/M);}
 const avg=a=>a.length?Math.round(a.reduce((a,b)=>a+b,0)/a.length*10)/10:null;
 return {days,from:start,to:at,bedCount:s.beds.length,rows:[...groups.values()].sort((a,b)=>a.period.localeCompare(b.period)).map(g=>({period:g.period,arrivals:g.arrivals,admitted:g.admitted,waitingNow:g.waitingNow,meanWait:avg(g.waitMinutes),maxWait:g.waitMinutes.length?Math.round(Math.max(...g.waitMinutes)*10)/10:null,completedVisits:g.stayMinutes.length,meanStay:avg(g.stayMinutes)})),limitations:'최근 기간의 등록·입실·퇴실 기록 기준. 미입실·취소는 평균 대기에서 제외. 미퇴실은 체류 평균에서 제외. 대기 원인·장비 수·정리 소요 이력은 추정하지 않음.'};}
function validate(s){for(const row of s.deskCallStatuses||[])if(row.callName!==undefined)fail(typeof row.callName==='string'&&row.callName.length<=50,'호출 환자명 오류');for(const row of s.deskCallStatuses||[])if(row.callText!==undefined)fail(typeof row.callText==='string'&&row.callText.length<=160,'호출 문구 오류');if(s.settings.aiBeta?.translation!==undefined)fail(typeof s.settings.aiBeta.translation==='boolean','번역 설정 오류');for(const r of [...(s.deskCallStatuses||[]),...s.queue.map(q=>q.callResponse).filter(Boolean)]){if(r.readyAt!==undefined)fail(r.readyAt===null||Number.isSafeInteger(r.readyAt)&&r.status==='hold','응답 예상 시각 오류');if(r.preferredBedId!==undefined)fail(r.preferredBedId===null||typeof r.preferredBedId==='string'&&r.preferredBedId.length<=128,'응답 베드 오류');}if(s.deskCallStatuses!==undefined)fail(Array.isArray(s.deskCallStatuses)&&s.deskCallStatuses.length<=100&&s.deskCallStatuses.every(x=>x&&typeof x.id==='string'&&x.id.length<=128&&Number.isFinite(x.at)&&typeof x.actor==='string'&&['therapy','frontdesk','manual','radiology'].includes(x.targetStation)&&Object.hasOwn(CALL_LABELS,x.status)&&(x.status==='pending'||Number.isFinite(x.responseAt)&&typeof x.responseBy==='string')),'맞춤 호출 응답 기록 오류');if(s.settings.flow)fail(Number.isInteger(s.settings.flow.cleaningMinutes)&&s.settings.flow.cleaningMinutes>=0&&s.settings.flow.cleaningMinutes<=30,'정리 시간 설정 오류');if(s.settings.aiBeta)fail(['input','search','analysis'].every(k=>typeof s.settings.aiBeta[k]==='boolean'),'AI 설정 오류');for(const t of s.sessions)if(t.estimatedEndAt!==undefined)fail((t.estimatedEndAt===null||Number.isSafeInteger(t.estimatedEndAt)&&t.estimatedEndAt>0)&&Number.isFinite(t.estimateAt)&&typeof t.estimateBy==='string','예상 종료 기록 오류');for(const q of s.queue)if(q.callResponse)fail(['acknowledged','hold','ready','waiting_ready'].includes(q.callResponse.status)&&Number.isFinite(q.callResponse.calledAt)&&Number.isFinite(q.callResponse.at)&&typeof q.callResponse.actor==='string','호출 응답 기록 오류');}
const api={CALL_LABELS,settings,callLabel,responseLabel,respond,apply,estimate,treatmentFinish,availability,extraTasks,metrics,validate};if(typeof module==='object'&&module.exports)module.exports=api;root.PTFlow=api;
})(typeof globalThis!=='undefined'?globalThis:this);
