"""POSIX PTY verification of actual Node launcher. Windows CMD/macOS launcher NOT tested here."""
import os, json, tempfile, shutil
from pathlib import Path
import pexpect
ROOT=Path(__file__).resolve().parents[1]
def run():
 d=tempfile.mkdtemp(prefix='pt-launcher-');env={**os.environ,'DATA_DIR':d,'PORT':'8801','HOST':'127.0.0.1','PUBLIC_ORIGIN':'http://localhost:8801'};env.pop('APP_MODE',None)
 passw='SyntheticLauncher-2026!';checks=[];procs=[]
 def spawn(args):
  c=pexpect.spawn('node',args,cwd=str(ROOT),env=env,encoding='utf-8',timeout=10);procs.append(c);return c
 try:
  c=spawn(['scripts/launch.cjs']);c.expect('관리자 아이디');c.sendline('test-admin');c.expect('관리자 비밀번호');c.sendline(passw);c.expect('비밀번호 다시 입력');c.sendline(passw);c.expect('ENCRYPTED LOCAL running');checks.append('First-run PTY setup creates vault and starts authenticated server');c.sendcontrol('c');c.expect(pexpect.EOF)
  cfg=json.loads((Path(d)/'accounts.json').read_text());assert cfg['users'][0]['username']=='test-admin' and passw not in json.dumps(cfg);assert (Path(d)/'board.enc').exists();checks.append('Launcher uses encrypted on-disk state and stores no plaintext login password')
  c=spawn(['scripts/launch.cjs','--add-user']);c.expect('관리자 비밀번호');c.sendline(passw);c.expect('새 직원 로그인 아이디');c.sendline('staff-test');c.expect('직원 비밀번호');c.sendline('SyntheticStaff-2026!');c.expect('직원 계정 생성 완료');c.expect(pexpect.EOF);assert len(json.loads((Path(d)/'accounts.json').read_text())['users'])==2;checks.append('Owner can add a separate staff login through the launcher')
  c=spawn(['scripts/launch.cjs']);c.expect('관리자 비밀번호');c.sendline(passw);c.expect('ENCRYPTED LOCAL running');c.sendcontrol('c');c.expect(pexpect.EOF);checks.append('Subsequent launch unlocks existing encrypted data without first-run reset')
 finally:
  for c in procs:
   if c.isalive():c.terminate(force=True)
  shutil.rmtree(d,ignore_errors=True)
 (ROOT/'docs/launcher-results.json').write_text(json.dumps({'scope':'Linux PTY with actual Node process; not Windows/macOS desktop execution','passed':len(checks),'checks':checks},ensure_ascii=False,indent=2))
 print(json.dumps({'passed':len(checks)}))
run()
