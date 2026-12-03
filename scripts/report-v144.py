"""Validate the exact approved archives and publish the acceptance evidence."""
from pathlib import Path
import json,hashlib,zipfile,base64,html,shutil
root=Path(__file__).resolve().parents[1]
out=root/'final144'; win=root/'reports/v144'; browser=root/'reports/v144-browser'
def read(p):return json.loads(p.read_text(encoding='utf-8-sig'))
def sha(b):return hashlib.sha256(b).hexdigest()
meta=read(out/'FINAL_ACCEPTANCE.json')
assert meta['finalZipAcceptance']=='pass' and meta['isolationTokenRemoved'] is True
packages=read(out/'PACKAGES_SHA256.json')
for p in packages:
 with zipfile.ZipFile(out/p['file']) as z:
  assert sha((out/p['file']).read_bytes())==p['sha256']
  assert z.testzip() is None
  prefix='FLOW_1.9.144/' if 'FLOW_' in p['file'] else 'SIGNAL_1.9.144/'
  approval=json.loads(z.read(prefix+'RELEASE_APPROVAL.json'))
  assert approval['sourceCommit']==meta['sourceCommit'] and approval['runUrl']==meta['runUrl']
  inventory=[]; seen=set()
  for line in z.read(prefix+'SHA256SUMS.txt').decode().splitlines():
   digest,name=line.split('  ',1)
   assert name not in seen;seen.add(name)
   assert sha(z.read(prefix+name))==digest,name
   if Path(name).name not in ['SHA256SUMS.txt','RELEASE_APPROVAL.json']:inventory.append(line)
  assert sha(('\n'.join(sorted(inventory))+'\n').encode())==approval['inventorySha256']
  assert all(v=='pass' for v in approval['checks'].values())
  for proof in approval['evidence']:assert sha((win/proof['file']).read_bytes())==proof['sha256']
  print('VERIFIED FINAL ZIP',p['file'],p['sha256'],len(seen),'files')
oneclick=read(win/'oneclick/result.json')
assert oneclick['savedCredentialLaunches']==2
assert oneclick['passed'] and oneclick['actualExecutableProcess'] and oneclick['phase']=='final-zip'
installed=read(win/'installed-builds.json')
assert any(x['phase']=='final-zip' for x in installed)
assert all(x['sourceCommit']==meta['sourceCommit'] for x in installed)
for n in ['connected-server','connected-staff']:
 assert (win/n/'result.txt').read_text().startswith('PASS:')
assert read(browser/'after/result.json')['passed'] and read(browser/'workflow/result.json')['passed']
checksums=''.join(p['sha256']+'  '+p['file']+'\n' for p in packages)
(out/'REFOUM_v1.9.144_SHA256.txt').write_text(checksums)
(out/'REFOUM_v1.9.144_Apply_Guide_KO.md').write_text((root/'updates/v1.9.144/README_KO.md').read_text()+'\n소스: '+meta['sourceCommit']+'\n검사: '+meta['runUrl']+'\n\n'+checksums,encoding='utf-8')
def image(p,label):
 if not p.exists():raise AssertionError('Missing actual screenshot: '+str(p))
 return '<figure><img alt="'+html.escape(label)+'" src="data:image/png;base64,'+base64.b64encode(p.read_bytes()).decode()+'"><figcaption>'+html.escape(label)+'</figcaption></figure>'
