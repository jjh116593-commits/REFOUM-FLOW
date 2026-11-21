'use strict';
/** Mac-oriented orchestration only. The clinical record schema is unchanged. */
const fs = require('node:fs/promises');
const path = require('node:path');
const os = require('node:os');
const net = require('node:net');
const { parseEnv } = require('node:util');
const { spawn } = require('node:child_process');
const { ask } = require('./prompts.cjs');
const { saveConfiguration, validateConnection } = require('../server/configuration.cjs');
const { inspect } = require('../server/preflight.cjs');
const { assertServerStopped } = require('../server/durable-io.cjs');
const ROOT = path.resolve(__dirname, '..');
const CONFIG_KEYS = ['APP_MODE','HOST','PORT','PUBLIC_ORIGIN','DATA_DIR','TLS_CERT','TLS_KEY','EXTERNAL_BACKUP_DIR'];

async function exists(file) {
  try { await fs.access(file); return true; }
  catch (e) { if (e.code === 'ENOENT') return false; throw e; }
}
function defaultConfiguration(home) {
  return {
    APP_MODE: 'local-secure', HOST: '127.0.0.1', PORT: '8787',
    PUBLIC_ORIGIN: 'http://localhost:8787',
    DATA_DIR: path.join(home, 'Library', 'Application Support', 'CARE-BOARD-MAC', 'data-secure')
  };
}
async function readConfiguration(root) {
  try { return parseEnv(await fs.readFile(path.join(root, '.env'), 'utf8')); }
  catch (e) { if (e.code === 'ENOENT') return null; throw e; }
}
async function prepareConfiguration(root, home, question = ask) {
  const previous = await readConfiguration(root);
  if (previous) return previous; // Never silently reset the selected data location.
  const legacy = path.join(root, 'data-secure');
  if (await exists(legacy)) {
    throw new Error('설치 폴더 안에 기존 data-secure가 있습니다. 새 경로로 시작하지 않습니다. --setup 메뉴에서 기존 자료 경로를 지정하세요.');
  }
  const env = defaultConfiguration(home);
  console.log('\n처음 한 번만 설정합니다. 이 Mac에서만 접속하는 로그인 서버입니다.');
  console.log('자료 위치: ' + env.DATA_DIR);
  console.log('접속 주소: ' + env.PUBLIC_ORIGIN);
  console.log('외부 자동 백업: 아직 미설정. 먼저 가상 환자로 시험하세요.');
  if (await exists(path.join(env.DATA_DIR, 'accounts.json'))) {
    console.log('이 Mac의 기존 계정·기록을 그대로 사용합니다. 새 계정을 만들지 않습니다.');
  }
  const reply = await question('위 위치로 시작하려면 시작 입력 (다른 값은 취소): ');
  if (reply !== '시작') return null;
  await saveConfiguration(root, env);
  return env;
}
function childEnvironment(env, inherited = process.env) {
  // The chosen local configuration wins over unrelated parent-shell app settings.
  // Security-related flags are NOT silently removed: preflight must reject them.
  const result = { ...inherited };
  for (const key of CONFIG_KEYS) delete result[key];
  return { ...result, ...env };
}
async function assertPortAvailable(env) {
  const port = Number(env.PORT || 8787), host = env.HOST || '127.0.0.1';
  return new Promise((resolve, reject) => {
    const probe = net.createServer();
    probe.once('error', e => reject(new Error(e.code === 'EADDRINUSE'
      ? `${port}번 포트가 사용 중입니다. 먼저 열어 둔 서버 창을 확인하세요. 다른 프로세스를 자동 종료하지 않습니다.`
      : `접속 포트를 열 수 없습니다 (${e.code || e.message}).`)));
    probe.listen({ host, port, exclusive: true }, () => probe.close(resolve));
  });
}
async function run(script, env, args = []) {
  return new Promise((resolve, reject) => {
    const child = spawn(process.execPath, [path.join(ROOT, 'scripts', script), ...args], {
      cwd: ROOT, env, stdio: 'inherit'
    });
    // Parent and child receive Terminal's Ctrl+C. Let the child finish its saves.
    let requestedSignal = null;
    const interrupt = () => { requestedSignal = 'SIGINT'; if (!child.killed) child.kill('SIGINT'); };
    const terminate = () => { requestedSignal = 'SIGTERM'; if (!child.killed) child.kill('SIGTERM'); };
    process.on('SIGINT', interrupt);
    process.on('SIGTERM', terminate);
    const cleanup = () => { process.removeListener('SIGINT', interrupt); process.removeListener('SIGTERM', terminate); };
    child.once('error', e => { cleanup(); reject(e); });
    child.once('exit', (code, signal) => {
      cleanup();
      resolve(code === null ? (signal === 'SIGINT' || signal === 'SIGTERM' || requestedSignal ? 0 : 1) : code);
    });
  });
}
async function check(root, env) {
  const report = await inspect(root, childEnvironment(env));
  await fs.writeFile(path.join(root, 'CHECK_REPORT.json'), JSON.stringify(report, null, 2), { mode: 0o600 });
  console.log('\n[자동 점검] 중단 ' + report.failed + '개 / 주의 ' + report.warnings + '개');
  for (const c of report.checks) {
    if (c.status !== 'pass') console.log((c.status === 'fail' ? '[중단] ' : '[주의] ') + c.message);
  }
  if (report.failed) throw new Error('실행 전 점검에 중단 항목이 있습니다. CHECK_REPORT.json과 MAC_GUIDE.html을 확인하세요.');
  return report;
}
async function main(args = process.argv.slice(2)) {
  const allowed = new Set(['--help','--check','--setup','--menu','--accounts','--restore','--verify','--no-browser']);
  if (args.some(x => !allowed.has(x))) throw new Error('지원하지 않는 옵션입니다. --help로 사용법을 확인하세요.');
  const commands = args.filter(x => x !== '--no-browser');
  if (commands.length > 1) throw new Error('실행 메뉴 옵션은 한 번에 하나만 지정하세요.');
  if (args.includes('--help')) {
    console.log('CARE BOARD MAC · 실행: CARE_BOARD_MAC.command\n옵션: --check 점검 / --setup 자료·백업·연결 설정 / --menu 관리 메뉴 / --no-browser 브라우저 자동 열기 생략');
    console.log('Node.js 22.16 이상, 지원 중인 LTS 필요. --setup은 기록을 복사하지 않습니다.');
    return;
  }
  const [major, minor] = process.versions.node.split('.').map(Number);
  if (major < 22 || (major === 22 && minor < 16)) throw new Error('Node.js 22.16 이상이 필요합니다. 공식 macOS LTS 설치 파일을 사용하세요.');
  process.chdir(ROOT);
  console.log('\n────────────────────────────────────────');
  console.log(' CARE BOARD · Mac 전용 시작 도우미');
  console.log('────────────────────────────────────────');
  let command = commands[0] || '';
  if (command === '--menu') {
    console.log('1. 시작\n2. 자료·백업 위치 설정\n3. 실행 전 점검\n4. 계정 관리 (서버 종료 후)\n5. 외부 전체 백업 복구\n6. JSON 백업 시험\n0. 닫기');
    const choice = await ask('번호 선택 [1]: ');
    if (choice === '0') return;
    command = ({ '': '', '1': '', '2': '--setup', '3': '--check', '4': '--accounts', '5': '--restore', '6': '--verify' })[choice];
    if (command === undefined) throw new Error('목록의 번호를 입력하세요.');
  }
  if (command === '--setup') { process.exitCode = await run('setup.cjs', process.env); return; }
  if (command === '--restore') { process.exitCode = await run('restore-portable.cjs', process.env); return; }
  if (command === '--verify') { process.exitCode = await run('verify-backup.cjs', process.env); return; }
  if (command === '--check') {
    const env = await readConfiguration(ROOT) || defaultConfiguration(os.homedir());
    await check(ROOT, env); return;
  }
  const env = await prepareConfiguration(ROOT, os.homedir());
  if (!env) { console.log('취소했습니다. 환자 파일은 만들지 않았습니다.'); return; }
  await check(ROOT, env);
  if (command === '--accounts') { process.exitCode = await run('accounts.cjs', childEnvironment(env)); return; }
  if (env.APP_MODE !== 'local-secure') throw new Error('간편 실행은 로그인 로컬 모드 전용입니다. 기존 클라우드 설정을 변경하지 않았습니다.');
  await validateConnection(ROOT, childEnvironment(env));
  await assertServerStopped(path.resolve(ROOT, env.DATA_DIR || 'data-secure'));
  await assertPortAvailable(env);
  console.log('\n이제 관리자 계정을 만들거나 기존 비밀번호로 잠금을 해제합니다.');
  console.log('비밀번호를 입력할 때 글자가 표시되지 않는 것은 정상입니다.');
  console.log('브라우저 로그인 후: 소리 켜기 → 알람 설정 → 5초 반복 알람 테스트');
  console.log('정상 종료는 이 터미널에서 Control+C. 치료 중에는 창을 닫지 마세요.\n');
  process.exitCode = await run('launch.cjs', childEnvironment(env), args.includes('--no-browser') ? ['--no-browser'] : []);
}
if (require.main === module) main().catch(e => {
  console.error('\n실행 중단: ' + e.message + '\n자료를 삭제하거나 보안 설정을 해제하지 마세요.');
  process.exitCode = 1;
});
module.exports = { defaultConfiguration, readConfiguration, prepareConfiguration, childEnvironment, assertPortAvailable };
