'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs/promises'),os=require('node:os'),path=require('node:path'),vm=require('node:vm'),crypto=require('node:crypto');
const {spawn}=require('node:child_process'),{once}=require('node:events');
const C=require('../src/core.js'),A=require('../server/local-auth.cjs');
const links=require('../server/mobile-push-links.cjs');
const {MobilePush}=require('../server/mobile-push.cjs');
const {StaffInbox}=require('../server/staff-inbox.cjs');
const root=path.resolve(__dirname,'..'),user={id:'staff-fixture',role:'staff',username:'가상직원'};
const token='00000000-0000-4000-8000-000000000042',at=Date.parse('2026-11-12T11:00:00Z');
function scenario(time,actor=user.id){
 let board=C.createState(time-70000),bedId=board.beds[0].id;
 board=C.reduce(board,{type:'ADMIT',bedId,name:'가상사이',chart:'SYN-42',therapies:[{therapyId:'heat',seconds:60}]},time-69000,actor);
 const t=board.sessions[0];
 board=C.reduce(board,{type:'START',sessionId:t.id},time-60000,actor);
 board=C.reduce(board,{type:'TICK'},time,actor);
 const event={kind:'treatment',id:board.alerts[0].id};
 return {board,event,t,bedId};
}
const binding=(board,event,time=at)=>({id:token,userId:user.id,event,binding:links.capture(board,event,time),expiresAt:time+60000,routing:{scope:'all'}});
const status=async(board,record,time=at)=>await links.resolve(board,null,user,record,time);

test('Fix42 treatment links resolve exact session, do not follow a moved visit or reused bed, and distinguish completed',async()=>{
 const {board,event,t,bedId}=scenario(at);
 const record=binding(board,event);
 assert.deepEqual(await status(board,record),{status:'active',target:{kind:'bed',bedId,visitId:t.visitId,patientId:t.patientId,sessionId:t.id,alertId:event.id,occurredAt:at}});
 const moved=C.reduce(board,{type:'TRANSFER_VISIT',bedId,visitId:t.visitId,toBedId:board.beds[1].id,expectedRevision:board.revision},at+500,user.id);
 assert.deepEqual(await status(moved,record,at+501),{status:'expired'});
 assert.deepEqual(await status(moved,binding(moved,event),at+501),{status:'expired'});
 const ack=C.reduce(board,{type:'ACK',alertId:event.id},at+500,user.id);
 assert.deepEqual(await status(ack,record,at+501),{status:'completed'});
 assert.deepEqual(await status(board,record,at+60000),{status:'expired'});
 const missing=structuredClone(board);missing.patients=[];
 assert.deepEqual(await status(missing,record),{status:'unavailable'});
});

test('Fix42 queue and bed calls check canonical IDs, replied/cancelled status and expiry',async()=>{
 const {board:starting,bedId,t}=scenario(at);
 let board=C.reduce(starting,{type:'QUEUE_ADD',name:'가상대기',chart:'Q-42'},at+1,user.id);
 const q=board.queue[0],ref={type:'queue',id:q.id,at:at+2};
 board=C.reduce(board,{type:'QUEUE_CALLED',queueId:q.id,targetStation:'therapy'},ref.at,user.id);
 const e={kind:'call',station:'therapy',id:'initial',callRef:ref},record=binding(board,e,ref.at);
 assert.equal((await status(board,record,at+3)).target.queueId,q.id);
 const cancelled=C.reduce(board,{type:'QUEUE_CANCEL',queueId:q.id,reason:'가상 검증'},at+3,user.id);
 assert.deepEqual(await status(cancelled,record,at+4),{status:'expired'});
 const answered=C.reduce(board,{type:'QUEUE_RESPOND',queueId:q.id,calledAt:ref.at,status:'ready'},at+3,user.id);
 assert.deepEqual(await status(answered,record,at+4),{status:'completed'});
 board=C.reduce(board,{type:'DESK_CALL_RECORD',callId:'bed-call',callName:'가상사이',callText:'베드 호출 문구',targetStation:'therapy'},at+4,user.id);
 board.callRegistrationReceipts=[{actor:user.id,at:at+4,result:{id:'bed-call',registration:{bedId,visitId:t.visitId}}}];
 const desk={kind:'call',id:'bed-call',station:'therapy',callRef:{type:'desk',id:'bed-call',at:at+4}};
 const r=binding(board,desk,at+4);
 assert.equal((await status(board,r,at+5)).target.bedId,bedId);
});

