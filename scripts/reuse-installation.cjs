'use strict';
/* Same-machine upgrade: copy configuration only. Never copy patient records or private keys. */
const fs=require('node:fs/promises'),path=require('node:path'),{parseEnv}=require('node:util');
const {validateConnection,envValue}=require('../server/configuration.cjs');
const {assertServerStopped}=require('../server/durable-io.cjs');
const {ask}=require('./prompts.cjs');
async function preview(source,destination){
 const old=await fs.realpath(source),target=await fs.realpath(destination);
 if(old===target)throw Error('새 프로그램 폴더에서 실행하고 이전 설치 폴더를 선택하세요.');
 try{await fs.access(path.join(target,'.env'));throw Error('새 폴더에 이미 설정이 있습니다. 자동으로 덮어쓰지 않습니다.');}catch(e){if(e.code!=='ENOENT')throw e;}
 const original=await fs.readFile(path.join(old,'.env'),'utf8'),env=parseEnv(original);
 if(env.APP_MODE!=='local-secure')throw Error('병원 내부 로그인 서버(local-secure) 설정만 옮깁니다. 클라우드·데모 설정은 별도 확인하세요.');
 if(env.PT_DATA_KEY)throw Error('평문 데이터 키가 들어 있는 설정은 복사하지 않습니다. 운영 설정을 확인하세요.');
 env.DATA_DIR=path.resolve(old,env.DATA_DIR||'data-secure');
 for(const key of ['TLS_CERT','TLS_KEY','EXTERNAL_BACKUP_DIR','LOCAL_AUTH_FILE'])if(env[key])env[key]=path.resolve(old,env[key]);
 await assertServerStopped(env.DATA_DIR);
 const accounts=JSON.parse(await fs.readFile(env.LOCAL_AUTH_FILE||path.join(env.DATA_DIR,'accounts.json'),'utf8'));
 if(!Array.isArray(accounts.users)||!accounts.users.length)throw Error('이전 계정 파일을 확인할 수 없습니다. 새 빈 자료로 시작하지 않습니다.');
 await validateConnection(target,env);
 return {env,source:old,target,original,origin:env.PUBLIC_ORIGIN,dataDir:env.DATA_DIR};
}
async function apply(plan){
 // Recheck all conditions immediately before an exclusive create, including stopped server.
 const check=await preview(plan.source,plan.target);
 if(check.original!==plan.original)throw Error('이전 설정이 변경되었습니다. 다시 확인하세요.');
 const text='# CARE BOARD 1.6 · same-machine upgrade, paths reference previous files\n'+Object.entries(check.env).map(([k,v])=>k+'='+envValue(v)).join('\n')+'\n';
 const f=await fs.open(path.join(check.target,'.env'),'wx',0o600);try{await f.writeFile(text);await f.sync();}finally{await f.close();}
 return {origin:check.origin,dataDir:check.dataDir};
}
async function main(){
 console.log('\nCARE BOARD 1.6 · 기존 연결·자료 위치 유지\n기존 서버를 먼저 정상 종료하고 전체 백업을 보관하세요.\n이 도구는 동일 컴퓨터에서 새 폴더로 업데이트할 때만 사용합니다.\n환자자료·계정·인증서는 복사하거나 삭제하지 않습니다.');
 const answer=(await ask('이전 CARE BOARD 설치 폴더의 전체 경로: ')).trim().replace(/^['"]|['"]$/g,'');
 if(!answer){console.log('취소했습니다.');return;}
 const plan=await preview(answer,path.resolve(__dirname,'..'));
 console.log('\n유지할 접속 주소: '+plan.origin+'\n기존 자료 경로: '+plan.dataDir+'\n인증서·백업 경로도 이전 절대경로를 그대로 참조합니다.\n중요: 이전 자료·인증서 파일을 삭제하거나 이동하지 마세요.');
 if(await ask('확인했다면 유지 입력 (그 외 취소): ')!=='유지'){console.log('취소했습니다.');return;}
 await apply(plan);console.log('\n설정만 저장했습니다. CHECK 실행 후 START 또는 CARE_BOARD_MAC.command를 사용하세요.\n모든 보조 PC·휴대폰은 기존 주소를 다시 열면 됩니다.');
}
module.exports={preview,apply};if(require.main===module)main().catch(e=>{console.error('\n설정 유지 중단: '+e.message);process.exitCode=1;});
