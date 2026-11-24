'use strict';
const path=require('node:path'),os=require('node:os'),fs=require('node:fs/promises');
const M=require('./mac-start.cjs'),{ask}=require('./prompts.cjs'),{saveConfiguration}=require('../server/configuration.cjs'),{inspect}=require('../server/preflight.cjs');
const ROOT=path.resolve(__dirname,'..'),VERSION=require('../package.json').version;
function testConfiguration(home){return {APP_MODE:'local-secure',HOST:'127.0.0.1',PORT:'8798',PUBLIC_ORIGIN:'http://127.0.0.1:8798',DATA_DIR:path.join(home,'Library','Application Support','REFOUM-FLOW-MAC-TEST-v1.9.74','data-secure')};}
function validateTestConfiguration(env,home){const expected=testConfiguration(home);if(env.APP_MODE!==expected.APP_MODE||env.HOST!==expected.HOST||String(env.PORT)!==expected.PORT||env.PUBLIC_ORIGIN!==expected.PUBLIC_ORIGIN||path.resolve(env.DATA_DIR||'')!==path.resolve(expected.DATA_DIR)||env.TLS_CERT||env.TLS_KEY||env.PT_DATA_KEY||env.EXTERNAL_BACKUP_DIR||env.LOCAL_AUTH_FILE)throw Error('테스트 전용 설정과 다른 .env입니다. 기존 설정을 변경하지 않았습니다. 새 폴더에 테스트 ZIP을 다시 풀어 실행하세요.');return env;}
async function prepareTest(root,home,question=ask){const previous=await M.readConfiguration(root);if(previous)return validateTestConfiguration(previous,home);
 try{await fs.stat(path.join(root,'data-secure'));throw Error('프로그램 폴더에 기존 data-secure가 있습니다. 새 테스트 폴더를 사용하세요.');}catch(e){if(e.code!=='ENOENT')throw e;}
 const env=testConfiguration(home);console.log('\nRE:FOUM FLOW v'+VERSION+' · Mac 테스트 전용\n테스트 주소: '+env.PUBLIC_ORIGIN+'\n테스트 자료: '+env.DATA_DIR+'\n기존 CARE-BOARD-MAC 자료는 읽거나 변경하지 않습니다.');
 if(await question('처음 설정하고 실행하려면 시작 입력 (그 외 취소): ')!=='시작'){console.log('취소했습니다. 설정·환자 파일을 만들지 않았습니다.');return null;}
 await saveConfiguration(root,env);return env;
}
async function main(args=process.argv.slice(2)){if(args.some(x=>!['--help','--check','--no-browser','--accounts'].includes(x)))throw Error('지원 옵션: --help / --check / --no-browser / --accounts');
 if(args.includes('--help')){console.log('Mac 테스트: bash START_MAC.command\n점검: bash CHECK_MAC.command\n주소 http://127.0.0.1:8798 · Node.js 22.16 이상\n같은 브라우저 두 탭: ?view=frontdesk / ?view=board');return;}
 const [major,minor]=process.versions.node.split('.').map(Number);if(major<22||major===22&&minor<16)throw Error('Node.js 22.16 이상이 필요합니다.');
 if(args.includes('--check')){const env=await M.readConfiguration(ROOT)||testConfiguration(os.homedir());validateTestConfiguration(env,os.homedir());const report=await inspect(ROOT,M.childEnvironment(env));await fs.writeFile(path.join(ROOT,'CHECK_REPORT.json'),JSON.stringify(report,null,2),{mode:0o600});for(const x of report.checks)console.log('['+x.status+'] '+x.message);if(report.failed)throw Error('점검에서 중단 항목이 있습니다. CHECK_REPORT.json을 확인하세요.');return;}
 const env=await prepareTest(ROOT,os.homedir());if(!env)return;validateTestConfiguration(env,os.homedir());await M.main([...(args.includes('--accounts')?['--accounts']:[]),...(args.includes('--no-browser')?['--no-browser']:[])]);
}
module.exports={testConfiguration,validateTestConfiguration,prepareTest};
if(require.main===module)main().catch(e=>{console.error('Mac 테스트 실행 중단: '+e.message);process.exitCode=1;});
