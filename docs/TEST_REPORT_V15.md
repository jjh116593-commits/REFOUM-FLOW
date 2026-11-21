# CARE BOARD 1.5.0 — 색상·스타일 / 모바일 UI 검증

검증일: 2026-10-10. 환경: Linux, Node.js 22.16.0, Chromium / Playwright, Python PTY.
모든 환자·계정·키는 가상 시험 자료입니다. 사용자의 PC에 원격 적용한 것이 아닙니다.

## 최종 실행 결과

| 검사 | 결과 | 증빙 |
|---|---:|---|
| Node 단위·실제 HTTP/HTTPS·디스크 회귀 | 316 통과 / 0 실패 | tests-v15.tap |
| 기존 4열·퇴실 화면 | 30 통과 | ui-v13-core-results.json |
| 수동 시행 체크 화면 | 19 통과 | ui-manual-results.json |
| 세션·운영 점검 화면 | 8 통과 | ui-operations-results.json |
| 저장·백업·재시도 화면 | 6 통과 | ui-final-results.json |
| 병원 기록표·복사 화면 | 15 통과 | ui-journal-results.json |
| 새 테마·모바일 화면 | 28 통과 | ui-appearance-results.json |
| 공통 실행·계정 도구(Linux PTY) | 4 통과 | launcher-results.json |
| 설정·암호변경·복구 도구(Linux PTY) | 3 통과 | final-cli-results.json |
| Mac 시작 도우미(Linux Bash/PTY) | 7 통과 | mac-launcher-results.json |

화면 시나리오는 합계106개, 실행 흐름은 합계14개입니다. Node316개와 별도 지표이며 합산하지 않습니다.
기존290개에 새 순수 테마 모듈 검사26개를 추가했습니다. 과거 기록 수를 재실행 없이 더하지 않았습니다.
TAP의 최상위 번호308은 하위 테스트를 가진 항목을 포함하며 실제 pass 요약은316입니다.

## 새 기능의 검증

### 테마 설정
- 여섯 프리셋, 밝은/어두운/OS 자동, 모서리/그림자/플랫/테두리/간격/대비 값 검증.
- 배경 tint·주요 버튼색은 6자리 hex만 허용합니다. 임의 CSS·HTML·실행 코드를 받지 않습니다.
- 기본 본문/주요 버튼/강조 글자/주요 경계의 명암비를 생성 토큰으로 검사했습니다. 이는 앱 전체의 WCAG 인증을 의미하지 않습니다.
- 같은 밝기 모드 안에서 치료 상태색은 프리셋과 독립적입니다. 글자·기호도 유지합니다.
- 미리보기와 저장의 분리, X/Esc/다른 메뉴로 이동 시 취소, 저장 후 기기 localStorage 값 확인.
- 설정 변경 전후 임상 상태 JSON과 revision이 동일함을 확인했습니다.
- 테마만 JSON으로 내보내기, 16KB 제한, 값·필드 목록 검사, 환자 백업 파일 거절.
- 파일 읽기 중 메뉴가 바뀌거나 세션이 만료되면 늦은 테마를 다시 적용하지 않습니다.
- 상단 저장 버튼이 데스크톱/모바일에서 접근 가능한지 확인했습니다.

### 모바일
- 320/390/430/760 CSS px 한 열, 768px 두 열, 1024/1366/1440px 기존4열의 화면 크기 검사를 수행했습니다.
- 원래 PC 열 수 선택을 유지하며 좁은 화면에서만 적응합니다. 200% 글자·320px에서 페이지 가로 넘침을 검사했습니다.
- 하단 현황·알림·대기·기록·설정, 베드 바로가기, 상태 수, 연결 방식 표시를 검사했습니다.
- 주요 타이머/시행 체크/모드 전환/퇴실/하단 메뉴의 클릭 영역을 44×44 CSS px 이상으로 측정했습니다.
- 실제 포인터 클릭 이벤트와 Enter, 패널 열기·Tab 포커스 경계, 작은 높이의 입력값 유지 검사를 수행했습니다.
- 모바일 체크는 기존 MARK_PERFORMED를 사용하며 실제 데이터의 확인 시각이 바뀌고 퇴실 방지 조건은 유지됩니다.
- 환자별 기록 카드와 원래 표 전환, 가림 모드의 이름/차트/메모 처리, 늦은 세션 응답 차단을 확인했습니다.
- 색상 프리셋만 바꿔도 완료가 취소되거나 타이머가 재시작되지 않음을 확인했습니다.
- 실제 스마트폰의 손가락 터치·가상 키보드·OS 설정을 검사한 것은 아닙니다.

