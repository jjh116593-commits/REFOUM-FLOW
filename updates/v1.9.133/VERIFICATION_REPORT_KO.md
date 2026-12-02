# RE:FOUM v1.9.133 검사 결과

**검증 후보 · 실제 Windows 실행·배율·운영 설치 미검증**

2026-11-24. 운영 PC에는 연결하지 않았으며 운영 DB·환자자료를 읽거나 배포하지 않았습니다.

## 변경 및 소스 범위

- 치료별 기록 버튼을 항상 해당 치료의 더보기로 이동. 기존 직접 표시 설정도 정규화하고 설정 선택을 차단했습니다.
- 베드 하단 표시를 메모·주의로 줄이고 기존 action·접근성 이름을 유지했습니다.
- R10_UIFix1의 치료명 본래 너비 판정·Grid 정리·너비 재측정 및 Windows 웹 보기 탭·유동 주소창·도킹 도구 소스를 함께 포함했습니다.
- 제품 버전 1.9.133, Windows FileVersion 1.9.133.0. 기존 설치 경로·내부 호환 식별자·AppUserModelID를 유지합니다.
- 기존 GitHub main의 최신 테스트 수정 4건과 Mac/푸시 의존성 수정도 보존했습니다.

## 직접 수행한 검사

| 구분 | 결과 | 한계 |
|---|---|---|
| 치료 표시 정책 자동검사 | 5/5 통과, 기존 PR CI도 통과 | 실제 Windows 화면 아님 |
| 버전 관련 검사 | 17/17 통과 | 설치 PC의 실제 파일 확인 아님 |
| 실제 컴포넌트 브라우저 배치 | 165조합, 검출 실패 0 | 180~800px 카드 너비, 1~4열/자동, 글자 13/16/20; 전체 앱·DPI 아님 |
| 더보기 기록 | 메뉴 진입·기록 action의 가상 화면 연결 확인 | 운영 기록 조회·저장은 미검증 |
| 전체 기존 회귀검사 | 1,008개 중 968 통과, 40 실패 | 전체 통과 아님. 아래 실패 목록 참조 |
| 누적 설치·복원 | 37/37 통과 | Linux 가상 서버/가상 실행파일 검사; Windows 빌드·설치와 구분 |

## 직접 업데이트 범위

R10_UIFix1, R10, R9.2, R9.1, R8.1 및 확보한 Fix67 초기~R7 기준본을 정확한 파일 해시로 식별합니다. 상세한 지원 조합은 manifest.json에 기록합니다. 명시적으로 등록된 메타데이터 변형도 런타임 파일 전체 일치가 필요합니다. 버전 숫자만 같은 임의 혼합본은 거부합니다. 운영 PC의 원본을 직접 확보·검사한 것은 아닙니다.

## 적용 안내

1. ZIP을 짧은 경로(예: C:\RF133)에 전체 압축 해제합니다. ZIP 안에서 실행하지 않습니다.
2. 서버·통합앱: FLOW_1.9.133의 START.cmd에서 폴더 선택창/등록 서버를 확인하고 검사부터 실행합니다. 진단이 실패하면 05_DIAGNOSE.cmd 결과를 확인하며 강제 적용하지 않습니다.
3. 서버·앱을 정상 종료한 뒤 적용합니다. Windows 빌드가 실패하면 운영 파일 교체를 중단하도록 기존 보호를 유지했습니다.
4. 직원 PC: SIGNAL_1.9.133에서 VERIFY_WINDOWS_BUILD.cmd 실행 후 기존 PC는 UPDATE_STAFF_FIX67.cmd, 신규 PC는 INSTALL_STAFF_FIX67.cmd를 사용합니다. 직원 설치기는 서버를 설치하지 않습니다.
5. 적용 후 실제 구성요소별 버전과 UI를 확인합니다. 실패 시 FLOW의 04_ROLLBACK.cmd를 사용합니다. 새 업무 데이터는 코드 롤백으로 과거 데이터로 덮어쓰지 않습니다. 직원용은 README의 기존 백업 복구 절차를 따릅니다.

기존 백업을 덮어쓰지 않는 서버 백업 REFOUM_FLOW_1.9.133_BACKUP, 앱 백업 Native.before-1.9.133/App.before-1.9.133을 사용합니다. 실제 명령과 경로는 동봉된 설치 안내가 기준입니다.

## 남은 필수 확인

