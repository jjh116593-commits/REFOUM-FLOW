'use strict';

const NEXT = require('../src/work-next.js');
const {has} = require('./permissions.cjs');
const {snapshot} = require('./signal-team.cjs');
const stations = ['therapy','frontdesk','manual','radiology'];
const fail = (status, message) => Object.assign(new Error(message), {status});

function routes(user) {
  if (!has(user, 'view') || !has(user, 'call')) throw fail(403, '환자 조회 및 호출 권한이 필요합니다.');
  // Fix67 uses department routes and authenticates the employee separately.
  return {sources: user.role === 'radiology' ? ['radiology'] : stations, targets: stations};
}

function validateRoute(user, call) {
  const allowed = routes(user);
  if (!allowed.sources.includes(call.sourceMode) || !allowed.targets.includes(call.targetStation)) {
    throw fail(403, '이 발신자 또는 수신 대상을 사용할 수 없습니다.');
  }
  if(call.sourceMode===call.targetStation)throw fail(400,'발신 구역과 다른 수신 구역을 선택하세요.');
}

// Reuse the domain undo ledger. Its head is bound to the actor and
// includes the prior queue, bed, appointment and pristine treatment rows.
function lastAssignment(state,user,at) {
  const {ok,record}=NEXT.undoStatus(state,user.id,at);
  if(!ok||record.type!=='ADMIT')return null;
  const bed=record.deltas.find(d=>d.key==='beds'&&!d.before?.visitId&&d.after?.visitId);
  if(!bed||!record.deltas.some(d=>d.key==='queue'&&d.before?.status==='waiting'&&d.after?.visitId===bed.after.visitId))return null;
  return {id:record.id,bedId:bed.id,visitId:bed.after.visitId};
}

function board(state, user, at) {
  const {beds, queues} = snapshot(state, at);
  const editable = has(user, 'edit');
  for (const row of queues) {
    const saved = state.queue.find(q => q.id === row.id);
    if(saved&&row.status==='waiting'&&has(user,'view')&&has(user,'call')){
      row.body=saved.body||'';
      row.waited191=require('../src/core.js').waited191(saved,at);
      if(saved.away)row.frozen191=true;
      row.waitReason=saved.waitReason||'';
      row.registrar=saved.createdByName||saved.createdBy||'';
      row.origin=({frontdesk:'안내데스크',therapy:'물리치료실',manual:'도수치료실',automatic:'자동 등록',staff:'직원 등록'})[saved.sourceMode]||'직원 등록';
      row.noteEditable=editable;
    }
    row.cancellable = (editable || (user.id && saved?.createdBy===user.id && has(user,'view') && has(user,'call'))) && row.status === 'waiting' && !!saved;
    row.assignable = editable && row.status === 'waiting' && !!row.chart && !row.away && saved.identityStatus !== 'unresolved';
  }
  const liveIds=new Set(beds.map(b=>b.visitId).filter(Boolean));
  const sources = new Map(state.sessions.filter(t=>liveIds.has(t.visitId)).map(t=>[t.id,t]));
  const undo = editable && lastAssignment(state,user,at);
  for (const bed of beds) {
    for (const item of bed.therapies) {
      const t=sources.get(item.id);
      if(editable&&require('../src/core.js').canUndoStart191(t,user.id,at))item.undoStart191=t.runStartedAt;
      if (item.mode==='check' && t?.manualCompletedAt) {
        item.performedAt=t.manualCompletedAt;
        item.performedBy=t.manualCompletedBy;
      }
    }
    const visit = state.visits.find(v => v.id === bed.visitId);
    bed.free = visit?.isFree === true;
    bed.memo = visit?.note || '';
    const alertIds = bed.visitId ? state.alerts.filter(a => a.visitId === bed.visitId && !a.ackAt).map(a => a.id) : [];
    bed.actions = {
      ...(undo&&undo.bedId===bed.id&&undo.visitId===bed.visitId?{undoAssignId:undo.id}:{}),
      assign: editable && !bed.visitId && bed.readiness === 'ready',
      clean: editable && !bed.visitId && bed.readiness === 'cleaning',
      acknowledge: editable && alertIds.length > 0
    };
  }
  return {revision: state.revision, serverAt: at, waitMinutes:state.settings?.waitWarningMinutes||20, beds, queues};
}

