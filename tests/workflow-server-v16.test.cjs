'use strict';
const {test}=require('node:test'),a=require('node:assert/strict'),fs=require('node:fs/promises'),path=require('node:path'),os=require('node:os'),crypto=require('node:crypto'),{spawn}=require('node:child_process');
const C=require('../src/core.js'),J=require('../src/journal.js'),W=C.workflow,A=require('../server/local-auth.cjs');const ROOT=path.resolve(__dirname,'..'),base='http://127.0.0.1:8839',pass='SyntheticWorkflow2026!';
test('actual LAN-server pipeline: branding/deletion/export corrections/directory across two clients and restart',async()=>{
 const dir=await fs.mkdtemp(path.join(os.tmpdir(),'care-v16-server-'));let proc,vault;let count=0;const sleep=n=>new Promise(r=>setTimeout(r,n));
 async function start(){proc=spawn(process.execPath,['server/server.cjs'],{cwd:ROOT,env:{...process.env,APP_MODE:'local-secure',PORT:'8839',HOST:'127.0.0.1',PUBLIC_ORIGIN:base,DATA_DIR:dir,LOCAL_AUTH_FILE:path.join(dir,'accounts.json'),PT_DATA_KEY:vault.key.toString('base64')},stdio:['ignore','pipe','pipe']});let errors='';proc.stderr.on('data',x=>errors+=x);for(let i=0;i<100;i++){try{if((await fetch(base+'/api/config')).ok)return;}catch{}if(proc.exitCode!==null)throw Error(errors);await sleep(60);}throw Error('server timeout: '+errors);}
 async function stop(){if(proc&&proc.exitCode===null)await new Promise(r=>{proc.once('exit',r);proc.kill('SIGTERM');});}
 async function req(url,cookie,body){const res=await fetch(base+url,{method:body?'POST':'GET',headers:{'X-Care-Version':require('../package.json').version,Origin:base,'Content-Type':'application/json',...(cookie?{Cookie:cookie}:{})},body:body?JSON.stringify(body):undefined});return {code:res.status,data:await res.json(),cookie:res.headers.getSetCookie().map(s=>s.split(';')[0]).join('; ')};}
 const login=async user=>(await req('/api/auth/login',null,{email:user,password:pass})).cookie;
 const state=async cookie=>(await req('/api/state',cookie)).data.state;
 async function cmd(cookie,c,revision,requestId=crypto.randomUUID()){return req('/api/command',cookie,{command:c,revision:revision??(await state(cookie)).revision,requestId});}
 try{vault=await A.createVault(dir,'owner',pass);vault.cfg.users.push({id:crypto.randomUUID(),username:'staff',role:'staff',...A.passwordRecord(pass)});await fs.writeFile(path.join(dir,'accounts.json'),JSON.stringify(vault.cfg));await start();let owner=await login('owner'),second=await login('owner'),staff=await login('staff');
 const logo=await fs.readFile(path.join(__dirname,'logo-fixture-v16.txt'),'utf8');
 a.equal((await req('/api/command',null,{command:{type:'REMOVE_SESSION'},revision:0})).code,401);count++;
 a.equal((await cmd(staff,{type:'SET_CLINIC',name:'권한실패',logoData:logo})).code,403);count++;
 a.equal((await cmd(owner,{type:'SET_CLINIC',name:'가상병원공유',logoData:logo})).code,200);a.equal((await state(second)).settings.logoData,logo);count++;
 await cmd(staff,{type:'ADMIT',bedId:'bed-1',chart:'000SHARED',name:'가상새기능',therapies:[{therapyId:'heat',seconds:1200},{therapyId:'laser'}]});let s=await state(owner);const t=s.sessions[1],v=s.visits[0],oldRevision=s.revision;
 a.equal((await cmd(staff,{type:'REMOVE_SESSION',sessionId:t.id,visitId:v.id,reason:'오입력'},oldRevision)).code,200);s=await state(second);a.equal(s.sessions[1].status,'removed');a.equal(J.build(s,C.day(),C.day()).rows[0].sessions.length,1);count++;
 a.equal((await cmd(second,{type:'START',sessionId:t.id},oldRevision)).code,409);count++;
 let r=J.build(s,C.day(),C.day(),Date.now(),{ignoreEdits:true}),g=r.rows[0];const edit={type:'EDIT_REGISTER_ROW',date:g.date,key:g.key,patientId:g.patientId,sourceToken:W.sourceToken(s,g,r.template),expectedEditId:null,values:[{columnId:'note',value:'공유된 출력수정 메모'},{columnId:'chart',value:'000REVIEW'}],reason:'출력 전 대조'};const reqid=crypto.randomUUID(),rev=s.revision;
 a.equal((await cmd(staff,edit,rev,reqid)).code,200);a.equal((await cmd(staff,edit,rev,reqid)).code,200);s=await state(second);a.equal(s.journalEdits.length,1);a.equal(J.build(s,C.day(),C.day()).rows[0].chart,'000REVIEW');a.equal(s.patients[0].chart,'000SHARED');count++;
 a.equal((await cmd(owner,{...edit,values:[{columnId:'note',value:'낡은 창'}]},rev)).code,409);count++;
 const raw=await fs.readFile(path.join(dir,'board.enc'),'utf8');for(const text of ['가상새기능','공유된 출력수정 메모','data:image/png'])a.ok(!raw.includes(text));count++;
 const directory=W.directory(s);a.equal(directory.total,1);a.equal(directory.rows[0].bed.id,'bed-1');a.equal(s.schemaVersion,4);count++;
 await stop();await start();owner=await login('owner');s=await state(owner);C.validate(s);a.equal(s.sessions[1].status,'removed');a.equal(s.journalEdits[0].fields[0].value,'공유된 출력수정 메모');a.equal(s.settings.logoData,logo);a.equal(J.build(s,C.day(),C.day()).editedRows,1);count++;
 await cmd(owner,{type:'START',sessionId:s.sessions[0].id});s=await state(owner);a.equal(J.build(s,C.day(),C.day()).staleEdits,1);a.throws(()=>J.tsv(J.build(s,C.day(),C.day())));count++;
 await fs.writeFile(path.join(ROOT,'docs/workflow-server-v16-results.json'),JSON.stringify({assertionGroups:count,server:'actual Node HTTP server, two owner sessions and staff, encrypted disk and restart',physicalLAN:false},null,2));
 }finally{await stop();await fs.rm(dir,{recursive:true,force:true});}
});
