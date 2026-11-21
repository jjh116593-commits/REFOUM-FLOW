"""Run the Mac shell/Node entry point in Linux PTY; NOT a macOS desktop test."""
import os, json, tempfile, shutil, urllib.request, http.cookiejar, socket
from pathlib import Path
import pexpect
ROOT = Path(__file__).resolve().parents[1]
BASE = 'http://localhost:8787'
checks=[]; processes=[]
password='reFOUM_TEST_ONLY_1'
tmp=Path(tempfile.mkdtemp(prefix='care mac 한글-'))
try:
    with socket.socket() as s:
        s.setsockopt(socket.SOL_SOCKET,socket.SO_REUSEADDR,1)
        s.bind(('127.0.0.1',8787))
    home=tmp/'가상 사용자';home.mkdir()
    install=tmp/'다운로드 경로'/'CARE-BOARD-MAC'
    shutil.copytree(ROOT,install,ignore=shutil.ignore_patterns('__pycache__','.env','CHECK_REPORT.json'))
    env=dict(os.environ)
    for k in ('APP_MODE','HOST','PORT','PUBLIC_ORIGIN','DATA_DIR','PT_DATA_KEY','LOCAL_AUTH_FILE','TLS_CERT','TLS_KEY','EXTERNAL_BACKUP_DIR'):
        env.pop(k,None)
    env['HOME']=str(home)
    data=home/'Library'/'Application Support'/'CARE-BOARD-MAC'/'data-secure'
    def spawn(root=install,args=()):
        c=pexpect.spawn('/bin/bash',[str(root/'CARE_BOARD_MAC.command'),'--no-browser',*args],cwd='/tmp',env=env,encoding='utf-8',timeout=20)
        processes.append(c)
        return c
    def stop(c):
        c.sendcontrol('c');c.expect(pexpect.EOF,timeout=20);c.close()
        assert c.exitstatus==0,(c.exitstatus,c.signalstatus)
    def login():
        jar=http.cookiejar.CookieJar();opener=urllib.request.build_opener(urllib.request.HTTPCookieProcessor(jar))
        r=opener.open(urllib.request.Request(BASE+'/api/auth/login',data=json.dumps({'email':'mac-admin','password':password}).encode(),headers={'X-Care-Version':json.loads((ROOT/'package.json').read_text())['version'],'Content-Type':'application/json','Origin':BASE}))
        assert r.status==200
        return opener
    def state(opener):return json.load(opener.open(BASE+'/api/state'))['state']
    # Actual Bash wrapper, cancellation and path handling.
    c=spawn();c.expect('시작 입력');c.sendline('취소');c.expect(pexpect.EOF);c.close()
    assert c.exitstatus==0 and not (install/'.env').exists() and not data.exists()
    checks.append('First-run cancellation leaves config and patient directory absent')
    c=spawn();c.expect('시작 입력');c.sendline('시작');c.expect('관리자 아이디');c.sendline('mac-admin');c.expect('관리자 비밀번호');c.sendline(password);c.expect('비밀번호 다시 입력');c.sendline(password);c.expect('ENCRYPTED LOCAL running');
    assert str(data) in (install/'.env').read_text()
    assert (data/'accounts.json').exists() and (data/'board.enc').exists()
    checks.append('Single Mac command: first-run consent, automatic preflight, vault creation, real server start from Korean/spaced path')
    op=login();s=state(op);assert len(s['beds'])==8 and not s['patients']
    command={'type':'ADMIT','bedId':'bed-1','chart':'000MAC-TEST','name':'맥가상환자','body':'우측 어깨','therapies':[{'therapyId':'heat','seconds':60}]}
    r=op.open(urllib.request.Request(BASE+'/api/command',data=json.dumps({'command':command,'revision':s['revision']}).encode(),headers={'X-Care-Version':json.loads((ROOT/'package.json').read_text())['version'],'Content-Type':'application/json','Origin':BASE}));assert r.status==200
    assert state(op)['patients'][0]['chart']=='000MAC-TEST'
    raw=(data/'board.enc').read_text();assert '맥가상환자' not in raw and '000MAC-TEST' not in raw
    assert password not in (data/'accounts.json').read_text()
    checks.append('Real login/HTTP admission persists an encrypted leading-zero chart record; no plaintext password')
    duplicate=spawn();duplicate.expect('먼저 서버를 종료');duplicate.expect(pexpect.EOF);duplicate.close();assert duplicate.exitstatus==1
    assert state(op)['patients'][0]['name']=='맥가상환자'
    checks.append('Second launcher refuses to start while first server is live and does not kill it')
    stop(c);assert not (data/'server.lock').exists()
    assert any(x.name.startswith('shutdown-') for x in (data/'backups').glob('*.enc'))
    checks.append('Control+C performs graceful server save, shutdown snapshot and lock release')
    c=spawn();c.expect('저장소 잠금 해제');c.sendline(password);c.expect('ENCRYPTED LOCAL running');op=login();assert state(op)['patients'][0]['chart']=='000MAC-TEST';stop(c)
    checks.append('Second run skips setup, unlocks original vault, and restores exact persisted record')
    moved=tmp/'새 폴더'/'CARE-BOARD-MAC';shutil.copytree(install,moved,ignore=shutil.ignore_patterns('.env','CHECK_REPORT.json','__pycache__'))
    c=spawn(moved);c.expect('기존 계정·기록');c.expect('시작 입력');c.sendline('시작');c.expect('저장소 잠금 해제');c.sendline(password);c.expect('ENCRYPTED LOCAL running');op=login();assert state(op)['patients'][0]['name']=='맥가상환자';stop(c)
    checks.append('Newly extracted program folder reuses stable Application Support data after explicit confirmation')
finally:
    for c in processes:
        if c.isalive():c.terminate(force=True)
    shutil.rmtree(tmp,ignore_errors=True)
report={'scope':'Linux Bash + PTY + real Node HTTP server/filesystem. No actual macOS Finder/Terminal/audio test.','passed':len(checks),'checks':checks}
(ROOT/'docs/mac-launcher-results.json').write_text(json.dumps(report,ensure_ascii=False,indent=2))
print(json.dumps(report,ensure_ascii=False,indent=2))
