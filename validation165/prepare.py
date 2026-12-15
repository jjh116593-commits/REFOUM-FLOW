"""Assemble the 1.9.165 candidate from the two signed-off 1.9.164 ZIPs.
Strictly pin all changes and preserve historical installer identity checks.
"""
from pathlib import Path
import hashlib,json,os,re,shutil,subprocess,sys
import importlib.util
here=Path(__file__).resolve().parent
root=here.parent
spec=importlib.util.spec_from_file_location('verified_utils',root/'validation158/prepare.py')
P=importlib.util.module_from_spec(spec);spec.loader.exec_module(P)
P.OLD,P.NEW='1.9.164','1.9.165'
P.PUBLISHED_COMMIT='9c2e7a47f76969a7db9dc5adef54b53af2c79560'
P.ARCHIVES={'FLOW':('Update','0895115a39a258260d67735f721fde3e8615207206d168da0ec02ce76697700e'),'SIGNAL':('Install_Update','cd27377ac5dc53bfdbb75c6f00020b037331ea3cea00ee1ebfaaeba6ec4937c9')}
release,dest=map(Path,sys.argv[1:3])
dest=dest.resolve();dest.mkdir(parents=True,exist_ok=True)
archives=P.pinned_inputs(release)
for role,a in archives.items():
 P.extract_fixture(a,role,dest)
 shutil.copytree(dest/(role+'_1.9.164'),dest/(role+'_1.9.165'))
old,flow,staff=[dest/n for n in ['FLOW_1.9.164','FLOW_1.9.165','SIGNAL_1.9.165']]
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
for v in [160,161,162,163]:unpack_older(v)
# The new games are shipped from the authenticated application's own origin.
# Absent assets must be absent, including on every historical baseline.
assert {p.relative_to(here/'changed').as_posix() for p in (here/'changed').rglob('*') if p.is_file()}==set(delta['flow'])
for name,meta in delta['flow'].items():
 p=files/name
 assert not Path(name).is_absolute() and '..' not in Path(name).parts
 assert previous.get(name)==meta['before']==(P.digest(p) if p.exists() else None),name
 if name not in previous:
  assert name.startswith('public/fix67/mini/')
  m['files'].append({'path':name,'before':[None],'after':None})
  previous[name]=None
  for baseline in m['baselines']:baseline['hashes'][name]=None
 p.parent.mkdir(parents=True,exist_ok=True)
 shutil.copyfile(here/'changed'/name,p)
 assert P.digest(p)==meta['after'],name
assert P.tree_inventory(native)==P.tree_inventory(staff)
for pkg in (native,staff):
 for name,meta in delta['native'].items():
  p=pkg/'WindowsApp'/name
  assert P.digest(p)==meta['before'],name
  shutil.copyfile(here/p.name,p)
  assert P.digest(p)==meta['after'],name
def version_bytes(data):return data.replace(b'1.9.164',b'1.9.165').replace(b'workflow-164',b'workflow-165').replace(b'RELEASE_164_FILES',b'RELEASE_165_FILES')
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
 touch(p,"'1.9.163','1.9.165'].includes(pkg.version)","'1.9.163','1.9.164','1.9.165'].includes(pkg.version)")
for p in controllers:
 source=p.read_bytes()
 line=next(l for l in initial.read_bytes().splitlines() if l.startswith(b'const RELEASE_164_FILES='))
 source,n=re.subn(rb'(const RELEASE_165_FILES=\{[^\n]+?\};)',lambda v:line+b'\nconst RELEASE_165_FILES='+json.dumps(pins,separators=(',',':')).encode()+b';',source)
 assert n==1,p
 p.write_bytes(source)
 touch(p,'?RELEASE_163_FILES:RELEASE_165_FILES;',"?RELEASE_163_FILES:pkg.version==='1.9.164'?RELEASE_164_FILES:RELEASE_165_FILES;")
P.manifest_update(m,previous,pins,P.digest(initial),P.digest(controllers[0]))
P.json_write(flow/'manifest.json',m)
old_start=P.digest(old/'NativeHost/WindowsApp/StaffRuntime/START_ALL.ps1')
for pkg in (native,staff):
 ps=pkg/'STAFF_FIX67_QUICK_WORK.ps1'
 touch(ps,"'1.9.165' {'V1_9_164_CONTROLLER_SHA256.txt'}","'1.9.164' {'V1_9_164_CONTROLLER_SHA256.txt'}\n  '1.9.165' {'V1_9_165_CONTROLLER_SHA256.txt'}")
 touch(ps,"'1.9.163','1.9.165'","'1.9.163','1.9.164','1.9.165'")
 touch(ps,"$allowed=if($Release -eq '1.9.163')","$allowed=if($Release -eq '1.9.164'){@('"+old_start+"')} elseif($Release -eq '1.9.163')")
 (pkg/'WindowsApp/V1_9_165_CONTROLLER_SHA256.txt').write_bytes((P.digest(pkg/'WindowsApp/server-start.cjs')+'\n').encode())