test('Fix42 protects payload contents, requires a new opt-in for custom call text and scopes each device setting',async t=>{
 const dir=await fs.mkdtemp(path.join(os.tmpdir(),'re42-preferences-'));t.after(()=>fs.rm(dir,{recursive:true,force:true}));
 let board=C.createState(at);const clock=()=>at+500;
 const [protectedDevice,detailDevice]=['protected','detail'].map(id=>({endpoint:'https://web.push.apple.com/'+id}));
 const sent=[];
 const mobile=new MobilePush({store:{dir,key:crypto.randomBytes(32),read:async()=>board},member:()=>user,validate:s=>s,now:clock,send:async(sub,body,options)=>sent.push({sub,body:JSON.parse(body),options})});
 await mobile.init();await mobile.configure(true,'test@example.test');
 const prefs={station:'therapy',calls:true,treatments:true,hours:2};
 const types=links.settings(prefs);
 await mobile.subscribe(user,protectedDevice,{scope:'all'},{...prefs,types:{...types,staff:{enabled:true,quiet:true,vibrate:true,important:true,minutes:2}}},'p');
 await mobile.subscribe(user,detailDevice,{scope:'all'},{...prefs,preview:true,previewVersion:2},'d');
 board=C.reduce(board,{type:'DESK_CALL_RECORD',callId:'staff-secret',callName:'가상',callText:'직원 호출 테스트 문구',targetStation:'therapy'},at,user.id);
 board.deskCallStatuses[0].mobileCallKind='staff';
 await mobile.enqueue({kind:'call',station:'therapy',id:'staff-secret',callRef:{type:'desk',id:'staff-secret',at}});await mobile.tick();
 assert.equal(sent.length,2);
 const p=sent.find(x=>x.sub.endpoint===protectedDevice.endpoint);
 const d=sent.find(x=>x.sub.endpoint===detailDevice.endpoint);
 assert.doesNotMatch(JSON.stringify(p.body),/staff-secret|가상|테스트 문구|callRef|bedNumber|patientId/);
 assert.equal(p.options.urgency,'low');assert.equal(p.body.expiresAt,at+120000);
 assert.match(d.body.body,/직원 호출 테스트 문구/);
 assert.notEqual(p.body.link,d.body.link);
 assert.deepEqual(await mobile.resolveLink({...user,id:'someone-else'},p.body.link),{status:'unavailable'});
});

test('Fix42 staff message, urgent work and notices use real recipient and completion data',async t=>{
 const dir=await fs.mkdtemp(path.join(os.tmpdir(),'re42-inbox-'));t.after(()=>fs.rm(dir,{recursive:true,force:true}));
 const inbox=new StaffInbox({dir,key:crypto.randomBytes(32)});
 const m=await inbox.send({id:'sender',username:'가상 발신자'},{message:'가상 메시지',target:user.id},[user]);
 const state=C.createState(at);
 const e={kind:'message',id:m.id,at:m.at},r=binding(state,e,m.at);
 assert.equal((await links.resolve(state,inbox,user,r,m.at)).target.message,'가상 메시지');
 assert.deepEqual(await links.resolve(state,inbox,{...user,id:'wrong'},r,m.at),{status:'unavailable'});
 await inbox.markRead(user,m.id);
 assert.deepEqual(await links.resolve(state,inbox,user,r,m.at),{status:'completed'});
 const work=C.reduce(state,{type:'WORK_REQUEST_CREATE',expectedRevision:state.revision,title:'접수 확인',text:'검증',urgent:true,sourceStation:'frontdesk',targetStation:'therapy'},at,user.id);
 const req=work.workRequests.at(-1);
 const urgent=binding(work,{kind:'urgent',id:req.id,station:'therapy',at});
 assert.equal((await status(work,urgent)).target.kind,'urgent');
 req.status='cancelled';assert.deepEqual(await status(work,urgent),{status:'expired'});
 const notice={id:'notice',active:true,targets:[{userId:user.id}],version:1,reads:[]};
 state.operationsManagement={notices:[notice]};
 const n=binding(state,{kind:'notice',id:'notice:1',noticeId:'notice',version:1,at});
 assert.equal((await status(state,n)).target.kind,'notice');
 notice.version++;assert.deepEqual(await status(state,n),{status:'expired'});
});

