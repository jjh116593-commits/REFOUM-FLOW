from pathlib import Path
import shutil,json,gzip,base64,subprocess,sys
r=Path(__file__).resolve().parents[1];out=Path(sys.argv[1]);out.mkdir(parents=True,exist_ok=True)
for n in ['src','server','scripts','public','node_modules']:shutil.copytree(r/n,out/n,dirs_exist_ok=True)
d=json.loads(gzip.decompress(base64.b64decode((r/'tests/fixtures/release141.json.gz.b64').read_text())))
for n,s in d.items():
 p=out/n
 if s is None:p.unlink(missing_ok=True)
 else:p.parent.mkdir(parents=True,exist_ok=True);p.write_text(s)
subprocess.run(['node','scripts/build.cjs'],cwd=out,check=True)
