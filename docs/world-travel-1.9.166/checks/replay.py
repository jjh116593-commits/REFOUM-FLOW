"""Exercise the web app using the v1.9.166 change set and a fresh, isolated database."""
from pathlib import Path
import hashlib, json, os, shutil, subprocess, sys, tempfile, zipfile

if not __debug__:
    raise RuntimeError("Keep Python assertions enabled.")
HERE=Path(__file__).resolve().parent
ROOT=Path(sys.argv[1]).resolve()
OUT=Path(sys.argv[2]).resolve()
OUT.mkdir(parents=True,exist_ok=False)
OLD="ee15a12602182643555338d4923c9cb9f2025073"
APP=ROOT/'validation166'
previous=ROOT/'releases/v1.9.165/REFOUM_FLOW_v1.9.165_Update.zip'

def digest(file):
    return hashlib.sha256(file.read_bytes()).hexdigest() if file.exists() else None

def run(*cmd,cwd=ROOT,**kwargs):
    subprocess.run(cmd,cwd=cwd,check=True,**kwargs)

assert digest(previous)=="121fb1cf1b6260ddfc15d13028b2a91ca7b526074524efd7e9604614fe4fb90f"
with tempfile.TemporaryDirectory(prefix='flow-166-') as d:
    work=Path(d)
    env=dict(os.environ, TMPDIR=d, TEMP=d, TMP=d, PYTHONUTF8='1')
    runtime=work/'app'
    run('git','archive','--format=zip','-o',work/'base.zip',OLD)
    with zipfile.ZipFile(work/'base.zip') as bundle:
        bundle.extractall(runtime)
    with zipfile.ZipFile(previous) as bundle:
        for n in bundle.namelist():
            if n.startswith('FLOW_1.9.165/files/'):
                bundle.extract(n,work)
    shutil.copytree(work/'FLOW_1.9.165/files',runtime,dirs_exist_ok=True)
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
    run('node',APP/'travel.test.cjs',runtime)
    run('node',HERE/'checkpoints.cjs',runtime)
    test=runtime/'ui166'
    test.mkdir()
    for file in ['preview.cjs','ui.py','test-restart.py','resume-test.cjs','workflow.py']:
        shutil.copyfile(HERE/file,test/file)
    for suite in ['compare', 'toolbar', 'row', 'flow', 'clinical', 'therapy', 'profiles', 'goqa', 'puzzles', 'match', 'signal', 'party', 'routes', 'sizes']:
        print('Running',suite,flush=True)
        run(sys.executable,'-u',test/'ui.py',OUT/suite,suite,cwd=runtime,env=env)
    run(sys.executable,'-u',test/'test-restart.py',OUT/'restart',cwd=runtime,env=env)
    run(sys.executable,'-u',test/'workflow.py',OUT/'work',cwd=runtime,env=env)
    with (OUT/'simulation.json').open('w',encoding='utf8') as results:
        run('node',HERE/'simulate.cjs',runtime/'server/travel.cjs','10000',stdout=results)
    assert_payload()
print('PASS all UI scenarios and',len(delta),'FLOW file digests')
