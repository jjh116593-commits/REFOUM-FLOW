'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs/promises'),path=require('node:path'),os=require('node:os'),vm=require('node:vm'),{spawn}=require('node:child_process');
const ROOT=path.resolve(__dirname,'..'),A=require('../server/local-auth.cjs'),P=require('../src/presentation.js');
test('new and pre-1914 displays migrate once to detailed two-column grid; later custom choices persist',()=>{
 assert.equal(P.normalize({}).columns,'2');assert.deepEqual({...P.migrate({columns:'4',layout:'room',therapyView:'compact',displayVersion:2})},{...P.normalize(),layout:'grid',columns:'2',fontScale:1,therapyView:'full',treatmentLayout:'two',displayVersion:3});
 assert.equal(P.migrate({columns:'4',displayVersion:3}).columns,'4');
});
test('preset click fills fee/shots/minutes only; does not save or modify locked time',async()=>{
 const source=await fs.readFile(path.join(ROOT,'src/services-ui-v17.js'),'utf8'),i=source.indexOf('function carePresetButtons('),j=source.indexOf('function showServiceDetails(',i);let listener;
 const box={document:{addEventListener:(event,fn)=>listener=fn}};vm.createContext(box);vm.runInContext(source.slice(i,j),box);
 for(const text of ['80,000원 · 2,000타','100,000원 · 2,500타','150,000원 · 4,000타','200,000원 · 6,000타'])assert.ok(box.carePresetButtons('shockwave').includes(text));
 assert.ok(box.carePresetButtons('spray').includes('60,000원 · 20분'));
 const fields={'#svcFee':{value:''},'#svcShots':{value:'',disabled:true},'#svcMinutes':{value:'30',readOnly:true}};
 listener({target:{closest:()=>({dataset:{fee:'60000',shots:'',minutes:'20'},closest:()=>({querySelector:k=>fields[k]})})}});
 assert.equal(fields['#svcFee'].value,'60000');assert.equal(fields['#svcMinutes'].value,'30');
 fields['#svcMinutes'].readOnly=false;listener({target:{closest:()=>({dataset:{fee:'60000',shots:'',minutes:'20'},closest:()=>({querySelector:k=>fields[k]})})}});assert.equal(fields['#svcMinutes'].value,'20');
});
test('restricted account permissions use explicit custom scopes including call-only',async()=>{
 const source=await fs.readFile(path.join(ROOT,'src/staff-tools.js'),'utf8'),i=source.indexOf('function userCan('),j=source.indexOf('function renderAccessControls',i);
 const box={authenticatedMode:()=>true,currentUser:{role:'caller',permissions:['call']}};vm.createContext(box);vm.runInContext(source.slice(i,j),box);
 assert.equal(box.userCan('call'),true);assert.equal(box.userCan('view'),false);assert.equal(box.userCan('edit'),false);box.currentUser={role:'staff',permissions:[]};assert.equal(box.userCan('edit'),false);
});
test('real HTTP: web-created custom accounts, SSE messenger isolation, read-only enforcement and Free persistence',async()=>{
 const dir=await fs.mkdtemp(path.join(os.tmpdir(),'refoum1914-')),pass='Synthetic-1914-Password!',base='http://127.0.0.1:18874';let proc;const aborters=[];
 const vault=await A.createVault(dir,'admin',pass);const cookies={};
 async function req(route,body,user='admin'){
  const r=await fetch(base+route,{method:body===undefined?'GET':'POST',headers:{Origin:base,'X-Care-Version':require('../package.json').version,'Content-Type':'application/json',...(cookies[user]?{Cookie:cookies[user]}:{})},body:body===undefined?undefined:JSON.stringify(body)});
  return {status:r.status,data:await r.json(),headers:r.headers};
 }
 async function login(user){const r=await req('/api/auth/login',{email:user,password:pass},'anonymous');assert.equal(r.status,200);cookies[user]=r.headers.getSetCookie().map(s=>s.split(';')[0]).join('; ');}
 async function stream(user){const abort=new AbortController();aborters.push(abort);const r=await fetch(base+'/api/events',{headers:{Cookie:cookies[user]},signal:abort.signal});assert.equal(r.status,200);let packets='';const reader=r.body.getReader();(async()=>{try{for(;;){const v=await reader.read();if(v.done)break;packets+=new TextDecoder().decode(v.value);}}catch{}})();return ()=>packets;}
 const wait=ms=>new Promise(r=>setTimeout(r,ms));
 try{
  proc=spawn(process.execPath,['server/server.cjs'],{cwd:ROOT,env:{...process.env,APP_MODE:'local-secure',DATA_DIR:dir,LOCAL_AUTH_FILE:path.join(dir,'accounts.json'),PT_DATA_KEY:vault.key.toString('base64'),HOST:'127.0.0.1',PORT:'18874',PUBLIC_ORIGIN:base},stdio:'ignore'});
  for(let i=0;i<100;i++){try{await req('/api/config');break;}catch{if(i===99)throw Error('Server timeout');await wait(40);}}
  await login('admin');
  for(const [username,role,permissions] of [['reader','viewer',['view']],['receiver','staff',['view','message','edit']],['caller','caller',['call']]]){
   const r=await req('/api/accounts',{action:'create',username,password:pass,role,permissions});assert.equal(r.status,200);await login('admin');
  }
  for(const u of ['reader','receiver','caller'])await login(u);
  assert.equal((await req('/api/state',undefined,'reader')).status,200);assert.equal((await req('/api/state',undefined,'caller')).status,403);
  assert.equal((await req('/api/command',{revision:0,command:{type:'ADD_BED'}},'reader')).status,403);
  assert.equal((await req('/api/accounts',undefined,'reader')).status,403);
  assert.equal((await req('/api/desk/announce',{callKind:'general',name:'가상환자',template:'{name}님 물리치료실로 들어오세요.',targetStation:'therapy'},'reader')).status,403);
  assert.equal((await req('/api/desk/announce',{callKind:'general',name:'가상환자',template:'{name}님 물리치료실로 들어오세요.',targetStation:'therapy'},'caller')).status,200);
  const got=await stream('receiver'),denied=await stream('reader');const receiver=(await req('/api/accounts')).data.accounts.find(x=>x.username==='receiver');
  const sent=await req('/api/staff/message',{target:receiver.id,message:'<b>업무 전달 가상 시험</b>'});assert.equal(sent.status,200);assert.equal(sent.data.delivered,1);
  for(let i=0;i<30&&!got().includes('업무 전달');i++)await wait(20);
  assert.match(got(),/업무 전달/);assert.ok(!denied().includes('업무 전달'));assert.equal((await req('/api/staff/message',{target:'all',message:'금지'},'reader')).status,403);
  let s=(await req('/api/state')).data.state;
  s=(await req('/api/command',{revision:s.revision,command:{type:'ADMIT',bedId:'bed-1',chart:'SYN1914',name:'가상검증환자',therapies:[{therapyId:'ion'},{therapyId:'heat'}]}})).data.state;
  const ion=s.sessions.find(x=>x.therapyId==='ion'),v=s.visits[0];const command={type:'SET_SESSION_FREE',sessionId:ion.id,visitId:v.id,patientId:v.patientId,isFree:true,reason:'학생 이온 Free 검증'};
  const updated=await req('/api/command',{revision:s.revision,command});assert.equal(updated.status,200);assert.equal(updated.data.state.sessions.find(t=>t.id===ion.id).isFree,true);assert.ok(!updated.data.state.sessions.find(t=>t.therapyId==='heat').isFree);
  assert.equal((await req('/api/command',{revision:s.revision,command:{...command,isFree:false}})).status,409);
  const raw=await fs.readFile(path.join(dir,'board.enc'),'utf8');assert.ok(!raw.includes('가상검증환자'));const decoded=A.unseal(JSON.parse(raw),vault.key);assert.equal(decoded.sessions.find(t=>t.id===ion.id).isFree,true);
  const deletion={type:'DELETE_VISIT',patientId:v.patientId,visitId:v.id,confirmedChart:'SYN1914',reason:'실제 서버 삭제 검증',expectedRevision:updated.data.state.revision};
  assert.equal((await req('/api/command',{revision:updated.data.state.revision,command:deletion},'receiver')).status,403);
  const removed=await req('/api/command',{revision:updated.data.state.revision,command:deletion});assert.equal(removed.status,200);assert.equal(removed.data.state.visits.length,0);assert.equal(removed.data.state.sessions.length,0);assert.equal(removed.data.state.deletionArchive.length,1);
  const saved=A.unseal(JSON.parse(await fs.readFile(path.join(dir,'board.enc'),'utf8')),vault.key);assert.equal(saved.deletionArchive[0].sessions.length,2);assert.equal(saved.visits.length,0);
 }finally{for(const a of aborters)a.abort();if(proc&&proc.exitCode===null)await new Promise(r=>{proc.once('exit',r);proc.kill();});await fs.rm(dir,{recursive:true,force:true});}
});
