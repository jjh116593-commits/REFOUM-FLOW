'use strict';

const fs = require('node:fs');
const fsp = require('node:fs/promises');
const path = require('node:path');
const https = require('node:https');
const http = require('node:http');
const net = require('node:net');
const {createHash, randomUUID} = require('node:crypto');
const {inspect, requestOptions} = require('./inspect.cjs');
const manifest = require('./manifest.json');
const launcherState = require('./launcher-state.cjs');

const backupName = 'REFOUM_FLOW_1.9.145_BACKUP';
const checksumFiles = ['SHA256SUMS.txt', 'APPLICATION_SHA256SUMS.txt'];
const tracked = new Set([...manifest.files.map(file => file.path), ...checksumFiles]);
const launcherPaths = new Set(['App/server-start.cjs', ...Object.values(manifest.controllers).map(item => 'App/' + item.receipt)]);
const hash = data => data === null ? null : createHash('sha256').update(data).digest('hex');

function at(root, relative) {
  let target = root;
  for (const part of relative.split('/')) {
    if (!part || part === '.' || part === '..' || /[\\:]/.test(part)) throw Error('패치 경로가 올바르지 않습니다.');
    target = path.join(target, part);
    if (fs.lstatSync(target, {throwIfNoEntry: false})?.isSymbolicLink()) {
      throw Error('연결된 파일이나 폴더는 변경할 수 없습니다: ' + relative);
    }
  }
  return target;
}

function read(file) {
  const stats = fs.lstatSync(file, {throwIfNoEntry: false});
  if (!stats) return null;
  if (!stats.isFile()) throw Error('일반 파일이 필요합니다: ' + path.basename(file));
  return fs.readFileSync(file);
}

