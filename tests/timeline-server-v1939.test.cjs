'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs/promises'),os=require('node:os'),path=require('node:path'),crypto=require('node:crypto'),{spawn}=require('node:child_process'),A=require('../server/local-auth.cjs');
test('timeline HTTP API: authentication, away call blocking, immutable past view and restart persistence',async()=>{
 const dir=await fs.mkdtemp(path.join(os.tmpdir(),'mobile-api-')),base='http://127.0.0.1:18939',pass='Synthetic-Push36-Password!',cookies={};let proc;
 const vault=await A.createVault(dir,'admin',pass);
 async function req(route,body,user='admin'){const r=await fetch(base+route,{method:body===undefined?'GET':'POST',headers:{Origin:base,'X-Care-Version':require('../package.json').version,'Content-Type':'application/json',...(cookies[user]?{Cookie:cookies[user]}:{})},body:body===undefined?undefined:JSON.stringify(body)});return {status:r.status,data:await r.json(),headers:r.headers};}
 async function login(u){const r=await req('/api/auth/login',{email:u,password:pass},'anon');assert.equal(r.status,200);cookies[u]=r.headers.getSetCookie().map(s=>s.split(';')[0]).join('; ');}
 async function start(){proc=spawn(process.execPath,['server/server.cjs'],{cwd:path.resolve(__dirname,'..'),env:{...process.env,APP_MODE:'local-secure',DATA_DIR:dir,LOCAL_AUTH_FILE:path.join(dir,'accounts.json'),PT_DATA_KEY:vault.key.toString('base64'),HOST:'127.0.0.1',PORT:'18939',PUBLIC_ORIGIN:base},stdio:'ignore'});for(let i=0;i<100;i++){try{await req('/api/config');return;}catch{await new Promise(r=>setTimeout(r,30));}}throw Error('server not ready');}
 async function stop(){if(proc&&proc.exitCode===null)await new Promise(r=>{proc.once('exit',r);proc.kill();});}
 try{await start();assert.equal((await req('/api/timeline',undefined,'anon')).status,401);await login('admin');
 let board=(await req('/api/state')).data.state;
 async function cmd(command){const r=await req('/api/command',{revision:board.revision,command:{expectedRevision:board.revision,...command}});assert.equal(r.status,200,JSON.stringify(r.data));board=r.data.state;}
 await cmd({type:'QUEUE_ADD',chart:'TIME39',name:'Synthetic history'});const q=board.queue[0];
 await cmd({type:'SET_TEMP_AWAY',queueId:q.id,away:true,reason:'검사',minutes:10});
 assert.notEqual((await req('/api/queue/call',{queueId:q.id})).status,200);
 const past=await req('/api/timeline?at='+Date.now());assert.equal(past.status,200);assert.equal(past.data.snapshot.waiting[0].away.reason,'검사');const recorded=past.data.snapshot.at;
 await cmd({type:'SET_TEMP_AWAY',queueId:q.id,away:false});assert.equal((await req('/api/queue/call',{queueId:q.id})).status,200);
 const live=(await req('/api/state')).data.state;assert.equal(live.queue[0].away,null);assert.equal((await req('/api/timeline?at='+recorded)).data.snapshot.waiting[0].away.reason,'검사');assert.deepEqual((await req('/api/state')).data.state,live);
 await stop();await start();await login('admin');assert((await req('/api/timeline')).data.count>=3);
 }finally{await stop();await fs.rm(dir,{recursive:true,force:true});}
});