touch(flow/'VERIFY_PACKAGE.cjs','V1_9_164_CONTROLLER_SHA256','V1_9_165_CONTROLLER_SHA256')
anchor=" if(kind==='verified'&&baseline==='1.9.163-approved')"
touch(flow/'launcher-state.cjs',anchor," if(kind==='verified'&&baseline==='1.9.164-approved')return actual==='"+old_start+"';\n"+anchor)
touch(flow/'INTEGRATED_R10.ps1',"'1.9.163-approved'","'1.9.164-approved','1.9.163-approved'")
test=flow/'release-v151-candidate.test.cjs'
touch(test,"v163 dock, queue and appointment modules and presets","v164 dock, core and appointment modules and presets")
touch(test,"b.id==='1.9.163-approved'","b.id==='1.9.164-approved'")
# QuickWork has the requested shorter '입력' label and accessible description only.
# Pin its reviewed change separately from the preserved modules.
touch(test,"'public/fix67/quick.js','public/fix67/dock.js'","'public/fix67/dock.js'")
with test.open('ab') as f:
 f.write(b"\ntest('reviewed QuickWork payload',()=>assert.equal(sha(fs.readFileSync(path.join(source,'public/fix67/quick.js'))),'7779e4e8339c3dfbad54f11f250010a6fcc6dd41eef51ad0d2909c412b9b7738'));\n")
commit=os.environ.get('GITHUB_SHA') or '0000000000000000000000000000000000000165'
assert re.fullmatch('[a-f0-9]{40}',commit)
for pkg in (staff,native,flow):
 for f in ('RELEASE_APPROVAL.json','VERIFICATION_REPORT_KO.md'):(pkg/f).unlink(missing_ok=True)
 filename='README_KO.md' if pkg==flow else 'README_KO.txt'
 (pkg/filename).write_bytes((f'''RE:FOUM 1.9.165 누적 업데이트

간편업무의 직원채팅 왼쪽에서 미니게임을 엽니다. 통합앱 사이드바에서는 대기와 베드 옆 미니게임을 선택하세요.\n기본 테마는 포근한 테마이며, 소리는 처음에 꺼져 있습니다. 게임 설정과 퍼즐 기록은 각 기기에 직원별로 저장됩니다.\n동료 오목은 같은 서버에서만 가능합니다. 재시작하거나 30분 동안 착수하지 않으면 대국이 종료될 수 있습니다. 대국 채팅에 환자 정보를 입력하지 마세요.\n업무 앱은 기존 테마가 기본입니다. 답신 알림은 원래 발신 부서 전체로 가며 발신 기기가 확인된 경우 해당 기기만 선택할 수 있습니다.
펄 화이트는 선택형입니다. 서버를 먼저 업데이트하고 직원용을 적용합니다. 1.9.163 및 1.9.164의 이전 변경을 포함합니다. 화면 설정에서 리퀴드 글래스 베타를 선택할 수 있습니다.
운영 설치는 같은 빌드의 Windows 승인 파일과 무결성 검사를 모두 통과한 ZIP만 가능합니다.
서버와 직원용 ZIP을 혼용하지 마세요. 원본 자료와 기존 설정은 별도로 백업하세요.
구버전 체크섬이 일치하는지 먼저 확인하고, 적용 후 실행·호출·스피커를 현장에서 점검하세요.
''').encode('utf-8-sig'))
 for gate in ['RELEASE_GATE.ps1','release-gate.cjs']:
  assert b'glass-opt-in' in (pkg/gate).read_bytes()
 for n in P.META:
  v=read(pkg/n);v.update(baseSourceCommit=P.PUBLISHED_COMMIT,sourceCommit=commit,sourceCommitKind='github' if os.getenv('GITHUB_ACTIONS')=='true' else 'local-candidate',productVersion=P.NEW,nativeFileVersion=P.NEW+'.0',installerBuild=m['installerBuild'],compatibilityTargets=[x['id'] for x in m['baselines']],candidate='Only install in production with the same-build Windows approval',baselineArchivesSha256={k:v[1] for k,v in P.ARCHIVES.items()},candidatePatchesSha256={n:P.digest(here/n) for n in ['delta.json','StaffChatWindow.cs']},candidatePreparerSha256=P.digest(Path(__file__)))
  P.json_write(pkg/n,v)
 if pkg==flow:(pkg/'CHANGED_FILES.txt').write_bytes(('RE:FOUM 1.9.165\n'+'\n'.join(delta['flow'])+'\n').encode())
 P.inventory(pkg)
assert P.tree_inventory(native)==P.tree_inventory(staff)
subprocess.run(['node',str(flow/'VERIFY_PACKAGE.cjs')],check=True)
subprocess.run(['node','--test',str(test)],check=True)