test('Fix42 worker routes a cold start, reuses active/background windows and handles platform options',async()=>{
 const src=await fs.readFile(path.join(root,'public/sw.js'),'utf8'),handlers={},opened=[],shown=[];
 let windows=[];
 const self={addEventListener:(type,fn)=>handlers[type]=fn,registration:{scope:'https://staff.test/',showNotification:async(title,options)=>shown.push({title,options})},clients:{matchAll:async()=>windows,openWindow:async url=>opened.push(url)}};
 function Notification(){} Notification.prototype.vibrate=[];
 const mockChannel=class {
  constructor(){this.port1={onmessage:null,close(){}};this.port2={postMessage:()=>this.port1.onmessage?.()};}
 };
 vm.runInNewContext(src,{self,URL,Date:{now:()=>at},MessageChannel:mockChannel,Notification,setTimeout,clearTimeout});
 async function click(){
  let task;handlers.notificationclick({notification:{data:{link:token},close(){}},waitUntil:p=>{task=p;}});await task;
 }
 await click();assert.equal(new URL(opened[0]).searchParams.get('notice'),token);
 let focus=0,posted=0,navigated=0;
 const client={url:'https://staff.test/?view=frontdesk',focus:async()=>{focus++;},postMessage:(msg,[port])=>{posted++;assert.equal(msg.link,token);port.postMessage(true);},navigate:async()=>{navigated++;return client;}};
 windows=[client];await click();
 assert.equal(focus,1);assert.equal(posted,1);assert.equal(navigated,0);assert.equal(opened.length,1);
 client.postMessage=()=>{throw Error('not ready');};await click();
 assert.equal(navigated,1);assert.equal(opened.length,1);
 let task;
 const push=p=>handlers.push({data:{json:()=>p},waitUntil:promise=>{task=promise;}});
 push({title:'가상',body:'가상 본문',link:token,expiresAt:at+1,important:true,vibrate:true,quiet:true});await task;
 assert.equal(shown[0].options.silent,true);assert.equal(shown[0].options.vibrate,undefined);
 push({title:'가상',body:'가상 본문',link:token,expiresAt:at+1,important:true,vibrate:true});await task;
 assert.equal(shown[1].options.requireInteraction,true);assert.equal(shown[1].options.vibrate.length,3);
 push({title:'비공개가 되어야 할 정보',body:'가상 본문',link:token,expiresAt:at});await task;
 assert.doesNotMatch(JSON.stringify(shown[2]),/비공개가 되어야|가상 본문/);
});

