'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const O=require('../server/reply-operations.cjs'),C=require('../src/core.js'),{prepareWorkReply}=require('../server/call-responses.cjs'),{recoveryEvents}=require('../server/call-delivery.cjs');
const now=1800000000000,user={id:'receiver',role:'staff',nickname:'담당자'},owner={id:'owner',role:'owner'};
test('personal successful replies rank once, remain account/station scoped and retain pinned tie rule',()=>{
 const row=(id,text,actor='receiver',to='therapy',at=now)=>({id,at,from:'frontdesk',to,activity:[],reply:{id:'reply:'+id,at:at+1,text,actor:{id:actor}}});
 const state={replyOperations:{groups:[],records:[row('a','확인했습니다'),row('b','확인했습니다'),row('c','지금 가능해요'),row('d','지금 가능해요'),row('e','곧 호출드릴게요','other'),row('f','곧 호출드릴게요','receiver','radiology'),row('old','곧 호출드릴게요','receiver','therapy',now-31*86400000)]}};
 let p=O.preferences(state,user,'therapy',now);assert.equal(p.defaultReply,'지금 가능해요');assert.equal(p.usage.find(x=>x.text==='확인했습니다').count,2);
 O.savePhrases(state.replyOperations,{scope:'personal',revision:0,items:[],defaultReply:'지금 가능해요',autoDefault:true},user);
 p=O.preferences(state,user,'therapy',now);assert.equal(p.defaultReply,'지금 가능해요');
 O.savePhrases(state.replyOperations,{scope:'personal',revision:1,items:[],defaultReply:'고정 안내',autoDefault:false},user);
 assert.equal(O.preferences(state,user,'therapy',now).defaultReply,'고정 안내');
 assert.equal(O.preferences(state,{id:'fresh',role:'staff'},'therapy',now).defaultReply,'물리치료실로 들어오세요');
 assert.throws(()=>O.savePhrases(state.replyOperations,{scope:'therapy',revision:0,items:[],autoDefault:true},owner),{status:400});
});
test('one successful original call reply retains patient, original text and author through recovery without double counting',()=>{
 let state=C.reduce(C.createState(now),{type:'DESK_CALL_RECORD',callId:'first',callName:'테스트',targetStation:'therapy',sourceMode:'frontdesk',callText:'테스트님 입실 전 확인해주세요.'},now,'sender');
 O.noteCall(state,{id:'first',at:now});const ops=O.operations(state,now);
 const request={callId:'first',calledAt:now,station:'therapy',replyText:'확인했습니다',requestId:'same-retry'};
 const saved=prepareWorkReply(state,request,user,now+1,C);O.noteReply(saved.next,ops,'first',user,now+1,saved.notice);saved.next.replyOperations=ops;
 assert.equal(saved.notice.name,'테스트');assert.equal(saved.notice.originalCallText,'테스트님 입실 전 확인해주세요.');assert.equal(saved.notice.replyAuthor,'담당자');
 assert.equal(recoveryEvents(saved.next,{id:'sender'},'frontdesk',now+2)[0].data.originalCallId,'first');
 assert.deepEqual(prepareWorkReply(saved.next,request,user,now+2,C),{duplicate:true});
 assert.equal(O.preferences(saved.next,user,'therapy',now+2).usage.find(x=>x.text==='확인했습니다').count,1);
 let closed=C.reduce(C.createState(now),{type:'DESK_CALL_RECORD',callId:'closed',targetStation:'therapy',sourceMode:'frontdesk',callText:'일반 안내'},now,'sender');
 O.noteCall(closed,{id:'closed',at:now});const done=O.operations(closed,now);O.mark(closed,done,{station:'therapy',id:'closed',action:'completed'},owner,now+1);closed.replyOperations=done;
 assert.throws(()=>prepareWorkReply(closed,{...request,callId:'closed'},user,now+2,C),{status:409});
});
function element(tag){return {tag,dataset:{},style:{},value:'',children:[],handlers:{},classList:{add(){}},querySelector(){return null;},append(...x){this.children.push(...x);},prepend(...x){this.children.unshift(...x);},replaceChildren(){this.children=[];},setAttribute(k,v){this[k]=v;},focus(){},addEventListener(k,v){this.handlers[k]=v;}};}
function composer(options){
 const box={window:{},document:{createElement:element,createTextNode:text=>({textContent:text})},crypto:{randomUUID:()=> 'fixed-request'},};
 vm.runInNewContext(fs.readFileSync(__dirname+'/../public/call-reply.js','utf8'),box);
 const root=element('section');box.window.PTCallReply.mount(root,{id:'call-one',ref:{callId:'patient-one',calledAt:100,station:'therapy'},mode:'therapy',canSend:()=>true,close(){},...options});
 const [panel,footer]=root.children;return {api:box.window.PTCallReply,root,panel,input:panel.children.find(x=>x.tag==='textarea'),send:footer.children[1],picks:panel.children.find(x=>x.className==='call-reply-presets')};
}
test('web message formatter retains exact original phrases and safely separates original call from reply',()=>{
 const {api}=composer({send:async()=>{}});
 assert.equal(api.noticeMessage({name:'다른환자',message:'테스트님 물리치료실로 들어오세요.'}),'테스트님 물리치료실로 들어오세요.');
 assert.equal(api.noticeMessage({message:'입실 전 확인해주세요.'}),'입실 전 확인해주세요.');
 assert.equal(api.noticeMessage({name:'김님',targetStation:'therapy'}),'김님 물리치료실로 들어오세요.');
 const text=api.noticeMessage({name:'테스트',originalCallText:'테스트님 호출',message:'확인했습니다',replyAuthor:'직원'},false,'call-response');assert.match(text,/원래 호출 · 테스트님 호출\n답신 · 확인했습니다/);
 assert(!api.noticeMessage({name:'비공개',message:'비밀',originalCallText:'원문'},true).includes('비공개'));
});
test('web send priority is typed, explicit choice, server-ranked default; selecting never overwrites draft',async()=>{
 let sent;const c=composer({loadPhrases:async()=>({items:['고정','많이 사용'],defaultReply:'많이 사용'}),send:async r=>{sent=r;}});
 await Promise.resolve();await c.send.onclick();assert.equal(sent.replyText,'많이 사용');
 const d=composer({id:'two',send:async r=>{sent=r;}});d.input.value='직접 입력';d.picks.children[1].onclick();assert.equal(d.input.value,'직접 입력');await d.send.onclick();assert.equal(sent.replyText,'직접 입력');
 const e=composer({id:'three',send:async r=>{sent=r;}});e.picks.children[2].onclick();await e.send.onclick();assert.equal(sent.replyText,'지금 가능해요');
});
test('uncertain reply retry freezes request text and original call across remount; duplicate click stays blocked',async()=>{
 let reject,posts=[];const c=composer({send:r=>{posts.push(r);return new Promise((resolve,rj)=>{reject=rj;});}});
 c.input.value='가상 답신';const first=c.send.onclick();await c.send.onclick();assert.equal(posts.length,1);reject(Error('결과 불확실'));await first;
 const draft=c.api.snapshot(c.root);assert.equal(draft.attempt.callId,'patient-one');assert.equal(c.input.readOnly,true);
 const d=composer({id:'different-render',ref:{callId:'patient-two',calledAt:200},draft,send:async r=>posts.push(r)});
 d.input.value='바뀐 문구';await d.send.onclick();assert.equal(posts[1].replyText,'가상 답신');assert.equal(posts[1].callId,'patient-one');assert.equal(posts[1].requestId,posts[0].requestId);
});
test('explicit empty server catalog disables default send and definitive rejection preserves editable draft',async()=>{
 const c=composer({loadPhrases:async()=>({items:[],defaultReply:''}),send:async()=>{throw Object.assign(Error('완료된 호출'),{status:409});}});
 await Promise.resolve();assert.equal(c.send.disabled,true);c.input.value='내 초안';await c.send.onclick();assert.equal(c.input.value,'내 초안');assert.equal(c.input.readOnly,false);
});
for(const kind of ['desk','queue'])test('atomic named '+kind+' response produces one named alert over live/recovery/restart, retaining status and unrelated calls',()=>{
 const S=require('../server/signal-actions.cjs'),T=require('../server/signal-team.cjs');let state=C.createState(now),ref;
 if(kind==='desk'){state=C.reduce(state,{type:'DESK_CALL_RECORD',callId:'origin',callName:'테스트',targetStation:'therapy',sourceMode:'frontdesk',callText:'테스트님 호출'},now,'sender');ref={callId:'origin',calledAt:now};}
 else{state=C.reduce(state,{type:'QUEUE_ADD',chart:'C01',name:'테스트'},now,'sender');state=C.reduce(state,{type:'QUEUE_CALLED',queueId:state.queue[0].id,targetStation:'therapy',sourceStation:'frontdesk'},now,'sender');ref={queueId:state.queue[0].id,calledAt:now};}
 const request={...ref,status:'ready',template:'{name}님 물리치료실로 들어오세요.',targetStation:'frontdesk',requestId:require('node:crypto').randomUUID()};
 const result=S.prepare(state,request,user,C,now+1);assert.equal(result.payload.text,'테스트님 물리치료실로 들어오세요.');assert.equal(kind==='desk'?result.state.deskCallStatuses.find(x=>x.id==='origin').status:result.state.queue[0].callResponse.status,'ready');
 for(const restored of [result.state,JSON.parse(JSON.stringify(result.state))]){
  const events=T.reliableEvents(restored,{id:'sender'},'frontdesk',now+2);assert.equal(events.length,1);assert.equal(events[0].type,'desk-call');assert.equal(events[0].data.text,result.payload.text);assert.equal(events[0].data.name,'테스트');
 }
 assert.equal(S.prepare(result.state,request,user,C,now+2).replayed,true);
 const unrelated=C.reduce(result.state,{type:'DESK_CALL_RECORD',callId:'other',callName:'다른환자',targetStation:'frontdesk',sourceMode:'therapy',callText:'다른환자님 물리치료실로 들어오세요.'},now+3,'sender');
 assert.equal(T.reliableEvents(unrelated,{id:'sender'},'frontdesk',now+4).filter(x=>x.type==='desk-call').length,2);
});
test('web call defaults follow the actual received call station while workspace mode is independent',async()=>{
 const source=fs.readFileSync(__dirname+'/../src/queue-call-ui.js','utf8'),start=source.indexOf('function flowReplyMode()'),end=source.indexOf('function closeVisibleCalls()',start);let mounted,path;
 const box={frontdeskMode:true,manualWorkMode:false,queueCallStation:'therapy',currentUser:{id:'receiver'},savedCallPresets:()=>[],window:{PTCallReply:{track(){},mount:(root,options)=>{mounted=options;}}},flowReplyApi:async p=>{path=p;return {items:['확인'],defaultReply:'확인'};},closeQueueCallCard(){},toast(){}};
 vm.runInNewContext(source.slice(start,end),box);box.mountFlowCallReply({querySelector:()=>({})},{id:'original',at:100},{callId:'original',calledAt:100});await mounted.loadPhrases('frontdesk');assert.equal(path,'/api/reply-operations?station=therapy');
});
test('installer inspector accepts encrypted144 and preserves the vault while rejecting unknown future engines',async t=>{
 const path=require('node:path'),os=require('node:os'),net=require('node:net'),root=path.resolve(__dirname,'..'),dir=fs.mkdtempSync(path.join(os.tmpdir(),'inspect145-')),A=require('../server/local-auth.cjs');
 t.after(()=>fs.rmSync(dir,{recursive:true,force:true,maxRetries:10,retryDelay:100}));fs.cpSync(path.join(root,'server'),path.join(dir,'server'),{recursive:true});
 fs.writeFileSync(path.join(dir,'package.json'),JSON.stringify({name:'physio-board',version:'1.9.144'}));const data=path.join(dir,'data-secure'),vault=await A.createVault(data,'synthetic','Synthetic145-Inspect!');
 fs.writeFileSync(path.join(data,'board.enc'),JSON.stringify(A.seal(C.createState(Date.now(),false),vault.key)));vault.key.fill(0);const before=fs.readFileSync(path.join(data,'board.enc'));
 const socket=net.createServer();await new Promise(r=>socket.listen(0,'127.0.0.1',r));const port=socket.address().port;await new Promise(r=>socket.close(r));fs.writeFileSync(path.join(dir,'.env'),'APP_MODE=local-secure\nHOST=127.0.0.1\nPORT='+port+'\nPUBLIC_ORIGIN=http://127.0.0.1:'+port+'\n');
 const inspect=require('../updates/v1.9.145/inspect.cjs').inspect;const result=await inspect(dir);assert.equal(result.version,'1.9.144');assert.equal(result.running,false);assert.deepEqual(fs.readFileSync(path.join(data,'board.enc')),before);
 fs.writeFileSync(path.join(dir,'package.json'),JSON.stringify({name:'physio-board',version:'1.9.999'}));await assert.rejects(inspect(dir),/서버 폴더/);assert.deepEqual(fs.readFileSync(path.join(data,'board.enc')),before);
});
test('authoritative reply delivery remains explicit in full and unchanged team snapshots',()=>{
 const T=require('../server/signal-team.cjs'),state=C.createState(now);
 assert.equal(T.sync(state,user,now,null,'therapy').replyEventsAuthoritative,true);
 assert.equal(T.sync(state,user,now,state.revision,'therapy').replyEventsAuthoritative,true);
});
