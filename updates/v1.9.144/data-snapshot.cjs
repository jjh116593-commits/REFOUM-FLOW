'use strict';
const fs=require('node:fs'),path=require('node:path'),{createHash}=require('node:crypto');
function digest(file){const h=createHash('sha256'),fd=fs.openSync(file,'r'),buf=Buffer.alloc(1024*1024);try{let n;while((n=fs.readSync(fd,buf,0,buf.length,null))>0)h.update(buf.subarray(0,n));return h.digest('hex');}finally{fs.closeSync(fd);}}
function list(root,relative=''){const out=[];for(const entry of fs.readdirSync(path.join(root,relative),{withFileTypes:true})){const name=path.join(relative,entry.name);if(relative===''&&/^server\.lock(?:$|\.)/.test(entry.name))continue;const stat=fs.lstatSync(path.join(root,name));if(stat.isSymbolicLink())throw Error('자료 백업에 연결 경로가 있어 중단했습니다.');if(stat.isDirectory())out.push(...list(root,name));else if(stat.isFile())out.push(name);else throw Error('자료 백업에 일반 파일이 아닌 항목이 있습니다.');}return out.sort();}
function snapshot(root,dataDir,destination){
 const rel=path.relative(dataDir,destination);if(!rel.startsWith('..'+path.sep)&&rel!=='..'&&!path.isAbsolute(rel))throw Error('백업 폴더가 자료 폴더 안에 있어 중단했습니다.');
 fs.mkdirSync(destination,{recursive:true,mode:0o700});const rows=[],names=list(dataDir);
 for(const name of names){const src=path.join(dataDir,name),dest=path.join(destination,'operating-data',name);fs.mkdirSync(path.dirname(dest),{recursive:true,mode:0o700});const before=digest(src);fs.copyFileSync(src,dest,fs.constants.COPYFILE_EXCL);fs.chmodSync(dest,0o600);if(digest(dest)!==before||digest(src)!==before)throw Error('자료 백업 검증 중 내용이 변경됐습니다.');rows.push({path:name.replaceAll('\\','/'),sha256:before,size:fs.statSync(dest).size});}
 if(JSON.stringify(list(dataDir))!==JSON.stringify(names))throw Error('자료 백업 중 파일 목록이 바뀌었습니다.');
 const config=path.join(root,'.env'),configStat=fs.lstatSync(config);if(!configStat.isFile()||configStat.isSymbolicLink())throw Error('기존 설정 백업 경로를 확인하세요.');const target=path.join(destination,'server.env');fs.copyFileSync(config,target,fs.constants.COPYFILE_EXCL);fs.chmodSync(target,0o600);const configHash=digest(config);if(digest(target)!==configHash)throw Error('기존 설정 백업 검증 실패');
 const report={schema:1,dataFiles:rows,configSha256:configHash,restorePolicy:'Code rollback never restores this snapshot over newer operating data. Offline recovery requires a separate verified procedure.'};fs.writeFileSync(path.join(destination,'snapshot.json'),JSON.stringify(report,null,2),{flag:'wx',mode:0o600});return{files:rows.length,verified:true};
}
module.exports={snapshot};
