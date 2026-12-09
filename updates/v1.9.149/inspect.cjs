'use strict';
// Starts only an existing encrypted Flow store. Never calls createVault or seeds a board.
const fs=require('node:fs'),fsp=fs.promises,path=require('node:path'),crypto=require('node:crypto'),http=require('node:http'),https=require('node:https'),os=require('node:os'),dns=require('node:dns/promises'),net=require('node:net'),tls=require('node:tls'),{parseEnv}=require('node:util');
const digest=value=>crypto.createHash('sha256').update(value).digest('hex');
const alive=pid=>{try{process.kill(pid,0);return true;}catch(e){if(e.code==='ESRCH')return false;return true;}};
async function existingFile(file){const stat=await fsp.stat(file);if(!stat.isFile())throw Error('기존 서버 파일이 아닙니다: '+path.basename(file));return fsp.realpath(file);}
async function localOrigin(url){const addresses=new Set(['127.0.0.1','::1']);const host=url.hostname.replace(/^\[|\]$/g,'');const resolved=net.isIP(host)?[{address:host}]:await dns.lookup(host,{all:true});if(resolved.every(x=>addresses.has(x.address)))return;try{for(const entries of Object.values(os.networkInterfaces()))for(const item of entries||[])addresses.add(item.address);}catch{throw Error('이 PC의 네트워크 주소를 확인하지 못했습니다. 기존 서버 주소를 확인하세요.');}if(!resolved.every(x=>addresses.has(x.address)))throw Error('이 PC의 기존 서버 주소가 아닙니다. 직원 PC는 앱 전용 실행을 사용하세요.');}
// Trust only the certificate already configured for this existing server.
// Partial-chain support handles CA-issued leaf PEM files without disabling TLS validation.
function requestOptions(info,timeout){
 const options={timeout,rejectUnauthorized:true};
 if(info.certFile){
  const pem=fs.readFileSync(info.certFile),configured=new crypto.X509Certificate(pem);
  options.ca=pem;options.allowPartialTrustChain=true;
  options.checkServerIdentity=(host,peer)=>{
   const hostnameError=tls.checkServerIdentity(host,peer);if(hostnameError)return hostnameError;
   if(!peer.raw||!peer.raw.equals(configured.raw)){const error=Error('기존 서버 인증서와 응답 인증서가 다릅니다.');error.code='REFOUM_CERT_MISMATCH';return error;}
  };
 }
 return options;
}
function probeDetailed(info){return new Promise(resolve=>{
 let done=false;const end=v=>{if(!done){done=true;resolve(v);}};
 const url=new URL('/api/config',info.origin),transport=url.protocol==='https:'?https:http;
 let options;try{options=requestOptions(info,1200);}catch{end({ok:false,reason:'인증서 파일 확인 실패'});return;}
 const req=transport.get(url,options,res=>{let text='';res.on('data',chunk=>{text+=chunk;if(text.length>65536){req.destroy();end({ok:false,reason:'서버 확인 응답 크기 초과'});}});res.on('end',()=>{try{const c=JSON.parse(text);end({ok:res.statusCode===200&&c.mode==='local-secure'&&c.version===info.version,reason:res.statusCode!==200?'HTTP '+res.statusCode:c.mode!=='local-secure'?'기존 암호화 서버 모드 불일치':c.version!==info.version?'서버 버전 불일치':''});}catch{end({ok:false,reason:'서버 확인 응답 형식 오류'});}});});
 req.on('error',error=>end({ok:false,reason:/^[A-Z0-9_]+$/.test(error.code||'')?error.code:'연결 실패'}));req.on('timeout',()=>{end({ok:false,reason:'연결 응답 시간 초과'});req.destroy();});
});}
async function probe(info){return (await probeDetailed(info)).ok;}
async function inspect(folder){
 const [major,minor]=process.versions.node.split('.').map(Number);if(major<22||major===22&&minor<16)throw Error('기존 서버에 필요한 Node.js 22.16 이상으로 실행하세요.');
 const root=await fsp.realpath(folder),envFile=await existingFile(path.join(root,'.env')),pkg=JSON.parse(await fsp.readFile(await existingFile(path.join(root,'package.json')),'utf8'));
 if(pkg.name!=='physio-board'||!['1.9.132','1.9.133','1.9.134','1.9.135','1.9.136','1.9.137','1.9.138','1.9.139','1.9.140','1.9.141','1.9.142','1.9.144','1.9.145','1.9.146','1.9.148','1.9.149'].includes(pkg.version))throw Error('기존 FLOW v1.9.132~v1.9.149 서버 폴더를 선택하세요.');
 await existingFile(path.join(root,'server/server.cjs'));await existingFile(path.join(root,'server/local-auth.cjs'));
 const env=parseEnv(await fsp.readFile(envFile,'utf8'));if((env.APP_MODE||'local-secure')!=='local-secure'||env.PT_DATA_KEY||process.env.NODE_TLS_REJECT_UNAUTHORIZED==='0')throw Error('기존 local-secure 서버 설정을 확인하세요. 인증·암호화를 끄지 않고 중단했습니다.');
 const dataDir=await fsp.realpath(path.resolve(root,env.DATA_DIR||'data-secure')),accountsFile=await existingFile(path.resolve(root,env.LOCAL_AUTH_FILE||path.join(dataDir,'accounts.json'))),boardFile=await existingFile(path.join(dataDir,'board.enc'));
 const accounts=JSON.parse(await fsp.readFile(accountsFile,'utf8'));if(accounts.version!==1||!accounts.wrappedKey||!accounts.wrapSalt||!Array.isArray(accounts.users)||!accounts.users.some(x=>x.role==='owner'))throw Error('기존 관리자 계정 저장소가 없습니다. 새 계정을 만들지 않고 중단했습니다.');
 const board=JSON.parse(await fsp.readFile(boardFile,'utf8'));if(board.format!=='PT-AES256-GCM-1')throw Error('기존 암호화 환자 자료 형식이 아닙니다. 자료를 변경하지 않았습니다.');
 const port=Number(env.PORT||8787),origin=env.PUBLIC_ORIGIN||'http://localhost:'+port;const url=new URL(origin);if(!Number.isInteger(port)||port<1||port>65535||!['http:','https:'].includes(url.protocol)||url.username||url.password||url.pathname!=='/'||url.search||url.hash)throw Error('기존 서버 주소·포트 설정을 확인하세요.');
 await localOrigin(url);await require(path.join(root,'server/configuration.cjs')).validateConnection(root,{...env,APP_MODE:'local-secure'});
 const info={folder:root,dataDir,accountsFile,boardFile,version:pkg.version,origin:url.origin,host:env.HOST||'127.0.0.1',port,vaultId:digest(JSON.stringify([accounts.wrapSalt,accounts.wrappedKey])),certFile:env.TLS_CERT?path.resolve(root,env.TLS_CERT):null};
 info.running=await probe(info);let pid=0;try{pid=Number(await fsp.readFile(path.join(dataDir,'server.lock'),'utf8'));}catch(e){if(e.code!=='ENOENT')throw e;}info.serverPid=Number.isSafeInteger(pid)&&pid>0&&alive(pid)?pid:0;
 if(info.running&&!info.serverPid)throw Error('서버 응답은 있지만 선택한 자료 폴더의 실행 잠금을 확인할 수 없습니다. 실제 사용 중인 서버 폴더를 선택하세요.');
 return info;
}
module.exports={inspect,probeDetailed,requestOptions};
