"""Bind approval to the actual Windows builds, tested inventories and same-commit reports."""
import hashlib
import json
import os
from pathlib import Path
import shutil
import sys
import zipfile

extracted,report,out=map(Path,sys.argv[1:])
if sys.platform!='win32' or os.getenv('GITHUB_REPOSITORY')!='jjh116593-commits/REFOUM-FLOW':
    raise SystemExit('Requires the project Windows acceptance run')
def read(file):
    return json.loads(file.read_text(encoding='utf-8-sig'))
def sha(file):
    return hashlib.sha256(file.read_bytes()).hexdigest()
def sums(root):
    lines=[sha(p)+'  '+p.relative_to(root).as_posix() for p in sorted(root.rglob('*')) if p.is_file() and p!=root/'SHA256SUMS.txt']
    (root/'SHA256SUMS.txt').write_bytes(('\n'.join(lines)+'\n').encode())
def inventory(root):
    lines=(root/'SHA256SUMS.txt').read_text(encoding='utf-8').splitlines()
    bound=sorted(row for row in lines if Path(row[66:]).name not in ['SHA256SUMS.txt','RELEASE_APPROVAL.json'])
    return hashlib.sha256(('\n'.join(bound)+'\n').encode()).hexdigest()
commit=os.environ['GITHUB_SHA']
run=os.environ['GITHUB_RUN_ID']
flow=extracted/'FLOW_1.9.154'
staff=extracted/'SIGNAL_1.9.154'
proofs={}
def proof(rel):
    file=report/rel
    proofs[rel]=sha(file)
    return read(file)
f=proof('functional-evidence.json')
assert f['commit']==commit and f['exitCode']==0 and f['logSha256']==sha(report/'server-web-regression.txt')
assert f['candidateSha256']==sha(flow/'files/public/index.html')
paths=[143,144,145,146,148,149,151,152,153]
for n in paths:
    assert proof(f'staff-v{n}-update-result.json')['passed']
    if n!=146:
        b=proof(f'baseline-{n}-result.json')
        assert b['checked'] and b['rollback'] and b['mixedVersions']
assert proof('first-frame-staff/first-paint-and-queue.json')['passed']
assert proof('standalone-result.json')['passed']
assert proof('oneclick/result.json')['savedCredentialLaunches']==2
for side in ['connected-server','connected-staff']:
    assert proof(f'{side}/workspace-result.json')['passed']
    assert proof(f'{side}/duplicate-call-result.json')['passed']
    proofs[f'{side}/result.txt']=sha(report/side/'result.txt')
cycle=proof('candidate-cycles.json')
assert cycle['exitCode']==0 and cycle['commit']==commit and cycle['sha256']==sha(report/'candidate-cycles.txt')
builds=proof('native-builds.json')
assert len(builds)==2 and all(b['assemblyName']=='REFOUM-Flow-Unified' and b['fileVersion']=='1.9.154.0' for b in builds)
checks='functional runtime popup webview minimized oneclick integrated-cycle staff-cycle staff-legacy-cycle preservation failure-recovery lunch lunch-map-link mixed-versions all-baselines roulette managed-stop reboot-lock'.split()
approval=dict(schema=1,version='1.9.154',platform='win32',sourceCommit=commit,runUrl=f'https://github.com/jjh116593-commits/REFOUM-FLOW/actions/runs/{run}',checks=dict.fromkeys(checks,'pass'),builds=builds,evidenceSha256=proofs,windowsProductionBaselines=paths)
out.mkdir(exist_ok=False,parents=True)
for package in [staff,flow]:
    tested=(report/(package.name+'.inventory')).read_text().strip()
    assert tested==inventory(package) and read(package/'SOURCE_INFO.json')['sourceCommit']==commit
    if package==flow:
        shutil.copyfile(staff/'RELEASE_APPROVAL.json',flow/'NativeHost/RELEASE_APPROVAL.json')
        shutil.copyfile(staff/'SHA256SUMS.txt',flow/'NativeHost/SHA256SUMS.txt')
    (package/'RELEASE_APPROVAL.json').write_bytes((json.dumps(dict(approval,inventorySha256=tested),indent=2)+'\n').encode())
    sums(package)
    assert tested==inventory(package)
    name='REFOUM_SIGNAL_v1.9.154_Install_Update.zip' if package==staff else 'REFOUM_FLOW_v1.9.154_Update.zip'
    with zipfile.ZipFile(out/name,'w',zipfile.ZIP_DEFLATED) as z:
        for file in sorted(package.rglob('*')):
            if file.is_file():z.write(file,package.name+'/'+file.relative_to(package).as_posix())
(out/'SHA256SUMS.txt').write_bytes(''.join(sha(p)+'  '+p.name+'\n' for p in sorted(out.glob('*.zip'))).encode())

