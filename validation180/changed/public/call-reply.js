'use strict';
window.PTCallReply=(()=>{
 const presets=['물리치료실로 들어오세요','잠시만 기다려주세요','지금 가능해요','곧 호출드릴게요','직접 와주세요','확인했습니다'];
 const stations={frontdesk:'안내데스크',therapy:'물리치료실',manual:'도수치료실',radiology:'방사선실'};
 const pending=new Set(),completed=new Set();
 const defaults={therapy:presets[0],frontdesk:presets[1],radiology:presets[5]};
 const drafts=new WeakMap();
 const modeDefault=station=>defaults[station]||presets[5];

 // Display preferences are device + account scoped, not patient or call data.
 const viewDefaults={size:15,align:'center',density:'compact',columns:'2',expanded:true,direct:true,tools:false};
 let viewIdentity=null,viewStorage=null;
 function configureView(identity,storage){viewIdentity=typeof identity==='function'?identity:null;viewStorage=storage||null;}
 function viewKey(){try{const id=viewIdentity?.();if(typeof id==='string'&&id)return 'refoum-web-call-view-v144:'+id;if(typeof currentUser!=='undefined'&&currentUser?.id)return 'refoum-web-call-view-v144:'+currentUser.id;if(typeof IS_TRAINING!=='undefined'&&IS_TRAINING)return 'refoum-web-call-view-v144:training';}catch{}return null;}
 function viewStore(){return viewStorage||(typeof deviceStorage!=='undefined'?deviceStorage:window.localStorage);}
 function normalizeView(v={}){return {size:Math.max(12,Math.min(32,Number(v.size)||15)),align:v.align==='left'?'left':'center',density:['compact','standard','roomy'].includes(v.density)?v.density:'compact',columns:v.columns==='1'?'1':'2',expanded:v.expanded!==false,direct:v.direct!==false,tools:v.tools===true};}
 function readView(){try{const key=viewKey();return normalizeView(key?JSON.parse(viewStore().getItem(key)||'{}'):{});}catch{return {...viewDefaults};}}
 const phrasePattern=/(안내 부탁드립니다[.!?。]?|입실 부탁드립니다[.!?。]?|잠시만 기다려\s*주세요[.!?。]?|치료 (?:중입니다|종료 후)[.!?。]?|물리치료실로 이동해 주세요[.!?。]?|\d+번 베드|\d+분 후)/g;
 function wrapMessage(node,text){node.replaceChildren();let end=0;for(const m of text.matchAll(phrasePattern)){if(m.index>end)node.append(document.createTextNode(text.slice(end,m.index)));const span=element('span',m[0],'rf144-phrase');node.append(span);end=m.index+m[0].length;}if(end<text.length)node.append(document.createTextNode(text.slice(end)));}
 function applyView(root,p){root.dataset.density=p.density;const message=root.querySelector('.call-notice-message');if(message){message.dataset.align=p.align;message.style.fontSize=p.size+'px';}}
 function editView(owner,initial,onSave){
  const key=viewKey(),dialog=document.createElement('dialog');dialog.className='rf144-call-settings';dialog.setAttribute('aria-label','웹 호출 화면 설정');
  const title=element('h3','웹 호출 화면 설정'),preview=element('div','','rf144-preview');dialog.append(title);let draft={...initial};const fields={};
  function add(name,label,values){const row=element('label',label),select=document.createElement('select');for(const [val,caption] of values){const o=element('option',caption);o.value=val;select.append(o);}select.value=String(draft[name]);select.onchange=()=>{draft[name]=name==='size'?Number(select.value):['expanded','direct','tools'].includes(name)?select.value==='true':select.value;paint();};fields[name]=select;row.append(select);dialog.append(row);}
  add('size','메시지 글자 크기',[12,15,18,22,26,32].map(n=>[String(n),n+'px']));add('align','메시지 정렬',[['center','가운데'],['left','왼쪽']]);add('density','화면 밀도',[['compact','압축'],['standard','표준'],['roomy','여유']]);add('columns','답신 열 수',[['2','2열'],['1','1열']]);add('expanded','빠른 답신 초기 표시',[['true','펼침'],['false','접힘']]);add('direct','직접 답신 초기 표시',[['true','표시'],['false','접힘']]);add('tools','기타 기능 초기 표시',[['true','표시'],['false','접힘']]);
  function paint(){preview.style.fontSize=draft.size+'px';preview.style.textAlign=draft.align;preview.style.padding=draft.density==='compact'?'7px':draft.density==='roomy'?'16px':'11px';wrapMessage(preview,'가상환자님 물리치료실로 안내 부탁드립니다.');}dialog.append(preview);paint();
  const footer=element('div','','rf144-actions'),feedback=element('p','');feedback.setAttribute('role','status');dialog.append(feedback,footer);
  footer.append(button('기본값',()=>{draft={...viewDefaults};for(const [k,f] of Object.entries(fields))f.value=String(draft[k]);paint();}),button('취소',()=>dialog.close()),button('저장',()=>{if(key!==viewKey()){feedback.textContent='로그인 계정이 바뀌었습니다. 다시 열어주세요.';return;}const value=normalizeView(draft);try{if(key)viewStore().setItem(key,JSON.stringify(value));}catch{feedback.textContent='화면 설정을 저장하지 못했습니다.';return;}onSave(value);dialog.close();}));
  document.body.append(dialog);dialog.addEventListener('close',()=>dialog.remove(),{once:true});dialog.showModal();
 }

 function snapshot(root){return drafts.get(root)?.();}
 function treatment(data,privacy){
  const person=data.name?(privacy?'환자':data.name+' 환자'):'';
  const identity=[data.bedLabel,person].filter(Boolean).join(' · ');
  const status=data.estimated?'종료 예정시간 도달':data.completed?'시행 완료 기록':'타이머 종료';
  return [identity,[data.therapy,status].filter(Boolean).join(' · ')].filter(Boolean).join('\n');
 }
 function button(text,action){
  const node=document.createElement('button');node.type='button';node.className='btn small';node.textContent=text;node.onclick=action;return node;
 }
 function noticeMessage(data={},privacy=false,type=''){
  if(privacy)return data.maskedMessage||(data.name==='대기 환자'&&data.text==='대기 환자가 있습니다. 확인해 주세요.'?data.text:'직원 PC에서 환자 안내를 전송했습니다.');
  const raw=String(data.message||data.text||'');
  if(raw.trim())return raw;
  const name=String(data.name||'');
  if(!name)return '환자 호출을 확인하세요.';
  if(data.ticket)return name+' 호출입니다.';
  const patient=name.endsWith('님')?name:name+'님';
  if(type==='queue-call')return patient+' '+(data.targetStation==='manual'?'도수치료':'물리치료')+' 대기 중입니다.';
  return patient+' '+(stations[data.targetStation]||'치료실')+'로 들어오세요.';
 }
 function header(root,{sourceStation,at,title,message}){
  const top=document.createElement('header');top.className='call-notice-header';
  const from=document.createElement('strong');from.textContent=stations[sourceStation]||title;top.append(from);
  if(Number.isFinite(at)&&at>0){
   const clock=document.createElement('time');clock.dateTime=new Date(at).toISOString();
   clock.textContent=new Date(at).toLocaleTimeString('ko-KR',{hour:'2-digit',minute:'2-digit'});top.append(clock);
  }
  root.append(top);
  const body=document.createElement('p');body.className='call-notice-message';wrapMessage(body,String(message??''));root.append(body);applyView(root,readView());
 }
 function mount(root,options){
  const id=options.id;
  const host=root.closest?.('.call-notice,.mobile-reply-card')||root.parentElement;
  let marked=false;
  const markRead=()=>{
   if(marked||!options.mark)return;
   marked=true;
   return Promise.resolve(options.mark('read')).catch(()=>{marked=false;});
  };
  if(options.mark&&root.parentElement){
   const top=host?.querySelector('.call-notice-header');
   if(top){
    const read=button('읽음 표시',async()=>{read.disabled=true;await markRead();read.disabled=marked;read.textContent=marked?'읽음':'읽음 표시';});
    read.classList.add('call-mark-read');top.append(read);
   }
  }
  const footer=document.createElement('div');footer.className='call-reply-footer';
  let dismissed=false;
  const dismiss=()=>{dismissed=true;options.close(id);if(options.mark)void Promise.resolve(options.mark('closed')).catch(()=>{});};
  const x=button('×',dismiss);x.setAttribute('aria-label','알림 닫기');x.classList.add('call-notice-close');host?.querySelector('.call-notice-header')?.append(x);
  footer.append(button('닫기',dismiss));
  if(options.ack){
   const feedback=element('p','','call-reply-status');feedback.setAttribute('role','status');root.append(feedback);
   const ack=button('읽음 표시',async()=>{if(ack.disabled)return;ack.disabled=true;try{await options.ack();options.close(id);}catch(error){feedback.textContent=error.message||'읽음 상태를 저장하지 못했습니다.';options.error?.(feedback.textContent);ack.disabled=!options.canSend();}});
   ack.classList.add('primary');ack.disabled=!options.canSend();footer.append(ack);
  }
  if(!options.ref){root.append(footer);return;}
  if(options.ref&&options.mark)window.RfCare180?.bindNotice(root,id,options.ref.calledAt);
  const panel=document.createElement('div');panel.className='call-reply-compose';root.append(panel);
  let view=readView(),expanded=options.draft?.expanded??view.expanded,directVisible=options.draft?.directVisible??view.direct,toolsVisible=options.draft?.toolsVisible??view.tools;
  const title=button('빠른 답신',()=>{expanded=!expanded;paintView();});title.classList.add('call-reply-title');
  const picks=document.createElement('div');picks.className='call-reply-presets';picks.setAttribute('role','group');picks.setAttribute('aria-label','빠른 답신');panel.append(picks);
  const input=document.createElement('textarea');input.rows=1;input.maxLength=200;input.placeholder='답신 직접 입력';input.setAttribute('aria-label','업무 답신');
  input.value=typeof options.draft==='string'?options.draft:options.draft?.text||'';
  let selected=options.draft?.selected||'',mode=options.getMode?options.getMode():options.mode,defaultText=options.defaultReply||modeDefault(mode),sending=false,catalog,catalogReady=!options.loadPhrases,attempt=options.draft?.attempt||null;
  let recipient;
  const area=Object.hasOwn(stations,options.sourceStation)?stations[options.sourceStation]:'';
  if(area){
   const label=element('label','답신 대상','rf-reply-scope');
   if(options.canReplySender===true){
    recipient=document.createElement('select');
    recipient.setAttribute('aria-label','답신 알림 대상');
    recipient.append(new Option(area+' 전체','department'),new Option('발신 기기만','sender'));
    recipient.value=options.draft?.replyScope==='sender'?'sender':'department';
    recipient.disabled=!!attempt;label.append(recipient);
   }else label.append(element('strong',area+' 전체'));
   panel.append(label);
  }
  drafts.set(root,()=>({text:input.value,replyScope:recipient?.value,selected,expanded,directVisible,toolsVisible,attempt,selectionStart:input.selectionStart,selectionEnd:input.selectionEnd}));
  const defaultLine=element('p','','call-reply-default'),choices=[];
  const directToggle=button('직접 답신',()=>{directVisible=!directVisible;paintView();if(directVisible)input.focus();});
  const settings=button('표시 설정',()=>editView(host||root,view,p=>{view=p;expanded=p.expanded;directVisible=p.direct;toolsVisible=p.tools;paintView();}));
  function paintView(){applyView(host||root,view);picks.dataset.columns=view.columns;picks.hidden=!expanded||!choices.length;title.hidden=false;title.textContent='답신 목록 '+(expanded?'▴':'▾');title.setAttribute('aria-expanded',String(expanded));input.hidden=!directVisible;directToggle.textContent='직접 답신 '+(directVisible?'▴':'▾');directToggle.setAttribute('aria-expanded',String(directVisible));toolsToggle.textContent='기타 기능 '+(toolsVisible?'▴':'▾');toolsToggle.setAttribute('aria-expanded',String(toolsVisible));viewActions.hidden=!toolsVisible;}
  const showDefault=()=>{const text=(attempt?.replyText||input.value.trim()||selected||(catalogReady?defaultText:'')).replace(/[\r\n\t]+/g,' ').normalize('NFC');defaultLine.textContent=text?'보낼 답신: '+text:catalogReady?'보낼 답신이 없습니다. 답신 설정에서 문구를 등록하세요.':'답신 문구를 불러오는 중…';defaultLine.title=defaultLine.textContent;submit.disabled=sending||!options.canSend()||!text;};
  function paintSelection(){for(const [pick,text] of choices)pick.setAttribute('aria-pressed',String(selected===text));}
  function renderPicks(texts){
   const phrases=[...new Set(texts)].filter(text=>typeof text==='string'&&text.trim()&&text.length<=200).slice(0,12);
   choices.length=0;picks.replaceChildren();
   for(const text of phrases){
    const pick=button('',()=>{if(!sending){selected=text;paintSelection();showDefault();}});
    const label=element('span',text);pick.append(label);pick.title=text;
    pick.addEventListener('dblclick',e=>{if(e.pointerType==='touch'||e.sourceCapabilities?.firesTouchEvents)return;e.preventDefault();void send(text);});
    choices.push([pick,text]);picks.append(pick);
   }
   paintSelection();paintView();
  }
  function fit(){input.style.height='auto';input.style.height=input.scrollHeight+2+'px';}
  input.addEventListener('input',()=>{fit();showDefault();});
  const toolsToggle=button('기타 기능',()=>{toolsVisible=!toolsVisible;paintView();}),toggles=element('div','','rf145-toggle-row');toggles.append(title,directToggle,toolsToggle);panel.prepend(toggles);const viewActions=element('div','','rf144-actions');viewActions.append(settings);if(options.manage)viewActions.append(button('답신 설정·기록',options.manage));panel.append(input,viewActions,defaultLine);
  const status=element('p','','call-reply-status');status.setAttribute('role','status');panel.append(status);
  async function send(exact){
   if(sending||pending.has(id)||completed.has(id)||!options.canSend())return;
   if(exact)selected=exact;
   refreshMode();const target={...options.ref};
   sending=true;if(recipient)recipient.disabled=true;pending.add(id);submit.disabled=true;input.readOnly=true;status.textContent='전송 중…';
   try{
    if(!attempt&&!input.value.trim()&&!selected&&catalog)await catalog;
    if(dismissed)return;
    if(!options.canSend())throw Error('현재 화면에서 답신할 수 없습니다.');
    if(!attempt){const replyText=(input.value.trim()||selected||defaultText||'').replace(/[\r\n\t]+/g,' ').trim();if(!replyText)throw Error('보낼 답신을 입력하거나 설정하세요.');attempt={...target,replyText,...(recipient?.value==='sender'?{replyScope:'sender'}:{}),...(globalThis.crypto?.randomUUID?{requestId:globalThis.crypto.randomUUID()}:{})};}
    showDefault();await options.send({...attempt});
    completed.add(id);if(completed.size>500)completed.delete(completed.values().next().value);
    options.close(id);options.result?.('업무 답신을 전송했습니다.');
   }catch(err){
    if(err.status>=400&&err.status<500&&err.status!==408&&err.status!==429)attempt=null;
    status.textContent=err.message||'전송 결과를 확인하지 못했습니다. 같은 답신으로 다시 확인하세요.';
   }finally{sending=false;pending.delete(id);input.readOnly=!!attempt;if(recipient)recipient.disabled=!!attempt;showDefault();}
  }
  const submit=button('답신 보내기',()=>send());submit.classList.add('primary');submit.disabled=!options.canSend();footer.append(submit);root.append(footer);
  showDefault();renderPicks([...presets,...(options.presets||[])]);
  function load(){
   if(options.loadPhrases){
    const requestedMode=mode;
    catalog=options.loadPhrases(requestedMode).then(data=>{
     if(root.isConnected===false||mode!==requestedMode)return;
     if(Array.isArray(data)){renderPicks(data);if(!data.includes(defaultText))defaultText=data[0]||'';}
     else{if(typeof data.defaultReply==='string')defaultText=data.defaultReply;if(Array.isArray(data.items))renderPicks(data.items);}
     catalogReady=true;showDefault();
    }).catch(()=>{catalogReady=false;status.textContent='기본 답신을 불러오지 못했습니다. 문구를 선택하거나 직접 입력하세요.';showDefault();});
   }
  }
  function refreshMode(){
   if(!options.getMode)return;
   const next=options.getMode();if(next===mode)return;
   mode=next;defaultText=modeDefault(mode);showDefault();load();
  }
  drafts.get(root).refreshMode=refreshMode;
  load();
  input.addEventListener('keydown',e=>{if(e.key==='Enter'&&!e.shiftKey&&!e.isComposing){e.preventDefault();submit.click();}});
  if(input.value&&typeof requestAnimationFrame==='function')requestAnimationFrame(()=>{fit();if(Number.isInteger(options.draft?.selectionStart))input.setSelectionRange(options.draft.selectionStart,options.draft.selectionEnd);});
 }
 const stationNames={...stations,common:'공통 문구',personal:'내 즐겨찾기'};
 const date=value=>new Date(value).toLocaleString('ko-KR');
 function element(tag,text,cls){
  const node=document.createElement(tag);if(text)node.textContent=text;if(cls)node.className=cls;return node;
 }
 function operations({station,api,mask,legacy=[],history=false}){
  const endpoint='/api/reply-operations?station='+encodeURIComponent(station);
  const old=document.querySelector('dialog.reply-operations');if(old)old.close();
  const dialog=element('dialog','','reply-operations');
  const title=element('h2','답신 관리');title.id='replyOperationsTitle';
  dialog.setAttribute('aria-labelledby',title.id);
  const nav=element('nav','','reply-ops-actions'),body=element('section'),status=element('p','','reply-ops-status');
  status.setAttribute('role','status');
  const dismiss=button('닫기',()=>dialog.close());
  let view='',ticket=0;
  dialog.append(title,nav,status,body,dismiss);document.body.append(dialog);
  dialog.addEventListener('close',()=>dialog.remove(),{once:true});
  const busy=message=>{status.textContent=message;};
  const load=async(type)=>{
   view=type;
   phraseTab.setAttribute('aria-pressed',String(type==='phrases'));recordTab.setAttribute('aria-pressed',String(type==='history'));
   body.replaceChildren();busy('불러오는 중…');
   const token=++ticket;
   try{
    if(type==='history'){await loadHistory(0,token);return;}
    const data=await api(endpoint);
    if(ticket!==token||!dialog.open)return;
    busy('');renderPhrases(data.groups);
   }catch(err){if(ticket===token)busy(err.message);}
  };
  const phraseTab=button('빠른 문구',()=>load('phrases')),recordTab=button('답신 기록',()=>load('history'));
  nav.append(phraseTab,recordTab);
  function renderPhrases(groups){
   const picker=element('select');picker.setAttribute('aria-label','문구 구분');
   for(const group of groups){const option=element('option',stationNames[group.scope]||group.scope);option.value=group.scope;picker.append(option);}
   const list=element('div','','reply-ops-list');body.replaceChildren(picker,list);
   picker.value='personal';
   const draw=()=>{
    const group=groups.find(x=>x.scope===picker.value);let draft=[...group.items];
    const defaultField=element('input');defaultField.maxLength=200;defaultField.value=group.defaultReply||'';defaultField.readOnly=!group.editable;defaultField.setAttribute('aria-label','모드 기본 답신');
    const rows=element('div','','reply-ops-list'),controls=element('div','','reply-ops-actions');
    const save=button('저장',async()=>{
     save.disabled=true;picker.disabled=true;
     try{
      const updated=await api(endpoint,{action:'phrases',scope:group.scope,revision:group.revision,items:draft,...(['personal',...Object.keys(stations)].includes(group.scope)?{defaultReply:defaultField.value}:{}),...(group.scope==='personal'?{autoDefault:automatic.checked}:{})});
      const fresh=updated.groups.find(x=>x.scope===group.scope);Object.assign(group,fresh);
      if(dialog.open&&view==='phrases'){draw();busy('저장했습니다.');}
     }catch(err){busy(err.message);}finally{save.disabled=false;picker.disabled=false;}
    });
    const add=button('문구 추가',()=>{draft.push('');paint();rows.lastElementChild?.querySelector('input')?.focus();});
    const borrow=element('select');borrow.setAttribute('aria-label','기존 호출 문구 가져오기');
    const first=element('option','기존 호출 문구 가져오기');first.value='';borrow.append(first);
    for(const text of [...new Set(legacy)].filter(Boolean)){const option=element('option',text);option.value=text;borrow.append(option);}
    borrow.onchange=()=>{if(borrow.value&&draft.length<12&&!draft.includes(borrow.value)){draft.push(borrow.value);paint();}borrow.value='';};
    function paint(){
     rows.replaceChildren();
     if(!draft.length)rows.append(element('p','저장된 문구가 없습니다.'));
     draft.forEach((text,index)=>{
      const row=element('div','','reply-ops-phrase'),input=element('input');
      input.type='text';input.maxLength=200;input.value=text;input.readOnly=!group.editable;
      input.setAttribute('aria-label',(index+1)+'번 답신 문구');input.oninput=()=>{draft[index]=input.value;};row.append(input);
      if(group.editable){
       const move=step=>{[draft[index],draft[index+step]]=[draft[index+step],draft[index]];paint();rows.children[index+step].querySelector('input').focus();};
       const up=button('위',()=>move(-1)),down=button('아래',()=>move(1));up.disabled=index===0;down.disabled=index===draft.length-1;
       row.append(up,down,button('삭제',()=>{draft.splice(index,1);paint();}));
      }
      rows.append(row);
     });
     add.disabled=borrow.disabled=draft.length>=12;
    }
    list.replaceChildren(rows,controls);
    if(group.scope==='personal'||stations[group.scope]){
     const label=element('label','기본 답신');label.append(defaultField);list.prepend(label);
    }
    const automatic=element('input');automatic.type='checkbox';automatic.checked=group.autoDefault!==false;if(group.scope==='personal'){const setting=element('label','답신 보내기 기본값: 최근 30일 가장 자주 사용한 답신');setting.append(automatic);list.prepend(setting);}
    if(group.editable){controls.append(add);if(borrow.options.length>1)controls.append(borrow);controls.append(save);}
    else controls.append(element('p','공통·부서 문구는 관리자가 수정할 수 있습니다.'));
    paint();
   };
   picker.onchange=()=>{busy('');draw();};draw();
  }
  async function loadHistory(offset,token){
   const data=await api(endpoint+'&view=history&mask='+(mask?'on':'off')+'&offset='+offset);
   if(ticket!==token||!dialog.open)return;
   busy('');if(!offset)body.replaceChildren();
   if(!data.rows.length&&!offset)body.append(element('p','확인할 호출·답신 기록이 없습니다.'));
   for(const row of data.rows){
    const card=element('article','','reply-ops-record');
    const area=key=>stations[key]||'미기록';
    card.append(element('strong',row.label+' · '+date(row.at)),element('p',area(row.from)+' → '+area(row.to)+' · 호출 ID '+row.id));
    if(row.subject)card.append(element('p','원래 알림 · '+row.subject));
    for(const a of row.activity){
     const place=a.side==='reply'?'수신 답신':'원래 호출';
     if(a.read)card.append(element('p',place+' 읽음 · '+a.actor.name+' · '+date(a.read)));
     if(a.closed)card.append(element('p',place+' 닫음 · '+a.actor.name+' · '+date(a.closed)));
    }
    if(row.reply)card.append(element('p','답신 보냄 · '+(row.reply.actor?.name||'발신 계정 미기록')+' · '+date(row.reply.at)),element('p',row.reply.text??'가림 모드에서 문구가 숨겨져 있습니다.','reply-ops-message'));
    if(row.completed)card.append(element('p','처리 완료 · '+row.completed.actor.name+' · '+date(row.completed.at)));
    else if(row.canComplete){
     const done=button('처리 완료',async()=>{
      done.disabled=true;try{await api(endpoint,{action:'completed',id:row.id});if(view==='history')await load('history');}catch(err){busy(err.message);done.disabled=false;}
     });card.append(done);
    }
    body.append(card);
   }
   if(data.more){const more=button('이전 기록 더 보기',async()=>{more.disabled=true;try{await loadHistory(offset+50,token);more.remove();}catch(err){more.disabled=false;busy(err.message);}});body.append(more);}
  }
  dialog.showModal();void load(history?'history':'phrases');
 }
 function track(api,station,id,action){
  return api('/api/reply-operations?station='+encodeURIComponent(station),{id,action});
 }
 return {mount,header,noticeMessage,presets,operations,track,treatment,snapshot,modeDefault,configureView,refreshMode:root=>drafts.get(root)?.refreshMode()};
})();
