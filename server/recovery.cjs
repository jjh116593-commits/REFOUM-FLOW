'use strict';
const fs=require('node:fs/promises'),path=require('node:path');
const {unseal,seal}=require('./local-auth.cjs'),C=require('../src/core.js');
async function recoverSnapshot(dir,filename,key){
 // Only select named internal snapshots. Do not accept traversal or arbitrary paths.
 if(filename!==path.basename(filename)||!filename.endsWith('.enc'))throw Error('backups 폴더 안의 .enc 파일명만 선택하세요.');
 try {const pid=Number(await fs.readFile(path.join(dir,'server.lock'),'utf8'));let live=true;try{process.kill(pid,0);}catch(e){if(e.code==='ESRCH')live=false;}if(live)throw Error('서버가 실행 중입니다. Ctrl+C로 서버를 먼저 종료하세요.');}catch(e){if(e.code!=='ENOENT')throw e;}
 const restored=unseal(JSON.parse(await fs.readFile(path.join(dir,'backups',filename),'utf8')),key);C.validate(restored);
 let currentRaw=null,current=null;const main=path.join(dir,'board.enc');try{currentRaw=await fs.readFile(main,'utf8');try{current=unseal(JSON.parse(currentRaw),key);}catch{}}catch(e){if(e.code!=='ENOENT')throw e;}
 const at=Date.now();restored.revision=Math.max(restored.revision,current?.revision||0)+1;restored.updatedAt=at;restored.audit=Array.isArray(restored.audit)?restored.audit:[];restored.audit.push({at,actor:'offline-owner',action:'RECOVERY',filename});C.validate(restored);
 if(currentRaw!==null)await fs.writeFile(path.join(dir,'backups','before-recovery-'+at+'.enc'),currentRaw,{mode:0o600,flag:'wx'});
 const tmp=main+'.recovery.tmp',h=await fs.open(tmp,'wx',0o600);try{await h.writeFile(JSON.stringify(seal(restored,key)));await h.sync();}finally{await h.close();}
 await fs.rename(tmp,main);return {revision:restored.revision,patients:restored.patients.length,sessions:restored.sessions.length};
}
module.exports={recoverSnapshot};
