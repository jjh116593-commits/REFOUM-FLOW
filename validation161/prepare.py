"""Create install-locked v161 candidates from the two published v160 ZIPs."""
from pathlib import Path
import importlib.util,json,os,re,shutil,subprocess,sys,tempfile
here=Path(__file__).resolve().parent
helpers=here.parent/'validation158/prepare.py'
if not helpers.is_file(): helpers=here.parent.parent/'refoum-v160-call-integrity/ci-dry-run/validation158/prepare.py'
spec=importlib.util.spec_from_file_location('prepare_helpers',helpers)
P=importlib.util.module_from_spec(spec);spec.loader.exec_module(P)
P.OLD,P.NEW='1.9.160','1.9.161'
P.PUBLISHED_COMMIT='af5db643f9a2b0726983d1511a520b2445de64c0'
P.ARCHIVES={
 'FLOW':('Update','70f58055c5a33df4bd7410840e60c900a76faf75052ae4bbeccbf278bd37cb41'),
 'SIGNAL':('Install_Update','417431c5fa516501fd8866b9fca3f12c441d676a09e38c5636b14c95f76e4dd1')}
patch=here/'reconnect.patch'
def edit(file,old,new,count=1):
 b=file.read_bytes();a,z=old.encode(),new.encode()
 if b'\r\n' in b and b'\n' in a and not b.count(a):
  a=a.replace(b'\n',b'\r\n');z=z.replace(b'\n',b'\r\n')
 assert b.count(a)==count,(str(file),old[:90],b.count(a))
 file.write_bytes(b.replace(a,z))
