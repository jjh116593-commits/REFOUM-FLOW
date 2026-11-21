'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs/promises'),os=require('node:os'),path=require('node:path'),crypto=require('node:crypto'),{spawn}=require('node:child_process');
const C=require('../src/core.js'),A=require('../server/local-auth.cjs');
const ROOT=path.join(__dirname,'..'),base='http://127.0.0.1:8826',pass='Synthetic-Report-Only2026!';
test('real shared server: template permissions, concurrent edit guard, audited note, restart persistence',async()=>{
 const dir=await fs.mkdtemp(path.join(os.tmpdir(),'care-journal-server-'));let proc,vault;const sleep=n=>new Promise(r=>setTimeout(r,n));
 async function start(){proc=spawn(process.execPath,['server/server.cjs'],{cwd:ROOT,env:{...process.env,APP_MODE:'local-secure',PORT:'8826',HOST:'127.0.0.1',PUBLIC_ORIGIN:base,DATA_DIR:dir,LOCAL_AUTH_FILE:path.join(dir,'accounts.json'),PT_DATA_KEY:vault.key.toString('base64')},stdio:['ignore','pipe','pipe']});let err='';proc.stderr.on('data',d=>err+=d);for(let i=0;i<70;i++){try{if((await fetch(base+'/api/config')).ok)return;}catch{}if(proc.exitCode!==null)throw Error(err);await sleep(70);}throw Error('timeout '+err);}
 async function stop(){if(proc&&proc.exitCode===null)await new Promise(r=>{proc.once('exit',r);proc.kill('SIGTERM');});}
 async function request(route,cookie,body){const res=await fetch(base+route,{method:body?'POST':'GET',headers:{'X-Care-Version':require('../package.json').version,Origin:base,'Content-Type':'application/json',...(cookie?{Cookie:cookie}:{})},body:body?JSON.stringify(body):undefined});return {code:res.status,data:await res.json(),cookies:res.headers.getSetCookie().map(s=>s.split(';')[0]).join('; ')};}
 const login=async user=>(await request('/api/auth/login',null,{email:user,password:pass})).cookies;
 const state=async cookie=>(await request('/api/state',cookie)).data.state;
 async function command(cookie,c,rev){return request('/api/command',cookie,{command:c,revision:rev??(await state(cookie)).revision,requestId:crypto.randomUUID()});}
 try{
  vault=await A.createVault(dir,'owner',pass);vault.cfg.users.push({id:crypto.randomUUID(),username:'staff',role:'staff',...A.passwordRecord(pass)});await fs.writeFile(path.join(dir,'accounts.json'),JSON.stringify(vault.cfg));await start();
  let owner=await login('owner'),secondary=await login('owner'),staff=await login('staff');
  const t=C.defaultRecordTemplate();t.columns[7].label='저출력 레이저';
  assert.equal((await command(staff,{type:'SET_RECORD_TEMPLATE',template:t,expectedUpdatedAt:0})).code,403);
  assert.equal((await command(owner,{type:'SET_RECORD_TEMPLATE',template:t,expectedUpdatedAt:0})).code,200);
  assert.equal((await state(secondary)).settings.recordTemplate.columns[7].label,'저출력 레이저');
  assert.equal((await command(secondary,{type:'SET_RECORD_TEMPLATE',template:t,expectedUpdatedAt:0})).code,400);
  await command(staff,{type:'ADMIT',bedId:'bed-1',chart:'000RECORD',name:'가상서버시험'});const v=(await state(owner)).visits[0];await command(staff,{type:'DISCHARGE',bedId:'bed-1'});
  assert.equal((await command(staff,{type:'SET_RECORD_NOTE',visitId:v.id,note:'FREE 서버 가상 메모',expectedUpdatedAt:0})).code,200);
  let shared=await state(secondary);assert.equal(shared.visits[0].recordNote,'FREE 서버 가상 메모');assert.equal(shared.audit.at(-1).type,'SET_RECORD_NOTE');
  const tBad=C.copy(t);tBad.columns[6].therapyIds=['MISSING'];assert.equal((await command(owner,{type:'SET_RECORD_TEMPLATE',template:tBad})).code,400);
  const raw=await fs.readFile(path.join(dir,'board.enc'),'utf8');assert.ok(!raw.includes('FREE 서버 가상 메모')&&!raw.includes('000RECORD'));
  await stop();await start();owner=await login('owner');shared=await state(owner);assert.equal(shared.settings.recordTemplate.columns[7].label,'저출력 레이저');assert.equal(shared.visits[0].recordNote,'FREE 서버 가상 메모');C.validate(shared);
 }finally{await stop();await fs.rm(dir,{recursive:true,force:true});}
});