native=next(iter(sorted(win.glob('Popup144-Verification-*'))))
prior=next(iter(sorted(win.glob('Popup143-Verification-*'))))
screens='<h2>상단바 · 실제 Windows WebView</h2>'+image(win/'header-before/expanded-1440.png','v1.9.143 복구본')+image(win/'header-after/expanded-1440.png','v1.9.144')
screens+='<h2>호출창 · 실제 Windows WinForms</h2>'+image(next(iter(sorted(prior.glob('*.png')))),'v1.9.143 복구본')+image(native/'01-compact.png','v1.9.144 초압축형')+image(native/'04-quick.png','빠른 답신형')+image(native/'05-message-zoom.png','메시지 확대')+image(native/'06-long-bottom.png','48pt 긴 메시지 마지막 문장 표시')
screens+='<h2>실제 서버 연결 · 가상 호출 및 답신</h2>'+image(win/'connected-server/connected-webview.png','설치된 통합앱의 실제 FLOW WebView')+image(win/'connected-server/minimized-call.png','통합앱 최소화 상태 호출')+image(win/'connected-staff/tray-call.png','별도 직원 앱 숨김 상태 호출')
screens+='<h2>웹 호출 카드 · Linux Chromium</h2>'+image(browser/'before/calls-1440.png','이전 복구본 · 엔진 1.9.142')+image(browser/'after/calls-1440.png','v1.9.144 · 가운데 정렬과 균등 2열')
body='''<h1>RE:FOUM FLOW v1.9.144 최종 검증 보고서</h1>
<p>v1.9.143 StartupIntegrityRepair에서 직접 적용하는 누적 업데이트입니다. 아래 화면은 격리 Windows와 가상 업무 자료로 검사한 실제 화면입니다.</p>
<h2>설치 차단과 수정</h2><p>기존 144 후보의 의도적인 운영 설치 잠금이 원인이었습니다. release 142라는 문자열만으로 정상 복구본을 거부하지 않고 파일 해시와 원래 배포 이력으로 판정합니다. 사전 검사와 적용 단계가 같은 배포 승인·무결성 기준을 사용합니다. 승인 정보를 강제로 true로 바꾸지 않았습니다.</p>
<ul><li>동일 커밋의 전체 기능·브라우저 검사와 실제 Windows 컴파일·GUI·설치 검사를 통과한 뒤 파일 목록, 빌드 해시, 불변 증거 사본, Actions 실행과 승인 정보를 연결합니다.</li>
<li>승인 후 최종 ZIP을 새 폴더에 풀어 개발용 토큰 없이 설치·원클릭 실행·실제 호출/답신·롤백·재적용을 다시 검사했습니다.</li>
<li>후보 직원용 실행기의 서버용 해시 오등록을 수정하고 서로 다른 해시를 자동 생성합니다. 95개 배포 파일의 두 실행기 검사값과 manifest를 같은 소스에서 생성합니다.</li>
<li>저장된 DPAPI 암호 파일의 줄바꿈 때문에 매번 최초 설정 창에서 대기하던 원클릭 문제를 수정했습니다. 저장된 암호로 두 번 연속 원클릭 시작을 검사합니다.</li><li>이전 release142 확인 정보의 START_ALL은 실제 원본 해시로, 새 release144는 새 해시로 구분해 검사합니다. 정상 복구본 업데이트는 허용하고 알 수 없는 런타임 변경은 거부합니다.</li><li>통합 설치기가 START_ALL.ps1도 교체하고 백업·롤백·재적용 기록에 포함하도록 수정했습니다. 진단과 설치가 이전/새 스크립트의 정확한 해시를 함께 검사하며 설치 후 새 파일 해시를 다시 확인합니다.</li><li>기존 백업 보존과 롤백 표시 복구, 설치 도중 중단 시 서버·앱·설치 확인 정보의 일관된 복원, 파일 잠금 사전 검사를 보완했습니다.</li>
<li>웹 호출 표시 설정이 로그인 계정에 연결되지 않던 문제를 수정하여 계정별 저장과 계정 분리를 실제 브라우저에서 검사했습니다.</li></ul>
<h2>지원 기준과 데이터 보존</h2><p>직접 지원 기준은 1.9.143-startup-integrity-repair입니다. 서버 엔진 1.9.142, Windows 앱 1.9.143, release 1.9.142 설치 확인 정보의 조합을 지원합니다. 수신 진단의 존재 파일 82개는 원본과 일치했고, 개발 검사 파일 11개 미포함은 별도로 구분했습니다. 알 수 없는 혼합 설치본은 차단합니다. v1.9.141과 일반 v1.9.142의 직접 업데이트는 검증된 지원으로 표시하지 않습니다.</p>
<p>기존 .env, 계정, 암호화 업무 DB, 개인 설정과 WebView 프로필을 설치·롤백 동안 보존했습니다. 로그인으로 의도적으로 바뀌는 연결 설정과 가상 호출 기록은 설치 보존 검사와 구분했습니다. 기존 베드 배치와 사용자 업무 메뉴는 변경하지 않았습니다.</p>
<h2>확인한 기존 설치 해시</h2><pre>원클릭 실행기 e04514ed85c0c7c300c95a31e57eb23b9a2ed95c0c8247a8c09cd60964675e2b\n앱 EXE b800f49a6467ad5bea63c1619a74353ac61eafacf0e9dd906658630c3cc6addc\n설치 확인 파일 e9405c4ae7cb3899de4039467abf674d1636a9e190871dc8eacae1d480e38bfa</pre><h2>회귀 검사</h2><ul>
<li>공유 Font: 앱 생성, 호출창 반복, 미리보기, 12·22·48pt 검사.</li>
<li>실행기 인식: 기존 확인 파일과 release142, BOM/JSON, 실제 해시, 알 수 없는 설치본 거부.</li>
<li>어셈블리: 처음부터 최종 EXE 이름으로 빌드, AssemblyName·의존성·RuntimeCheck·실제 GUI 실행.</li>
<li>무결성: 모든 95개 배포 파일과 두 실제 시작 검사기, 개별 파일 변조 차단.</li>
<li>롤백: 반복 적용, 표시 누락 시 원본 바이트 확인, 백업 보존, 손상 백업 거부.</li>
<li>배포 승인: 후보 차단, 승인 후 최종 ZIP 실제 적용, 승인 정보/내용 불일치 차단.</li>
<li>장애: 잠긴 EXE, 실제 C# 컴파일 실패, DLL 누락, 서버/앱 교체 중 강제 종료 후 복구, 혼합 파일과 손상 백업.</li>
<li>실제 호출: 통합앱과 별도 직원 앱의 로그인, FLOW WebView, 최소화·숨김 상태 호출, 실제 답신 버튼, 기록 API와 재시작 후 보존.</li>
<li>기존 업무: 신규/기존 호출·중복·재시도·대기 취소·베드·타이머·퇴실·일지·부위 표시·예약표·채팅·쪽지·모드·권한·가림의 전체 자동 검사 및 브라우저 업무 시나리오 38개.</li></ul>
<h2>실제 적용 순서</h2><p>서버와 앱 정상 종료 → 서버 ZIP을 새 폴더에 해제 → 01_CHECK.cmd → 02_APPLY.cmd → 기존 원클릭 실행 → 03_VERIFY.cmd. 이후 직원 PC에서 UPDATE_STAFF_FIX67.cmd → VERIFY_INSTALLED_STAFF.cmd. 신규 직원은 INSTALL_STAFF_FIX67.cmd, 안내데스크는 INSTALL_RECEPTION_PC.cmd입니다. 실제 실행 파일은 REFOUM-Flow-Unified.exe입니다.</p>
<p>서버 롤백은 04_ROLLBACK.cmd, 직원은 ROLLBACK_STAFF_FIX67.cmd입니다. 서버 원본은 REFOUM_FLOW_1.9.144_BACKUP, 사용자 앱 원본은 Native.before-1.9.144 또는 App.before-1.9.144에 보관됩니다. 정상 롤백 후 재적용하면 이전 백업을 -restored- 이름으로 유지합니다. 코드 롤백이 업데이트 이후의 업무 기록을 과거 데이터로 덮어쓰지 않습니다.</p>
<h2>검증 환경과 제한</h2><p>Windows Server 2025 x64, .NET Framework, 실제 WinForms/WebView2, 96 DPI에서 검증했습니다. v1.9.143 검증 설치본은 확보한 원본 소스를 Windows에서 다시 빌드하여 구성했습니다. 병원 PC의 기존 EXE 원본 바이트는 확보하지 못했으며, 제공된 진단의 EXE/실행기/확인 파일 해시와 원본 소스 이력을 대조했습니다. 실제 병원 PC, Windows 10/11 각 장치, 125/150% 배율, 다중 모니터·실제 소리 장치·모든 네트워크 장애 조합은 미검증입니다. 실제 병원 데이터를 사용하거나 운영 서버에 적용하거나 기본 브랜치에 병합하지 않았습니다.</p>
<p>저장소의 과거 버전용 별도 워크플로 결과와 본 배포의 필수 검증은 구분합니다. 배포 판단 근거는 이 커밋의 Release 1.9.144 Windows acceptance 및 동봉 로그입니다. 전체 저장소의 모든 과거 워크플로가 성공했다고 주장하지 않습니다.</p><p>v1.9.145의 신규 업무 개선 8개는 별도 후속 단계이며 이 안정화 배포본에 구현하지 않았습니다. 해당 실행 화면도 만들지 않았습니다. 철회된 공간 모드는 포함하지 않았습니다.</p>'''
body+='<p>소스: <code>'+meta['sourceCommit']+'</code><br>검사: <a href="'+meta['runUrl']+'">'+meta['runUrl']+'</a></p>'
body+=screens+'<h2>최종 ZIP SHA-256</h2><pre>'+checksums+'</pre>'
document='<!doctype html><html lang="ko"><meta charset="utf-8"><title>REFOUM v1.9.144 검증 보고서</title><style>body{font:16px/1.7 system-ui,sans-serif;max-width:1000px;margin:auto;padding:24px;color:#234;background:#f4f7f7}h1,h2{color:#17675e}img{max-width:100%;border:1px solid #cdd}figure{margin:20px 0;background:white;padding:10px}code,pre{overflow-wrap:anywhere;white-space:pre-wrap;font-size:12px}</style>'+body+'</html>'
(out/'REFOUM_v1.9.144_Verification_KO.html').write_text(document,encoding='utf-8')
with zipfile.ZipFile(out/'REFOUM_v1.9.144_Verification.zip','w',zipfile.ZIP_DEFLATED) as z:
 for p in out.glob('*'):
  if p.is_file() and p.suffix in ['.html','.json','.md','.txt']:z.write(p,p.name)
 for folder,label in [(win,'windows'),(browser,'browser')]:
  for p in folder.rglob('*'):
   if p.is_file() and p.suffix.lower() in ['.png','.txt','.log','.json']:z.write(p,label+'/'+p.relative_to(folder).as_posix())
print('PASS: final archive checksums, immutable approval evidence and final ZIP GUI/install records verified; reports generated.')
