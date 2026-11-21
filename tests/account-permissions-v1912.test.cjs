'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs/promises'),os=require('node:os'),path=require('node:path');
const A=require('../server/local-auth.cjs'),P=require('../server/permissions.cjs');
const password='reFOUM_TEST_ONLY_1';
test('permission profiles default to least privilege and owner is immutable',()=>{
 assert.deepEqual(P.normalize('viewer'),['view']);assert.deepEqual(P.normalize('caller'),['view','call']);
 assert.ok(!P.has({role:'viewer'},'edit'));assert.ok(!P.has({role:'viewer'},'call'));assert.ok(P.has({role:'caller'},'call'));assert.ok(!P.has({role:'caller'},'edit'));
 assert.deepEqual(P.normalize('staff',['view','message']),['view','message']);
 assert.throws(()=>P.normalize('viewer',['admin']));
 assert.deepEqual(P.normalize('owner',[]),P.ALL);
});
test('online account creation persists hashed secrets, custom scope, disables sessions on update',async()=>{
 const folder=await fs.mkdtemp(path.join(os.tmpdir(),'refoum-account-v1912-'));
 try{
  await A.createVault(folder,'admin',password);
  const a=new A.LocalAuth(path.join(folder,'accounts.json'));await a.init();
  assert.ok(await a.loginAsync('admin',password));
  const session=a.login('admin',password).access_token;
  await a.manageAccount({action:'create',username:'frontdesk1',password:'reFOUM_TEST_ONLY_2',role:'caller',permissions:['view','call']});
  assert.equal(a.get(session),null);
  const user=a.listAccounts().find(x=>x.username==='frontdesk1');assert.ok(user);assert.equal(user.role,'caller');assert.deepEqual(user.permissions,['view','call']);
  const raw=await fs.readFile(path.join(folder,'accounts.json'),'utf8');assert.ok(!raw.includes('staff_custom_secret_2026'));assert.ok(!raw.includes(password));
  const newer=new A.LocalAuth(path.join(folder,'accounts.json'));await newer.init();const tok=(await newer.loginAsync('frontdesk1','staff_custom_secret_2026')).access_token;
  assert.ok(newer.get(tok));await newer.manageAccount({action:'update',id:user.id,role:'viewer',permissions:['view'],active:false});
  assert.equal(newer.get(tok),null);assert.equal(await newer.loginAsync('frontdesk1','staff_custom_secret_2026'),null);
  assert.rejects(newer.manageAccount({action:'create',username:'admin',password:'reFOUM_TEST_ONLY_3',role:'staff'}));
  assert.rejects(newer.manageAccount({action:'create',username:'bad-name',password:'reFOUM_TEST_ONLY_4',role:'owner'}));
 }finally{await fs.rm(folder,{recursive:true,force:true});}
});
