'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs/promises'),os=require('node:os'),path=require('node:path'),crypto=require('node:crypto'),{spawn}=require('node:child_process'),A=require('../server/local-auth.cjs');
test('teamwork API: viewer restrictions, cross-session presence, logout cleanup, batch replay and stale writes',async()=>{
 const dir=await fs.mkdtemp(path.join(os.tmpdir(),'mobile-api-')),base='http://127.0.0.1:18940',pass='Synthetic-Push36-Password!',cookies={};let proc;
 const vault=await A.createVault(dir,'admin',pass);
 async function req(route,body,user='admin'){const r=await fetch(base+route,{method:body===undefined?'GET':'POST',headers:{Origin:base,'X-Care-Version':require('../package.json').version,'Content-Type':'application/json',...(cookies[user]?{Cookie:cookies[user]}:{})},body:body===undefined?undefined:JSON.stringify(body)});return {status:r.status,data:await r.json(),headers:r.headers};}
 async function login(u){const r=await req('/api/auth/login',{email:u,password:pass},'anon');assert.equal(r.status,200);cookies[u]=r.headers.getSetCookie().map(s=>s.split(';')[0]).join('; ');}
 async function start(){proc=spawn(process.execPath,['server/server.cjs'],{cwd:path.resolve(__dirname,'..'),env:{...process.env,APP_MODE:'local-secure',DATA_DIR:dir,LOCAL_AUTH_FILE:path.join(dir,'accounts.json'),PT_DATA_KEY:vault.key.toString('base64'),HOST:'127.0.0.1',PORT:'18940',PUBLIC_ORIGIN:base},stdio:'ignore'});for(let i=0;i<100;i++){try{await req('/api/config');return;}catch{await new Promise(r=>setTimeout(r,30));}}throw Error('server not ready');}
 async function stop(){if(proc&&proc.exitCode===null)await new Promise(r=>{proc.once('exit',r);proc.kill();});}
 try{await start();const tab='11111111-1111-4111-8111-111111111111';assert.equal((await req('/api/presence',{tabId:tab,resources:[]},'anon')).status,401);await login('admin');
 assert.equal((await req('/api/accounts',{action:'create',username:'reader',password:pass,role:'viewer',permissions:['view']})).status,200);await login('admin');await login('reader');
 assert.equal((await req('/api/presence',{tabId:tab,resources:['bed:bed-1']},'reader')).status,403);
 assert.equal((await req('/api/presence',{tabId:tab,resources:['bed:bed-1'],station:'frontdesk'})).status,200);
 let r=await req('/api/presence',{tabId:tab,resources:[]},'reader');assert.equal(r.data.rows[0].station,'안내데스크');assert(!('session' in r.data.rows[0]));
 let board=(await req('/api/state')).data.state;
 const rows=[{chart:'T40A',name:'Synthetic A'},{chart:'T40B',name:'Synthetic B'}],command={type:'QUEUE_ADD_BATCH',expectedRevision:board.revision,rows};
 assert.equal((await req('/api/command',{revision:board.revision,command},'reader')).status,403);
 const requestId=crypto.randomUUID(),saved=await req('/api/command',{revision:board.revision,requestId,command});assert.equal(saved.status,200);assert.equal(saved.data.state.queue.length,2);
 assert.equal((await req('/api/command',{revision:board.revision,requestId,command})).data.state.queue.length,2);
 assert.equal((await req('/api/command',{revision:board.revision,requestId:crypto.randomUUID(),command})).status,409);
 await req('/api/auth/logout',{});r=await req('/api/presence',{tabId:tab,resources:[]},'reader');assert.equal(r.data.rows.length,0);
 }finally{await stop();await fs.rm(dir,{recursive:true,force:true});}
});
