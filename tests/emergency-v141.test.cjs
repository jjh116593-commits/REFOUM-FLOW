'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs/promises'),os=require('node:os'),path=require('node:path');
const {randomUUID}=require('node:crypto'),{spawn}=require('node:child_process'),A=require('../server/local-auth.cjs');
test('quick work registers new names once, retries idempotently and preserves existing calls',async()=>{
 const dir=await fs.mkdtemp(path.join(os.tmpdir(),'refoum-chat-call-')),port=18951,base='http://127.0.0.1:'+port,pass='Synthetic-Fix50-Password!';
 let cookie='',proc;
 async function req(route,body){
  const response=await fetch(base+route,{method:body===undefined?'GET':'POST',headers:{Origin:base,'X-Care-Version':require('../package.json').version,'Content-Type':'application/json',Cookie:cookie},body:body===undefined?undefined:JSON.stringify(body)});
  return {status:response.status,data:await response.json(),headers:response.headers};
 }
 try{
  const vault=await A.createVault(dir,'admin',pass);
  proc=spawn(process.execPath,['server/server.cjs'],{cwd:path.resolve(__dirname,'..'),env:{...process.env,APP_MODE:'local-secure',DATA_DIR:dir,LOCAL_AUTH_FILE:path.join(dir,'accounts.json'),PT_DATA_KEY:vault.key.toString('base64'),HOST:'127.0.0.1',PORT:String(port),PUBLIC_ORIGIN:base},stdio:'inherit'});
  for(let i=0;i<100;i++){try{await req('/api/config');break;}catch(error){if(i===99)throw error;await new Promise(r=>setTimeout(r,30));}}
  const login=await req('/api/auth/login',{email:'admin',password:pass});assert.equal(login.status,200);
  cookie=login.headers.getSetCookie().map(value=>value.split(';')[0]).join('; ');
  const fresh={name:'신규검증환자',identityStatus:'unresolved',fix67Quick:true,sourceMode:'frontdesk',targetStation:'therapy',template:'{name}님 물리치료 대기 중입니다.',requestId:randomUUID()};
  const sentNew=await req('/api/desk/chat-call',fresh);assert.equal(sentNew.status,200,JSON.stringify(sentNew.data));assert.equal(sentNew.data.registration.status,'registered');
  const retry=await req('/api/desk/chat-call',fresh);assert.equal(retry.status,200);assert.equal(retry.data.replayed,true);assert.equal(retry.data.id,sentNew.data.id);
  const parallel=await Promise.all([req('/api/desk/chat-call',{...fresh,requestId:randomUUID()}),req('/api/desk/chat-call',{...fresh,requestId:randomUUID()})]);assert.deepEqual(parallel.map(x=>x.status),[429,429]);
  const newState=(await req('/api/state')).data.state;assert.equal(newState.queue.filter(q=>q.name===fresh.name).length,1);assert.equal(newState.deskCallStatuses.filter(q=>q.callName===fresh.name).length,1);
  assert.equal((await req('/api/desk/chat-call',{...fresh,name:'123456789',requestId:randomUUID()})).status,409);
  const name='가상 환자',chart='75001',template='{name}님 물리치료실로 들어오세요.';
  const first=(await req('/api/state')).data.state;
  const admitted=await req('/api/command',{revision:first.revision,command:{type:'ADMIT',bedId:first.beds[0].id,chart,name}});
  assert.equal(admitted.status,200);
  const byName=(await req('/api/desk/patient-match',{name})).data;
  const byChart=(await req('/api/desk/patient-match',{name:chart})).data;
  assert.deepEqual(byName.matches,byChart.matches);assert.equal(byChart.resolvedName,name);
  const payload={name,chart,patientId:byName.matches[0].id,identityStatus:'confirmed',targetStation:'frontdesk',sourceMode:'therapy',template,requestId:randomUUID()};
  const refused=await req('/api/desk/chat-call',{...payload,identityStatus:'unresolved',requestId:randomUUID()});
  assert.equal(refused.status,409);
  const sent=await req('/api/desk/chat-call',payload);assert.equal(sent.status,200);assert.equal(sent.data.ok,true);
  const repeated=await req('/api/desk/chat-call',payload);assert.equal(repeated.data.replayed,true);assert.equal(repeated.data.id,sent.data.id);
  const after=(await req('/api/state')).data.state;
  assert.equal(after.queue.length,first.queue.length);
  assert.equal(after.deskCallStatuses.filter(row=>row.id===sent.data.id).length,1);
  const saved=after.deskCallStatuses.find(row=>row.id===sent.data.id);
  assert.equal(saved.sourceStation,'therapy');assert.equal(saved.targetStation,'frontdesk');assert.equal(saved.callText,template.replace('{name}',name));
 }finally{
  if(proc&&proc.exitCode===null)await new Promise(resolve=>{proc.once('exit',resolve);proc.kill();});
  await fs.rm(dir,{recursive:true,force:true});
 }
});
