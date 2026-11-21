'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs/promises'),os=require('node:os'),path=require('node:path'),crypto=require('node:crypto'),{spawn}=require('node:child_process'),A=require('../server/local-auth.cjs');
test('workflow HTTP API: activation, permissions, registration, restart persistence, logout revocation',async()=>{
 const dir=await fs.mkdtemp(path.join(os.tmpdir(),'mobile-api-')),base='http://127.0.0.1:18938',pass='Synthetic-Push36-Password!',cookies={};let proc;
 const vault=await A.createVault(dir,'admin',pass);
 async function req(route,body,user='admin'){const r=await fetch(base+route,{method:body===undefined?'GET':'POST',headers:{Origin:base,'X-Care-Version':require('../package.json').version,'Content-Type':'application/json',...(cookies[user]?{Cookie:cookies[user]}:{})},body:body===undefined?undefined:JSON.stringify(body)});return {status:r.status,data:await r.json(),headers:r.headers};}
 async function login(u){const r=await req('/api/auth/login',{email:u,password:pass},'anon');assert.equal(r.status,200);cookies[u]=r.headers.getSetCookie().map(s=>s.split(';')[0]).join('; ');}
 async function start(){proc=spawn(process.execPath,['server/server.cjs'],{cwd:path.resolve(__dirname,'..'),env:{...process.env,APP_MODE:'local-secure',DATA_DIR:dir,LOCAL_AUTH_FILE:path.join(dir,'accounts.json'),PT_DATA_KEY:vault.key.toString('base64'),HOST:'127.0.0.1',PORT:'18938',PUBLIC_ORIGIN:base},stdio:'ignore'});for(let i=0;i<100;i++){try{await req('/api/config');return;}catch{await new Promise(r=>setTimeout(r,30));}}throw Error('server not ready');}
 async function stop(){if(proc&&proc.exitCode===null)await new Promise(r=>{proc.once('exit',r);proc.kill();});}
 try{await start();assert.equal((await req('/api/push/status',{},'anon')).status,401);await login('admin');assert.equal((await req('/api/push/status',{})).data.enabled,false);
 assert.equal((await req('/api/accounts',{action:'create',username:'reader',password:pass,role:'viewer',permissions:['view']})).status,200);await login('admin');await login('reader');assert.equal((await req('/api/push/configure',{enabled:true,email:'admin@example.test'},'reader')).status,403);
 const initial=(await req('/api/automation/status')).data;assert.equal(initial.rules.call.enabled,false);
 assert.equal((await req('/api/automation/configure',{revision:initial.revision,rules:{call:{enabled:true,minutes:1,recipientUserIds:[]},late:{enabled:true,minutes:10}}},'reader')).status,403);
 assert.equal((await req('/api/automation/configure',{revision:initial.revision,rules:{call:{enabled:true,minutes:1,recipientUserIds:[]},late:{enabled:true,minutes:10}}})).status,200);
 assert.equal((await req('/api/automation/configure',{revision:initial.revision,rules:{call:{enabled:true,minutes:1,recipientUserIds:[]},late:{enabled:true,minutes:10}}})).status,409);
 assert.equal((await req('/api/automation/accounts',{})).status,200);
 let board=(await req('/api/state')).data.state;board=(await req('/api/command',{revision:board.revision,command:{type:'QUEUE_ADD',chart:'MOB38',name:'Synthetic mobile'}})).data.state;const queued=board.queue[0],call=await req('/api/queue/call',{queueId:queued.id});assert.equal(call.status,200);
 const client='11111111-1111-4111-8111-111111111111',pendingPath='/api/calls/pending?station=therapy&client='+client;
 assert.equal((await req(pendingPath,undefined,'reader')).status,403);
 const missed=(await req(pendingPath)).data.events;assert(missed.some(e=>e.data.id===call.data.id));assert.equal((await req('/api/calls/pending?station=manual&client='+client)).data.events.length,0);
 assert.equal((await req('/api/calls/received',{station:'therapy',client,ids:[call.data.id]})).status,200);assert.equal((await req(pendingPath)).data.events.length,0);
 assert.equal((await req('/api/queue/respond',{queueId:queued.id,calledAt:call.data.at,status:'hold',readyMinutes:5},'reader')).status,403);
 const responseStream=await fetch(base+'/api/events?station=frontdesk',{headers:{Cookie:cookies.admin},signal:AbortSignal.timeout(5000)}),replyReader=responseStream.body.getReader();
 const replyPacket=(async()=>{let text='';while(true){const {value,done}=await replyReader.read();if(done)throw Error('reply SSE closed');text+=new TextDecoder().decode(value);if(text.includes('event: call-response')){assert(text.includes('"status":"hold"'));return text;}}})();
 assert.equal((await req('/api/queue/respond',{queueId:queued.id,calledAt:call.data.at,status:'hold',readyMinutes:5})).status,200);
 await replyPacket;await replyReader.cancel();
 board=(await req('/api/state')).data.state;assert.equal(board.queue[0].callResponse.status,'hold');assert(board.queue[0].callResponse.readyAt>call.data.at);assert.equal(board.queue[0].status,'waiting');
 const announcement=await req('/api/desk/announce',{callKind:'general',name:'Synthetic',template:'{name}님 검사실로 와주세요.',targetStation:'therapy'});assert.equal(announcement.status,200);assert.equal((await req('/api/state')).data.state.deskCallStatuses.find(x=>x.id===announcement.data.id).callText,'Synthetic님 검사실로 와주세요.');
 const on=await req('/api/push/configure',{enabled:true,email:'admin@example.test'});assert.equal(on.status,200);const pub=on.data.publicKey;
 const e=crypto.createECDH('prime256v1');e.generateKeys();const subscription={endpoint:'https://web.push.apple.com/synthetic-not-sent',keys:{p256dh:e.getPublicKey().toString('base64url'),auth:crypto.randomBytes(16).toString('base64url')}},preferences={calls:true,treatments:true,station:'therapy',hours:1};
 assert.equal((await req('/api/push/subscribe',{subscription,preferences},'reader')).status,403);
 assert.equal((await req('/api/push/subscribe',{subscription,preferences,routing:{scope:'all',includeUnassigned:true}})).status,200);
 assert.equal((await req('/api/push/status',{endpoint:subscription.endpoint})).data.device.active,true);
 assert.equal((await req('/api/push/status',{endpoint:subscription.endpoint},'reader')).data.device.registered,false);
 await stop();await start();await login('admin');assert((await req(pendingPath)).data.events.some(e=>e.data.id===announcement.data.id));assert.equal((await req('/api/config')).data.vapidPublicKey,pub);assert.equal((await req('/api/automation/status')).data.rules.call.enabled,true);assert.equal((await req('/api/push/status',{endpoint:subscription.endpoint})).data.device.active,true);
 assert.equal((await req('/api/push/subscribe',{subscription,preferences})).status,200);await req('/api/auth/logout',{});await login('admin');assert.equal((await req('/api/push/status',{endpoint:subscription.endpoint})).data.device.registered,false);
 assert.equal((await req('/api/push/configure',{enabled:false})).status,200);assert.equal((await req('/api/config')).data.pushEnabled,false);
 }finally{await stop();await fs.rm(dir,{recursive:true,force:true});}
});
