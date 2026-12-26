// Public discussion and temporary night conversations stay inside this match.
// Keep unsent text in memory only, keyed to its exact audience and day.
export function soloMafiaSave(state){
 // Keep AI clues and game decisions across restarts. Never put a raw user
 // message or the nightly team transcript in a shared computer's storage.
 const talk=state.talk?.map(row=>row.from===0&&!row.quick?
  {from:0,round:row.round,text:'직접 입력한 메시지'}:row);
 return {...state,talk,teamTalk:[],discussionHint:undefined};
}
export function mafiaComposer({id,root,uid,room,send,paint,live}){
 let draft=null;
 function key(m,channel){return [m.id,m.state.round,channel].join(':');}
 function render(m,channel,esc,locked){
  const k=key(m,channel);
  if(draft?.key!==k)draft={key:k,value:'',nonce:''};
  const bot=m.id==='solo'&&m.state.seats.find((p,j)=>j&&p.alive&&!m.state.asked.includes(j));
  const hint=channel==='team'?'마피아에게만 보내기':bot?bot.name.replace(/ AI$/,'')+', 누가 의심돼?':'모두에게 의견 보내기';
  return '<form class="arSay"><input data-audience="'+esc(k)+'" aria-label="'+hint+'" name="arcText" autocomplete="off" maxlength="160" placeholder="'+hint+'" value="'+esc(draft.value)+'" required><button type="submit" class="line" '+(locked?'disabled':'')+'>전송</button></form>';
 }
 const field=()=>root.querySelector('[name=arcText][data-audience]');
 function edit(value){
  const k=field()?.dataset.audience;
  if(!k)return false;
  if(k===draft?.key&&value!==draft.value)draft={key:k,value,nonce:''};
  return true;
 }
 async function submit(){
  const m=room(),input=field(),d=draft;
  if(!input||!d||m?.kind!=='mafia'||m.phase!=='play')return;
  const channel=m.state.stage==='day'?'day':'team';
  if(input.dataset.audience!==d.key||d.key!==key(m,channel)||!d.value.trim())return;
  d.nonce||=uid();
  const sent=await send('say',{channel,round:m.state.round,text:d.value.trim(),nonce:d.nonce});
  if(sent&&draft===d&&room()?.id===m.id){
   d.value='';d.nonce='';
   if(!live()||field()?.dataset.audience!==d.key)return;
   const focus=!root.activeElement||root.activeElement.closest('.arSay');
   paint();
   if(focus)field()?.focus({preventScroll:true});
  }
 }
 function sync(m=room()){
  if(draft&&(!m||m.kind!=='mafia'||!['play','hold'].includes(m.phase)||
    key(m,m.state.stage==='day'?'day':'team')!==draft.key||
    !m.state.seats[m.seats.findIndex(x=>x.id===id)]?.alive))draft=null;
 }
 return {render,edit,submit,sync,clear(){draft=null;}};
}

const labels={mafia:'마피아',police:'경찰',doctor:'의사',citizen:'시민'};
const tasks={mafia:'공격할 사람을 선택하세요.',doctor:'보호할 사람을 고르세요. 자신도 보호할 수 있어요.',police:'정체를 조사할 사람을 선택하세요.',citizen:'잠들기를 눌러 밤을 보내세요.'};
const off=x=>x?'disabled':'';
export const mafiaGuide='낮에 질문하고 의심하거나 믿는 사람을 알려 주세요. 의견과 실제 투표는 별개예요. 최다 득표가 동률이면 아무도 탈락하지 않아요.';
export const mafiaDetail='AI 이름을 넣어 누구를 의심하는지 물어보세요. 각 AI는 한 사람의 질문에 하루 한 번 답해요. AI는 공개 투표와 각자 맡은 역할로 얻은 단서를 이용해요. 난도가 높으면 내 의견이 AI에 미치는 영향이 줄어요. 7명부터 마피아는 2명이에요. 밤에는 생존한 마피아끼리만 대화하고, 표가 갈리면 한 명의 지목을 무작위로 적용해요. 경찰은 매일 밤 한 명을 조사하고 의사는 한 명을 보호해요. 마피아가 모두 탈락하면 시민 승리, 생존자의 절반 이상이면 마피아 승리예요. 14일째 낮까지 승부가 나지 않으면 무승부예요.';

