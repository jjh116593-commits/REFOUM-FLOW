'use strict';
const fs=require('node:fs/promises'),path=require('node:path'),{ask,unwrap}=require('./prompts.cjs'),{readBundle,restoreBundle}=require('../server/portable-backup.cjs');
async function main(){
 console.log('\nCARE BOARD | PC 교체·고장 복구\n운영 폴더를 덮어쓰지 않고 새로운 폴더에만 복원합니다.');
 const file=path.resolve(unwrap(await ask('전체 복구 묶음 (.ptbackup) 경로: ')));
 const stat=await fs.stat(file);if(stat.size>64*1024*1024)throw Error('64MB 이하 파일을 선택하세요.');
 const password=await ask('이 백업을 만들 당시 관리자 비밀번호: ',true);
 const {state}=readBundle(await fs.readFile(file,'utf8'),password);
 console.log('환자 '+state.patients.length+'명 / 치료 '+state.sessions.length+'건. 과거 진행 타이머를 복구하면 즉시 종료 알람이 발생할 수 있습니다.');
 const destination=path.resolve(unwrap(await ask('복원할 새 폴더의 절대 경로 (아직 존재하지 않는 폴더): ')));
 if(await ask('새 폴더에 복원하려면 복원 입력: ')!=='복원'){console.log('취소했습니다.');return;}
 const report=await restoreBundle(file,password,destination);console.log('복호화·다시 읽기 검사 완료. 자료 위치: '+report.destination+'\nSETUP에서 이 자료 경로를 지정하고 START로 실행하세요. 자동으로 운영 설정을 바꾸지는 않았습니다.');
}
main().catch(e=>{console.error('복구 중단: '+e.message);process.exitCode=1;});
