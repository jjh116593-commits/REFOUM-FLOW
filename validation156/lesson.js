function paintTherapistLesson(){
 if(!IS_TRAINING)return;
 const box=$('#trainingGuide');if(!box||box.hidden)return;
 const step=trainingProgress();
 const queued=state.queue.some(row=>row.chart==='TR-0001'&&row.status==='waiting');
 const key=step+'|'+queued;
 if(box.querySelector('.lesson-phases')&&box.dataset.lesson===key)return;
 box.dataset.lesson=key;
 box.querySelector('.lesson-phases')?.remove();box.querySelector('.lesson-intake')?.remove();
 const phase=step<1?0:step<5?1:step<8?2:3;
 const phases=document.createElement('div');phases.className='lesson-phases';phases.setAttribute('aria-label','연습 과정');
 ['접수·배정','치료 진행','퇴실·정리','일지 확인'].forEach((name,i)=>{
  const tag=document.createElement('span');tag.textContent=(i<phase||step===9?'✓ ':'')+name;
  if(i===phase&&step<9)tag.setAttribute('aria-current','step');phases.append(tag);
 });
 box.querySelector('.training-instruction')?.before(phases);
 const next=box.querySelector('.training-controls button:first-child');
 if(step===0){
  const intake=document.createElement('div');intake.className='lesson-intake';
  if(!queued){
   intake.innerHTML=fix34Button('training','가상 환자 접수·호출');
   intake.append('  연습환자 가 · TR-0001을 대기에 등록하세요.');
  }else intake.textContent='✓ 접수·호출 완료. 입실 대기에서 연습환자 가를 선택해 빈 베드에 배정하세요.';
  phases.after(intake);
  const instruction=box.querySelector('.training-instruction');
  if(instruction)instruction.innerHTML=queued?'<b>1 / 9 · 베드 배정</b><br>대기 환자의 이름과 차트번호를 확인한 뒤 빈 베드를 선택하세요.':'<b>1 / 9 · 접수와 호출</b><br>아래 버튼으로 연습 접수를 시작하세요. 실제 수신 PC에는 알림이 가지 않습니다.';
 }
 if(next){
  next.dataset.action='training-next';delete next.dataset.id;next.hidden=step===9;
  if(step===0&&queued){next.dataset.action='flow-admit';next.dataset.id=state.queue.find(r=>r.chart==='TR-0001'&&r.status==='waiting').id;next.textContent='빈 베드 선택';}
  else if(step<9){next.textContent=['환자 목록 열기','연습 치료 준비','표층열 시작 화면','레이저 체크 화면','종료 알림 확인','Free 사유 입력','퇴실 화면','베드 정리 화면','연습 일지 열기'][step];}
 }
}
