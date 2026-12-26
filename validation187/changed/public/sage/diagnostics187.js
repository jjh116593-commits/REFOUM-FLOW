/* A staff-only speaker check. Never enqueue an announcement or touch the treatment audio queue. */
(()=>{
'use strict';
const doc=document,$=s=>doc.querySelector(s),path='/api/diagnostics187';
const desc={ready:'소리 준비',muted:'음소거',gesture:'화면 클릭 필요',locked:'자리비움',busy:'업무 알림 중',offline:'연결 끊김',unknown:'확인 필요',failed:'재생 실패',started:'재생 시작',silent:'화면만 확인',heard:'청취 확인',expired:'답변 없음',disconnected:'연결 끊김',cancelled:'점검 취소',sender:'발신 창 종료'};
const place=id=>id==='therapy'?'물리치료실':'안내데스크';
const el=(tag,text='',cls='')=>{const n=doc.createElement(tag);n.className=cls;n.textContent=text;return n};
function btn(label,fn,cls=''){
 const b=el('button',label,cls);b.type='button';
 b.onclick=ev=>{ev.stopPropagation();fn()};return b;
}
function stack(...nodes){const n=el('div','','rf187row');n.append(...nodes);return n}
let ctx,dialog,tip,deadline,feedback,listArea,head,nowTest,busy,waiting,closeSignal,updateTimer,metrics=[],drop=0,metricView,disconnects=[],currentTone;
const locked=()=>doc.body?.classList.contains('work19-locked')||!!$('dialog.room-away[open]');
const online=()=>!!ctx?.channel&&ctx.c.source.readyState===1;
function volume(){try{return Math.min(1,Math.max(0,Number(ctx.c.sound())))||0}catch{return 0}}
function check(){
 if(locked())return 'locked';
 if(!volume())return 'muted';
 const audio=window.RF186?.audio?.();
 return audio?.state==='running'?'ready':window.AudioContext?'gesture':'unknown';
}
function status(){
 const expected=window.__REFOUM_UNIFIED_CONTEXT__?.station;
 return {foreground:!doc.hidden,health:check(),mismatch:['therapy','frontdesk'].includes(expected)&&expected!==ctx.c.station};
}
function post(action,data={}){
 const session=ctx,channel=session?.channel;
 if(!online())return Promise.reject(Error('수신 화면에 연결한 후 다시 확인하세요.'));
 return session.c.api(path,{action,channel,...data}).then(v=>{
  if(ctx!==session||ctx.channel!==channel)throw Error('수신 연결이 바뀌었습니다.');
  return v;
 });
}
function refresh(){
 if(!ctx||!online())return;
 const c=ctx,s=status(),key=JSON.stringify(s);
 if(c.last===key)return;
 c.last=key;
 if(s.health==='locked'){clearTip();dialog?.close()}
 post('health',{...s,device:c.device}).then(info=>{
  c.unit=info.unit;c.offset=info.now-Date.now();
  if(dialog?.open){title();if(!c.roster)load()}
 }).catch(()=>{c.last='';if(dialog?.open)msg('연결 상태 확인 실패 · 새로고침해 주세요.')});
}
function schedule(){if(ctx){clearTimeout(updateTimer);updateTimer=setTimeout(refresh,180)}}
function msg(value){if(feedback)feedback.textContent=value}
function clearTip(){
 clearTimeout(deadline);tip?.remove();tip=waiting=null;
}
function tone(){
 const state=check();
 if(state!=='ready')return state;
 if(window.speechSynthesis?.speaking||$('.queue-call-card, #alarmModal[open], .rf186box .r186ticket[data-kind=sent]'))return 'busy';
 try{
  const audio=RF186.audio(),t=audio.currentTime,g=audio.createGain(),o=audio.createOscillator();
  g.gain.setValueAtTime(.0001,t);g.gain.linearRampToValueAtTime(.055*volume(),t+.02);
  g.gain.exponentialRampToValueAtTime(.0001,t+.4);
  o.frequency.setValueAtTime(630,t);o.frequency.setValueAtTime(848,t+.14);
  o.connect(g);g.connect(audio.destination);currentTone=o;
  o.onended=()=>{o.disconnect();g.disconnect();if(currentTone===o)currentTone=null};
  o.start(t);o.stop(t+.42);return 'started';
 }catch{return 'failed'}
}
function prompt(info){
 if(waiting===info.id||Date.now()+ctx.offset>info.when+info.ttl)return;
 clearTip();waiting=info.id;
 if(locked()){waiting=null;post('display',{id:info.id,tone:'locked'}).catch(()=>{});return}
 const box=tip=el('aside','','rf187tip');
 box.setAttribute('role','status');
 const note=el('small','실제 호출과 별도로 소리를 점검합니다.');
 const answer=async reply=>{
  if(tip!==box||locked())return;
  const all=box.querySelectorAll('button');all.forEach(b=>b.disabled=true);
  try{await post('answer',{id:info.id,reply});if(tip===box)clearTip()}
  catch{note.textContent='응답을 확인하지 못했습니다. 상대방에게 확인하세요.';all.forEach(b=>b.disabled=false)}
 };
 box.append(stack(el('strong','직원용 소리 점검 · '+place(info.station)+' '+info.short),btn('닫기',clearTip)),note,
   stack(btn('들렸어요',()=>answer('heard'),'rf187fill'),btn('화면만 떴어요',()=>answer('silent'))));
 const host=doc.querySelector('dialog[open].rf187box')||doc.querySelector('dialog[open]')||doc.body;
 host.append(box);
 deadline=setTimeout(clearTip,Math.max(1,Math.min(info.ttl,info.when+info.ttl-Date.now()-ctx.offset)));
 const played=tone();
 note.textContent='점검음 '+desc[played]+' · 실제로 들렸는지 알려 주세요.';
 post('display',{id:info.id,tone:played}).catch(()=>{note.textContent='연결 상태를 확인하세요. 청취 결과는 직접 선택하세요.'});
}
function result(t){
 if(nowTest?.id===t.id&&(nowTest.closed||nowTest.displayMs!==null&&t.displayMs===null))return;
 nowTest=t;clearTimeout(closeSignal);
 if(!t.closed)closeSignal=setTimeout(()=>{
  if(nowTest===t)result({...t,closed:'expired'});
 },Math.max(50,Math.min(46000,t.expires-Date.now()-(ctx?.offset||0)+250)));
 if(!dialog?.open)return;
 title();
 const shown=t.displayMs!=null&&t.tone!=='locked';
 const audio=t.tone?desc[t.tone]:'미확인';
 const response=t.reply?desc[t.reply]:t.closed?(desc[t.closed]||'점검 종료')+' · 청취 미확인':'답신 대기';
 const rows=[el('strong',place(t.station)+' · '+(t.short||ctx.roster?.devices.find(r=>r.unit===t.peer)?.short||'점검 대상')),
  el('span','화면 '+(shown?'도착 ('+t.displayMs+'ms)':'도착 미확인')+' · 소리 '+audio),el('strong',response)];
 if(!t.closed)rows.push(btn('점검 취소',()=>post('cancel',{id:t.id}).catch(()=>msg('상대에게 직접 확인하세요.'))));
 feedback.replaceChildren(...rows);
 feedback.dataset.attention=String(!!(t.closed&&t.reply!=='heard'));
 for(const b of listArea.querySelectorAll('[data-rf187-test]'))b.disabled=!t.closed;
 if(t.closed)void load(true);
}
function title(){
 if(!head||!ctx)return;
 const s=status();
 head.textContent=place(ctx.c.station)+' · 이 화면 '+ctx.device.slice(-6).toUpperCase()+' · '+(!online()?'연결 끊김':s.mismatch?'수신 장소 불일치':desc[s.health]);
}
function stats(){
 if(!metricView)return;
 const recent=Date.now()-900000;
 metrics=metrics.filter(v=>v.time>=recent);
 disconnects=disconnects.filter(t=>t>=recent);
 const summary=kind=>{
  const data=metrics.filter(v=>v.kind===kind).map(v=>v.ms).sort((a,b)=>a-b);
  return data.length?data.length+'건 · 95백분위 '+data[Math.ceil(data.length*.95)-1]+'ms':'측정 전';
 };
 const pending=window.RF186?.rows().filter(r=>r.status==='sent'&&!r.receivedAt&&Date.now()+ctx.offset-r.calledAt>=15000).length||0;
 metricView.replaceChildren(el('summary','최근 15분 · 연결 복구 '+disconnects.length+'회'),
  el('p','입실 요청부터 데스크 수신 확인까지 '+summary('receipt')),
  el('p','답신 수신부터 치료실 화면 갱신까지 '+summary('paint')),
  el('p','현재 15초 이상 수신 미확인 '+pending+'건 · 이 화면에서 확인한 최근 100개 표본입니다. 환자 정보는 저장하지 않습니다.'));
}
function timing(before,next){
 if(!before||!ctx||ctx.c.station!=='therapy')return;
 const start=performance.now(),session=ctx;
 let changed=false;
 const prev=new Map(before.rows.map(r=>[r.queueId,r]));
 for(const r of next.rows){
  const old=prev.get(r.queueId);
  if(!old)continue;
  const elapsed=r.receivedAt-r.calledAt;
  if(r.receivedAt&&r.receivedAt!==old.receivedAt&&elapsed>=0&&elapsed<=900000)metrics.push({kind:'receipt',ms:elapsed,time:Date.now()});
  if(old.status==='sent'&&['moving','away'].includes(r.status))changed=true;
 }
 if(changed&&!doc.hidden)requestAnimationFrame(()=>requestAnimationFrame(()=>{
  if(ctx===session&&!doc.hidden){metrics.push({kind:'paint',ms:Math.round(performance.now()-start),time:Date.now()});metrics=metrics.slice(-100)}
 }));
 if(metrics.length>100)metrics=metrics.slice(-100);
}
async function send(row){
 if(busy||nowTest&&!nowTest.closed)return;
 busy=true;nowTest=null;const c=ctx;
 msg('점검 요청 전송 중…');
 try{
  const response=await post('test',{station:row.station,target:row.unit});
  result({...response,short:row.short});
 }catch(e){if(ctx===c)msg(e.message)}
 finally{busy=false}
}
function render(){
 if(!dialog?.open||!ctx.roster)return;
 const data=ctx.roster;
 listArea.replaceChildren();
 const attention=r=>r.conflict||r.health!=='ready'||r.last&&r.last.outcome!=='heard';
 const peers=data.devices.filter(d=>d.unit!==data.unit);
 const target=peers.filter(r=>r.station!==data.station&&r.health!=='offline');
 if(!target.length)listArea.append(el('p',place(data.station==='therapy'?'frontdesk':'therapy')+' 수신 화면에 연결해 주세요. 양쪽 수신 장소가 달라야 합니다.'));
 if(peers.length)listArea.append(el('b','다른 수신 화면 '+peers.length+'개 · 확인 필요 '+peers.filter(attention).length+'개'));
 for(const r of peers.sort((a,b)=>Number(!!attention(b))-Number(!!attention(a)))){
  const title=el('strong',place(r.station)+' · '+r.short);
  const text=r.conflict?'수신 장소 불일치':desc[r.health];
  const detail=el('small',text+(r.last?' · 최근 '+(desc[r.last.outcome]||'확인 필요'):''));
  const wrap=el('div');wrap.append(title,detail);
  const box=stack(wrap);box.classList.add('rf187device');box.dataset.attention=String(!!attention(r));
  if(r.station!==data.station&&!r.conflict&&!['offline','locked'].includes(r.health)){
   const b=btn('테스트 요청',()=>send(r),'rf187fill');
   b.dataset.rf187Test='';b.disabled=Boolean(nowTest&&!nowTest.closed);box.append(b);
  }else if(r.station===data.station)box.append(el('small','같은 장소'));
  listArea.append(box);
 }
 if(data.devices.find(d=>d.unit===data.unit)?.conflict)head.textContent+=' · 수신 장소 불일치';
 stats();
}
async function load(quiet=false){
 if(!ctx||!dialog?.open)return;
 const c=ctx;
 title();refresh();
 if(!online()){listArea.replaceChildren(el('p','연결 끊김 · 수신 장소와 로그인 상태를 확인하세요.'));return}
 if(!c.unit){listArea.replaceChildren(el('p','수신 화면 연결 중…'));return}
 if(!quiet&&!nowTest)msg('서버 연결 정상 · 상대 PC를 선택하세요.');
 try{
  const data=await post('list');
  if(c===ctx&&dialog?.open){c.roster=data;render()}
 }catch(e){if(c===ctx&&dialog?.open)listArea.replaceChildren(el('p',e.message))}
}
function show(){
 if(!ctx||locked())return;
 if(dialog?.open){load();return}
 const box=dialog=el('dialog','','rf187box');
 box.setAttribute('aria-label','양방향 호출 점검');
 head=el('p','','rf187device');listArea=el('div','','rf187list');feedback=el('section','','rf187notice');
 feedback.setAttribute('role','status');metricView=el('details');
 const settings=btn('수신 설정',()=>{
  box.close();
  const menu=$('#workCallStatus')||$('button[aria-label="환경설정"]');
  if($('#modal[data-kind="work-call-settings"][open]'))$('#callVolume')?.focus();
  else if($('#quick-settings-title'))$('.settings-tabs [data-tab="function"]')?.click();
  else if(menu)menu.click();else $('#audio')?.focus();
 });
 box.append(stack(el('strong','양방향 호출 점검','rf187title'),btn('닫기',()=>box.close())),
  head,stack(settings,btn('새로고침',()=>{ctx.last='';load()})),feedback,listArea,
  el('small','대상 PC에 직원용 점검음만 보냅니다. 45초 이내 답변이 없으면 미확인으로 표시합니다. 기기 번호는 브라우저별로 다릅니다.'),metricView);
 box.onclose=()=>{box.remove();if(dialog===box)dialog=null};
 doc.body.append(box);box.showModal();
 const prior=nowTest;
 if(prior){nowTest=null;result(prior)}
 if(!prior?.closed)load();
}
function attach(){
 if(!ctx)return;
 function add(host,where,cls='btn small'){
  if(!host||host.querySelector('.rf187entry'))return;
  const b=btn('양방향 점검',show,cls+' rf187entry');
  host.insertBefore(b,where||null);
 }
 const volume=$('#modal[open] .volume-box');
 if(volume)add(volume.parentNode,volume);
 const quick=$('.settings-form .appearance-controls');
 if(quick)add(quick,quick.firstChild,'row-call');
 const menu=$('dialog.d18box[open] .pcTabs');
 if(menu&&!menu.closest('dialog')?.querySelector('.rf187entry'))add(menu,menu.firstChild);
 const single=$('dialog.d18box[open] .d18status');
 if(single&&!single.closest('.fleet183')&&!single.closest('dialog').querySelector('.rf187entry'))add(single.parentNode,single);
 const sound=$('#audio');
 if(sound)add(sound.parentNode,sound.nextSibling);
}
function stop(){
 clearTimeout(deadline);clearTimeout(closeSignal);clearTimeout(updateTimer);
 if(ctx)ctx.abort.abort();
 try{currentTone?.stop()}catch{}
 dialog?.close();clearTip();ctx=nowTest=feedback=metricView=head=listArea=null;
 doc.querySelectorAll('.rf187entry').forEach(el=>el.remove());
 metrics=[];disconnects=[];drop=0;
}
function connect(c,device){
 stop();
 let id;
 try{
  id=localStorage.getItem('rf180-browser-id');
  if(!/^[a-f0-9]{24}$/.test(id)){
   id=Array.from(crypto.getRandomValues(new Uint8Array(12)),x=>x.toString(16).padStart(2,'0')).join('');
   localStorage.setItem('rf180-browser-id',id);
  }
 }catch{id=device}
 const session=ctx={c,device:id,abort:new AbortController(),offset:0};
 const signal=session.abort.signal;
 c.source.addEventListener('diag187',ev=>{
  if(session!==ctx)return;
  try{
   const data=JSON.parse(ev.data);
   if(data.kind==='hello'){
    if(drop){disconnects.push(Date.now());disconnects=disconnects.slice(-100)}
    drop=0;session.channel=data.channel;session.unit=null;session.last='';session.roster=null;
    refresh();attach();
   }else if(data.kind==='prompt')prompt(data);
   else if(data.kind==='clear'&&data.id===waiting)clearTip();
   else if(data.kind==='result')result(data);
  }catch{}
 },{signal});
 c.source.addEventListener('error',()=>{
  drop=Date.now();session.channel='';clearTip();title();
  if(nowTest&&!nowTest.closed)result({...nowTest,closed:'disconnected'});
  if(dialog?.open)load();
 },{signal});
 attach();
}
doc.addEventListener('click',ev=>{
 if(!ctx||ev.target.closest('.rf187tip,.rf187box'))return;
 const b=ev.target.closest('button,[role=button]');
 if(b&&(b.matches('#workCallStatus,[data-action="work-call-settings"],[data-tab],.s-pc,[aria-label="환경설정"]')||b.closest('#modal[open],dialog.d18box')||/PC (점검|관리)|호출 설정|환경설정/.test(b.textContent))){
  setTimeout(attach,40);
  if(b.matches('.s-pc')||/PC (점검|관리)/.test(b.textContent))setTimeout(attach,700);
 }
 if(ctx.last?.includes('gesture')||ev.target.closest('#audio,[data-action*="call"],.settings-form'))schedule();
},true);
doc.addEventListener('input',e=>{if(e.target.id==='callVolume'||e.target.closest('.volume-box'))schedule()});
doc.addEventListener('visibilitychange',schedule);
doc.addEventListener('pointerdown',()=>{if(ctx?.last?.includes('gesture'))schedule()},true);
window.addEventListener('pageshow',schedule);
window.addEventListener('focus',schedule);
navigator.mediaDevices?.addEventListener('devicechange',()=>{
 if(ctx){ctx.last='';schedule();if(dialog?.open)msg('출력 장치가 변경되었습니다. 다시 점검하세요.')}
});
window.RF187={show,connect,stop,refresh,timing};
})();