- 실제 Windows에서 통합앱·직원용 빌드와 실행, 서명·아이콘·창 이동·투명 영역·리사이즈 확인.
- Windows 100/125/150% 및 1280×720·1440×900·1920×1080.
- Windows 네이티브 웹 탭·주소창·사이드바의 실제 화면과 외부 출처 브리지 격리.
- 실제 직원 PC 신규/업데이트·서버 폴더 선택·실패 복원·기록 저장 확인.
- 전체 회귀검사의 40 실패 원인 분류·수정. 기존 기준본과 겹치는 실패가 있으나 전부 이번 변경과 무관하다고 확정하지 않습니다.

이 후보를 Windows 검증이 끝난 운영 패치로 표현하지 않습니다. GitHub 작업 브랜치 반영과 PR은 운영 배포·병합과 다릅니다.

## 전체 회귀검사 실패 목록

- online account creation persists hashed secrets, custom scope, disables sessions on update (658.256815ms)
- 8 generated waveforms are distinct and bounded, with 4-second loop buffer (1.815538ms)
- radiology/light: labels and primary controls have contrasting tokens (7.144643ms)
- blue/light: labels and primary controls have contrasting tokens (2.897619ms)
- mint/light: labels and primary controls have contrasting tokens (0.753276ms)
- violet/light: labels and primary controls have contrasting tokens (0.573375ms)
- sand/light: labels and primary controls have contrasting tokens (0.765695ms)
- slate/light: labels and primary controls have contrasting tokens (0.466544ms)
- rose/light: labels and primary controls have contrasting tokens (0.350278ms)
- Sheet importer parses XLSX ZIP: multiple sheets and a real hospital record (1.181582ms)
- new hospital default uses requested operational dashboard name (2.101689ms)
- original RE:FOUM brand graphics embedded visibly, clinic upload stays separate (0.283677ms)
- legacy default title maps to requested title but custom title remains custom (0.890813ms)
- browser and installed PWA use new name and original brand icon (6.996869ms)
- release version is consistent across app package and API (0.382587ms)
- official logo kit color variants and responsive theme switches are present (1.502225ms)
- server directs desk-call SSE only to logged in, declared frontdesk clients; existing queue stays on therapy stations (1.562596ms)
- frontdesk button name-only dialog, editable per-device template, station opt-in and voice/popup receiver coexist with all previous features (1.333741ms)
- release preserves prior 1.9.8/1.9.9/1.9.10 bed, queue, split-panel and template behaviors (0.980389ms)
- fresh display defaults to two fitted columns and 100 percent (2.764338ms)
- one-time upgrade chooses two columns without losing prior large-text preference (0.334534ms)
- subsequent starts preserve explicitly selected two columns, auto and supported font scales (1.2932ms)
- the official REFOUM vector paths are embedded unchanged in the theme recoloring glyphs (2.045684ms)
- default logo is linked to UI accent and user can choose fixed original or custom colors (5.582497ms)
- unchecked rows still require a non-performance reason to discharge, confirmed manual rows do not need an alarm ACK (1.366851ms)
- manual detail export keeps timing cells blank and uses independent confirmation columns (1.33269ms)
- menu closes others, preserves action names, hides restricted owner/message operations and parses all shipped pages (37.640553ms)
- preflight checks package hashes and detects modified files (3.706029ms)
- preflight refuses manifest traversal (3.083449ms)
- new fields optional for old backups (0.651272ms)
- real stage preserves clinical/account bytes, copies config paths only, creates verifiedbackup and readonly ticket (430.738407ms)
- stage rejects wrong password, unfinishedwork and existing targetconfig (368.169317ms)
- package verification rejects tamper, traversal, unlisted executables and links (324.280527ms)
- stage rechecks sourceconfig and package; old/equalversion forbidden; live serverlock respected (388.552802ms)
- display preferences normalize supported columns and six scales (2.823017ms)
- summary XLSX contains all three sheets plus intact 24-column detail records (7.800572ms)
- UI offers persistent waiting area, drag-to-bed, appointment pane and selectable journal basis (6.560903ms)
- UI includes flex-separated check icon and split view one-dock movement without changing app clinical schema (2.426238ms)
- queue call API is secure, staff authenticated, event delivered only to authenticated clients without patient database write (1.71067ms)
- popup registration keeps preexisting ADMIT workflow, duplicate checks and optional quick therapy input (1.130986ms)

민감정보 가능성을 배제하지 못한 XLSX 참고자료는 GitHub와 소스 ZIP에서 제외했습니다. Microsoft WebView2 SDK DLL·기존 로고·알림음은 R10_UIFix1과 동일한 해시를 확인했습니다.

원본 로그 final-tests.log를 함께 제공합니다. 과거 문서·검사 로그는 버전과 확인 범위를 구분해야 합니다.
