/* FLOW 1.8.0 · display preferences are local to the signed-in account.
   Only authenticated, same-origin requests leave this client. */
(()=>{
 'use strict';
 const $=(s,el=document)=>el.querySelector(s),$$=(s,el=document)=>Array.from(el.querySelectorAll(s));
 const esc=x=>String(x??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 const groups={therapy:'물리치료실',frontdesk:'안내데스크',manual:'도수치료실',radiology:'방사선실'};
 const title=s=>groups[s]||'기타';
 const clock=t=>t?new Date(t+32400000).toISOString().slice(11,16):'–';
 const stamp=t=>t?new Date(t+32400000).toISOString().slice(5,16).replace('T',' '):'기록 없음';
 const fmt=n=>String(n).padStart(2,'0'),hms=s=>fmt(Math.floor(s/60))+':'+fmt(s%60);
 const storage=(k,v)=>{try{if(v!==undefined)localStorage.setItem(k,v);return localStorage.getItem(k)}catch{return null}};
 const cache=(el,html)=>{if(el&&el._x!==html){el.innerHTML=html;el._x=html;}};
 const prefsKey=id=>'rf-180-display:'+id;
 let who=null,model=null,kind='web',station='',pulse=null,failure='',pref={},interval=null,epoch=0,polling=false;
 let panel,section='',body,page=0,room='',controller,lastNotice='',lastRead=[],messageId='',lastText='',connectedAt=0;
 const reminded=new Map();
 const uuid=()=>crypto.randomUUID?.()||'10000000-1000-4000-8000-100000000000'.replace(/[018]/g,c=>
  (Number(c)^crypto.getRandomValues(new Uint8Array(1))[0]&15>>Number(c)/4).toString(16));
 const device=storage('rf-device-180')||storage('rf-device-180',uuid())||uuid();
 const layout=id=>{
  if(!id)return {};
  if(id===who?.id)return pref;
  let p;try{p=JSON.parse(storage(prefsKey(id))||'{}')}catch{}
  return {width:Number.isInteger(p?.width)&&p.width>=240&&p.width<=520?p.width:0,sort:!!p?.sort,compact:!!p?.compact};
 };
 const button=(act,label,extra='')=>'<button type="button" data-x="'+act+'" '+extra+'>'+esc(label)+'</button>';
 const msg=t=>'<p class="xhint">'+esc(t)+'</p>';
 const range=(n,label)=>'<progress value="'+Math.min(100,Math.max(n,0))+'" max="100" aria-label="'+esc(label)+'"></progress>';
 async function request(op,payload={},path='/api/operations180'){
  const session=epoch;
  const timer=AbortSignal.timeout(8500);
  const r=await fetch(path,{method:'POST',credentials:'same-origin',cache:'no-store',signal:timer,headers:{'Content-Type':'application/json','X-Care-Version':'1.9.173'},
   body:JSON.stringify(path==='/api/operations180'?{...payload,op,account:who?.id}:payload)});
  const v=await r.json().catch(()=>null);
  if(session!==epoch)throw Error('계정이 변경되었습니다.');
  if(!r.ok||!v){
   if(r.status===401){stop();throw Error('세션 종료 · 다시 로그인하세요.');}
   throw Error(typeof v?.error==='string'?v.error:r.status===403?'접근 권한을 확인하세요.':r.status===409?'변경된 정보가 있습니다. 다시 열어 주세요.':'서버 응답 오류 '+r.status);
  }
  return v;
 }
 function describe(e){
  return e.name==='TimeoutError'?'응답 지연 · 자동 재시도 중':e instanceof TypeError?(navigator.onLine?'서버에 닿지 않습니다. 주소와 인증서를 확인하세요.':'네트워크 연결 끊김 · 자동 재시도 중'):e.message;
 }
 function toast(text,important=false,act=''){
  let box=$('#x18alert');
  if(!box){box=document.createElement('aside');box.id='x18alert';box.className='x18';box.setAttribute('role','alert');document.body.append(box);}
  box.innerHTML='<strong>'+esc(text)+'</strong>'+(act?button(act,'열기'):'')+button('dismiss','닫기');
  box.onclick=e=>{const a=e.target.closest('button')?.dataset.x;if(a){box.remove();if(a!=='dismiss')open(a);}};
  clearTimeout(box.timer);if(!important)box.timer=setTimeout(()=>box.remove(),5500);
 }
 function cardInfo(b,rows){
  const v=model.state.visits.find(x=>x.id===b.visitId);
  const staff=model.state.staff?.find(x=>x.id===b.staffId)?.name||v?.staffName||'미배정';
  const active=rows.filter(t=>t.status==='running'&&Number.isFinite(t.deadlineAt)).sort((a,b)=>a.deadlineAt-b.deadlineAt);
  const next=active[0],eta=model.eta(rows);
  let info=b.visitId?(eta.kind==='estimated'?'종료 예상 '+clock(eta.at):eta.kind==='complete'?'치료 종료':v?.away?'자리 비움':'시간 미정'):'';
  let bar='';
  if(next){
   const sec=Math.max(0,Math.ceil((next.deadlineAt-model.now)/1000));
   info=esc(next.label)+' '+hms(sec)+' 남음';
   if(next.plannedSec>0)bar=range(sec/next.plannedSec*100,'가장 먼저 끝나는 치료의 남은 비율');
  }
  if(v?.away){info='자리 비움';bar='';}
  if(!model.synced){info='연결 확인 중';bar='';}
  return '<span class="xstaff" title="담당 치료사">담당 '+esc(staff)+'</span><span>'+info+'</span>'+bar;
 }
 function paint(board=$('#board')){
  if(!board||!model||!who)return;
  board.classList.toggle('x18compact',!!pref.compact);
  for(const card of $$('article.rb-card[data-bed]',board)){
   const b=model.state.beds.find(b=>b.id===card.dataset.bed);
   let line=$('.x18bed',card);
   if(!b||!b.visitId||card.dataset.rbView!=='standard'||card.dataset.rbCollapsed==='true'){
    if(line)line.remove();
    continue;
   }
   if(!line){
    const head=$('.rb-head',card);if(!head)continue;
    line=document.createElement('div');line.className='x18bed';head.after(line);
   }
   const rows=model.state.sessions.filter(t=>t.visitId===b.visitId&&!['cancelled','removed'].includes(t.status));
   const info=cardInfo(b,rows);
   cache(line,info);
   line.classList.toggle('x18compactTitle',model.label(b).length<=2&&!$('progress',line)&&model.synced&&line.textContent.endsWith('시간 미정'));
   if(line.classList.contains('x18compactTitle')){
    const head=$('.rb-head',card),chip=$('.rb-bed-name',head);
    if(chip)line.style.left=(chip.getBoundingClientRect().right-card.getBoundingClientRect().left+7)+'px';
   }else line.style.left='';
  }
 }
 function estimates(){
  const s=model.state,empty=model.beds.filter(b=>!b.visitId&&(b.readiness||'ready')==='ready');
  const upcoming=[];
  for(const b of model.beds){
   if(!b.visitId||s.visits.find(x=>x.id===b.visitId)?.away)continue;
   const eta=model.eta(s.sessions.filter(t=>t.visitId===b.visitId));
   if(eta.kind==='estimated'&&eta.at>=model.now)upcoming.push({id:b.id,at:eta.at,label:model.label(b)});
  }
  upcoming.sort((a,b)=>a.at-b.at);return {empty,upcoming};
 }
 function admission(form,q){
  if(!model||!form||$('.x18eta',form))return;
  const picker=$('[name=bedId]',form);if(!picker)return;
  const hint=document.createElement('small');hint.className='x18eta';hint.setAttribute('role','status');
  const update=()=>{
   const valid=picker.value&&Array.from(picker.options).some(o=>!o.disabled&&o.value===picker.value);
   hint.textContent=model?.synced?(valid?'입실 가능 예상 '+clock(model.now)+' · 현장 준비 확인':'베드 선택 시 예상 입실 시각 표시'):'연결 확인 후 배정하세요';
  };
  picker.parentElement.append(hint);picker.addEventListener('change',update);update();
 }
 function metrics(){
  const s=model.state,now=model.now;
  const queue=s.queue.filter(q=>q.status==='waiting'&&!q.away);
  const long=queue.filter(q=>now-q.createdAt>=(s.settings.waitWarningMinutes||20)*60000);
  const visits=new Set(s.visits.filter(v=>v.admittedAt&&model.day(v.admittedAt)===model.day(now)||!v.dischargedAt).map(v=>v.id));
  const work=s.sessions.filter(t=>visits.has(t.visitId)&&!['removed','cancelled'].includes(t.status));
  const done=work.filter(t=>['completed','stopped'].includes(t.status)).length;
  const available=(s.equipmentUnits||[]).filter(u=>!u.bedId&&!model.blocked(u));
  const soon=s.sessions.filter(t=>t.status==='running'&&t.deadlineAt-now<=180000&&t.deadlineAt>now);
  return {queue,long,work,done,available,soon,ratio:work.length?Math.round(100*done/work.length):0};
 }
 function dash(){
  if(!model)return;
  const parent=$('#sgTasks');if(!parent)return;
  let el=$('#x18dash');
  if(!el){
   el=document.createElement('section');el.id='x18dash';el.className='x18';el.setAttribute('aria-label','실시간 업무 요약');parent.before(el);
   el.onclick=e=>{const act=e.target.closest('button')?.dataset.x;if(act)open(act);};
  }
  const {long,available,work,done,ratio,soon}=metrics(),n=pulse?.rooms.reduce((v,r)=>v+r.unread,0)||0;
  const count=pulse?.calls.filter(x=>x.incoming&&x.canRead).length||0;
  const html='<div class="xrow"><b>오늘 치료</b><span>'+done+' / '+work.length+'건　'+ratio+'%</span></div>'+range(ratio,'오늘 치료 진행률')+
   '<div class="xmetrics">'+button('work','종료 임박 '+soon.length)+button('work','장기 대기 '+long.length,long.length?'class="xwarn"':'')+
   button('work','빈 기기 '+available.length)+button('calls','미확인 호출 '+count,count?'class="xwarn"':'')+'</div>'+
   '<div class="xstations">'+stationsHtml()+'</div><div class="xlinks">'+button('work','업무 요약')+button('rooms','부서 채팅'+(n?' '+n:''))+
   button(pulse?.admin?'admin':'settings',pulse?.admin?'운영센터':'내 화면')+'</div>';
  if(el._x!==html){
   const active=el.contains(document.activeElement)?document.activeElement.dataset.x:null;
   cache(el,html);if(active)$('[data-x="'+active+'"]',el)?.focus({preventScroll:true});
  }
 }
 function stationsHtml(){
  if(failure)return '<strong class="xwarn">'+esc(failure)+'</strong>';
  if(!pulse)return '연결 확인 중';
  return Object.keys(groups).map(k=>'<span title="'+title(k)+' · 활성 화면이 있는 기기 '+pulse.stations[k]+'대"><i class="'+(pulse.stations[k]?'xon':'')+'"></i>'+({therapy:'물리',frontdesk:'안내',manual:'도수',radiology:'방사선'})[k]+' '+pulse.stations[k]+'</span>').join('');
 }
 function work(){
  const {long,available,work,done,ratio,soon,queue}=metrics(),{empty,upcoming}=estimates();
  const jump=b=>button('bed',b.label+' · '+clock(b.at),'data-id="'+esc(b.id)+'"');
  const counts={};for(const u of available){const key=model.names[u.kind]||u.kind;counts[key]=(counts[key]||0)+1;}
  return '<h3>치료 진행률 '+ratio+'%</h3>'+range(ratio,'오늘 치료 진행률')+msg('오늘 입실과 현재 재원 기준 · 종료·중단 '+done+' / 치료 '+work.length+'건')+
   '<h3>지금 확인할 일</h3><div class="xsummary">'+button('queue','입실 대기 '+queue.length+'명 · '+(model.state.settings.waitWarningMinutes||20)+'분 이상 '+long.length+'명')+button('calls','미확인 호출 '+(pulse?.calls.filter(x=>x.canRead).length||0)+'건')+'</div>'+
   '<h3>다음 입실 예상</h3>'+(!model.synced?msg('연결 확인 중'):msg(empty.length?'지금 배정 가능 · '+empty.map(b=>model.label(b)).join(', '):upcoming.length?'가장 빠른 예상 시각 '+clock(upcoming[0].at):'확정 가능한 종료 시각이 없습니다.')+
   '<div class="xlinks">'+upcoming.map(jump).join('')+'</div>'+msg('치료 종료 기준입니다. 퇴실과 정리 시간에 따라 달라집니다.'))+
   '<h3>3분 내 종료 '+soon.length+'건</h3><div class="xlinks">'+soon.map(t=>{const b=model.state.beds.find(b=>b.visitId===t.visitId);return b?jump({id:b.id,label:model.label(b)+' '+t.label,at:t.deadlineAt}):'';}).join('')+'</div>'+
   '<h3>바로 쓸 수 있는 기기</h3>'+msg(Object.entries(counts).map(([n,v])=>n+' '+v+'대').join(' · ')||'현재 없음');
 }

 function callList(){
  const steps=['발신','기기 수신','직원 확인','처리 완료'];
  if(!pulse)return msg('서버 상태 확인 중');
  return '<div class="xstations">'+stationsHtml()+'</div>'+msg('연결은 최근 45초 내 응답한 화면 기준입니다. 1분 이상 미확인인 호출은 한 번 더 알립니다.')+
   (pulse.calls.map(x=>'<article class="xitem"><div class="xrow"><b>'+title(x.from)+' → '+title(x.to)+'</b><small>'+stamp(x.at)+'</small></div>'+
    '<div class="xsteps" aria-label="현재 상태 '+steps[x.stage]+'">'+steps.map((s,i)=>'<span class="'+(x.stage===i?'xcurrent':x.stage>i?'xpast':'')+'">'+(x.stage===i?'● ':'')+s+'</span>').join('')+'</div>'+
    '<div class="xrow"><small>'+(x.kind==='queue'?'대기 호출':'맞춤 호출')+(x.expired?' · 수신 확인 기간 경과':'')+(x.receivedAt?' · 수신 '+clock(x.receivedAt):'')+'</small>'+
    (x.canRead?button('ack','확인','data-call="'+esc(x.id)+'"'):x.canComplete?button('complete','처리 완료','data-call="'+esc(x.id)+'"'):'')+'</div></article>').join('')||msg('최근 24시간 호출이 없습니다.'))+
    msg('최근 100건까지 표시합니다. 기기 수신은 앱에서 받은 전송 확인입니다. 실제 소리 재생이나 담당자 응답은 별도로 확인하세요.');
 }
 const tabs={work:'업무',calls:'호출',rooms:'부서 채팅',settings:'화면·버전',admin:'관리'};
 function settings(){
  return (model?'<h3>내 베드 화면</h3><form data-xform="layout">'+
   '<label class="xfield">카드 최소 너비<select name="width">'+[0,240,280,320,360,400,440,480,520].map(w=>'<option value="'+w+'" '+(w===pref.width?'selected':'')+'>'+(w?w+'px':'기존 열 설정')+'</option>').join('')+'</select></label>'+
   '<label><input type="checkbox" name="sort" '+(pref.sort?'checked':'')+'> 구역별 종료 임박순으로 자동 정렬</label>'+
   '<label><input type="checkbox" name="compact" '+(pref.compact?'checked':'')+'> 빈 베드 높이 줄이기</label>'+
   msg('이 기기의 내 계정에 저장합니다. 원래 순서로 돌아가려면 정렬을 해제하세요. 기본 순서는 베드 손잡이로 바꿀 수 있습니다.')+
   '<button class="xprimary">내 설정 저장</button></form><div class="xlinks">'+button('arrange','베드 배치 설정')+button('theme','테마·글자 크기')+'</div>':'')+
   '<h3>업데이트 확인</h3><div class="xitem"><div class="xrow"><b>현재 화면　1.8.0</b><span>서버 '+esc(pulse?.build||'확인 중')+'</span></div>'+
   msg(pulse?.build==='1.8.0'&&!failure?'서버와 일치합니다.':'서버 버전을 확인하고 업무 저장 후 다시 열어 주세요.')+button('check','다시 확인')+'</div>'+
   '<h3>1.8.0 변경 사항</h3>'+msg('치료 잔여 시간과 입실 예상, 호출 수신 단계, 실시간 업무 요약, 운영센터, 부서 채팅, 개인 화면 설정, 업데이트 안내')+
   msg('서버 프로그램만 교체합니다. 기존 Windows 실행 파일과 통신 규격 1.9.173은 유지됩니다. 설치 후 앱은 완전히 종료하고 다시 열어 주세요.');
 }
 function devices(v){return v.devices.map(d=>'<div class="xdevice"><b>'+esc(d.name)+' · '+title(d.station)+'</b><span>'+(d.online?'● 연결':'○ 응답 없음')+'</span><small>'+esc(d.device)+' · '+(d.kind==='signal'?'SIGNAL':'업무 화면')+' '+esc(d.version||'버전 미확인')+(d.native?' · 설치 '+esc(d.native):'')+'</small><small>'+clock(d.at)+'</small></div>').join('');}
 function admin(v){
  const s=v.focus.schedule,days=s?.days||[1,2,3,4,5],disabled=s?'checked':'';
  const users=v.users.filter(u=>u.canChat&&u.role!=='owner');
  const deviceList='<div class="xdeviceRows">'+devices(v)+'</div>';
  return '<h3>서버 운영센터</h3><div class="xitem"><div class="xrow"><b>서버 '+esc(v.build)+' · 실행 중</b><span id="x18active">연결 '+v.devices.filter(d=>d.online).length+'화면</span></div>'+
   '<p>최근 자료 백업　<span id="x18backup">'+(v.backupError?'오류 · 백업 점검 필요':stamp(v.backup))+'</span></p>'+msg('서버 연속 가동 '+Math.floor(v.uptime/60)+'분 · 한국 시간 기준')+'</div>'+
   '<details open><summary>기기별 접속과 업데이트</summary>'+deviceList+
   msg('최근 1시간 내 응답한 화면입니다. 기기 번호는 브라우저·앱 저장소 단위입니다. 원격 설치는 하지 않습니다.')+
   button('update','직원에게 1.8.0 적용 안내')+(v.update?.until>v.at?button('cancel-update','안내 종료'):'')+
   '</details><details><summary>업무집중모드 예약 · '+(s?'사용 중':'꺼짐')+'</summary>'+
   '<form data-xform="schedule"><label><input type="checkbox" name="enabled" '+disabled+'> 요일별 자동 잠금</label>'+
   '<div class="xdays">'+[1,2,3,4,5,6,0].map(i=>'<label><input type="checkbox" value="'+i+'" name="days" '+(days.includes(i)?'checked':'')+'>'+('일월화수목금토'[i])+'</label>').join('')+'</div>'+
   '<div class="xlinks"><label>시작 <input type="time" name="start" required value="'+hms(s?.start??540)+'"></label><label>종료 <input type="time" name="end" required value="'+hms(s?.end??1080)+'"></label></div>'+
   msg('한국 시간 기준입니다. 자정을 넘으면 다음 날 종료합니다. 직접 켠 잠금은 예약 종료 후에도 유지됩니다.')+
   '<button class="xprimary">예약 저장</button></form>'+button('manual',v.focus.manual?'수동 잠금 해제':'수동 잠금 켜기')+'</details>'+
   '<details><summary>전체 직원 공지</summary>'+(v.notice?.until>v.at?msg(v.notice.text)+button('cancel-notice','현재 공지 종료'):'')+
   '<form data-xform="announce"><label>업무 공지 · 환자 정보 입력 금지<textarea required name="text" maxlength="350" rows="3"></textarea></label>'+msg('발행 후 24시간 동안 접속한 직원 화면에 한 번씩 표시됩니다.')+'<button class="xprimary">공지 발행</button></form></details>'+
   '<details><summary>직원별 권한과 부서 채팅방</summary>'+ (model?button('accounts','직원 계정 · 조회 / 편집 / 호출 / 메시지 권한'):'')+
   msg('조회·호출·메시지 권한을 갖춘 직원에게만 채팅방을 지정할 수 있습니다. 새 구성원은 참여 이후 받은 대화만 볼 수 있습니다.')+
   (users.length?'<form data-xform="member"><label>직원<select name="staff">'+users.map(u=>'<option value="'+esc(u.id)+'">'+esc(u.username)+'</option>').join('')+'</select></label><div class="xrooms">'+Object.keys(groups).map(k=>'<label><input type="checkbox" name="room" value="'+k+'">'+title(k)+'</label>').join('')+'</div><button class="xprimary">참여 부서 저장</button></form>':msg('지정할 직원이 없습니다.'))+'</details>'+
   (v.damaged?msg('운영 정보 파일 점검이 필요합니다. 원본을 보존 중입니다.'):'');
 }
 function setRooms(){
  const form=$('form[data-xform=member]',body);if(!form)return;
  const user=controller.users.find(u=>u.id===form.elements.staff.value);
  for(const input of $$('[name=room]',form))input.checked=user?.rooms.includes(input.value)||false;
 }
 function drawRooms(){
  lastRead=[];
  const rooms=pulse?.rooms||[];
  if(!rooms.length){body.innerHTML=msg('참여 중인 부서가 없습니다. 서버 관리자가 운영센터에서 참여 부서를 지정할 수 있습니다.');return;}
  if(!rooms.some(r=>r.id===room))room=(rooms.find(r=>r.id===station)||rooms[0]).id;
  body.innerHTML='<div class="xlinks">'+rooms.map(r=>button('room',title(r.id)+(r.unread?' '+r.unread:''),'data-room="'+r.id+'" aria-pressed="'+(r.id===room)+'"')).join('')+
   '</div><div class="xroomtop"></div><div class="xhistory" role="log" aria-label="'+title(room)+' 대화"></div>'+
   '<form data-xform="message"><label>부서 메시지<textarea name="text" maxlength="600" required rows="2" placeholder="환자 정보는 입력하지 마세요"></textarea></label><div class="xrow">'+button('read','표시된 대화 읽음 확인','disabled')+'<button class="xprimary">보내기</button></div></form>'+msg('최근 7일 · 고정 포함 방별 100건 표시 · 전체 최대 1,200건 보관');
 }
 let roomSeq=0;
 async function messages(){
  if(section!=='rooms'||!$('.xhistory',body))return;
  const seq=++roomSeq,key=room,p=page;
  const v=await request('messages',{room:key});
  if(seq!==roomSeq||page!==p||section!=='rooms'||key!==room)return;
  const messages=v.messages,pin=messages.find(m=>m.pin),history=$('.xhistory',body);
  const near=history.scrollHeight-history.scrollTop-history.clientHeight<30;
  lastRead=messages.filter(m=>!m.read).map(m=>m.id);
  cache($('.xroomtop',body),pin?'<div class="xfixed">★ '+esc(pin.text)+'</div>':'');
  cache(history,messages.map(m=>'<article class="xitem '+(m.mine?'xmine':'')+'"><div class="xrow"><b>'+esc(m.name)+'</b><small>'+stamp(m.at)+'</small></div><p>'+esc(m.text)+'</p><div class="xrow"><small>읽음 '+m.readCount+' · 미확인 '+(m.total-m.readCount)+'</small>'+(m.canPin?button('pin',m.pin?'고정 해제':'상단 고정','data-id="'+m.id+'" data-pin="'+(!m.pin)+'"'):'')+'</div></article>').join('')||msg('첫 메시지를 남겨 보세요.'));
  if(near)history.scrollTop=history.scrollHeight;
  $('[data-x=read]',body).disabled=!lastRead.length;
 }

 function feedback(t,bad=false){
  const item=panel?.querySelector('.xfeedback');if(item){item.textContent=t;item.classList.toggle('xwarn',bad);}
 }
 function close(){if(panel?.open)panel.close();section='';page++;controller=null;if(body)body.replaceChildren();}
 function hasDraft(){
  return body&&!!$('.x18entry textarea',panel)?.value.trim();
 }
 function open(key='calls'){
  if(!who)return;
  if(!panel){
   panel=document.createElement('dialog');panel.id='x18panel';panel.className='x18';
   panel.setAttribute('aria-labelledby','x18title');
   panel.innerHTML='<header class="xrow"><b id="x18title">FLOW　업무센터</b>'+button('dismiss','닫기')+'</header><nav aria-label="업무센터 메뉴"></nav><div class="xfeedback" role="status"></div><div class="x18entry"></div>';
   document.body.append(panel);body=$('.x18entry',panel);
   panel.addEventListener('cancel',e=>{e.preventDefault();if(!hasDraft()||confirm('작성 중인 내용을 닫을까요?'))close();});
   panel.onclick=e=>{const b=e.target.closest('button[data-x]');if(!b)return;
    if(b.dataset.x==='dismiss'){if(!hasDraft()||confirm('작성 중인 내용을 닫을까요?'))close();return;}
    if(b.dataset.x==='nav'){if(!hasDraft()||confirm('작성 중인 내용을 닫을까요?'))open(b.dataset.tab);return;}
    void execute(b.dataset.x,b);
   };
   panel.onchange=e=>{if(e.target.name==='staff')setRooms();};
   panel.onsubmit=e=>{e.preventDefault();void execute(e.target.dataset.xform,e.submitter,e.target);};
  }
  if(!panel.open)panel.showModal();
  panel.classList.toggle('xsmall',kind==='signal');
  const allowed=Object.keys(tabs).filter(k=>k==='admin'?pulse?.admin:k==='work'?!!model:true);
  if(!allowed.includes(key))key='calls';
  section=key;controller=null;const n=++page;
  $('nav',panel).innerHTML=allowed.map(k=>button('nav',tabs[k],'data-tab="'+k+'" aria-pressed="'+(section===k)+'"')).join('');
  feedback(failure,!!failure);body.scrollTop=0;body._x=undefined;
  if(key==='work')body.innerHTML=work();
  if(key==='calls')cache(body,callList());
  if(key==='settings')body.innerHTML=settings();
  if(key==='rooms'){drawRooms();messages().catch(e=>{if(page===n)feedback(describe(e),true);});}
  if(key==='admin'){
   body.innerHTML=msg('관리 정보 확인 중');
   request('admin').then(v=>{if(page===n){controller=v;body.innerHTML=admin(v);setRooms();}}).catch(e=>{if(page===n)feedback(describe(e),true);});
  }
 }
 let saving=false;
 async function execute(act,b,f){
  if(saving||!who)return;
  if(act==='calls'){open('calls');return;}
  const n=page,fd=f?new FormData(f):null;
  const time=x=>{const [h,m]=x.split(':').map(Number);return 60*h+m;};
  const rev=controller?.revision;
  const send=(op,p={})=>request(op,{revision:rev,...p});
  if(['theme','arrange','accounts','queue','bed'].includes(act)){
   const fn=model?.[act==='theme'?'settings':act==='bed'?'jump':act];
   close();if(document.body.classList.contains('work-sidebar-open'))$('#workSidebarToggle')?.click();
   try{await fn?.(b.dataset.id);}catch(e){toast(describe(e));}return;
  }
  saving=true;if(b)b.disabled=true;
  try{
   if(act==='layout'){
    pref={sort:fd.has('sort'),width:Number(fd.get('width')),compact:fd.has('compact')};
    if(!storage(prefsKey(who.id),JSON.stringify(pref)))throw Error('이 기기에서 설정을 저장할 수 없습니다.');
    close();model.refresh();paint();toast('내 화면 설정을 저장했습니다.');return;
   }
   if(act==='room'){
    if(hasDraft()&&!confirm('작성 중인 내용을 닫고 다른 방으로 이동할까요?'))return;
    room=b.dataset.room;messageId='';open('rooms');return;
   }
   if(act==='message'){
    const value=fd.get('text').trim();
    if(!value)throw Error('메시지를 입력하세요.');
    if(!messageId||value!==lastText){messageId=uuid();lastText=value;}
    f.elements.text.readOnly=true;
    await request('message',{room,id:messageId,text:value});messageId='';
    if(page===n)f.reset();
   }else if(act==='pin')await request('pin',{room,id:b.dataset.id,pin:b.dataset.pin==='true'});
   else if(act==='read')await request('read',{room,ids:lastRead});
   else if(act==='member')await send('member',{id:fd.get('staff'),rooms:fd.getAll('room')});
   else if(act==='announce'){
    if(!fd.get('text').trim())throw Error('공지 내용을 입력하세요.');
    if(!confirm('모든 직원 화면에 이 공지를 표시할까요?'))return;
    await send('announce',{text:fd.get('text').trim()});
   }else if(act==='update'){
    if(!confirm('직원 화면에 현재 버전과 다시 여는 방법을 안내할까요?'))return;await send('update');
   }else if(act.startsWith('cancel-'))await send('clear',{target:act.slice(7)});
   else if(act==='schedule'||act==='manual'){
    const mode=controller.focus,params={instance:mode.instance,revision:mode.revision};
    if(act==='schedule'){
     params.schedule=fd.has('enabled')?{days:fd.getAll('days').map(Number),start:time(fd.get('start')),end:time(fd.get('end'))}:null;
     if(params.schedule&&(!params.schedule.days.length||params.schedule.start===params.schedule.end))throw Error('요일과 서로 다른 시작·종료 시각을 선택하세요.');
    }else params.enabled=!mode.manual;
    const result=await request('',params,'/api/work-focus');model?.apply(result);
   }else if(act==='ack'||act==='complete'){
    if(act==='complete'&&!confirm('이 호출을 처리 완료로 기록할까요?'))return;
    await request('',{id:b.dataset.call,action:act==='ack'?'read':'completed'},'/api/reply-operations?station='+encodeURIComponent(station));
   }
   if(n!==page)return;
   if(section==='admin'){open('admin');feedback('저장했습니다.');}
   else if(section==='rooms'){await messages();feedback('반영했습니다.');}
   else if(act==='check'){
    await poll();if(n===page){open('settings');feedback(failure||'서버 확인 완료',!!failure);}
   }else {feedback('반영했습니다.');await poll();}
  }catch(e){if(n===page)feedback(describe(e),true);}
  finally{if(b)b.disabled=false;if(f?.elements.text)f.elements.text.readOnly=false;saving=false;}
 }
 function mount(){
  if(kind==='web'){dash();paint();return;}
  if($('#x18quick'))return;
  const header=$('#work .titlebar:not([hidden])');
  if(!header)return;
  const b=document.createElement('button');b.id='x18quick';b.type='button';b.textContent='업무';
  b.title='호출 및 부서 채팅';b.onclick=()=>open('calls');
  const tools=$('.title-tools',header);if(tools)tools.before(b);else header.append(b);
 }
 function notices(r){
  const key='rf18-notice:'+who.id+':'+kind;
  const current=$('#x18notice');
  if(current&&current.dataset.id!==r.notice?.id&&current.dataset.id!==r.update?.id)current.close();
  const item=[r.notice,r.update].find(x=>x&&x.id!==storage(key+(x.build?'update':'notice'))&&x.id!==lastNotice);
  if(!item||$('#x18notice')||document.hidden)return;
  const pop=document.createElement('dialog');pop.id='x18notice';pop.dataset.id=item.id;pop.className='x18';
  pop.setAttribute('aria-label',item.build?'업데이트 안내':'전체 직원 공지');
  pop.innerHTML='<h2>'+(item.build?'FLOW '+esc(item.build)+' 적용 안내':'전체 직원 공지')+'</h2><small>'+stamp(item.at)+'</small><p>'+esc(item.build?'업무를 저장한 뒤 웹은 Ctrl+F5를 누르세요. 설치 앱은 트레이에서 완전히 종료하고 다시 열어 주세요. 직원 PC에 설치 파일은 필요하지 않습니다.':item.text)+'</p>'+button('dismiss','확인');
  pop.onclick=e=>{if(e.target.closest('button'))pop.close('ack');};
  pop.onclose=()=>{if(pop.returnValue==='ack'){lastNotice=item.id;storage(key+(item.build?'update':'notice'),item.id);}pop.remove();};
  document.body.append(pop);pop.showModal();
 }
 async function poll(){
  if(!who||polling)return;
  polling=true;const session=epoch,st=station;
  try{
   const r=await request('pulse',{station:st,kind,device,version:'1.8.0',native:window.__REFOUM_UNIFIED_CONTEXT__?.installedBuild});
   if(session!==epoch||st!==station)return;
   if(r.id!==who.id){stop();return;}
   const previous=failure;
   pulse=r;failure='';connectedAt=Date.now();mount();
   const q=$('#x18quick'),unread=r.rooms.reduce((n,m)=>n+m.unread,0);
   if(q){q.textContent=unread?'업무 •':'업무';q.title='호출 · 부서 채팅 · 안 읽은 메시지 '+unread+'건';q.classList.remove('xdisconnected');}
   if(previous){feedback('다시 연결했습니다.');if(!panel?.open)toast('서버에 다시 연결했습니다.');}
   if(section==='calls')cache(body,callList());
   if(section==='work'&&!body.contains(document.activeElement))cache(body,work());
   if(section==='rooms'){
    if(!r.rooms.some(x=>x.id===room)){room='';drawRooms();}
    const choices=$('.xlinks',body);
    if(choices){
     for(const b of $$('[data-room]',choices))if(!r.rooms.some(x=>x.id===b.dataset.room))b.remove();
     for(const x of r.rooms){
      const b=$('[data-room="'+x.id+'"]',choices),label=title(x.id)+(x.unread?' '+x.unread:'');
      if(b)b.textContent=label;
      else choices.insertAdjacentHTML('beforeend',button('room',label,'data-room="'+x.id+'" aria-pressed="false"'));
     }
    }
    if(!saving)await messages();
   }
   if(section==='admin'&&!r.admin)close();
   if(section==='admin'&&r.admin&&controller&&$('.xdeviceRows',body)){
    const current=page,v=await request('admin');
    if(page===current&&controller){
     cache($('.xdeviceRows',body),devices(v));
     $('#x18active',body).textContent='연결 '+v.devices.filter(d=>d.online).length+'화면';
     $('#x18backup',body).textContent=v.backupError?'오류 · 백업 점검 필요':stamp(v.backup);
     if(v.revision!==controller.revision||v.focus.revision!==controller.focus.revision)feedback('다른 창에서 변경했습니다. 관리 탭을 다시 선택해 주세요.');
    }
   }
   if(r.build!=='1.8.0')toast('새 버전 '+r.build+' · 업무 저장 후 다시 열어 주세요.',true,'settings');
   notices(r);
   for(const [id,until] of reminded)if(until<=r.at)reminded.delete(id);
   const overdue=r.calls.find(x=>x.reminder&&!reminded.has(st+':'+x.id));
   if(overdue&&!document.hidden&&!$('#x18alert')&&!$('dialog[open]')){
    const v=await request('claim',{station:st,id:overdue.id});
    if(session===epoch&&st===station){
     reminded.set(st+':'+overdue.id,r.at+600000);
     if(v.show)toast(title(overdue.from)+' 미확인 호출 · 1분 경과',true,'calls');
    }
   }
  }catch(e){
   if(session!==epoch)return;
   failure=describe(e);feedback(failure,true);
   const q=$('#x18quick');if(q){q.textContent='재시도';q.title=failure;q.classList.add('xdisconnected');}
   if(model)dash();
  }finally{if(session===epoch)polling=false;}
 }
 function stop(){
  epoch++;page++;clearInterval(interval);interval=null;who=null;model=null;polling=false;pulse=null;pref={};failure='';connectedAt=0;
  close();panel?.remove();body=null;panel=null;room='';lastRead=[];lastText='';messageId='';lastNotice='';reminded.clear();
  for(const el of $$('#x18alert,#x18dash,#x18notice,#x18quick,.x18bed'))el.remove();
 }
 function connect(u,type,st,m){
  if(!u?.id)return;
  if(who?.id!==u.id){stop();pref=layout(u.id);who=u;kind=type;}
  model=m;const changed=station!==st;station=Object.hasOwn(groups,st)?st:'therapy';
  mount();
  if(!interval){interval=setInterval(poll,9000);void poll();}
  else if(changed)void poll();
 }
 window.addEventListener('online',poll);
 document.addEventListener('visibilitychange',()=>{if(!document.hidden&&Date.now()-connectedAt>4500)void poll();});
 window.Flow180=Object.freeze({web:(u,m)=>connect(u,'web',m.station,m),signal:(u,st)=>connect(u,'signal',st,null),paint,admission,layout,open,stop});
})();
