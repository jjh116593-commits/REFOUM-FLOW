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
 async function subscribe(cookie){
  const ac=new AbortController(),res=await fetch(origin+'/api/events?station=frontdesk&fix34=1',{headers:{Cookie:cookie},signal:ac.signal});assert.equal(res.status,200);const all=[];connections.push(ac);
  const read=async()=>{const dec=new TextDecoder();let rest='';for await(const bytes of res.body){rest+=dec.decode(bytes,{stream:true});let ix;while((ix=rest.indexOf('\n\n'))>=0){const packet=rest.slice(0,ix);rest=rest.slice(ix+2);const m=packet.match(/^event: ([^\n]+)\ndata: ([^\n]+)$/);if(m)all.push({type:m[1],data:JSON.parse(m[2])});}}};
  read().catch(e=>{if(!ac.signal.aborted)console.error(e)});return {all,close:()=>ac.abort()};
 }
 async function waitFor(f){for(let k=0;k<80;k++){if(f())return;await pause(25);}assert.ok(f(),'expected event did not arrive');}
 try{
  let config;for(let k=0;k<70&&!config;k++){try{config=await json('/api/config');}catch{await pause(50);}}assert.equal(config.version,process.argv[3]||'1.9.161');
  for(const username of ['desk_sender','desk_other','therapy_staff'])await json('/api/accounts',await login('admin'),{action:'create',username,password:pw,role:'staff',permissions:['view','call','message']});
  const ds=[await login('desk_sender'),await login('desk_sender'),await login('desk_sender')],therapy=await login('therapy_staff');
  const pages=ds.map(()=>randomUUID());
  const result=[];
  for(let lost=0;lost<3;lost++){
   const active={};
   for(let i=0;i<3;i++)if(i!==lost)active[i]=await subscribe(ds[i]);
   const orig=await json('/api/desk/announce',ds[0],{name:'직원 안내',template:'{name} 시험 호출 '+lost,targetStation:'therapy',sourceMode:'frontdesk',callKind:'general'});
   assert.equal((await json('/api/queue/respond',therapy,{callId:orig.id,calledAt:orig.at,station:'therapy',replyText:'가상 답신 '+lost})).duplicate,false);
   const scan=stream=>stream.all.filter(x=>x.type==='call-response'&&x.data.originalCallId===orig.id);
   await waitFor(()=>Object.values(active).every(s=>scan(s).length===1));
   const first=Number(Object.keys(active)[0]),event=scan(active[first])[0].data;
   assert.equal((await json('/api/calls/received',ds[first],{client:pages[first],station:'frontdesk',ids:[event.id]})).ok,true);
   for(const action of ['read','closed'])assert.equal((await json('/api/reply-operations?station=frontdesk',ds[first],{id:event.id,action})).ok,true);
   const pending=[];
   for(let i=0;i<3;i++){
    const snapshot=await json('/api/calls/pending?station=frontdesk&client='+pages[i],ds[i]);
    pending.push(snapshot.events.filter(e=>e.data.id===event.id).length);
   }
   assert.deepEqual(pending,[0,1,2].map(i=>i===first?0:1));
   const recovered=await subscribe(ds[lost]);
   await pause(100);assert.equal(scan(recovered).length,0);
   result.push({briefDisconnected:lost+1,livePc:Object.keys(active).map(i=>Number(i)+1),closedOnPc:first+1,stillRecoverableOnDisconnectedPc:pending[lost]===1});
   recovered.close();Object.values(active).forEach(s=>s.close());
  }
  console.log(JSON.stringify({version,allLoggedIntoSameAccount:true,cycles:result,closedOnOnePcDidNotRemoveOthers:true}));
 }finally{for(const a of connections)a.abort();if(child.exitCode===null){child.kill('SIGTERM');await new Promise(r=>child.once('exit',r));}await fs.rm(tmp,{recursive:true,force:true});}
})().catch(e=>{console.error(e);process.exitCode=1;});
