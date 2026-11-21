'use strict';
const {test}=require('node:test'),a=require('node:assert/strict'),fs=require('node:fs/promises'),os=require('node:os'),path=require('node:path'),crypto=require('node:crypto'),{spawn}=require('node:child_process');
const ROOT=path.resolve(__dirname,'..'),AUTH=require('../server/local-auth.cjs'),PORT=8867,base=`http://127.0.0.1:${PORT}`,password='reFOUM_TEST_ONLY_1';
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
test('real authenticated multi-session server imports appointments, queues/beds and survives encrypted restart',async()=>{
 const dir=await fs.mkdtemp(path.join(os.tmpdir(),'care-appointments-v194-'));let vault=await AUTH.createVault(dir,'owner',password),proc,stderr='';
 async function start(){stderr='';proc=spawn(process.execPath,['server/server.cjs'],{cwd:ROOT,env:{...process.env,APP_MODE:'local-secure',PORT:String(PORT),HOST:'127.0.0.1',PUBLIC_ORIGIN:base,DATA_DIR:dir,LOCAL_AUTH_FILE:path.join(dir,'accounts.json'),PT_DATA_KEY:vault.key.toString('base64')},stdio:['ignore','pipe','pipe']});proc.stderr.on('data',x=>stderr+=x);for(let i=0;i<100;i++){try{if((await fetch(base+'/api/config')).ok)return;}catch{}if(proc.exitCode!==null)throw Error(stderr);await sleep(75);}throw Error('server startup failed '+stderr);}
 async function stop(){if(proc&&proc.exitCode===null)await new Promise(r=>{proc.once('exit',r);proc.kill('SIGTERM');});}
 async function send(route,cookie,body){const resp=await fetch(base+route,{method:body?'POST':'GET',headers:{'Content-Type':'application/json',Origin:base,'X-Care-Version':require('../package.json').version,...(cookie?{Cookie:cookie}:{})},body:body?JSON.stringify(body):undefined});return {status:resp.status,body:await resp.json(),cookie:resp.headers.getSetCookie().map(x=>x.split(';')[0]).join('; ')};}
 async function login(){const r=await send('/api/auth/login','',{email:'owner',password});a.equal(r.status,200);return r.cookie;}
 async function state(cookie){return(await send('/api/state',cookie)).body.state;}
 async function cmd(cookie,command,revision=undefined,id=crypto.randomUUID()){const v=revision??(await state(cookie)).revision;return send('/api/command',cookie,{command,revision:v,requestId:id});}
 const datestr=new Date(Date.now()+9*3600e3).toISOString().slice(0,10),future=new Date(Date.now()+48*3600e3+9*3600e3).toISOString().slice(0,10);
 try{
  await start();let first=await login(),second=await login();const records=[{date:datestr,time:'09:15',chart:'000123',name:'가상예약환자',therapy:'레이저',body:'우측 어깨',note:'예약 전송 참고'},{date:future,time:'11:00',chart:'000124',name:'가상미래환자',therapy:'도수',body:'좌측 무릎',note:''}];
  const raw='{\"patient\":\"Sensitive\"}';let unauth=await send('/api/command','',{command:{type:'IMPORT_APPOINTMENTS',rows:records},revision:0,requestId:crypto.randomUUID()});a.equal(unauth.status,401);
  const id=crypto.randomUUID(),s=await state(first);let r=await cmd(first,{type:'IMPORT_APPOINTMENTS',rows:records,autoQueueToday:true},s.revision,id);a.equal(r.status,200,JSON.stringify(r.body));
  r=await cmd(first,{type:'IMPORT_APPOINTMENTS',rows:records,autoQueueToday:true},s.revision,id);a.equal(r.status,200,'replay same request id');
  let secondState=await state(second);a.equal(secondState.appointments.length,2);a.equal(secondState.queue.length,1);a.equal(secondState.appointments[1].status,'scheduled');
  r=await cmd(second,{type:'IMPORT_APPOINTMENTS',rows:records});a.equal(r.status,400,'duplicate should be rejected by server');
  const appt=secondState.appointments[0];r=await cmd(second,{type:'ADMIT',appointmentId:appt.id,queueId:appt.queueId,bedId:'bed-1',chart:appt.chart,name:appt.name,body:appt.body},secondState.revision);a.equal(r.status,200,JSON.stringify(r.body));
  let after=await state(first);a.equal(after.appointments[0].status,'admitted');a.equal(after.sessions.length,0,'no clinical session created from booking');a.equal(after.queue[0].status,'admitted');
  const disk=await fs.readFile(path.join(dir,'board.enc'),'utf8');a.ok(!disk.includes('가상예약환자')&&!disk.includes('000123'),'patient info encrypted');
  const priorRevision=after.revision;r=await cmd(second,{type:'IMPORT_APPOINTMENTS',rows:[{...records[0],chart:'999999',name:'가상신규'}]},secondState.revision);a.equal(r.status,409,'stale client rejected');
  await stop();await start();first=await login();after=await state(first);a.equal(after.revision,priorRevision);a.equal(after.appointments.length,2);a.equal(after.appointments[0].status,'admitted');a.equal(after.appointments[1].status,'scheduled');a.equal(after.beds[0].visitId,appt.visitId||after.appointments[0].visitId);
  await fs.writeFile(path.join(ROOT,'docs/appointments-server-v194-results.json'),JSON.stringify({passed:10,actualHTTP:true,encryptedDisk:true,restart:true,physicalLAN:false},null,2));
 }finally{await stop();await fs.rm(dir,{recursive:true,force:true});}
});
