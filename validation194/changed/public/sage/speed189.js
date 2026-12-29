(()=>{
'use strict';
// Per-window telemetry is bounded and contains only whitelisted durations and counts.
const labels={callWait:'호출·답신 대기',reduce:'업무 변경 계산',changes:'변경 내역 비교',reconcile:'저장 결과 조회',team:'SIGNAL 공동 업무',deskSend:'호출 전송',match:'환자 조회',receipt:'수신 조회',register:'대기 등록',device:'기기 수신 보고',pending:'누락 확인',sync:'SIGNAL 동기화',response:'직원 답신',masked:'가림 중 도착',call:'일반 호출',admission:'입실 안내',work:'업무 요청',read:'현황 조회',prepare:'암호화·준비',wait:'저장 대기',write:'디스크 저장',backup:'백업',failed:'거절·오류',delivery:'호출 전송',screen:'화면 갱신',trip:'통신·응답',display:'수신 표시',audio:'재생 시작','audio-error':'재생 오류',blocked:'재생 차단',muted:'음소거',ack:'접수 확인',duplicate:'중복 억제',missing:'수신 미확인',sent:'발신',save:'저장 확인 지연'};
const lags=[],windows=new Map(),holds=new Map(),now=()=>Date.now(),kday=t=>Math.floor((t+32400000)/86400000);
const el=(tag,cls='',txt='')=>{const e=document.createElement(tag);e.className=cls;e.textContent=txt;return e};
const button=(text,click)=>{const b=el('button','perfBtn',text);b.type='button';b.onclick=click;return b};
const fmt=n=>Number.isFinite(n)?Math.round(n)+'ms':'–';
let recent191=null;
let lastCall=0,lastSound='',lastTrip=null,seq=0,view=null,tasks=[],alive=null;
function count(key,ms){
 if(!Object.hasOwn(labels,key))return;
 const min=Math.floor(now()/60000);
 if(!windows.has(min)){
  for(const k of windows.keys())if(k>min||k<min-1440)windows.delete(k);
  windows.set(min,{});
 }
 const bucket=windows.get(min),x=bucket[key]??={n:0,samples:0,total:0,max:null,slow:0};
 x.n++;
 if(Number.isFinite(ms)&&ms>=0&&ms<86400000){
  x.samples++;x.total+=ms;x.max=Math.max(ms,x.max||0);x.last=ms;x.slow+=Number(ms>=500);
  if(ms>=500){lags.push({key,at:Date.now(),ms:Math.round(ms)});if(lags.length>48)lags.shift()}
 }
}
function summary(period){
 const list={};
 for(const [minute,stats] of windows){
  if(period==='today'?kday(minute*60000)!==kday(now()):minute<Math.floor(now()/60000)-period+1)continue;
  for(const [key,x] of Object.entries(stats)){
   const r=list[key]??={n:0,samples:0,max:null,total:0,slow:0};
   r.n+=x.n;r.slow+=x.slow;r.total+=x.total;r.samples+=x.samples;
   if(x.samples){r.last=Math.round(x.last);r.max=Math.round(Math.max(r.max||0,x.max))}
  }
 }
 for(const x of Object.values(list)){if(x.samples)x.avg=Math.round(x.total/x.samples);delete x.total}
 return list;
}
function reset(){
 recent191=null;windows.clear();lags.length=0;holds.clear();view=null;lastCall=0;lastSound='';lastTrip=null;seq++;tasks=[];
 document.querySelectorAll('.perf189,.p189busy').forEach(n=>n.remove());
 document.querySelectorAll('[data-p189]').forEach(n=>delete n.dataset.p189);
}
document.addEventListener('rf180:logout',reset);
addEventListener('fix67-auth-required',reset);
addEventListener('rf189-call',e=>{
 const {stage,ms}=e.detail||{};
 if(!['display','audio','audio-error','muted','blocked','sent','ack','duplicate','missing'].includes(stage))return;
 count(stage,ms);
 if(stage==='display'){lastCall=now();lastSound=''}
 if(['audio','audio-error','blocked','muted'].includes(stage))lastSound=stage;
});
try{
 const observer=new PerformanceObserver(l=>{
  for(const e of l.getEntries()){
   if(typeof e.name!=='string'||!e.name.startsWith(location.origin+'/api/'))continue;
   let path;try{path=new URL(e.name).pathname}catch{continue}
   if(!/^\/api\/(state|command|fix67\/quick-(action|board)|queue\/call|desk\/(announce|patient-match|chat-call|call-receipt|register-waiting)|calls\/(pending|received)|signal\/sync|admission186|staff\/pc180)$/.test(path))continue;
   if(e.duration>0&&e.duration<180000){lastTrip=Math.round(e.duration);count('trip',lastTrip)}
  }
 });
 observer.observe({type:'resource'});
}catch{}
function report(r){
 const box=el('details','perf189 perfReport'),title=el('summary','','응답 속도 · 호출 진단'),head=el('div','perfTabs'),data=el('div','perfData');
 box.append(title,head,data);
 const periods=[15,60,'today'];
 let active=15;
 const select=i=>{
  active=periods[i];[...head.children].forEach((c,j)=>c.setAttribute('aria-pressed',String(i===j)));
  const stats=r.perf189?.find(s=>s.period===active)?.stats||{},mine=summary(active);
  data.replaceChildren();
  const h=r.history191,z=r.storage192,op=r.operations193;
  if(op?.stats){
   const ms=x=>x?.n?x.ms+'ms':'집계 전';
   data.append(el('strong','','최근 15분 · 서버 처리'),el('p',op.slow?'slow':'','업무 '+ms(op.stats.work)+' · 호출 '+ms(op.stats.call)+' · 서버 메모리 '+op.mem+' MB'));
   if(op.prior?.length){
    const prior=el('details',''),summary=el('summary','','최근 점검 이력 · 15분 간격');
    prior.append(summary);
    for(const x of op.prior.slice(-12).reverse())prior.append(el('p','',new Date(x.at).toLocaleTimeString('ko-KR',{hour:'2-digit',minute:'2-digit'})+' · 업무 '+ms(x.work)+' · 호출 '+ms(x.call)+' · '+x.mem+' MB'));
    data.append(prior);
   }
  }
  if(z){
   const when=t=>t?new Date(t).toLocaleString('ko-KR'):'기록 없음';
   const mode={single:'전체 저장',deferred:'분리 보류 · 디스크 및 백업 확인',ready:'재결합 검사 통과 · 첫 저장 대기',split:'현재 업무 분리 저장'};
   data.append(el('p',z.mode==='deferred'?'slow':'',mode[z.mode]+' · 이력 '+z.pages+'개 묶음'+(z.bytes?' · 업무 '+(z.bytes/1048576).toFixed(2)+' MB':'')));
   data.append(el('p',z.problem?'slow':'','이력 검증 '+when(z.verified)+' / 외부 복원 검사 '+(!z.external?'미설정':z.problem?'확인 필요':when(z.checked))));
  }
  if(h)data.append(el('p',h.backupError?'slow':'','누적 내원 '+h.visits.toLocaleString()+'건 · 치료 '+h.sessions.toLocaleString()+'건 / '+(h.backupError?'백업 오류 확인 필요':h.backupAt?'최근 백업 '+new Date(h.backupAt).toLocaleString('ko-KR'):'백업 대기')));
  const slowCount=Object.entries(stats).filter(([k])=>['deskSend','match','receipt','work','device','admission','register','pending','call','sync','response','read','team','reconcile'].includes(k)).reduce((n,[k,s])=>n+(s.slow||0),0);
  if(slowCount)data.append(el('p','slow','500ms 이상 요청 '+slowCount+'건 · '+(stats.wait?.max>=500?'저장 순서 대기 확인':stats.write?.max>=500?'디스크 저장 확인':stats.prepare?.max>=500?'저장 준비 시간 확인':stats.reduce?.max>=500?'업무 변경 계산 확인':stats.changes?.max>=500?'변경 내역 비교 확인':'개별 구간 점검')));
  for(const [name,section] of [['서버 처리',stats],['이 화면',mine]]){
   const table=el('div','perfTable');data.append(el('strong','',name),table);
   for(const t of ['구간','건수','평균','최대'])table.append(el('b','',t));
   let any=false;
   for(const key of Object.keys(labels)){
    const x=section[key];if(!x)continue;any=true;
    for(const value of [labels[key],x.n,fmt(x.avg),fmt(x.max)])table.append(el('span',x.max>=500?'slow':'',String(value)));
   }
   if(!any)table.replaceWith(el('p','','수집된 기록이 없습니다.'));
  }
  const included=x=>active==='today'?kday(now())===kday(x.at):now()-x.at<active*60000;
  const slow={server:(r.slow189||[]).filter(included),client:lags.filter(included)};
  const latest=slow.server.at(-1),event=slow.client.at(-1);
  if(latest||event)data.append(el('strong','','최근 지연 · 500ms 이상'));
  if(latest)data.append(el('p','slow',labels[latest.tag]+' '+fmt(latest.ms)+' · 저장 대기 '+fmt(latest.wait)+' · 준비 '+fmt(latest.prepare)+' · 기록 '+fmt(latest.write)+' · 변경 계산 '+fmt(latest.reduce)+' · 내역 비교 '+fmt(latest.changes)+(latest.backupObserved?' · 요청 시작 또는 종료 시 백업 진행 중':'')));
  if(event)data.append(el('p','slow','이 화면 · '+labels[event.key]+' '+fmt(event.ms)));
  data.append(el('p','','실시간 통계는 재시작 시 초기화되며, 서버의 15분 요약은 최대 7일 보관됩니다. 재생 시작은 실제 청취와 다릅니다. 재생 지연 시간은 측정 가능한 경우만 표시합니다.'));
  data.append(button('진단 파일 저장',()=>{
   const out={version:'1.9.194',time:new Date().toISOString(),period:active,history:r.history191,operations:r.operations193,delays:slow,server:stats,window:mine,signals:{workerOK:r.workerOK,backingUp:!!r.backups189,processing:r.processing,connected:{therapy:r.therapy,frontdesk:r.frontdesk},cpu:r.cpu,memory:r.ram}};
   const a=el('a');a.download='FLOW-diagnosis-'+Date.now()+'.json';a.href=URL.createObjectURL(new Blob([JSON.stringify(out,null,2)],{type:'application/json'}));a.click();setTimeout(()=>URL.revokeObjectURL(a.href),30000)
  }));
  if(navigator.mediaDevices?.enumerateDevices){
   const status=el('p');data.append(button('출력 장치 확인',async()=>{
    try{const rows=await navigator.mediaDevices.enumerateDevices(),out=rows.filter(x=>x.kind==='audiooutput');
     status.textContent=out.length?'사용 가능한 출력 장치 '+out.length+'개 · 양방향 점검으로 소리를 확인하세요.':'출력 장치를 확인할 수 없습니다. 시스템 소리 설정과 접근 권한을 확인하세요.'}
    catch{status.textContent='시스템 소리 설정에서 출력 장치를 확인하세요.'}
   }),status);
  }
 };
 ['15분','1시간','오늘'].forEach((t,i)=>head.append(button(t,()=>select(i))));
 box.ontoggle=()=>{if(box.open)select(periods.indexOf(active))};return box;
}
function fleet(rows){
 const panel=el('details','perf189 perfFleet'),body=el('div','perfFleetRows');
 panel.append(el('summary','','직원 화면별 응답 시간과 호출 수신'),body);
 panel.update=items=>{
  body.replaceChildren();
  for(const c of items.slice(0,100)){
   const name=({therapy:'치료실',frontdesk:'데스크',radiology:'방사선실',manual:'도수실'})[c.station]||'직원';
   const t=c.performance189,a=t?.callAgo,slow=c.online&&t?.response>=500;
   const row=el('div',slow?'slow':'');
   row.append(el('b','',name+' · '+c.id.slice(-6).toUpperCase()),el('span','',c.online?fmt(t?.response):'연결 끊김'),
    el('span','',!c.online?'점검 필요':!t?'측정 전':(a==null?'수신 기록 없음':'수신 '+Math.floor((a+Math.max(0,now()-c.at))/60000)+'분 전')+(t.sound?' · '+labels[t.sound]:'')));
   body.append(row);
  }
  body.append(el('p','','최근 통신 시간입니다. 브라우저 화면 번호를 기준으로 30초마다 보고하며 설치 기기 번호와 다를 수 있습니다.'));
 };panel.update(rows);return panel;
}
function paintTask(){
 const host=document.querySelector('.board-heading')||document.querySelector('.connection')?.parentElement;
 if(!host)return;
 const todo=(window.RF186?.rows?.()||[]).filter(r=>['sent','back','away','moving'].includes(r.status)).length;
 const pending=[...holds.values()].filter(r=>r.slow||r.uncertain);
 if(recent191&&now()-recent191.at>600000)recent191=null;
 const n=todo+pending.length+tasks.length+(recent191?.status==='stored'&&now()-recent191.at>=3000?1:0);
 let b=document.querySelector('#p189Tasks');if(!n){b?.remove();return}
 if(!b){
  b=button('확인 필요 '+n,openTasks);b.id='p189Tasks';b.classList.add('perf189');host.append(b);
 }
 const label='확인 필요 '+n;if(label!==b.textContent)b.textContent=label;
}
function openTasks(){
 const d=el('dialog','perf189 perfTasks');d.setAttribute('aria-label','미처리 업무');
 d.append(button('닫기',()=>d.close()),el('h3','','미처리 업무'));
 const jump=cb=>()=>{d.close();cb?.()};
 const open=(window.RF186?.rows?.()||[]).filter(r=>['sent','back','away','moving'].includes(r.status));
 if(open.length){
  const rows=window.RF186.rows();
  d.append(el('strong','','입실 요청 '+open.length+'건'));
  for(const r of open){
   const stage=r.status==='sent'?(r.claim?'담당 확인 중':r.receivedAt?'기기 도착 · 직원 답신 대기':r.maskedAt?'기기 도착 · 가림 중':'기기 수신 미확인'):r.status==='moving'?'도착 확인':r.status==='back'?'복귀 확인':'부재';
   const text=window.RF186.label(r);
   const caption='대기 '+(rows.indexOf(r)+1)+' · '+stage+(!text||text===stage||['데스크 PC 수신','직원 답신 대기','수신 확인 필요','데스크 수신 대기'].includes(text)?'':' · '+text);
   d.append(button(caption,jump(()=>{
    const current=window.RF186.find(r.queueId);
    if(!current||current.calledAt!==r.calledAt)return window.RF186.history();
    const id=CSS.escape(r.queueId);
    const row=document.querySelector('[data-queue-drag="'+id+'"],[data-queue-id="'+id+'"]');
    if(!row?.getClientRects().length||window.RF186.station()==='frontdesk')return window.RF186.history(r.queueId);
    row.scrollIntoView({block:'center'});row.tabIndex=-1;row.focus({preventScroll:true});
    row.classList.add('focus191');setTimeout(()=>row.classList.remove('focus191'),3000);
   })));
  }
 }
 if(recent191)d.append(button('최근 호출 · '+(recent191.status==='received'?'기기 도착':'수신 확인 필요'),jump(()=>recent191?.open?.())));
 for(const task of tasks)d.append(button(task.label,jump(task.action)));
 for(const x of holds.values())if(x.slow||x.uncertain)d.append(button((x.label||'업무')+(x.uncertain?' · 저장 확인 필요':' · 저장 확인 중'),jump(()=>{
  const b=card(x.id);b?.scrollIntoView({block:'center'});if(!x.uncertain)return;
  if(!b)window.alert('최신 현황과 작업 기록을 다시 조회해 주세요.');
  if(window.confirm('해당 베드의 최신 기록을 직접 확인한 후에만 확인 필요 목록에서 지우세요. 목록에서 지울까요?')){holds.delete(x.token);paintTask()}
 })));
 d.onclose=()=>d.remove();document.body.append(d);d.showModal()
}
const card=id=>id&&(document.querySelector('#board [data-bed="'+CSS.escape(id)+'"]')||document.querySelector('[data-bed-id="'+CSS.escape(id)+'"]'));
function begin(id){
 const token=++seq,b=card(id),item={token,id,label:(b?.querySelector('.rb-bed-name,.number')?.textContent||'').trim().slice(0,10)};
 holds.set(token,item);
 const mark=mode=>{if(!holds.has(token))return;const c=card(id);if(c){c.dataset.p189=mode;c.setAttribute('aria-busy','true')}};
 mark('now');
 const small=setTimeout(()=>mark('wait'),500);
 const long=setTimeout(()=>{if(!holds.has(token))return;mark('late');item.slow=true;count('save');paintTask()},3000);
 return uncertain=>{
  clearTimeout(small);clearTimeout(long);
  if(!holds.has(token))return;
  for(const h of [b,card(id)])if(h){delete h.dataset.p189;h.removeAttribute('aria-busy')}
  if(uncertain)item.uncertain=true;else holds.delete(token);
  paintTask()
 };
}
// Keep the floating position, expose the last row via a scroll inset; never reserve a footer.
function dock(){
 const wrap=document.querySelector('.room-scroll'),bar=document.querySelector('#flowDockCall');
 if(!wrap||!bar||!bar.offsetWidth)return;
 const rect=bar.getBoundingClientRect(),end=wrap.getBoundingClientRect().bottom;
 const gap=rect.top<end&&rect.bottom>0?Math.min(rect.height+28,end-rect.top+14):0;
 const value=Math.ceil(gap)+'px';if(wrap.style.getPropertyValue('--avoid189')!==value)wrap.style.setProperty('--avoid189',value);
}
function fit(){
 const bar=document.querySelector('#flowDockCall');if(bar&&alive!==bar){
  alive=bar;resizer?.disconnect();resizer?.observe(bar)
 }
 dock();
}
let resizer=typeof ResizeObserver==='function'?new ResizeObserver(dock):null;
addEventListener('resize',dock);
document.addEventListener('focusin',e=>{
 const target=e.target;if(!target.closest?.('#board button,#board input'))return;
 const bar=document.querySelector('#flowDockCall');if(!bar?.offsetWidth)return;
 const a=target.getBoundingClientRect(),b=bar.getBoundingClientRect();
 if(a.bottom>=b.top-6&&a.top<b.bottom&&a.left<b.right&&a.right>b.left)target.scrollIntoView({block:'center'})
});
window.RFSpeed189={receipt:(status,open)=>{recent191={status,at:now(),open};paintTask()},report,fleet,begin,reset,count,summary,
 telemetry:()=>({response:lastTrip,callAgo:lastCall?now()-lastCall:null,sound:lastSound}),
 update(rows){tasks=rows;paintTask();fit()},
 refresh:paintTask};
})();
