"""Build a standalone server-side update from the exact signed-off 173 file inventory."""
from pathlib import Path
import hashlib, json, re, sys, zipfile
root=Path(__file__).resolve().parent
original=root.parent/'releases/v1.9.173/REFOUM_FLOW_v1.9.173_Update.zip'
sha=lambda b:hashlib.sha256(b).hexdigest()
if sha(original.read_bytes())!='41d7f82b45a02d382ace9f5f676cc365a3e97cadeeb047476b17fa88e1c8634e':
    raise ValueError('173 source hash')
base='FLOW_1.9.173/'
target=Path(sys.argv[1])
target.mkdir(parents=True,exist_ok=True)
out=target/'REFOUM_FLOW_v1.8.0_Server_Update.zip'
payload={}
spec={'files':{},'controllers':{}}
with zipfile.ZipFile(original) as release:
    for name in sorted(p.relative_to(root/'changed').as_posix() for p in (root/'changed').rglob('*') if p.is_file()):
        data=(root/'changed'/name).read_bytes()
        if not data:raise ValueError(name)
        payload['files/'+name]=data
        spec['files'][name]=[None if name in {'server/work-focus.cjs','server/operations180.cjs','public/flow180.js','public/flow180.css'} else sha(release.read(base+'files/'+name)),sha(data)]
    for source in ('controllers/current.cjs','NativeHost/WindowsApp/server-start.cjs'):
        ctl=release.read(base+source)
        group=re.search(rb'const RELEASE_173_FILES=(\{[^\r\n]+\});',ctl)
        pins=json.loads(group[1])
        for name,(before,after) in spec['files'].items():
            if pins.get(name)!=before:raise ValueError('controller '+name)
            pins[name]=after
        encoded=json.dumps(pins,separators=(',',':'),ensure_ascii=False).encode()
        updated=ctl[:group.start(1)]+encoded+ctl[group.end(1):]
        spec['controllers'][sha(ctl)]=sha(updated)
        payload['pins/'+sha(ctl)+'.cjs']=updated
spec['bases']=[json.loads((root/f'prior-173-{v}.json').read_bytes()) for v in (2,3)]
for prior in spec['bases']:
    if not set(prior['files'])<=set(spec['files']) or set(prior['controllers'])!=set(spec['controllers']):raise ValueError('baseline')
script=(root/'install.cjs').read_text(encoding='utf-8')
assert script.count('/*RELEASE*/null')==1
payload['install.cjs']=script.replace('/*RELEASE*/null',json.dumps(spec,indent=2)).encode()
def windows(name):
    return (root/name).read_text(encoding='utf-8-sig').replace('\n','\r\n').encode('utf-8-sig')
for name in ('README-KO.txt','update.ps1'):payload[name]=windows(name)
payload['update.ps1']=payload['update.ps1'].replace(b'INSTALL_HASH',sha(payload['install.cjs']).encode())
for i,verb in enumerate(('apply','rollback','check'),1):
    text=r'''@echo off
setlocal
cd /d "%~dp0"
"%SystemRoot%\System32\WindowsPowerShell\v1.0\powershell.exe" -NoLogo -NoProfile -ExecutionPolicy Bypass -File "%~dp0update.ps1" -Mode MODE
set "FLOW_RESULT=%ERRORLEVEL%"
echo.
pause
exit /b %FLOW_RESULT%
'''.replace('MODE',verb)
    payload['%02d_%s.cmd'%(i,verb.upper())]=text.replace('\n','\r\n').encode('ascii')
payload['SHA256SUMS.txt']=''.join(sha(b)+'  '+n+'\n' for n,b in sorted(payload.items())).encode()
with zipfile.ZipFile(out,'w',compression=zipfile.ZIP_DEFLATED,compresslevel=9) as z:
    for name,b in sorted(payload.items()):
        info=zipfile.ZipInfo('FLOW_1.8.0/'+name,(2026,12,18,0,0,0))
        info.create_system=3  # match the ZIP metadata of the shipped build on all hosts
        z.writestr(info,b,compress_type=zipfile.ZIP_DEFLATED,compresslevel=9)
with zipfile.ZipFile(out) as z:
    assert z.testzip() is None and len(z.namelist())==len(payload)
print(sha(out.read_bytes()),out,out.stat().st_size)
