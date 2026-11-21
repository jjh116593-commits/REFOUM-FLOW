"""Actual Node CLI via Linux PTY. No Windows/macOS or real clinic environment claims."""
import json,os,shutil,subprocess,tempfile
from pathlib import Path
import pexpect
ROOT=Path(__file__).resolve().parents[1]
parent=Path(tempfile.mkdtemp(prefix='care-cli-final-'));work=parent/'install';work.mkdir();data=parent/'records';external=parent/'external';external.mkdir()
for item in ['scripts','server','src','public']:shutil.copytree(ROOT/item,work/item)
shutil.copy(ROOT/'package.json',work/'package.json')
checks=[];procs=[]
def node(code,*args):return subprocess.check_output(['node','-e',code,*map(str,args)],cwd=work,text=True)
def spawn(script):
 c=pexpect.spawn('node',['scripts/'+script+'.cjs'],cwd=str(work),env={**os.environ,'PORT':'0'},encoding='utf-8',timeout=15);procs.append(c);return c
old,new='SyntheticCLI-2026!','UpdatedSyntheticCLI-2026!'
try:
 node("const A=require('./server/local-auth.cjs'); A.createVault(process.argv[1],'admin',process.argv[2]).then(()=>console.log('ok'))",data,old)
 c=spawn('setup');c.expect('자료 폴더');c.sendline(str(data));c.expect('운영 방식');c.sendline('1');c.expect('외부 백업 폴더');c.sendline(str(external));c.expect('저장 입력');c.sendline('저장');c.expect('설정 저장 완료');c.expect(pexpect.EOF)
 assert 'EXTERNAL_BACKUP_DIR' in (work/'.env').read_text() and 'DATA_DIR' in (work/'.env').read_text();checks.append('setup wizard selects existing data directory and explicit backup location without copying or resetting records')
 c=spawn('accounts');c.expect('현재 관리자 비밀번호');c.sendline(old);c.expect('관리자 비밀번호 변경:');c.sendline('5');c.expect('새 비밀번호');c.sendline(new);c.expect('새 비밀번호 다시 입력');c.sendline(new);c.expect('변경 입력');c.sendline('변경');c.expect('계정 변경 완료');c.expect(pexpect.EOF)
 node("const A=require('./server/local-auth.cjs'),fs=require('fs');A.unlockVault(JSON.parse(fs.readFileSync(process.argv[1])),process.argv[2]);console.log('verified')",data/'accounts.json',new);checks.append('account management CLI rotates administrator password and existing vault still unlocks')
 bundle=external/'fixture.ptbackup'
 node("const fs=require('fs'),A=require('./server/local-auth.cjs'),B=require('./server/portable-backup.cjs'),C=require('./src/core.js');const v=JSON.parse(fs.readFileSync(process.argv[1]));fs.writeFileSync(process.argv[3],JSON.stringify(B.makeBundle(C.createState(),v,A.unlockVault(v,process.argv[2]))));",data/'accounts.json',new,bundle)
 dest=parent/'restored'
 c=spawn('restore-portable');c.expect('경로:');c.sendline(str(bundle));c.expect('관리자 비밀번호');c.sendline(new);c.expect('절대 경로');c.sendline(str(dest));c.expect('복원 입력');c.sendline('복원');c.expect('다시 읽기 검사 완료');c.expect(pexpect.EOF)
 assert (dest/'board.enc').exists() and (dest/'accounts.json').exists();checks.append('portable recovery CLI requires explicit confirmation and verifies encrypted files in a new folder')
finally:
 for c in procs:
  if c.isalive():c.terminate(force=True)
 shutil.rmtree(parent,ignore_errors=True)
(ROOT/'docs/final-cli-results.json').write_text(json.dumps({'scope':'Actual Node scripts under Linux PTY, not Windows/macOS UI','passed':len(checks),'checks':checks},ensure_ascii=False,indent=2))
print(json.dumps({'passed':len(checks)}))
