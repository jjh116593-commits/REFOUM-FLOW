from pathlib import Path
import subprocess
import shutil
import sys

root = Path(__file__).resolve().parents[1]
target = Path(sys.argv[1])
target.mkdir()
archive = subprocess.check_output(['git','archive','--format=tar','ee15a12602182643555338d4923c9cb9f2025073'], cwd=root)
subprocess.run(['tar','-xf','-','-C',str(target)],input=archive,check=True)
shutil.copytree(root/'node_modules',target/'node_modules')
for command in ([sys.executable,'scripts/materialize-build-assets.py'],['node','scripts/build.cjs'],[sys.executable,'scripts/sync-v149.py']):
    subprocess.run(command,cwd=target,check=True)
