'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const C=require('../src/core.js');
const {prepareWorkReply,responseRecipient}=require('../server/call-responses.cjs');
const {recoveryEvents}=require('../server/call-delivery.cjs');

for(const kind of ['queue','desk'])test(kind+' work reply is persisted once and only recoverable by its sender',()=>{
 const at=1800000000000;
 let state=C.createState(at);
 let ref;
 if(kind==='queue'){
  state=C.reduce(state,{type:'QUEUE_ADD',chart:'A01',name:'가상 환자'},at,'sender');
  const queueId=state.queue[0].id;
  state=C.reduce(state,{type:'QUEUE_CALLED',queueId,targetStation:'therapy',sourceStation:'frontdesk'},at,'sender');
  ref={queueId,calledAt:at};
 }else{
  state=C.reduce(state,{type:'DESK_CALL_RECORD',callId:'d1',targetStation:'therapy',sourceMode:'frontdesk',callText:'시험 호출'},at,'sender');
  ref={callId:'d1',calledAt:at};
 }
 const request={...ref,replyText:'확인했습니다',station:'therapy'};
 const actor={id:'receiver'};
 assert.throws(()=>prepareWorkReply(state,{...request,station:'manual'},actor,at+1,C),/변경/);
 assert.throws(()=>prepareWorkReply(state,{...request,calledAt:at-1},actor,at+1,C),/변경/);
 const {next,notice}=prepareWorkReply(state,request,actor,at+1,C);
 C.validate(next);
 assert.equal(notice.message,'확인했습니다');
 assert.equal(notice.status,'reply');
 assert.equal(notice.responseOnly,true);
 const client=(id,station)=>({res:{},user:{id},station});
 assert(responseRecipient(client('sender','radiology'),notice,()=>true));
 assert(!responseRecipient(client('other','frontdesk'),notice,()=>true));
 assert.deepEqual(recoveryEvents(next,{id:'sender'},'frontdesk',at+2),[{type:'call-response',data:notice}]);
 assert.deepEqual(recoveryEvents(next,{id:'other'},'frontdesk',at+2),[]);
 assert.deepEqual(recoveryEvents(next,actor,'therapy',at+2),[]);
 assert.deepEqual(prepareWorkReply(next,request,{id:'another-receiver'},at+2,C),{duplicate:true});
 assert.throws(()=>prepareWorkReply(next,{...request,replyText:'다른 문구'},actor,at+2,C),/이미/);
 assert.throws(()=>prepareWorkReply(next,{callId:notice.id,calledAt:notice.at,replyText:'루프',station:'frontdesk'},actor,at+3,C),/변경/);
});

function element(tag){
 return {tag,dataset:{},style:{},querySelector(){return null;},children:[],classList:{add(){}},append(...items){this.children.push(...items);},prepend(...items){this.children.unshift(...items);},replaceChildren(){this.children=[];},setAttribute(){},focus(){},addEventListener(){}};
}
test('shared composer closes locally, prevents an in-flight second send, and renders reply-only events with close only',async()=>{
 const box={window:{},document:{createElement:element,createTextNode:text=>({tag:'#text',textContent:text})}};
 vm.runInNewContext(fs.readFileSync(__dirname+'/../public/call-reply.js','utf8'),box);
 const {mount,header}=box.window.PTCallReply;
 const card=element('article');header(card,{sourceStation:'frontdesk',at:1800000000000,title:'호출',message:'시험 알림'});
 assert.deepEqual(card.children.map(node=>node.tag),['header','p']);
 assert.equal(card.children[0].children[0].textContent,'안내데스크');
 assert.equal(card.children[0].children[1].dateTime,new Date(1800000000000).toISOString());
 let closed=0,posts=0,resolve;
 const options={id:'a',ref:{callId:'original',calledAt:100},canSend:()=>true,close:()=>closed++,send:body=>{
  posts++;assert.equal(body.replyText,'자유 답신');return new Promise(r=>{resolve=r;});
 }};
 const local=element('div');mount(local,options);local.children[1].children[0].onclick();
 assert.equal(closed,1);assert.equal(posts,0);
 const root=element('div');mount(root,options);
 const [panel,footer]=root.children;
 const input=panel.children.find(x=>x.tag==='textarea'),send=footer.children[1];
 assert.equal(panel.children[1].children.length,6);
 assert.equal(send.textContent,'답신 보내기');
 input.value='자유 답신';
 const first=send.onclick();await send.onclick();assert.equal(posts,1);
 resolve();await first;assert.equal(closed,2);
 const final=element('div');mount(final,{...options,ref:null});assert.deepEqual(final.children[0].children.map(x=>x.textContent),['닫기']);
});
