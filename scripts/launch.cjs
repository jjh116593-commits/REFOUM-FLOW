'use strict';
const fs=require('node:fs/promises'),path=require('node:path'),readline=require('node:readline'),{spawn}=require('node:child_process');
const {createVault,unlockVault,passwordRecord}=require('../server/local-auth.cjs'),crypto=require('node:crypto');
const {validateConnection}=require('../server/configuration.cjs'),{atomicWrite,assertServerStopped}=require('../server/durable-io.cjs');
const root=path.resolve(__dirname,'..');
async function question(prompt,secret=false){return new Promise(resolve=>{const rl=readline.createInterface({input:process.stdin,output:process.stdout,terminal:!!process.stdin.isTTY});let silent=false;const write=rl._writeToOutput.bind(rl);rl._writeToOutput=s=>{if(!silent)write(s);};rl.question(prompt,answer=>{silent=false;rl.close();if(secret)process.stdout.write('\n');resolve(answer);});silent=secret;});}
async function main(){const [major,minor]=process.versions.node.split('.').map(Number);if(major<22||(major===22&&minor<16))throw Error('Node.js 22.16 이상이 필요합니다. 공식 LTS 버전을 설치하세요.');process.chdir(root);try{process.loadEnvFile('.env');}catch(e){if(e.code!=='ENOENT')throw e;}
 if(process.env.NODE_TLS_REJECT_UNAUTHORIZED==='0')throw Error('TLS 검증을 끄는 환경 설정은 허용하지 않습니다.');
 if(process.env.APP_MODE==='cloud'){await require('../server/server.cjs').main();return;}
 await validateConnection(root,{...process.env,APP_MODE:'local-secure'});
 const dir=path.resolve(process.env.DATA_DIR||path.join(root,'data-secure')),file=path.join(dir,'accounts.json');let cfg,key;
 console.log('\n리포움 플로우 '+require('../package.json').version+' · Mac 테스트 | 로그인 + 암호화 파일 저장 + 시간별 백업\n서버 창을 닫거나 PC가 절전 상태가 되면 서버 타이머 감시도 중단됩니다.\n');
 try{cfg=JSON.parse(await fs.readFile(file,'utf8'));}catch(e){if(e.code!=='ENOENT')throw e;}
 if(!cfg){console.log('처음 실행: 관리자 계정을 만듭니다. 비밀번호 분실 시 암호화 데이터 해독이 불가능할 수 있습니다.');const username=(await question('관리자 아이디 [admin]: ')).trim()||'admin';if(!/^[A-Za-z0-9_.@-]{3,60}$/.test(username))throw Error('아이디는 영문·숫자 등 3~60자로 입력하세요.');const pass=await question('관리자 비밀번호 (12자 이상, 표시되지 않음): ',true),again=await question('비밀번호 다시 입력: ',true);if(pass!==again)throw Error('비밀번호가 일치하지 않습니다.');({cfg,key}=await createVault(dir,username,pass));console.log('관리자 계정을 만들었습니다. 브라우저에서도 같은 아이디·비밀번호로 로그인하세요.');}
 else {const pass=await question('서버 저장소 잠금 해제 · 관리자 비밀번호: ',true);key=unlockVault(cfg,pass);}
 if(process.argv.includes('--add-user')){await assertServerStopped(dir);const username=(await question('새 직원 로그인 아이디: ')).trim();if(!/^[A-Za-z0-9_.@-]{3,60}$/.test(username)||cfg.users.some(u=>u.username===username))throw Error('아이디 형식 또는 중복을 확인하세요.');const pass=await question('직원 비밀번호 (12자 이상): ',true);cfg.users.push({id:crypto.randomUUID(),username,role:'staff',...passwordRecord(pass)});await atomicWrite(file,JSON.stringify(cfg));console.log('직원 계정 생성 완료. 서버를 재시작하면 적용됩니다. 담당자 연결용 ID: '+cfg.users.at(-1).id);return;}
 process.env.APP_MODE='local-secure';process.env.DATA_DIR=dir;process.env.LOCAL_AUTH_FILE=file;process.env.PT_DATA_KEY=key.toString('base64');process.env.PORT||='8787';process.env.HOST||='127.0.0.1';process.env.PUBLIC_ORIGIN||='http://localhost:'+process.env.PORT;
 await require('../server/server.cjs').main();delete process.env.PT_DATA_KEY;key.fill(0);
 const url=process.env.PUBLIC_ORIGIN;if(!process.argv.includes('--no-browser')){let opener=null;if(process.platform==='win32')opener=spawn('rundll32',['url.dll,FileProtocolHandler',url],{stdio:'ignore',detached:true});else if(process.platform==='darwin')opener=spawn('/bin/bash',[path.join(root,'scripts/open-integrated.sh'),url],{stdio:'ignore',detached:true});if(opener){opener.on('error',()=>console.warn('브라우저를 자동으로 열지 못했습니다. 표시된 주소를 직접 여세요.'));opener.unref();}}console.log('브라우저 주소: '+url+'\n자료 폴더: '+dir+'\n종료: Ctrl+C | 직원 계정 추가: node scripts/launch.cjs --add-user');
}
main().catch(e=>{console.error('실행 중단: '+e.message);process.exitCode=1;});
