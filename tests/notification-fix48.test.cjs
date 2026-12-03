'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const source=fs.readFileSync(require.resolve('../public/call-reply.js'),'utf8');
const {preferences,savePhrases}=require('../server/reply-operations.cjs');
function node(tag){
 return {tag,value:'',dataset:{},querySelector(){return null;},style:{},children:[],events:{},attributes:{},classList:{add(){}},append(...x){this.children.push(...x);},prepend(...x){this.children.unshift(...x);},replaceChildren(){this.children=[];},setAttribute(k,v){this.attributes[k]=v;},addEventListener(k,f){this.events[k]=f;}};
}
function mounted(options={}){
 const scope={window:{},document:{createElement:node}};
 vm.runInNewContext(source,scope);
 const root=node('div'),sent=[],events=[];
 const api=scope.window.PTCallReply;
 api.mount(root,{id:'call-123',ref:{callId:'call-123',calledAt:123},mode:'therapy',canSend:()=>true,close:()=>events.push('close'),send:async x=>{sent.push(x.replyText);},...options});
 const [panel,footer]=root.children;
 return {api,root,picks:panel.children.find(x=>x.className==='call-reply-presets'),input:panel.children.find(x=>x.tag==='textarea'),hint:panel.children.find(x=>x.className==='call-reply-default'),status:panel.children.find(x=>x.className==='call-reply-status'),close:footer.children[0],send:footer.children[1],sent,events};
}
test('single click selects without sending; double click sends exactly once and ignores touch',async()=>{
 let sendCount=0,finish;
 const x=mounted({send:()=>{sendCount++;return new Promise(resolve=>{finish=resolve;});}});
 const pick=x.picks.children[0];pick.onclick();
 assert.equal(pick.attributes['aria-pressed'],'true');assert.equal(sendCount,0);
 pick.events.dblclick({pointerType:'touch',preventDefault(){}});assert.equal(sendCount,0);
 const mouse={preventDefault(){}};pick.events.dblclick(mouse);pick.events.dblclick(mouse);
 assert.equal(sendCount,1);assert.equal(x.send.disabled,true);finish();await new Promise(resolve=>setImmediate(resolve));
 assert.deepEqual(x.events,['close']);
});
test('typed text outranks selection; empty submit awaits saved default; unknown mode is safe',async()=>{
 const typed=mounted();typed.picks.children[0].onclick();typed.input.value='직접\n답신';await typed.send.onclick();
 assert.deepEqual(typed.sent,['직접 답신']);
 let load;
 const saved=mounted({mode:'frontdesk',loadPhrases:()=>new Promise(resolve=>{load=resolve;})});
 const send=saved.send.onclick();assert.deepEqual(saved.sent,[]);
 load({items:[],defaultReply:'접수에서 확인 중입니다.'});await send;assert.deepEqual(saved.sent,['접수에서 확인 중입니다.']);
 const unknown=mounted({mode:'unknown'});await unknown.send.onclick();assert.deepEqual(unknown.sent,['확인했습니다']);
});
test('failed transmission preserves input, and local close never sends or acknowledges',async()=>{
 let calls=0;
 const x=mounted({send:async()=>{if(++calls===1)throw Error('연결 오류');}});
 x.input.value='보존할 문구';
 await x.send.onclick();assert.deepEqual(x.events,[]);assert.equal(x.status.textContent,'연결 오류');assert.equal(x.input.value,'보존할 문구');
 await x.send.onclick();assert.deepEqual(x.events,['close']);
 let ack=0,closed=0;
 const root=node('div');x.api.mount(root,{id:'timer',canSend:()=>true,ack:async()=>ack++,close:()=>closed++});
 const footer=root.children.at(-1);footer.children[0].onclick();
 assert.equal(ack,0);assert.equal(closed,1);await footer.children[1].onclick();assert.equal(ack,1);
});
test('defaults use existing phrase storage with revision and admin authorization',()=>{
 const ops={groups:[]},owner={id:'admin',role:'owner'},staff={id:'staff',role:'staff'};
 savePhrases(ops,{scope:'therapy',items:['빠른 문구'],revision:0,defaultReply:'치료실 앞에서 대기해 주세요'},owner);
 const state={replyOperations:ops};
 assert.equal(preferences(state,staff,'therapy').defaultReply,'치료실 앞에서 대기해 주세요');
 assert.equal(preferences(state,staff,'frontdesk').defaultReply,'잠시만 기다려주세요');
 assert.equal(preferences(state,staff,'radiology').defaultReply,'확인했습니다');
 assert.throws(()=>savePhrases(ops,{scope:'therapy',items:[],revision:1,defaultReply:'다른 문구'},staff),{status:403});
 assert.throws(()=>savePhrases(ops,{scope:'therapy',items:[],revision:0,defaultReply:'다른 문구'},owner),{status:409});
 savePhrases(ops,{scope:'therapy',items:['수정'],revision:1},owner);
 assert.equal(preferences(state,staff,'therapy').defaultReply,'치료실 앞에서 대기해 주세요');
});
test('treatment body distinguishes timer, estimate, actual completion, and missing identity',()=>{
 const {api}=mounted();
 assert.equal(api.treatment({bedLabel:'7번 베드',therapy:'표층열'},false),'7번 베드\n표층열 · 타이머 종료');
 assert.match(api.treatment({name:'가상 환자',therapy:'표층열',estimated:true},true),/^환자\n.*종료 예정시간 도달/);
 assert.match(api.treatment({therapy:'표층열',completed:true},false),/시행 완료 기록/);
});
