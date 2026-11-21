'use strict';
/* Run from the NEW, fully extracted installation. Only program configuration is
   staged; original installation/data/certificates stay in place. No downloads,
   shell interpolation, in-place code replacement or automatic schema rollback. */
const fs=require('node:fs/promises'),path=require('node:path'),crypto=require('node:crypto'),{spawn}=require('node:child_process');
const {parseEnv}=require('node:util'),{ask}=require('./prompts.cjs'),reuse=require('./reuse-installation.cjs');
const {Store}=require('../server/store.cjs'),{unlockVault}=require('../server/local-auth.cjs'),{atomicWrite}=require('../server/durable-io.cjs');
const {TICKET,digest,review,readTicket,verifiedBackup}=require('../server/update-safety.cjs'),{envValue}=require('../server/configuration.cjs');
const C=require('../src/core.js');
function inside(a,b){const r=path.relative(a,b);return r===''||r!=='..'&&!r.startsWith('..'+path.sep)&&!path.isAbsolute(r);}
async function verifyPackage(root){
 root=await fs.realpath(root);const manifest=await fs.readFile(path.join(root,'APPLICATION_SHA256SUMS.txt'),'utf8'),seen=new Set(),fileHashes={};
 for(const line of manifest.split(/\r?\n/).filter(Boolean)){const m=/^([a-f0-9]{64})\s+[* ]?(.+)$/.exec(line);if(!m)throw Error('배포 해시 목록 형식 오류');const rel=m[2];if(rel.includes('\\')||rel.includes('\0')||path.isAbsolute(rel)||/^[a-z]:/i.test(rel)||rel.split('/').some(s=>s==='..'||s==='.'||!s)||seen.has(rel.toLowerCase()))throw Error('안전하지 않거나 중복된 배포 경로');seen.add(rel.toLowerCase());const file=path.join(root,rel),st=await fs.lstat(file);if(!st.isFile()||st.isSymbolicLink()||!inside(root,await fs.realpath(file)))throw Error('패키지 심볼릭 링크·외부 경로는 지원하지 않습니다.');if(st.size>20*1024*1024)throw Error('개별 배포 파일이 20MB 한도를 넘었습니다.');if(digest(await fs.readFile(file))!==m[1])throw Error('배포 파일 누락 또는 변경: '+rel);fileHashes[rel]=m[1];}
 // Cover every executable source file, not just a hand-picked subset.
 async function cover(dir){for(const ent of await fs.readdir(path.join(root,dir),{withFileTypes:true})){const rel=dir+'/'+ent.name;if(ent.isSymbolicLink())throw Error('패키지 링크는 지원하지 않습니다.');if(ent.isDirectory())await cover(rel);else if(/\.(?:js|cjs|mjs|html|webmanifest)$/i.test(ent.name)&&!seen.has(rel.toLowerCase()))throw Error('해시 목록에 없는 실행 파일: '+rel);}}
 for(const dir of ['src','server','scripts','public'])await cover(dir);
 for(const file of ['package.json','release.json','scripts/launch.cjs','server/server.cjs','public/index.html'])if(!seen.has(file))throw Error('필수 검증 파일이 없습니다: '+file);
 const pkg=JSON.parse(await fs.readFile(path.join(root,'package.json'),'utf8')),release=JSON.parse(await fs.readFile(path.join(root,'release.json'),'utf8'));
 if(!/^\d+\.\d+\.\d+$/.test(pkg.version)||release.app!=='CARE-BOARD'||release.version!==pkg.version||!Number.isInteger(release.maxSchema))throw Error('릴리스 식별·버전 정보를 확인하세요.');
 return {root,version:pkg.version,maxSchema:release.maxSchema,files:Object.keys(fileHashes).length,manifestHash:digest(manifest),fileHashes};
}
function versionNumber(v){const m=/^(\d+)\.(\d+)\.(\d+)/.exec(v||'');if(!m)throw Error('기존 버전을 읽을 수 없습니다.');return m.slice(1).map(Number);}
async function planUpdate(source,target){const targetInfo=await verifyPackage(target),p=await reuse.preview(source,target),old=JSON.parse(await fs.readFile(path.join(p.source,'package.json'),'utf8'));
 const a=versionNumber(targetInfo.version),b=versionNumber(old.version);if(a[0]<b[0]||a[0]===b[0]&&(a[1]<b[1]||a[1]===b[1]&&a[2]<=b[2]))throw Error('새 버전이 기존 버전보다 높아야 합니다. 동일 버전 재설치·다운그레이드는 자동 진행하지 않습니다.');
 if(inside(p.dataDir,targetInfo.root)||inside(targetInfo.root,p.dataDir))throw Error('새 프로그램과 기존 자료 폴더는 서로 포함될 수 없습니다.');
 return {...p,targetInfo,fromVersion:old.version};}
