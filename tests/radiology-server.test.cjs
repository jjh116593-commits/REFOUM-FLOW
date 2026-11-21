'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs/promises'),os=require('node:os'),path=require('node:path'),{spawn}=require('node:child_process'),A=require('../server/local-auth.cjs');
const ROOT=path.resolve(__dirname,'..');
test('actual server: radiology read-only, X-RAY SSE, reply, presence and recovery',async()=>{
 const dir=await fs.mkdtemp(path.join(os.tmpdir(),'frontdesk1926-')),pass='Synthetic-1926-Password!',base='http://127.0.0.1:18944',cookies={},aborts=[];let proc;
 const vault=await A.createVault(dir,'admin',pass);
 async function req(route,body,user='admin'){const r=await fetch(base+route,{method:body===undefined?'GET':'POST',headers:{Origin:base,'X-Care-Version':require('../package.json').version,'Content-Type':'application/json',...(cookies[user]?{Cookie:cookies[user]}:{})},body:body===undefined?undefined:JSON.stringify(body)});return {status:r.status,data:await r.json(),headers:r.headers};}
 async function login(user){const r=await req('/api/auth/login',{email:user,password:pass},'anon');assert.equal(r.status,200);cookies[user]=r.headers.getSetCookie().map(s=>s.split(';')[0]).join('; ');}
 async function stream(user,station){const abort=new AbortController();aborts.push(abort);const r=await fetch(base+'/api/events?station='+station,{headers:{Cookie:cookies[user]},signal:abort.signal});assert.equal(r.status,200);let packets='';const reader=r.body.getReader();(async()=>{try{for(;;){const v=await reader.read();if(v.done)break;packets+=new TextDecoder().decode(v.value);}}catch{}})();return ()=>packets;}
 try{
 proc=spawn(process.execPath,['server/server.cjs'],{cwd:ROOT,env:{...process.env,APP_MODE:'local-secure',DATA_DIR:dir,LOCAL_AUTH_FILE:path.join(dir,'accounts.json'),PT_DATA_KEY:vault.key.toString('base64'),HOST:'127.0.0.1',PORT:'18944',PUBLIC_ORIGIN:base},stdio:'ignore'});
 for(let i=0;i<100;i++){try{await req('/api/config');break;}catch{await new Promise(r=>setTimeout(r,30));}}
 await login('admin');
 assert.equal((await req('/api/accounts',{action:'create',username:'radio',password:pass,role:'radiology',permissions:['view','edit','call']})).status,200);await login('admin');await login('radio');
 const state=(await req('/api/state',undefined,'radio')).data.state;
 assert.equal((await req('/api/command',{revision:state.revision,command:{type:'QUEUE_ADD',name:'금지환자',chart:'X'}},'radio')).status,403);

 const projection=await req('/api/radiology/board',undefined,'radio');assert.equal(projection.status,200);assert.equal(projection.data.capabilities.call,true);assert.equal(projection.data.capabilities.receive,true);assert.equal(projection.data.beds.length,8);
 for(const file of ['/radiology.html','/radiology.css','/radiology.js']){const page=await fetch(base+file);assert.equal(page.status,200);if(file.endsWith('.css'))assert.match(page.headers.get('content-type'),/text\/css/);}
 const radio=await stream('radio','radiology'),therapy=await stream('admin','therapy');
 const sent=await req('/api/desk/announce',{name:'검증환자',template:'{name}님 X-RAY 촬영을 위해 보내주세요.',targetStation:'radiology',sourceMode:'therapy',callKind:'general'});assert.equal(sent.status,200,JSON.stringify(sent.data));
 for(let i=0;i<50&&!radio().includes('event: desk-call');i++)await new Promise(r=>setTimeout(r,20));assert.match(radio(),/X-RAY/);
 assert.equal((await req('/api/queue/respond',{callId:sent.data.id,status:'ready'},'radio')).status,200);
 for(let i=0;i<50&&!therapy().includes('event: call-response');i++)await new Promise(r=>setTimeout(r,20));assert.match(therapy(),/방사선실/);
 assert.equal((await req('/api/radiology/status',{device:'00000000-0000-0000-0000-000000000000',status:'restroom'},'radio')).status,200);
 assert.equal((await req('/api/radiology/status')).data.devices[0].label,'화장실');
 const reverse=await req('/api/desk/announce',{name:'복귀환자',template:'{name}님 C-ARM 치료가 완료되어 복귀합니다.',targetStation:'therapy',sourceMode:'radiology',callKind:'general'},'radio');assert.equal(reverse.status,200,JSON.stringify(reverse.data));
 assert.equal((await req('/api/queue/respond',{callId:reverse.data.id,status:'acknowledged'})).status,200);

 const carm=await req('/api/desk/announce',{name:'커스텀검증',template:'{name}님 C-ARM 준비를 확인해 주세요.',targetStation:'radiology',sourceMode:'therapy',callKind:'general'});assert.equal(carm.status,200);
 const inbox=await req('/api/calls/pending?station=radiology&client=11111111-1111-1111-1111-111111111111',undefined,'radio');assert.equal(inbox.status,200,JSON.stringify(inbox.data));assert(inbox.data.events.some(e=>e.data.id===carm.data.id&&e.type==='desk-call'));
 assert.equal((await req('/api/queue/respond',{callId:carm.data.id,status:'ready'},'radio')).status,200);
 const reply=await req('/api/calls/pending?station=therapy&client=22222222-2222-2222-2222-222222222222');assert.equal(reply.status,200);assert(reply.data.events.some(e=>e.type==='call-response'&&e.data.status==='ready'&&e.data.targetStation==='therapy'));
 const returnCall=await req('/api/desk/announce',{name:'역방향검증',template:'{name}님 촬영 후 복귀합니다.',targetStation:'therapy',sourceMode:'radiology',callKind:'general'},'radio');assert.equal(returnCall.status,200);assert.equal((await req('/api/queue/respond',{callId:returnCall.data.id,status:'ready'})).status,200);
 const returnReply=await req('/api/calls/pending?station=radiology&client=33333333-3333-3333-3333-333333333333',undefined,'radio');assert.equal(returnReply.status,200);assert(returnReply.data.events.some(e=>e.type==='call-response'&&e.data.targetStation==='radiology'&&e.data.sourceStation==='therapy'));
 const recovered=await req('/api/signal/sync?station=radiology',undefined,'radio');assert.equal(recovered.status,200,JSON.stringify(recovered.data));
 }finally{for(const a of aborts)a.abort();if(proc&&proc.exitCode===null)await new Promise(r=>{proc.once('exit',r);proc.kill();});await fs.rm(dir,{recursive:true,force:true});}
});
