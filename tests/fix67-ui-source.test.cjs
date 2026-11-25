'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs/promises');
const path=require('node:path');
const os=require('node:os');
const net=require('node:net');
const {spawn}=require('node:child_process');
const {pathToFileURL}=require('node:url');
const {createVault}=require('../server/local-auth.cjs');
const root=path.resolve(__dirname,'..'), assets=path.join(root,'public/fix67');
const publicFiles=['index.html','ui.css','entry.js','transport.js','ui.js'];
const client=()=>import(pathToFileURL(path.join(assets,'transport.js')));

test('request IDs and patient identity match the existing server contract',async()=>{
 const {nonce,exactMatches,callBody}=await client();
 const id=nonce();
 assert.match(id,/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/);
 assert.notEqual(id,nonce());
 const rows=exactMatches({matches:[{id:'patient',chart:'DEMO-1'}],queueMatches:[{id:'q',chart:'DEMO-2'}]},'가상 환자');
 assert.equal(rows.length,2);
 const preset={template:'{name}님 호출입니다.',targetStation:'frontdesk'};
 const valid=callBody(rows[0],preset,'therapy',id);
 assert.equal(valid.patientId,'patient');assert.equal(valid.chart,'DEMO-1');assert.equal(valid.matchedOnly,true);
 const waiting=callBody(rows[1],preset,'therapy',id);
 assert.equal(waiting.queueId,'q');assert.equal(waiting.queueChart,'DEMO-2');assert(!Object.hasOwn(waiting,'patientId'));
 assert.equal(exactMatches({resolvedName:'가상 환자',matches:[{id:'patient',chart:'DEMO-1'}]},'DEMO-1')[0].name,'가상 환자');
});

test('separate assets keep transport, isolated fixtures and DOM together without loading the old full screen',async()=>{
 const [html, script,css,fixture] = await Promise.all([
  fs.readFile(path.join(assets,'index.html'),'utf8'),fs.readFile(path.join(assets,'ui.js'),'utf8'),
  fs.readFile(path.join(assets,'ui.css'),'utf8'),fs.readFile(path.join(__dirname,'fixture.html'),'utf8')]);
 assert.match(html,/<main id="work"/);assert(!html.includes('staffChat=window'));assert(!html.includes('iframe'));
 assert.match(css,/minmax\(0,1fr\)/);assert.match(css,/100dvh/);
 assert.match(script,/compositionstart/);assert.match(script,/event\.isComposing/);assert.match(script,/event\.shiftKey/);
 assert.match(fixture,/connect-src 'none'/);assert(!html.includes('fixture.js'));
 await assert.rejects(fs.access(path.join(assets,'fixture.js')), {code:'ENOENT'});
});

async function reservePort(){
 const probe=net.createServer();
 await new Promise((resolve,reject)=>probe.once('error',reject).listen(0,'127.0.0.1',resolve));
 const port=probe.address().port;
 await new Promise(resolve=>probe.close(resolve));
 return port;
}

