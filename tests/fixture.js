import { mount } from './ui.js';

const now=Date.now(), me={id:'trainer',username:'교육 담당'};
const sample=[
 ['therapy','동명이인','DEMO-101','어깨','표층열치료'],
 ['therapy','동명이인','DEMO-102','허리','간섭파치료'],
 ['therapy','예시 환자 가','DEMO-103','오른쪽 발목','체외충격파 6,000타']
];
const rows=sample.map(([,name,chart,body],i)=>({id:'demo-'+i,name,chart,body}));
const beds=Array.from({length:8},(_,i)=>({
  ...(rows[i]||{}),id:'bed-'+i,label:(i+1)+'번',number:i+1,x:i%2,y:Math.floor(i/2),
  visitId:i<3?'visit-'+i:'',readiness:'ready',needsReview:i===2,free:i===1,
  memo:i===0?'치료 전 상태 확인':'',caution:i===1?'자세 변경 시 안내':'',
  therapies:i<3?[{label:sample[i][4],deadlineAt:now+450000+i*90000,status:i===2?'finished':'running'}]:[]
}));
const queues=rows.map((row,i)=>({...row,status:'waiting',createdAt:now-240000+i*61000,plannedTreatmentLabel:sample[i][4]}));
const chatRows=Array.from({length:18},(_,i)=>({
  id:'message-'+i, at:now-(18-i)*96000,senderId:i%3?'staff-a':me.id,
  sender:i%3?'안내데스크 예시':'교육 담당',
  text:[
    '오전 예약표를 확인했습니다.',
    '다음 대기 환자가 도착했습니다. 준비되면 알려주세요.',
    '확인했습니다.\n베드 배정 후 안내하겠습니다.',
    '길이가 긴 메시지에서 줄바꿈과 말풍선 너비가 어떻게 바뀌는지 확인합니다.'
  ][i%4]
}));
const notes=[{id:'note-1',at:now-400000,senderId:'staff-a',sender:'안내데스크 예시',message:'교육용 쪽지입니다.',recipients:[{id:me.id}]}];
let last=null;
function push(body, kind) {
  const target=kind==='notes'?notes:chatRows;
  const before=target.find(row=>row.id===body.requestId);
  if(before)return kind==='notes'?{stored:true}:{ok:true,message:before};
  const row={...body,id:body.requestId,sender:me.username,senderId:me.id,at:Date.now(),...(body.game?{text:'교육용 놀이 기록'}:{})};
  target.push(row);return kind==='notes'?{stored:true}:{ok:true,message:row};
}
const backend={
  preview:true,station:'therapy',route:view=>'./fixture.html?view='+view,init:async()=>me,
  presets:()=>({primary:{template:'{name}님 물리치료실로 들어오세요.',targetStation:'frontdesk'},custom:[
    {label:'치료실',template:'{name}님 치료실로 들어오세요.',targetStation:'frontdesk'},
    {label:'대기',template:'{name}님 잠시 기다려 주세요.',targetStation:'frontdesk'},
    {label:'베드 배정',template:'{name}님 베드로 안내합니다.',targetStation:'frontdesk'},
    {label:'상담',template:'{name}님 상담을 안내합니다.',targetStation:'frontdesk'}
  ]}),
  match:async query=>rows.filter(row=>[row.name,row.chart].includes(query)),
  async call(row,preset,requestId){last={row,preset,requestId};return {ok:true};},
  board:async()=>({beds,queues,serverAt:Date.now(),revision:1}),
  chat:async()=>({messages:chatRows}),
  notes:async()=>({messages:notes,unread:notes.filter(row=>row.recipients?.some(recipient=>!recipient.readAt)).length}),
  directory:async()=>[{id:'staff-a',username:'안내데스크 예시'}],
  send:async(kind,body)=>push(body,kind),
  read:async id=>{const readAt=Date.now();notes.find(row=>row.id===id).recipients[0].readAt=readAt;return {readAt};},
  events(handlers){queueMicrotask(handlers.open);return ()=>{};},
  notice(type){const message=type==='chat';return {
    title:message?'직원채팅 알림':'환자 호출',sender:'안내데스크 예시',at:now,
    text:message?'다음 대기 환자 안내를 확인해 주세요.':'교육용 예시 환자를 물리치료실로 안내해 주세요.',
    replies:message?['확인했습니다.','잠시만 기다려주세요.','곧 연락드리겠습니다.','지금 가능합니다.']:null,
    reply:async value=>{last={reply:value};},confirm:async()=>{last={confirmed:true};}
  };}
};
window.fixtureState=()=>({last,chatRows,notes});
mount(document.getElementById('work'),backend);
