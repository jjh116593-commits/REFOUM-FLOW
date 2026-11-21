(function(root){
 'use strict';
 const defaults={zoom:100,text:100,padding:7,density:'standard',info:'auto',quiet:false,view:'both',fallback:'bed',ratio:44};
 const bounded=(value,min,max,fallback)=>Number.isFinite(Number(value))&&value!==null?Math.max(min,Math.min(max,Math.round(Number(value)))):fallback;
 function normalize(value={}){
  return {zoom:bounded(value.zoom,80,120,100),text:bounded(value.text,90,115,100),
   padding:bounded(value.padding,4,12,7),density:['compact','standard','detailed'].includes(value.density)?value.density:'standard',
   info:['auto','core','extra'].includes(value.info)?value.info:'auto',quiet:value.quiet===true,
   view:['bed','queue','both'].includes(value.view)?value.view:'both',fallback:value.fallback==='queue'?'queue':'bed',ratio:bounded(value.ratio,25,75,44)};
 }
 function signature(row,kind){
  return JSON.stringify(kind==='bed'?[row.visitId||'',row.readiness||'',!!row.away,
   (row.therapies||[]).map(t=>[t.id||t.label,t.status]).sort((a,b)=>JSON.stringify(a).localeCompare(JSON.stringify(b)))]:[row.status,!!row.away,row.response||"",row.plannedTreatmentLabel||'']);
 }
 function tracker(clock=Date.now){
  let previous=null;const marks=new Map();
  return {reset(){previous=null;marks.clear();},update(beds,queue){
   const next=new Map();
   for(const [kind,items] of [['bed',beds],['queue',queue]])for(const row of items||[])if(row.id)next.set(kind+':'+row.id,signature(row,kind));
   for(const key of marks.keys())if(!next.has(key)||marks.get(key)<=clock())marks.delete(key);
   if(previous)for(const [key,value] of next)if(previous.get(key)!==value)marks.set(key,clock()+2500);
   previous=next;
  },marked(kind,id){return (marks.get(kind+':'+id)||0)>clock();}};
 }
 function setup(doc){
  const get=id=>doc.getElementById(id), workspace=get('quickWorkspace'), bar=get('quickLayoutBar'), dialog=get('quickLayoutSettings'), form=get('quickLayoutForm');
  let saved=normalize(),draft=null,account=null,focus='',compact=false,drag=null;
  const field=name=>form.elements.namedItem(name);
  const options=['zoom','text','padding','density','info','quiet'];
  const persist=()=>{if(account)try{localStorage.setItem('refoum-quick-layout:'+account,JSON.stringify(saved));}catch{}};
  function apply(){
   const p=draft||saved,selected=focus==='tasks'&&draft?'bed':focus||p.view;
   const actual=selected==='both'&&compact?p.fallback:selected;
   workspace.dataset.view=actual;workspace.dataset.density=p.density;workspace.dataset.largeCards=String(p.zoom>=115);workspace.dataset.info=p.info;workspace.dataset.quiet=String(p.quiet);
   workspace.style.setProperty('--quick-scale',p.zoom/100);
   workspace.style.setProperty('--quick-text',p.text/100);
   workspace.style.setProperty('--quick-padding',p.padding+'px');
   workspace.style.setProperty('--quick-ratio',p.ratio+'%');
   get('quickSplitter').setAttribute('aria-valuenow',p.ratio);
   for(const button of bar.querySelectorAll('[data-quick-view]'))button.setAttribute('aria-pressed',String(button.dataset.quickView===actual));
   get('quickFocusExit').hidden=!focus;
   get('quickFocus').hidden=!!focus;
   doc.querySelector('main').dataset.quickFocus=focus;
   for(const name of ['zoom','text','padding'])get('quickValue-'+name).textContent=p[name]+(name==='padding'?'px':'%');
  }
  function writeForm(){for(const name of options){const input=field(name);if(name==='quiet')input.checked=draft[name];else input.value=draft[name];const exact=field(name+'Exact');if(exact)exact.value=draft[name];}}
  function cancel(){draft=null;if(dialog.open)dialog.close();apply();}
  get('quickLayoutOpen').onclick=()=>{if(dialog.open){dialog.focus();return;}draft={...saved};writeForm();dialog.show();field('zoom').focus();apply();};
  get('quickLayoutCancel').onclick=cancel;get('quickLayoutClose').onclick=cancel;
  dialog.addEventListener('keydown',event=>{if(event.key==='Escape'){event.preventDefault();cancel();get('quickLayoutOpen').focus();}});
  dialog.addEventListener('close',()=>{draft=null;apply();});
  get('quickLayoutReset').onclick=()=>{draft={...defaults,view:saved.view,fallback:saved.fallback};writeForm();apply();};
  form.oninput=event=>{
   if(!draft)return;
   const source=event?.target,exact=source?.name?.endsWith('Exact')?source.name.slice(0,-5):'';
   if(exact&&!source.value)return;
   const values=Object.fromEntries(options.map(name=>[name,name==='quiet'?field(name).checked:exact===name?source.value:field(name).value]));
   draft=normalize({...draft,...values});
   for(const name of ['zoom','text','padding']){
    if(exact===name)field(name).value=draft[name];
    else if(field(name+'Exact'))field(name+'Exact').value=draft[name];
   }
   apply();
  };
  form.onsubmit=event=>{event.preventDefault();if(draft){saved=normalize(draft);persist();}cancel();get('quickLayoutOpen').focus();};
  for(const button of bar.querySelectorAll('[data-quick-view]'))button.onclick=()=>{
   const view=button.dataset.quickView;
   if(!(compact&&saved.view==='both'&&view!=='both'))saved.view=view;
   if(view!=='both')saved.fallback=view;
   if(draft){draft.view=saved.view;draft.fallback=saved.fallback;}
   persist();
   focus='';apply();
  };
  get('quickFocus').onchange=event=>{
   focus=event.target.value;event.target.value='';
   apply();if(focus)get('quickFocusExit').focus();
  };
  get('quickFocusExit').onclick=()=>{focus='';apply();get('quickFocus').focus();};
  bar.addEventListener('keydown',event=>{if(event.key==='Escape'&&focus)get('quickFocusExit').click();});
  const splitter=get('quickSplitter');
  function resize(value,save){const next=normalize({...saved,ratio:value}).ratio;if(draft)draft.ratio=next;else saved.ratio=next;apply();if(save&&!draft)persist();}
  splitter.onpointerdown=e=>{if(e.button!==0)return;drag=e.pointerId;splitter.setPointerCapture(drag);e.preventDefault();};
  splitter.onpointermove=e=>{if(drag!==e.pointerId)return;const box=workspace.getBoundingClientRect();resize(100*(e.clientX-box.left)/Math.max(1,box.width),false);};
  splitter.onlostpointercapture=e=>{if(drag===e.pointerId){drag=null;if(!draft)persist();}};
  splitter.onkeydown=e=>{if(!['ArrowLeft','ArrowRight'].includes(e.key))return;e.preventDefault();resize((draft||saved).ratio+(e.key==='ArrowLeft'?-2:2),true);};
  new ResizeObserver(entries=>{const width=entries[0].contentRect.width;if(width){compact=width<660;apply();}}).observe(workspace);
  apply();
  return {
   account(key){if(account===key)return;if(dialog.open)cancel();account=key;focus='';try{saved=normalize(JSON.parse(localStorage.getItem('refoum-quick-layout:'+key)||'{}')||{});}catch{saved=normalize();}apply();},
   metrics(beds,queue,now){
    const near=beds.reduce((count,bed)=>count+(bed.therapies||[]).filter(t=>t.status==='running'&&t.deadlineAt>now&&t.deadlineAt<=now+120000).length,0);
    get('quickWaitCount').textContent='대기 '+queue.length;
    get('quickBedCount').textContent='베드 '+beds.filter(b=>b.visitId).length+'/'+beds.length;
    get('quickNearCount').textContent='2분 내 종료 '+near+'건';
   },
   offline(){get('quickWaitCount').textContent='대기 —';get('quickBedCount').textContent='베드 —';get('quickNearCount').textContent='종료 —';}
  };
 }
 const api={normalize,signature,tracker,setup};
 if(typeof module==='object')module.exports=api;else root.PTQuickLayout=api;
})(typeof globalThis==='object'?globalThis:this);
