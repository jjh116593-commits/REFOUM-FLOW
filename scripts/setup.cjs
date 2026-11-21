'use strict';
const fs=require('node:fs/promises'),path=require('node:path'),{parseEnv}=require('node:util');
const {ask,unwrap}=require('./prompts.cjs'),{saveConfiguration,validateConnection}=require('../server/configuration.cjs'),{validateTarget}=require('../server/portable-backup.cjs');
async function main(){
 const root=path.resolve(__dirname,'..');let previous={};try{previous=parseEnv(await fs.readFile(path.join(root,'.env'),'utf8'));}catch(e){if(e.code!=='ENOENT')throw e;}
 if(previous.APP_MODE==='cloud')throw Error('이미 클라우드로 구성된 폴더입니다. 이 도우미는 로컬 설치 전용입니다.');
 console.log('\nRE:FOUM '+require('../package.json').version+' | 최초 설정·업데이트 도우미\n비밀번호나 환자정보는 묻지 않습니다. 기존 기록은 복사·삭제하지 않습니다.');
 console.log('처음 설치: 기본값 사용 / 업데이트: 이전 data-secure 경로를 지정하고 그 폴더는 지우지 마세요.');
 const dir=path.resolve(unwrap(await ask('자료 폴더 ['+(previous.DATA_DIR||path.join(root,'data-secure'))+']: '))||previous.DATA_DIR||path.join(root,'data-secure'));
 try{const names=await fs.readdir(dir);if(names.includes('board.enc')&&!names.includes('accounts.json'))throw Error('기존 자료에 accounts.json이 없습니다. 진행을 중단합니다.');console.log(names.includes('accounts.json')?'기존 계정·자료 경로를 사용합니다. 새 계정을 만들지 않습니다.':'이 경로에서 최초 계정을 생성할 예정입니다.');}catch(e){if(e.code!=='ENOENT')throw e;console.log('새 자료 폴더: START 실행 때 생성합니다.');}
 const choice=await ask('운영 방식: 1) 이 PC 중심  2) 두 대 이상 HTTPS [1]: ');if(choice&&!['1','2'].includes(choice))throw Error('1 또는 2를 선택하세요.');
 const env={APP_MODE:'local-secure',DATA_DIR:dir,HOST:'127.0.0.1',PORT:previous.PORT||'8787'};
 if(choice==='2'){
  console.log('병원 전산 담당자가 준비한 인증서가 필요합니다. 방화벽 개방이나 인증서 신뢰 설치를 자동으로 하지 않습니다.');
  env.PUBLIC_ORIGIN=await ask('같이 접속할 https 주소 (포트 포함): ');const u=new URL(env.PUBLIC_ORIGIN);env.PORT=u.port||'443';env.HOST='0.0.0.0';
  env.TLS_CERT=path.resolve(unwrap(await ask('인증서 PEM 파일 경로: ')));env.TLS_KEY=path.resolve(unwrap(await ask('개인키 PEM 파일 경로: ')));
 }else env.PUBLIC_ORIGIN='http://localhost:'+env.PORT;
 await validateConnection(root,env);
 console.log('자동 외부 백업: 별도 디스크/접근제한 폴더를 지정합니다. 원본이 변경됐을 때 15분 간격, 최근 30개. 생성 당시 관리자 비밀번호로 복구합니다.');
 const external=unwrap(await ask('외부 백업 폴더 [비우면 미설정]: '));
 if(external){const target=path.resolve(external);if(!(await fs.stat(target)).isDirectory())throw Error('기존 백업 폴더를 선택하세요.');try{await validateTarget(dir,target);}catch(e){if(e.code!=='ENOENT')throw e;const rel=path.relative(dir,target),rev=path.relative(target,dir);if(!rel.startsWith('..')||!rev.startsWith('..'))throw Error('운영 자료와 분리된 백업 폴더를 선택하세요.');}env.EXTERNAL_BACKUP_DIR=target;}
 console.log('\n접속 주소: '+env.PUBLIC_ORIGIN+'\n자료 위치: '+dir+'\n외부 백업: '+(env.EXTERNAL_BACKUP_DIR||'미설정 · 수동 외부 백업 필요'));
 if(await ask('이 설정을 저장하려면 저장 입력: ')!=='저장'){console.log('취소했습니다.');return;}
 await saveConfiguration(root,env);console.log('설정 저장 완료. 기존 .env는 별도로 보존했습니다. START를 실행하세요.');
}
main().catch(e=>{console.error('설정 중단: '+e.message);process.exitCode=1;});
