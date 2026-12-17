"""Assemble the 1.9.167 candidate from the two signed-off 1.9.166 ZIPs.
Strictly pin all changes and preserve historical installer identity checks.
"""
from pathlib import Path
import hashlib,json,os,re,shutil,subprocess,sys
import importlib.util
here=Path(__file__).resolve().parent
root=here.parent
spec=importlib.util.spec_from_file_location('verified_utils',root/'validation158/prepare.py')
P=importlib.util.module_from_spec(spec);spec.loader.exec_module(P)
P.OLD,P.NEW='1.9.166','1.9.167'
P.PUBLISHED_COMMIT='2ae96c1dfeea4328576b7114baf32754f882d244'
P.ARCHIVES={'SIGNAL': ('Install_Update', '325a9cd26238d225152dae9ecbbf9ae92ad669991efb54421dfb70db5552f2ab'), 'FLOW': ('Update', 'fd6d662f706233179acfbbd17ad472535e71a3de27f4fd11e2f00b57ce4a4d42')}
release,dest=map(Path,sys.argv[1:3])
dest=dest.resolve();dest.mkdir(parents=True,exist_ok=True)
archives=P.pinned_inputs(release)
for role,a in archives.items():
 P.extract_fixture(a,role,dest)
 shutil.copytree(dest/(role+'_1.9.166'),dest/(role+'_1.9.167'))
old,flow,staff=[dest/n for n in ['FLOW_1.9.166','FLOW_1.9.167','SIGNAL_1.9.167']]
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
for v in [160,161,162,163,164,165]:unpack_older(v)
# The local theme resources are shipped from the authenticated application's own origin.
# Absent assets must be absent, including on every historical baseline.
assert {p.relative_to(here/'changed').as_posix() for p in (here/'changed').rglob('*') if p.is_file()}==set(delta['flow'])
for name,meta in delta['flow'].items():
 p=files/name
 assert not Path(name).is_absolute() and '..' not in Path(name).parts
 assert previous.get(name)==meta['before']==(P.digest(p) if p.exists() else None),name
 if name not in previous:
  assert name.startswith('public/sage/')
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
def version_bytes(data):return data.replace(b'1.9.166',b'1.9.167').replace(b'workflow-166',b'workflow-167').replace(b'RELEASE_166_FILES',b'RELEASE_167_FILES')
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
 touch(p,"'1.9.165','1.9.167'].includes(pkg.version)","'1.9.165','1.9.166','1.9.167'].includes(pkg.version)")
for p in controllers:
 source=p.read_bytes()
 line=next(l for l in initial.read_bytes().splitlines() if l.startswith(b'const RELEASE_166_FILES='))
 source,n=re.subn(rb'(const RELEASE_167_FILES=\{[^\n]+?\};)',lambda v:line+b'\nconst RELEASE_167_FILES='+json.dumps(pins,separators=(',',':')).encode()+b';',source)
 assert n==1,p
 p.write_bytes(source)
 touch(p,'?RELEASE_165_FILES:RELEASE_167_FILES;',"?RELEASE_165_FILES:pkg.version==='1.9.166'?RELEASE_166_FILES:RELEASE_167_FILES;")
P.manifest_update(m,previous,pins,P.digest(initial),P.digest(controllers[0]))
P.json_write(flow/'manifest.json',m)
old_start=P.digest(old/'NativeHost/WindowsApp/StaffRuntime/START_ALL.ps1')
for pkg in (native,staff):
 ps=pkg/'STAFF_FIX67_QUICK_WORK.ps1'
 touch(ps,"'1.9.167' {'V1_9_166_CONTROLLER_SHA256.txt'}","'1.9.166' {'V1_9_166_CONTROLLER_SHA256.txt'}\n  '1.9.167' {'V1_9_167_CONTROLLER_SHA256.txt'}")
 touch(ps,"'1.9.165','1.9.167'","'1.9.165','1.9.166','1.9.167'")
 touch(ps,"$allowed=if($Release -eq '1.9.165')","$allowed=if($Release -eq '1.9.166'){@('"+old_start+"')} elseif($Release -eq '1.9.165')")
 (pkg/'WindowsApp/V1_9_167_CONTROLLER_SHA256.txt').write_bytes((P.digest(pkg/'WindowsApp/server-start.cjs')+'\n').encode())
