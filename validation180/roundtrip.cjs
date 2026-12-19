'use strict';
const fs=require('node:fs/promises'),{spawn}=require('node:child_process'),os=require('node:os'),path=require('node:path'),net=require('node:net'),assert=require('node:assert/strict'),{randomUUID}=require('node:crypto');
const runtime=path.resolve(process.argv[2]),A=require(path.join(runtime,'server/local-auth.cjs'));
const pause=ms=>new Promise(r=>setTimeout(r,ms));
(async()=>{
 const tmp=await fs.mkdtemp(path.join(os.tmpdir(),'refoum-v160-isolated-reply-'));
 const s=net.createServer();await new Promise(r=>s.listen(0,'127.0.0.1',r));const port=s.address().port;await new Promise(r=>s.close(r));
 const pw='Synthetic-Local-Reply-160!',v=await A.createVault(tmp,'admin',pw),origin='http://127.0.0.1:'+port,version=require(path.join(runtime,'package.json')).version;
 const child=spawn(process.execPath,['server/server.cjs'],{cwd:runtime,env:{...process.env,APP_MODE:'local-secure',DATA_DIR:tmp,PT_DATA_KEY:v.key.toString('base64'),HOST:'127.0.0.1',PORT:String(port),PUBLIC_ORIGIN:origin,FLOW_LUNCH_ENABLED:'0'},stdio:'ignore'});
 const connections=[];
 async function call(route,cookie='',body){const r=await fetch(origin+route,{method:body===undefined?'GET':'POST',headers:{Origin:origin,Cookie:cookie,'X-Care-Version':version,'Content-Type':'application/json'},body:body===undefined?undefined:JSON.stringify(body),signal:AbortSignal.timeout(3500)});if(!r.ok)throw Error(route+': '+r.status+' '+await r.text());return r;}
 const json=async(...a)=>(await call(...a)).json();
 const login=async email=>(await call('/api/auth/login','',{email,password:pw})).headers.getSetCookie().map(x=>x.split(';')[0]).join('; ');
 async function subscribe(cookie,station="frontdesk"){
  const ac=new AbortController(),res=await fetch(origin+'/api/events?station='+station+'&fix34=1',{headers:{Cookie:cookie},signal:ac.signal});assert.equal(res.status,200);const all=[];connections.push(ac);
  const read=async()=>{const dec=new TextDecoder();let rest='';for await(const bytes of res.body){rest+=dec.decode(bytes,{stream:true});let ix;while((ix=rest.indexOf('\n\n'))>=0){const packet=rest.slice(0,ix);rest=rest.slice(ix+2);const m=packet.match(/^event: ([^\n]+)\ndata: ([^\n]+)$/);if(m)all.push({type:m[1],data:JSON.parse(m[2])});}}};
  read().catch(e=>{if(!ac.signal.aborted)console.error(e)});return {all,close:()=>ac.abort()};
 }
 async function waitFor(f){for(let k=0;k<80;k++){if(f())return;await pause(25);}assert.ok(f(),'expected event did not arrive');}
 try{
  let config;for(let k=0;k<70&&!config;k++){try{config=await json('/api/config');}catch{await pause(50);}}assert.equal(config.version,process.argv[3]||'1.9.180');
  for(const username of ['desk_sender','desk_other','therapy_staff'])await json('/api/accounts',await login('admin'),{action:'create',username,password:pw,role:'staff',permissions:['view','call','message']});
  const clients=await Promise.all(['desk_sender','desk_other','desk_sender','therapy_staff'].map(login));
  const stations=['frontdesk','frontdesk','frontdesk','therapy'];
  const streams=await Promise.all(clients.map((c,i)=>subscribe(c,stations[i])));
  const pages=clients.map(()=>randomUUID());
  for(const direct of [false,true]){
   const orig=await json('/api/desk/announce',clients[0],{name:'직원 안내',template:'{name} 가상 왕복 '+Number(direct),targetStation:'therapy',callKind:'general'});
   const received=()=>streams[3].all.filter(x=>x.type==='desk-call'&&x.data.id===orig.id);
   await waitFor(()=>received().length===1);
   assert.equal(received()[0].data.sourceStation,'frontdesk');
   assert.equal(received()[0].data.canReplySender,true);
   const body={callId:orig.id,calledAt:orig.at,station:'therapy',replyText:'확인했습니다',...(direct?{replyScope:'sender'}:{})};
   const route='/api/queue/respond'+(direct?'-origin':'');
   assert.equal((await json(route,clients[3],body)).duplicate,false);
   assert.equal((await json(route,clients[3],body)).duplicate,true);
   const scan=stream=>stream.all.filter(x=>x.type==='call-response'&&x.data.originalCallId===orig.id);
   const expected=direct?[1,0,0,0]:[1,1,1,0];
   await waitFor(()=>scan(streams[0]).length===1);await pause(160);
   assert.deepEqual(streams.map(s=>scan(s).length),expected);
   for(const path of ['/api/calls/pending','/api/signal/sync']){
    const counts=await Promise.all(clients.map(async(c,i)=>{
     const snapshot=await json(path+'?station='+stations[i]+'&client='+pages[i],c);
     return snapshot.events.filter(e=>e.type==='call-response'&&e.data.originalCallId===orig.id).length;
    }));
    assert.deepEqual(counts,expected,path);
   }
   console.log('PASS A caller, B peer, C shared login, D respondent. SSE + pending + SIGNAL + duplicate',direct?'sender':'department',expected);
  }
  // Simulate many concurrent read-only panels on a single staff account.
  const peer=clients[1];
  let count=0,readStatus=0;
  for(;count<=300;count++){
   const r=await fetch(origin+'/api/care180?station=frontdesk',{headers:{Cookie:peer,Origin:origin}});
   await r.arrayBuffer();readStatus=r.status;
   if(readStatus===429)break;
   assert.equal(readStatus,200);
  }
  assert.equal(readStatus,429);assert(count>250&&count<=300);
  const fresh=await json('/api/desk/announce',peer,{name:'직원 안내',template:'{name} 가상 혼잡 검사',targetStation:'therapy',callKind:'general'});
  assert.ok(fresh.id);
  await waitFor(()=>streams[3].all.filter(x=>x.type==='desk-call'&&x.data.id===fresh.id).length===1);
  await json('/api/calls/pending?station=frontdesk&client='+pages[1],peer);
  console.log('PASS polling rate cap preserves delivery and recovery on the same staff account');
 }finally{for(const a of connections)a.abort();if(child.exitCode===null){child.kill('SIGTERM');await new Promise(r=>child.once('exit',r));}await fs.rm(tmp,{recursive:true,force:true});}
})().catch(e=>{console.error(e);process.exitCode=1;});