async function stage(plan,password,{confirmSameDisk=false}={}){
 const live=await planUpdate(plan.source,plan.target);if(live.original!==plan.original||live.targetInfo.manifestHash!==plan.targetInfo.manifestHash)throw Error('선택 후 설정 또는 패키지가 바뀌었습니다. 처음부터 확인하세요.');
 const account=live.env.LOCAL_AUTH_FILE||path.join(live.dataDir,'accounts.json'),cfg=JSON.parse(await fs.readFile(account,'utf8')),key=unlockVault(cfg,password);let store;
 try{
  store=new Store({...live.env,PT_DATA_KEY:key.toString('base64')});await store.init();const state=await store.read();if(state.schemaVersion>live.targetInfo.maxSchema)throw Error('새 프로그램이 기존 저장 형식을 읽을 수 없습니다.');if(review(state).blocked)throw Error('미처리 치료·환자·대기가 남았습니다. 기존 서버에서 마무리한 후 업데이트하세요.');
  let ticket=await readTicket(live.dataDir);if(ticket&&ticket.stateHash!==digest(state))throw Error('업데이트 준비 이후 원본이 변경되었습니다. 자동으로 덮어쓰지 않습니다.');
  if(ticket?.targetVersion&&ticket.targetVersion!==live.targetInfo.version)throw Error('이미 다른 버전으로 준비한 업데이트입니다. 관리자에게 확인하세요.');
  let folder=path.join(live.dataDir,'backups'),external=false;
  if(live.env.EXTERNAL_BACKUP_DIR){folder=await require('../server/portable-backup.cjs').validateTarget(live.dataDir,live.env.EXTERNAL_BACKUP_DIR);external=true;}
  else if(!confirmSameDisk)throw Error('외부 백업이 미설정입니다. 내부 업데이트 백업이 같은 디스크의 사본임을 확인하세요.');
  // Always make a new verified recovery bundle, even when a UI-prepared ticket exists.
  const id=ticket?.id||crypto.randomUUID(),backup=await verifiedBackup(store,folder,'care-update-'+id+'-staged'),created={format:'CARE-UPDATE-1',id,phase:'staged',fromVersion:live.fromVersion,targetVersion:live.targetInfo.version,at:ticket?.at||Date.now(),stagedAt:Date.now(),revision:state.revision,stateHash:backup.stateHash,accountHash:backup.accountHash,backupFile:backup.file,backupHash:backup.sha256,backupVerifiedAt:backup.verifiedAt,externalBackup:external,packageHash:live.targetInfo.manifestHash};
  if(await fs.readFile(path.join(live.source,'.env'),'utf8')!==live.original)throw Error('기존 설정이 변경됐습니다. 중단합니다.');if(digest(JSON.parse(await fs.readFile(account,'utf8')))!==backup.accountHash)throw Error('계정이 변경됐습니다. 중단합니다.');
  await atomicWrite(path.join(live.dataDir,TICKET),JSON.stringify(created,null,2));
  const text='# CARE BOARD safe update: same-machine, existing data and TLS paths retained\n'+Object.entries(live.env).map(([k,v])=>k+'='+envValue(v)).join('\n')+'\n';
  const f=await fs.open(path.join(live.target,'.env'),'wx',0o600);try{await f.writeFile(text);await f.sync();}finally{await f.close();}
  const result={version:live.targetInfo.version,fromVersion:live.fromVersion,origin:live.origin,backupName:path.basename(backup.file),backupVerified:true,files:live.targetInfo.files,stateRevision:state.revision,at:new Date().toISOString(),notice:'새 서버는 읽기 전용으로 시작합니다. 접속·자료 확인 후 관리자 승인으로 진료를 재개합니다. 이전 자료·인증서 경로는 그대로 유지됩니다.'};
  await atomicWrite(path.join(live.target,'SAFE_UPDATE_REPORT.json'),JSON.stringify(result,null,2));return result;
 }finally{await store?.close();key.fill(0);store?.key?.fill(0);}
}
async function main(){
 console.log('\nCARE BOARD · 안전 업데이트 도우미\n새 ZIP을 새 폴더에 모두 푼 뒤 이 도구를 실행하세요.\n원본 프로그램·자료·인증서를 삭제하거나 기존 폴더를 덮어쓰지 않습니다.\n기존 서버를 정상 종료하세요. 다른 기기의 미저장 입력도 먼저 저장/취소해야 합니다.\n해시는 파일 무결성 확인이며 배포자 서명·출처 인증이 아닙니다. 받은 경로를 확인하세요.\n');
 const source=(await ask('이전 프로그램 폴더 전체 경로 (빈칸 취소): ')).trim().replace(/^['"]|['"]$/g,'');if(!source)return;const plan=await planUpdate(source,path.resolve(__dirname,'..'));
 console.log(`\n${plan.fromVersion} → ${plan.targetInfo.version}\n검증한 파일: ${plan.targetInfo.files}\n접속 주소 유지: ${plan.origin}\n자료 위치 유지: ${plan.dataDir}\n백업 위치: ${plan.env.EXTERNAL_BACKUP_DIR||'자료 폴더 내부 backups (별도 디스크 아님)'}\n`);
 let same=false;if(!plan.env.EXTERNAL_BACKUP_DIR){if(await ask('내부 백업의 한계를 확인했고 별도 보관하겠습니다. 동의하면 확인 입력: ')!=='확인')return;same=true;}
 if(await ask('모든 직원이 입력을 마쳤고 출처를 확인했습니다. 계속하려면 업데이트 입력: ')!=='업데이트')return;
 const pass=await ask('관리자 비밀번호 (표시되지 않음): ',true),result=await stage(plan,pass,{confirmSameDisk:same});console.log('\n준비 완료: '+result.notice+'\nSAFE_UPDATE_REPORT.json을 보관하세요.\n');
 if(await ask('새 서버를 지금 실행하려면 실행 입력 (그 외 종료): ')==='실행'){
  const env={...process.env};for(const k of ['APP_MODE','DATA_DIR','HOST','PORT','PUBLIC_ORIGIN','TLS_CERT','TLS_KEY','LOCAL_AUTH_FILE','EXTERNAL_BACKUP_DIR','PT_DATA_KEY'])delete env[k];
  await new Promise((resolve,reject)=>{const child=spawn(process.execPath,[path.join(plan.target,'scripts','launch.cjs')],{cwd:plan.target,env,stdio:'inherit'});child.once('error',reject);child.once('exit',code=>{process.exitCode=code||0;resolve();});});
 }else console.log('이후 새 폴더의 START_WINDOWS.cmd 또는 CARE_BOARD_MAC.command를 실행하세요.');
}
module.exports={verifyPackage,planUpdate,stage};if(require.main===module)main().catch(e=>{console.error('\n업데이트 중단: '+e.message+'\n원본 자료·백업을 삭제하지 마세요. 설정이 만들어졌다면 새 서버의 관리자 업데이트 메뉴에서 상태를 확인하세요.');process.exitCode=1;});
