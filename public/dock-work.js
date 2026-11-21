(function(root){
 'use strict';
 function copyText(row,fields){
  const planned=row.therapies?.map(t=>t.label+(t.plannedSec>0&&t.plannedSec%60===0?' '+t.plannedSec/60+'분':'')).join(' · ')||row.plannedTreatmentLabel;
  return [fields.name&&row.name,fields.bed&&row.label,fields.therapy&&planned].filter(Boolean).join(' / ');
 }
 function actions(kind,row,work,privacy){
  if(!work?.enabled||!row)return [];
  return ['work-sync',...(kind==='bed'?['work-pin-bed']:[]),...(row.workKey?['work-pin','work-track',...(privacy?[]:['work-memo',...(work.copyAllowed?['work-copy']:[]),'work-reminder'])]:[])];
 }
 function merge(board,result,baseline){
  const list=result.kind==='bed'?board.beds:board.quick?.queues;
  if(!list||board.revision>result.revision||board.revision===result.revision&&board.serverAt>result.serverAt||(board.work?.serial||0)>result.workSerial)return false;
  const index=list.findIndex(r=>r.id===result.id);
  if(index<0||(list[index].visitId||'')!==baseline.visit||(list[index].workKey||'')!==baseline.key)return false;
  list[index]={...list[index],...result.row};
  return true;
 }
 function setup({getBoard,getUser,privateMode,api,refresh,paint}){
  const $=id=>document.getElementById(id),dialog=$('dockWorkDialog'),form=$('dockWorkForm'),msg=$('dockWorkFeedback');
  const say=text=>{msg.textContent=text;};
  let epoch=0;
  const button=(text,fn)=>{const b=document.createElement('button');b.type='button';b.textContent=text;b.onclick=fn;return b;};
  function anchor(row,kind){return {kind,id:row.id,visit:row.visitId||'',key:row.workKey||''};}
  function reset(){barSignature='';$('dockWorkFeedback').textContent='';epoch++;if(dialog.open)dialog.close();$('dockWorkReminderBanner').hidden=true;$('dockWorkPins').replaceChildren();$('dockWorkDue').replaceChildren();}
  function annotate(card,row){
   if(row.workTracked){card.classList.add('dock-work-tracked');const mark=document.createElement('span');mark.className='dock-work-track';mark.textContent='◎ 추적';card.append(mark);}
   if(row.workMemo&&!privateMode()){const note=document.createElement('p');note.className='dock-work-memo';note.title=row.workMemo;note.textContent='메모 · '+row.workMemo;card.append(note);}
  }
  let barSignature='';
  function bar(){
   const board=getBoard(),work=board?.work,hide=privateMode();
   $('dockWorkMine').hidden=!work?.enabled;const patients=[...(board?.beds||[]).filter(b=>b.visitId),...(board?.quick?.queues||[])];$('dockWorkMine').textContent=work?.mine?'내 담당 '+patients.filter(r=>r.workMine).length:'전체 환자 '+patients.length;$('dockWorkMine').setAttribute('aria-pressed',String(!!work?.mine));
   const signature=JSON.stringify([work?.pins,work?.due,hide,getUser()]);
   if(signature===barSignature)return;barSignature=signature;
   const pins=$('dockWorkPins'),due=$('dockWorkDue'),banner=$('dockWorkReminderBanner');pins.replaceChildren();due.replaceChildren();banner.replaceChildren();banner.hidden=!work?.due?.length;
   for(const p of work?.pins||[]){
    const list=p.kind==='bed'?board.beds:board.quick?.queues;
    const row=list?.find(r=>r.id===p.id&&(r.visitId||'')===p.visit);
    if(!row)continue;
    const b=button('★ '+(p.patient?(hide?'환자':p.name)+' · ':'')+p.label,()=>open(p.kind,row,'work-tools'));
    pins.append(b);
   }
   for(const item of work?.due||[]){
    const b=button('확인 알림 · '+new Date(item.at).toLocaleTimeString('ko-KR',{hour:'2-digit',minute:'2-digit'}),()=>openDue(item));
    due.append(b);banner.append(button(b.textContent,()=>openDue(item)));
   }
  }
  async function save(input){
   try{await api('/api/signal/dock-work',input);await refresh();return true;}catch(e){say(e.message);return false;}
  }
  $('dockWorkMine').onclick=async()=>{const b=$('dockWorkMine');b.disabled=true;try{await save({op:'mine',value:!getBoard()?.work?.mine});}finally{b.disabled=false;}};
  async function openDue(item){
   const board=getBoard();
   const row=[...board.beds,...(board.quick?.queues||[])].find(r=>r.workKey===item.key);
   if(row){await open(board.beds.includes(row)?'bed':'queue',row,'work-tools');}
   else{form.replaceChildren();$('dockWorkTitle').textContent='환자 확인 알림';if(!dialog.open)dialog.showModal();}
   if(dialog.open)form.append(button('알림 확인',async()=>{if(await save({op:'dismiss',reminderId:item.id}))dialog.close();}));
  }
  async function open(kind,row,action){
   const board=getBoard(),actor=getUser(),ticket=++epoch,target=anchor(row,kind),masked=privateMode();
   if(!board?.work?.enabled||!actor)return;
   const current=()=>ticket===epoch&&getUser()===actor&&privateMode()===masked;
   const query=new URLSearchParams(target);
   if(action==='work-pin'||action==='work-pin-bed'||action==='work-track'){
    const op=action.slice(5),value=op==='pin'?!row.workPinned:op==='pin-bed'?!row.workBedPinned:!row.workTracked;
    await save({...target,op,value});return;
   }
   if(action==='work-sync'){
    try{
     const result=await api('/api/signal/dock-work?'+query);
     if(!current())return;
     const now=getBoard();
     if(result.conflict||!merge(now,result,target)){say('다른 기기에서 현황이 변경되었습니다. 이 항목을 다시 선택하세요.');return;}
     const areas=['quickQueuePane','quickBedPane'].map(id=>{const node=$(id);return [node,node.scrollTop];});
     paint();for(const [node,top] of areas)node.scrollTop=top;
     say('이 항목을 갱신했습니다.');
    }catch(e){if(current())say(e.message+' · 항목에서 다시 시도하세요.');}
    return;
   }
   form.replaceChildren();$('dockWorkTitle').textContent=masked?'환자 업무':row.name||row.label||'환자 업무';
   if(!dialog.open)dialog.showModal();
   const status=document.createElement('p');status.textContent='최신 정보 확인 중';form.append(status);
   let info;
   try{info=await api('/api/signal/dock-work?'+query);}catch(e){if(current())status.textContent=e.message;return;}
   if(!current()||!dialog.open)return;
   if(info.conflict){status.textContent='현황이 변경되었습니다. 다시 선택하세요.';return;}
   form.replaceChildren();form.append(status);status.textContent='';
   const run=(text,op)=>{const b=button(text,async()=>{b.disabled=true;try{await op();}finally{b.disabled=false;}});form.append(b);};
   const submit=async input=>{if(await save({...target,...input})&&current()&&dialog.open)dialog.close();else if(current())status.textContent=msg.textContent;};
   if(action==='work-tools'){
    for(const a of actions(kind,info.row,board.work,masked))run(labels[a],()=>open(kind,info.row,a));
    return;
   }
   if(masked)return;
   if(action==='work-memo'){
    const meta=document.createElement('p');meta.textContent='방문 업무 메모 · '+(info.memo.at?info.memo.by+' · '+new Date(info.memo.at).toLocaleString('ko-KR'):'기록 없음');form.append(meta);
    if(info.legacyNote){const legacy=document.createElement('p');legacy.textContent='기존 방문 메모 · '+info.legacyNote;form.append(legacy);}
    const field=document.createElement('input');field.maxLength=200;field.value=info.memo.text;field.readOnly=!board.work.canEdit;field.setAttribute('aria-label','한 줄 업무 메모');form.append(field);
    if(board.work.canEdit)run('저장',()=>submit({op:'memo',text:field.value,stamp:info.memo.stamp}));
   }
   if(action==='work-copy'&&board.work.copyAllowed&&info.profile.copyAllowed){
    const fields={};
    for(const [key,text] of [['name','환자명'],['bed','베드'],['therapy','치료']]){
     const label=document.createElement('label'),box=document.createElement('input');box.type='checkbox';box.checked=key!=='bed'||kind==='bed';fields[key]=box;label.append(box,text);form.append(label);
    }
    run('선택 항목 복사',async()=>{
     try{const fresh=await api('/api/signal/dock-work?'+query);if(!current()||fresh.conflict||!fresh.profile.copyAllowed)throw Error('환자 상태 또는 복사 정책이 변경되었습니다.');
      const text=copyText(fresh.row,Object.fromEntries(Object.entries(fields).map(([k,v])=>[k,v.checked])));if(!text)throw Error('복사할 항목을 선택하세요.');
      await navigator.clipboard.writeText(text);status.textContent='복사했습니다.';
     }catch(e){status.textContent='복사하지 못했습니다. '+e.message;}
    });
   }
   if(action==='work-reminder'){
    status.textContent=info.reminder?'예약 '+new Date(info.reminder.at).toLocaleString('ko-KR'):'내 계정에 한 번 알립니다.';
    const reminderId=info.reminder?.id||'',schedule=minutes=>submit({op:'reminder',minutes,reminderId});
    for(const minutes of [3,5,10])run(minutes+'분',()=>schedule(minutes));
    const field=document.createElement('input');field.type='number';field.min=1;field.max=1440;field.value=5;field.setAttribute('aria-label','직접 설정 분');form.append(field);
    run('직접 설정',()=>schedule(Number(field.value)));
    if(reminderId)run('예약 취소',()=>schedule(0));
   }
  }
  dialog.addEventListener('close',()=>{epoch++;form.replaceChildren();});
  return {actions,annotate,bar,open,reset,visible(row){return !getBoard()?.work?.mine||row.workMine;}};
 }
 const labels={'work-memo':'한 줄 업무 메모','work-pin':'환자 고정 전환','work-pin-bed':'베드 고정 전환','work-track':'환자 추적 전환','work-copy':'환자정보 복사','work-reminder':'일회성 확인 알림','work-sync':'이 항목만 새로고침'};
 const api={copyText,actions,merge,setup,labels};
 if(typeof module==='object')module.exports=api;else root.PTDockWork=api;
})(typeof globalThis==='object'?globalThis:this);
