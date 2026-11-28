'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const {pathToFileURL}=require('node:url'),path=require('node:path');
const client=()=>import(pathToFileURL(path.resolve(__dirname,'../public/fix67/transport.js')));
async function harness(config,run){
 const original=Object.fromEntries(['window','localStorage','fetch'].map(k=>[k,Object.getOwnPropertyDescriptor(globalThis,k)]));
 const requests=[],events=[];
 globalThis.window={dispatchEvent:e=>events.push(e.type)};
 globalThis.localStorage={getItem:()=>null};
 globalThis.fetch=async(url,options={})=>{
  requests.push({url,options});
  return {ok:true,status:200,json:async()=>url==='/api/config'?config:url==='/api/me'?{id:'synthetic-staff',role:'owner'}:{ok:true}};
 };
 try{return await run((await client()).connect(),requests,events);}
 finally{for(const [key,descriptor] of Object.entries(original))if(descriptor)Object.defineProperty(globalThis,key,descriptor);else delete globalThis[key];}
}
test('known installed 132-135 servers initialize without the obsolete 132-only rejection',async()=>{
 for(const version of ['1.9.132','1.9.133','1.9.134','1.9.135'])await harness({version,mode:'local-secure'},async(api,requests)=>{
  assert.equal((await api.init()).id,'synthetic-staff');
  assert.deepEqual(requests.map(x=>x.url),['/api/config','/api/me']);
  await api.quickAction({op:'clean'});assert.equal(requests.at(-1).options.headers['X-Care-Version'],version);
 });
});
test('protocol 1 decouples the product release from quick-work compatibility and preserves actual request version',async()=>{
 for(const version of ['1.9.136','1.9.137','1.9.138','2.0.0'])for(const mode of ['local-secure','cloud'])await harness({version,mode,fix67QuickProtocol:1},async(api,requests)=>{
  assert.equal((await api.init()).id,'synthetic-staff');await api.match('SYNTHETIC');
  assert.equal(requests.at(-1).options.headers['X-Care-Version'],version);
  assert.equal(requests.at(-1).options.credentials,'same-origin');
 });
});
test('unknown legacy versions, malformed versions and incompatible protocols fail before identity or mutation requests',async()=>{
 for(const config of [
  {version:'1.9.136'}, {version:'1.9.131'}, {version:'invalid',fix67QuickProtocol:1},
  {version:'1.9.135',fix67QuickProtocol:2}, {version:'1.9.136',fix67QuickProtocol:'1'},
  {version:'1.9.136',fix67QuickProtocol:null},
 ])await harness({...config,mode:'local-secure'},async(api,requests)=>{
  await assert.rejects(api.init(),/API 호환성/);assert.deepEqual(requests.map(x=>x.url),['/api/config']);
 });
});
test('shared demo stays blocked and failed authentication does not become an authenticated quick-work session',async()=>{
 await harness({version:'1.9.136',mode:'shared-demo',fix67QuickProtocol:1},async(api,requests)=>{
  await assert.rejects(api.init(),/교육용/);assert.equal(requests.length,1);
 });
 await harness({version:'1.9.136',mode:'local-secure',fix67QuickProtocol:1},async(api,requests,events)=>{
  const fake=globalThis.fetch;globalThis.fetch=async(url,options)=>url==='/api/me'?{ok:false,status:401,json:async()=>({error:'직원 로그인이 필요합니다.'})}:fake(url,options);
  await assert.rejects(api.init(),/로그인/);assert.deepEqual(events,['fix67-auth-required']);
  assert(!requests.some(x=>x.options.method==='POST'));
 });
});
