'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs/promises'),os=require('node:os'),path=require('node:path'),{spawn}=require('node:child_process'),A=require('../server/local-auth.cjs');
const ROOT=path.resolve(__dirname,'..');
test('actual server: three room channels, renamed area settings, owner permission and cross-room calls',async()=>{
 const dir=await fs.mkdtemp(path.join(os.tmpdir(),'frontdesk1926-')),pass='Synthetic-1926-Password!',base='http://127.0.0.1:18943',cookies={},aborts=[];let proc;
 const vault=await A.createVault(dir,'admin',pass);
 async function req(route,body,user='admin'){const r=await fetch(base+route,{method:body===undefined?'GET':'POST',headers:{Origin:base,'X-Care-Version':require('../package.json').version,'Content-Type':'application/json',...(cookies[user]?{Cookie:cookies[user]}:{})},body:body===undefined?undefined:JSON.stringify(body)});return {status:r.status,data:await r.json(),headers:r.headers};}
 async function login(user){const r=await req('/api/auth/login',{email:user,password:pass},'anon');assert.equal(r.status,200);cookies[user]=r.headers.getSetCookie().map(s=>s.split(';')[0]).join('; ');}
 async function stream(user,station){const abort=new AbortController();aborts.push(abort);const r=await fetch(base+'/api/events?station='+station,{headers:{Cookie:cookies[user]},signal:abort.signal});assert.equal(r.status,200);let packets='';const reader=r.body.getReader();(async()=>{try{for(;;){const v=await reader.read();if(v.done)break;packets+=new TextDecoder().decode(v.value);}}catch{}})();return ()=>packets;}
 try{
 proc=spawn(process.execPath,['server/server.cjs'],{cwd:ROOT,env:{...process.env,APP_MODE:'local-secure',DATA_DIR:dir,LOCAL_AUTH_FILE:path.join(dir,'accounts.json'),PT_DATA_KEY:vault.key.toString('base64'),HOST:'127.0.0.1',PORT:'18943',PUBLIC_ORIGIN:base},stdio:'ignore'});
 for(let i=0;i<100;i++){try{await req('/api/config');break;}catch{await new Promise(r=>setTimeout(r,30));}}
 await login('admin');for(const [username,role,permissions] of [['desk','caller',['call']],['therapy','staff',['view','call']],['reader','viewer',['view']]]){assert.equal((await req('/api/accounts',{action:'create',username,password:pass,role,permissions})).status,200);await login('admin');}
 for(const u of ['desk','therapy','reader'])await login(u);assert.equal((await req('/api/state',undefined,'desk')).status,403);
 const therapy=await stream('therapy','therapy'),desk=await stream('admin','frontdesk');
 const body={callKind:'general',name:'가상환자',template:'{name}님 물리치료 대기 중입니다.',targetStation:'therapy'},sent=await req('/api/desk/announce',body,'desk');assert.equal(sent.status,200);assert.equal(sent.data.delivered,1);
 for(let i=0;i<50&&!therapy().includes('물리치료 대기');i++)await new Promise(r=>setTimeout(r,20));assert.match(therapy(),/event: desk-call/);assert.match(therapy(),/가상환자님 물리치료 대기/);assert(!desk().includes('가상환자'));assert.equal((await req('/api/desk/announce',body,'desk')).status,429);assert.equal((await req('/api/desk/announce',{callKind:'general',...body,name:'읽기금지'},'reader')).status,403);
 let s=(await req('/api/state')).data.state;s=(await req('/api/command',{revision:s.revision,command:{type:'QUEUE_ADD',chart:'FD26',name:'가상대기26'}})).data.state;const q=s.queue[0],called=await req('/api/queue/call',{queueId:q.id},'desk');assert.equal(called.status,200);for(let i=0;i<50&&!therapy().includes('event: queue-call');i++)await new Promise(r=>setTimeout(r,20));assert.match(therapy(),/event: queue-call/);assert(!desk().includes('가상대기26'));assert.equal((await req('/api/queue/call',{queueId:q.id},'desk')).status,429);
 s=(await req('/api/state')).data.state;assert.equal(s.queue[0].status,'waiting');assert.equal(s.queue[0].callCount,1);assert(s.queue[0].lastCalledAt);assert.equal(s.visits.length,0);assert.equal(s.sessions.length,0);assert.equal((await req('/api/queue/call',{queueId:'missing'},'desk')).status,409);
 assert.equal((await req('/api/queue/respond',{callId:sent.data.id,status:'acknowledged'},'therapy')).status,200);
 s=(await req('/api/state')).data.state;assert.equal(s.deskCallStatuses.find(x=>x.id===sent.data.id).status,'acknowledged');assert.equal(s.deskCallStatuses.find(x=>x.id===sent.data.id).callName,'가상환자');assert.equal(s.audit.at(-1).detail?.name,undefined);
 // v1.9.33 response persistence and permission checks on the actual server.
 assert.equal((await req('/api/queue/respond',{queueId:q.id,calledAt:called.data.at,status:'ready'},'reader')).status,403);
 assert.equal((await req('/api/queue/respond',{queueId:q.id,calledAt:called.data.at,status:'hold'},'therapy')).status,200);
 s=(await req('/api/state')).data.state;assert.equal(s.queue[0].callResponse.status,'hold');
 assert.equal((await req('/api/queue/respond',{queueId:q.id,calledAt:called.data.at-1,status:'ready'},'therapy')).status,400);
 assert.equal((await req('/api/command',{revision:s.revision,command:{type:'QUEUE_RESPOND',queueId:q.id,calledAt:called.data.at,status:'ready'}})).status,400);
 assert.equal((await req('/api/ai/status')).data.ready,false);
 assert.equal((await req('/api/ai/run',{kind:'search',text:'빈 베드',consent:true},'reader')).status,403);
 assert.equal((await req('/api/command',{revision:s.revision,command:{type:'SET_AI_BETA',expectedRevision:s.revision,flags:{input:false,search:true,analysis:false}}})).status,200);
 s=(await req('/api/state')).data.state;assert.equal(s.settings.aiBeta.search,true);
 assert.equal((await req('/api/ai/run',{kind:'search',text:'빈 베드',consent:true},'reader')).status,503);

 // Three real SSE channels with stable IDs despite renamed display labels.
 const manual=await stream('admin','manual');
 s=(await req('/api/state')).data.state;
 const areaCommand={type:'SET_CARE_AREAS',expectedRevision:s.revision,names:{therapy:'물리 구역',manual:'수기 치료실'},beds:s.beds.map(b=>({id:b.id,areaId:'therapy'}))};
 assert.equal((await req('/api/command',{revision:s.revision,command:areaCommand},'therapy')).status,403);
 assert.equal((await req('/api/command',{revision:s.revision,command:areaCommand})).status,200);
 s=(await req('/api/state')).data.state;assert.equal(s.settings.careAreas.manual,'수기 치료실');
 s=(await req('/api/command',{revision:s.revision,command:{type:'ADD_BED',areaId:'manual'}})).data.state;assert.equal(s.beds.at(-1).areaId,'manual');
 const directed=await req('/api/desk/announce',{callKind:'general',name:'수기실가상',template:'{name}: 준비 부탁드립니다.',targetStation:'manual'},'desk');assert.equal(directed.status,200);assert.equal(directed.data.delivered,1);
 for(let i=0;i<50&&!manual().includes('수기실가상');i++)await new Promise(r=>setTimeout(r,20));assert(manual().includes('수기실가상'));assert(!therapy().includes('수기실가상'));assert(!desk().includes('수기실가상'));
 assert.equal((await req('/api/queue/respond',{callId:directed.data.id,status:'ready'},'admin')).status,200);
 const returnCall=await req('/api/desk/announce',{callKind:'general',name:'도수에서물리',template:'{name}: 이동합니다.',targetStation:'therapy'},'admin');assert.equal(returnCall.status,200);assert.equal(returnCall.data.delivered,1);
 for(let i=0;i<50&&!therapy().includes('도수에서물리');i++)await new Promise(r=>setTimeout(r,20));assert(therapy().includes('도수에서물리'));assert(!manual().includes('도수에서물리'));
 s=(await req('/api/state')).data.state;s=(await req('/api/command',{revision:s.revision,command:{type:'QUEUE_ADD',chart:'MAN43',name:'도수대기43'}})).data.state;
 const manualQueue=s.queue.find(q=>q.chart==='MAN43');const queued=await req('/api/queue/call',{queueId:manualQueue.id,targetStation:'manual'},'desk');assert.equal(queued.status,200);assert.equal(queued.data.delivered,1);
 for(let i=0;i<50&&!manual().includes('도수대기43');i++)await new Promise(r=>setTimeout(r,20));assert(manual().includes('도수대기43'));assert(!therapy().includes('도수대기43'));
 s=(await req('/api/state')).data.state;assert.equal(s.queue.find(q=>q.id===manualQueue.id).callStation,'manual');
 assert.equal((await req('/api/desk/announce',{callKind:'general',name:'가상',targetStation:'invalid'},'admin')).status,400);
 }finally{for(const a of aborts)a.abort();if(proc&&proc.exitCode===null)await new Promise(r=>{proc.once('exit',r);proc.kill();});await fs.rm(dir,{recursive:true,force:true});}
});
