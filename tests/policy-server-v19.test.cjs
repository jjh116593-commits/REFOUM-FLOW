'use strict';
const {test}=require('node:test'),a=require('node:assert/strict'),fs=require('node:fs/promises'),path=require('node:path'),os=require('node:os'),crypto=require('node:crypto'),{spawn}=require('node:child_process');
const A=require('../server/local-auth.cjs');
const ROOT=path.resolve(__dirname,'..'),base='http://127.0.0.1:8929',password='reFOUM_TEST_ONLY_1';
test('insurance, manual episode and historical counters share across clients and survive restart',async()=>{
 const dir=await fs.mkdtemp(path.join(os.tmpdir(),'care-policy19-'));let proc,vault;const sleep=n=>new Promise(r=>setTimeout(r,n));
 async function start(){proc=spawn(process.execPath,['server/server.cjs'],{cwd:ROOT,env:{...process.env,APP_MODE:'local-secure',PORT:'8929',HOST:'127.0.0.1',PUBLIC_ORIGIN:base,DATA_DIR:dir,LOCAL_AUTH_FILE:path.join(dir,'accounts.json'),PT_DATA_KEY:vault.key.toString('base64')},stdio:['ignore','pipe','pipe']});let err='';proc.stderr.on('data',x=>err+=x);for(let i=0;i<150;i++){try{if((await fetch(base+'/api/config')).ok)return;}catch{}if(proc.exitCode!==null)throw Error(err);await sleep(40);}throw Error(err||'server timeout');}
 async function stop(){if(proc&&proc.exitCode===null)await new Promise(r=>{proc.once('exit',r);proc.kill('SIGTERM');});}
 async function req(route,cookie,body){const res=await fetch(base+route,{method:body?'POST':'GET',headers:{'X-Care-Version':require('../package.json').version,Origin:base,'Content-Type':'application/json',...(cookie?{Cookie:cookie}:{})},body:body?JSON.stringify(body):undefined});return {code:res.status,data:await res.json(),cookie:res.headers.getSetCookie().map(s=>s.split(';')[0]).join('; ')}};
 const login=async user=>(await req('/api/auth/login',null,{email:user,password})).cookie;
 const state=async cookie=>(await req('/api/state',cookie)).data.state;
 async function command(cookie,c){const s=await state(cookie);return req('/api/command',cookie,{revision:s.revision,command:c,requestId:crypto.randomUUID()});}
 try{
  vault=await A.createVault(dir,'owner',password);vault.cfg.users.push({id:crypto.randomUUID(),username:'staff',role:'staff',...A.passwordRecord(password)});await fs.writeFile(path.join(dir,'accounts.json'),JSON.stringify(vault.cfg));await start();let owner=await login('owner'),peer=await login('owner'),staff=await login('staff');
  a.equal((await command(staff,{type:'ADMIT',bedId:'bed-1',chart:'001900',name:'가상보험환자',body:'우측 어깨'})).code,200);let s=await state(owner),pid=s.patients[0].id;
  a.equal((await command(staff,{type:'SET_AUTO_INSURANCE',patientId:pid,value:true,periodStart:'2026-10-01',reason:'자동차보험 접수 확인'})).code,200);
  a.equal((await command(staff,{type:'NEW_MANUAL_EPISODE',patientId:pid,label:'우측 어깨',startDate:'2026-09-20',reason:'의사 진단에 따라 별도 질환 관리'})).code,200);
  for(const d of ['2026-09-20','2026-09-24','2026-09-28','2026-10-05'])a.equal((await command(staff,{type:'ADD_POLICY_HISTORY',patientId:pid,kind:'priorPT',date:d,count:1,body:'',insuranceType:'auto',note:'웹 도입 전 기록'})).code,200);
  a.equal((await command(staff,{type:'ADD_POLICY_HISTORY',patientId:pid,kind:'manual',date:'2026-10-02',count:3,body:'우측 어깨',insuranceType:'auto',note:'웹 도입 전 기록'})).code,200);
  a.equal((await command(staff,{type:'ADD_POLICY_HISTORY',patientId:pid,kind:'shockwave',date:'2026-10-03',count:5,body:'우측 어깨',insuranceType:'auto',note:'웹 도입 전 기록'})).code,200);
  s=await state(peer);a.equal(s.patients[0].autoInsurance,true);a.equal(s.policyHistory.length,6);a.equal(s.manualEpisodes.length,1);
  const raw=await fs.readFile(path.join(dir,'board.enc'),'utf8');a.ok(!raw.includes('가상보험환자')&&!raw.includes('001900'));
  await stop();await start();owner=await login('owner');s=await state(owner);a.equal(s.patients[0].autoInsurance,true);a.equal(s.policyHistory.length,6);a.equal(s.manualEpisodes[0].label,'우측 어깨');
 }finally{await stop();await fs.rm(dir,{recursive:true,force:true});}
});
