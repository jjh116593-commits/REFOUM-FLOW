'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs/promises'),os=require('node:os'),path=require('node:path'),crypto=require('node:crypto'),vm=require('node:vm');
const https=require('node:https'),{execFileSync}=require('node:child_process');
const C=require('../src/core.js'),{MobilePush}=require('../server/mobile-push.cjs'),{payload}=require('../server/mobile-push-content.cjs');
const {createQueueCalls}=require('../server/queue-calls.cjs'),{createDeskAnnouncements}=require('../server/desk-announcements.cjs');
const {validateSubscription}=require('../server/server.cjs');
const T=Date.parse('2026-11-12T01:00:00Z');
const user={id:'staff-test',role:'staff'},prefs={station:'therapy',calls:true,treatments:true,hours:4,preview:true,previewVersion:1};
const route={scope:'all'};
const target=id=>{const key=crypto.createECDH('prime256v1');key.generateKeys();return {endpoint:'https://web.push.apple.com/test-'+id,keys:{p256dh:key.getPublicKey().toString('base64url'),auth:crypto.randomBytes(16).toString('base64url')}};};
function board(){
 const s=C.createState(T);
 return C.reduce(s,{type:'ADMIT',bedId:s.beds[2].id,chart:'SYN-41',name:'테스트가상',therapies:[{therapyId:'heat',seconds:60},{therapyId:'deep',seconds:60,trackingMode:'timer'},{therapyId:'laser',trackingMode:'check'}]},T,user.id);
}
async function fixture(t,send){
 const dir=await fs.mkdtemp(path.join(os.tmpdir(),'re-push41-'));
 let state=board(),now=T;
 const sent=[],members={[user.id]:user};
 const options={store:{dir,key:crypto.randomBytes(32),read:async()=>structuredClone(state)},now:()=>now,member:id=>members[id],validate:validateSubscription,send:send|| (async(sub,body,opts)=>sent.push({endpoint:sub.endpoint,body:JSON.parse(body),opts}))};
 const m=new MobilePush(options);
 t.after(async()=>{await m.close();await fs.rm(dir,{recursive:true,force:true});});
 await m.init();await m.configure(true,'push-test@example.test');
 return {dir,m,options,sent,members,get state(){return state;},command(c,at){state=C.reduce(state,c,at,user.id);now=at;},advance(at){now=at;}};
}

test('Fix41: simultaneous timers and explicit completion have separate payloads; re-extension gets its own event',async t=>{
 const f=await fixture(t),a=target('one'),b=target('two'),legacy=target('legacy');
 await f.m.subscribe(user,a,route,prefs,'a');await f.m.subscribe(user,b,route,prefs,'b');
 await f.m.subscribe(user,legacy,route,{...prefs,previewVersion:undefined},'legacy');
 const [heat,deep,check]=f.state.sessions;
 f.command({type:'START',sessionId:heat.id},T+1);
 f.command({type:'START',sessionId:deep.id},T+1);
 f.command({type:'MARK_PERFORMED',sessionId:check.id,visitId:check.visitId},T+500);
 f.command({type:'TICK'},T+61001);
 await f.m.tick();await f.m.tick();
 const got=f.sent.filter(x=>x.endpoint===a.endpoint);
 assert.equal(got.length,3);
 assert.match(got.find(x=>x.body.title.includes('표층열')).body.title,/^테스트가상 환자 · 표층열치료 종료 예정시간 도달$/);
 assert.match(got.find(x=>x.body.title.includes('심층열')).body.body,/3번 베드 · 심층열치료 \(1분\).*실제 치료 완료 여부/);
 assert.match(got.find(x=>x.body.title.includes('레이저')).body.title,/레이저 시행 완료 기록/);
 assert.equal(new Set(got.map(x=>x.opts.topic)).size,3);
 assert.deepEqual(f.sent.filter(x=>x.endpoint===b.endpoint).map(x=>x.opts.topic),got.map(x=>x.opts.topic));
 assert(!f.sent.filter(x=>x.endpoint===legacy.endpoint).some(x=>/테스트가상 환자|SYN-41|표층열|3번 베드/.test(x.body.title+x.body.body)));
 f.command({type:'EXTEND',sessionId:heat.id,seconds:60},T+62000);
 f.command({type:'TICK'},T+123000);
 await f.m.tick();await f.m.tick();
 assert.equal(f.sent.filter(x=>x.endpoint===a.endpoint).length,4);
 assert(!got.some(x=>x.opts.topic===f.sent.at(-1).opts.topic));
});

