# CARE BOARD 1.4.0 — 타이머 / 시행 체크 검증 보고서

검증일: 2026-10-10. 환경: Linux, Node.js 22.16.0, Chromium, Python Playwright.
모든 환자·계정·비밀번호·키는 시험용이며 실제 병원 데이터는 사용하지 않았습니다.

## 실제 재실행 결과

|분류|결과|증빙|
|---|---:|---|
|Node 단위·회귀·실제 HTTP/HTTPS 통합|290 통과 / 실패 0|tests-v14.tap|
|기존 4열·퇴실 UI|30 통과|ui-v13-core-results.json|
|세션·운영 점검 UI|8 통과|ui-operations-results.json|
|저장·백업·재시도 UI|6 통과|ui-final-results.json|
|병원 기록표·양식·복사 UI|15 통과|ui-journal-results.json|
|새 시행 체크 UI|19 통과|ui-manual-results.json|
|공통 서버·계정 시작 흐름|4 통과|launcher-results.json|
|설정·계정·전체 복구 흐름|3 통과|final-cli-results.json|
|Mac 시작 도우미 (Linux Bash/PTY)|7 통과|mac-launcher-results.json|
|앱 생성 Excel 검증|3시트 / 기록표12열 / 상세24열|xlsx-v14-verification.json|

UI 총78개, 실행 흐름 총14개입니다. Node290개와 서로 다른 지표이며 합산하지 않습니다.
예전 보고서의 결과를 재실행 없이 이번 숫자에 더하지 않았습니다.

## 새 데이터·기능 시험

- 표층열 타이머 / 기본 목록의 다른 치료 체크, 사용자 지정 모드 및 환자별 모드 전환.
- 기존 세션에 trackingMode가 없으면 반드시 종전 타이머로 읽음. 기존 진행·과거 기록을 자동 변환하지 않음.
- 모드 변경은 아직 시작 전인 ready 상태만 허용. 진행·일시정지·완료를 체크로 바꾸어 시간을 없애지 않음.
- MARK_PERFORMED는 명시적 완료 기록이며 토글이 아님. 중복 클릭/재전송은 확인을 해제하지 않음.
- 시행 확인자·확인 시각, 정정 사유·이전 확인자·이전 시각, 재체크 이력 보존.
- 수동 체크의 startedAt/endedAt/deadlineAt는 비움. activeMs0은 내부 모델 값일 뿐 내보내기에는 시간 칸을 비움.
- 수동 체크는 앱 알람을 만들지 않음. START_ALL은 타이머만 시작함.
- 기존 O/X 기록표는 수동 확인을 O로 반영. 완료 기호를 /로 바꾸면 내보내기도 /로 표시.
- 타이머 완료는 기존처럼 직원 알람 ACK가 있어야 O. 수동 미체크를 자동 완료 처리하지 않음.
- 퇴실 시 남은 미체크는 미시행 사유 필요. 확인된 수동 기록은 퇴실 뒤에도 보존.
- 과거 내역 재사용 시 방식만 새 치료에 적용하며 완료 체크·확인 시각은 복사하지 않음.
- 개인정보 가림/원본 승인, 취소 사유, 환자별 한 줄 요약, 혼합 반복 치료의 시간과 수동 건수 구분.

## 실제 공유 서버·암호화 저장

manual-check-server.test.cjs는 두 관리자/직원 로그인 세션으로 실제 Node HTTP 서버에 접속했습니다.
인증 없이 체크 요청401, 직원의 기본방식 변경403, 서로 다른 세션에서 같은 / 확인,
이전 revision 정정409, 명시적 정정/재체크, 동작 중 타이머 방식 전환 거절,
응답 손실 재전송 중복 방지, 서버 재시작 후 정확한 확인자·시각·이력과 타이머 deadline 유지,
암호화 원본 파일에서 원문 환자·차트 미노출을 검사했습니다.
기존 전체 회귀에는 실제 HTTPS, 백업·복구, 권한·동시 수정 시험이 포함됩니다.
병원 내부 물리적 두 PC에 설치하거나 연결한 시험은 아닙니다.

## 데이터 형식 변경과 이전 버전

