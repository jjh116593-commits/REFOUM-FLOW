import {moveTabs,prefs,gameConfig,storePrefs,pushPrefs,applyRemote} from './catalog.js';

// Keep native command buttons and their original callbacks. Move, never clone.
export function signalTools(root,me,channel){
 const wrap=root.querySelector('#r9QuickLayout'),bar=wrap.querySelector('.title-tools');
 const find=label=>bar.querySelector('[aria-label="'+label+'"]');
 const gear=find('환경설정'),labels={pin:'항상 위에 표시',flow:'FLOW 전체화면 열기',replay:'마지막 호출 다시 듣기'};
 const nodes=Object.fromEntries(Object.entries(labels).map(([k,name])=>[k,find(name)]));
 for(const b of Object.values(nodes))b?.addEventListener('click',close);
 const create=(text,cls='')=>{const b=document.createElement('button');b.type='button';b.className=cls;b.textContent=text;return b;};
 const more=create('…','icon-btn signalMore');
 more.title='더보기';more.setAttribute('aria-label','더보기');more.setAttribute('aria-expanded','false');gear.after(more);
 const popup=document.createElement('div');popup.hidden=true;popup.className='signalFly';
 wrap.append(popup);
 const sheet=document.createElement('dialog');sheet.className='signalEdit';sheet.setAttribute('aria-label','상단 메뉴 편집');wrap.append(sheet);
 let pref=prefs(me.id),draft,blocking=false,last;
 function close(){popup.hidden=true;more.setAttribute('aria-expanded','false');}
 function layout(){
  const p=sheet.open?draft:pref;
  let left=wrap.clientWidth>=470?2:wrap.clientWidth>=319?1:0;
  const overflow=[];
  for(const k of p.order){
   const node=nodes[k];if(!node)continue;
   if(p[k]==='top'&&left>0){left--;bar.insertBefore(node,gear);node.hidden=false;}
   else{node.remove();if(p[k]!=='hide')overflow.push(k);}
  }
  popup.replaceChildren();
  for(const k of overflow){
   const b=nodes[k];b.hidden=false;popup.append(b);
  }
  const edit=create('상단 메뉴 편집');edit.onclick=open;popup.append(edit);
 }
 function render(){
  sheet.innerHTML='<header><h2>상단 메뉴 편집</h2><button type="button" aria-label="취소">×</button></header><p>내 계정에만 적용됩니다. 위쪽 도구부터 표시합니다.</p>';
  sheet.querySelector('button').onclick=()=>sheet.close();
  draft.order.forEach((k,i)=>{
   const row=document.createElement('section'),label=document.createElement('b');
   label.textContent=labels[k];row.append(label);
   if(!nodes[k]){row.append(' · SIGNAL 창 전용');sheet.append(row);return;}
   for(const [d,s] of [[-1,'↑'],[1,'↓']]){
    const arrow=create(s,'order');arrow.disabled=!draft.order[i+d];
    arrow.setAttribute('aria-label',labels[k]+(d<0?' 위로':' 아래로'));
    arrow.onclick=()=>{draft.order.splice(i,1);draft.order.splice(i+d,0,k);render();layout();};row.append(arrow);
   }
   const group=document.createElement('div');
   for(const [key,name] of Object.entries({top:'고정',menu:'더보기',hide:'숨김'})){
    const option=create(name);option.dataset.option=k+'-'+key;
    option.setAttribute('aria-pressed',String(draft[k]===key));
    option.onclick=()=>{draft[k]=key;render();layout();sheet.querySelector('[data-option="'+option.dataset.option+'"]').focus();};
    group.append(option);
   }
   row.append(group);sheet.append(row);
  });
  const footer=document.createElement('footer'),reset=create('기본값 복원'),apply=create('적용','apply');
  const info=document.createElement('p');info.setAttribute('role','status');
  const pinned=draft.order.filter(k=>nodes[k]&&draft[k]==='top');
  info.textContent=pinned.length?'고정 미리보기 · '+pinned.map(k=>labels[k]).join(' → ')+' (넘치면 더보기로 이동)':'기본 버튼만 표시합니다.';
  reset.onclick=()=>{draft={pin:'menu',flow:'menu',replay:'menu',order:['pin','flow','replay']};render();layout();};
  apply.onclick=async()=>{
   if(blocking)return;
   const candidate=structuredClone(draft);blocking=true;apply.disabled=true;
   try{
    if(channel&&!await pushPrefs(channel,me.id,gameConfig(me.id),candidate))throw Error();
    storePrefs(me.id,candidate);pref=candidate;sheet.close();
   }catch{info.textContent='저장하지 못했습니다. 연결 후 다시 적용하세요.';apply.disabled=false;}
   finally{blocking=false;}
  };
  footer.append(reset,apply);sheet.append(info,footer);
 }
 function open(){close();draft=structuredClone(pref);render();sheet.showModal();layout();}
 sheet.onclose=()=>{layout();more.focus({preventScroll:true});};
 window.refoumEditTools=open;
 more.onclick=()=>{if(!popup.hidden){close();return;}layout();popup.hidden=false;more.setAttribute('aria-expanded','true');popup.firstChild?.focus();};
 document.addEventListener('pointerdown',e=>{if(!popup.contains(e.target)&&!more.contains(e.target))close();},true);
 wrap.addEventListener('keydown',e=>{if(e.key==='Escape'&&!popup.hidden){close();more.focus();}});
 const observer=new ResizeObserver(()=>{if(popup.hidden)layout();});observer.observe(wrap);layout();
 const sub=channel?.subscribe(({data,pending})=>{
  const p=data?.travel?.prefs;
  if(!pending&&p&&last!==JSON.stringify(p)){
   last=JSON.stringify(p);pref=p;
   try{applyRemote(me.id,p);}catch{}
   if(!sheet.open)layout();
  }
 });
 return ()=>{observer.disconnect();sub?.();sheet.remove();popup.remove();delete window.refoumEditTools;};
}