touch(flow/'VERIFY_PACKAGE.cjs','V1_9_166_CONTROLLER_SHA256','V1_9_167_CONTROLLER_SHA256')
anchor=" if(kind==='verified'&&baseline==='1.9.165-approved')"
touch(flow/'launcher-state.cjs',anchor," if(kind==='verified'&&baseline==='1.9.166-approved')return actual==='"+old_start+"';\n"+anchor)
touch(flow/'INTEGRATED_R10.ps1',"'1.9.165-approved'","'1.9.166-approved','1.9.165-approved'")
test=flow/'release-v151-candidate.test.cjs'
touch(test,"v165 dock, core and appointment modules and presets","v166 dock, core and appointment modules and presets")
touch(test,"b.id==='1.9.165-approved'","b.id==='1.9.166-approved'")
touch(test,'0c01c3128dad0c8cca74c7f65fc93f88a3420886b68b5315769ec0f2b67ae35c',pins['public/fix67/quick.js'])
commit=os.environ.get('GITHUB_SHA') or '0000000000000000000000000000000000000167'
assert re.fullmatch('[a-f0-9]{40}',commit)
for pkg in (staff,native,flow):
 for f in ('RELEASE_APPROVAL.json','VERIFICATION_REPORT_KO.md'):(pkg/f).unlink(missing_ok=True)
 filename='README_KO.md' if pkg==flow else 'README_KO.txt'
 (pkg/filename).write_bytes((f'''RE:FOUM 1.9.167 누적 업데이트

세이지 화면 설정 · 2열 베드 · 원형 타이머 · 접이식 베드 상세 · 호출바 조절\n화면 설정에서 색상 및 유리 효과를 선택하세요. 기존에 저장한 베드 보기 방식은 유지합니다.\n간편업무 · 직원채팅 · 미니게임을 통합앱과 웹 사이드바, SIGNAL 탭에서 열 수 있습니다.
제목줄의 … 또는 설정에서 상단 메뉴를 편집할 수 있습니다.
직원과 여행할 때 업무 복귀만으로 판이 정지되지 않습니다. 함께 일시정지를 요청하고 전원 동의 후 저장하세요.
여행은 같은 서버의 같은 계정으로 이어서 진행합니다. 서버의 별도 암호화 파일과 계정 키를 함께 보존하세요.
대전 채팅에는 진료 정보를 적지 마세요. 백업 후 FLOW 서버, SIGNAL 직원 순서로 적용합니다.
운영 설치는 같은 빌드의 Windows 승인 파일과 무결성 검사를 모두 통과한 ZIP만 가능합니다.
서버와 직원용 ZIP을 혼용하지 마세요. 원본 자료와 기존 설정은 별도로 백업하세요.
구버전 체크섬이 일치하는지 먼저 확인하고, 적용 후 실행·호출·스피커를 현장에서 점검하세요.
''').encode('utf-8-sig'))
 for gate in ['RELEASE_GATE.ps1','release-gate.cjs']:
  assert b'glass-opt-in' in (pkg/gate).read_bytes()
 for n in P.META:
  v=read(pkg/n);v.update(baseSourceCommit=P.PUBLISHED_COMMIT,sourceCommit=commit,sourceCommitKind='github' if os.getenv('GITHUB_ACTIONS')=='true' else 'local-candidate',productVersion=P.NEW,nativeFileVersion=P.NEW+'.0',installerBuild=m['installerBuild'],compatibilityTargets=[x['id'] for x in m['baselines']],candidate='Only install in production with the same-build Windows approval',baselineArchivesSha256={k:v[1] for k,v in P.ARCHIVES.items()},candidatePatchesSha256={n:P.digest(here/n) for n in ['delta.json','UnifiedWindow.cs']},candidatePreparerSha256=P.digest(Path(__file__)))
  P.json_write(pkg/n,v)
 if pkg==flow:(pkg/'CHANGED_FILES.txt').write_bytes(('RE:FOUM 1.9.167\n'+'\n'.join(delta['flow'])+'\n').encode())
 P.inventory(pkg)
assert P.tree_inventory(native)==P.tree_inventory(staff)
subprocess.run(['node',str(flow/'VERIFY_PACKAGE.cjs')],check=True)
subprocess.run(['node','--test',str(test)],check=True)
