"""Rebuild isolated v159 candidates from bit-exact v158 release archives; never promote."""
from pathlib import Path
from hashlib import sha256
import importlib.util,json,shutil,re,sys,subprocess,tempfile,os

HERE=Path(__file__).resolve().parent
ROOT=HERE.parent
spec=importlib.util.spec_from_file_location('prior',ROOT/'validation158/prepare.py')
prior=importlib.util.module_from_spec(spec);spec.loader.exec_module(prior)
old,new='1.9.158','1.9.159'
prior.OLD,prior.NEW=old,new
prior.PUBLISHED_COMMIT='4d2bca43a4da3848f66bdc727b4b3fb6ce4d433b'
prior.ARCHIVES={
 'FLOW':('Update','076aef58875ee2668b7ff7d158196bc9a5a70fa906d5b775b099eabbb9178514'),
 'SIGNAL':('Install_Update','7f47fce49fd7a703b1e5fe2bead599da2e14a3ce55f320cbc9aac2b5854b20a2'),
}
patch=HERE/'web.patch'
pin=json.loads((HERE/'web-source-pins.json').read_bytes())['payload']
def digest(p):return sha256(p.read_bytes()).hexdigest()
def js_module(raw,embedded):
 if not embedded:return raw
 return json.dumps(raw,ensure_ascii=False)[1:-1].replace('<','\\u003c')
def replace_any(p,old,new,expected=1):
 b=p.read_bytes()
 a=old.encode();z=new.encode()
 if not b.count(a) and b'\r\n' in b:
  a=a.replace(b'\n',b'\r\n');z=z.replace(b'\n',b'\r\n')
 assert b.count(a)==expected,(str(p),old[:100],b.count(a))
 p.write_bytes(b.replace(a,z))
