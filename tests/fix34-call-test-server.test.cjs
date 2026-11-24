'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs/promises');
const path=require('node:path');
const os=require('node:os');
const {spawn}=require('node:child_process');
const A=require('../server/local-auth.cjs');

test('staff test call targets a distinct receiver and returns its popup and audio feedback',async()=>{
 const dir=await fs.mkdtemp(path.join(os.tmpdir(),'refoum34-call-'));
 const password='Synthetic-34-Password!',port=19234,base='http://127.0.0.1:'+port;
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
 async function event(reader){
  const decoder=new TextDecoder();
  const deadline=setTimeout(()=>streams.abort(),5000);
  try{
   let pending='';
   for(;;){
    const {value,done}=await reader.read();
    if(done)throw Error('시험 응답 없이 수신 연결이 닫혔습니다.');
    pending+=decoder.decode(value,{stream:true});
    const row=pending.match(/event: fix34-call-test\ndata: ([^\n]+)\n\n/);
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
  const desk=await login('desk'),out=await events('therapy',admin),incoming=await events('frontdesk',desk);
  const response=await call('/api/fix34/call-test',admin,{station:'frontdesk'});
  assert.equal(response.status,200);
  const test=await response.json();assert.equal(test.delivered,1);
  assert.deepEqual(await event(incoming),{id:test.id});
  assert.equal((await call('/api/fix34/call-test',admin,{id:test.id,popup:true,sound:true})).status,404);
  assert.equal((await call('/api/fix34/call-test',desk,{id:test.id,popup:true,sound:false})).status,200);
  assert.deepEqual(await event(out),{id:test.id,result:true,station:'frontdesk',popup:true,sound:false});
 }finally{
  streams.abort();if(child.exitCode===null){child.kill('SIGTERM');await new Promise(r=>child.once('exit',r));}
  await fs.rm(dir,{recursive:true,force:true});
 }
});