test('Fix41: invalid patient link fails closed; stale treatment cycle is discarded',async t=>{
 const f=await fixture(t),sub=target('identity');await f.m.subscribe(user,sub,route,prefs,'a');
 const id=f.state.sessions[0].id;
 f.command({type:'START',sessionId:id},T+1);f.command({type:'TICK'},T+61000);
 const alert=f.state.alerts[0],event={kind:'treatment',id:alert.id};
 f.state.sessions[0].patientId='other-id';
 assert(!/테스트가상 환자|표층열|3번 베드/.test(JSON.stringify(payload(event,f.state,prefs))));
 f.state.sessions[0].cycle++;
 await f.m.tick();
 assert.equal(f.sent.length,0);
});

test('Fix41: calls derive patient, department and planned therapies from linked records',async t=>{
 const f=await fixture(t),sub=target('call');await f.m.subscribe(user,sub,route,prefs,'a');
 f.command({type:'QUEUE_ADD',name:'가상 대기',chart:'Q-SYN-41',plannedTherapies:['heat']},T+1);
 const q=f.state.queue[0];
 f.command({type:'QUEUE_CALLED',queueId:q.id,targetStation:'therapy',sourceStation:'frontdesk'},T+2);
 const ref={type:'queue',id:q.id,at:T+2},event={kind:'call',station:'therapy',callRef:ref};
 await Promise.all(['first','duplicate'].map(id=>f.m.enqueue({...event,id})));
 await f.m.tick();
 assert.equal(f.sent.length,1);
 assert.equal(f.sent[0].body.title,'가상 대기 환자 · 물리치료실 호출');
 assert.match(f.sent[0].body.body,/안내데스크.*표층열치료/);
 assert.throws(()=>createQueueCalls({now:()=>T+300}).call(f.state,q.id,'therapy'),/방금/);
 f.command({type:'DESK_CALL_RECORD',callId:'c1',callName:'가상 대기',callText:'민감 자유 문구',targetStation:'therapy',sourceMode:'frontdesk'},T+3);
 f.state.callRegistrationReceipts=[{actor:user.id,at:T+3,result:{id:'c1',registration:{queueId:q.id}}}];
 const desk={...event,id:'desk',callRef:{type:'desk',id:'c1',at:T+3}};
 assert.match(payload(desk,f.state,prefs).title,/^가상 대기 환자/);
 assert.doesNotMatch(payload(desk,f.state,prefs).body,/민감 자유 문구/);
 f.state.callRegistrationReceipts=[];
 f.state.deskCallStatuses.find(row=>row.id==='c1').mobileCallKind='staff';
 assert.match(payload(desk,f.state,prefs).title,/직원 호출/);
 assert.doesNotMatch(JSON.stringify(payload(desk,f.state,prefs)),/가상 대기/);
 f.state.queue[0].lastCallTicket=7;
 assert.match(payload({...event,id:'number'},f.state,prefs).title,/^대기번호 7번/);
 assert.doesNotMatch(JSON.stringify(payload({...event,id:'number'},f.state,prefs)),/가상 대기/);
 const announce=createDeskAnnouncements({now:()=>T+300}).announce;
 assert.throws(()=>announce({name:'가상 대기',template:'{name}입니다. 확인해주세요.',targetStation:'therapy'},[{at:T+3,callName:'가상 대기',callText:'가상 대기입니다. 확인해주세요.',targetStation:'therapy'}]),/방금/);
});

test('Fix41: uncertain transport or process restart never retries; test click deduplicates per device',async t=>{
 let tries=0;
 const f=await fixture(t,async()=>{tries++;throw Error('socket timed out');}),sub=target('timeout');
 await f.m.subscribe(user,sub,route,prefs,'a');
 await Promise.all([f.m.test(user,sub.endpoint),f.m.test(user,sub.endpoint)]);
 f.advance(T+5001);await f.m.tick();
 assert.equal(tries,1);assert.equal(f.m.get(user,sub.endpoint).lastResult.status,'delivery-unknown');
 f.advance(T+25000);await f.m.tick();assert.equal(tries,1);
 await f.m.enqueue({kind:'call',id:'interrupted',station:'therapy'});
 f.m.data.jobs[0].inflight=true;await f.m.save();
 const restarted=new MobilePush(f.options);await restarted.init();
 try{await restarted.tick();assert.equal(tries,1);assert.equal(restarted.data.jobs.length,0);}finally{await restarted.close();}
});

