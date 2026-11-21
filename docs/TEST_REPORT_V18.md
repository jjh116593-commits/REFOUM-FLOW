# CARE BOARD 1.8.0 — 통계·격리 직원 교육·안전 업데이트

검증일: 2026-10-10. 기반: 실제 CARE BOARD Windows/Mac 1.7.1 ZIP.
환경: Linux / Node.js 22.16.0 / Chromium / Playwright / Python PTY / artifact_tool / ReportLab·PyMuPDF.
가상 환자·시험용 계정·임시 암호와 자료 폴더만 사용했습니다. 사용자 병원에 원격 적용하지 않았습니다.

## 수행 결과

| 구분 | 결과 | 증빙 |
|---|---:|---|
| Node 전체 단위·HTTP/HTTPS·암호화 파일·복원 | 413 통과 / 실패 0 | tests-v18.tap |
| 이번 3개 신규 기능의 Node 검사 | 24 통과 / 실패 0 (위 413개에 포함) | new-features-final.tap |
| 기존 운영 화면 9개 시험 파일 | 150개 시나리오 통과 | ui-regression-v18.exit 및 해당 결과 JSON |
| 신규 통계·교육·업데이트 화면 | 20개 시나리오 통과 / JS 예외 0 | ui-v18-results.json |
| 기존 실행·계정·복구 및 Mac 시작 도우미 | 14개 흐름 통과 (Linux PTY) | launcher-results.json / final-cli-results.json / mac-launcher-results.json |
| 실제 생성 통계 Excel 재열기 | 5시트·개인식별값 미포함·오류 셀 0 | xlsx-statistics-v18.json |
| 전체 설명서 | 43쪽·41장·42개 책갈피 | guide-v18-verification.json |

UI 합계170개와 실행 흐름14개는 Node413개와 다른 지표입니다. 신규24개를 413개에 더해 중복 집계하지 않습니다.
기존 보고서의 횟수를 재실행 없이 합산하지 않았습니다.

## 통계

- 환자 ID 중복 제외, 같은 이름의 별도 차트 구분, 같은 환자 재방문과 방문 건수 구분.
- KST 입실일 기반 방문 통계와 시작일(체크/미시작은 등록일) 기반 치료 통계 분리. 윤년·월말·연말·366일 제한 검사.
- 타이머 완료+주기 일치 알림 ACK와 수동 / 확인을 집계. 미확인·대기·진행·정지·중도·미시행을 완료로 만들지 않음.
- 입력 삭제는 제외. 출력용 journalEdits의 O/X 수정은 집계에 관여하지 않음. 집계 전후 임상 JSON/revision 불변.
- 확인된 비용 관리 대상의 일반 금액과 Free 참고금액을 별도 집계. 미입력과 명시적 0 구분. 매출·수납·청구 자료가 아님.
- 수동 확인만 있는 치료는 측정 시간 칸을 비움. 타이머는 일시정지를 제외한 실제 앱 경과만 집계.
- 대기 표본이 없으면 평균값을 비움. 직접 입실 환자에게 가상 대기 0을 부여하지 않음.
- 애플리케이션 XLSX 생성물을 artifact_tool로 재열고 원본 OOXML도 확인. 일반 93,850원 / Free 참고 70,000원의 합성 사례,
  2명·3방문·6건 시행과 수동 시간 빈칸을 확인. 예시 금액은 사용자 지정 도수값 외에는 가상 값임.
- 통계 파일은 환자명·차트번호·메모를 포함하지 않으며 일일 임상 일지의 원본/기타 표시를 변경하지 않음.

## 직원 교육의 분리

- 운영 API와 브라우저 저장소를 바꾸는 모드 토글이 아니라 별도 /training.html 화면에서 샌드박스 iframe을 사용.
- allow-same-origin 없는 불투명 출처, connect-src 'none', 파일 가져오기 차단, 교육용 메모리만 사용.
- 부모 document 접근, origin localStorage, cookie 접근이 SecurityError로 거절됨을 실제 Chromium sandbox에서 확인.
- 9단계 환자선택·배정·5초 타이머·/·ACK·Free·퇴실·정리·일지와 초기화를 실제 DOM 조작으로 완료.
- 이 교육 시험에는 IndexedDB/API 대체 구현이나 운영 자료 주입을 사용하지 않았음. 자기완결 교육 HTML을 page.set_content로
  넣고 iframe이 자체 초기화하게 했음. 화면 로드 후 전체 교육 흐름 중 네트워크 요청 0건을 확인.
- 테스트 환경에서 HTTP/file 실제 탐색은 ERR_BLOCKED_BY_ADMINISTRATOR였으며 정책을 우회하지 않음.
  따라서 서버에서 브라우저가 문서를 받아오는 전체 네트워크 흐름·실제 macOS/Windows 알람 시험이라는 주장은 하지 않음.
- 실제 서버의 교육 HTML/iframe 경로와 Content-Security-Policy 헤더는 별도 Node HTTP 시험으로 검사.
- 원격 알림·계정·원본 백업/복원·서버 업데이트를 교육에서 사용할 수 없도록 방어. 연습 종료 시 운영 데이터를 병합하지 않음.
- 연습 출력 파일에는 교육용 접두사를 붙임. 실환자정보를 연습 화면에 입력하지 말 것.

## 안전 업데이트

