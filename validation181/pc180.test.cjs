'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs/promises'),os=require('node:os'),path=require('node:path');
const base=process.env.REFOUM_RUNTIME||path.resolve(__dirname,'../app');
const {handle}=require(path.join(base,'server/pc180.cjs'));
const {createState}=require(path.join(base,'src/core.js'));
test('PC review: owner-only, versioned, fail closed, re-check at due time and cancel',async t=>{
 const dir=await fs.mkdtemp(path.join(os.tmpdir(),'flow-schedule-'));
 t.after(()=>fs.rm(dir,{recursive:true,force:true}));
 const state=createState(),store={dir,read:async()=>state},id='0af1'.repeat(6),user={role:'owner',id:'A'},RELEASE='1.9.181';
 const maintenance={active:false,status:()=>({dirtyClients:0})};
 const op=(what,opt={})=>handle({req:{method:what?'POST':'GET',headers:{'x-care-version':RELEASE}},secureLocal:true,user,store,RELEASE,maintenance,hasPermission:()=>true,
  authorize:async()=>user,limit:()=>{},error:(code,m)=>Object.assign(Error(m),{code}),json:(_,code,v)=>v,body:async()=>({id,op:what,actor:'A',...opt})});
 user.role='staff';await assert.rejects(op(),{code:403});await assert.rejects(op('plan'),{code:403});user.role='owner';
 await assert.rejects(op('status',{actor:'B'}),{code:409});
 await op('status',{dirty:false,sound:false});const due=Date.now()+60000;
 await assert.rejects(op('plan',{due}),{code:409});
 await op('status',{dirty:true,sound:true});
 await assert.rejects(op('plan',{due}),{code:409});
 await op('status',{dirty:false,sound:true});
 state.deskCallStatuses=[{status:'pending',at:Date.now()}];await assert.rejects(op('plan',{due}),{code:409});
 state.deskCallStatuses=[];await op('plan',{due});assert.equal((await op()).rows[0].due,due);
 await fs.writeFile(path.join(dir,'pc-schedule-v180.json'),JSON.stringify([{id,due:Date.now()-10}]));
 maintenance.active=true;assert.ok((await op('status',{dirty:false,sound:true})).hold);
 maintenance.active=false;assert.equal((await op('status',{dirty:false,sound:true})).hold,'');
 await op('cancel');assert.equal((await op()).rows[0].due,0);
});

test('native installer policy is opt-in, owner-only, version-aware and blocks patient activity',async t=>{
 const dir=await fs.mkdtemp(path.join(os.tmpdir(),'staff-auto-'));t.after(()=>fs.rm(dir,{recursive:true,force:true}));
 const state=createState(),store={dir,read:async()=>state},id='fc41'.repeat(6),user={role:'owner',id:'A'},RELEASE='1.9.181';
 let dirty=0; const maintenance={active:false,status:()=>({dirtyClients:dirty})};
 const op=(what,b={})=>handle({req:{method:what?'POST':'GET',headers:{'x-care-version':RELEASE}},secureLocal:true,user,store,RELEASE,maintenance,hasPermission:()=>true,authorize:async()=>user,limit:()=>{},error:(code,m)=>Object.assign(Error(m),{code}),json:(_,code,v)=>v,body:async()=>({id,op:what,actor:'A',...b})});
 const agent=()=>op('agent',{app:'1.9.180.0',station:'therapy',stage:'waiting'}),policy={enabled:true,hour:19,idle:10};
 assert.equal((await agent()).enabled,false);
 user.role='staff';await assert.rejects(op('policy',policy),{code:403});
 user.role='owner';await assert.rejects(op('policy',{...policy,idle:0}),{code:400});
 await op('policy',{...policy,url:'https://example.invalid/invalid'});assert.deepEqual((await op()).policy,policy);
 user.role='staff';assert.deepEqual(await agent(),{...policy,version:RELEASE,hold:''});
 dirty=1;assert.ok((await agent()).hold);dirty=0;
 state.deskCallStatuses=[{status:'pending',at:Date.now()}];assert.ok((await agent()).hold);state.deskCallStatuses=[];
 state.sessions.push({status:'paused'});assert.ok((await agent()).hold);state.sessions.pop();
 state.beds[0].visitId='test';assert.ok((await agent()).hold);state.beds[0].visitId=null;
 await assert.rejects(op('agent',{app:'1.9.181.0',stage:'unknown'}),{code:400});
 user.role='owner';assert.equal((await op()).agents[0].app,'1.9.180.0');
 await op('policy',{...policy,enabled:false});assert.equal((await agent()).enabled,false)
});