schemaVersion2를 사용합니다. 기존 타이머 전용 schemaVersion1을 읽고 새로운 변경 저장 시
2로 올립니다. 원래 입력 객체와 과거 세션을 덮어써 변환하지 않습니다.
구버전(v1.3 이하)의 schemaVersion1 검사에서 새 수동 확인을 0분 타이머로 잘못 읽지 않도록
새 형식을 사용합니다. 업데이트 전 전체 백업이 필요하며 새 저장소를 구버전에 열 수 없습니다.
클라우드 DB의 대응 SQL은 db/005_manual_check_schema.sql에 포함했으나 실제 PostgreSQL/
Supabase에서 실행하지 않았습니다. 로컬 암호화 파일 서버는 SQL을 사용하지 않습니다.

## UI와 표시

- 타이머와 체크 항목 혼합 8베드에서 1440×900, 1366×768 CSS 픽셀 화면을 검사했습니다.
- 4열×2행, 치료명 한 줄, 가로 넘침 없음. 측정된 베드 하단은 각각886.8px,765.2px입니다.
- 200% 글자, 390px 모바일에서 페이지 가로 넘침 없이 체크 조작이 보이는지 확인했습니다.
- 초기 구현에서 완료 체크가 아래로 이동하는 것을 발견하여 수동 항목 순서를 유지하도록 고쳤습니다.
- 큰 / 때문에 행 높이가 늘던 것을 고쳐 슬래시의 시각 크기는 유지하고 종전 4열 화면에 맞췄습니다.
- Enter로 체크, 다시 클릭 시 기록 보기, 사유 없는 정정 차단, 표시 상태와 저장값 일치를 검사했습니다.

## 브라우저 / 실기기 경계

file:// 실제 탐색은 ERR_BLOCKED_BY_ADMINISTRATOR로 차단되었습니다(native-navigation-v14.json).
정책을 우회하지 않았으며 UI는 page.set_content와 명시적 IndexedDB/localStorage/API/
클립보드 대체 구현으로 검사했습니다. 실제 브라우저 디스크 영속성·Windows/macOS 스피커·
시스템 알림 배너·절전·브라우저 종료 후 복원을 시험했다는 의미가 아닙니다.
캡처는 실제 Chromium DOM의 가상 환자 화면입니다. 시험용 주입 코드는 배포 HTML에 없습니다.

## Excel

브라우저 시험에서 앱이 생성한 실제 XLSX를 artifact_tool로 재열었습니다. 3시트, 기본12열,
24개 수동 항목 중 수동 완료1건, 확인자·확인 시각, 시간 미측정 칸의 빈칸, 기록표 O,
차트000001 문자열과 OOXML inlineStr, 수식 셀 없음 등을 확인했습니다.
실제 Excel/Google Sheets UI를 열거나 OS클립보드로 붙여넣은 시험은 아닙니다.

## 시험 수정·실행 경과

새 기본방식 때문에 타이머를 가정한 기존 fixture가 실패한 곳은 해당 시험 입력에 timer를
명시해 타이머 회귀 목적을 유지했습니다. 별도 새 시험에서 기본 체크를 검증했습니다.
초기 병렬 Node 시험 중 runner의 cloned-data 역직렬화 오류가 한 차례 발생했으며, 그 파일
단독 실행과 전체 --test-concurrency=1 재실행에서 통과했습니다. 운영 기능을 끄지 않았습니다.
초기 UI의 비동기 저장 직후 읽기·선택자 오류를 바로잡고 저장 완료를 기다려 재시험했습니다.

## 재현

```sh
node scripts/build.cjs
node --test --test-concurrency=1 tests/*.test.cjs
python tests/ui_manual_check.py
python tests/ui_v13_core.py
python tests/ui_operations.py
python tests/ui_final.py
python tests/ui_journal.py
python tests/launcher_smoke.py
python tests/final_cli.py
# Mac 패키지에서
python tests/mac_launcher_smoke.py
node scripts/check.cjs
```

Windows CMD, macOS Finder/Terminal, 실제 병원 네트워크/인증서, Supabase/휴대폰 푸시,
이지스 연결, 기관 보관정책/운영 승인은 별도입니다. 앱은 실제 치료 장비를 제어하지 않습니다.
