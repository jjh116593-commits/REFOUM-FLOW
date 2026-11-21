# CARE BOARD 1.3.0 — 병원별 일일 기록표 검증 보고서

검증일: 2026-10-10. 환경: Linux / Node.js 22.16.0 / Chromium.
입력은 가상 환자·임시 계정·임시 키입니다. 첨부된 실제 환자 목록을 테스트나 데모에 복사하지 않았습니다.

## 이번 최종 소스에서 실제 재실행한 결과

|시험|결과|증빙|
|---|---:|---|
|Node 단위·회귀·실제 HTTP/HTTPS 통합|251 통과, 실패 0|tests-v13.tap|
|기존 4열·퇴실 흐름의 새 화면 계약|30 시나리오 통과|ui-v13-core-results.json|
|세션·운영 점검 UI|8 통과|ui-operations-results.json|
|저장·백업·재시도 UI|6 통과|ui-final-results.json|
|새 기록표·열 설정·복사 UI|15 통과|ui-journal-results.json|
|공통 실행·계정 CLI, Linux PTY|4 통과|launcher-results.json|
|설정·계정 변경·전체 복구 CLI, Linux PTY|3 통과|final-cli-results.json|
|Mac 시작 도우미, Linux Bash/PTY|7 통과|mac-launcher-results.json|
|브라우저 생성 XLSX 재열기|3시트, 기본12열, 가상5행, 날짜 병합, 차트문자열 확인|xlsx-v13-verification.json|
|패키지 preflight|Windows64개 / Mac59개 해시 일치, 중단0|preflight-v13.json|

UI는 총59개이며 Node251개와 합산하지 않습니다. 실행 흐름14개는 Linux에서 실제 Node 파일/HTTP를 검사한 결과이지 Windows/macOS 실기기 시험이 아닙니다.

## 새 기록표의 논리

- 기본12열의 순서가 첨부 양식과 같고 견인/간섭파/전기 열은 기본에 없습니다.
- 열 이름·표시·순서·추가·삭제·원본치료 연결·너비, O/X 표시기호, 날짜병합, 시간기준, 환자/방문별 묶음을 검증합니다.
- 환자 ID+입실일(KST)별 한 행, 동명이인 분리, 당일 재방문 합산, 날짜별 번호재시작, 퇴실미완료면 종료 비움, 자정 넘김을 검사했습니다.
- O는 완료상태+해당 치료 주기의 직원ACK가 있어야 합니다. 취소는 X, 미등록은 빈칸, 진행/대기/정지/중도/미확인은 완료로 바꾸지 않습니다.
- O와 X의 병원별 실제 업무 의미까지 확인한 것이 아닙니다. 사용 전에 기관 기준과 비교해야 합니다.
- 양식에 연결되지 않은 치료를 선택적으로 기타에 남깁니다. FREE는 입력값 그대로이고 보험/결제 판단을 하지 않습니다.
- 원래 치료·시간변경·사유·메모를 보존합니다. 퇴실 후 추가 메모는 변경 전후·작성자·시각을 감사기록에 추가합니다.
- 가림 상태에서는 원본 이름/차트/자유 메모가 미리보기와 복사/파일로 새지 않게 검증했습니다. 원본 포함 확인 후 미리보기와 내보내기를 일치시켰습니다.

## 실제 서버 저장/공유

새 journal-server.test.cjs는 임시 암호화 저장소의 실제 Node HTTP 서버에서 두 관리자 세션과 직원 세션을 사용합니다.
직원 양식저장 거부403, 관리자저장/다른세션조회, 오래된 편집거부, 잘못된 치료연결 거부, 퇴실 후 메모 기록/다른세션조회,
암호화파일에 원문 이름/차트 미노출, 서버 종료·재실행 후 설정/메모 보존을 확인했습니다.
전체 회귀에는 기존 HTTPS, 동시요청/재전송, 로그인/권한, 암호화저장/복원, 백업 관련 검사도 포함됩니다.
실제 병원 LAN에 설치하거나 서로 다른 물리PC를 연결한 결과가 아닙니다.

## 브라우저·클립보드의 경계

