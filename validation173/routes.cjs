// Run against the exact distributed FLOW runtime, and the Sites domain modules.
'use strict';
const assert=require('node:assert/strict'),path=require('node:path');
const app=path.resolve(process.argv[2]);
const load=n=>require(path.join(app,n));
const R=load('server/call-responses.cjs'),D=load('server/call-delivery.cjs');
const Ops=load('server/reply-operations.cjs');
const C=load((process.argv[3]==='web'?'domain':'src')+'/core.js');
const stamp=Date.UTC(2026,11,14,1,0,0);
let passes=0;
const endpoints=['a','b','c','d'].map(c=>c.repeat(64));
for(const kind of ['desk','queue'])for(const from of ['frontdesk','therapy','manual','radiology']){
 const to=from==='frontdesk'?'therapy':'frontdesk';
 let state=C.createState(stamp);
 const user={id:'d',role:'staff'};
 let input={calledAt:stamp,station:to,replyText:'확인했습니다'};
 if(kind==='desk'){
  input.callId='synthetic';
  state=C.reduce(state,{type:'DESK_CALL_RECORD',callId:input.callId,callText:'시험 호출',sourceMode:from,targetStation:to},stamp,'a');
 }else{
  state=C.reduce(state,{type:'QUEUE_QUICK_ADD',name:'가상확인',chart:'QA-164',identityStatus:'unresolved',sourceMode:'frontdesk'},stamp-1,'a');
  input.queueId=state.queue.at(-1).id;
  state=C.reduce(state,{type:'QUEUE_CALLED',queueId:input.queueId,targetStation:to,sourceStation:from},stamp,'a');
 }
 const row=kind==='desk'?state.deskCallStatuses[0]:state.queue.at(-1);
 const recipients=[['a',from,0],['b',from,1],['a',from,2],['d',to,3],['a',to,0]];
 for(const direct of [false,true]){
  if(direct){row.originRoute=endpoints[0];row.originAt=stamp;}
  const b={...input,...direct?{replyScope:'sender'}:{}};
  const t=stamp+635000;
  const {next,notice}=R.prepareWorkReply(state,b,user,t,C);
  C.validate(next);
  assert.equal(notice.targetStation,from);
  for(const [id,station,key] of recipients){
   const originRoute=endpoints[key],want=station===from&&(!direct||key===0);
   const client={user:{id},res:{},station,originRoute};
   assert.equal(R.responseRecipient(client,notice,()=>true),want,'live '+[kind,from,id,key,station,direct]);
   assert.equal(R.responseRecipient(client,notice,()=>false),false);
   const poll=at=>D.recoveryEvents(next,client.user,station,at,originRoute).filter(e=>e.data.id===notice.id);
   assert.equal(poll(t+200).length,+want,'recovery '+[kind,from,id,key,direct]);
   assert.equal(poll(t+600001).length,0);
   if(want&&!direct){
    const ops=Ops.operations(next,t);Ops.noteReply(next,ops,notice.originalCallId||input.callId||'queue:'+input.queueId+':'+stamp,user,t,notice);
    Ops.mark(next,ops,{action:'read',id:notice.id,station},client.user,t+200);
   }
   if(process.argv[3]!=='web'){
    const s=load('server/signal-team.cjs');
    assert.equal(s.sync(next,client.user,t+200,null,station,originRoute).events.filter(e=>e.data.id===notice.id).length,+want);
   }
   passes++;
  }
  assert(R.prepareWorkReply(next,b,user,t+1,C).duplicate);
  assert.throws(()=>R.prepareWorkReply(next,{...b,replyScope:direct?'department':'sender'},user,t+1,C));
  assert.throws(()=>R.prepareWorkReply(state,{...input,replyScope:'all'},user,t+1,C));
  assert.throws(()=>R.prepareWorkReply(state,{...input,station:from},user,t+1,C));
  assert.throws(()=>R.prepareWorkReply(state,{...input,calledAt:stamp-1},user,t+1,C));
 }
 row.originAt=stamp-1;
 assert.throws(()=>R.prepareWorkReply(state,{...input,replyScope:'sender'},user,stamp+1,C));
}
console.log('PASS',passes,'recipient cases: two call types x four departments x two scopes x five endpoints');
