"""Build immutable candidate ZIPs, or promote only matching Windows evidence."""
from pathlib import Path
import argparse,hashlib,json,shutil,subprocess,zipfile,re
root=Path(__file__).resolve().parents[1]
def sha(p):return hashlib.sha256(p.read_bytes()).hexdigest()
def sums(d):
 (d/'SHA256SUMS.txt').write_text(''.join(sha(p)+'  '+p.relative_to(d).as_posix()+'\n' for p in sorted(d.rglob('*')) if p.is_file() and p!=d/'SHA256SUMS.txt'),encoding='utf-8')
def inventory(d):
 rows=[r for r in (d/'SHA256SUMS.txt').read_text().splitlines() if Path(r[66:]).name not in ['SHA256SUMS.txt','RELEASE_APPROVAL.json']]
 return hashlib.sha256(('\n'.join(sorted(rows))+'\n').encode()).hexdigest()
def package(out):
 result=[]
 for d,name in [(out/'FLOW_1.9.149','REFOUM_FLOW_v1.9.149_Update.zip'),(out/'SIGNAL_1.9.149','REFOUM_SIGNAL_v1.9.149_Install_Update.zip')]:
  zpath=out/name
  with zipfile.ZipFile(zpath,'w',zipfile.ZIP_DEFLATED,compresslevel=9) as z:
   for p in sorted(d.rglob('*')):
    if p.is_file():
     info=zipfile.ZipInfo(d.name+'/'+p.relative_to(d).as_posix(),date_time=(2026,12,3,0,0,0));info.compress_type=zipfile.ZIP_DEFLATED;info.external_attr=0o100644<<16;z.writestr(info,p.read_bytes())
  result.append(dict(file=name,sha256=sha(zpath),bytes=zpath.stat().st_size))
 (out/'PACKAGES_SHA256.json').write_text(json.dumps(result,indent=2)+'\n');print(json.dumps(result))
def main():
 p=argparse.ArgumentParser();p.add_argument('--commit',required=True);p.add_argument('--output',required=True);p.add_argument('--promote');a=p.parse_args();out=Path(a.output).resolve()
 if not re.fullmatch('[a-f0-9]{40}',a.commit):raise SystemExit('Exact source commit required')
 if a.promote:
  e=json.loads(Path(a.promote).read_text(encoding='utf-8-sig'));required=['functional','runtime','popup','webview','minimized','oneclick','integrated-cycle','staff-cycle','preservation','failure-recovery','lunch','lunch-map-link','mixed-versions','all-baselines']
  if e['sourceCommit']!=a.commit or e['platform']!='win32' or any(e['checks'].get(k)!='pass' for k in required):raise SystemExit('Windows evidence incomplete or wrong source')
  for label,d in [('staff',out/'SIGNAL_1.9.149'),('flow',out/'FLOW_1.9.149')]:
   if inventory(d)!=e['inventories'][label]:raise SystemExit('Tested payload changed: '+label)
  staff=out/'SIGNAL_1.9.149';flow=out/'FLOW_1.9.149'
  for label,d in [('staff',staff),('flow',flow)]:
   approval={**e,'schema':1,'version':'1.9.149','inventorySha256':e['inventories'][label]};(d/'RELEASE_APPROVAL.json').write_text(json.dumps(approval,indent=2)+'\n');sums(d)
   if label=='staff':shutil.rmtree(flow/'NativeHost');shutil.copytree(staff,flow/'NativeHost');sums(flow)
  package(out);return
 if out.exists():raise SystemExit('Output must be fresh')
 out.mkdir(parents=True)
 subprocess.run(['python',str(root/'scripts/materialize-build-assets.py')],check=True)
 subprocess.run(['node',str(root/'scripts/build.cjs')],cwd=root,check=True)
 subprocess.run(['python',str(root/'scripts/sync-v149.py')],cwd=root,check=True)
 flow=out/'FLOW_1.9.149';staff=out/'SIGNAL_1.9.149';shutil.copytree(root/'updates/v1.9.149',flow);shutil.copytree(root/'windows/signal',staff)
 m=json.loads((flow/'manifest.json').read_text())
 for f in m['files']:
  source=root/f['path']
  if sha(source)!=f['after']:raise SystemExit('Source differs from manifest: '+f['path'])
  dest=flow/'files'/f['path'];dest.parent.mkdir(parents=True,exist_ok=True);shutil.copy2(source,dest)
 provenance=dict(sourceCommit=a.commit,productVersion='1.9.149',nativeFileVersion='1.9.149.0',baseCommit='c24840344e2bdb83c62bb04d6bc3a9716e02027c',compatibilityTargets=['1.9.143-startup-integrity-repair','1.9.144-approved','1.9.145-approved','1.9.146-approved','1.9.148-approved'],installerBuild='1.9.149-lunch',approval='See RELEASE_APPROVAL.json; absence means candidate')
 base=provenance['baseCommit']
 if subprocess.run(['git','cat-file','-e',base+'^{commit}'],cwd=root,stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL).returncode:
  base='77b871e'
 changes=subprocess.check_output(['git','diff','--name-only',base,a.commit],cwd=root,text=True).splitlines()
 (flow/'CHANGED_FILES.txt').write_text('Source changes from Git baseline '+provenance['baseCommit']+'; adds LUNCH to the existing employee chat.\n'+'\n'.join(changes)+'\n',encoding='utf-8')
 for d in [staff,flow]:
  for name in ['SOURCE_INFO.json','SOURCE_COMMIT.json']:(d/name).write_text(json.dumps(provenance,indent=2)+'\n')
 sums(staff);shutil.copytree(staff,flow/'NativeHost');sums(flow)
 subprocess.run(['node',str(flow/'VERIFY_PACKAGE.cjs')],check=True)
 (out/'TESTED_INVENTORIES.json').write_text(json.dumps(dict(staff=inventory(staff),flow=inventory(flow)),indent=2)+'\n');package(out)
if __name__=='__main__':main()
