"""Assemble the 1.9.164 candidate from the two signed-off 1.9.163 ZIPs.
Strictly pin all changes and preserve historical installer identity checks.
"""
from pathlib import Path
import hashlib,json,os,re,shutil,subprocess,sys
import importlib.util
here=Path(__file__).resolve().parent
root=here.parent
spec=importlib.util.spec_from_file_location('verified_utils',root/'validation158/prepare.py')
P=importlib.util.module_from_spec(spec);spec.loader.exec_module(P)
P.OLD,P.NEW='1.9.163','1.9.164'
P.PUBLISHED_COMMIT='6444648df807977337abffcc3149ff659166e11e'
P.ARCHIVES={'FLOW':('Update','589b36e7d320a8ec398747706e3806d2bda32b9115828ad759f70c2ec932e79e'),'SIGNAL':('Install_Update','ae357c28f619a49602d091eaa94b1f16f4890da27c949657dc2913d5b52a9f9c')}
release,dest=map(Path,sys.argv[1:3])
dest=dest.resolve();dest.mkdir(parents=True,exist_ok=True)
archives=P.pinned_inputs(release)
for role,a in archives.items():
 P.extract_fixture(a,role,dest)
 shutil.copytree(dest/(role+'_1.9.163'),dest/(role+'_1.9.164'))
old,flow,staff=[dest/n for n in ['FLOW_1.9.163','FLOW_1.9.164','SIGNAL_1.9.164']]
native=flow/'NativeHost'
files=flow/'files'
read=lambda p:json.loads(p.read_bytes())
delta=read(here/'delta.json')
baseManifest=read(old/'manifest.json');m=read(flow/'manifest.json')
previous={r['path']:r['after'] for r in m['files']}
def unpack_older(v):
 import zipfile
 for file in sorted((root/f'releases/v1.9.{v}').glob('*.zip')):
  with zipfile.ZipFile(file) as z:z.extractall(dest)
for v in [160,161,162]:unpack_older(v)
for name,meta in delta['flow'].items():
 assert name in previous and previous[name]==meta['before']==P.digest(files/name),name
P.overlay(files,here/'flow.patch')
# Avoid re-generating unrelated historical content and verify all three distributed views.
for view in ['index.html','training-board.html']:
 p=files/'public'/view
 raw=p.read_bytes()
 for part in ['src/bed-board-ui.js','src/queue-call-ui.js','src/frontdesk-ui.js','public/call-reply.js']:
  before=(old/'files'/part).read_bytes().replace(b'\r\n',b'\n')
  assert raw.count(before)==1,(view,part)
  raw=raw.replace(before,(files/part).read_bytes().replace(b'\r\n',b'\n'))
 p.write_bytes(raw.replace(b'1.9.163',b'1.9.164'))
training=(files/'src/training-shell.html').read_text()
board=(files/'public/training-board.html').read_text()
(files/'public/training.html').write_bytes(training.replace('/*__TRAINING_DOCUMENT__*/',json.dumps(board,ensure_ascii=False,separators=(',',':')).replace('<',r'\u003c')).encode())
for name,row in delta['flow'].items():assert P.digest(files/name)==row['after'],name
for f in delta['native']:
 p=staff/'WindowsApp'/f
 assert (P.digest(p) if p.exists() else None)==delta['native'][f]['before'],f
assert P.tree_inventory(native)==P.tree_inventory(staff)
for pkg in (native,staff):
 P.overlay(pkg/'WindowsApp',here/'native.patch')
 for name,meta in delta['native'].items():
  assert P.digest(pkg/'WindowsApp'/name)==meta['after'],name
def version_bytes(data):return data.replace(b'1.9.163',b'1.9.164').replace(b'workflow-163',b'workflow-164').replace(b'RELEASE_163_FILES',b'RELEASE_164_FILES')
for pkg in (flow,staff):
 for f in pkg.rglob('*'):
  if f.is_file() and f.suffix.lower() in P.TEXT_EXT and not f.is_relative_to(files) and f.name not in ('manifest.json','SHA256SUMS.txt','RELEASE_APPROVAL.json',*P.META) and not re.fullmatch('V1_9_[0-9]+_CONTROLLER_SHA256.txt',f.name):
   f.write_bytes(version_bytes(f.read_bytes()))
def touch(p,a,b):
 data=p.read_bytes()
 assert a.encode() in data,(p,a)
 p.write_bytes(data.replace(a.encode(),b.encode()))
initial=old/'controllers/current.cjs'
pins={f['path']:P.digest(files/f['path']) for f in m['files']}
controllers=[flow/'controllers/current.cjs',native/'WindowsApp/server-start.cjs',staff/'WindowsApp/server-start.cjs']
for p in [flow/'inspect.cjs',*controllers]:
 touch(p,"'1.9.162','1.9.164'].includes(pkg.version)","'1.9.162','1.9.163','1.9.164'].includes(pkg.version)")
