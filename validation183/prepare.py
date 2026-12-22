"""Assemble the 1.9.183 candidate from the two signed-off 1.9.182 ZIPs.
Strictly pin all changes and preserve historical installer identity checks.
"""
from pathlib import Path
import hashlib,json,os,re,shutil,subprocess,sys
import importlib.util
here=Path(__file__).resolve().parent
root=here.parent
spec=importlib.util.spec_from_file_location('verified_utils',root/'validation158/prepare.py')
P=importlib.util.module_from_spec(spec);spec.loader.exec_module(P)
P.OLD,P.NEW='1.9.182','1.9.183'
P.PUBLISHED_COMMIT='8acfb3b348a8a3f13636bdb3f67b8e70371e0a9b'
P.ARCHIVES={'SIGNAL':('Install_Update','37dd963d4710d02b61040ccf5a9089a4f4e0b3793c966ab5bbb796b705a4b3e5'),'FLOW':('Update','e9a556cf11072a8763c0466dfcd61dc5cb9fbaecb74d7806cb64f13cb8863b35')}
release,dest=map(Path,sys.argv[1:3])
dest=dest.resolve();dest.mkdir(parents=True,exist_ok=True)
# The R2 fix only changed the installer, release approvals and provenance.
seed=dest/'seed';seed.mkdir()
shutil.copyfile(release.parent/'v1.9.182-r2/REFOUM_FLOW_v1.9.182_Update_R2.zip',seed/'REFOUM_FLOW_v1.9.182_Update.zip')
shutil.copyfile(release/'REFOUM_SIGNAL_v1.9.182_Install_Update.zip',seed/'REFOUM_SIGNAL_v1.9.182_Install_Update.zip')
for role,a in P.pinned_inputs(seed).items():
 P.PUBLISHED_COMMIT='8acfb3b348a8a3f13636bdb3f67b8e70371e0a9b' if role=='FLOW' else 'd1cdcdcb724f1a9d34c3d853a0a57b4b220d718f'
 P.extract_fixture(a,role,dest)
 shutil.copytree(dest/(role+'_1.9.182'),dest/(role+'_1.9.183'))
P.PUBLISHED_COMMIT='8acfb3b348a8a3f13636bdb3f67b8e70371e0a9b'
old,flow,staff=[dest/n for n in ['FLOW_1.9.182','FLOW_1.9.183','SIGNAL_1.9.183']]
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
for v in [160,161,162,163,164,165,166,167,168,173,180,181]:unpack_older(v)
# The local theme resources are shipped from the authenticated application's own origin.
# Absent assets must be absent, including on every historical baseline.
assert {p.relative_to(here/'changed').as_posix() for p in (here/'changed').rglob('*') if p.is_file()}==set(delta['flow'])
for name,meta in delta['flow'].items():
 p=files/name
 assert not Path(name).is_absolute() and '..' not in Path(name).parts
 assert previous.get(name)==meta['before']==(P.digest(p) if p.exists() else None),name
 if name not in previous:
  assert name.startswith('public/fix67/mini/') or name.startswith('public/sage/') or name in ('server/social182.cjs','server/pc182.cjs','server/care182.cjs')
  m['files'].append({'path':name,'before':[None],'after':None})
  previous[name]=None
  for baseline in m['baselines']:baseline['hashes'][name]=None
 p.parent.mkdir(parents=True,exist_ok=True)
 shutil.copyfile(here/'changed'/name,p)
 assert P.digest(p)==meta['after'],name
for identity in ['SOURCE_COMMIT.json','SOURCE_INFO.json','RELEASE_APPROVAL.json','SHA256SUMS.txt']:
 shutil.copyfile(native/identity,staff/identity)
assert P.tree_inventory(native)==P.tree_inventory(staff)
for pkg in (native,staff):
 for name,meta in delta['native'].items():
  p=pkg/'WindowsApp'/name
  assert P.digest(p)==meta['before'],name
  shutil.copyfile(here/p.name,p)
  assert P.digest(p)==meta['after'],name
def version_bytes(data):return data.replace(b'1.9.182',b'1.9.183').replace(b'workflow-182',b'workflow-183').replace(b'RELEASE_182_FILES',b'RELEASE_183_FILES')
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
 touch(p,"'1.9.181','1.9.183'].includes(pkg.version)","'1.9.181','1.9.182','1.9.183'].includes(pkg.version)")
for p in controllers:
 source=p.read_bytes()
 line=next(l for l in initial.read_bytes().splitlines() if l.startswith(b'const RELEASE_182_FILES='))
 source,n=re.subn(rb'(const RELEASE_183_FILES=\{[^\n]+?\};)',lambda v:line+b'\nconst RELEASE_183_FILES='+json.dumps(pins,separators=(',',':')).encode()+b';',source)
 assert n==1,p
 p.write_bytes(source)
 touch(p,'?RELEASE_181_FILES:RELEASE_183_FILES;',"?RELEASE_181_FILES:pkg.version==='1.9.182'?RELEASE_182_FILES:RELEASE_183_FILES;")
P.manifest_update(m,previous,pins,P.digest(initial),P.digest(controllers[0]))
m['installerBuild']='1.9.183-workflow'
P.json_write(flow/'manifest.json',m)
touch(flow/'PATCH_CENTER.ps1','서버 설치기 R2','서버 설치기 183')
old_start=P.digest(old/'NativeHost/WindowsApp/StaffRuntime/START_ALL.ps1')
for pkg in (native,staff):
 ps=pkg/'STAFF_FIX67_QUICK_WORK.ps1'
 touch(ps,"'1.9.183' {'V1_9_182_CONTROLLER_SHA256.txt'}","'1.9.182' {'V1_9_182_CONTROLLER_SHA256.txt'}\n  '1.9.183' {'V1_9_183_CONTROLLER_SHA256.txt'}")
 touch(ps,"'1.9.181','1.9.183'","'1.9.181','1.9.182','1.9.183'")
 touch(ps,"$allowed=if($Release -eq '1.9.181')","$allowed=if($Release -eq '1.9.182'){@('"+old_start+"')} elseif($Release -eq '1.9.181')")
 (pkg/'WindowsApp/V1_9_183_CONTROLLER_SHA256.txt').write_bytes((P.digest(pkg/'WindowsApp/server-start.cjs')+'\n').encode())
