"""Assemble the 1.9.193 candidate from the two signed-off 1.9.192 ZIPs.
Strictly pin all changes and preserve historical installer identity checks.
"""
from pathlib import Path
import hashlib,json,os,re,shutil,subprocess,sys
import importlib.util
here=Path(__file__).resolve().parent
root=here.parent
spec=importlib.util.spec_from_file_location('verified_utils',root/'validation158/prepare.py')
P=importlib.util.module_from_spec(spec);spec.loader.exec_module(P)
P.OLD,P.NEW='1.9.192','1.9.193'
P.PUBLISHED_COMMIT='4faddaa191eacd66b0bc5d7112654d1b53456356'
P.ARCHIVES={'SIGNAL': ('Install_Update', '6bbd66a16fb0cf3307ea2f3d45e65607932bb5671243bdc3ab90642abaab6d7f'), 'FLOW': ('Update', '55e84cba90f465bb725a53cc407177e2d60b80bff30b445ea38eade921e49a33')}
release,dest=map(Path,sys.argv[1:3])
dest=dest.resolve();dest.mkdir(parents=True,exist_ok=True)
for role,a in P.pinned_inputs(release).items():
 listing=(release/'SHA256SUMS.txt').read_text(encoding='utf-8-sig').splitlines()
 assert [line for line in listing if line.endswith('  '+a.name)]==[P.digest(a)+'  '+a.name],a.name
 P.extract_fixture(a,role,dest)
 shutil.copytree(dest/(role+'_1.9.192'),dest/(role+'_1.9.193'))
old,flow,staff=[dest/n for n in ['FLOW_1.9.192','FLOW_1.9.193','SIGNAL_1.9.193']]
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
versions=range(192,183,-1)
archivePins=read(here/'archives.json')
for n in versions:
 directory=root/f'releases/v1.9.{n}'
 assert len(archivePins[str(n)])==2
 for name,sha in archivePins[str(n)].items():
  assert P.digest(directory/name)==sha and sha+'  '+name in (directory/'SHA256SUMS.txt').read_text(encoding='utf-8-sig').splitlines()
for v in [160,180,*range(184,192)]:unpack_older(v)
# The local theme resources are shipped from the authenticated application's own origin.
# Absent assets must be absent, including on every historical baseline.
assert {p.relative_to(here/'changed').as_posix() for p in (here/'changed').rglob('*') if p.is_file()}==set(delta['flow'])
# Previously unchanged files ship with the common base, outside the update ZIP.
fixed={n:P.digest(root/n) for n in ['scripts/restore-portable.cjs', 'scripts/verify-backup.cjs', 'server/portable-backup.cjs', 'server/timeline.cjs', 'src/safety-v1916.js']}
for name,h in fixed.items():assert read(root/'validation192/delta.json')['flow'][name]=={'before':h,'after':previous[name]}
name='src/journal.js'
unchanged=P.digest(root/name)
assert unchanged=='9526a3c61166a34b4913442709149dc74224416a427dd5aaa45fe2ff0b2981e8' and name not in previous and delta['flow'][name]['before']==unchanged
assert m['prerequisites'].pop(name,unchanged)==unchanged
previous[name]=unchanged
shutil.copyfile(root/name,files/name)
m['files'].append({'path':name,'before':[unchanged],'after':unchanged})
for row in m['baselines']+m['historicalBaselines']:row['hashes'][name]=unchanged
for name,meta in delta['flow'].items():
 p=files/name
 assert not Path(name).is_absolute() and '..' not in Path(name).parts
 assert previous.get(name)==meta['before']==(P.digest(p) if p.exists() else None),name
 if name not in previous:
  assert re.fullmatch(r'public/fix67/mini/spot-(?:story|wonder|journey|festival)\.webp',name) or re.fullmatch(r'(?:server|src|public(?:/sage|/fix67(?:/mini)?)?)/[a-zA-Z0-9_.-]+\.(?:js|cjs|mjs|css)',name)
  m['files'].append({'path':name,'before':[None],'after':None})
  previous[name]=None
  for baseline in m['baselines']:baseline['hashes'][name]=None
 p.parent.mkdir(parents=True,exist_ok=True)
 shutil.copyfile(here/'changed'/name,p)
 assert P.digest(p)==meta['after'],name
