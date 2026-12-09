const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const {responseNotice}=require('../server/call-responses.cjs'),{recoveryEvents,CallDelivery}=require('../server/call-delivery.cjs');
function fixture(status,desk=false){const at=1000000,row=desk?{id:'d',at:at-1000,responseAt:at,status,targetStation:'manual',actor:'sender',callName:'테스트'}:{id:'q',name:'테스트',status:'waiting',lastCalledAt:at-1000,lastCalledBy:'sender',callStation:'therapy',callResponse:{status,at}};return {beds:[],settings:{},queue:desk?[]:[row],deskCallStatuses:desk?[row]:[]};}
for(const desk of [false,true])test('silent acknowledgement, actionable replies and recovery: '+(desk?'desk':'queue'),()=>{
 const input=desk?{callId:'d'}:{queueId:'q'},previous={queue:[],deskCallStatuses:[]};
 const quiet=fixture('acknowledged',desk);assert.equal(responseNotice(previous,quiet,input),null);assert.equal(recoveryEvents(quiet,{id:'sender'},'frontdesk',1000000).length,0);
 for(const status of ['ready','hold']){const s=fixture(status,desk),n=responseNotice(previous,s,input);assert.equal(n.status,status);assert.match(n.message,status==='ready'?/들어오세요/:/잠시 대기해주세요/);assert.equal(recoveryEvents(s,{id:'sender'},'frontdesk',1000000).length,1);}
});
test('web silently consumes legacy acknowledgement but still displays actionable replies',()=>{
 const src=fs.readFileSync(__dirname+'/../src/queue-call-ui.js','utf8');const fn=src.slice(src.indexOf('function receiveCallResponse('),src.indexOf('// Reconcile against'));
 let popup=0,speech=0,receipt=0;const ctx={queueCallCanUse:()=>true,localClosedCall:()=>false,queueCallSeen:new Set(),queueCallStation:'frontdesk',currentUser:{id:'sender'},stationName:()=> '물리치료실',workPrefs:{privacy:false},time:()=>'',confirmCallArrival:()=>receipt++,showQueueCallNotice:()=>{popup++;return true},queueCallSpeech:()=>speech++};ctx.window=require('./helpers/call-reply-v145.cjs');vm.createContext(ctx);vm.runInContext(fn,ctx);
 ctx.receiveCallResponse({id:'a',status:'acknowledged',sourceStation:'therapy'});assert.deepEqual([popup,speech,receipt],[0,0,1]);ctx.receiveCallResponse({id:'b',status:'ready',sourceStation:'therapy'});assert.deepEqual([popup,speech,receipt],[1,1,2]);ctx.receiveCallResponse({id:'b',status:'ready',sourceStation:'therapy'});assert.equal(popup,1);
});
test('transport receipt tracking remains, server emits no arrival toast event',()=>{
 const source=fs.readFileSync(__dirname+'/../server/server.cjs','utf8');assert(source.includes('callDelivery.ack(events,input.ids,user,client)'));assert(!source.includes('event: call-delivery'));
 const d=new CallDelivery(),e=[{data:{id:'call'}}],u={id:'u'};d.ack(e,['call'],u,'page');assert.equal(d.pending(e,u,'page').length,0);
});