test('Fix42 actual app click handlers preserve a link through login, select exact bed and reject stale data',async()=>{
 const src=await fs.readFile(path.join(root,'src/mobile-workflow.js'),'utf8');
 const {board,t,bedId}=scenario(at);
 const selected=[],modals=[];let calls=0,login=0,activeURL=new URL('https://staff.test/');
 const ctx={URL,URLSearchParams,location:{get href(){return activeURL.href;},get search(){return activeURL.search;}},history:{replaceState:(s,t,u)=>{activeURL=new URL(u,activeURL);}},
  authenticatedMode:()=>true,currentUser:null,userCan:()=>!!ctx.currentUser,booted:true,clientDirty:false,busy:false,drag:null,sessionEpoch:1,hasFrontdeskCallDraft:()=>false,
  state:board,frontdeskMode:false,nextReceptionMode:false,selectBed:id=>selected.push(id),closeModal(){},requestAnimationFrame(){},
  showLogin:()=>login++,applyState:s=>{ctx.state=s;},openModal:(title,body)=>modals.push([title,body]),api:async endpoint=>{
   calls++;return endpoint==='/api/state'?{state:board}:{status:'active',target:{kind:'bed',bedId,visitId:t.visitId,patientId:t.patientId,sessionId:t.id}};
  }};
 vm.createContext(ctx);vm.runInContext(src,ctx);
 await vm.runInContext('mobileWorkerMessage({type:"push-open",link:'+JSON.stringify(token)+'})',ctx);
 assert.equal(login,1);assert.equal(calls,0);assert.equal(activeURL.searchParams.get('notice'),token);
 ctx.currentUser=user;await vm.runInContext('openMobileLink()',ctx);
 assert.deepEqual(selected,[bedId]);assert.equal(calls,2);assert.equal(activeURL.searchParams.has('notice'),false);
 ctx.api=async()=>({status:'expired'});
 await vm.runInContext('mobileWorkerMessage({type:"push-open",link:'+JSON.stringify(token)+'})',ctx);
 assert.equal(selected.length,1);assert.match(modals.at(-1)[1],/만료/);
});

test('Fix42 HTTP endpoint rechecks authentication and binds tokens to one account',async t=>{
 const dir=await fs.mkdtemp(path.join(os.tmpdir(),'re42-http-'));
 const base='http://127.0.0.1:19442',password='Synthetic42-Test-Password!';
 const vault=await A.createVault(dir,'owner42',password);
 const config=JSON.parse(await fs.readFile(path.join(dir,'accounts.json'),'utf8'));
 const userId=config.users[0].id,now=Date.now();
 const {board,event,t:session}=scenario(now,userId);
 await fs.writeFile(path.join(dir,'board.enc'),JSON.stringify(A.seal(board,vault.key)));
 const allowed={...binding(board,event,now),userId};
 const blocked={...allowed,id:crypto.randomUUID(),userId:'different'};
 await fs.writeFile(path.join(dir,'mobile-push.enc'),JSON.stringify(A.seal({version:1,enabled:false,subscriptions:[],jobs:[],seen:[],links:[allowed,blocked]},vault.key)));
 const child=spawn(process.execPath,['server/server.cjs'],{cwd:root,env:{...process.env,APP_MODE:'local-secure',DATA_DIR:dir,LOCAL_AUTH_FILE:path.join(dir,'accounts.json'),PT_DATA_KEY:vault.key.toString('base64'),HOST:'127.0.0.1',PORT:'19442',PUBLIC_ORIGIN:base},stdio:'ignore'});
 t.after(async()=>{if(child.exitCode===null){child.kill();await once(child,'exit');}await fs.rm(dir,{recursive:true,force:true});});
 let ready=false;
 for(let i=0;i<100;i++){
  try{if((await fetch(base+'/api/config')).ok){ready=true;break;}}catch{}
  await new Promise(r=>setTimeout(r,30));
 }
 assert(ready,'test server did not start');
 const req=(route,payload,cookie)=>fetch(base+route,{method:'POST',headers:{origin:base,'content-type':'application/json','x-care-version':require('../package.json').version,...(cookie?{cookie}:{})},body:JSON.stringify(payload)});
 assert.equal((await req('/api/push/open',{link:token})).status,401);
 const logged=await req('/api/auth/login',{email:'owner42',password});
 assert.equal(logged.status,200);
 const cookie=logged.headers.getSetCookie().map(v=>v.split(';')[0]).join('; ');
 const opened=await (await req('/api/push/open',{link:token},cookie)).json();
 assert.equal(opened.target.sessionId,session.id);
 assert.deepEqual(await (await req('/api/push/open',{link:blocked.id},cookie)).json(),{status:'unavailable'});
 const save=await req('/api/command',{revision:board.revision,command:{type:'ACK',alertId:event.id}},cookie);
 assert.equal(save.status,200);
 assert.deepEqual(await (await req('/api/push/open',{link:token},cookie)).json(),{status:'completed'});
});
