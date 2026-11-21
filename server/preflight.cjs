'use strict';
// Read-only deployment inspection. Never starts a server or alters patient files.
const fs=require('node:fs/promises'),path=require('node:path'),crypto=require('node:crypto'),net=require('node:net');
const {constants}=require('node:fs');
async function exists(p){try{await fs.access(p);return true;}catch{return false;}}
async function inspect(root,env={},opts={}){
 const results=[];const add=(id,status,message)=>results.push({id,status,message});
 const pkg=JSON.parse(await fs.readFile(path.join(root,'package.json'),'utf8'));
 const [major,minor]=process.versions.node.split('.').map(Number);
 add('runtime',major>22||major===22&&minor>=16?'pass':'fail','Node.js '+process.versions.node+' (22.16 이상 필요)');
 const manifest=path.join(root,'APPLICATION_SHA256SUMS.txt');
 if(opts.integrity!==false&&await exists(manifest)){
  let count=0,bad=0;for(const line of (await fs.readFile(manifest,'utf8')).split(/\r?\n/).filter(Boolean)){
   const m=/^([a-f0-9]{64})\s+[* ]?(.+)$/.exec(line);if(!m){bad++;continue;}
   const p=path.resolve(root,m[2]);if(!p.startsWith(path.resolve(root)+path.sep)){bad++;continue;}
   try{const digest=crypto.createHash('sha256').update(await fs.readFile(p)).digest('hex');count++;if(digest!==m[1])bad++;}catch{bad++;}
  }
  add('package-integrity',bad?'fail':'pass',`${count}개 파일 비교 · 누락/변경 ${bad}개. 해시는 전자서명이나 보안 인증이 아닙니다.`);
 }else add('package-integrity','warn','배포 파일 해시를 확인하지 않았습니다.');
 const mode=env.APP_MODE||'local-secure',host=env.HOST||'127.0.0.1',port=Number(env.PORT||8787),dir=path.resolve(root,env.DATA_DIR||'data-secure');
 add('mode',mode==='local-secure'?'pass':mode==='cloud'?'warn':'fail',mode==='local-secure'?'로그인·암호화 로컬 서버':mode==='cloud'?'클라우드: 연결·권한·백업의 별도 인수 시험 필요':'인증 없는 데모는 실환자 운영에 사용하지 마세요.');
 add('port',Number.isInteger(port)&&port>=1&&port<=65535?'pass':'fail','서버 포트 설정: '+port);
 if(env.NODE_TLS_REJECT_UNAUTHORIZED==='0')add('tls-verification','fail','TLS 검증 비활성화 설정이 있습니다. 제거 후 실행하세요.');
 if(env.PT_DATA_KEY)add('key-in-environment','fail','외부 환경에 암호화 키가 설정되어 있습니다. 키를 설정 파일에 보관하지 마세요.');
 let origin;try{origin=new URL(env.PUBLIC_ORIGIN||'http://localhost:'+port);}catch{}
 const local=['localhost','127.0.0.1','::1','[::1]'];
 const external=!local.includes(host)||origin&&!local.includes(origin.hostname);
 if(!origin||!['http:','https:'].includes(origin.protocol)||origin.username||origin.password||origin.pathname!=='/'||origin.search||origin.hash)add('origin','fail','PUBLIC_ORIGIN은 경로·비밀번호·쿼리가 없는 http(s) 주소여야 합니다.');
 else add('origin',external&&origin.protocol!=='https:'?'fail':'pass',external?'외부 기기 접속 구성 · HTTPS와 인증서 신뢰 설정 필요':'이 PC에서만 접속하는 기본 주소');
 if(mode==='local-secure'){
  const dirPresent=await exists(dir),accounts=await exists(path.join(dir,'accounts.json')),data=await exists(path.join(dir,'board.enc'));
  add('data-directory',dirPresent?'pass':'warn',dirPresent?'기존 자료 폴더: '+dir:'새 자료 폴더 예정: '+dir+' · 이전 기록이 있다면 DATA_DIR을 확인하세요.');
  if(dirPresent){try{await fs.access(dir,constants.R_OK|constants.W_OK);add('directory-access','pass','자료 폴더 읽기·쓰기 접근권한 확인 (디스크 공간·실제 저장 시험은 별도)');}catch{add('directory-access','fail','자료 폴더 접근권한을 확인하세요.');}}
  const backupExists=await exists(path.join(dir,'backups'));
  if(!accounts&&(data||backupExists))add('vault','fail','기존 자료/스냅샷이 있으나 accounts.json이 없습니다. 새 계정 생성 금지: 원래 계정 파일을 복구하세요.');
  else if(!accounts)add('vault','warn','첫 실행에서 관리자 계정을 생성해야 합니다. 기본 계정은 없습니다.');
  else {try{const a=JSON.parse(await fs.readFile(path.join(dir,'accounts.json'),'utf8'));if(a.version!==1||!Array.isArray(a.users)||!a.users.some(u=>u.role==='owner')||!a.wrappedKey)throw Error();add('vault','pass','계정 파일 형식 확인 · 비밀번호와 복호화 검증은 실행 시 필요');}catch{add('vault','fail','계정 파일을 읽을 수 없거나 형식이 올바르지 않습니다. 원본을 보존하고 복구하세요.');}}
  if(data){try{const d=JSON.parse(await fs.readFile(path.join(dir,'board.enc'),'utf8'));if(d.format!=='PT-AES256-GCM-1')throw Error();add('encrypted-file','pass','암호화 파일 형식 확인 · 실제 복호화/복구 시험은 별도');}catch{add('encrypted-file','fail','암호화 데이터 파일 형식 오류. 원본을 덮어쓰지 마세요.');}}
  if(await exists(path.join(dir,'board.json')))add('plaintext','warn','자료 폴더에 비암호화 board.json이 있습니다. 자료 출처·보관 정책을 확인하세요.');
  if(backupExists){const n=(await fs.readdir(path.join(dir,'backups'))).filter(x=>x.endsWith('.enc')).length;add('snapshots',n?'pass':'warn',`암호화 내부 스냅샷 ${n}개 · 다른 디스크의 외부 백업은 별도`);}
  if(await exists(path.join(dir,'server.lock'))){const pid=Number(await fs.readFile(path.join(dir,'server.lock'),'utf8'));let alive=false;try{if(Number.isSafeInteger(pid)&&pid>0){process.kill(pid,0);alive=true;}}catch{}add('server-lock',alive?'warn':'warn',alive?'해당 PID의 프로세스가 실행 중입니다. 중복 서버를 시작하지 마세요.':'이전 잠금 파일 발견 · 서버 종료 상태를 확인하세요.');}
 }
 if(mode==='cloud')for(const k of ['SUPABASE_URL','SUPABASE_ANON_KEY','SUPABASE_SERVICE_ROLE_KEY','CLINIC_ID','PUBLIC_ORIGIN'])add('config-'+k,env[k]?'pass':'fail',k+(env[k]?' 설정됨 (값 비공개)':' 설정 필요'));
 if(mode!=='cloud'&&(external||env.TLS_CERT||env.TLS_KEY||origin?.protocol==='https:')){
  try{
   if(!env.TLS_CERT||!env.TLS_KEY)throw Error('HTTPS 인증서·개인키 경로가 모두 필요합니다.');
   const cert=new crypto.X509Certificate(await fs.readFile(path.resolve(root,env.TLS_CERT)));
   const privateKey=crypto.createPrivateKey(await fs.readFile(path.resolve(root,env.TLS_KEY)));
   const publicKey=crypto.createPublicKey(privateKey).export({type:'spki',format:'der'});
   if(!publicKey.equals(cert.publicKey.export({type:'spki',format:'der'})))throw Error('인증서와 개인키가 일치하지 않습니다.');
   if(Date.parse(cert.validFrom)>Date.now()||Date.parse(cert.validTo)<Date.now())throw Error('인증서 유효기간을 확인하세요.');
   const h=origin.hostname.replace(/^\[|\]$/g,'');if(!(net.isIP(h)?cert.checkIP(h):cert.checkHost(h)))throw Error('인증서와 PUBLIC_ORIGIN의 호스트가 일치하지 않습니다.');
   const days=Math.floor((Date.parse(cert.validTo)-Date.now())/86400000);
   add('certificate',days<30?'warn':'pass',`인증서 호스트·키 일치 · 만료까지 ${days}일. 다른 기기의 인증서 신뢰 여부는 별도 확인.`);
  }catch(e){add('certificate','fail',e.code?'인증서/개인키 파일을 읽을 수 없습니다. 경로와 권한을 확인하세요.':e.message);}
 }
 if(env.EXTERNAL_BACKUP_DIR){try{const target=path.resolve(env.EXTERNAL_BACKUP_DIR);await fs.access(target,constants.R_OK|constants.W_OK);add('external-backup','pass','외부 백업 경로 접근 가능 · 실제 백업/복구 검증은 실행 후 확인');}catch{add('external-backup','warn','외부 백업 폴더에 접근하지 못합니다. 장치 연결/경로/권한을 확인하세요.');}}else add('external-backup','warn','외부 자동 백업이 미설정입니다. SETUP에서 지정하거나 수동 백업하세요.');
 add('onsite','warn','스피커·절전·방화벽·다른 PC·휴대폰 수신·기관 승인 여부는 이 도구로 확인할 수 없습니다.');
 return {app:'PT-CARE-BOARD-PREFLIGHT',version:pkg.version,checkedAt:new Date().toISOString(),passed:results.filter(x=>x.status==='pass').length,failed:results.filter(x=>x.status==='fail').length,warnings:results.filter(x=>x.status==='warn').length,checks:results};
}
module.exports={inspect};