test('Fix41: real Web Push HTTPS encryption, provider acknowledgement, worker notification and logo paths',async t=>{
 const ece=require(require('node:fs').existsSync(require('node:path').resolve(__dirname,'../server/push-vendor/node_modules/http_ece/package.json'))?'../server/push-vendor/node_modules/http_ece':'http_ece'),vendor=require(require('node:fs').existsSync(require('node:path').resolve(__dirname,'../server/push-vendor/node_modules/web-push/package.json'))?'../server/push-vendor/node_modules/web-push':'web-push');
 const dir=await fs.mkdtemp(path.join(os.tmpdir(),'re-provider41-'));
 t.after(()=>fs.rm(dir,{recursive:true,force:true}));
 const keyPath=path.join(dir,'key.pem'),certPath=path.join(dir,'cert.pem');
 execFileSync('openssl',['req','-x509','-newkey','rsa:2048','-nodes','-keyout',keyPath,'-out',certPath,'-days','1','-subj','/CN=127.0.0.1','-addext','subjectAltName=IP:127.0.0.1'],{stdio:'ignore'});
 const [key,cert]=await Promise.all([fs.readFile(keyPath),fs.readFile(certPath)]);
 const receiver=crypto.createECDH('prime256v1');receiver.generateKeys();
 const auth=crypto.randomBytes(16),received=[];
 const server=https.createServer({key,cert},async(req,res)=>{
  try{
   const chunks=[];for await(const c of req)chunks.push(c);
   const plain=ece.decrypt(Buffer.concat(chunks),{version:'aes128gcm',privateKey:receiver,authSecret:auth});
   received.push({message:JSON.parse(plain),headers:req.headers});res.writeHead(201).end();
  }catch(err){received.push({err});res.writeHead(400).end();}
 });
 await new Promise((resolve,reject)=>server.listen(0,'127.0.0.1',resolve).once('error',reject));
 t.after(()=>new Promise(resolve=>server.close(resolve)));
 const endpoint='https://127.0.0.1:'+server.address().port+'/synthetic';
 const agent=new https.Agent({ca:cert});t.after(()=>agent.destroy());
 const f=await fixture(t,(sub,body,opts)=>vendor.sendNotification({...sub,endpoint},body,{...opts,agent}));
 const sub=target('transport');sub.keys={p256dh:receiver.getPublicKey().toString('base64url'),auth:auth.toString('base64url')};
 await f.m.subscribe(user,sub,route,prefs,'a');
 const id=f.state.sessions[0].id;
 f.command({type:'START',sessionId:id},T+1);f.command({type:'TICK'},T+61000);
 await f.m.tick();
 assert.equal(received.length,1);assert.ifError(received[0].err);
 const {message,headers}=received[0];
 assert.equal(headers.topic,message.tag);assert.match(headers.authorization,/^vapid /);
 assert.equal(f.m.get(user,sub.endpoint).lastResult.status,'accepted');
 const handlers={},shown=[];
 const self={addEventListener:(type,fn)=>{handlers[type]=fn;},registration:{scope:'https://staff.test/flow/',showNotification:async(title,options)=>shown.push({title,options})}};
 vm.runInNewContext(await fs.readFile(path.join(__dirname,'../public/sw.js'),'utf8'),{self,URL,Number,Date:{now:()=>T+61000}});
 let pending;handlers.push({data:{json:()=>message},waitUntil:p=>{pending=p;}});await pending;
 assert.match(shown[0].title,/^테스트가상 환자 · 표층열치료/);
 assert.match(shown[0].options.body,/3번 베드/);
 assert.equal(shown[0].options.icon,'https://staff.test/flow/icon-192.png');
 assert.equal(shown[0].options.badge,'https://staff.test/flow/push-badge-96.png');
 assert.equal(shown[0].options.renotify,false);
 const badge=await fs.readFile(path.join(__dirname,'../public/push-badge-96.png'));
 assert.equal(badge.readUInt32BE(16),96);assert.equal(badge.readUInt32BE(20),96);
 const manifest=JSON.parse(await fs.readFile(path.join(__dirname,'../public/manifest.webmanifest')));
 assert.equal(manifest.short_name,'RE:FOUM');assert.equal(manifest.id,'/care-board');
});

test('Fix41: rapid repeat in SIGNAL dispatch and response is blocked even with a fresh request ID',()=>{
 const team=require('../server/signal-team.cjs'),actions=require('../server/signal-actions.cjs');
 const state=C.reduce(board(),{type:'QUEUE_ADD',name:'신호검증',chart:'Q-SIGNAL41'},T+1,user.id);
 const q=state.queue[0];
 const input={op:'dispatch',mode:'call',requestId:crypto.randomUUID(),name:q.name,queueId:q.id,queueChart:q.chart,targetStation:'therapy',sourceMode:'frontdesk'};
 const first=team.prepare(state,input,user,C,T+2);
 assert.equal(team.prepare(first.state,input,user,C,T+3).replayed,true);
 assert.throws(()=>team.prepare(first.state,{...input,requestId:crypto.randomUUID()},user,C,T+3),/방금/);
 const response={callId:first.payload.id,calledAt:first.payload.at,status:'none',template:'{name}님 테스트 답신입니다.',targetStation:'frontdesk',requestId:crypto.randomUUID()};
 const sent=actions.prepare(first.state,response,user,C,T+4);
 assert.equal(actions.prepare(sent.state,response,user,C,T+5).replayed,true);
 assert.throws(()=>actions.prepare(sent.state,{...response,requestId:crypto.randomUUID()},user,C,T+5),/방금/);
});
