from pathlib import Path
import sys,subprocess,shutil
r=Path(__file__).resolve().parents[1];out=Path(sys.argv[1]);out.mkdir(parents=True,exist_ok=True)
a=subprocess.check_output(['git','archive','--format=tar','c24840344e2bdb83c62bb04d6bc3a9716e02027c'],cwd=r);subprocess.run(['tar','-xf','-','-C',str(out)],input=a,check=True)
shutil.copytree(r/'node_modules',out/'node_modules',dirs_exist_ok=True)
subprocess.run([sys.executable,'scripts/materialize-build-assets.py'],cwd=out,check=True)
subprocess.run(['node','scripts/build.cjs'],cwd=out,check=True)
subprocess.run([sys.executable,'scripts/sync-v148.py'],cwd=out,check=True)
