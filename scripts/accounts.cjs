'use strict';
const fs=require('node:fs/promises'),path=require('node:path'),{parseEnv}=require('node:util'),{ask}=require('./prompts.cjs'),{changeAccount}=require('../server/account-admin.cjs');
async function main(){
 const root=path.resolve(__dirname,'..');let env={};try{env=parseEnv(await fs.readFile(path.join(root,'.env'),'utf8'));}catch(e){if(e.code!=='ENOENT')throw e;}
 env={...env,...process.env};if(env.APP_MODE==='cloud')throw Error('클라우드 계정은 해당 인증 서비스에서 관리하세요.');
 const dir=path.resolve(root,env.DATA_DIR||'data-secure');const cfg=JSON.parse(await fs.readFile(path.join(dir,'accounts.json'),'utf8'));
 console.log('\nCARE BOARD | 계정 관리 · 먼저 서버를 종료하세요.\n변경 전 전체 외부 백업을 보관하세요.');
 console.log(cfg.users.map(x=>x.username+' ['+x.role+(x.active===false?' · 사용 중지':'')+']').join('\n'));
 const admin=await ask('현재 관리자 비밀번호: ',true);
 const choose=await ask('1) 직원 추가  2) 직원 비밀번호 변경  3) 직원 사용 중지  4) 다시 사용  5) 관리자 비밀번호 변경: ');
 const type={1:'add',2:'password',3:'disable',4:'enable',5:'admin-password'}[choose];if(!type)throw Error('메뉴를 선택하세요.');
 const action={type};if(type!=='admin-password')action.username=await ask('직원 로그인 아이디: ');
 if(['add','password','admin-password'].includes(type)){
  action.password=await ask('새 비밀번호 (12자 이상): ',true);if(action.password!==await ask('새 비밀번호 다시 입력: ',true))throw Error('비밀번호가 일치하지 않습니다.');
 }
 if(type==='admin-password')console.log('데이터 암호화 키와 환자 기록은 유지됩니다. 과거 외부 복구 묶음은 생성 당시 관리자 비밀번호로만 해독할 수 있습니다.');
 if(await ask('변경하려면 변경 입력: ')!=='변경'){console.log('취소했습니다.');return;}
 await changeAccount(dir,admin,action);console.log('계정 변경 완료. START를 다시 실행하세요. 기존 환자와 담당자 ID는 유지됩니다.');
}
main().catch(e=>{console.error('계정 변경 중단: '+e.message);process.exitCode=1;});
