'use strict';
const fs=require('node:fs/promises'),path=require('node:path'),{parseEnv}=require('node:util');
const {inspect}=require('../server/preflight.cjs');
async function main(){const root=path.resolve(__dirname,'..');let env={};try{env=parseEnv(await fs.readFile(path.join(root,'.env'),'utf8'));}catch(e){if(e.code!=='ENOENT')throw e;}env={...env,...process.env};const report=await inspect(root,env);console.log('\nCARE BOARD '+report.version+' | 실행 전 진단 (환자 파일 변경 없음)\n');for(const c of report.checks)console.log(({pass:'[확인]',warn:'[주의]',fail:'[중단]'})[c.status]+' '+c.message);const output=path.join(root,'CHECK_REPORT.json');await fs.writeFile(output,JSON.stringify(report,null,2),{mode:0o600});console.log('\n진단 결과: CHECK_REPORT.json\n중단 '+report.failed+'개 / 주의 '+report.warnings+'개. 자동 통과는 실사용 승인이나 완전한 보안 검증이 아닙니다.');process.exitCode=report.failed?1:0;}
main().catch(()=>{console.error('진단을 완료하지 못했습니다. 파일 경로·접근권한과 .env 형식을 확인하세요.');process.exitCode=1;});