function command(state, user, input, C) {
  if(input.op==='wait-reason'){
    if(!has(user,'edit')||!has(user,'view')||!has(user,'call'))throw fail(403,'편집 권한이 필요합니다.');
    const waiting=state.queue.find(q=>q.id===input.queueId&&q.status==='waiting');
    if(!waiting||typeof input.reason!=='string'||input.reason.length>80)throw fail(400,'사유와 대상자를 확인하세요.');
    return {type:'FIX34_WAIT_REASON',queueId:waiting.id,reason:input.reason.trim(),expectedRevision:state.revision};
  }
  if (input.op === 'cancel-queue') {
    if (input.revision !== state.revision) throw fail(409, '대기 현황이 변경되었습니다. 다시 확인하세요.');
    if (typeof input.queueId !== 'string' || !input.queueId) throw fail(400, '대기 환자를 확인하세요.');
    const queue = state.queue.find(q => q.id === input.queueId && q.status === 'waiting');
    if (!queue) throw fail(409, '이미 입실했거나 취소된 대기입니다.');
    if (!has(user,'edit') && !(user.id && queue.createdBy===user.id && has(user,'view') && has(user,'call'))) throw fail(403,'본인이 등록한 대기만 취소할 수 있습니다.');
    const reason = typeof input.reason === 'string' ? input.reason.trim() : '';
    if (!reason || reason.length > 200) throw fail(400, '대기 취소 사유를 200자 이내로 입력하세요.');
    return {type:'QUEUE_CANCEL', queueId:queue.id, reason};
  }
  if (!has(user, 'edit')) throw fail(403, '베드 및 치료 정보 수정 권한이 필요합니다.');
  const bed = state.beds.find(b => b.id === input.bedId);
  if (!bed) throw fail(409, '베드가 변경되었습니다. 다시 선택하세요.');
  const expectedRevision = input.revision;
  if (input.op === 'assign') {
    if (bed.visitId) throw fail(409, '다른 직원이 이미 배정했거나 사용 중인 베드입니다.');
    if ((bed.readiness || 'ready') !== 'ready') throw fail(409, '정리 완료된 베드만 배정할 수 있습니다.');
    const queue = state.queue.find(q => q.id === input.queueId && q.status === 'waiting');
    if (!queue || !queue.chart || queue.away || queue.identityStatus === 'unresolved') {
      throw fail(409, '대기 환자 정보가 변경되었거나 환자 확인이 필요합니다.');
    }
    const therapies = (queue.plannedTherapies || []).map(id => state.therapies.find(t => t.id === id && t.active))
      .filter(Boolean).map(t => ({therapyId:t.id, trackingMode:C.catalogMode(t)}));
    return {type:'ADMIT', expectedRevision, queueId:queue.id, bedId:bed.id, name:queue.name,
      chart:queue.chart, body:queue.body, note:queue.note, therapies};
  }
  if (input.op === 'clean') {
    if (bed.visitId || bed.readiness !== 'cleaning') throw fail(409, '베드 상태가 변경되었습니다.');
    return {type:'SET_BED_READY', bedId:bed.id, readiness:'ready'};
  }
  if (!input.visitId || bed.visitId !== input.visitId) throw fail(409, '이 베드의 환자가 변경되었습니다.');
  if (input.op === 'undo-assign') {
    const undo=lastAssignment(state,user,Date.now());
    if(!undo||undo.bedId!==bed.id||undo.visitId!==bed.visitId||undo.id!==input.undoId){
      throw fail(409,'입실 또는 치료 상태가 변경되어 배정을 취소할 수 없습니다. 최신 현황을 확인하세요.');
    }
    return {type:'UNDO_LAST',undoId:undo.id,expectedRevision};
  }
  if(input.op==='start-selected'){
    if(!Array.isArray(input.selected191)||!input.selected191.length||!has(user,'edit'))throw fail(400,'시작할 치료를 선택하세요.');
    return {type:'START_ALL',bedId:bed.id,visitId:bed.visitId,selected191:input.selected191};
  }
  if (input.op === 'acknowledge') {
    const alertIds = state.alerts.filter(a => a.visitId === bed.visitId && !a.ackAt).map(a => a.id);
    if (!alertIds.length) throw fail(409, '확인할 치료 종료 알림이 없습니다.');
    return {type:'ACK_MANY', alertIds};
  }
  const session = state.sessions.find(t => t.id === input.sessionId && t.visitId === bed.visitId);
  if (!session) throw fail(409, '조작 가능한 치료 타이머가 없습니다.');
  const check = (C?.trackingMode?.(session)||session.trackingMode)==='check';
  const target = {expectedRevision, sessionId:session.id, visitId:bed.visitId, expectedChecks:session.manualChecks?.length||0};
  const reason = typeof input.reason==='string'?input.reason.trim():'';
  if(input.op==='undo-start'){
    if(!reason||reason.length>200||!C.canUndoStart191(session,user.id,Date.now())||input.startedAt!==session.runStartedAt)throw fail(409,'시작한 타이머와 정정 사유를 확인하세요.');
    return {type:'UNDO_START191',bedId:bed.id,visitId:bed.visitId,sessionId:session.id,startedAt:input.startedAt,reason};
  }
  if(['undo-check','stop','end'].includes(input.op)&&(!reason||reason.length>200))throw fail(400,'사유를 200자 이내로 입력하세요.');
  if(input.op==='mode'&&session.status==='ready'&&input.mode===(check?'timer':'check')){
    if(input.mode==='timer'&&!(session.plannedSec>0))throw fail(409,'설정된 치료 시간이 없습니다.');
    return {...target,type:'SET_SESSION_MODE',expectedMode:check?'check':'timer',mode:input.mode};
  }
  if(check){
    if(input.op==='check'&&session.status==='ready')return {...target,type:'MARK_PERFORMED'};
    if(input.op==='undo-check'&&C.checked(session))return {...target,type:'UNDO_PERFORMED',reason};
    throw fail(409,'시행 체크 상태를 다시 확인하세요.');
  }
  if(['stop','end'].includes(input.op)&&['running','paused'].includes(session.status))
    return {...target,type:'STOP',reason:(input.op==='stop'?'중지 · ':'조기 종료 · ')+reason};
  if (input.op === 'start' && ['ready','paused'].includes(session.status)) return {type:'START', sessionId:session.id};
  if (input.op === 'pause' && session.status === 'running') return {type:'PAUSE', sessionId:session.id};
  throw fail(409, '치료 상태가 변경되었습니다. 다시 확인하세요.');
}

function waitingChartIdentity(state, input) {
  const key=input.normalize('NFKC');
  if (!/[0-9]/.test(key)) return null;
  const chartMatches=row=>row.chart&&row.chart.normalize('NFKC').trim()===key;
  const patients=state.patients.filter(chartMatches);
  const waiting=state.queue.filter(q=>q.status==='waiting' && !!q.chart && chartMatches(q));
  if (!waiting.length) return null;
  if (waiting.length!==1 || patients.length>1 ||
      patients.some(p=>p.name.normalize('NFC')!==waiting[0].name.normalize('NFC'))) {
    throw fail(409, '같은 차트번호의 등록 정보가 일치하지 않습니다. 환자를 다시 확인하세요.');
  }
  const q=waiting[0];
  if (q.away||q.identityStatus==='unresolved') throw fail(409,'임시 이탈 또는 확인이 필요한 대기 환자입니다.');
  return {resolvedName:q.name,matches:[],queueMatches:[{id:q.id,chart:q.chart}]};
}

module.exports = {routes, validateRoute, board, command, waitingChartIdentity};