for identity in ['SOURCE_COMMIT.json','SOURCE_INFO.json','RELEASE_APPROVAL.json','SHA256SUMS.txt']:
 shutil.copyfile(native/identity,staff/identity)
assert P.tree_inventory(native)==P.tree_inventory(staff)
# These are stable helper names, not the release number. Catch mismatched
# reflection bindings before launching the Windows scenarios.
receiver=(native/'WindowsApp/src/ReceiverApp.cs').read_text(encoding='utf-8-sig')
for script in ('update-test.ps1','final-agent.ps1'):
 bindings=(here/script).read_text(encoding='utf-8-sig')
 for method,prefix in [('GetField','const string '),('GetMethod','static bool ')]:
  helper=re.search(method+r"\('([A-Za-z0-9]+)'",bindings)[1]
  assert prefix+helper in receiver,(script,helper)
for pkg in (native,staff):
 for name,meta in delta['native'].items():
  p=pkg/'WindowsApp'/name
  assert P.digest(p)==meta['before'],name
  shutil.copyfile(here/p.name,p)
  assert P.digest(p)==meta['after'],name
def version_bytes(data):return data.replace(b'1.9.192',b'1.9.193').replace(b'workflow-192',b'workflow-193').replace(b'RELEASE_192_FILES',b'RELEASE_193_FILES')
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
 touch(p,"'1.9.191','1.9.193'].includes(pkg.version)","'1.9.191','1.9.192','1.9.193'].includes(pkg.version)")
for p in controllers:
 source=p.read_bytes()
 line=next(l for l in initial.read_bytes().splitlines() if l.startswith(b'const RELEASE_192_FILES='))
 source,n=re.subn(rb'(const RELEASE_193_FILES=\{[^\n]+?\};)',lambda v:line+b'\nconst RELEASE_193_FILES='+json.dumps(pins,separators=(',',':')).encode()+b';',source)
 assert n==1,p
 p.write_bytes(source)
 touch(p,'?RELEASE_191_FILES:RELEASE_193_FILES;',"?RELEASE_191_FILES:pkg.version==='1.9.192'?RELEASE_192_FILES:RELEASE_193_FILES;")
P.manifest_update(m,previous,pins,P.digest(initial),P.digest(controllers[0]))
m['installerBuild']='1.9.193-workflow'
# Derive the exact, complete inventory from each published ZIP. An absent
# file has a null input hash. Do not grant a wildcard for historical files.
prior={x['id']:x for x in m['baselines']+m['historicalBaselines']}
m['baselines']=[]
for n in versions:
 identity=f'1.9.{n}-approved'
 baseline=dest/f'FLOW_1.9.{n}'
 known={x['path']:x['after'] for x in read(baseline/'manifest.json')['files']}
 assert known.keys()<=pins.keys()
 assert all(P.digest(baseline/'files'/path)==sha for path,sha in known.items())
 if n<192:
  assert not known.keys()&fixed.keys()
  known.update(fixed)
 known['src/journal.js']=unchanged
 assert all(prior[identity]['hashes'].get(name)==known.get(name) for name in pins),identity
 assert P.digest(baseline/'controllers/current.cjs') in m['controllers']
 rows={name:known.get(name) for name in pins}
 m['baselines'].append({'id':identity,'hashes':rows})
 for item in m['files']:
  expected=rows[item['path']]
  if expected not in item['before']:item['before'].append(expected)
 del prior[identity]