export function mafiaBoard({s,m,btn,me,who,locked,reveal,target,esc,portrait,composer}){
 const self=s.seats[me],day=s.stage==='day',over=!!s.outcome,show=reveal||over;
 const options=s.options,selected=target>=0&&options.includes(target)&&(day||show);
 const alive=s.seats.filter(p=>p.alive).length;
 const phase=s.round+'일차 · '+(day?'낮':'밤');
 const status='<div class="mfStatus"><b>'+phase+'</b><span>생존 '+alive+'/'+s.seats.length+'</span>'+
  (over?'':btn('reveal',show?labels[self.role]+' · 가리기':'내 역할 확인','line','','aria-expanded="'+show+'"'))+'</div>';
 const report=show&&!over?s.reports.map(r=>'<p>'+r.round+'일차 조사 · '+who(r.who)+(r.mafia?' 님은 마피아입니다.':' 님은 마피아가 아닙니다.')+'</p>').join(''):'';
 const win=over?'<h2>'+({mafia:'마피아 승리',town:'시민 승리',draw:'무승부'})[s.outcome]+'</h2>':'';
 const last=s.history.at(-1);
 const record=v=>v.round+'일차 '+(v.stage==='day'?'낮':'밤')+' · '+(v.out===-1?v.stage==='day'?'동률로 탈락 없음':'모두 무사해요':who(v.out)+' 탈락 · '+labels[s.seats[v.out].role]);
 const news=last?'<div class="mfNews" role="status">'+record(last)+'</div>':'';
 const history=s.history.length?'<details class="pmRecord"><summary>지난 투표와 밤 기록</summary>'+s.history.slice().reverse().map(v=>'<p><b>'+record(v)+'</b>'+(v.votes?'<br>'+v.votes.map(([j,t])=>who(j)+' → '+who(t)).join('　'):'')+'</p>').join('')+'</details>':'';
 const team=!!(s.whisper&&show&&!over);
 const talking=self.alive&&!over&&(day||team);
 const transcript=team?s.teamTalk:s.talk;
 let log='';
 for(const [j,x] of transcript.entries()){
  if(transcript[j-1]?.round!==x.round)log+='<p class="mfStamp">'+x.round+'일차 '+(team?'밤':'낮')+'</p>';
  const own=x.from===me;
  log+='<p class="mfLine'+(own?' mfMine':'')+'"><b>'+who(x.from)+(own&&m?' · 나':'')+'</b><span>'+esc(x.text)+'</span></p>';
 }
 if(!log)log='<p class="mfEmpty">'+(team?'오늘 밤 지목할 대상을 상의하세요.':'먼저 의심스러운 사람을 선택하고 질문해 보세요.')+'</p>';
 const heading=team?'마피아 비밀 대화':day?'낮 토론':'낮 토론 기록';
 const comment=team?'아침에 삭제':over?'':!self.alive?'관전 중':day?m?'참가자만':'AI와 함께':'읽기 전용';
 const feedback=s.discussionHint?'<small role="status">'+esc(s.discussionHint)+'</small>':'';
 const form=talking?composer.render(m||{id:'solo',state:s},team?'team':'day',esc,locked):'';
 const talk=over?'<details class="mfArchive"><summary>지난 토론</summary>'+log+'</details>':
  '<section class="mfTalk'+(team?' mfTeam':'')+'"><header><b>'+heading+'</b><small>'+comment+'</small></header>'+
  '<div class="messages" role="log" tabindex="0" aria-label="'+heading+'">'+log+'</div>'+feedback+form+'</section>';
 const hint=over?'':!self.alive?'탈락했어요. 결과까지 관전할 수 있어요.':
  !options.length?(day?'투표를 마쳤어요.':'밤 행동을 마쳤어요.')+' 다른 참가자를 기다려 주세요.':
  day?'한 명을 골라 질문하거나 투표하세요.':show?tasks[self.role]:'내 역할을 확인하고 밤 행동을 선택하세요.';
 const users=s.seats.map((p,j)=>{
  const position=over||!p.alive?labels[p.role]+(p.alive?'':' · 탈락'):j===me?(m?'나':'생존'):show&&p.role?labels[p.role]:m?.seats[j]?.online===false?'재접속 대기':'생존';
  return btn('pick-'+j,portrait(j)+'<b>'+who(j)+'</b><small>'+position+'</small>','pmSeat'+(!p.alive?' pmOut':''),'',off(locked||!options.includes(j)||!show&&!day)+' aria-pressed="'+(selected&&target===j)+'"');
 }).join('');
 const canAsk=selected&&!s.asked.includes(target);
 const claim=v=>s.claim?.[0]===target&&s.claim[1]===v;
 const quick=(key,title,disabled)=>btn(key,title,'line','',off(!selected||locked||disabled));
 const questions=!options.length?'':day?'<div class="mfQuick">'+quick('ask',selected&&!canAsk?'답변 완료':'질문하기',!canAsk)+quick('doubt','의심해요',claim(1))+quick('trust','믿어요',claim(-1))+'</div>':
  team?quick('plan','팀에 지목 제안',false):'';
 const sleep=options.includes(-1);
 const decision=options.length&&(day||show)?btn('vote',sleep?'잠들기':selected?who(target)+' · '+(day?'투표 확정':'선택 확정'):'대상을 선택하세요','primary','',off(locked||!sleep&&!selected)):'';
 const progress=m&&!over?'<small class="mfProgress">'+(day?'투표':'밤 행동')+' 완료 '+s.submitted+'/'+s.required+'명</small>':'';
 const brief=over?'':'<p class="pmCaption">'+hint+'</p>';
 const ballot='<section class="mfBallot">'+brief+'<div class="pmPeople">'+users+'</div>'+questions+decision+progress+'</section>';
 const privacy=m?'':' 혼자 할 때 직접 입력한 내용과 밤 대화는 이어하기에 저장하지 않아요.';
 const rules=over?'':'<details class="mfRules"><summary>규칙 보기 · 마피아 '+s.roles+'명</summary><p>'+mafiaGuide+' '+mafiaDetail+privacy+'</p></details>';
 return status+win+(report?'<div class="pmNote">'+report+'</div>':'')+news+
   '<div class="mfTable">'+(over||!day&&!team?ballot+talk:talk+ballot)+'</div>'+history+rules;
}