function checksumUpdate(bytes, hashes) {
  const raw = bytes.toString('utf8');
  const bom = raw.startsWith('\uFEFF') ? '\uFEFF' : '';
  const newline = raw.includes('\r\n') ? '\r\n' : '\n';
  const pending = new Map(hashes);
  const seen = new Set();
  const lines = raw.slice(bom.length).split(/\r?\n/);
  while (lines.at(-1) === '') lines.pop();
  const updated = lines.map(line => {
    const match = /^([a-f0-9]{64})([ \t]+\*?)(.+)$/i.exec(line);
    if (!match) throw Error('서버의 기존 체크섬 목록 형식을 확인하세요.');
    const key = match[3].replace(/\\/g, '/').replace(/^\.\//, '');
    const lookup = process.platform === 'win32' ? key.toLowerCase() : key;
    if (seen.has(lookup)) throw Error('서버 체크섬 목록에 중복 경로가 있습니다.');
    seen.add(lookup);
    const next = pending.get(lookup);
    pending.delete(lookup);
    return next ? next + match[2] + match[3] : line;
  });
  for (const [file, digest] of pending) updated.push(digest + '  ' + file);
  return Buffer.from(bom + updated.join(newline) + newline);
}

const optionalDevelopmentFiles=new Set(manifest.optionalDevelopmentFiles||[]);
const optionalMissing=(file,digest)=>digest===null&&optionalDevelopmentFiles.has(file);
const baselineMatches=(base,values)=>manifest.files.every(file=>optionalMissing(file.path,values[file.path])||base.hashes[file.path]===values[file.path]);

function plan(root) {
  for (const [file, expected] of Object.entries(manifest.prerequisites || {})) {
    const actual=hash(read(at(root,file)));
    if (optionalMissing(file,actual)) continue;
    if (actual !== expected) throw Error('공통 원본 파일이 기준과 다릅니다: ' + file);
  }
  const files = manifest.files.map(file => {
    const next = read(at(path.join(__dirname, 'files'), file.path));
    if (hash(next) !== file.after) throw Error('패치 파일 체크섬 불일치: ' + file.path);
    const original = read(at(root, file.path));
    const current = hash(original);
    if(optionalMissing(file.path,current))return {path:file.path,original:null,next:null,before:null,after:null,omittedDevelopmentFile:true};
    if (file.before.includes(current) || current === file.after || current === file.priorBookingPatch || current === file.priorBookingR2) {
      return {path: file.path, original, next, before: current, after: file.after};
    }
    throw Error('현재 서버의 기준 파일이 패치와 다릅니다: ' + file.path + ' · SHA-256 ' + current);
  });
  if (files.every(file => file.before === file.after)) return [];
  const coherent=manifest.baselines.find(base=>baselineMatches(base,Object.fromEntries(files.map(file=>[file.path,file.before]))));
  if(!coherent)throw Error('확인된 Fix67 서버 구성과 일치하지 않습니다. CHECK_COMPATIBILITY_REPORT.cmd로 진단을 저장하세요. 파일은 변경하지 않았습니다.');
  const hashes = new Map(files.filter(file=>!file.omittedDevelopmentFile).map(file => [file.path, file.after]));
  for (const file of checksumFiles) {
    const original = read(at(root, file));
    if (!original) continue;
    const next = checksumUpdate(original, hashes);
    files.push({path: file, original, next, before: hash(original), after: hash(next)});
  }
  return files.filter(file => file.before !== file.after);
}

function samePath(a, b) {
  const left=fs.realpathSync.native(a),right=fs.realpathSync.native(b);
  return process.platform === 'win32' ? left.toLowerCase() === right.toLowerCase() : left === right;
}

function checkOneClick(root, base) {
  if (!base) return null;
  const launcher = fs.realpathSync(base);
  const profile = read(at(launcher, 'OneClick/server-profile.json'));
  const configured = profile && JSON.parse(profile.toString('utf8').replace(/^\uFEFF/, '')).folder;
  if (!configured || !samePath(fs.realpathSync(configured), root)) {
    throw Error('원클릭 실행기에 등록된 서버 폴더와 선택한 폴더가 다릅니다.');
  }
  return launcher;
}

function baselineId(root) {
  const values=Object.fromEntries(manifest.files.map(file=>[file.path,hash(read(at(root,file.path)))]));
  return manifest.baselines.find(b=>baselineMatches(b,values))?.id||'target';
}
function launcherPlan(launcher, baseline, mode='check', stage=null) {
  if (!launcher) return {files:[],state:null};
  const resolved=launcherState.resolveLauncher(launcher,baseline);
  const {selection,summary,original,exeBytes}=resolved;
  if(selection.kind==='blocked') throw Error('원클릭 실행기 검사 실패: '+selection.reason+' · '+summary.controllerHash+' · 설치 확인 파일 상태: '+summary.receipts.map(r=>r.name+':'+r.status+'/controller='+r.controllerMatches+'/exe='+r.exeMatches).join(', '));
  if(selection.kind==='applied')return {files:[],state:summary};
  if(['native-rebuild','metadata-repair'].includes(selection.kind)&&(mode==='apply'||stage)){launcherState.checkStage(launcher,stage);if(mode==='apply')launcherState.assertPreparedNativeBackup(launcher,summary,stage);}
  const supported=selection.item, receiptPath='App/'+selection.target.name,raw=selection.target.raw;
  const next=read(at(__dirname,supported.file));
  if(hash(next)!==supported.after)throw Error('원클릭 실행기 패치 파일이 손상됐습니다.');
  const receipt=selection.proof?.value||{};
  const nextReceipt=Buffer.from(JSON.stringify({...receipt,release:supported.afterRelease||supported.release,controller:supported.after,exe:hash(exeBytes),...(['native-rebuild','metadata-repair'].includes(selection.kind)?{nativeRevision:'pending-native-rebuild',nativeFileVersion:summary.identity?.fileVersion||receipt.nativeFileVersion||null}:{})},null,2));
  return {state:summary,files:[
    {path:'App/server-start.cjs',original,next,before:hash(original),after:supported.after,launcher:true},
    {path:receiptPath,original:raw,next:nextReceipt,before:hash(raw),after:hash(nextReceipt),launcher:true}
  ]};
}

function backupFiles(root, files, backup, launcher, info) {
  const staging = fs.mkdtempSync(path.join(root, backupName + '-staging-'));
  try {
    for (const file of files) {
      if (file.original === null) continue;
      const target = at(staging, file.launcher ? 'oneclick/' + file.path : file.path);
      fs.mkdirSync(path.dirname(target), {recursive: true});
      fs.writeFileSync(target, file.original, {flag: 'wx'});
      if (hash(read(target)) !== file.before) throw Error('백업 검사 실패: ' + file.path);
      if(file.launcher){const planned=at(staging,'oneclick-after/'+file.path);fs.mkdirSync(path.dirname(planned),{recursive:true});fs.writeFileSync(planned,file.next,{flag:'wx'});if(hash(read(planned))!==file.after)throw Error('실행기 복구 정보 검사 실패: '+file.path);}
    }
    require('./data-snapshot.cjs').snapshot(root, info.dataDir, at(staging,'private-snapshot'));
    const journal = files.map(({path, before, after, launcher}) => ({path, before, after, launcher}));
    fs.writeFileSync(at(staging, 'restore.json'), JSON.stringify({launcher, journal}, null, 2), {flag: 'wx'});
    fs.renameSync(staging, backup);
  } finally {
    if (fs.existsSync(staging)) fs.rmSync(staging, {recursive: true});
  }
}

function archiveRestoredBackup(root, backup, launcher) {
  const raw=read(at(backup,'restore.json'));
  if(!raw) throw Error('이전 서버 백업의 복원 목록이 없습니다. 백업을 보존하고 중단했습니다.');
  const state=JSON.parse(raw);
  if(!Array.isArray(state.journal)||!state.journal.length|| (state.journal.some(f=>f.launcher)&&(!launcher||!state.launcher||!samePath(state.launcher,launcher)))) throw Error('이전 서버 백업의 경로 또는 복원 목록이 일치하지 않습니다.');
  const seen=new Set();
  for(const f of state.journal){
    const permitted=f.launcher?launcherPaths:tracked;
    const key=f.launcher?'oneclick/'+f.path:f.path;
    if(!permitted.has(f.path)||seen.has(key)||!(f.before===null||/^[a-f0-9]{64}$/.test(f.before))||!(f.after===null||/^[a-f0-9]{64}$/.test(f.after))) throw Error('이전 서버 백업의 목록이 올바르지 않습니다.');
    seen.add(key);
    const original=read(at(backup,key)),current=read(at(f.launcher?launcher:root,f.path));
    if(hash(original)!==f.before||hash(current)!==f.before) throw Error('이전 서버 백업과 현재 원본 파일이 일치하지 않습니다: '+f.path);
  }
  const archive=backup+'-restored-'+randomUUID();
  fs.renameSync(backup,archive);
  return archive;
}

async function restore(root, backup, atomicWrite, launcher) {
  const saved = read(at(backup, 'restore.json'));
  if (!saved) throw Error('이 패키지로 백업한 서버 파일을 찾을 수 없습니다.');
  const state = JSON.parse(saved);
  if (!Array.isArray(state.journal) || !state.journal.length
      || (state.journal.some(file => file.launcher) && (!launcher || !samePath(state.launcher, launcher)))) {
    throw Error('서버 백업의 복원 목록이나 원클릭 설치 경로를 확인하세요.');
  }
  const seen = new Set();
  const files = state.journal.map(file => {
    const permitted = file.launcher ? launcherPaths : tracked;
    const key = file.launcher ? 'oneclick/' + file.path : file.path;
    if (!permitted.has(file.path) || seen.has(key)) throw Error('지원하지 않는 백업 경로입니다.');
    seen.add(key);
    const original = read(at(backup, key));
    const target = at(file.launcher ? launcher : root, file.path);
    const current = hash(read(target));
    if (hash(original) !== file.before || (current !== file.before && current !== file.after)) {
      throw Error('백업 또는 현재 파일에 예상 밖 변경이 있습니다: ' + file.path);
    }
    return {target, original, current, before: file.before};
  });
  for (const file of files.reverse()) {
    if (file.current === file.before) continue;
    if (file.original === null) await fsp.unlink(file.target);
    else await atomicWrite(file.target, file.original);
  }
  for (const file of files) {
    if (hash(read(file.target)) !== file.before) throw Error('서버 파일 복원 검사에 실패했습니다.');
  }
  fs.renameSync(backup, backup + '-restored-' + randomUUID());
}

function requireExitedPid(contents) {
  const text = contents.toString('utf8').trim();
  const pid = Number(text);
  if (!/^[1-9][0-9]*$/.test(text) || !Number.isSafeInteger(pid) || pid > 0x7fffffff) {
    throw Error('서버 잠금에 올바른 PID가 없습니다. 잠금 파일을 보존하고 적용을 중단했습니다.');
  }
  try {
    process.kill(pid, 0);
  } catch (error) {
    if (error.code === 'ESRCH') return;
  }
  throw Error('서버 잠금의 PID ' + pid + '가 실행 중이거나 종료 여부를 확인할 수 없습니다. 잠금을 보존했습니다.');
}

async function reserveServerPort({host, port}) {
  const reservation = net.createServer(socket => socket.destroy());
  try {
    await new Promise((resolve, reject) => {
      reservation.once('error', reject);
      reservation.listen({host, port, exclusive: true}, resolve);
    });
  } catch (error) {
    const address = ' (HOST ' + host + ' / PORT ' + port + ')';
    if (error.code === 'EADDRINUSE') {
      throw Error('설정된 서버 포트를 다른 프로세스가 사용 중입니다' + address + '. 잠금 파일을 보존했습니다.');
    }
    throw Error('설정된 서버 포트를 확인할 수 없습니다' + address + ': ' + (error.code || '확인 실패') + '. 잠금 파일을 보존했습니다.');
  }
  return reservation;
}

function claimServerLock(lock) {
  const handle = fs.openSync(lock, 'wx', 0o600);
  try {
    fs.writeFileSync(handle, String(process.pid));
  } catch (error) {
    fs.closeSync(handle);
    fs.unlinkSync(lock);
    throw error;
  }
  return handle;
}

async function recoverServerLock(info, lock) {
  const guard = at(info.dataDir, 'server.lock-recovery');
  let guardHandle;
  try {
    guardHandle = fs.openSync(guard, 'wx', 0o600);
  } catch (error) {
    if (error.code !== 'EEXIST') throw error;
    throw Error('다른 패치가 서버 잠금을 확인 중이거나 이전 복구가 중단됐습니다.');
  }
  let reservation;
  try {
    const original = read(at(info.dataDir, 'server.lock'));
    if (original === null) return {handle: claimServerLock(lock)};
    requireExitedPid(original);
    // Test the address FLOW listens on, independently of its browser URL.
    reservation = await reserveServerPort(info);
    const current = read(at(info.dataDir, 'server.lock'));
    if (current === null) return {handle: claimServerLock(lock)};
    if (!current.equals(original)) throw Error('확인 중 서버 잠금이 바뀌었습니다. 서버 상태를 다시 확인하세요.');
    requireExitedPid(current);
    const archivedLock = lock + '.stale-' + randomUUID();
    fs.renameSync(lock, archivedLock);
    if (!read(archivedLock)?.equals(original)) {
      try {
        fs.linkSync(archivedLock, lock);
        fs.unlinkSync(archivedLock);
      } catch {
        throw Error('확인 중 서버 잠금이 바뀌었습니다. 자동 복원을 중단했습니다. 보존 위치: ' + archivedLock);
      }
      throw Error('확인 중 서버 잠금이 바뀌어 원래 잠금을 복원했습니다.');
    }
    return {handle: claimServerLock(lock), archivedLock};
  } finally {
    if (reservation) await new Promise(resolve => reservation.close(resolve));
    fs.closeSync(guardHandle);
    fs.unlinkSync(guard);
  }
}

async function withServerLock(info, task) {
  const lock = at(info.dataDir, 'server.lock');
  let handle;
  let archivedLock;
  try {
    handle = claimServerLock(lock);
  } catch (error) {
    if (error.code !== 'EEXIST') throw error;
    ({handle, archivedLock} = await recoverServerLock(info, lock));
  }
  const owner = String(process.pid);
  try {
    return {...await task(), ...(archivedLock ? {archivedLock} : {})};
  } finally {
    fs.closeSync(handle);
    if (read(lock)?.toString('utf8') === owner) fs.unlinkSync(lock);
  }
}

function requestAsset(info, relative) {
  return new Promise((resolve, reject) => {
    const url = new URL('/' + relative, info.origin);
    const client = url.protocol === 'https:' ? https : http;
    const req = client.get(url, requestOptions(info, 5000), res => {
      const digest = createHash('sha256');
      const html = relative === 'index.html' ? [] : null;
      let bytes = 0;
      res.on('data', chunk => {
        bytes += chunk.length;
        if (bytes > 3_000_000) req.destroy(Error('예상보다 큰 응답입니다.'));
        else if(html)html.push(chunk);
        else digest.update(chunk);
      });
      res.on('error', reject);
      res.on('end', () => {
      if(html)digest.update(Buffer.concat(html).toString('utf8').replace('<meta name="pt-server-mode" content="local-secure">','<meta name="pt-server-mode" content="standalone">'));
      resolve({status: res.statusCode, sha: digest.digest('hex')});
    });
    });
    req.on('error', reject);
    req.on('timeout', () => req.destroy(Error('서버 응답 시간이 초과됐습니다.')));
  });
}

async function run(mode, folder, base, stage=null) {
  const deployment=require('./release-gate.cjs').assertReady(__dirname,folder);
  const info = await inspect(folder);
  const root = info.folder;
  const backup = at(root, backupName);
  const running = Boolean(info.running || info.serverPid);
  const launcher = checkOneClick(root, base);
  if (mode === 'check') {const serverChanges=plan(root),baseline=baselineId(root),lp=launcherPlan(launcher,baseline,'check',stage);return {deployment,folder:root,running,oneClick:Boolean(launcher),alreadyApplied:serverChanges.length===0&&lp.files.length===0,matchedBaseline:baseline,targetUiRevision:manifest.design_revision,installerRevision:manifest.installerRevision,launcherState:lp.state,omittedDevelopmentFiles:[...optionalDevelopmentFiles].filter(file=>hash(read(at(root,file)))===null)};}
  if (mode === 'verify') {
    if (!info.running) throw Error('기존 방식으로 서버를 시작한 후 접속 검사를 실행하세요.');
    const assets = manifest.files.filter(file => file.path.startsWith('public/'));
    for (const file of assets) {
      const result = await requestAsset(info, file.path.slice('public/'.length));
      if (result.status !== 200 || result.sha !== file.after) {
        throw Error('서버에서 Fix67 화면 파일을 받지 못했습니다: ' + file.path);
      }
    }
    if (plan(root).length || launcherPlan(launcher,baselineId(root)).files.length) throw Error('원클릭 실행기가 이전 버전입니다. 서버와 함께 적용하세요.');
    return {origin: info.origin, assets: assets.length};
  }
  if (running) throw Error('기존 서버를 정상 종료한 후 실행하세요.');
  const {atomicWrite} = require(at(root, 'server/durable-io.cjs'));
  return withServerLock(info, async () => {
    if (mode === 'rollback') {
      await restore(root, backup, atomicWrite, launcher);
      return {folder: root, restored: true};
    }
    const serverChanges=plan(root);
    const files = [...serverChanges, ...launcherPlan(launcher,baselineId(root),'apply',stage).files];
    if (!files.length) return {folder: root, alreadyApplied: true};
    if (fs.existsSync(backup)) archiveRestoredBackup(root, backup, launcher);
    backupFiles(root, files, backup, launcher, info);
    try {
      for (const file of files) {
        const target = at(file.launcher ? launcher : root, file.path);
        if (hash(read(target)) !== file.before) throw Error('적용 중 서버 파일이 변경되었습니다: ' + file.path);
        fs.mkdirSync(path.dirname(target), {recursive: true});
        await atomicWrite(target, file.next);
      }
      for (const file of files) {
        if (hash(read(at(file.launcher ? launcher : root, file.path))) !== file.after) throw Error('적용 후 체크섬 검사 실패: ' + file.path);
      }
    } catch (error) {
      try {
        await restore(root, backup, atomicWrite, launcher);
      } catch (rollbackError) {
        throw Error(error.message + ' / 자동 복원 실패. 백업 보존: ' + rollbackError.message);
      }
      throw Error(error.message + ' / 기존 코드로 복원했습니다.');
    }
    return {folder: root, backup, files: files.length, oneClick: Boolean(launcher)};
  });
}

if (require.main === module) {
  const [mode, folder, base, stage, ...extra] = process.argv.slice(2);
  if (!['check', 'apply', 'verify', 'rollback'].includes(mode) || !folder || extra.length || (stage && !['check','apply'].includes(mode))) {
    console.error('사용법: node patch-server.cjs <check|apply|verify|rollback> <서버 폴더> [원클릭 설치 폴더]');
    process.exitCode = 1;
  } else {
    run(mode, folder, base, stage).then(result => console.log(JSON.stringify(result))).catch(error => {
      console.error(error.code === 'ENOENT' ? '서버 폴더 또는 필수 파일을 찾지 못했습니다. 실제 사용하는 서버 설치 폴더를 선택하세요.' : error.message);
      process.exitCode = 1;
    });
  }
}

module.exports={withServerLock,archiveRestoredBackup,launcherPlan,baselineId,plan,restore};