m['historicalBaselines']=list(prior.values())
P.json_write(flow/'manifest.json',m)
touch(flow/'PATCH_CENTER.ps1','서버 설치기 192','서버 설치기 193')
old_start=P.digest(old/'NativeHost/WindowsApp/StaffRuntime/START_ALL.ps1')
for pkg in (native,staff):
 ps=pkg/'STAFF_FIX67_QUICK_WORK.ps1'
 touch(ps,"'1.9.193' {'V1_9_192_CONTROLLER_SHA256.txt'}","'1.9.192' {'V1_9_192_CONTROLLER_SHA256.txt'}\n  '1.9.193' {'V1_9_193_CONTROLLER_SHA256.txt'}")
 touch(ps,"'1.9.191','1.9.193'","'1.9.191','1.9.192','1.9.193'")
 touch(ps,"$allowed=if($Release -eq '1.9.191')","$allowed=if($Release -eq '1.9.192'){@('"+old_start+"')} elseif($Release -eq '1.9.191')")
 (pkg/'WindowsApp/V1_9_193_CONTROLLER_SHA256.txt').write_bytes((P.digest(pkg/'WindowsApp/server-start.cjs')+'\n').encode())
touch(flow/'VERIFY_PACKAGE.cjs','V1_9_192_CONTROLLER_SHA256','V1_9_193_CONTROLLER_SHA256')
anchor=" if(kind==='verified'&&baseline==='1.9.191-approved')"
touch(flow/'launcher-state.cjs',anchor," if(kind==='verified'&&baseline==='1.9.192-approved')return actual==='"+old_start+"';\n"+anchor)
touch(flow/'INTEGRATED_R10.ps1',"'1.9.191-approved'","'1.9.192-approved','1.9.191-approved'")
test=flow/'release-v151-candidate.test.cjs'
touch(test,'v191 controls, clinical logic and presets with reviewed v192 updates','v192 controls, clinical logic and presets with reviewed v193 updates')
touch(test,"b.id==='1.9.191-approved'","b.id==='1.9.192-approved'")
# The 192 candidate already pins these files individually. Always assert every
# incoming digest matches our baseline before accepting the reviewed payload.
for name in ['src/core.js','src/bed-board.css','public/fix67/quick.js']:
 old_hash=previous[name]
 assert old_hash==P.digest(old/'files'/name)
 assert test.read_bytes().count(old_hash.encode())==1,name
 if name in delta['flow']:
  change=delta['flow'][name]
  assert old_hash==change['before'] and pins[name]==change['after']
  touch(test,old_hash,change['after'])
