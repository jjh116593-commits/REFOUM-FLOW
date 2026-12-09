"""동일 소스 커밋에서 누적 업데이트와 직원용 ZIP을 생성합니다. 운영 설치는 실행하지 않습니다."""
from pathlib import Path
import argparse,hashlib,json,shutil,subprocess,zipfile,sys
p=argparse.ArgumentParser();p.add_argument('--commit',required=True);p.add_argument('--output',required=True);a=p.parse_args()
root=Path(__file__).resolve().parents[1];out=Path(a.output).resolve();out.mkdir(parents=True,exist_ok=True)
subprocess.run([sys.executable,str(root/'scripts/materialize-build-assets.py')],check=True)
version=json.loads((root/'package.json').read_text())['version'];assert version=='1.9.142'
if not __import__('re').fullmatch('[0-9a-f]{40}',a.commit):raise SystemExit('정확한 소스 커밋 SHA가 필요합니다.')
subprocess.run(['node',str(root/'scripts/build.cjs')],check=True)
def digest(p):return hashlib.sha256(p.read_bytes()).hexdigest()
def sums(d):
 (d/'SHA256SUMS.txt').write_text(''.join(digest(p)+'  '+p.relative_to(d).as_posix()+'\n' for p in sorted(d.rglob('*')) if p.is_file() and p!=d/'SHA256SUMS.txt'))
flow=out/'FLOW_1.9.142';staff=out/'SIGNAL_1.9.142'
for d in [flow,staff]:
 if d.exists():raise SystemExit('이미 생성된 출력 폴더는 덮어쓰지 않습니다: '+str(d))
shutil.copytree(root/'updates/v1.9.142',flow);shutil.copytree(root/'windows/signal',staff)
manifest=json.loads((flow/'manifest.json').read_text())
for f in manifest['files']:
 source=root/f['path']
 if digest(source)!=f['after']:raise SystemExit('소스와 업데이트 해시 불일치: '+f['path'])
 target=flow/'files'/f['path'];target.parent.mkdir(parents=True,exist_ok=True);shutil.copy2(source,target)
provenance={'productVersion':version,'sourceCommit':a.commit,'nativeFileVersion':'1.9.142.0','verification':'See paired final acceptance report; this archive is built before testing','productionDeployed':False}
for d in [flow,staff]:
 for name in ['SOURCE_COMMIT.json','SOURCE_INFO.json']:(d/name).write_text(json.dumps(provenance,ensure_ascii=False,indent=2)+'\n')
report=root/'docs/REFOUM_v1.9.142_Verification_KO.md'
if report.exists():
 for d in [flow,staff]:shutil.copy2(report,d/'VERIFICATION_REPORT_KO.md')
sums(staff)
shutil.copytree(staff,flow/'NativeHost');sums(flow)
subprocess.run(['node',str(flow/'VERIFY_PACKAGE.cjs')],check=True)
# A valid payload is insufficient: exercise BOTH actual launcher validators.
subprocess.run(['node','-e',"for(const file of process.argv.slice(1)){const r=require(file).assertQuickWork(process.cwd());if(r.patch!=='1.9.142')throw Error('Launcher release mismatch');}",str(flow/'controllers/current.cjs'),str(staff/'WindowsApp/server-start.cjs')],cwd=root,check=True)
archives=[]
for d,name in [(flow,'REFOUM_FLOW_v1.9.142_Update.zip'),(staff,'REFOUM_SIGNAL_v1.9.142_Install_Update.zip')]:
 zpath=out/name
 with zipfile.ZipFile(zpath,'w',zipfile.ZIP_DEFLATED,compresslevel=9) as z:
  for f in sorted(d.rglob('*')):
   if f.is_file():z.write(f,d.name+'/'+f.relative_to(d).as_posix())
 archives.append({'file':name,'sha256':digest(zpath),'bytes':zpath.stat().st_size,'sourceCommit':a.commit})
(out/'PACKAGES_SHA256.json').write_text(json.dumps(archives,ensure_ascii=False,indent=2)+'\n')
print(json.dumps(archives,ensure_ascii=False,indent=2))
