'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs/promises');
const os=require('node:os'),path=require('node:path'),crypto=require('node:crypto'),vm=require('node:vm');
const {spawn}=require('node:child_process'),{once}=require('node:events');
const {MobilePush}=require('../server/mobile-push.cjs');
const {normalizeProfile,onDuty}=require('../server/mobile-push-account.cjs');
const A=require('../server/local-auth.cjs'),C=require('../src/core.js');
const root=path.resolve(__dirname,'..');
const enabled={treatment:true,waiting:true,staff:true,message:false,urgent:false,notice:false};
const profile={scope:'station',workOnly:false,from:'09:00',to:'18:00',enabled};
const prefs={station:'therapy',calls:true,treatments:true,hours:4,preview:true,previewVersion:2};
const staff={id:'receiver',role:'staff'};
const routing={scope:'all'};
function makeCall(board,at,caller,id='test-call',station='therapy'){
 return C.reduce(board,{type:'DESK_CALL_RECORD',callId:id,callName:'가상 직원',callText:'가상 업무 호출',targetStation:station,sourceMode:'frontdesk'},at,caller);
}
const event=(id,at,station='therapy')=>({kind:'call',id,station,callRef:{type:'desk',id,at}});
function address(id){return {endpoint:'https://web.push.apple.com/'+id};}
async function rig(t,provided){
 const dir=provided?.dir||await fs.mkdtemp(path.join(os.tmpdir(),'re-push43-'));
 if(!provided)t.after(()=>fs.rm(dir,{recursive:true,force:true}));
 let now=provided?.now||Date.now(),board=provided?.board||C.createState(now);
 const key=provided?.key||crypto.randomBytes(32),sent=[];
 const mobile=new MobilePush({store:{dir,key,read:async()=>structuredClone(board)},member:id=>provided?.users?.[id]|| (id===staff.id?staff:null),
  validate:sub=>sub,now:()=>now,send:async(sub,body,options)=>sent.push({sub,body:JSON.parse(body),options})});
 await mobile.init();await mobile.configure(true,'test@example.test');
 return {mobile,sent,now:()=>now,setNow:x=>{now=x;},board:()=>board,setBoard:x=>{board=x;}};
}
test('Fix43 account-level routing and Korean work hours preserve device preferences',async t=>{
 const f=await rig(t),now=Date.parse('2026-11-12T14:00:00Z'),m=f.mobile,sub=address('scope43');
 const overnight={...profile,scope:'all',workOnly:true,from:'22:00',to:'06:00'};
 assert.equal(onDuty(overnight,now),true);
 assert.equal(onDuty(overnight,Date.parse('2026-11-12T08:00:00Z')),false);
 assert.throws(()=>normalizeProfile({...profile,from:'22:90'},staff),/확인/);
 assert.throws(()=>normalizeProfile(profile,{role:'viewer'}),/권한/);
 f.setNow(now);
 await m.subscribe(staff,sub,routing,prefs,'a');
 await assert.rejects(m.saveProfile(staff,{...profile,scope:'mine'}),/담당자/);
 await m.saveProfile(staff,overnight);
 f.setBoard(makeCall(f.board(),now,'caller','overnight','manual'));
 await m.enqueue(event('overnight',now,'manual'));await m.tick();
 assert.equal(f.sent.length,1);
 assert.equal(m.get(staff,sub.endpoint).prefs.station,'therapy');
 assert.equal(m.get(staff,sub.endpoint).prefs.preview,true);
 f.setNow(now+8*3600000);
 await m.subscribe(staff,sub,routing,prefs,'b');
 f.setBoard(makeCall(f.board(),f.now(),'caller','off-duty','manual'));
 await m.enqueue(event('off-duty',f.now(),'manual'));await m.tick();
 assert.equal(f.sent.length,1);
});
test('Fix43 history deduplicates devices, paginates, masks and rechecks permissions',async t=>{
 const f=await rig(t),m=f.mobile,sub=address('detail43'),protectedDevice=address('protected43'),stamp=f.now();
 await m.subscribe(staff,sub,routing,prefs,'detail');
 await m.subscribe(staff,protectedDevice,routing,{...prefs,preview:false},'protected');
 for(let i=0;i<26;i++){
  const id='history-'+i,at=stamp+i+1;f.setNow(at);
  f.setBoard(makeCall(f.board(),at,'caller',id));
  f.board().deskCallStatuses.at(-1).mobileCallKind='staff';
  await m.enqueue(event(id,at));await m.tick();
 }
 const a=await m.history(staff,{type:'staff',endpoint:sub.endpoint});
 assert.equal(a.rows.length,25);assert(a.before);assert.equal(a.rows[0].read,false);
 assert.match(a.rows[0].body,/가상 업무 호출/);
 const b=await m.history(staff,{type:'staff',before:a.before,endpoint:sub.endpoint});
 assert.equal(b.rows.length,1);assert(!a.rows.some(r=>r.id===b.rows[0].id));assert.equal(b.before,null);
 const protectedRows=await m.history(staff,{endpoint:protectedDevice.endpoint});
 assert(!JSON.stringify(protectedRows).includes('가상 업무 호출'));
 const hidden=await m.history(staff,{endpoint:sub.endpoint,mask:true});assert(!JSON.stringify(hidden).includes('가상 업무 호출'));
 assert.equal((await m.history({...staff,role:'viewer'},{endpoint:sub.endpoint})).rows.length,0);
 assert.equal((await m.history({...staff,id:'other'},{endpoint:sub.endpoint})).rows.length,0);
 await m.markOpened(staff,a.rows[0].id,{status:'active'},sub.endpoint);
 assert.equal((await m.history(staff,{})).rows[0].read,true);
 f.setNow(f.now()+2*86400000);
 assert.equal((await m.history(staff,{})).rows[0].status,'expired');
 f.setNow(f.now()+7*86400000);
 assert.equal((await m.history(staff,{})).rows.length,0);
});
test('Fix43 accepted test push becomes confirmed only on the matching device',async t=>{
 const f=await rig(t),m=f.mobile,device=address('test43'),another=address('another43');
 await m.subscribe(staff,device,routing,prefs,'a');await m.subscribe(staff,another,routing,prefs,'b');
 await m.test(staff,device.endpoint);assert.equal(m.get(staff,device.endpoint).lastTest.result,'queued');
 f.setNow(f.now()+6000);await m.tick();
 const delivery=f.sent[0].body.link;
 assert.equal(m.get(staff,device.endpoint).lastTest.result,'accepted');
 assert.equal(m.get(staff,device.endpoint).lastTest.openedAt,null);
 const result=await m.resolveLink(staff,delivery);
 await m.markOpened(staff,delivery,result,another.endpoint);
 assert.equal(m.get(staff,device.endpoint).lastTest.openedAt,null);
 await m.markOpened(staff,delivery,result,device.endpoint);
 assert.equal(m.get(staff,device.endpoint).lastTest.openedAt,f.now());
});
test('Fix43 mobile HTTP flow shares reply presets and history, deduplicates reconnect and revokes access',async t=>{
 const dir=await fs.mkdtemp(path.join(os.tmpdir(),'re43-http-')),password='Synthetic-Fix43-Password!',now=Date.now();
 const authFile=path.join(dir,'accounts.json'),vault=await A.createVault(dir,'admin43',password);
 const auth=new A.LocalAuth(authFile);await auth.init();await auth.manageAccount({action:'create',username:'staff43',password,role:'staff'});
 const [owner,receiver]=auth.listAccounts();
 const board=makeCall(C.createState(now-1000),now,owner.id,'live-call-43');
 board.deskCallStatuses[0].mobileCallKind='staff';
 await fs.writeFile(path.join(dir,'board.enc'),JSON.stringify(A.seal(board,vault.key)));
 const f=await rig(t,{dir,key:vault.key,board,now,users:{[owner.id]:owner,[receiver.id]:receiver}});
 const sub=address('http43');
 await f.mobile.subscribe(receiver,sub,routing,prefs,'test-session');
 await f.mobile.enqueue(event('live-call-43',now));await f.mobile.tick();
 const token=f.sent[0].body.link;
 const base='http://127.0.0.1:19443';
 const child=spawn(process.execPath,['server/server.cjs'],{cwd:root,env:{...process.env,APP_MODE:'local-secure',DATA_DIR:dir,LOCAL_AUTH_FILE:authFile,PT_DATA_KEY:vault.key.toString('base64'),HOST:'127.0.0.1',PORT:'19443',PUBLIC_ORIGIN:base},stdio:'ignore'});
 t.after(async()=>{if(child.exitCode===null){child.kill();await once(child,'exit');}await fs.rm(dir,{recursive:true,force:true});});
 const req=(route,payload,cookie='')=>fetch(base+route,{method:payload===undefined?'GET':'POST',headers:{origin:base,'content-type':'application/json','x-care-version':require('../package.json').version,cookie},body:payload===undefined?undefined:JSON.stringify(payload),signal:AbortSignal.timeout(4000)});
 let ready=false;
 for(let i=0;i<100;i++){try{if((await req('/api/config')).ok){ready=true;break;}}catch{}await new Promise(r=>setTimeout(r,30));}
 assert(ready);
 async function login(email){
  const r=await req('/api/auth/login',{email,password});assert.equal(r.status,200);
  return r.headers.getSetCookie().map(x=>x.split(';')[0]).join('; ');
 }
 const adminCookie=await login('admin43'),staffCookie=await login('staff43');
 assert.equal((await req('/api/push/history',{})).status,401);
 assert.deepEqual(await (await req('/api/push/open',{link:token},adminCookie)).json(),{status:'unavailable'});
 const details=await (await req('/api/push/open',{link:token,endpoint:sub.endpoint},staffCookie)).json();
 assert.equal(details.reply.canReply,true);assert.equal(details.reply.sender,'admin43');
 assert.deepEqual(details.reply.phrases,(await (await req('/api/reply-operations?station=therapy',undefined,staffCookie)).json()).items);
 assert.equal((await (await req('/api/push/history',{},staffCookie)).json()).rows[0].read,true);
 assert.equal((await req('/api/queue/respond',{mobileLink:token,replyText:'확인했습니다'},adminCookie)).status,403);
 const response={mobileLink:token,replyText:'확인했습니다',station:'manual',callId:'forged'};
 const replies=await Promise.all([req('/api/queue/respond',response,staffCookie),req('/api/queue/respond',response,staffCookie)]);
 const results=await Promise.all(replies.map(r=>r.json()));
 assert.deepEqual(results.map(r=>r.duplicate).sort(),[false,true]);
 assert.equal((await req('/api/queue/respond',{...response,replyText:'다른 문구'},staffCookie)).status,409);
 const stored=await (await req('/api/reply-operations?station=frontdesk&view=history&mask=off',undefined,adminCookie)).json();
 assert.equal(stored.rows.filter(r=>r.reply?.text==='확인했습니다').length,1);
 const boardAfter=await (await req('/api/state',undefined,adminCookie)).json();
 assert.equal(boardAfter.state.deskCallStatuses.length,1);
 const reconnected=await login('staff43');
 assert.equal((await (await req('/api/queue/respond',response,reconnected)).json()).duplicate,true);
 assert.equal((await (await req('/api/push/history',{},staffCookie)).json()).rows[0].status,'completed');
 assert.equal((await req('/api/accounts',{action:'update',id:receiver.id,role:'viewer',permissions:['view']},adminCookie)).status,200);
 const downgraded=await login('staff43');
 assert.equal((await (await req('/api/push/history',{},downgraded)).json()).rows.length,0);
 assert.deepEqual(await (await req('/api/push/open',{link:token},downgraded)).json(),{status:'unavailable'});
});
test('Fix43 mobile reply mounts the shared controls and closing performs no send',async()=>{
 const source=await fs.readFile(path.join(root,'src/mobile-workflow.js'),'utf8');
 let options,closed=0,requests=0,html='';
 const ctx={currentUser:staff,sessionEpoch:1,modalKind:'mobile-quick-reply',workPrefs:{privacy:false},
  openModal:(title,body)=>{html=body;},esc:String,time:String,$:()=>({}),closeModal:()=>closed++,userCan:()=>true,toast(){},
  window:{PTCallReply:{header(){},mount(_node,args){options=args;}}},api:async()=>{requests++;}};
 vm.createContext(ctx);vm.runInContext(source,ctx);
 vm.runInContext("showMobileQuickReply('token',{sender:'가상',at:42,title:'호출',body:'본문',ref:{callId:'c'},canReply:true,phrases:['확인했습니다']},{kind:'call'})",ctx);
 assert.match(html,/mobileReplyCard/);assert.equal(options.canSend(),true);
 options.close();assert.equal(closed,1);assert.equal(requests,0);
 await options.send({replyText:'확인했습니다'});assert.equal(requests,1);
});
