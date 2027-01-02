"""Build an isolated 196 test runtime on a clean, full checkout. No publication."""
import json, os, shutil, subprocess, sys
from pathlib import Path

here=Path(__file__).resolve().parent
base=here.parent/'validation195'
tmp=Path(os.environ['RUNNER_TEMP'])
stage=tmp/'part195'
runtime=tmp/'runtime196'
proof=tmp/'reports196'
def run(*args):
    subprocess.run(list(map(str,args)),check=True)

def prepare():
    proof.mkdir()
    run(sys.executable,base/'harness.py')
    run(sys.executable,'validation194/prepare.py','releases/v1.9.193',stage)
    run(sys.executable,base/'ui/windows.py',stage)
    run('node',base/'ui/apply.cjs',stage/'runtime')
    run('node',base/'acceptance/complete.cjs',stage/'runtime')
    run('node',here/'apply.cjs',stage/'runtime',runtime,proof/'delta.json')
    shutil.copytree(here.parent/'validation194/integration',runtime/'qa')
    fixture=runtime/'qa/admission194.test.cjs'
    existing=fixture.read_text()
    token="return {rf,alerts,speech,"
    assert existing.count(token)==1
    fixture.write_text(existing.replace(token,"return {window196:window,rf,alerts,speech,")+(here/'tabs.inc').read_text())
    for name in ['browser.py','admission-browser.py','simulation.cjs']:
        src={'browser.py':base/'ui/browser.py','simulation.cjs':base/'clinic/simulation.cjs'}.get(name,base/name)
        txt=src.read_text(encoding='utf-8-sig').replace('1.9.195','1.9.196')
        if name=='admission-browser.py':
            key="   info(d,'desk-rec');info(a,'flow')"
            assert txt.count(key)==1
            txt=txt.replace(key,key+'\n'+(here/'browser_cases.py.inc').read_text())
        (tmp/name).write_text(txt)
    run('node','--test',*sorted((runtime/'qa').glob('*.test.cjs')),here/'reliability.test.cjs',base/'regression195.cjs',tmp/'simulation.cjs')

def suite():
    # Generate archived fixtures with the unchanged 195 installer. Only overlay tested
    # 196 files into the private test worktree. The 195 preflight is not a 196 install.
    script=(base/'functional.py').read_text()
    marker="log=out/'server-web-regression.txt'"
    assert script.count(marker)==1
    a,b=script.split(marker)
    code="""
runtime196=Path(os.environ['RF_RUNTIME'])
for name in json.loads((Path(os.environ['RUNNER_TEMP'])/'reports196/delta.json').read_text()):
    shutil.copyfile(runtime196/name,target/name)
for fixture in (target/'tests').glob('*.test.cjs'):
    data=fixture.read_bytes()
    if b'1.9.195' in data:fixture.write_bytes(data.replace(b'1.9.195',b'1.9.196'))
"""
    b=b.replace("shutil.copytree(payload/'public'","shutil.copytree(runtime196/'public'").replace("'1.9.195'","'1.9.196'").replace("(payload/'public/index.html')","(runtime196/'public/index.html')")
    file=here/'functional196.py'
    file.write_text(a+code+marker+b)
    run(sys.executable,file,tmp/'full196',proof/'regression')

if __name__=='__main__':
    if not __debug__:raise RuntimeError("Assertions required")
    os.environ['RF_RUNTIME']=str(runtime)
    {'prepare':prepare,'suite':suite}[sys.argv[1]]()
