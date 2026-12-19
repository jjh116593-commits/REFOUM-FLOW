/* Staff workspace. Content stays within the staff session. */
(() => {
'use strict';
if(window.RFSocial180)return;
const route='/api/staff/social180';
let me='',db=null,preferences={},dialog,pane='lounge',thread=null,busy=false,latest=0,dirty=false;
let toast,reminderTimer,eligible=false,nearby=[],attachment,restoreTask,handButton,seenReminders=new Set(),drafts=new Map();
const tabs={lounge:'라운지',tasks:'업무 요청',board:'게시판',meal:'점심 주문',chat:'채팅 도구',mine:'내 메모'};
const esc=v=>String(v??'').replace(/[<>&"']/g,c=>({'<':'&lt;','>':'&gt;','&':'&amp;','"':'&quot;',"'":'&#39;'}[c]));
const time=t=>new Date(t).toLocaleString('ko-KR',{month:'numeric',day:'numeric',hour:'2-digit',minute:'2-digit',hour12:false});
const won=n=>n.toLocaleString('ko-KR')+'원';
const rnd=()=>crypto.randomUUID?.()||Array.from(crypto.getRandomValues(new Uint8Array(16)),(b,i)=>([4,6,8,10].includes(i)?'-':'')+b.toString(16).padStart(2,'0')).join('');
const q=(sel,node=dialog)=>node?.querySelector(sel);
const items=(kind)=>db?.rows.filter(r=>r.kind===kind)||[];
const name=key=>esc(db.people.find(i=>i.id===key)?.name||'이전 직원');
const mine=r=>db.owner||r.by===me;
const tasks=()=>items('task').filter(r=>!r.done);
const blocked=()=>document.documentElement.dataset.m180Cover==='true'||document.body?.classList.contains('work19-locked')||document.querySelector('#work19Away[open]')||!me;
const muted=k=>Boolean(preferences[{chat:'muteLive',notes:'muteNotes',board:'muteBoard'}[k]]);
const empty=t=>'<p class="s18empty">'+t+'</p>';
const button=(act,name,key='',cls='')=>'<button type="button" class="'+cls+'" data-go="'+act+'" data-key="'+esc(key)+'">'+name+'</button>';
const submit=(label)=>'<button type="submit" class="s18main">'+label+'</button>';
const heading=(title,extra='')=>'<div class="s18row"><h3>'+title+'</h3>'+extra+'</div>';
const caption=t=>'<p class="s18sub">'+t+'</p>';
const unit=(title,body,css='')=>'<article class="s18unit '+css+'">'+heading(title)+body+'</article>';
const opts=(choices,v)=>choices.map(([k,t])=>'<option value="'+esc(k)+'" '+(String(v)===String(k)?'selected':'')+'>'+esc(t)+'</option>').join('');
const picker=(v=me)=>'<select name="assignee" aria-label="담당자">'+opts(db.people.map(p=>[p.id,p.name]),v)+'</select>';
const textBox=(ph,n=500,v='')=>'<textarea name="text" rows="2" placeholder="'+ph+'" aria-label="'+ph+'" required maxlength="'+n+'">'+esc(v)+'</textarea>';
const detail=(title,b,open=false)=>'<details class="s18unit" '+(open?'open':'')+'><summary>'+title+'</summary>'+b+'</details>';
const form=(action,body,id='')=>'<form data-kind="'+action+'" data-id="'+esc(id)+'">'+body+'</form>';
const badge=t=>'<span class="s18tag">'+t+'</span>';
const deleteBtn=r=>mine(r)?button('delete','삭제',r.id,'s18muted'):'';
const rowText=r=>'<p class="s18text">'+esc(r.text)+'</p>';
function newButton(doc,txt,handler,title=''){
 const b=doc.createElement('button');b.type='button';b.className='s18open';b.textContent=txt;b.title=title||txt;
 if(title)b.setAttribute('aria-label',title);
 b.onclick=e=>{e.stopPropagation();handler(b)};return b
}
function clear(){
 latest++;me='';db=null;preferences={};thread=null;attachment=null;restoreTask=null;
 dirty=false;busy=false;drafts.clear();seenReminders.clear();clearInterval(reminderTimer);eligible=false;nearby=[];
 toast?.remove();dialog?.close();dialog?.remove();dialog=null;
}
function bind(id){
 if(!id||id===me)return;
 clear();me=id;
 reminderTimer=setInterval(notices,40000);void notices()
}
function snack(message,tab='lounge'){
 if(blocked()||document.hidden)return;
 toast?.remove();
 const b=newButton(document,message,()=>{b.remove();open(tab)});
 b.className='s18snack';b.setAttribute('role','status');document.body.append(b);toast=b;
 setTimeout(()=>b.remove(),9000)
}
async function ask(params={},action=null){
 const id=me;if(!id)throw Error('직원 계정을 확인하세요.');
 const res=await fetch(route+'?'+new URLSearchParams({actor:id,...params}),{cache:'no-store',credentials:'same-origin',signal:AbortSignal.timeout(14000),
  ...(action?{method:'POST',headers:{'Content-Type':'application/json','X-Care-Version':db.version},body:JSON.stringify({...action,actor:id,requestId:action.requestId||rnd()})}:{})});
 const data=await res.json();
 if(id!==me)throw Error('계정이 바뀌었습니다.');
 if(res.status===401||res.status===403&&(!action||data.error?.includes('계정'))){clear();throw Error('계정을 확인하세요.')}
 if(!res.ok)throw Error(data.error||data.message||'저장할 수 없습니다.');
 if(data.actor!==id){clear();throw Error('계정이 바뀌었습니다.')}
 return data
}
async function notices(){
 if(blocked()||document.hidden)return;
 try{
  const data=await ask({alerts:'1'});eligible=true;
  preferences=data.rows.find(r=>r.kind==='prefs')||{};
  for(const r of data.rows)if(r.due&&r.due<=data.now&&!seenReminders.has(r.id)){
   seenReminders.add(r.id);snack('저장한 알림을 확인하세요.  ·  내 메모 열기','mine')
  }
 }catch{}
}
function status(t='',err=false){
 const p=q('.s18status');if(!p)return;p.textContent=t;p.hidden=!t;p.classList.toggle('err',err);
}
function sync(d){
 eligible=true;db=d;preferences=items('prefs')[0]||{};
 if(handButton?.isConnected)handButton.textContent='미완료 요청 '+tasks().length+'건';
}
function event(data){
 if(blocked())return;
 if(dialog?.open){
  q('[data-go="refresh"]')?.classList.add('s18update');
  if(!busy)status('새 소식이 있어요. 새로고침하면 반영됩니다.');
 }else if(!muted('board')&&['post','poll','task','file','comment'].includes(data?.kind)){
  snack(({post:'게시판에 새 글이 있습니다.',poll:'새 투표가 있습니다.',task:'새 업무 요청이 있습니다.',file:'새 공유 파일이 있습니다.',comment:'채팅에 답글이 달렸습니다.'})[data.kind],({task:'tasks',post:'board',poll:'board'})[data.kind]||'chat')
 }
}
function attach(host,id,tray){
 if(!host||!id||host.querySelector('.s18open'))return;
 bind(id);
 const enter=(pg)=>b=>{tray?.close();void open(pg,null,b.ownerDocument)};
 if(tray)host.append(newButton(host.ownerDocument,'업무 요청',enter('tasks')),newButton(host.ownerDocument,'라운지 · 공유',enter('chat')));
 else host.append(newButton(host.ownerDocument,'⋯',enter('chat'),'직원 라운지 및 채팅 도구'));
}
function menu(host,row,id,tray){
 bind(id);
 const b=newButton(host.ownerDocument,'답글 · 반응 · 업무 요청',btn=>{tray?.close();void open('thread',row,btn.ownerDocument)});
 host.append(b)
}
function message(el,row,id,native=false){
 if(!id||!el||native||el.querySelector('.s18open'))return;
 const b=newButton(el.ownerDocument,'⋯',btn=>{if(id!==me)return;void open('thread',row,btn.ownerDocument)},'답글, 반응 및 업무 요청');
 el.querySelector('header')?.append(b)
}
function handover(id){
 if(!id)return;
 bind(id);
 const target=document.querySelector('.careSwitch');
 if(!target||target.querySelector('.s18open'))return;
 const b=newButton(document,'미완료 요청',()=>open('tasks'));target.append(b);
 handButton=b;
 ask().then(d=>{if(b.isConnected)b.textContent='미완료 요청 '+d.rows.filter(r=>r.kind==='task'&&!r.done).length+'건'}).catch(()=>{})
}
function listen(stream,id){
 bind(id);
 stream.addEventListener('staff-social',e=>{if(me===id)try{event(JSON.parse(e.data))}catch{}});
 for(const kind of ['queue-call','desk-call','treatment-ended'])stream.addEventListener(kind,()=>{if(me===id)pause()})
}
function pause(){
 if(dialog?.open){remember();dialog.close()}
 toast?.remove()
}
function remember(){
 if(!dialog?.open||!dirty)return;
 for(const f of dialog.querySelectorAll('form[data-dirty]')){
  const values=[];
  for(const el of f.elements)if(el.name&&el.type!=='file')values.push([el.name,el.value,el.checked]);
  if(values.length)drafts.set(draftKey(f),values)
 }
 dirty=false
}
const draftKey=f=>f.dataset.kind+'@'+(f.dataset.id||'');
function restore(){
 for(const f of dialog.querySelectorAll('form[data-kind]')){
  const draft=drafts.get(draftKey(f));if(!draft)continue;
  for(const [k,value,checked] of draft){
   const el=f.elements.namedItem(k);if(!el)continue;
   if(el.type==='checkbox')el.checked=checked;
   else if(el.type!=='select-one'||[...el.options].some(o=>o.value===value))el.value=value
  }
 }
}
function makeDialog(doc){
 const d=doc.createElement('dialog');d.id='rfSocial180';d.setAttribute('aria-label','직원 라운지');
 d.innerHTML='<div class="s18head"><b>직원 라운지</b>'+button('refresh','새로고침')+button('close','닫기')+'</div><div class="s18nav"></div><p class="s18status" role="status" hidden></p><div class="s18body"></div>';
 doc.body.append(d);
 d.addEventListener('close',()=>{if(dialog===d){attachment=null;thread=null;db=null;latest++;d.remove();dialog=null}});
 d.addEventListener('keydown',e=>e.stopPropagation());
 d.addEventListener('input',e=>{if(e.target.form){dirty=true;e.target.form.dataset.dirty='1';delete e.target.form.dataset.requestId}});
 d.addEventListener('change',e=>{
  if(e.target.type==='file')void safe(async()=>preview(e.target.files[0]))
 });
 d.addEventListener('cancel',e=>{e.preventDefault();pause()});
 d.addEventListener('click',e=>{
  e.stopPropagation();const b=e.target.closest('[data-go]');
  if(!b)return;e.preventDefault();
  if(b.dataset.go==='close'){pause();return}
  void safe(()=>act(b))
 });
 d.addEventListener('submit',e=>{e.preventDefault();e.stopPropagation();void safe(()=>saveForm(e.target))});
 return d
}
async function open(next='lounge',row=null,doc=document){
 if(blocked())return;
 if(dialog?.open)remember();
 if(dialog?.ownerDocument!==doc||!dialog?.open){dialog?.remove();dialog=makeDialog(doc);dialog.showModal()}
 const n=++latest;
 status('불러오는 중…');
 try{
  const d=await ask();if(n!==latest||!dialog?.open||blocked())return;
  const ctx=next==='thread'&&row?await ask({ref:row.id}):null;
  if(n!==latest||!dialog?.open||blocked())return;
  sync(d);pane=next;thread=ctx?.original||row;nearby=ctx?.nearby||[];status();draw()
 }catch(e){if(n===latest)status(e.message,true)}
}
async function safe(fn){
 if(busy||blocked())return;
 const d=dialog;busy=true;d?.setAttribute('aria-busy','true');status();
 try{await fn()}catch(e){if(dialog===d)status(e.message,true)}
 finally{busy=false;d?.removeAttribute('aria-busy')}
}
function taskForm(ref=''){
 const source=ref?'원문과 별도로 필요한 내용만 적어 주세요. 미완료 요청은 인수인계에 남아요.':'모든 직원이 보는 인수인계에 표시됩니다.';
 return form('task',caption(source)+textBox('환자 정보 없이 업무 내용만 입력',300)+'<div class="s18row">'+picker()+submit('요청 등록')+'</div>',ref)
}
function showTask(t){
 const controls=t.assignee===me||mine(t);
 return '<article class="s18unit">'+heading(t.done?'완료':'담당　'+name(t.assignee),badge(name(t.by)+' 요청'))+rowText(t)+
 caption(time(t.at)+(t.changed?'　·　'+name(t.changedBy)+' 변경':''))+
 '<div class="s18row">'+(t.ref?button('source','원문',t.ref):'')+(controls?button('complete',t.done?'다시 열기':'완료 표시',t.id,'s18main'):'')+'</div>'+
 (controls&&!t.done?detail('담당 변경',form('taskUpdate',picker(t.assignee)+submit('변경 저장'),t.id)):'')+'</article>'
}
function tasksPage(){
 const done=items('task').filter(t=>t.done);
 return heading('미완료 요청 '+tasks().length+'건')+detail('새 업무 요청',taskForm(),!tasks().length)+tasks().map(showTask).join('')+
 (done.length?detail('최근 7일 완료 '+done.length+'건',done.map(showTask).join('')):'')
}
function threadPage(){
 const group=k=>items(k).filter(r=>r.ref===thread.id);
 const emojis=group('react'),notes=group('comment');
 const reactions=['👍','❤️','👏','✅','😊'].map(em=>{
  const count=emojis.filter(x=>x.emoji===em).length;
  return button('react',em+(count?' '+count:''),em,emojis.some(x=>x.emoji===em&&x.by===me)?'s18active':'')
 }).join('');
 const room='<div class="s18room">'+heading('앞뒤 대화')+nearby.map(m=>button('source','<b>'+esc(m.sender)+'</b><span>'+esc(m.text)+'</span>',m.id,m.id===thread.id?'s18active':'')).join('')+'</div>';
 return '<div class="s18thread">'+room+'<div>'+unit('원문 · '+esc(thread.nickname||thread.sender),caption(time(thread.at))+rowText(thread)+'<div class="s18row">'+reactions+'</div>'+button('remind','10분 뒤 다시 알림',thread.id))+
 (group('task').some(t=>!t.done)?button('tab','연결된 요청 확인','tasks'):detail('업무 요청으로 전환',taskForm(thread.id)))+
 '</div><div>'+heading('답글 '+notes.length+'개')+notes.reverse().map(r=>unit(name(r.by),rowText(r)+caption(time(r.at))+deleteBtn(r))).join('')+
 form('comment',textBox('공용 채팅 참여자에게 답글 남기기')+submit('답글 보내기'),thread.id)+caption('답글과 반응은 원문과 함께 24시간 동안 볼 수 있어요.')+'</div></div>'
}
function boardPage(){
 const entries=db.rows.filter(r=>r.kind==='post'||r.kind==='poll');
 return heading('직원 게시판',button('tab','미완료 요청 '+tasks().length+'건','tasks'))+'<div class="s18pair">'+detail('글 작성',form('post','<select name="tag" aria-label="글 분류">'+opts(['공지','매뉴얼','자유'].map(k=>[k,k]))+'</select>'+textBox('직원에게 공유할 내용',1000)+submit('게시하기')))+
 detail('투표 만들기',form('poll',textBox('투표 제목',160)+'<textarea required aria-label="보기" name="choices" rows="3" maxlength="368" placeholder="한 줄에 보기 하나씩, 2~6개"></textarea>'+submit('투표 게시')))+'</div>'+
 (entries.length?entries.map(r=>{
 const votes=r.kind==='poll'?r.choices.map((s,i)=>button('vote',esc(s)+'　'+r.counts[i]+'표',r.id+':'+i,r.vote===i?'s18active':'')).join(''):'';
 return unit(esc(r.tag||'투표')+' · '+name(r.by),rowText(r)+(votes?'<div class="s18stack">'+votes+'</div>':'')+'<div class="s18row">'+caption(time(r.at))+deleteBtn(r)+'</div>')
 }).join(''):empty('게시글 30일, 투표 7일 동안 직원끼리 공유해요.'))
}
function mealPage(){
 if(!db.lunch)return empty('이 서버에서는 점심 주문 기능이 꺼져 있습니다.');
 const m=items('meal')[0];
 if(!m)return heading('오늘 점심')+form('meal','<label>매장 이름<input name="title" maxlength="60" required placeholder="예: 오늘의 분식"></label><label>메뉴와 가격 · 한 줄에 하나씩<textarea aria-label="메뉴" name="menu" required rows="4" maxlength="1600" placeholder="참치김밥 4500&#10;어묵우동 6500"></textarea></label><label>전체 배달비 (원)<input name="fee" required type="number" min="0" max="100000" value="0"></label>'+submit('오늘 주문표 만들기'))+caption('직원끼리 주문과 금액을 모읍니다. 외부 주문이나 결제는 진행되지 않습니다.');
 const entries=m.orders.slice().sort((a,b)=>a.by<b.by?-1:a.by>b.by?1:0),len=entries.length;
 const my=entries.find(x=>x.by===me),each=len?Math.floor(m.fee/len):0;
 const shares=entries.map((o,i)=>({...o,price:o.qty*m.menu[o.i].price+each+(i<m.fee%len?1:0)}));
 const total=shares.reduce((a,x)=>a+x.price,0);
 const summary=m.menu.map((it,i)=>[it.name,entries.filter(x=>x.i===i).reduce((sum,x)=>sum+x.qty,0)]).filter(x=>x[1]);
 return heading(esc(m.title),badge(m.closed?'주문 마감':'주문 접수 중'))+
 caption('한국 시간 자정까지 · 배달비 '+won(m.fee)+'를 주문 인원수로 나눠요.')+
 (m.closed?'':form('order','<label>메뉴<select name="i">'+opts(m.menu.map((it,i)=>[i,it.name+' · '+won(it.price)]),my?.i)+'</select></label><label>수량<input name="qty" type="number" required min="1" max="20" value="'+(my?.qty||1)+'"></label><div class="s18row">'+submit(my?'내 주문 수정':'내 주문 등록')+(my?button('cancelOrder','주문 취소',m.id):'')+'</div>',m.id))+
 unit(len+'명 · 총 '+won(total),'<div class="s18row">'+summary.map(([s,n])=>badge(esc(s)+' '+n+'개')).join('')+shares.map(r=>'<div class="s18row s18receipt"><span>'+name(r.by)+' · '+esc(m.menu[r.i].name)+' × '+r.qty+'</span><strong>'+won(r.price)+'</strong></div>').join('')+
 (mine(m)?button('closeMeal',m.closed?'주문 다시 열기':'주문 마감',m.id):''))+caption('남은 1원 단위 배달비는 계정 번호순으로 나눕니다. 주문 마감 후 금액을 확인하세요.')
}
function ownPage(){
 return heading('내 메모와 다시 알림')+caption('내 계정에서만 볼 수 있어요. 메모는 30일간 보관합니다.')+
 form('note',textBox('메모 내용',1000)+'<div class="s18row"><select name="due" aria-label="메모 알림">'+opts([[0,'알림 없음'],[5,'5분 후'],[15,'15분 후'],[30,'30분 후'],[60,'1시간 후']])+'</select>'+submit('메모 저장')+'</div>')+
 db.rows.filter(r=>['reminder','note'].includes(r.kind)).map(r=>unit((r.kind==='note'?'메모':'채팅')+(r.due?' · '+time(r.due):''),rowText(r)+'<div class="s18row">'+(r.ref?button('source','원문',r.ref):'')+deleteBtn(r)+'</div>')).join('')+
 detail('앱 내 알림 설정',form('prefs',[['muteLive','실시간 채팅 팝업 끄기'],['muteNotes','새 쪽지 안내 끄기'],['muteBoard','라운지 새 소식 끄기']].map(([k,t])=>'<label class="s18check"><input type="checkbox" name="'+k+'" '+(preferences[k]?'checked':'')+'>'+t+'</label>').join('')+caption('환자 호출, 치료 종료 및 PC 자체 알림 설정은 바뀌지 않습니다.')+submit('알림 설정 저장')))
}
function chatPage(){
 const comments=items('comment').concat(items('react')).sort((a,b)=>b.at-a.at);
 const refs=Array.from(new Map(comments.slice().reverse().map(x=>[x.ref,x])).values()).sort((a,b)=>b.at-a.at);
 const jobs=items('schedule'),files=items('file');
 return heading('채팅 도구')+caption('채팅의 메시지 옆 ⋯에서 답글, 반응과 업무 요청을 시작하세요.')+
 detail('전체 채팅 예약 전송'+(jobs.length?' · '+jobs.length+'건':''),form('schedule',textBox('실시간 채팅 전체에 보낼 메시지',1000)+'<label>발송 시각 · 이 PC 기준<input name="due" type="datetime-local" required></label>'+caption('7일 이내로 설정하세요. 예정 시각이 5분 넘게 지난 예약은 자동 발송하지 않습니다.')+submit('전송 예약'))+
 jobs.map(r=>unit((r.failed?'전송 보류 · ':'예약 · ')+time(r.due),rowText(r)+deleteBtn(r))).join(''))+
 detail('공유 파일 · 베드 캡처'+(files.length?' · '+files.length+'건':''),caption('선택한 직원에게 24시간 공유합니다. 환자 정보와 진료 기록이 있는 파일은 올리지 마세요.')+
 '<div class="s18row">'+button('capture','개인정보 가린 베드 캡처')+'</div><label>사진 · 파일 첨부 (최대 1MB)<input type="file" accept=".png,.jpg,.jpeg,.pdf,.txt"></label><div class="s18review"></div>'+
 files.map(r=>unit(esc(r.name),caption(name(r.by)+' → '+(r.target?name(r.target):'직원 전체')+' · '+time(r.at)+' · '+Math.ceil(r.bytes/1024)+'KB')+'<div class="s18row">'+button('download','저장',r.id)+deleteBtn(r)+'</div>')).join(''),!!files.length)+
 '<div class="s18pair">'+button('tab','게시글 · 투표','board')+button('tab','메모 · 알림','mine')+'</div>'+
 heading('최근 답글과 반응')+(refs.length?refs.map(r=>unit(name(r.by)+' · '+time(r.at),(r.kind==='comment'?rowText(r):badge(esc(r.emoji)))+button('source','대화 열기',r.ref))).join(''):empty('최근 답글이나 반응이 없습니다.'))
}
function lounge(){
 const statusList=['업무 중','치료 중','식사 중','자리 비움'];
 const current=id=>items('status').find(r=>r.by===id)?.text;
 return heading('함께 일하는 직원',badge(db.people.length+'명'))+
 '<div class="s18stack">'+form('status','<div class="s18row"><b>내 상태</b><select name="text" aria-label="내 상태">'+opts(statusList.map(x=>[x,x]),current(me))+'</select>'+submit('변경')+'</div>')+
 '<div class="s18pair">'+db.people.map(p=>'<div class="s18row s18person"><b>'+esc(p.name)+'</b>'+badge(current(p.id)||'미설정')+'</div>').join('')+'</div></div>'+
 caption('직접 표시한 상태는 12시간 동안 유지됩니다.')+
 heading('지금 확인할 일')+
 '<div class="s18pair">'+button('tab','미완료 요청 '+tasks().length+'건','tasks','s18active')+button('tab','내 메모 '+items('note').length+'건','mine')+'</div>'+
 tasks().filter(r=>r.assignee===me).slice(0,3).map(showTask).join('')+
 (db.lunch?unit('오늘 점심',caption(esc(items('meal')[0]?.title||'오늘의 메뉴를 정하고 주문을 모아 보세요.'))+button('tab','주문표 열기','meal')):'')+
 items('post').slice(0,2).map(r=>unit(esc(r.tag)+' · '+name(r.by),rowText(r))).join('')
}
function draw(){
 if(!dialog?.open||!db||blocked())return;
 q('.s18nav').innerHTML=Object.entries(tabs).filter(([k])=>k!=='meal'||db.lunch).map(([k,title])=>button('tab',title,k,pane===k||k==='chat'&&pane==='thread'?'s18active':'')).join('');
 q('[data-go="refresh"]').classList.remove('s18update');
 dialog.dataset.pane=pane;
 const body=q('.s18body');
 body.innerHTML=({lounge,tasks:tasksPage,board:boardPage,meal:mealPage,chat:chatPage,mine:ownPage,thread:threadPage})[pane]();
 for(const b of dialog.querySelectorAll('.s18nav button,[data-go=react],[data-go=vote]'))b.setAttribute('aria-pressed',String(b.classList.contains('s18active')));
 body.scrollTop=0;attachment=null;restore()
}
function inputData(f){
 const get=k=>f.elements.namedItem(k)?.value.trim()||'';
 const ref=f.dataset.id,action=f.dataset.kind,rev=db.rows.find(r=>r.id===ref)?.rev;
 const value={action};
 switch(action){
 case 'task':Object.assign(value,{ref,assignee:get('assignee'),text:get('text')});break;
 case 'taskUpdate':Object.assign(value,{id:ref,rev,assignee:get('assignee')});break;
 case 'comment':Object.assign(value,{ref,text:get('text')});break;
 case 'post':Object.assign(value,{tag:get('tag'),text:get('text')});break;
 case 'status':value.text=get('text');break;
 case 'poll':Object.assign(value,{text:get('text'),choices:get('choices').split(/\r?\n/).map(s=>s.trim()).filter(Boolean)});break;
 case 'note':Object.assign(value,{text:get('text'),due:+get('due')?Date.now()+Number(get('due'))*60000:0});break;
 case 'schedule':Object.assign(value,{text:get('text'),due:new Date(get('due')).getTime()});break;
 case 'meal':Object.assign(value,{title:get('title'),fee:+get('fee'),menu:get('menu').split(/\r?\n/).map(l=>l.trim()).filter(Boolean).map(s=>{
  const a=s.match(/^(.+?)\s+([0-9,]+)원?$/u);if(!a)throw Error('메뉴와 가격은 한 칸 띄워 입력하세요.');
  return {name:a[1],price:Number(a[2].replaceAll(',',''))}
 })});break;
 case 'order':Object.assign(value,{id:ref,i:+get('i'),qty:+get('qty')});break;
 case 'prefs':for(const k of ['muteLive','muteNotes','muteBoard'])value[k]=f.elements[k].checked;break
 }
 return value
}
async function saveForm(f){
 const b=inputData(f);
 b.requestId=f.dataset.requestId??=rnd();
 if(b.action==='schedule'&&!confirm('실시간 채팅의 모든 직원에게 예약 발송할까요?'))return;
 await change(b,b.action==='task'?'tasks':pane,f)
}
async function change(input,next=pane,f=null){
 const d=dialog,n=++latest;
 const data=await ask({},input);
 if(d!==dialog||n!==latest||!d.open)return;
 remember();if(f)drafts.delete(draftKey(f));
 sync(data);pane=next;draw();status(input.action==='delete'?'삭제했습니다.':'저장했습니다.');
 if(next==='chat'&&input.action==='schedule')q('.s18body details').open=true;
 if(next==='thread'&&input.action==='comment')q('[data-kind=comment] textarea')?.focus({preventScroll:true});
}
function showAttachment(a,dataUrl=''){
 attachment=a;
 const box=q('.s18review');if(!box)return;
 box.innerHTML='<div class="s18checkfile">'+heading(esc(a.name))+(dataUrl?'<img src="'+esc(dataUrl)+'" alt="공유할 이미지 미리보기">':'')+'<label>받을 직원<select data-recipient>'+opts([['','받을 직원 선택'],['all','직원 전체'],...db.people.filter(p=>p.id!==me).map(p=>[p.id,p.name])])+'</select></label><label class="s18check"><input type="checkbox" data-consent>개인정보가 없는지 확인했습니다.</label>'+button('share','선택한 직원에게 공유','','s18main')+'</div>'
}
function masked(which){
 const beds=restoreTask;
 const canvas=document.createElement('canvas');canvas.width=600;canvas.height=104+Math.ceil(beds.length/2)*65;
 const ctx=canvas.getContext('2d');
 ctx.fillStyle='#f3f8f5';ctx.fillRect(0,0,canvas.width,canvas.height);
 ctx.fillStyle='#194834';ctx.font='bold 24px sans-serif';ctx.fillText('베드 현황  ·  개인정보 가림',22,35);
 ctx.font='16px sans-serif';ctx.fillText(time(Date.now())+' 기준  ·  배정 전 최신 상태 확인',22,65);
 beds.forEach(({number,busy},i)=>{
  const x=20+285*(i%2),y=88+Math.floor(i/2)*65;
  ctx.fillStyle=i===which?'#23674f':'#fff';ctx.fillRect(x,y,274,54);
  ctx.fillStyle=i===which?'#fff':'#194834';ctx.font='bold 20px sans-serif';ctx.fillText(number+'번 베드',x+14,y+34);
  ctx.font='18px sans-serif';ctx.fillText(busy?'입실 중':'미입실',x+182,y+34)
 });
 const url=canvas.toDataURL('image/png');
 showAttachment({name:'베드현황.png',mime:'image/png',action:'file',data:url.split(',')[1]},url);
 const pick=dialog.ownerDocument.createElement('select');pick.setAttribute('aria-label','강조할 베드');
 pick.innerHTML=opts([[-1,'강조 없음'],...beds.map((b,i)=>[i,b.number+'번 강조'])],which);
 pick.onchange=()=>masked(+pick.value);q('.s18review').prepend(pick)
}
async function preview(f){
 if(!f)return;
 const d=dialog;attachment=null;q('.s18review').replaceChildren();
 if(f.size>1048576||!f.size)throw Error('크기가 1MB 이하인 파일을 선택하세요.');
 const data=await new Promise((ok,fail)=>{const r=new FileReader();r.onload=()=>ok(r.result);r.onerror=()=>fail(Error('파일을 다시 확인하세요.'));r.readAsDataURL(f)});
 if(d!==dialog||!d.open)return;
 const mime=({'png':'image/png','jpg':'image/jpeg','jpeg':'image/jpeg','pdf':'application/pdf','txt':'text/plain'})[f.name.split('.').pop().toLowerCase()];
 if(!mime)throw Error('PNG, JPG, PDF, TXT만 가능합니다.');
 const encoded=data.split(',')[1];
 showAttachment({name:f.name,mime,data:encoded,action:'file'},mime.startsWith('image/')?'data:'+mime+';base64,'+encoded:'')
}
async function act(b){
 const {go,key}=b.dataset,r=db?.rows.find(x=>x.id===key);
 if(go==='tab'){remember();pane=key;draw();return}
 if(go==='refresh')return open(pane,thread,dialog.ownerDocument);
 if(!db)return;
 if(go==='source'){
  try{const x=await ask({ref:key});if(dialog?.open){remember();thread=x.original;nearby=x.nearby;pane='thread';draw()}}
  catch(e){throw Error('원문을 열지 못했습니다. 공용 채팅의 보관 기간은 24시간입니다.')}
  return
 }
 if(go==='capture'){
  const {beds}=await ask({capture:1});if(!dialog?.open)return;
  restoreTask=beds;masked(-1);q('.s18review').scrollIntoView({block:'start'});return
 }
 if(go==='share'){
  if(!attachment||!q('[data-consent]')?.checked)throw Error('공유 전에 개인정보 유무를 확인하세요.');
  const target=q('[data-recipient]')?.value;
  if(!target)throw Error('받을 직원을 선택하세요.');
  return change({...attachment,target})
 }
 if(go==='download'){
  const {file}=await ask({file:key});
  if(!dialog?.open)return;
  const link=dialog.ownerDocument.createElement('a'),url=URL.createObjectURL(new Blob([Uint8Array.from(atob(file.data),c=>c.charCodeAt(0))],{type:'application/octet-stream'}));
  link.download=file.name;link.href=url;link.click();setTimeout(()=>URL.revokeObjectURL(url),30000);return
 }
 if(go==='vote'){const [id,v]=key.split(':');return change({action:'vote',id,i:+v})}
 if(go==='closeMeal')return change({action:'close',id:key,rev:r.rev});
 if(go==='cancelOrder')return change({action:'order',id:key,i:-1});
 if(go==='complete')return change({action:'taskUpdate',id:key,done:!r.done,rev:r.rev});
 if(go==='react')return change({action:'react',ref:thread.id,emoji:items('react').some(t=>t.by===me&&t.ref===thread.id&&t.emoji===key)?'':key});
 if(go==='remind')return change({action:'reminder',ref:key,due:Date.now()+600000},'mine');
 if(go==='delete'&&confirm('선택한 항목을 삭제할까요?'))return change({action:'delete',id:key})
}
window.RFSocial180=Object.freeze({attach,menu,message,event,open,listen,clear,handover,muted,pause});
document.addEventListener('rf180:menu',({detail:{add,id}})=>{
 if(!id||typeof add!=='function')return;
 bind(id);
 if(!eligible)return;
 add('직원 라운지',()=>open('lounge'));
 add('업무 요청',()=>open('tasks'))
});
document.addEventListener('rf180:ready',({detail})=>bind(detail?.id));
document.addEventListener('rf180:logout',clear);
window.addEventListener('fix67-auth-required',clear);
window.addEventListener('pagehide',clear);
const lockWatch=new MutationObserver(()=>{if(blocked())pause()});
lockWatch.observe(document.body,{attributes:true,attributeFilter:['class']});
lockWatch.observe(document.documentElement,{attributes:true,attributeFilter:['data-m180-cover']});
})();