for p in controllers:
 source=p.read_bytes()
 line=next(l for l in initial.read_bytes().splitlines() if l.startswith(b'const RELEASE_163_FILES='))
 source,n=re.subn(rb'(const RELEASE_164_FILES=\{[^\n]+?\};)',lambda v:line+b'\nconst RELEASE_164_FILES='+json.dumps(pins,separators=(',',':')).encode()+b';',source)
 assert n==1,p
 p.write_bytes(source)
 touch(p,'?RELEASE_162_FILES:RELEASE_164_FILES;',"?RELEASE_162_FILES:pkg.version==='1.9.163'?RELEASE_163_FILES:RELEASE_164_FILES;")
P.manifest_update(m,previous,pins,P.digest(initial),P.digest(controllers[0]))
P.json_write(flow/'manifest.json',m)
old_start=P.digest(old/'NativeHost/WindowsApp/StaffRuntime/START_ALL.ps1')
for pkg in (native,staff):
 ps=pkg/'STAFF_FIX67_QUICK_WORK.ps1'
 touch(ps,"'1.9.164' {'V1_9_163_CONTROLLER_SHA256.txt'}","'1.9.163' {'V1_9_163_CONTROLLER_SHA256.txt'}\n  '1.9.164' {'V1_9_164_CONTROLLER_SHA256.txt'}")
 touch(ps,"'1.9.162','1.9.164'","'1.9.162','1.9.163','1.9.164'")
 touch(ps,"$allowed=if($Release -eq '1.9.162')","$allowed=if($Release -eq '1.9.163'){@('"+old_start+"')} elseif($Release -eq '1.9.162')")
 (pkg/'WindowsApp/V1_9_164_CONTROLLER_SHA256.txt').write_bytes((P.digest(pkg/'WindowsApp/server-start.cjs')+'\n').encode())
touch(flow/'VERIFY_PACKAGE.cjs','V1_9_163_CONTROLLER_SHA256','V1_9_164_CONTROLLER_SHA256')
anchor=" if(kind==='verified'&&baseline==='1.9.162-approved')"
touch(flow/'launcher-state.cjs',anchor," if(kind==='verified'&&baseline==='1.9.163-approved')return actual==='"+old_start+"';\n"+anchor)
touch(flow/'INTEGRATED_R10.ps1',"'1.9.162-approved'","'1.9.163-approved','1.9.162-approved'")
test=flow/'release-v151-candidate.test.cjs'
touch(test,"v162 call, queue and appointment modules and presets","v163 dock, queue and appointment modules and presets")
touch(test,"b.id==='1.9.162-approved'","b.id==='1.9.163-approved'")
touch(test,"'public/call-reply.js','public/fix67/quick.js'","'src/core.js','public/fix67/quick.js'")
commit=os.environ.get('GITHUB_SHA') or '0000000000000000000000000000000000000164'
assert re.fullmatch('[a-f0-9]{40}',commit)
for pkg in (staff,native,flow):
 for f in ('RELEASE_APPROVAL.json','VERIFICATION_REPORT_KO.md'):(pkg/f).unlink(missing_ok=True)
 filename='README_KO.md' if pkg==flow else 'README_KO.txt'
 (pkg/filename).write_bytes((f'''RE:FOUM 1.9.164 누적 업데이트

기존 테마가 기본입니다. 답신 알림은 원래 발신 부서 전체로 가며 발신 기기가 확인된 경우 해당 기기만 선택할 수 있습니다.
펄 화이트는 선택형입니다. 서버를 먼저 업데이트하고 직원용을 적용합니다. 1.9.162 및 1.9.163의 이전 변경을 포함합니다. 화면 설정에서 리퀴드 글래스 베타를 선택할 수 있습니다.
운영 설치는 같은 빌드의 Windows 승인 파일과 무결성 검사를 모두 통과한 ZIP만 가능합니다.
서버와 직원용 ZIP을 혼용하지 마세요. 원본 자료와 기존 설정은 별도로 백업하세요.
구버전 체크섬이 일치하는지 먼저 확인하고, 적용 후 실행·호출·스피커를 현장에서 점검하세요.
''').encode('utf-8-sig'))
 for gate in ['RELEASE_GATE.ps1','release-gate.cjs']:
  assert b'glass-opt-in' in (pkg/gate).read_bytes()
 for n in P.META:
  v=read(pkg/n);v.update(baseSourceCommit=P.PUBLISHED_COMMIT,sourceCommit=commit,sourceCommitKind='github' if os.getenv('GITHUB_ACTIONS')=='true' else 'local-candidate',productVersion=P.NEW,nativeFileVersion=P.NEW+'.0',installerBuild=m['installerBuild'],compatibilityTargets=[x['id'] for x in m['baselines']],candidate='Only install in production with the same-build Windows approval',baselineArchivesSha256={k:v[1] for k,v in P.ARCHIVES.items()},candidatePatchesSha256={n:P.digest(here/n) for n in ['flow.patch','native.patch','delta.json']},candidatePreparerSha256=P.digest(Path(__file__)))
  P.json_write(pkg/n,v)
 if pkg==flow:(pkg/'CHANGED_FILES.txt').write_bytes(('RE:FOUM 1.9.164\n'+'\n'.join(delta['flow'])+'\n').encode())
 P.inventory(pkg)
assert P.tree_inventory(native)==P.tree_inventory(staff)
subprocess.run(['node',str(flow/'VERIFY_PACKAGE.cjs')],check=True)
subprocess.run(['node','--test',str(test)],check=True)
