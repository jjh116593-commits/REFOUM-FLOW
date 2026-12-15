"""Exercise the web app using the v1.9.165 change set and a fresh, isolated database."""
from pathlib import Path
import hashlib, json, os, shutil, subprocess, sys, tempfile, zipfile

if not __debug__:
    raise RuntimeError("Keep Python assertions enabled.")
HERE=Path(__file__).resolve().parent
ROOT=Path(sys.argv[1]).resolve()
OUT=Path(sys.argv[2]).resolve()
OUT.mkdir(parents=True,exist_ok=False)
OLD="ee15a12602182643555338d4923c9cb9f2025073"
APP=ROOT/'validation165'
previous=ROOT/'releases/v1.9.164/REFOUM_FLOW_v1.9.164_Update.zip'

def digest(file):
    return hashlib.sha256(file.read_bytes()).hexdigest() if file.exists() else None

def run(*cmd,cwd=ROOT,**kwargs):
    subprocess.run(cmd,cwd=cwd,check=True,**kwargs)

assert digest(previous)=="0895115a39a258260d67735f721fde3e8615207206d168da0ec02ce76697700e"
with tempfile.TemporaryDirectory(prefix='flow-165-') as d:
    work=Path(d)
    env=dict(os.environ, TMPDIR=d, TEMP=d, TMP=d, PYTHONUTF8='1')
    runtime=work/'app'
    run('git','archive','--format=zip','-o',work/'base.zip',OLD)
    with zipfile.ZipFile(work/'base.zip') as bundle:
        bundle.extractall(runtime)
    with zipfile.ZipFile(previous) as bundle:
        for n in bundle.namelist():
            if n.startswith('FLOW_1.9.164/files/'):
                bundle.extract(n,work)
    shutil.copytree(work/'FLOW_1.9.164/files',runtime,dirs_exist_ok=True)
    delta=json.loads((APP/'delta.json').read_text(encoding='utf8'))['flow']
    for name,item in delta.items():
        path=runtime/name
        assert path.resolve().is_relative_to(runtime)
        assert digest(path)==item['before'],name
        path.parent.mkdir(parents=True,exist_ok=True)
        shutil.copyfile(APP/'changed'/name,path)
        assert digest(path)==item['after'],name
    def assert_payload():
        for name,item in delta.items():
            assert digest(runtime/name)==item['after'],name
    run('npm','ci','--prefer-offline','--ignore-scripts','--no-audit','--no-fund',cwd=runtime)
    run(sys.executable,'scripts/materialize-build-assets.py',cwd=runtime)
    assert_payload()
    run('node','--test',APP/'mini.test.cjs')
    run('node',HERE/'verify-sudoku.cjs',runtime/'public/fix67/mini/rules.js')
    test=runtime/'ui165'
    test.mkdir()
    for f in ['preview.cjs','games.py','workflow.py']:
        shutil.copyfile(HERE/f,test/f)
    for suite in ['goqa','puzzles','match','clinical','therapy','profiles']:
        print('Running',suite,flush=True)
        run(sys.executable,'-u',test/'games.py',OUT/'games',suite,cwd=runtime,env=env)
    run(sys.executable,'-u',test/'workflow.py',OUT/'work',cwd=runtime,env=env)
    assert_payload()
print('PASS all UI scenarios and 49 FLOW file digests')