touch(flow/'VERIFY_PACKAGE.cjs','V1_9_182_CONTROLLER_SHA256','V1_9_183_CONTROLLER_SHA256')
anchor=" if(kind==='verified'&&baseline==='1.9.181-approved')"
touch(flow/'launcher-state.cjs',anchor," if(kind==='verified'&&baseline==='1.9.182-approved')return actual==='"+old_start+"';\n"+anchor)
touch(flow/'INTEGRATED_R10.ps1',"'1.9.181-approved'","'1.9.182-approved','1.9.181-approved'")
test=flow/'release-v151-candidate.test.cjs'
touch(test,"v181 dock, core and appointment modules and presets","v182 dock, core and appointment modules and presets")
touch(test,"b.id==='1.9.181-approved'","b.id==='1.9.182-approved'")
touch(test,'9a7d0c473d46f629adc602cef058e9238f43bf0043d963483355dd7df59cdf2b',pins['public/fix67/quick.js'])
commit=os.environ.get('GITHUB_SHA') or '0000000000000000000000000000000000000183'
assert re.fullmatch('[a-f0-9]{40}',commit)
for pkg in (staff,native,flow):
 for f in ('RELEASE_APPROVAL.json','VERIFICATION_REPORT_KO.md'):(pkg/f).unlink(missing_ok=True)
 filename='README_KO.md' if pkg==flow else 'README_KO.txt'
 (pkg/filename).write_bytes((f'''RE:FOUM 1.9.183 누적 업데이트{'' if pkg!=flow else ' · 서버 설치기 183'}

1.9.183에서는 일반 베드 별칭과 치료 상태를 통일하고, 상단 요약과 예약표를 정리했습니다. 관리자 PC별 설치 이력과 재시도, 업무 중 보류, 창 테마와 업무 웹을 지원합니다. 화면 설정에서 호출바 표시 방식을 선택할 수 있습니다. FLOW · SIGNAL · 미니, 웹과 직원 협업 및 관리자 PC 점검 기능을 제공합니다. 중간 버전을 따로 적용하지 않아도 됩니다.
종료 예정 색상은 화면 설정에서, 간편업무 표시 방식은 SIGNAL 설정에서 바꿀 수 있습니다.
일괄 배정은 등록할 치료와 베드를 확인한 뒤 순차 저장합니다. 중단 시 완료 건수를 확인하세요.
인수인계와 변경 이력은 치료실 요약에서 확인합니다. 정정과 취소는 기존 권한을 적용합니다.
미니게임의 테마 설정에서 파도섬을 선택하면 여덟 게임에 적용됩니다. 처음에는 포근한 테마로 시작합니다.
카드 뒤집기, 틀린 그림 찾기, 마피아는 각각 5단계로 플레이할 수 있습니다.
업무 도구에서 빠른 검색, 분리창, 화면 가리기, 개인 화면 설정과 PC 점검을 이용하세요.
외부 웹에는 환자 정보와 비밀번호가 포함된 URL을 입력하지 마세요. 공용 PC에서는 외부 사이트에서도 로그아웃하세요.
직원 라운지와 예약, 첨부, 여행의 별도 저장 자료는 서버 데이터 폴더를 통째로 백업하세요.
직원 PC 자동 업데이트는 181 설치 후 관리자가 허용한 후속 버전부터 지원합니다.
버블팡은 조준 후 발사, 사천성은 그림패와 전통 마작패를 선택할 수 있습니다.
혼자 하는 게임과 기록은 브라우저와 직원 계정별로 저장합니다. 오늘의 도전은 일반 판과 따로 저장됩니다.
버블팡과 사천성 직원 대전은 방에서 함께 일시정지할 수 있습니다. 서버를 재시작하면 해당 대전과 대화가 사라집니다.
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
  v=read(pkg/n);v.update(baseSourceCommit=P.PUBLISHED_COMMIT,sourceCommit=commit,sourceCommitKind='github' if os.getenv('GITHUB_ACTIONS')=='true' else 'local-candidate',productVersion=P.NEW,nativeFileVersion=P.NEW+'.0',installerBuild=m['installerBuild'],compatibilityTargets=[x['id'] for x in m['baselines']],candidate='Only install in production with the same-build Windows approval',baselineArchivesSha256={k:v[1] for k,v in P.ARCHIVES.items()},candidatePatchesSha256={n:P.digest(here/n) for n in ['delta.json']+sorted(p.name for p in here.glob('*.cs') if p.name!='WindowsNativeGlassSmoke.cs')},candidatePreparerSha256=P.digest(Path(__file__)))
  P.json_write(pkg/n,v)
 if pkg==flow:(pkg/'CHANGED_FILES.txt').write_bytes(('RE:FOUM 1.9.183\n'+'\n'.join(delta['flow'])+'\n').encode())
 P.inventory(pkg)
assert P.tree_inventory(native)==P.tree_inventory(staff)
subprocess.run(['node',str(flow/'VERIFY_PACKAGE.cjs')],check=True)
subprocess.run(['node','--test',str(test)],check=True)