def prepare(archives,dest):
 inputs=prior.pinned_inputs(archives)
 commit,kind=prior.candidate_identity((patch,HERE/'web-source-pins.json',Path(__file__)))
 assert not dest.exists(),dest
 dest.parent.mkdir(exist_ok=True,parents=True)
 with tempfile.TemporaryDirectory(prefix='.new159-',dir=dest.parent) as t:
  stage=Path(t)/'extract';stage.mkdir()
  for role,p in inputs.items():
   prior.extract_fixture(p,role,stage)
   shutil.copytree(stage/f'{role}_{old}',stage/f'{role}_{new}')
  baseline,flow,staff=[stage/p for p in (f'FLOW_{old}',f'FLOW_{new}',f'SIGNAL_{new}')]
  native=flow/'NativeHost'
  files=flow/'files'
  originals={x:(files/x).read_text(encoding='utf-8') for x in ('src/queue-call-ui.js','src/work-nav.js')}
  for name,h in pin.items():assert digest(files/name)==h['before'],name
  prior.overlay(files,patch)
  for name in ('public/index.html','public/training-board.html','public/training.html'):
   for src,original in originals.items():
    updated=(files/src).read_text(encoding='utf-8')
    replace_any(files/name,js_module(original,name.endswith('/training.html')),js_module(updated,name.endswith('/training.html')))
  for name,h in pin.items():assert digest(files/name)==h['after'],name
  manifest=json.loads((flow/'manifest.json').read_bytes())
  oldpins={x['path']:x['after'] for x in manifest['files']}
  for name,expected in oldpins.items():assert digest(baseline/'files'/name)==expected,name
  for bundle in (flow,staff):
   for p in sorted(bundle.rglob('*')):
    if not p.is_file() or p.suffix.lower() not in prior.TEXT_EXT or p.name in ('manifest.json','SHA256SUMS.txt','RELEASE_APPROVAL.json',*prior.META):continue
    b=p.read_bytes()
    p.write_bytes(b.replace(old.encode(),new.encode()).replace(b'workflow-158',b'workflow-159').replace(b'RELEASE_158_FILES',b'RELEASE_159_FILES'))
  controllers=[flow/'controllers/current.cjs',native/'WindowsApp/server-start.cjs',staff/'WindowsApp/server-start.cjs']
  current={name:digest(files/name) for name in oldpins}
  for entry in [flow/'inspect.cjs',*controllers]:
   replace_any(entry,"'1.9.157','1.9.159'].includes(pkg.version)","'1.9.157','1.9.158','1.9.159'].includes(pkg.version)")
  for p in controllers:
   b,count=re.subn(rb'const RELEASE_159_FILES=\{[^\n]+?\};',lambda _:b'const RELEASE_159_FILES='+json.dumps(current,separators=(',',':')).encode()+b';',p.read_bytes())
   assert count==1,(p,count);p.write_bytes(b)
  prior.manifest_update(manifest,oldpins,current,digest(baseline/'controllers/current.cjs'),digest(controllers[0]))
  prior.json_write(flow/'manifest.json',manifest)
  old_startup=digest(baseline/'NativeHost/WindowsApp/StaffRuntime/START_ALL.ps1')
  assert old_startup==digest(stage/f'SIGNAL_{old}'/'WindowsApp/StaffRuntime/START_ALL.ps1')
  for bundle in (native,staff):
   p=bundle/'STAFF_FIX67_QUICK_WORK.ps1'
   replace_any(p,"'1.9.159' {'V1_9_158_CONTROLLER_SHA256.txt'}","'1.9.158' {'V1_9_158_CONTROLLER_SHA256.txt'}\n  '1.9.159' {'V1_9_159_CONTROLLER_SHA256.txt'}")
   replace_any(p,"'1.9.157','1.9.159'","'1.9.157','1.9.158','1.9.159'",2)
   token="$allowed=if($Release -eq '1.9.157')"
   replace_any(p,token,"$allowed=if($Release -eq '1.9.158'){@('"+old_startup+"')} elseif($Release -eq '1.9.157')")
   hashes=bundle/'WindowsApp'
   (hashes/'V1_9_159_CONTROLLER_SHA256.txt').write_bytes((digest(hashes/'server-start.cjs')+'\n').encode())
  replace_any(flow/'VERIFY_PACKAGE.cjs','V1_9_158_CONTROLLER_SHA256','V1_9_159_CONTROLLER_SHA256')
  token=" if(kind==='verified'&&baseline==='1.9.157-approved')"
  replace_any(flow/'launcher-state.cjs',token," if(kind==='verified'&&baseline==='1.9.158-approved')return actual==='"+old_startup+"';\n"+token)
  replace_any(flow/'INTEGRATED_R10.ps1',"'1.9.144-approved','1.9.157-approved'","'1.9.144-approved','1.9.158-approved','1.9.157-approved'")
  for folder in (staff,native,flow):
   (folder/'RELEASE_APPROVAL.json').unlink(missing_ok=True)
   (folder/'VERIFICATION_REPORT_KO.md').unlink(missing_ok=True)
   replace_any(folder/'release-gate.cjs',"'dock-audio-dispatch'];","'dock-audio-dispatch','web-call-audio'];")
   replace_any(folder/'RELEASE_GATE.ps1',"'dock-audio-dispatch'))","'dock-audio-dispatch','web-call-audio'))")
   readme=folder/('README_KO.md' if folder==flow else 'README_KO.txt')
   readme.write_bytes(('RE:FOUM 1.9.159 Windows 검증 후보 · 운영에 설치하지 마세요.\n웹 수신 호출음 활성화, 구역별 중복 방지, 웹 SIGNAL 재시작 설정 복원.\n\n'+readme.read_text(encoding='utf-8-sig')).encode('utf-8-sig'))
   for name in prior.META:
    p=folder/name
    metadata=json.loads(p.read_bytes())
    metadata.update(baseSourceCommit=prior.PUBLISHED_COMMIT,sourceCommit=commit,sourceCommitKind=kind,productVersion=new,nativeFileVersion=new+'.0',
      installerBuild=manifest['installerBuild'],compatibilityTargets=[b['id'] for b in manifest['baselines']],candidate='test-only; Windows verification required',
      baselineArchivesSha256={r:x[1] for r,x in prior.ARCHIVES.items()},candidatePatchesSha256={patch.name:digest(patch)},candidatePreparerSha256=digest(Path(__file__)))
    prior.json_write(p,metadata)
   if folder==flow:
    (folder/'CHANGED_FILES.txt').write_bytes(('Changed FLOW/files paths versus exact v1.9.158 baseline.\n'+'\n'.join(sorted(p for p in current if current[p]!=oldpins[p]))+'\n').encode())
   prior.inventory(folder)
  assert prior.tree_inventory(native)==prior.tree_inventory(staff)
  subprocess.run(['node',str(flow/'VERIFY_PACKAGE.cjs')],cwd=flow,check=True)
  stage.rename(dest)
 print(json.dumps(dict(candidate=new,sourceCommit=commit,productionApproval=False)))
if __name__=='__main__':prepare(Path(sys.argv[1]).resolve(),Path(sys.argv[2]).resolve())
