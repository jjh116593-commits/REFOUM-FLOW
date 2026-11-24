'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs'),path=require('node:path'),{webcrypto}=require('node:crypto');
const C=require('../src/core.js');
function harness(){let output;const state=C.createState();state.settings.clinicName='암호화 백업 시험';
const ctx=vm.createContext({sessionEpoch:0,crypto:webcrypto,Uint8Array,TextEncoder,TextDecoder,Blob,JSON,Date,C,state,btoa:s=>Buffer.from(s,'binary').toString('base64'),atob:s=>Buffer.from(s,'base64').toString('binary'),download:(blob,name)=>{output={blob,name};},closeModal:()=>{},toast:()=>{},document:{addEventListener:()=>{}}});
vm.runInContext(fs.readFileSync(path.join(__dirname,'../src/features.js'),'utf8')+';globalThis.testAPI={encryptedBackup,backupKey};',ctx);
return {ctx,state,async make(p='Synthetic-Backup-Password2026!'){await ctx.testAPI.encryptedBackup(p);return JSON.parse(await output.blob.text());}};
}
async function decrypt(h,e,p){const key=await h.ctx.testAPI.backupKey(p,new Uint8Array(Buffer.from(e.salt,'base64')));return JSON.parse(new TextDecoder().decode(await webcrypto.subtle.decrypt({name:'AES-GCM',iv:Buffer.from(e.iv,'base64')},key,Buffer.from(e.data,'base64'))));}
test('actual client encrypted-backup functions roundtrip a validated full board',async()=>{const h=harness(),p='Synthetic-Backup-Password2026!',e=await h.make(p);assert.equal(e.app,'PT-CARE-BOARD-ENCRYPTED');assert.ok(!JSON.stringify(e).includes('암호화 백업 시험'));const d=await decrypt(h,e,p);assert.equal(d.app,'PT-CARE-BOARD');C.validate(d.state);assert.deepEqual(d.state,h.state);});
test('client backup generates fresh salt/IV and cannot decrypt with wrong password',async()=>{const h=harness(),a=await h.make(),b=await h.make();assert.notEqual(a.salt,b.salt);assert.notEqual(a.iv,b.iv);assert.notEqual(a.data,b.data);await assert.rejects(()=>decrypt(h,a,'Wrong-Password'));});
test('client encrypted backup rejects a changed authentication tag',async()=>{const h=harness(),e=await h.make(),d=Buffer.from(e.data,'base64');d[d.length-1]^=255;e.data=d.toString('base64');await assert.rejects(()=>decrypt(h,e,'Synthetic-Backup-Password2026!'));});

test('in-flight encrypted export is cancelled after session invalidation',async()=>{const h=harness();const pending=h.make();h.ctx.sessionEpoch++;await assert.rejects(pending,/로그인 상태/);});