def main(inputs,dest):
 assert not dest.exists()
 dest.parent.mkdir(parents=True,exist_ok=True)
 archives=P.pinned_inputs(inputs)
 commit,kind=P.candidate_identity((patch,))
 with tempfile.TemporaryDirectory(prefix='v161-stage-',dir=dest.parent) as d:
  root=Path(d)/'tree';root.mkdir()
  for role,archive in archives.items():
   P.extract_fixture(archive,role,root)
   shutil.copytree(root/f'{role}_{P.OLD}',root/f'{role}_{P.NEW}')
  oldflow,flow,staff=[root/p for p in ('FLOW_1.9.160','FLOW_1.9.161','SIGNAL_1.9.161')]
  native=flow/'NativeHost'
  assert P.tree_inventory(native)==P.tree_inventory(staff)
  for pkg in (native,staff):
   P.overlay(pkg/'WindowsApp',patch)
  for pkg in (flow,staff):
   for file in pkg.rglob('*'):
    if not file.is_file() or file.suffix.lower() not in P.TEXT_EXT or file.name in ('manifest.json','SHA256SUMS.txt','RELEASE_APPROVAL.json',*P.META):continue
    b=file.read_bytes()
    file.write_bytes(b.replace(b'1.9.160',b'1.9.161').replace(b'workflow-160',b'workflow-161').replace(b'RELEASE_160_FILES',b'RELEASE_161_FILES'))
  manifest=json.loads((flow/'manifest.json').read_bytes())
  oldpins={x['path']:x['after'] for x in manifest['files']}
  for name,v in oldpins.items():assert P.digest(oldflow/'files'/name)==v,name
  current={name:P.digest(flow/'files'/name) for name in oldpins}
  controllers=[flow/'controllers/current.cjs',native/'WindowsApp/server-start.cjs',staff/'WindowsApp/server-start.cjs']
  for entry in [flow/'inspect.cjs',*controllers]:
   edit(entry,"'1.9.158','1.9.159','1.9.161'].includes(pkg.version)","'1.9.158','1.9.159','1.9.160','1.9.161'].includes(pkg.version)")
  for controller in controllers:
   new,count=re.subn(rb'const RELEASE_161_FILES=\{[^\n]+?\};',lambda _: b'const RELEASE_161_FILES='+json.dumps(current,separators=(',',':')).encode()+b';',controller.read_bytes())
   assert count==1,controller
   controller.write_bytes(new)
  P.manifest_update(manifest,oldpins,current,P.digest(oldflow/'controllers/current.cjs'),P.digest(controllers[0]))
  P.json_write(flow/'manifest.json',manifest)
  old_start=P.digest(oldflow/'NativeHost/WindowsApp/StaffRuntime/START_ALL.ps1')
  assert old_start==P.digest(root/'SIGNAL_1.9.160/WindowsApp/StaffRuntime/START_ALL.ps1')
  for pkg in (native,staff):
   x=pkg/'STAFF_FIX67_QUICK_WORK.ps1'
   edit(x,"'1.9.161' {'V1_9_160_CONTROLLER_SHA256.txt'}","'1.9.160' {'V1_9_160_CONTROLLER_SHA256.txt'}\n  '1.9.161' {'V1_9_161_CONTROLLER_SHA256.txt'}")
   edit(x,"'1.9.159','1.9.161'","'1.9.159','1.9.160','1.9.161'",2)
   edit(x,"$allowed=if($Release -eq '1.9.159')","$allowed=if($Release -eq '1.9.160'){@('"+old_start+"')} elseif($Release -eq '1.9.159')")
   edit(x,'직원용 v1.9.161 점심 추천 패치이 이미 적용되어 있습니다.','직원용 v1.9.161 업데이트가 이미 적용되어 있습니다.')
   y=pkg/'WindowsApp'
   (y/'V1_9_161_CONTROLLER_SHA256.txt').write_text(P.digest(y/'server-start.cjs')+'\n',encoding='ascii')
  edit(flow/'VERIFY_PACKAGE.cjs','V1_9_160_CONTROLLER_SHA256','V1_9_161_CONTROLLER_SHA256')
  key=" if(kind==='verified'&&baseline==='1.9.159-approved')"
  edit(flow/'launcher-state.cjs',key," if(kind==='verified'&&baseline==='1.9.160-approved')return actual==='"+old_start+"';\n"+key)
  edit(flow/'INTEGRATED_R10.ps1',"'1.9.144-approved','1.9.159-approved'","'1.9.144-approved','1.9.160-approved','1.9.159-approved'")
  for pkg in (staff,native,flow):
   for filename in ('RELEASE_APPROVAL.json','VERIFICATION_REPORT_KO.md'):
    (pkg/filename).unlink(missing_ok=True)
   edit(pkg/'release-gate.cjs',"'call-integrity'];","'call-integrity','reply-reconnect'];")
   edit(pkg/'RELEASE_GATE.ps1',"'call-integrity'))","'call-integrity','reply-reconnect'))")
   readme=pkg/('README_KO.md' if pkg==flow else 'README_KO.txt')
   readme.write_bytes(('RE:FOUM v1.9.161 · 자동 재연결과 답신 복구\n\n검증 상태는 함께 제공된 RELEASE_APPROVAL.json과 Windows 검증 기록을 기준으로 확인하세요. 검증 승인 정보가 없는 후보는 운영 설치가 차단됩니다.\n\n'+
    ('서버 PC: 01_CHECK.cmd → 02_APPLY.cmd → 03_VERIFY.cmd. 되돌리기: 04_ROLLBACK.cmd.\n' if pkg==flow else
     '서버 버전을 먼저 확인하세요. 일반 직원 PC는 UPDATE_STAFF_FIX67.cmd, 안내데스크 전용 구성은 INSTALL_RECEPTION_PC.cmd를 사용하세요. 업데이트 검증: VERIFY_INSTALLED_STAFF.cmd. 되돌리기: ROLLBACK_STAFF_FIX67.cmd.\n')+
    '\n기존 요청·계정·부서 수신 규칙을 유지합니다. 네트워크 단절 자체를 방지하거나 물리 스피커를 검증했다는 뜻은 아닙니다.\n').encode('utf-8-sig'))
   for name in P.META:
    x=pkg/name;metadata=json.loads(x.read_bytes())
    metadata.update(baseSourceCommit=P.PUBLISHED_COMMIT,sourceCommit=commit,sourceCommitKind=kind,productVersion=P.NEW,nativeFileVersion=P.NEW+'.0',installerBuild=manifest['installerBuild'],compatibilityTargets=[b['id'] for b in manifest['baselines']],candidate='test-only; Windows verification required',baselineArchivesSha256={k:v[1] for k,v in P.ARCHIVES.items()},candidatePatchesSha256={patch.name:P.digest(patch)},candidatePreparerSha256=P.digest(Path(__file__)))
    P.json_write(x,metadata)
   if pkg==flow:
    (pkg/'CHANGED_FILES.txt').write_text('Version metadata changes in FLOW/files; receiver fix in both native app sources.\n'+'\n'.join(sorted(x for x in current if current[x]!=oldpins[x]))+'\n',encoding='utf8')
   P.inventory(pkg)
  assert P.tree_inventory(native)==P.tree_inventory(staff)
  subprocess.run(['node',str(flow/'VERIFY_PACKAGE.cjs')],cwd=flow,check=True)
  root.rename(dest)
 print(json.dumps(dict(candidate=P.NEW,sourceCommit=commit,productionApproval=False)))
if __name__=='__main__':main(*(Path(x).resolve() for x in sys.argv[1:]))
