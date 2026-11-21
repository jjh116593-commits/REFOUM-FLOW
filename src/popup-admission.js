// v1.9.9: Option to register into a bed using a standalone dialog instead of the side panel.
function showPopupAdmission(bedId){
 const bed=state.beds.find(b=>b.id===bedId);if(!bed||bed.visitId||(bed.readiness||'ready')!=='ready')throw Error('사용 가능한 빈 베드를 선택하세요.');
 const quick=therapyPicker('popupTherapies','오늘 입실 치료','therapy');
 openModal(bedTitle(bed)+' · 빠른 환자 등록',`<form id="popupAdmitForm" data-bed="${esc(bed.id)}">
 <div class="notice">베드 상세에서 입력하는 방식과 동일하게 저장됩니다. 새 치료는 미시작·미체크 상태로 추가됩니다.</div>
 <div class="form-two"><div class="field"><label for="popupChart">차트번호</label><input id="popupChart" maxlength="40" required autocomplete="off" autofocus></div><div class="field"><label for="popupName">환자명</label><input id="popupName" maxlength="50" required autocomplete="off" placeholder="이름 또는 초성"><div id="popupPatientMatches" class="admit-suggestions" aria-live="polite"></div></div></div>
 <button type="button" class="btn soft full" data-action="popup-lookup">${icon('search')}기존 환자·치료 이력 찾기</button>
 <div class="form-two"><div class="field"><label for="popupBody">치료 부위</label><input id="popupBody" maxlength="150" placeholder="예: 좌측 어깨, ㅇㄲ" autocomplete="off"><div id="popupBodyMatches" class="admit-suggestions" aria-live="polite"></div></div><div class="field"><label for="popupNote">특이사항</label><textarea id="popupNote" maxlength="500" rows="2"></textarea></div></div>
 ${quick}<div class="modal-footer"><button type="button" class="btn" data-action="close-modal">취소</button><button type="submit" class="btn primary">${icon('check')}선택 베드에 등록</button></div></form>`,'popup-admit',true);
 work19ArrivalForm($('#popupAdmitForm'));$('#popupChart')?.focus();
}
async function submitPopupAdmission(f){
 const bedId=f.dataset.bed,bed=state.beds.find(b=>b.id===bedId),chart=$('#popupChart').value.trim(),name=$('#popupName').value.trim(),body=$('#popupBody').value,note=$('#popupNote').value,therapies=[...f.querySelectorAll('input[name=therapy]:checked')].map(el=>({therapyId:el.value}));
 if(!bed||bed.visitId||(bed.readiness||'ready')!=='ready')throw Error('베드 상태가 변경됐습니다. 다시 선택하세요.');
 if(state.patients.some(p=>p.chart===chart)){historySearch(chart,{bedId,body,note,quickTherapies:therapies});return;}
 if(state.patients.some(p=>p.name===name)&&!confirm('같은 이름의 환자가 있습니다. 차트번호 '+chart+'의 별도 환자로 등록할까요?'))return;
 await dispatch({type:'ADMIT',bedId,chart,name,body,note,therapies});closeModal();selectBed(bedId,false);toast('환자 등록이 완료됐습니다. 치료 시행·타이머는 별도로 시작하세요.');
}
