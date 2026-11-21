'use strict';
// Decrypt an exported backup in memory, rehearse encrypted disk round-trip in a
// fresh OS temporary folder, and delete it. Never opens the live data directory.
const fs=require('node:fs/promises'),os=require('node:os'),path=require('node:path'),crypto=require('node:crypto');
const C=require('../src/core.js'),{Store}=require('./store.cjs');
function decode64(s,min,max){if(typeof s!=='string'||!s||!/^[A-Za-z0-9+/]+={0,2}$/.test(s))throw Error('암호화 백업 형식 오류');const b=Buffer.from(s,'base64');if(b.length<min||b.length>max)throw Error('암호화 백업 크기 오류');return b;}
async function unpack(raw,password){
 let x;try{x=typeof raw==='string'?JSON.parse(raw):raw;}catch{throw Error('백업 JSON 형식 오류');}
 if(x?.app==='PT-CARE-BOARD-ENCRYPTED'){
  if(x.version!==1||x.kdf!=='PBKDF2-SHA256'||x.iterations!==250000)throw Error('지원하지 않는 암호화 백업 형식');
  if(typeof password!=='string'||password.length<12||password.length>256)throw Error('백업 비밀번호를 확인하세요.');
  try{const salt=decode64(x.salt,16,16),iv=decode64(x.iv,12,12),data=decode64(x.data,16,40*1024*1024),key=await new Promise((resolve,reject)=>crypto.pbkdf2(password,salt,250000,32,'sha256',(e,k)=>e?reject(e):resolve(k)));
   const d=crypto.createDecipheriv('aes-256-gcm',key,iv);d.setAuthTag(data.subarray(-16));x=JSON.parse(Buffer.concat([d.update(data.subarray(0,-16)),d.final()]).toString('utf8'));key.fill(0);
  }catch{throw Error('비밀번호가 다르거나 백업이 손상되었습니다. 현재 데이터는 변경하지 않았습니다.');}
 }
 if(x?.app!=='PT-CARE-BOARD')throw Error('이 앱에서 내보낸 전체 JSON 백업을 선택하세요. Excel이나 내부 .enc 파일은 대상이 아닙니다.');
 C.validate(x.state);return C.copy(x.state);
}
async function verifyExport(file,password){
 const info=await fs.stat(file);if(!info.isFile()||info.size>40*1024*1024)throw Error('40MB 이하의 전체 백업 파일을 선택하세요.');
 const bytes=await fs.readFile(file),sourceHash=crypto.createHash('sha256').update(bytes).digest('hex');const state=await unpack(bytes.toString('utf8'),password);
 const tmp=await fs.mkdtemp(path.join(os.tmpdir(),'pt-backup-rehearsal-'));let store,second;
 try{
  const env={APP_MODE:'local-secure',DATA_DIR:tmp,PT_DATA_KEY:crypto.randomBytes(32).toString('base64')};
  store=new Store(env);await store.init();const before=await store.read(),next=C.copy(state);next.revision=before.revision+1;next.updatedAt=Date.now();
  await store.restore(next,before,'backup-rehearsal');await store.close();store=null;
  second=new Store(env);await second.init();const restored=await second.read();C.validate(restored);
  if(JSON.stringify(restored)!==JSON.stringify(next))throw Error('임시 저장 후 다시 읽은 값이 일치하지 않습니다.');
  const afterHash=crypto.createHash('sha256').update(await fs.readFile(file)).digest('hex');if(afterHash!==sourceHash)throw Error('검사 중 원본 백업 파일이 외부에서 변경되었습니다.');
  return {app:'PT-CARE-BOARD-BACKUP-CHECK',version:'1.7.1',checkedAt:new Date().toISOString(),passed:true,encrypted:JSON.parse(bytes).app==='PT-CARE-BOARD-ENCRYPTED',sourceSha256:sourceHash,sourceUnchanged:true,temporaryRestoreReadback:true,counts:{patients:state.patients.length,visits:state.visits.length,treatments:state.sessions.length},pendingTimers:state.sessions.filter(x=>['running','paused'].includes(x.status)).length,notice:'임시 폴더 암호화 저장·재열기 시험입니다. 운영 데이터 복원·교체나 환자/장비 확인이 아닙니다.'};
 }finally{if(store)await store.close();if(second)await second.close();await fs.rm(tmp,{recursive:true,force:true});}
}
module.exports={unpack,verifyExport};
