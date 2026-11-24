'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs/promises'),os=require('node:os'),path=require('node:path');
const {randomUUID}=require('node:crypto'),{spawn}=require('node:child_process'),A=require('../server/local-auth.cjs');
test('chat-only event connection receives shared chat without counting as a call receiver',async()=>{
 const dir=await fs.mkdtemp(path.join(os.tmpdir(),'refoum-chat-call-')),port=18951,base='http://127.0.0.1:'+port,pass='Synthetic-Fix50-Password!';
 let cookie='',proc;
 async function req(route,body){
  const response=await fetch(base+route,{method:body===undefined?'GET':'POST',headers:{Origin:base,'X-Care-Version':require('../package.json').version,'Content-Type':'application/json',Cookie:cookie},body:body===undefined?undefined:JSON.stringify(body)});
  return {status:response.status,data:await response.json(),headers:response.headers};
 }
 try{
  const vault=await A.createVault(dir,'admin',pass);
  proc=spawn(process.execPath,['server/server.cjs'],{cwd:path.resolve(__dirname,'..'),env:{...process.env,APP_MODE:'local-secure',DATA_DIR:dir,LOCAL_AUTH_FILE:path.join(dir,'accounts.json'),PT_DATA_KEY:vault.key.toString('base64'),HOST:'127.0.0.1',PORT:String(port),PUBLIC_ORIGIN:base},stdio:'ignore'});
  for(let i=0;i<100;i++){try{await req('/api/config');break;}catch(error){if(i===99)throw error;await new Promise(r=>setTimeout(r,30));}}
  const login=await req('/api/auth/login',{email:'admin',password:pass});assert.equal(login.status,200);
  cookie=login.headers.getSetCookie().map(value=>value.split(';')[0]).join('; ');
  const abort=new AbortController();
  try{
   const events=await fetch(base+'/api/events?chatOnly=1&station=therapy',{headers:{Cookie:cookie},signal:abort.signal});
   assert.equal(events.status,200);
   const reader=events.body.getReader();
   assert.equal((await req('/api/fix34/call-stations')).data.stations.therapy,0);
   const requestId=randomUUID(),text='가상 공용 채팅';
   const first=await req('/api/signal/chat',{requestId,text});
   assert.equal(first.status,200);
   assert.equal((await req('/api/signal/chat',{requestId,text})).data.replayed,true);
   const messages=(await req('/api/signal/chat')).data.messages;
   assert.equal(messages.filter(row=>row.text===text).length,1);
   let buffer='';
   const decoder=new TextDecoder();
   const timeout=setTimeout(()=>abort.abort(),3000);
   try{
    while(!buffer.includes('event: signal-chat')){
     const chunk=await reader.read();
     if(chunk.done)break;
     buffer+=decoder.decode(chunk.value,{stream:true});
    }
   }finally{clearTimeout(timeout);}
   assert.match(buffer,/event: signal-chat/);
   assert.ok(buffer.includes(text));
  }finally{abort.abort();}

 }finally{
  if(proc&&proc.exitCode===null)await new Promise(resolve=>{proc.once('exit',resolve);proc.kill();});
  await fs.rm(dir,{recursive:true,force:true});
 }
});
