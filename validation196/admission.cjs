'use strict';
module.exports=({patch,admit,local})=>{
 const edit=(a,b)=>patch(admit,a,b);
 patch('server/admission186.cjs','rows.push(item);',`if(item.calledAt)item.signalKey196=createHash('sha256').update(JSON.stringify([item.queueId,item.calledAt])).digest('hex').slice(0,32);
   rows.push(item);`);
 edit("const limits=()=>store('rf186:delay')==='long'?[30000,60000,120000,300000]:[15000,30000,60000,180000];",local('reminders.js'));
 edit(" if(r.status==='sent'&&r.claim&&online()){",` if(r.status==='sent'&&r.confirmedAt)return age>=late?'직원 확인 · 답신 대기':'직원 확인';
 if(r.status==='sent'&&r.claim&&online()){`);
 edit("age>=3000?'수신 확인 필요'","age>=3000?'전달 확인 지연'");
 edit("if(!connected()||!online()&&desk())modal.append",`modal.append(node('small',!connected()?'내 연결 복구 중':snapshot?.online?'안내데스크 연결 · 수신 세션 '+(snapshot.deskSessions||1)+'개':'안내데스크 연결 끊김'));
 if(!connected()||!online()&&desk())modal.append`);
 edit("  modal.append(line);",`  const times=[];
  if(r.receivedAt)times.push('기기 전달 '+Math.max(0,r.receivedAt-r.calledAt)+'ms');
  if(r.confirmedAt)times.push('직원 확인 '+when(r.confirmedAt));
  if(['moving','away'].includes(r.status))times.push('답신 완료 '+when(r.changedAt));
  if(times.length)line.append(node('small',times.join(' · ')));
  modal.append(line);`);
 edit(" modal.append(prefs);",` const key='rf196:remind',current=store(key);
 const select196=node('select');
 select196.setAttribute('aria-label','미확인 재알림');
 const title=node('label','미확인 재알림 ');
 for(const val of reminders196){
  const o=node('option',val==='off'?'끄기':val==='auto'?'기본':val+'초');
  o.value=val;select196.append(o);
 }
 select196.value=reminders196.includes(current)?current:'auto';
 select196.onchange=()=>{
  store(key,select196.value);tick(true);
  modal.querySelector('[aria-label="미확인 재알림"]')?.focus({preventScroll:true});
 };
 title.append(select196);prefs.append(title);
 modal.append(prefs);`);
 edit("r.playedAt,r.claim","r.playedAt,r.confirmedAt,r.claim");
 edit("   if(warn)box.append",`   if(r.confirmedAt)box.append(node('small','직원 확인 · '+when(r.confirmedAt)));
   if(warn&&!r.confirmedAt)box.append`);
 edit("    const voice=node",`    if(!r.confirmedAt&&cfg.view)box.append(button('직원 확인',()=>sendRow(r,'confirm'),'r187claim'));
    const voice=node`);
 edit("function alertStaff(id,text){",`function alertStaff(id,text,row){
 if(notified.has(id))return;
 if(!row)return ring196(id,text);
 const c=cfg,scope=cfg.stream;
 const key=row.signalKey196&&'rf196:alert:'+row.signalKey196+(id.startsWith('remind')?':r':':c');
 const play=()=>{
  if(!cfg||cfg!==c||scope!==cfg.stream||!online())return;
  const current=find(row.queueId);
  if(!current||current.status!=='sent'||current.calledAt!==row.calledAt||current.confirmedAt)return;
  if(!key)return ring196(id,text);
  const ledger='rf196:recent:'+cfg.station;
  let entries=[];
  try{entries=JSON.parse(store(ledger)||'[]').filter(e=>typeof e?.k==='string'&&e.t>Date.now()-600000&&e.t<=Date.now()&&e.v>=(cfg.restoreRevision||0))}catch{}
  if(entries.some(e=>e.k===key)){remember196(id);return}
  if(notified.has(id))return;
  ring196(id,text);
  if(played189.has(id)||doc.hidden&&window.Notification?.permission==='granted'){
   entries.push({k:key,t:Date.now(),v:snapshot.revision});
   store(ledger,JSON.stringify(entries.slice(-300)));
  }
 };
 if(key&&window.navigator?.locks?.request){
  window.navigator.locks.request('rf196:audible:'+cfg.station,play).catch(()=>{if(!notified.has(id))play()});
 }else play();
}
function ring196(id,text){`);
 edit(" if(notified.has(id))return;notified.add(id);\n if(notified.size>300)notified.delete(notified.values().next().value);"," if(notified.has(id))return;remember196(id);");
 edit("   if(incoming){\n    played189.add(id);","   if(!incoming&&id.startsWith('remind')){played189.add(id);if(played189.size>300)played189.delete(played189.values().next().value)}\n   if(incoming){\n    played189.add(id);");
 edit("notified.add('open'+id)","remember196('open'+id)");
 edit("if(again&&elapsed-at(r)<600000", "if(!r.confirmedAt&&again&&elapsed-at(r)<600000");
 edit("if(online()&&elapsed-at(r)<600000)alertStaff", "if(!r.confirmedAt&&online()&&elapsed-at(r)<600000)alertStaff");
 edit("'물리치료실에서 입실을 요청했습니다.');","'물리치료실에서 입실을 요청했습니다.',r);");
 edit("}else if(late&&!notified.has('late'+id)){","}else if(!r.confirmedAt&&late&&!notified.has('late'+id)){");
 edit("snapshot.multipleDesks===s.multipleDesks;","snapshot.multipleDesks===s.multipleDesks&&snapshot.deskSessions===s.deskSessions;");
 edit(" stream.ready=true;clearTimeout(stream.retry);",` stream.ready=true;clearTimeout(stream.retry);
 if(first)window.RFRecovery188?.connection196?.(true,'admission');`);
 edit("if(c===cfg){disconnect(c);tick(true)}","if(c===cfg){disconnect(c);window.RFRecovery188?.connection196?.(false,'admission');tick(true)}");
 edit("doc.addEventListener('visibilitychange',()=>{if(!doc.hidden&&cfg)tick()});",`function refresh196(){
  if(!cfg||doc.hidden)return;
  if(cfg.source.readyState===1)void sync();
  tick();
 }
 doc.addEventListener('visibilitychange',refresh196);
 window.addEventListener('online',refresh196);`);
 edit('    if(stream!==cfg?.stream||stream.ready)return;\n   await sync();retry(i+1);'.trimStart(),`if(stream!==cfg?.stream||stream.ready)return;
   window.RFRecovery188?.connection196?.(false,'admission');
   await sync();retry(i+1);`);
 edit("function stop(){","function stop(){\n if(cfg)window.RFRecovery188?.connection196?.(true,'admission',false);");
 edit("if(action==='call'&&!online())throw Error('안내데스크 수신 PC가 연결되지 않았습니다.');","if(action==='call'&&!online())throw Error('전달 실패 · 안내데스크 수신 PC가 연결되지 않았습니다.');");
 edit("  throw err;\n }finally{active.delete(queueId)}",`  if(action==='call'&&err.status>=400&&err.status<500&&err.status!==408)err.message='전달 실패 · '+err.message;
  throw err;
 }finally{active.delete(queueId)}`);
};
