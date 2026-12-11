from pathlib import Path
import os,sys,hashlib,json,zipfile
root=Path(__file__).resolve().parents[1]
dest=Path(sys.argv[2]);dest.mkdir(parents=True,exist_ok=True)
def sha(p):return hashlib.sha256(p.read_bytes()).hexdigest()
for version in [160,161]:
 for z in (root/f'releases/v1.9.{version}').glob('*.zip'):
  with zipfile.ZipFile(z) as a:a.extractall(dest)
for role,expected in [('FLOW','291c14dfbfae51caa877a03c88313b2fea968801b83300bc660dd6b709ec96fa'),('SIGNAL','05e4f3d4c9acc232635c61550aa61b8f35c4aec58519f4b0224883080a5565d9')]:
 z=next((root/'validation162').glob(f'REFOUM_{role}_*.zip'));assert sha(z)==expected
 with zipfile.ZipFile(z) as a:a.extractall(dest)
for p in [dest/'SIGNAL_1.9.162',dest/'FLOW_1.9.162/NativeHost',dest/'FLOW_1.9.162']:
 for k in ['SOURCE_INFO.json','SOURCE_COMMIT.json']:
  m=p/k;v=json.loads(m.read_bytes());v.update(candidateFingerprint=v['sourceCommit'],sourceCommit=os.environ['GITHUB_SHA'],sourceCommitKind='github');m.write_bytes((json.dumps(v,ensure_ascii=False,indent=2)+'\n').encode())
 sums=p/'SHA256SUMS.txt';sums.write_bytes(''.join(sha(f)+'  '+f.relative_to(p).as_posix()+'\n' for f in sorted(p.rglob('*')) if f.is_file() and f!=sums).encode())
