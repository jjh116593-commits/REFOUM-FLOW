"""Validate the exact approved archives and publish the acceptance evidence."""
from pathlib import Path
import json,hashlib,zipfile,base64,html,shutil
root=Path(__file__).resolve().parents[1]
out=root/'final148'; win=root/'reports/v148'; browser=root/'reports/v148-browser'
def read(p):return json.loads(p.read_text(encoding='utf-8-sig'))
def sha(b):return hashlib.sha256(b).hexdigest()
meta=read(out/'FINAL_ACCEPTANCE.json')
assert meta['finalZipAcceptance']=='pass' and meta['isolationTokenRemoved'] is True
packages=read(out/'PACKAGES_SHA256.json')
for p in packages:
 with zipfile.ZipFile(out/p['file']) as z:
  assert sha((out/p['file']).read_bytes())==p['sha256']
  assert z.testzip() is None
  prefix='FLOW_1.9.148/' if 'FLOW_' in p['file'] else 'SIGNAL_1.9.148/'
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
 assert read(win/n/'workspace-result.json')['passed']
 assert (win/n/'result.txt').read_text().startswith('PASS:')
assert all(read(browser/p/'result.json')['passed'] for p in ['after','workflow','staff-workflow','workspace','queue'])
checksums=''.join(p['sha256']+'  '+p['file']+'\n' for p in packages)
(out/'REFOUM_v1.9.148_SHA256.txt').write_text(checksums)
(out/'REFOUM_v1.9.148_Apply_Guide_KO.md').write_text((root/'updates/v1.9.148/README_KO.md').read_text()+'\n소스: '+meta['sourceCommit']+'\n검사: '+meta['runUrl']+'\n\n'+checksums,encoding='utf-8')
def image(p,label):
 if not p.exists():raise AssertionError('Missing actual screenshot: '+str(p))
 return '<figure><img alt="'+html.escape(label)+'" src="data:image/png;base64,'+base64.b64encode(p.read_bytes()).decode()+'"><figcaption>'+html.escape(label)+'</figcaption></figure>'
native=next(iter(sorted(win.glob('Popup145-Verification-*'))))
prior=next(iter(sorted(win.glob('Popup144-Verification-*'))))
screens='<h2>Windows 호출창 전후</h2>'+image(win/'call-before/call-before.png','v1.9.144 동일 호출·메타데이터 실제 화면')+image(native/'01-compact.png','v1.9.148 호출 본문')+image(native/'08-all-sections.png','동일 규격 메뉴와 전체 펼침')+image(native/'09-frozen-retry.png','불확실 결과 재시도 문구 고정')
screens+=image(win/'connected-staff/one-named-call.png','중복 알림 회귀: 이름과 메시지 한 건만 표시')
screens+='<h2>실제 연결 · Windows</h2>'+image(win/'connected-server/connected-webview.png','실제 FLOW WebView')+image(win/'connected-server/minimized-call.png','최소화 상태 수신')+image(win/'connected-staff/tray-call.png','직원 앱 숨김 상태 수신')
screens+='<h2>웹 호출·답신 전후</h2>'+image(browser/'before/calls-1440.png','v1.9.144 웹 호출')+image(browser/'after/calls-1440.png','v1.9.148 웹 호출')+image(browser/'after/actual-call-reply.png','실제 HTTP 호출·답신 및 원본 연결')+image(browser/'after/actual-lost-reply.png','응답 유실 후 같은 요청으로 재시도')
screens+=image(browser/'staff-workflow/admission-conflict.png','동시 배정 충돌 후 입력 보존')+image(browser/'staff-workflow/booking-wait.png','예약대기 후보와 연락 상태')
screens+='<h2>v1.9.148 작업 화면</h2>'+image(browser/'workspace/split-quick.png','FLOW와 간편업무 분할')+image(browser/'workspace/split-chat.png','FLOW와 직원 채팅 분할')+image(browser/'workspace/split-compact.png','좁은 창 전환')+image(browser/'workspace/calendar-autoscroll.png','예약 이동 대상 표시')
body="""<h1>RE:FOUM FLOW / SIGNAL v1.9.148 검증 보고서</h1>
<p>공식 v1.9.146 배포 소스 8d43c9d21017da911898be29f553d49495955548에서 업데이트합니다.</p>
<h2>화면 및 데이터</h2>
<p>Windows 간편업무에서 전체 화면을 열고 같은 WebView를 복원했습니다. Windows WebView2와 브라우저에서 패널을 열고 Chromium에서는 폭 변경, 좁은 화면, 채팅 작성 보존과 전송, 예약표 양방향 자동 스크롤과 확인 전 데이터 보존을 확인했습니다.</p>
<h2>설치</h2>
<p>GitHub Actions Windows x64에서 실제 패키지 적용, 실행, 반복 적용, 직원용 설치, 롤백과 재설치를 확인했습니다. HTTPS 설정과 암호화 업무 데이터, 계정, WebView 프로필 보존을 합성 자료로 검사했습니다.</p>
<h2>현장 확인 범위</h2>
<p>병원 운영 PC 실부팅, 절전 복귀, 로그인 만료, 물리 모니터 125·150% 배율은 검증 대상 러너와 별도입니다. v1.9.143 시작 복구본과 v1.9.146 승인본의 직접 적용은 Windows 검증에 포함했습니다.</p>
"""
body+='<p>소스: <code>'+meta['sourceCommit']+'</code><br>검사: <a href="'+meta['runUrl']+'">'+meta['runUrl']+'</a></p>'
screens+=image(browser/'queue/batch-queue.png','대기 환자 일괄 등록 확인 화면')
body+=screens+'<h2>최종 ZIP SHA-256</h2><pre>'+checksums+'</pre>'
document='<!doctype html><html lang="ko"><meta charset="utf-8"><title>REFOUM v1.9.148 검증 보고서</title><style>body{font:16px/1.7 system-ui,sans-serif;max-width:1000px;margin:auto;padding:24px;color:#234;background:#f4f7f7}h1,h2{color:#17675e}img{max-width:100%;border:1px solid #cdd}figure{margin:20px 0;background:white;padding:10px}code,pre{overflow-wrap:anywhere;white-space:pre-wrap;font-size:12px}</style>'+body+'</html>'
(out/'REFOUM_v1.9.148_Verification_KO.html').write_text(document,encoding='utf-8')
with zipfile.ZipFile(out/'REFOUM_v1.9.148_Verification.zip','w',zipfile.ZIP_DEFLATED) as z:
 for p in out.glob('*'):
  if p.is_file() and p.suffix in ['.html','.json','.md','.txt']:z.write(p,p.name)
 for folder,label in [(win,'windows'),(browser,'browser')]:
  for p in folder.rglob('*'):
   if p.is_file() and p.suffix.lower() in ['.png','.txt','.log','.json']:z.write(p,label+'/'+p.relative_to(folder).as_posix())
print('PASS: final archive checksums, immutable approval evidence and final ZIP GUI/install records verified; reports generated.')
