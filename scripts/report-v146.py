"""Validate the exact approved archives and publish the acceptance evidence."""
from pathlib import Path
import json,hashlib,zipfile,base64,html,shutil
root=Path(__file__).resolve().parents[1]
out=root/'final146'; win=root/'reports/v146'; browser=root/'reports/v146-browser'
def read(p):return json.loads(p.read_text(encoding='utf-8-sig'))
def sha(b):return hashlib.sha256(b).hexdigest()
meta=read(out/'FINAL_ACCEPTANCE.json')
assert meta['finalZipAcceptance']=='pass' and meta['isolationTokenRemoved'] is True
packages=read(out/'PACKAGES_SHA256.json')
for p in packages:
 with zipfile.ZipFile(out/p['file']) as z:
  assert sha((out/p['file']).read_bytes())==p['sha256']
  assert z.testzip() is None
  prefix='FLOW_1.9.146/' if 'FLOW_' in p['file'] else 'SIGNAL_1.9.146/'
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
assert all(read(browser/p/'result.json')['passed'] for p in ['after','workflow','staff-workflow'])
checksums=''.join(p['sha256']+'  '+p['file']+'\n' for p in packages)
(out/'REFOUM_v1.9.146_SHA256.txt').write_text(checksums)
(out/'REFOUM_v1.9.146_Apply_Guide_KO.md').write_text((root/'updates/v1.9.146/README_KO.md').read_text()+'\n소스: '+meta['sourceCommit']+'\n검사: '+meta['runUrl']+'\n\n'+checksums,encoding='utf-8')
def image(p,label):
 if not p.exists():raise AssertionError('Missing actual screenshot: '+str(p))
 return '<figure><img alt="'+html.escape(label)+'" src="data:image/png;base64,'+base64.b64encode(p.read_bytes()).decode()+'"><figcaption>'+html.escape(label)+'</figcaption></figure>'
