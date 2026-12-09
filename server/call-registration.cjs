'use strict';
const {createHash}=require('node:crypto');
const norm=x=>String(x||'').normalize('NFC').trim();
const fail=message=>Object.assign(Error(message),{status:409});
function matches(state,name){name=norm(name);const patients=state.patients.filter(p=>norm(p.name)===name).map(p=>({id:p.id,chart:p.chart}));const charts=new Set(patients.map(p=>p.chart));return {matches:patients,queueMatches:(state.queue||[]).filter(q=>q.status==='waiting'&&norm(q.name)===name&&!charts.has(q.chart)).map(q=>({id:q.id,chart:q.chart||''}))};}
function fingerprint(b){return createHash('sha256').update(JSON.stringify([norm(b.name),b.identityStatus||'unresolved',b.patientId||null,b.chart||null,b.queueId||null,b.queueChart||'',b.targetStation,b.template||null,b.sourceMode||null,b.callKind||'patient',b.differentPatientIds||[],b.differentQueueIds||[],...(b.matchedOnly===true?['matched-only']:[]),...(b.fix67Quick===true?['quick-auto-queue']:[])])).digest('hex');}
function replay(state,b,user,at){if(!/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i.test(b.requestId||''))throw fail('호출 요청을 새로 열어 다시 시도하세요.');const old=(state.callRegistrationReceipts||[]).find(r=>r.id===b.requestId);if(!old)return null;if(old.actor!==user.id||old.fingerprint!==fingerprint(b))throw fail('같은 요청의 환자 정보가 변경되었습니다. 다시 확인하세요.');return {...old.result,replayed:true};}
function remember(next,b,user,result,at){next.callRegistrationReceipts=[...(next.callRegistrationReceipts||[]).filter(r=>at-r.at<86400000),{id:b.requestId,actor:user.id,at,fingerprint:fingerprint(b),result}].slice(-2000);return next;}
function prepare(state,b,user,at,C){
 const name=norm(b.name);if(b.fix67Quick===true&&b.identityStatus==='unresolved'&&/^\d+$/.test(name.normalize('NFKC')))throw fail('차트번호 대신 환자 이름을 입력하세요.');if(b.matchedOnly===true&&b.fix67Quick!==true&&!b.queueId&&b.identityStatus!=='confirmed')throw fail('기존 환자를 확인한 뒤 호출하세요.');
 if(!name||name.length>40||!/^[\p{L}\p{N} .·'-]+$/u.test(name)||!/[\p{L}\p{N}]/u.test(name))throw fail('환자 이름을 확인하세요.');
 if(b.queueId){const q=(state.queue||[]).find(q=>q.id===b.queueId);if(!q||norm(q.name)!==name||(q.chart||'')!==(b.queueChart||''))throw fail('대기 환자 정보가 변경되었습니다. 다시 확인하세요.');if(q.status==='waiting')return {state,registration:{status:'waiting',queueId:q.id}};const bed=state.beds.find(b=>q.visitId&&b.visitId===q.visitId);if(bed)return {state,registration:{status:'bed',bedId:bed.id,visitId:bed.visitId}};throw fail('선택한 환자의 대기 상태가 변경되었습니다. 다시 확인하세요.');}
 const p=b.identityStatus==='confirmed'?state.patients.find(p=>p.id===b.patientId&&p.chart===b.chart&&norm(p.name)===name):null;
 if(b.identityStatus==='confirmed'&&!p)throw fail('환자 정보가 변경되었습니다. 차트번호를 다시 확인하세요.');
 if(p){const bed=state.beds.find(b=>b.visitId&&(b.patientId===p.id||state.visits.some(v=>v.id===b.visitId&&v.patientId===p.id)));if(bed)return {state,registration:{status:'bed',bedId:bed.id,visitId:bed.visitId}};const q=(state.queue||[]).find(q=>q.status==='waiting'&&q.chart===p.chart&&norm(q.name)===name);if(q)return {state,registration:{status:'waiting',queueId:q.id}};}
 else {if(b.fix67Quick===true&&b.identityStatus==='unresolved'){const waiting=(state.queue||[]).filter(q=>q.status==='waiting'&&!q.chart&&q.identityStatus==='unresolved'&&norm(q.name)===name);if(waiting.length===1&&!matches(state,name).matches.length)return {state,registration:{status:'waiting',queueId:waiting[0].id}};}if(b.identityStatus!=='unresolved')throw fail('환자 구분을 먼저 확인하세요.');const m=matches(state,name);if(m.matches.some(p=>!(b.differentPatientIds||[]).includes(p.id))||m.queueMatches.some(q=>!(b.differentQueueIds||[]).includes(q.id)))throw fail('같은 이름의 환자가 있습니다. 차트번호 또는 기존 대기를 다시 확인하세요.');}
 // Dedicated quick work retains patient-call auto-registration; chat-only calls remain lookup-only.
 if(b.matchedOnly===true&&b.fix67Quick!==true)return {state,registration:null};
 const next=C.reduce(state,{type:'QUEUE_QUICK_ADD',name,identityStatus:p?'confirmed':'unresolved',patientId:p?.id,chart:p?.chart,requestId:b.requestId,fingerprint:fingerprint(b),sourceMode:['frontdesk','therapy','manual'].includes(b.sourceMode)?b.sourceMode:'staff',actorName:user.username||user.id},at,user.id);
 return {state:next,registration:{status:'registered',queueId:next.queue.at(-1).id}};
}
module.exports={matches,prepare,replay,remember};

// Numeric input is an identifier, never a patient name fallback.
function chartIdentity(state,input,allowAlphaNumeric=false){
 const query=String(input??'').normalize('NFKC').trim();
 const numeric=/^\d+$/.test(query);
 if(!numeric&&(!allowAlphaNumeric||!/[0-9]/.test(query)))return null;
 const rows=(state.patients||[]).filter(p=>String(p.chart??'').normalize('NFKC').trim()===query);
 if(!rows.length&&!numeric)return null;
 if(!rows.length)throw Object.assign(Error('일치하는 차트번호가 없습니다. 번호의 오타를 확인한 뒤, 환자 이름을 입력해 다시 조회하세요. 호출하지 않았습니다.'),{status:404});
 if(rows.length!==1)throw Object.assign(Error('같은 차트번호가 여러 환자에게 등록되어 있습니다. 환자 이름과 차트번호를 확인하세요. 호출하지 않았습니다.'),{status:409});
 const p=rows[0];return {resolvedName:p.name,matches:[{id:p.id,chart:p.chart}],queueMatches:[]};
}
module.exports.chartIdentity=chartIdentity;
