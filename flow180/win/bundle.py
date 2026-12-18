"""Package an original 1.8.0 payload and the separately verified Windows receiver."""
from pathlib import Path
from zipfile import ZipFile, ZIP_DEFLATED, ZipInfo
import sys, hashlib
root=Path(__file__).resolve().parent
stage=Path(sys.argv[1])
payload=stage/'release/FLOW_1.8.0'
sha=lambda b:hashlib.sha256(b).hexdigest()
dist={p.relative_to(payload).as_posix():p.read_bytes() for p in payload.rglob('*') if p.is_file()}
assert dist.pop('SHA256SUMS.txt')==(root/'expected.txt').read_bytes()
assert {name:sha(data) for name,data in dist.items()}=={n:d for d,n in (x.split('  ',1) for x in (root/'expected.txt').read_text('utf-8').splitlines())}
# A server-only 1.8.0 backup predates a separately applied native fix.
# Accept only the two shipped binaries and a matching receipt with no other changes.
script=dist['install.cjs'].decode()
old='   check(exeHash&&receipt.exe?.toLowerCase()===exeHash'
assert script.count(old)==1
script=script.replace(old,"""   if(saved && receipt.release==='1.9.173' && receipt.nativeFileVersion==='1.9.173.0' &&
       receipt.nativeRevision==='workflow-173' && receipt.exe?.toLowerCase()!==exeHash){
    const fixedName=stat(at(app,'reception-profile.txt'))?'468a817784f6256ed33eb9c88acb6d03ea16ec1e126326451a957111d6ed3532':'690135356f06a7bcc0abd9e92a34706863dd34a6685a56eb466e20f102196639';
    const live=read(at(app,name));
    const expected={...receipt,controller:hash(next),exe:fixedName,nativeFileVersion:'1.9.173.1',nativeRevision:'workflow-173-signal.1'};
    check(exeHash===fixedName&&live&&require('node:util').isDeepStrictEqual(json(live),expected),'시그널 앱과 설치 확인 정보가 일치하지 않습니다.');
    add('app',name,prior,live);
    items[items.length-1].nativeUpdated=true;
    count++;
    continue;
   }
"""+old)
guard="  if(restore)check(saved,"
assert script.count(guard)==1
script=script.replace(guard,"  if(restore)check(!items.some(i=>i.nativeUpdated),'먼저 02_RESTORE_SIGNAL.cmd로 Windows 앱을 복원하세요.');\n"+guard)
new=script.encode()
dist['update.ps1']=dist['update.ps1'].replace(sha(dist['install.cjs']).encode(),sha(new).encode())
dist['install.cjs']=new
assert sha(new).encode() in dist['update.ps1']
def windows(name):
    return (root/name).read_text(encoding='utf-8-sig').replace('\n','\r\n').encode('utf-8-sig')
out={'server/'+n:b for n,b in dist.items() if n not in ('README-KO.txt','01_APPLY.cmd','02_ROLLBACK.cmd','03_CHECK.cmd')}
out['SIGNAL-180.exe']=(stage/'SIGNAL-180.exe').read_bytes()
out['README-KO.txt']=windows('README-KO.txt')
out['run.ps1']=windows('run.ps1').replace(b'EXE_SHA',sha(out['SIGNAL-180.exe']).encode()).replace(b'PS_SHA',sha(dist['update.ps1']).encode())
for name,mode in [('01_APPLY','apply'),('02_RESTORE_SIGNAL','app-rollback'),('03_CHECK','check'),('04_RESTORE_SERVER','server-rollback'),('05_SIGNAL_ONLY','app-only')]:
    cmd=dist['01_APPLY.cmd'].replace(b'update.ps1',b'run.ps1').replace(b'-Mode apply',b'-Mode '+mode.encode())
    out[name+'.cmd']=cmd
out['SHA256SUMS.txt']=''.join(sha(data)+'  '+n+'\n' for n,data in sorted(out.items())).encode('ascii')
archive=stage/'REFOUM_FLOW_v1.8.0_Windows_Update.zip'
with ZipFile(archive,'w') as z:
    for name,body in sorted(out.items()):
        z.writestr(ZipInfo('FLOW_1.8.0/'+name,(2026,12,18,0,0,0)),body,compress_type=ZIP_DEFLATED,compresslevel=9)
with ZipFile(archive) as z:
    assert z.testzip() is None and len(z.namelist())==len(out)
print('Distribution SHA256',sha(archive.read_bytes()),archive.stat().st_size)
print('Updater SHA256',sha(out['SIGNAL-180.exe']))