commit=os.environ.get('GITHUB_SHA') or '0000000000000000000000000000000000000190'
assert re.fullmatch('[a-f0-9]{40}',commit)
for pkg in (staff,native,flow):
 for f in ('RELEASE_APPROVAL.json','VERIFICATION_REPORT_KO.md'):(pkg/f).unlink(missing_ok=True)
 filename='README_KO.md' if pkg==flow else 'README_KO.txt'
 (pkg/filename).write_bytes((f'''RE:FOUM 1.9.193 업데이트{'' if pkg!=flow else ' · 서버 설치기 193'}

1.9.184~1.9.192에서 1.9.193로 직접 업데이트합니다. 호출 수신 확인, 동시 업무, 서버 점검 및 백업 복구를 개선했습니다.
업무 전 서버 자동 점검에서 종료 상태와 백업 오류를 확인하세요. 수신 정보에는 유효 시간이 있습니다.
설치 전에 서버를 정상 종료하고 전체 자료 폴더와 계정 파일, 설정, 최근 외부 백업을 별도 보관하세요.
누적 내원 128건부터 서버를 시작할 때 분리 저장을 검사합니다. 디스크 여유와 응답 속도 진단의 검증 시각을 확인하세요.
원복할 때에는 1.9.193 서버를 정상 종료하고 최신 기록 재결합과 백업을 확인한 뒤 진행하세요. 강제 종료 시에는 먼저 같은 버전에서 재시작합니다.
64MB를 초과한 외부 백업은 .ptbackup과 .part 파일들을 함께 보관하고 1.9.193 복구 도구로 여세요.
기기 도착은 직원 확인과 다릅니다. 가림 중이거나 답신이 늦으면 데스크에 직접 확인하세요.
치료 시작 전 환자와 치료 항목, 시간을 확인하세요. 타이머는 기기를 조작하지 않습니다. 서버 응답이 늦어지면 최신 기록을 먼저 확인하세요.
업무 시작 전 각 PC의 수신 장소와 호출음 설정을 확인하세요. 기기 수신이나 프로그램의 음성 출력 요청만으로 스피커에서 소리가 들렸는지 알 수 없습니다. 시험 호출 후 직원이 소리까지 직접 확인하세요.
종료 예정 색상은 화면 설정에서, 간편업무 표시 방식은 SIGNAL 설정에서 바꿀 수 있습니다.
일괄 배정은 등록할 치료와 베드를 확인한 뒤 순차 저장합니다. 중단 시 완료 건수를 확인하세요.
인수인계와 변경 이력은 치료실 요약에서 확인합니다. 정정과 취소는 기존 권한을 적용합니다.
미니게임의 테마 설정에서 파도섬을 선택하면 여덟 게임에 적용됩니다. 처음에는 포근한 테마로 시작합니다.
틀린 그림 찾기는 그림 20장과 난이도 9단계가 있습니다. 시간 제한 없이 풀거나 90초에 도전할 수 있습니다.
카드 뒤집기와 마피아는 난이도 5단계입니다. 마피아의 낮 토론과 밤 팀 대화는 게임 방에서 진행하세요.
업무 도구에서 빠른 검색, 분리창, 화면 가리기, 개인 화면 설정과 PC 점검을 이용하세요.
외부 웹에는 환자 정보와 비밀번호가 포함된 URL을 입력하지 마세요. 공용 PC에서는 외부 사이트에서도 로그아웃하세요.
직원 라운지와 예약, 첨부, 여행의 별도 저장 자료는 서버 데이터 폴더를 통째로 백업하세요.
Windows 창 테마는 서버와 직원 앱 양쪽 모두 1.9.193으로 업데이트한 후 앱을 다시 실행하면 적용됩니다. 1.9.181 이상 직원 앱은 관리자가 자동 업데이트를 허용하고 연결·예약 조건을 충족하면 자동 설치할 수 있습니다.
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
  v=read(pkg/n);v.update(baseSourceCommit=P.PUBLISHED_COMMIT,sourceCommit=commit,sourceCommitKind='github' if os.getenv('GITHUB_ACTIONS')=='true' else 'local-candidate',productVersion=P.NEW,nativeFileVersion=P.NEW+'.0',installerBuild=m['installerBuild'],compatibilityTargets=[x['id'] for x in m['baselines']],candidate='Only install in production with the same-build Windows approval',supportedArchiveHashes=archivePins,baselineArchivesSha256={k:v[1] for k,v in P.ARCHIVES.items()},candidatePatchesSha256={n:P.digest(here/n) for n in ['delta.json']+sorted(p.name for p in here.glob('*.cs') if p.name!='WindowsNativeGlassSmoke.cs')},candidatePreparerSha256=P.digest(Path(__file__)))
  P.json_write(pkg/n,v)
 if pkg==flow:(pkg/'CHANGED_FILES.txt').write_bytes(('RE:FOUM 1.9.193\n'+'\n'.join(delta['flow'])+'\n').encode())
 P.inventory(pkg)
assert P.tree_inventory(native)==P.tree_inventory(staff)
subprocess.run(['node',str(flow/'VERIFY_PACKAGE.cjs')],check=True)
subprocess.run(['node','--test',str(test)],check=True)