file:// 실제 탐색을 시도했지만 ERR_BLOCKED_BY_ADMINISTRATOR로 거절됐습니다(native-navigation-v13.json).
정책을 우회하지 않았습니다. UI는 page.set_content와 명시적인 IndexedDB/localStorage/clipboard 대체 구현을 사용했습니다.
59개 시나리오는 DOM 조작과 복사 문자열·다운로드 생성 검증이며, 실제 브라우저 디스크 영속성이나 OS클립보드/Google Sheets 붙여넣기 검증이 아닙니다.
4열 기본 화면, 드래그 후 타이머 유지, 퇴실 확인, 글자100~200%, 모바일390px, 새 열편집/초안취소/복사/메모/원본포함을 확인했습니다.
최종 public/index.html에는 시험용 브리지·가상 저장소·가상API·클립보드 대체 구현을 넣지 않았습니다.

## Excel

브라우저에서 생성한 실제 .xlsx를 artifact_tool로 읽고 렌더링했습니다. 3시트(기록표/치료별 상세/양식안내),
제목A1:L2, 날짜A4:A7 병합, 날짜/시간 숫자값, O/X/미확인/빈칸, 상세기록, 차트번호000123 문자열을 확인했습니다.
OOXML도 ZIP/XML로 검사해 차트 t=inlineStr와 텍스트서식, 공식 없는 데이터를 확인했습니다. 오류값검색0건입니다.
artifact_tool 렌더 이미지에서 숫자형태 문자열의 앞자리0이 표시되지 않는 현상이 있지만 값·원본OOXML은000123입니다.
실제 Excel/Google Sheets UI로 해당 문서를 열어 확인한 결과는 아닙니다. 사용자에게 제공하는 예시는 앱이 생성한 원본 .xlsx입니다.
긴 메모의 행 높이는 실제 열너비와 한글 문자폭에 맞춰 보강했습니다. 매우 긴 메모는 상세 데이터로도 보존됩니다.

## 발견·수정한 사항

- 구버전 UI 시험의 기본보기 기대값summary는 이번 사용자 요구의 journal과 달라 실패했습니다. 별도 ui_v13_core.py에서
  새 기본기록표와 기존summary/detail 전환을 모두 확인하도록 계약을 갱신하고30개를 재실행했습니다.
- 비동기설정 저장 직후 DOM을 읽던 시험은 완료표시를 기다리도록 수정했습니다. 운영저장 코드를 건너뛰지 않았습니다.
- 긴 한글 메모의 Excel 행높이 및 안내시트 줄바꿈, 서버/API의 릴리스표시, 정정된 환자명과 메모창의 일치를 보완했습니다.

## 이지스/현장 미완료 항목

이번 앱은 이지스 계정·DB·API에 접속하지 않습니다. 공식자체펜차트의 환자목록연동 소개는 확인했지만,
외부용 공개API 명세 및 이 병원의 제품/권한은 확인하지 못했습니다. API/CSV 가져오기나 치료완료/청구 역전송을 구현했다고 주장하지 않습니다.

실제 Windows CMD/macOS Finder·실제브라우저 재시작·스피커/OS배너·절전·두기기 네트워크/인증서,
Supabase·휴대폰푸시·기관별 개인정보/보관/운영승인·이지스 실연동은 별도입니다.
앱의 타이머·퇴실은 실제 치료 장비를 정지시키지 않습니다.

## 재현

```sh
node scripts/build.cjs
node --test tests/*.test.cjs
python tests/ui_journal.py
python tests/ui_v13_core.py
python tests/ui_operations.py
python tests/ui_final.py
python tests/launcher_smoke.py
python tests/final_cli.py
# Mac 패키지에서
python tests/mac_launcher_smoke.py
node scripts/check.cjs
```

일반 사용자 실행에 Python이나 npm install은 필요 없습니다. 개발 UI시험에 Playwright/Chromium 등이 필요합니다.
과거 docs/TEST_REPORT_V121.md 등과 과거 ui_v121.py는 역사적 자료이며 현재 릴리스 검증 횟수에 중복 합산하지 않았습니다.
