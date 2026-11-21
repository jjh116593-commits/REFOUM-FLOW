'use strict';
window.PTRoomWorkspace=(()=>{
 const $=id=>document.getElementById(id);
 let latest,returnFocus;
 const dialog=document.createElement('dialog');
 dialog.className='room-workspace-dialog';
 document.body.append(dialog);
 function open(label,...children){
  dialog.setAttribute('aria-label',label);dialog.replaceChildren(...children);
  if(!dialog.open){returnFocus=document.activeElement;dialog.showModal();}
 }
 function element(tag,text){const node=document.createElement(tag);node.textContent=text;return node;}
 function button(label,action){const node=element('button',label);node.type='button';node.onclick=action;return node;}
 dialog.addEventListener('cancel',event=>{if(dialog.classList.contains('room-away'))event.preventDefault();});
 dialog.addEventListener('close',()=>{
  dialog.classList.remove('room-away');
  if(returnFocus?.isConnected)returnFocus.focus();
  returnFocus=null;
 });
 function isAway(){return dialog.open&&dialog.classList.contains('room-away');}
 if($('roomAwayLogo'))$('roomAwayLogo').onclick=()=>open('자리비움 확인',element('h2','자리비움을 시작할까요?'),
  element('p','이 화면에서 환자 정보를 가립니다. 복귀하면 현재 화면으로 돌아옵니다.'),
  button('자리비움 시작',()=>{
   dialog.classList.add('room-away');
   window.speechSynthesis?.cancel();
   open('자리비움',element('h2','자리비움'),button('복귀 · 자리비움 해제',()=>dialog.close()));
   dialog.querySelector('button').focus();
  }),button('취소',()=>dialog.close()));
 function guide(){
  const data=latest?.staffGuide;if(!data)return;
  const label=element('h2','일일 근무 안내'),items=element('div','');
  const key='refoum-daily-checklist:'+data.account+':'+data.day+':'+data.at;
  let checked=[];
  try{const saved=JSON.parse(localStorage.getItem(key)||'[]');if(Array.isArray(saved))checked=saved;}catch{}
  for(const [i,line] of data.text.split(/\r?\n/).map(s=>s.trim()).filter(Boolean).entries()){
   const row=element('label',''),box=document.createElement('input');
   row.className='work-daily-item';box.type='checkbox';box.checked=checked.includes(i);
   row.append(box,element('span',line));items.append(row);
  }
  if(!items.children.length)items.append(element('p','등록된 체크리스트 항목이 없습니다.'));
  const status=element('p','');
  status.setAttribute('role','status');
  items.onchange=()=>{
   try{localStorage.setItem(key,JSON.stringify([...items.querySelectorAll('input')].flatMap((b,i)=>b.checked?[i]:[])));status.textContent='';}
   catch{status.textContent='이 기기에 체크 상태를 저장하지 못했습니다.';}
  };
  open('일일 근무 안내',label,element('p','체크 상태는 이 기기의 현재 계정에서 오늘만 표시됩니다.'),items,status);
  if(data.canEdit)dialog.append(button('체크리스트 편집',()=>{
   const field=element('textarea',data.text),instructions=element('p','한 줄에 한 항목씩 입력하세요.');
   field.value=data.text;field.rows=8;field.maxLength=4000;field.setAttribute('aria-label','체크리스트 항목');
   const save=button('저장',async()=>{
    save.disabled=true;status.textContent='';
    try{
     await latest.api('/api/command',{revision:data.revision,requestId:crypto.randomUUID(),command:{type:'SET_DAILY_STAFF_RULES',expectedRevision:data.revision,content:field.value}});
     dialog.close();await latest.refresh();
    }catch(error){status.textContent=error.status===409?'다른 화면에서 수정했습니다. 닫고 최신 안내를 다시 열어주세요.':error.message;save.disabled=false;}
   });
   open('일일 근무 안내 편집',element('h2','일일 근무 안내 편집'),instructions,field,save,button('취소',guide),status);
  }));
  dialog.append(button('닫기',()=>dialog.close()));
 }
 if($('roomStaffGuide'))$('roomStaffGuide').onclick=guide;
 function update(staffGuide,api,refresh){
  latest={staffGuide,api,refresh};$('roomStaffGuide').hidden=!staffGuide;$('roomAwayLogo').disabled=!staffGuide;
 }
 function support(container,error){
  if(!container||error?.status&&error.status<500)return;
  const b=button('지원 정보 복사',async()=>{
   const code=Number.isSafeInteger(error?.status)?'HTTP '+error.status:'CONNECTION_ERROR';
   try{await navigator.clipboard.writeText('RE:FOUM Flow 1.9.132 / Fix30\nUTC '+new Date().toISOString()+'\n'+code);b.textContent='지원 정보 복사됨';}
   catch{b.textContent='복사 실패 · 다시 시도';}
  });
  container.append(document.createTextNode(' '),b);
 }
 function finish(b,serverNow,stale){
  const row=element('p',''),f=b.finish;
  row.className='bed-finish';
  const simple=localStorage.getItem('refoum-finish-simple')==='yes';
  const remaining=f?.kind==='estimated'&&f.at>serverNow?Math.ceil((f.at-serverNow)/60000):0;
  const value=stale?'연결 지연 · 마지막 상태 확인 필요':b.away?'자리 비움 · 복귀 확인 필요':remaining?
   (simple?'':new Date(f.at).toLocaleTimeString('ko-KR',{hour:'2-digit',minute:'2-digit',hour12:false,timeZone:'Asia/Seoul'})+' · ')+'약 '+remaining+'분 남음':
   f?.kind==='estimated'||f?.kind==='overdue'?'예정시간 경과 · 실제 상태 확인':
   f?.kind==='planned'?'미시작 · 설정 '+Math.ceil(f.remainingMs/60000)+'분':f?.reason||'종료 예정 확인 필요';
  if(!simple)row.append(element('span','치료 종료 예정'));row.append(element('strong',value));return row;
 }
 return {update,isAway,support,finish};
})();
