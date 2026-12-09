"""Package only the unchanged v140 employee app plus corrected settings backup installer."""
from pathlib import Path
import argparse, hashlib, json, re, shutil, zipfile
p=argparse.ArgumentParser();p.add_argument('--source',required=True);p.add_argument('--commit',required=True);p.add_argument('--output',required=True);a=p.parse_args()
if not re.fullmatch(r'[0-9a-f]{40}',a.commit):raise SystemExit('Exact source commit required')
source=Path(a.source).resolve();out=Path(a.output).resolve();out.mkdir(parents=True,exist_ok=True)
def digest(f):return hashlib.sha256(f.read_bytes()).hexdigest()
for line in (source/'SHA256SUMS.txt').read_text(encoding='utf-8-sig').splitlines():
 m=re.fullmatch(r'([0-9a-f]{64})  ([A-Za-z0-9_./-]+)',line)
 if not m or '..' in Path(m[2]).parts:raise SystemExit('Invalid manifest')
 if digest(source/m[2])!=m[1]:raise SystemExit('Source checksum mismatch: '+m[2])
stage=out/'SIGNAL_1.9.140'
if stage.exists():raise SystemExit('Output stage exists')
shutil.copytree(source,stage)
(stage/'SOURCE_COMMIT.json').write_text(json.dumps(dict(productVersion='1.9.140',sourceCommit=a.commit,nativeFileVersion='1.9.140.0',installerRevision='staff-settings-backup-20261202',productionDeployed=False),indent=2)+'\n')
(stage/'SHA256SUMS.txt').write_text(''.join(digest(f)+'  '+f.relative_to(stage).as_posix()+'\n' for f in sorted(stage.rglob('*')) if f.is_file() and f.name!='SHA256SUMS.txt'))
archive=out/'REFOUM_SIGNAL_v1.9.140_Install_Update.zip'
with zipfile.ZipFile(archive,'w',zipfile.ZIP_DEFLATED,compresslevel=9) as z:
 for f in sorted(stage.rglob('*')):
  if f.is_file():z.write(f,'SIGNAL_1.9.140/'+f.relative_to(stage).as_posix())
with zipfile.ZipFile(archive) as z:
 assert not z.testzip()
 for line in z.read('SIGNAL_1.9.140/SHA256SUMS.txt').decode().splitlines():
  sha,name=line.split('  ',1);assert hashlib.sha256(z.read('SIGNAL_1.9.140/'+name)).hexdigest()==sha,name
result=dict(file=archive.name,sha256=digest(archive),bytes=archive.stat().st_size,sourceCommit=a.commit)
(out/'PACKAGES_SHA256.json').write_text(json.dumps(result,indent=2)+'\n');print(json.dumps(result))
