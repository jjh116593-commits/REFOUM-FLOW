# CARE BOARD 1.7.0 — 비용·시간 분리 / Free / 날짜 셀 병합 검증

검증일: 2026-10-10. 개발 환경: Linux, Node.js22.16, Chromium/Playwright.
사용자의 v1.6 실제 ZIP을 기반으로 수정했습니다. 앞서 전달한 v1.7 기능 그림만을 수정한 것이 아닙니다.
모든 환자·계정·키는 가상 시험 자료입니다. 사용자 병원에 원격으로 반영한 결과가 아닙니다.

## 이번 최종 소스로 재실행한 결과
|검사|결과|증빙|
|---|---:|---|
|Node 전체 단위/회귀/실제 HTTP·HTTPS/디스크|373 통과 / 실패0|tests-v17.tap|
|기존 4열·퇴실 UI|30|ui-v13-core-results.json|
|타이머·/ 수동 체크 UI|19|ui-manual-results.json|
|세션·개인정보·운영 준비 UI|8|ui-operations-results.json|
|저장·백업·재시도 UI|6|ui-final-results.json|
|일지·열 편집·복사 UI|15|ui-journal-results.json|
|테마·모바일 UI|28|ui-appearance-results.json|
|로고·환자목록·입력삭제·출력정정 UI|20|ui-workflow-v16-results.json|
|이번 비용·시간·Free·날짜 병합 UI|14|ui-services-v17-results.json|
|공통 로그인 실행 도구(Linux PTY)|4|launcher-results.json|
|설정·계정·전체복구 도구(Linux PTY)|3|final-cli-results.json|
|Mac 시작 도우미(Linux Bash/PTY)|7|mac-launcher-results.json|
|실제 앱 생성 XLSX 재열기|4시트, 날짜 병합·고정 값·Free 공란 확인|xlsx-v17-verification.json|

화면은 총140개 시나리오, 실행 도구는 총14개 흐름입니다. Node373개와 서로 다른 지표이며 합산하지 않습니다.
373개에는 신규 services-v17.test.cjs의28개와 실제 인증 서버 통합1개가 포함됩니다.
기존 검사의 치료 선택지 개수8→11, 기본 도수타이머, 저장 형식3→4 기대값만 새 계약에 맞게 갱신하고 전체 재실행했습니다.

## 새 기능과 보존
- 도수치료: 비용43850 / 시간30을 각각 별도 readonly 입력칸으로 표시. catalog/session/API에서 고정값 검사.
- 도수치료 generic SET_TIME/ADJUST_TIME/EXTEND로30분 설정을 변경하지 않음. / 체크도 기존 기능 유지.
- 체외충격파는 환자별 비용·타수, 신장분사는 비용·시간. 임의의 가격을 기본값으로 넣지 않음.
- 환자별 값은 병원 기본값과 분리. 기존 환자 값을 기본값 변경으로 덮어쓰지 않음.
- 필수 비용·타수·시간 미입력 시 START/MARK_PERFORMED 거절. 변경 전후·사유·시각·작성자 보존.
- 신장분사 시간은 시행 전만 변경; 이미 진행한 시간과 기록을 지우지 않음.
- Free는 방문별 명시적 선택이며 사유 필요. 다음 방문으로 자동 복사하지 않음.
- Free 설정/해제로 원본 sessions JSON이 변하지 않음. 시행 체크·타이머·금액을 보존.
- Free 일지의 치료칸은 실제 빈 문자열, note에Free 포함. 하이픈/0을 대신 넣지 않음.
- Free 치료칸을 출력 정정으로O로 바꾸지 못하게 서버 검사 및 입력창 제한. 원본 메모는 보존.
- 같은 날 일반/Free 방문이 섞이면 일반 방문만 치료 칸에 반영하고 일부Free를 명시. 방문별 보기 지원.
- 웹 날짜 셀은 실제 rowspan, XLSX는 mergeCells. 서로 다른 날짜는 합치지 않음.
- TSV는 날짜를 각 행에 반복하고, 텍스트 복사로 병합이 전달된다고 표시하지 않음.
- 가림·출력정정 재검토·원본 보존·삭제 사유와 기존 안전한 퇴실 동작 유지.

