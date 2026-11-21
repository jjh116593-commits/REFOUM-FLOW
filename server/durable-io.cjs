'use strict';
// Atomic replacement. A file is fully flushed before rename; POSIX directory
// flush is best-effort because it is not supported on every filesystem/OS.
const fs=require('node:fs/promises'),path=require('node:path'),crypto=require('node:crypto');
async function atomicWrite(file,bytes){
 const temp=file+'.'+process.pid+'.'+crypto.randomBytes(6).toString('hex')+'.tmp';
 let h;
 try{
  h=await fs.open(temp,'wx',0o600);await h.writeFile(bytes);await h.sync();await h.close();h=null;
  await fs.rename(temp,file);
  if(process.platform!=='win32'){
   let directory;
   try{directory=await fs.open(path.dirname(file),'r');await directory.sync();}
   catch(e){if(!['EINVAL','ENOTSUP','EISDIR','EPERM','EACCES'].includes(e.code))throw e;}
   finally{await directory?.close();}
  }
 }finally{await h?.close().catch(()=>{});await fs.unlink(temp).catch(()=>{});}
}
async function assertServerStopped(dir){
 try{
  const text=await fs.readFile(path.join(dir,'server.lock'),'utf8'),pid=Number(text);
  if(!Number.isSafeInteger(pid)||pid<=0)throw Error('서버 잠금 파일 형식을 확인하세요. 자료를 변경하지 않았습니다.');
  try{process.kill(pid,0);throw Error('먼저 서버를 종료하세요. 실행 중에는 계정·복구 설정을 바꾸지 않습니다.');}
  catch(e){if(e.code!=='ESRCH')throw e;}
 }catch(e){if(e.code!=='ENOENT')throw e;}
}
module.exports={atomicWrite,assertServerStopped};