native=next(iter(sorted(win.glob('Popup145-Verification-*'))))
prior=next(iter(sorted(win.glob('Popup144-Verification-*'))))
screens='<h2>Windows 호출창 전후</h2>'+image(win/'call-before/call-before.png','v1.9.144 동일 호출·메타데이터 실제 화면')+image(native/'01-compact.png','v1.9.146 호출 본문')+image(native/'08-all-sections.png','동일 규격 메뉴와 전체 펼침')+image(native/'09-frozen-retry.png','불확실 결과 재시도 문구 고정')
screens+=image(win/'connected-staff/one-named-call.png','중복 알림 회귀: 이름과 메시지 한 건만 표시')
screens+='<h2>실제 연결 · Windows</h2>'+image(win/'connected-server/connected-webview.png','실제 FLOW WebView')+image(win/'connected-server/minimized-call.png','최소화 상태 수신')+image(win/'connected-staff/tray-call.png','직원 앱 숨김 상태 수신')
screens+='<h2>웹 호출·답신 전후</h2>'+image(browser/'before/calls-1440.png','v1.9.144 웹 호출')+image(browser/'after/calls-1440.png','v1.9.146 웹 호출')+image(browser/'after/actual-call-reply.png','실제 HTTP 호출·답신 및 원본 연결')+image(browser/'after/actual-lost-reply.png','응답 유실 후 같은 요청으로 재시도')
screens+=image(browser/'staff-workflow/admission-conflict.png','동시 배정 충돌 후 입력 보존')+image(browser/'staff-workflow/booking-wait.png','예약대기 후보와 연락 상태')
body="""<h1>RE:FOUM FLOW / SIGNAL v1.9.146 검증 보고서</h1>
<p>v1.9.144 승인 소스 30b8608498a17e15eea25399da408850b6e1120b를 계승한 호출·답신 누적 업데이트입니다. 병원 운영 서버와 기본 브랜치에는 적용하지 않았습니다.</p>
<h2>이번 직원 업무 변경</h2><p>동시 베드 배정의 입력 보존, 치료 약어 확대, 예약대기와 예약표 연동, SIGNAL 문제 기록을 포함합니다.</p><h2>누적 호출 개선</h2><p>상태 변경과 이름 포함 안내를 함께 보내는 경로에서, 복구 조회가 원래 상태의 자동 응답과 이름 포함 안내를 각각 복원할 수 있었습니다. 원래 호출과 안내의 참조를 저장해 이름 포함 안내 한 건만 전달합니다. Windows 앱의 구버전 호환 조회도 같은 상태를 별도 알림으로 합성하고 있었습니다. 최신 서버가 확정 이벤트를 제공한다고 알리면 이 중복 합성 경로를 사용하지 않으며, 실제 구버전 서버의 호환 조회는 유지합니다. 서버와 직원 앱을 모두 업데이트해야 합니다. 상태와 원본 기록은 보존하고 서로 다른 환자·호출은 합치지 않습니다. 실제 Windows 직원 수신에서 실시간 수신 후 복구 조회를 반복해 대기 알림이 한 건인지 확인합니다.</p><h2>원인과 수정</h2><ul><li>Windows 팝업이 실제 호출 본문 뒤에 실시간 입실 상태와 환자·차트 요약을 자동 합성하여 중복 표시했습니다. 합성 표시 경로만 제거하고 원본 데이터는 유지했습니다. 원문에 있는 ‘입실 전 확인해주세요’는 보존합니다.</li>
<li>세 접기 메뉴의 개별 글꼴·여백·높이 및 전송 버튼의 이동 배치가 불균형을 만들었습니다. 공통 규격, 균등 너비, 독립 접기와 고정 하단 전송 영역으로 정리했습니다. 메시지 글자 크기를 바꿔도 메뉴 글꼴은 유지됩니다.</li>
<li>직접 입력, 선택 문구, 서버에서 계산한 개인별 최근 30일 최다 사용 성공 답신 순서로 전송합니다. 동률은 고정 기본 문구, 최근 사용, 목록 순서로 판정합니다. 서버의 기존 성공 기록을 호출 ID별로 한 번 집계합니다. 실패·재시도는 추가 사용으로 집계하지 않습니다.</li>
<li>미확인 전송 요청은 호출 ID·문구·요청 ID를 고정합니다. 다른 호출이나 화면 갱신으로 바뀌지 않으며, 명확한 서버 거부 시 초안을 보존하고 수정할 수 있습니다.</li>
<li>원래 호출 ID, 환자명, 원문, 답신자 정보를 서버의 해당 호출에서 구성하여 전달·복구합니다. 웹과 WebView는 HTML을 실행하지 않고 텍스트로 표시하며 기존 권한·가림 정책을 유지합니다.</li></ul>
<h2>지원·설치·보존</h2><p>파일 해시로 확인된 1.9.145-approved, 1.9.144-approved 및 1.9.143-startup-integrity-repair가 직접 업데이트 기준입니다. 143 복구본의 서버142·앱143·release142 조합도 지원합니다. 일반141/142나 임의 혼합본은 검증된 직접 지원으로 표시하지 않습니다.</p>
<p>기존 암호화 업무 DB, 계정, 환경 파일, 개인 설정과 WebView 프로필을 설치·롤백·재적용 전후 비교합니다. START_ALL.ps1 실제 교체와 DPAPI 저장 암호 읽기, 이전/새 실행기 해시 구분, 백업 보존 및 중단 복구를 계승합니다. 승인 메타데이터는 같은 커밋의 Windows 빌드 및 검사한 파일 목록에 연결하고, 승인 후 최종 ZIP을 새 폴더에 풀어 내부 개발 토큰 없이 다시 설치·실행합니다.</p>
<h2>검증</h2><ul><li>전체 Node 기능 회귀검사 결과는 browser/functional.txt에 동봉합니다. 베드·치료·타이머·퇴실·일지·예약·채팅·쪽지·권한·가림 등 기존 검사를 유지합니다.</li>
<li>새 검사: 개인별 빈도·기본값·동률, 성공 기록 1회 집계, 처리 완료 호출 거부, 환자/원래 호출/답신 연결, 입력 우선순위, 불확실 재시도, 빈 목록과 초안 보존.</li>
<li>실제 Windows .NET Framework 컴파일, RuntimeCheck, 최종 어셈블리 이름과 DLL 로딩, 통합앱/직원 앱 시작, 최소화·트레이 수신, 실제 답신 버튼과 서버 기록 확인.</li>
<li>WinForms GUI에서 12·22·48pt, 좁고 넓은 창, 두 높이, 접기 8가지 조합을 검사합니다. 원본 메타데이터 보존·메뉴 규격·본문 마지막 줄 접근·하단 전송·기본/선택/직접/재시도 우선순위를 실제 컨트롤로 검사합니다.</li>
<li>일반 Chromium에서 1440·680·360 너비, 메뉴 규격·균등 2열·전체 폭 입력·개인 설정·계정 분리, 실제 인증 HTTP 호출과 응답 유실 재시도 및 복구된 답신 연결을 검사합니다.</li>
<li>최종 ZIP: 144 및143 기준 설치, 원클릭 시작, 동일 패치 재적용, 롤백, 이전 버전 시작, 재설치 및 데이터/설정 보존을 검사합니다. 후보 단계에서 파일 잠금·컴파일 실패·DLL 누락·혼합 파일·손상 백업·설치 중단 복구도 검사합니다.</li></ul>
<h2>실행 순서와 복구</h2><p>트레이 포함 앱·서버 종료 → 서버 ZIP 새 폴더 해제 → 01_CHECK.cmd → 02_APPLY.cmd → 기존 원클릭 실행 → 03_VERIFY.cmd. 직원 PC는 UPDATE_STAFF_FIX67.cmd → VERIFY_INSTALLED_STAFF.cmd. 신규 직원은 INSTALL_STAFF_FIX67.cmd, 안내데스크는 INSTALL_RECEPTION_PC.cmd. 실제 앱은 REFOUM-Flow-Unified.exe입니다.</p>
<p>서버 롤백은 04_ROLLBACK.cmd, 직원은 ROLLBACK_STAFF_FIX67.cmd. 원본 백업은 REFOUM_FLOW_1.9.146_BACKUP, Native.before-1.9.146, App.before-1.9.146입니다. 정상 롤백 후 이전 백업을 보존하며 재적용합니다. 코드 롤백은 이후 업무 기록을 과거 DB로 덮어쓰지 않습니다. 오류 진단은 05_DIAGNOSE.cmd입니다.</p>
<h2>환경·제한</h2><p>실제 검사 환경은 GitHub Actions Windows x64의 WinForms/WebView2 및 Linux Chromium입니다. Windows 러너의 실제 화면 배율은 100%(96 DPI)입니다. 물리 모니터 125/150%, 각 병원 Windows10/11 장치와 다중 모니터는 실제 검증하지 않았으며 통과로 표시하지 않습니다. 143/144 기준 앱은 해당 원본 소스를 Windows에서 다시 빌드했습니다. 병원에 설치된 EXE 원본 바이트를 확보한 것으로 주장하지 않습니다. 브라우저 결과와 Windows WebView 결과는 별도 로그·화면으로 구분합니다.</p>
<p>이번 범위는 호출·답신 정확성과 화면 개선입니다. 기존 8개 대형 신규 기능 및 철회된 공간 보기 모드를 이 패치에 추가하지 않았습니다. 실행하지 않은 검사와 생성하지 않은 화면은 완료로 보고하지 않습니다.</p>"""
body+='<p>소스: <code>'+meta['sourceCommit']+'</code><br>검사: <a href="'+meta['runUrl']+'">'+meta['runUrl']+'</a></p>'
body+=screens+'<h2>최종 ZIP SHA-256</h2><pre>'+checksums+'</pre>'
document='<!doctype html><html lang="ko"><meta charset="utf-8"><title>REFOUM v1.9.146 검증 보고서</title><style>body{font:16px/1.7 system-ui,sans-serif;max-width:1000px;margin:auto;padding:24px;color:#234;background:#f4f7f7}h1,h2{color:#17675e}img{max-width:100%;border:1px solid #cdd}figure{margin:20px 0;background:white;padding:10px}code,pre{overflow-wrap:anywhere;white-space:pre-wrap;font-size:12px}</style>'+body+'</html>'
(out/'REFOUM_v1.9.146_Verification_KO.html').write_text(document,encoding='utf-8')
with zipfile.ZipFile(out/'REFOUM_v1.9.146_Verification.zip','w',zipfile.ZIP_DEFLATED) as z:
 for p in out.glob('*'):
  if p.is_file() and p.suffix in ['.html','.json','.md','.txt']:z.write(p,p.name)
 for folder,label in [(win,'windows'),(browser,'browser')]:
  for p in folder.rglob('*'):
   if p.is_file() and p.suffix.lower() in ['.png','.txt','.log','.json']:z.write(p,label+'/'+p.relative_to(folder).as_posix())
print('PASS: final archive checksums, immutable approval evidence and final ZIP GUI/install records verified; reports generated.')
