"""Run the complete server and web suite with the candidate runtime and its versioned fixtures."""
from pathlib import Path
import hashlib
import json
import os
import shutil
import subprocess
import sys
import zipfile

root=Path(__file__).resolve().parents[1]
target=Path(sys.argv[1]).resolve()
out=Path(sys.argv[2]).resolve()
out.mkdir(parents=True,exist_ok=True)
commit=subprocess.check_output(['git','rev-parse','HEAD'],cwd=root,text=True).strip()
subprocess.run(['git','worktree','add','--detach',str(target),'ee15a12602182643555338d4923c9cb9f2025073'],cwd=root,check=True)
os.environ['GITHUB_SHA']=commit
extract=out.parent/'candidate153'
subprocess.run([sys.executable,str(root/'validation153/prepare.py'),str(root/'releases/v1.9.152'),str(extract)],check=True)
payload=extract/'FLOW_1.9.153/files'
shutil.copytree(payload,target,dirs_exist_ok=True)
patch=root/'validation151/functional-fixtures.patch'
subprocess.run(['git','apply','--whitespace=nowarn',str(patch)],cwd=target,check=True)
for fixture in (target/'tests').glob('*.test.cjs'):
    data=fixture.read_bytes()
    if b'1.9.151' in data: fixture.write_bytes(data.replace(b'1.9.151',b'1.9.153'))
for command in (['npm','ci','--ignore-scripts','--no-audit','--no-fund'],[sys.executable,'scripts/materialize-build-assets.py']):
    subprocess.run(command,cwd=target,check=True)
log=out/'server-web-regression.txt'
with log.open('w') as stream:
    done=subprocess.run(['node','--test','--test-concurrency=4',*sorted(str(p) for p in (target/'tests').glob('*.test.cjs'))],cwd=target,stdout=stream,stderr=subprocess.STDOUT)
lines=log.read_text().splitlines()
for line in lines:
    if line.startswith(('✖','ℹ pass','ℹ fail','ℹ skipped')):
        print(line)
done.check_returncode()
(out/'functional-evidence.json').write_text(json.dumps({'commit':commit,'candidateSha256':hashlib.sha256((payload/'public/index.html').read_bytes()).hexdigest(),'logSha256':hashlib.sha256(log.read_bytes()).hexdigest(),'exitCode':0}))

