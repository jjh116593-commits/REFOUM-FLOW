// REFOUM_WORKSPACE_FIX14
const ADMISSION_BODY_SUGGESTIONS=['목','어깨','등','허리','팔꿈치','손목','손','골반','고관절','무릎','발목','발'];
function admissionTherapySelection(form){
 return [...form.querySelectorAll('input[name="therapy"]:checked')].map(x=>({therapyId:x.value}));
}
const ADMISSION_FIELDS={
 admitForm:{name:'nameInput',chart:'chartInput',body:'admitBody',patients:'admitPatientMatches',bodies:'admitBodyMatches'},
 popupAdmitForm:{name:'popupName',chart:'popupChart',body:'popupBody',patients:'popupPatientMatches',bodies:'popupBodyMatches'},
 flowAdmitForm:{body:'flowAdmitBody',bodies:'flowBodyMatches'}
};
function paintAdmissionSuggestions(input,form,fields){
 const query=input.value.trim();
 if(input.id===fields.body){
  const target=form.querySelector('#'+fields.bodies);
  if(!target)return;
  target.innerHTML=admissionBodyMatches(query).map(value=>
   `<button type="button" class="chip" data-action="admit-pick-body" data-value="${esc(value)}">${esc(value)}</button>`
  ).join('');
  return;
 }
 const target=form.querySelector('#'+fields.patients);
 if(!target)return;
 if(query.length<2||!userCan('view')||workPrefs.privacy){target.replaceChildren();return;}
 const matches=state.patients.filter(p=>matchesReceptionText(p.name,query)).slice(0,6);
 target.innerHTML=matches.map(p=>`<button type="button" class="btn soft" data-action="admit-pick-patient" data-id="${esc(p.id)}">${esc(p.name)} <small>차트 ${esc(p.chart)}</small></button>`).join('');
}
function admissionSearchAction(action,el){
 if(action!=='admit-pick-body'&&action!=='admit-pick-patient')return false;
 const form=el.closest('form'),fields=ADMISSION_FIELDS[form?.id];
 if(!fields||!userCan('edit')||(form.id==='admitForm'&&form.dataset.bed!==selected))return true;
 const input=form.querySelector('#'+fields.body);
 if(action==='admit-pick-patient'){
  if(!fields.name||!userCan('view')||workPrefs.privacy)return true;
  const p=state.patients.find(p=>p.id===el.dataset.id);
  if(!p)throw Error('환자 정보가 변경되었습니다. 다시 검색하세요.');
  form.querySelector('#'+fields.name).value=p.name;
  form.querySelector('#'+fields.chart).value=p.chart;
  form.querySelector('#'+fields.patients).replaceChildren();
  form.work19PaintArrival?.();
 }else{
  const values=input.value.split(',');
  values[values.length-1]=el.dataset.value;
  input.value=values.map(x=>x.trim()).filter(Boolean).join(', ');
  form.querySelector('#'+fields.bodies).replaceChildren();
 }
 input.focus();form.dataset.edited='true';return true;
}
function updateAdmissionSearch(event){
 const input=event.target,form=input.closest?.('form'),fields=ADMISSION_FIELDS[form?.id];
 if(!fields)return;
 form.dataset.edited='true';
 if(!event.isComposing&&(input.id===fields.name||input.id===fields.body))paintAdmissionSuggestions(input,form,fields);
}
document.addEventListener('input',updateAdmissionSearch);
document.addEventListener('compositionend',updateAdmissionSearch);

function admissionBodyMatches(query){
 const last=query.split(',').at(-1).trim();
 if(!last)return [];
 const parts=last.match(/^(\S+)\s+(.+)$/);
 const side=['좌측','우측','양측'].find(label=>parts&&receptionSearchNormalize(parts[1]).length===2&&matchesReceptionText(label,parts[1]));
 const explicit=last.match(/^(좌측|우측|양측)\s*/)?.[1];
 const prefix=explicit||side||'';
 const term=explicit?last.slice(explicit.length).trim():side?parts[2]:last;
 return ADMISSION_BODY_SUGGESTIONS.filter(label=>!term||matchesReceptionText(label,term)).map(label=>prefix?prefix+' '+label:label);
}
