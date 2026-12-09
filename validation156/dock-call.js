let dockCallScope='',dockCallForm=null;
function dockCallAllowed(){
 return !IS_TRAINING&&config.mode==='local-secure'&&config.fix67QuickWork&&
   userCan('view')&&userCan('call')&&!workPrefs.privacy&&!maintenanceStatus.active&&!versionMismatch;
}
function syncDockCall(access){
 const scope=[sessionEpoch,currentUser?.id,callWorkplace(),queueCallStation].join('|');
 if(!dockCallAllowed()||scope!==dockCallScope){
  dockCallForm?.remove();dockCallForm=null;dockCallScope=scope;
 }
 if(!dockCallAllowed())return;
 if(!dockCallForm){
  const form=document.createElement('form');dockCallForm=form;form.id='flowDockCall';form.autocomplete='off';
  form.setAttribute('aria-label','하단 환자 호출');
  form.innerHTML='<label><input aria-label="호출할 환자 이름" maxlength="40" placeholder="환자 이름" required><button type="submit" class="btn primary small">호출</button></label><output role="status" aria-live="polite"></output>';
  document.body.append(form);
  const input=form.querySelector('input'),send=form.querySelector('button'),status=form.querySelector('output');
  let sending=false,pending=null,composing=false;
  const current=()=>form===dockCallForm&&dockCallAllowed()&&scope===[sessionEpoch,currentUser?.id,callWorkplace(),queueCallStation].join('|');
  const update=()=>{send.disabled=sending||!input.value.trim();input.readOnly=sending;};
  input.addEventListener('input',()=>{status.textContent='';update();});
  input.addEventListener('compositionstart',()=>{composing=true;});input.addEventListener('compositionend',()=>{composing=false;});
  input.addEventListener('keydown',e=>{if(e.key==='Enter'&&(e.isComposing||composing||e.keyCode===229||e.repeat))e.preventDefault();});
  form.addEventListener('submit',async e=>{
   e.preventDefault();e.stopPropagation();const query=input.value.trim().normalize('NFC');
   if(!query||sending||composing||!current())return;
   if(pending&&pending.query!==query){status.textContent='이전 이름으로 호출 결과를 먼저 확인하세요.';return;}
   sending=true;update();delete status.dataset.receipt;status.textContent='환자 확인 중…';
   try{
    if(!pending){
     const helpers=await import('/fix67/transport.js');
     if(!current())return;
     const result=await api('/api/desk/patient-match',{method:'POST',body:JSON.stringify({name:query,chat:true,quick:true})});
     if(!current())return;
     const name=result.resolvedName||query,rows=helpers.exactMatches(result,name);
     let row=rows.length===1&&rows[0].chart?rows[0]:null;
     if(!row){
      const chart=await helpers.chooseCallChart(name,rows);
      if(!current())return;
      if(!chart){status.textContent='호출을 취소했습니다.';return;}
      row=rows.find(r=>r.chart===chart)||{name,chart,unresolved:true};
     }
     const preset=quickCallDefaults(callWorkplace());
     pending={query,body:{...helpers.callBody(row,preset,queueCallStation,requestNonce()),fix67Quick:true}};
    }
    status.textContent='호출 중…';
    const result=await api('/api/desk/chat-call',{method:'POST',body:JSON.stringify(pending.body)});
    if(!current())return;
    if(!result.ok)throw Error('전송 결과를 확인해 주세요.');
    pending=null;input.value='';status.dataset.receipt='true';status.textContent=result.replayed?'이미 처리된 호출입니다.':result.delivered?'호출을 보냈습니다.':'호출을 저장했습니다. 수신 PC 연결을 확인하세요.';
   }catch(error){
    if(!current())return;
    if(error.status>=400&&error.status<500&&![408,429].includes(error.status))pending=null;
    status.textContent=pending?'전송 결과 미확인 · 같은 이름으로 재시도하세요.':error.message;
   }finally{sending=false;update();if(current())r91Fit();}
  });update();
 }
 dockCallForm.hidden=access.hidden;
}