## 실제 서버·파일
새 통합검사는 관리자2세션과 직원세션으로 인증된 실제 Node 서버에 접속했습니다.
다른 세션에서 동일 가격/타수/Free를 읽음, 직원 기본값변경403, 낡은 revision409,
동일 requestId 재전송 중복 방지, 실제 암호화 파일에 가상 환자명/차트 미노출,
서버 종료·재시작 후 정확한 Free 이력/세부값/도수타이머 deadline 복원을 검사했습니다.
이는 병원의 서로 다른 물리PC 또는 실제 macOS/Windows/휴대폰을 직접 시험한 것이 아닙니다.

## 브라우저 경계
실제 file:// 탐색은 ERR_BLOCKED_BY_ADMINISTRATOR로 차단되었습니다(native-probe-v17.json).
정책을 우회하지 않았습니다. UI는 page.set_content와 명시적인 저장소/API/클립보드 대체 구현으로 검사했습니다.
실제 Chromium DOM에서 메뉴 클릭·입력·저장·복사 문자열·다운로드 생성을 검사했지만,
실제 브라우저 디스크 영속성, OS 알람 청취·시스템 배너·절전·실기기 키보드 검증은 아닙니다.
전달한 public/index.html에는 시험용 브리지·가상 API/저장소를 넣지 않았습니다.

## Excel·PDF
브라우저가 생성한 XLSX를 artifact_tool로 import하고 주요 값과 오류값0건을 검사했습니다.
원본 OOXML에서 A1:L2 제목, A4:A5 및 A6:A7 날짜 병합, Free 행 G:K 실제 공란,
비용·타수·시간 시트의 도수4행 비용43850·시간30·타수빈칸,
체외충격파50000/1500, 신장분사20000/3의 가상 입력값을 확인했습니다.
차트번호는 원본 inlineStr로000001 등 문자열을 유지합니다. artifact_tool의 렌더에서는
숫자형태 텍스트 앞의0이 표시되지 않을 수 있지만 원본값/OOXML은 유지됨을 별도 검사했습니다.
실제 Excel/Google Sheets UI 또는 OS 클립보드 붙여넣기 시험은 아닙니다.
예시 가격·시간은 합성 시험 데이터이고 치료권고가 아닙니다.
PDF는 실제 UI 화면을 사용해4쪽으로 생성·렌더링하고 네 페이지를 모두 육안 점검했습니다.
별도 폰트 파일은 배포하지 않습니다.

## 버전·업데이트
새 저장 형식4, 이전1/2/3 읽기 가능. 새 저장 자료는 v1.6 이하로 열 수 없습니다.
전체 백업, 서버 정상 종료, 모든 구버전 탭 닫기, 기존 연결 유지 도구 사용을 안내합니다.
병원 내부 암호화 파일 서버에 SQL은 불필요합니다. db/007_service_details_schema.sql은
별도 Supabase 운영자용이며 실제 Supabase/PostgreSQL에서 실행하지 않았습니다.
공용 주소·자료 경로·인증서를 새로 만들거나 사용자 네트워크를 원격 변경하지 않았습니다.

## 미검증
실제 Windows/macOS 실행·OS 소리/거리/배너·스마트폰 터치/절전·병원 네트워크/인증서,
Supabase·이지스·휴대폰 푸시·기관 보관/접근/운영 승인은 별도입니다.
서버를 켜 두고 장비·환자를 직접 확인해야 합니다. 이 프로그램은 장비를 제어하지 않습니다.

## 재현
```
node scripts/build.cjs
node --test --test-concurrency=1 tests/*.test.cjs
python tests/ui_services_v17.py
python tests/ui_v13_core.py
python tests/ui_manual_check.py
python tests/ui_operations.py
python tests/ui_final.py
python tests/ui_journal.py
python tests/ui_appearance.py
python tests/ui_workflow_v16.py
python tests/launcher_smoke.py
python tests/final_cli.py
# Mac package
python tests/mac_launcher_smoke.py
node scripts/check.cjs
```
일반 사용자 실행에 Python/npm install은 필요하지 않습니다. 개발 UI시험은 Playwright/Chromium을 사용합니다.
