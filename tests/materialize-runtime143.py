from pathlib import Path
import shutil,subprocess,sys
root=Path(__file__).resolve().parents[1];out=Path(sys.argv[1]);out.mkdir(parents=True,exist_ok=True)
for name in ['src','server','scripts','public','node_modules']:
 shutil.copytree(root/name,out/name,dirs_exist_ok=True)
for folder in ['runtime142','flow143/files']:shutil.copytree(root/'tests/fixtures/v143'/folder,out,dirs_exist_ok=True)
subprocess.run(['node','scripts/build.cjs'],cwd=out,check=True)
