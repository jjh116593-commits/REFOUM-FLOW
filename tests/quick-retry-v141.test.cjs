'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
test('response loss retries the original unresolved payload and request id without a second lookup',async()=>{
 const source=fs.readFileSync('public/fix67/quick.js','utf8');const fn=source.slice(source.indexOf('  async function send(row, exact)'),source.indexOf("  const dialog =",source.indexOf('  async function send(row, exact)')));
 let lookups=0,calls=[];const field={value:'새환자',dispatchEvent(){}};
 const scope={field,settings:{source:'frontdesk',target:'therapy'},api:{presets:()=>({primary:{template:'{name}님 대기 중입니다.'}}),match:async()=>{lookups++;return []},quickCall:async(...args)=>{calls.push(structuredClone(args));if(calls.length===1)throw Error('timeout');return {ok:true,delivered:true}}},drawCallState(){},message(){},refresh(){},nonce:()=> 'original-request',Event:class{},JSON,Error};
 vm.createContext(scope);vm.runInContext('let callBusy=false,pendingCall=null;'+fn+';globalThis.run=send;',scope);
 await scope.run(null);assert.equal(field.value,'새환자');await scope.run(null);
 assert.equal(lookups,1);assert.equal(calls.length,2);assert.deepEqual(calls[0],calls[1]);assert.equal(calls[1][0].unresolved,true);assert.equal(field.value,'');
});