## 임상 로직과 저장의 보존

src/core.js, alarm.js, desktop.js 및 server/store.cjs, local-auth.cjs는 v1.4 원본과 바이트가 같습니다.
export.js, summary.js, journal.js는 생성 도구의 버전 표기만1.5.0으로 갱신했으며 로직·양식은 같습니다.
core-preservation-v15.json에 원본 비교 결과를 기록했습니다. 치료 데이터 형식2를 유지합니다.

316개 전체 회귀는 실제 Node HTTP/HTTPS 서버의 계정·권한, 서로 다른 로그인 세션의 상태 공유,
낡은 revision 거절, 재전송 중복 방지, 타이머와 수동 체크, 암호화 파일 저장·재시작·백업/복구를 포함합니다.
Linux PTY 시험은 관리자 최초 생성, 기존 자료 유지, 한글·공백 경로, 저장소 재실행, 직원 계정 관리,
새 폴더 복구까지 수행했습니다. 실제 병원 Windows/macOS 실행이나 두 물리 PC 연결을 대신하지 않습니다.
테마 설정은 서버에 보내지 않습니다. 기기별 설정 파일로 옮기며 환자 백업에는 넣지 않습니다.

## 브라우저 시험 경계 — 중요

일반 로컬 HTTP 주소로 Chromium 탐색을 시도했으나 ERR_BLOCKED_BY_ADMINISTRATOR로 거절되었습니다.
native-navigation-v15.json에 기록했으며 정책을 우회하지 않았습니다.
그래서 UI는 page.set_content와 명시적 IndexedDB/localStorage/API/클립보드 대체 구현으로 시험했습니다.
이는 실제 브라우저 디스크 영속성, 전체 종료 후 복원, 스마트폰 실기기, 시스템 알림 수신이나
스피커 실제 출력을 검증했다는 뜻이 아닙니다. 제공한 public/index.html에는 시험용 브리지나
가상 API/저장소를 넣지 않았습니다. 캡처 이미지는 Chromium DOM에 가상 환자를 표시한 화면입니다.

## 기록 내보내기

기존 Node 내보내기 회귀와 병원 기록표 화면의 TSV 문자열·XLSX 다운로드 생성을 다시 시험했습니다.
모바일 카드 보기는 표시 방식일 뿐 실제 병원 표와 내보내기의 열·기호·시간 의미를 바꾸지 않습니다.
이번 업데이트에서 별도 Excel/Google Sheets 앱으로 파일을 열거나 실제 OS 클립보드에 붙여넣지는 않았습니다.
이전 v1.4의 artifact_tool 재열기 결과를 이번 검사에 다시 수행한 것으로 세지 않았습니다.

## 수정 과정에서 바로잡은 문제

- 어두운 모드에서도 기존 알람 선택·점검 상자에 밝은 고정 배경이 남던 부분을 토큰으로 통일했습니다.
- 모바일 카드 뒤의 원래 표에서 공통 메모 버튼 선택자를 쓰던 과거 시험이 숨겨진 버튼을 찾았습니다.
  데스크톱 기록표 시험은 #fullReportTable로 범위를 지정해 다시15개 전체를 실행했습니다. 실제 메모 권한은 유지했습니다.
- 모바일 가림 메뉴를 누른 직후 표기ON/OFF가 최신 상태로 다시 표시되게 했습니다.
- 테마 저장을 긴 창 맨 아래에서만 할 필요가 없도록 고정된 제목줄에도 저장 버튼을 두었습니다.

## 미완료인 현장 확인

실제 Windows/Mac/Android/iOS 실행, Safari/Edge/Chrome 실기기 폰트와 키보드, 알림·절전·터치,
병원 업무망·HTTPS/인증서, 실제 Supabase·이지스·휴대폰 원격푸시, 기관 보안/보관/운영 승인은 별도입니다.
본 ZIP은 실제 기기에 설치하거나 네트워크를 구성하지 않습니다. 앱은 치료 장비를 제어하지 않습니다.

## 재현

```sh
node scripts/build.cjs
node --test --test-concurrency=1 tests/*.test.cjs
python tests/ui_appearance.py
python tests/ui_v13_core.py
python tests/ui_manual_check.py
python tests/ui_operations.py
python tests/ui_final.py
python tests/ui_journal.py
python tests/launcher_smoke.py
python tests/final_cli.py
# Mac 패키지에서
python tests/mac_launcher_smoke.py
node scripts/check.cjs
```
