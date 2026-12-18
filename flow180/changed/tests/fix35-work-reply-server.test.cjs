'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs/promises');
const path=require('node:path');
const os=require('node:os');
const {spawn}=require('node:child_process');
const A=require('../server/local-auth.cjs');

test('HTTP work reply is sent once, appears in the sender inbox, and cannot become a new call',async()=>{
 const dir=await fs.mkdtemp(path.join(os.tmpdir(),'refoum35-reply-'));
 const password='Synthetic-34-Password!',port=19235,base='http://127.0.0.1:'+port;
 const vault=await A.createVault(dir,'admin',password);
 const child=spawn(process.execPath,['server/server.cjs'],{cwd:path.resolve(__dirname,'..'),env:{
  ...process.env,APP_MODE:'local-secure',DATA_DIR:dir,LOCAL_AUTH_FILE:path.join(dir,'accounts.json'),
  PT_DATA_KEY:vault.key.toString('base64'),HOST:'127.0.0.1',PORT:String(port),PUBLIC_ORIGIN:base
 },stdio:'ignore'});
 const streams=new AbortController();
 const call=(route,cookie='',body)=>fetch(base+route,{method:body===undefined?'GET':'POST',headers:{
  Origin:base,'X-Care-Version':require('../package.json').version,'Content-Type':'application/json',Cookie:cookie
 },body:body===undefined?undefined:JSON.stringify(body),signal:AbortSignal.timeout(6000)});
 async function login(email){
  const r=await call('/api/auth/login','',{email,password});assert.equal(r.status,200);
  return r.headers.getSetCookie().map(x=>x.split(';')[0]).join('; ');
 }
 async function events(station,cookie){
  const res=await fetch(base+'/api/events?fix34=1&station='+station,{headers:{Cookie:cookie},signal:streams.signal});
  assert.equal(res.status,200);return res.body.getReader();
 }
 async function event(reader,type){
  const decoder=new TextDecoder();
  const deadline=setTimeout(()=>streams.abort(),5000);
  try{
   let pending='';
   for(;;){
    const {value,done}=await reader.read();
    if(done)throw Error('시험 응답 없이 수신 연결이 닫혔습니다.');
    pending+=decoder.decode(value,{stream:true});
    const row=pending.match(new RegExp('event: '+type+'\\ndata: ([^\\n]+)\\n\\n'));
    if(row)return JSON.parse(row[1]);
   }
  }finally{clearTimeout(deadline);}
 }
 try{
  let up=false;
  for(let i=0;i<100;i++){try{await call('/api/config');up=true;break;}catch{await new Promise(r=>setTimeout(r,30));}}
  assert(up);
  let admin=await login('admin');
  assert.equal((await call('/api/accounts',admin,{action:'create',username:'desk',password,role:'staff'})).status,200);
  admin=await login('admin');
  const desk=await login('desk'),out=await events('frontdesk',admin),incoming=await events('therapy',desk);
  const notice=await call('/api/desk/announce',admin,{name:'직원 안내',template:'{name} 시험 호출',targetStation:'therapy',sourceMode:'frontdesk',callKind:'general'});
  assert.equal(notice.status,200);
  const original=await notice.json();
  const ops='/api/reply-operations?station=therapy';
  const phrases=await (await call(ops,desk)).json();
  assert.equal(phrases.items.length,6);
  assert.equal((await call(ops,desk,{action:'phrases',scope:'therapy',revision:0,items:['공용 문구']})).status,403);
  assert.equal((await call(ops,admin,{action:'phrases',scope:'therapy',revision:0,items:['공용 문구']})).status,200);
  assert.equal((await call(ops,desk,{action:'phrases',scope:'personal',revision:0,items:['개인 문구']})).status,200);
  assert.equal((await (await call(ops,desk)).json()).items[0],'개인 문구');
  assert.equal((await (await call(ops,admin)).json()).items[0],'공용 문구');
  assert.equal((await call(ops,desk,{action:'read',id:original.id})).status,200);
  assert.equal((await call(ops,desk,{action:'closed',id:original.id})).status,200);
  const beforeReply=(await (await call(ops+'&view=history',desk)).json()).rows[0];
  assert(beforeReply.activity[0].read&&beforeReply.activity[0].closed);
  assert.equal(beforeReply.reply,null);assert.equal(beforeReply.completed,null);
  assert.equal((await event(incoming,'desk-call')).sourceStation,'frontdesk');
  const pendingNotice=await (await call('/api/calls/pending?station=therapy&client='+require('node:crypto').randomUUID(),desk)).json();
  assert.equal(pendingNotice.events.find(e=>e.data.id===original.id).data.sourceStation,'frontdesk');
  const body={callId:original.id,calledAt:original.at,station:'therapy',replyText:'물리치료실로 들어오세요'};
  const saved=await call('/api/queue/respond',desk,body);
  assert.equal(saved.status,200);assert.equal((await saved.json()).duplicate,false);
  const delivered=await event(out,'call-response');
  assert.equal(delivered.message,body.replyText);assert.equal(delivered.responseOnly,true);
  const duplicate=await call('/api/queue/respond',desk,body);
  assert.equal(duplicate.status,200);assert.equal((await duplicate.json()).duplicate,true);
  const retry=await call('/api/queue/respond',desk,{...body,replyText:'다른 답신'});
  assert.equal(retry.status,409);
  const loop=await call('/api/queue/respond',admin,{callId:delivered.id,calledAt:delivered.at,station:'frontdesk',replyText:'확인했습니다'});
  assert.equal(loop.status,409);
  const board=await (await call('/api/state',desk)).json();
  assert.equal(board.state.deskCallStatuses[0].workReplied,true);
  assert(!JSON.stringify(board).includes(body.replyText));
  assert(!Object.hasOwn(board.state,'replyOperations'));
  assert.equal((await call(ops,desk,{action:'completed',id:original.id})).status,200);
  const recorded=(await (await call(ops+'&view=history&mask=off',desk)).json()).rows[0];
  assert.equal(recorded.reply.text,body.replyText);assert.equal(recorded.reply.actor.name,'desk');assert(recorded.completed.at);
  const masked=(await (await call(ops+'&view=history',desk)).json()).rows[0];
  assert.equal(masked.reply.text,null);assert.equal(masked.subject,null);
  const id=require('node:crypto').randomUUID;
  const pending=async (cookie,station='frontdesk')=>(await (await call('/api/calls/pending?station='+station+'&client='+id(),cookie)).json()).events;
  assert.equal((await pending(admin)).filter(e=>e.type==='call-response').length,1);
  // Default scope is the originating department, even on a second account.
  assert.equal((await pending(desk)).filter(e=>e.type==='call-response').length,1);
  assert.equal((await pending(desk,'therapy')).filter(e=>e.type==='call-response').length,0);
 }finally{
  streams.abort();if(child.exitCode===null){child.kill('SIGTERM');await new Promise(r=>child.once('exit',r));}
  await fs.rm(dir,{recursive:true,force:true});
 }
});