- 관리자만 준비·취소·재개 가능. 미처리 치료/미퇴실/대기, 낡은 revision, 최근 화면의 미저장 입력이 있으면 준비 차단.
- 화면 하트비트는 45초 이내 접속 상태만 확인하므로 사람의 직원 입력완료 확인도 필수. 연결이 끊긴 모든 초안을 증명하지 않음.
- 실제 .ptbackup을 생성한 뒤 재읽기·해독·C.validate와 원본 일치 검사를 수행.
- 준비/스테이징 상태를 별도 maintenance-update.json에 보존. 임상 데이터 형식4는 변경하지 않음.
- 읽기 전용 동안 서버 command/restore는423. 오래된 클라이언트 버전 또는 버전 헤더 누락은426. 권한 없는 직원의 준비403.
- 서버 재시작 뒤에도 점검 상태 유지. 관리자 명시 확인 전 진료 재개하지 않음. 준비한 목표 버전과 실행 버전 불일치면 재개 거절.
- 새 폴더를 선택한 CLI는 해시 변경·경로 탈출·심볼릭 링크·미검증 실행 파일·동일/구버전·기존 .env·서버 잠금·잘못된 암호를 거절.
- 같은 컴퓨터에서 기존 .env의 자료/인증서/백업 경로만 절대 경로로 이어 사용. 원본 board.enc·accounts.json·이전 .env 바이트 불변 확인.
- 준비한 패키지/설정이 바뀌면 재검토 요구. 새 폴더의 설정과 SAFE_UPDATE_REPORT.json을 생성하고 새 서버는 읽기 전용으로 시작.
- 실제 복구 묶음의 계정·데이터를 임시 폴더에서 검증. 원본 파일·백업을 삭제하거나 인플레이스 덮어쓰기/자동 롤백하지 않음.
- 이 검사에서 CLI의 핵심 plan/stage 함수는 실제 디스크에서 호출해 검증했으며 Windows/macOS 더블클릭 자체의 시험은 아님.
- 해시는 출처/배포자 전자서명이 아님. 승인한 출처의 전체 ZIP을 새 폴더에 풀어 사용. 자동 인터넷 다운로드·무인 배포를 구현한 것은 아님.

## 보존 및 문서

기존 치료 core/service·요금·체크·Free·퇴실·일지 형식과 간단한 기타 규칙을 유지합니다.
일지 exporter의 도구 버전 표기만1.8.0으로 변경. 새 통계 exporter는 독립 함수입니다.
전체 PDF는 기존35장에6장을 추가해43쪽이며 모든 페이지를 렌더링해 목차·잘림 여부를 확인했습니다.
새 안내는 첫1.8 설치(현재버전에는 준비 메뉴가 없음)와 향후 업데이트 준비 메뉴를 구분합니다.
폰트는 PDF 내부에만 포함하며 독립 폰트 파일은 배포하지 않습니다.

## 브라우저/실기기 경계

운영 통계·점검 모달 및 기존150 UI 시나리오는 명시적인 저장소/API/클립보드 fixture를 사용합니다.
이는 운영 브라우저 IndexedDB의 디스크 영속성이나 실제 OS 알람·잠금화면·병원 기기 네트워크 시험이 아닙니다.
테스트 주입은 배포 index.html에 포함하지 않았으며 교육 메모리 저장소는 실제 제공하는 교육 기능입니다.
사용자 Windows/macOS/iOS/Android, 스피커·절전·브라우저 자동재생/권한, 병원 HTTPS·이지스·Supabase·원격 푸시,
기관 개인정보·보관·운영승인은 별도입니다. 서버는 한 대만 업데이트하고 기존 주소·자료·인증서 경로를 유지하세요.

## 작업 중 발견·정정

- 연습 안내를 매 타이머 tick에 다시 만들어 포커스가 흔들리는 경로를 단계가 바뀔 때만 갱신하도록 수정.
- 연습 상태를 서버 동기화로 표시하던 안내를 교육·임시 메모리로 수정. 초기화 때 지난 연습 토스트도 제거.
- 유효하지 않은 통계 범위를 저장한 후 다음 열기가 막힐 수 있던 부분을 검증 후에만 기간 저장하도록 수정.
- 수동 확인만의 누적 시간을0으로 표시하던 새 통계 표를 미측정/빈칸으로 수정.
- 테스트용 선택자·정의되지 않은 renderAll 브리지·Mac fixture ROOT 참조는 시험 코드에서 바로잡음.
- 한 차례 전체 Node runner의 cloned-data 역직렬화 오류가 발생해 해당 파일과 전체 회귀를 재실행함.
- BeautifulSoup가 바꾼 HTML doctype 대문자가 기존 정적 문서 시험과 달라 생성부를 소문자로 통일한 뒤 회귀 재실행.

## 재현

```sh
node scripts/build.cjs
node --test --test-concurrency=1 tests/*.test.cjs
python tests/ui_v18.py
python tests/ui_v13_core.py
python tests/ui_manual_check.py
python tests/ui_operations.py
python tests/ui_final.py
python tests/ui_journal.py
python tests/ui_appearance.py
python tests/ui_workflow_v16.py
python tests/ui_services_v17.py
python tests/ui_notes_v171.py
python tests/launcher_smoke.py
python tests/final_cli.py
# Mac package:
python tests/mac_launcher_smoke.py
node scripts/check.cjs
```

실행 사용자에게는 기존 Node 환경만 필요합니다. Python·Playwright·OpenSSL·artifact_tool은 개발 검증용입니다.
앱은 실제 치료 장비를 제어하지 않습니다.
