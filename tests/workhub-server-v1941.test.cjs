'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs/promises'),os=require('node:os'),path=require('node:path'),crypto=require('node:crypto'),{spawn}=require('node:child_process'),A=require('../server/local-auth.cjs');
test('work request API: message-only permissions, actor spoof rejection, concurrent claims, replay and restart',async()=>{
 const dir=await fs.mkdtemp(path.join(os.tmpdir(),'mobile-api-')),base='http://127.0.0.1:18941',pass='Synthetic-Push36-Password!',cookies={};let proc;
 const vault=await A.createVault(dir,'admin',pass);
 async function req(route,body,user='admin'){const r=await fetch(base+route,{method:body===undefined?'GET':'POST',headers:{Origin:base,'X-Care-Version':require('../package.json').version,'Content-Type':'application/json',...(cookies[user]?{Cookie:cookies[user]}:{})},body:body===undefined?undefined:JSON.stringify(body)});return {status:r.status,data:await r.json(),headers:r.headers};}
 async function login(u){const r=await req('/api/auth/login',{email:u,password:pass},'anon');assert.equal(r.status,200);cookies[u]=r.headers.getSetCookie().map(s=>s.split(';')[0]).join('; ');}
 async function start(){proc=spawn(process.execPath,['server/server.cjs'],{cwd:path.resolve(__dirname,'..'),env:{...process.env,APP_MODE:'local-secure',DATA_DIR:dir,LOCAL_AUTH_FILE:path.join(dir,'accounts.json'),PT_DATA_KEY:vault.key.toString('base64'),HOST:'127.0.0.1',PORT:'18941',PUBLIC_ORIGIN:base},stdio:'ignore'});for(let i=0;i<100;i++){try{await req('/api/config');return;}catch{await new Promise(r=>setTimeout(r,30));}}throw Error('server not ready');}
 async function stop(){if(proc&&proc.exitCode===null)await new Promise(r=>{proc.once('exit',r);proc.kill();});}
 try{await start();await login('admin');
 for(const username of ['desk','therapist']){assert.equal((await req('/api/accounts',{action:'create',username,password:pass,role:'viewer',permissions:['view','message']})).status,200);await login('admin');}
 await login('desk');await login('therapist');let board=(await req('/api/state')).data.state;
 async function cmd(c,user='desk',requestId=crypto.randomUUID()){const command={expectedRevision:board.revision,...c},r=await req('/api/command',{revision:board.revision,requestId,command},user);if(r.status===200)board=r.data.state;return r;}
 assert.equal((await cmd({type:'QUEUE_ADD',chart:'X',name:'No clinical permission'})).status,403);
 const nonce=crypto.randomUUID(),startRevision=board.revision,command={type:'WORK_REQUEST_CREATE',expectedRevision:startRevision,title:'환자 위치 확인',text:'Synthetic request',sourceStation:'frontdesk',targetStation:'therapy',actorName:'Forged name',isOwner:true};
 assert.equal((await req('/api/command',{revision:startRevision,requestId:nonce,command},'anon')).status,401);
 let r=await req('/api/command',{revision:startRevision,requestId:nonce,command},'desk');assert.equal(r.status,200,JSON.stringify(r.data));board=r.data.state;const id=board.workRequests[0].id;assert.equal(board.workRequests[0].createdName,'desk');
 r=await req('/api/command',{revision:startRevision,requestId:nonce,command},'desk');assert.equal(r.data.state.workRequests.length,1);
 assert.equal((await cmd({type:'WORK_REQUEST_UPDATE',id,status:'in_progress',expectedRequestVersion:1},'therapist')).status,200);
 assert.notEqual((await cmd({type:'WORK_REQUEST_UPDATE',id,status:'in_progress',expectedRequestVersion:1})).status,200);
 assert.notEqual((await cmd({type:'WORK_REQUEST_UPDATE',id,status:'done',expectedRequestVersion:2,isOwner:true})).status,200);
 assert.equal((await cmd({type:'WORK_REQUEST_UPDATE',id,status:'done',expectedRequestVersion:2,note:'Handled'},'therapist')).status,200);
 await stop();await start();await login('desk');board=(await req('/api/state',undefined,'desk')).data.state;assert.equal(board.workRequests[0].status,'done');assert.equal(board.workRequests[0].history.length,3);assert.equal(board.queue.length,0);
 }finally{await stop();await fs.rm(dir,{recursive:true,force:true});}
});