test('real encrypted localhost server serves only allowlisted assets and accepts the browser request contract',async()=>{
 const dir=await fs.mkdtemp(path.join(os.tmpdir(),'refoum-fix67-test-'));
 const port=await reservePort(), base='http://127.0.0.1:'+port, pass='Synthetic-Fix67-Password!';
 let proc,cookie='';
 const saved={fetch:globalThis.fetch,window:Object.getOwnPropertyDescriptor(globalThis,'window'),localStorage:Object.getOwnPropertyDescriptor(globalThis,'localStorage')};
 const req=(url, body, method=body===undefined?'GET':'POST')=>fetch(base+url,{method,
  headers:{Origin:base, Cookie:cookie,'X-Care-Version':require('../package.json').version,'Content-Type':'application/json'},
  body:body===undefined?undefined:JSON.stringify(body), signal:AbortSignal.timeout(4000)});
 try {
  const vault=await createVault(dir,'admin',pass);
  proc=spawn(process.execPath,['server/server.cjs'],{cwd:root,env:{...process.env,
   APP_MODE:'local-secure',HOST:'127.0.0.1',PORT:String(port),PUBLIC_ORIGIN:base,DATA_DIR:dir,
   LOCAL_AUTH_FILE:path.join(dir,'accounts.json'),PT_DATA_KEY:vault.key.toString('base64')},stdio:'ignore'});
  for(let i=0;i<100;i++){
   try{if((await req('/api/config')).ok)break;}catch(error){if(i===99)throw error;}
   await new Promise(resolve=>setTimeout(resolve,25));
  }
  for(const asset of publicFiles){
   const response=await req('/fix67/'+asset);
   assert.equal(response.status,200);
   assert.match(response.headers.get('content-security-policy'),/frame-ancestors 'none'/);
   assert.equal(response.headers.get('cache-control'),'no-store');
   assert.equal(await response.text(),await fs.readFile(path.join(assets,asset),'utf8'));
  }
  assert.equal((await req('/fix67/index.html?view=chat',undefined,'HEAD')).status,200);
  assert.equal((await req('/fix67/fixture.js')).status,404);
  assert.equal((await req('/api/signal/chat')).status,401);
  const login=await req('/api/auth/login',{email:'admin',password:pass});
  assert.equal(login.status,200);
  cookie=login.headers.getSetCookie().map(x=>x.split(';')[0]).join('; ');
  // Exercise the real connect().init() path, not only static assets or API helpers.
  globalThis.window={dispatchEvent:()=>{}};globalThis.localStorage={getItem:()=>null};
  globalThis.fetch=(url,options={})=>saved.fetch(new URL(url,base),{...options,headers:{Origin:base,Cookie:cookie,...options.headers}});
  const {connect,nonce,exactMatches,callBody}=await client();const api=connect();
  const identity=await api.init();assert(identity.id);
  const config=await (await req('/api/config')).json();assert.equal(config.fix67QuickProtocol,1);
  assert((await api.quickRoutes()).sources.includes('therapy'));assert(Array.isArray((await api.quickBoard()).beds));
  const {state}=await (await req('/api/state')).json();
  const result=await req('/api/command',{revision:state.revision,command:{type:'ADMIT',bedId:state.beds[0].id,chart:'77067',name:'가상 환자'}});
  assert.equal(result.status,200);
  const match=await (await req('/api/desk/patient-match',{name:'77067',chat:true})).json();
  const [subject]=exactMatches(match,'77067');
  const call=callBody(subject,{template:'{name}님 호출입니다.',targetStation:'frontdesk'},'therapy',nonce());
  const sent=await (await req('/api/desk/chat-call',call)).json();
  const repeat=await (await req('/api/desk/chat-call',call)).json();
  assert.equal(sent.ok,true);assert.equal(repeat.replayed,true);assert.equal(repeat.id,sent.id);
  const board=await (await req('/api/signal/sync')).json();
  assert.equal(board.beds[0].chart,'77067');
  const body={text:'가상 브라우저 클라이언트',requestId:nonce()};
  const chat=await (await req('/api/signal/chat',body)).json();
  const replay=await (await req('/api/signal/chat',body)).json();
  assert.equal(chat.ok,true);assert.equal(replay.replayed,true);
  const current=await (await req('/api/signal/chat')).json();
  assert.equal(current.messages.filter(x=>x.id===body.requestId).length,1);
  const notes=await (await req('/api/staff/messages')).json();
  assert.equal(notes.unread,0);
 }finally{
  globalThis.fetch=saved.fetch;for(const key of ['window','localStorage'])if(saved[key])Object.defineProperty(globalThis,key,saved[key]);else delete globalThis[key];
  if(proc?.exitCode===null&&proc.signalCode===null)await new Promise(resolve=>{proc.once('exit',resolve);proc.kill();});
  await fs.rm(dir,{recursive:true,force:true});
 }
});
