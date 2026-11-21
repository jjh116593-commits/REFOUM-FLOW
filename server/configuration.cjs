'use strict';
const fs=require('node:fs/promises'),path=require('node:path'),crypto=require('node:crypto'),net=require('node:net');
const {atomicWrite,assertServerStopped}=require('./durable-io.cjs'),{parseEnv}=require('node:util');
async function validateConnection(root,env){
 const host=env.HOST||'127.0.0.1',port=Number(env.PORT||8787),local=['localhost','127.0.0.1','::1','[::1]'];
 if(!Number.isInteger(port)||port<1||port>65535)throw Error('포트는 1~65535 정수여야 합니다.');
 if(env.NODE_TLS_REJECT_UNAUTHORIZED==='0')throw Error('TLS 검증을 끄는 설정은 허용하지 않습니다.');
 let u;try{u=new URL(env.PUBLIC_ORIGIN||'http://localhost:'+port);}catch{throw Error('접속 주소 형식이 올바르지 않습니다.');}
 if(!['http:','https:'].includes(u.protocol)||u.username||u.password||u.search||u.hash||u.pathname!=='/')throw Error('접속 주소에는 경로·계정·쿼리를 넣을 수 없습니다.');
 const external=!local.includes(host)||!local.includes(u.hostname);
 if((env.APP_MODE||'local-secure')==='local-secure'){
  if(external&&(u.protocol!=='https:'||!env.TLS_CERT||!env.TLS_KEY))throw Error('외부 PC 연결에는 HTTPS 인증서와 개인키가 필요합니다.');
  if(u.protocol==='http:'&&(env.TLS_CERT||env.TLS_KEY))throw Error('인증서를 지정했다면 접속 주소도 https여야 합니다.');
  if(Number(u.port||(u.protocol==='https:'?443:80))!==port)throw Error('접속 주소의 포트와 서버 포트가 다릅니다.');
  if(u.protocol==='https:'){
   if(!env.TLS_CERT||!env.TLS_KEY)throw Error('인증서와 개인키 파일을 모두 지정하세요.');
   const cert=new crypto.X509Certificate(await fs.readFile(path.resolve(root,env.TLS_CERT)));
   const key=crypto.createPrivateKey(await fs.readFile(path.resolve(root,env.TLS_KEY)));
   if(!cert.publicKey.export({format:'der',type:'spki'}).equals(crypto.createPublicKey(key).export({format:'der',type:'spki'})))throw Error('인증서와 개인키가 일치하지 않습니다.');
   if(Date.parse(cert.validFrom)>Date.now()||Date.parse(cert.validTo)<=Date.now())throw Error('인증서가 만료됐거나 아직 유효하지 않습니다.');
   const h=u.hostname.replace(/^\[|\]$/g,'');if(!(net.isIP(h)?cert.checkIP(h):cert.checkHost(h)))throw Error('접속 주소와 인증서 호스트가 일치하지 않습니다.');
  }
 }
 return {origin:u.origin,external,port};
}
function envValue(value){const s=String(value);if(/[\r\n\0]/.test(s))throw Error('설정값에 줄바꿈은 허용하지 않습니다.');if(!s.includes("'"))return "'"+s+"'";if(!s.includes('"'))return '"'+s+'"';throw Error('설정값에 따옴표 두 종류를 함께 사용할 수 없습니다.');}
async function saveConfiguration(root,env){
 await validateConnection(root,env);const dir=path.resolve(root,env.DATA_DIR||'data-secure');await assertServerStopped(dir);
 const file=path.join(root,'.env');let old='';try{old=await fs.readFile(file,'utf8');}catch(e){if(e.code!=='ENOENT')throw e;}
 const previous=old?parseEnv(old):{};await assertServerStopped(path.resolve(root,previous.DATA_DIR||'data-secure'));
 // Never silently convert a cloud installation to a different storage mode.
 if(previous.APP_MODE==='cloud')throw Error('기존 클라우드 설정은 이 로컬 설치 도우미로 교체하지 않습니다.');
 const lines=['# CARE BOARD 1.1 · local secure configuration; no passwords or data keys'];
 for(const key of ['APP_MODE','HOST','PORT','PUBLIC_ORIGIN','DATA_DIR','TLS_CERT','TLS_KEY','EXTERNAL_BACKUP_DIR'])if(env[key])lines.push(key+'='+envValue(env[key]));
 if(old)await atomicWrite(file+'.before-setup-'+Date.now(),old);
 await atomicWrite(file,lines.join('\n')+'\n');return file;
}
module.exports={validateConnection,envValue,saveConfiguration};
