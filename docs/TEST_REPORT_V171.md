# CARE BOARD 1.7.1 — 기타 정리 / 전체 기능 설명서 검증

검증일: 2026-10-10. Linux, Node.js22.16, Chromium/Playwright, artifact_tool, ReportLab/PyMuPDF.
기반은 사용자의 실제 CARE-BOARD Windows/Mac v1.7 ZIP입니다. 환자·계정·가격 예시는 모두 가상 시험값입니다.
사용자 PC나 병원 데이터에 원격으로 적용한 결과가 아닙니다.

## 이번 실행 결과
| 검사 | 결과 | 증빙 |
|---|---:|---|
| Node 전체 단위·실제 HTTP/HTTPS·암호화 디스크 회귀 | 389 통과 / 실패0 | tests-v171.tap |
| 기존 4열·퇴실 UI | 30 | ui-v13-core-results.json |
| / 시행 체크 UI | 19 | ui-manual-results.json |
| 세션·운영 점검 UI | 8 | ui-operations-results.json |
| 저장·백업·재시도 UI | 6 | ui-final-results.json |
| 병원 기록표·설정·복사 UI | 15 | ui-journal-results.json |
| 테마·모바일 UI | 28 | ui-appearance-results.json |
| 병원 로고·환자목록·삭제·출력정정 UI | 20 | ui-workflow-v16-results.json |
| 비용·시간·Free·날짜 병합 UI | 14 | ui-services-v17-results.json |
| 새 기타 요약·원본상세·설명서 진입 UI | 10 | ui-notes-v171-results.json |
| 공통 서버·계정 CLI (Linux PTY) | 4 | launcher-results.json |
| 설정·계정·전체 복구 CLI (Linux PTY) | 3 | final-cli-results.json |
| Mac 시작 도우미 (Linux Bash/PTY) | 7 | mac-launcher-results.json |
| 정적 웹 설명서 레이아웃·목차 | 1360px / 390px 확인 | web-guide-v171-verification.json |
| 전체 PDF | 37쪽 / 35장 / 36책갈피 / 검색 가능 | pdf-v171-verification.json |
| 앱 생성 XLSX | 5시트 / 날짜 병합 / 기타 정리·원본 분리 / 오류값0 | xlsx-v171-verification.json |

앱 UI는 총150개, 실행 흐름은14개입니다. Node389개와 합산하지 않습니다.
이전 릴리스 결과를 재실행 없이 더하지 않았습니다. Node389개는 기존373개와 새16개입니다.
가이드는35개 주제와 표지·목차2쪽입니다. PDF는 전 페이지를 렌더링하여 레이아웃을 확인했습니다.
HTML 설명서는35개 목차 링크와 두 화면 크기의 가로 넘침 부재를 검사했습니다.

## 실제 변경·데이터 보존
- 기본 간단 요약: Free + 표 밖 치료명·상태 + 일지 메모. 자동 가격·타수·시간·미시행/변경 사유를 상세로 분리.
- 메모만 / 상세 표시 선택 가능. 같은 서버의 공통 recordTemplate.noteMode에 저장하며 관리자만 변경.
- 직접 작성한 일지 메모를 입실 메모보다 우선 표시. 정규화한 동일 문구는 중복 제거하되 원문과 의미 있는 / 문자는 보존.
- 일지 메모를 비워 저장해 출력에서 제외할 수 있음. 원래 입실/치료 메모를 지우지는 않음.
- 정상 빈 메모는 빈문자열, Free는 짧게 표시하며 Free 치료칸은 실제 공란 유지. 혼합 방문의 기존 치료 정책 유지.
- 행의 상세에서 입실/치료/일지 메모·Free 사유·값·변경 사유 표시. 개인정보 가림 시 원본 상세 차단.
- XLSX 기타 상세 시트에 원본 설명을 분리. 가림 파일에는 자유 메모·원본 상세 미포함.
- 실제 치료 세션·시간·요금·/·Free 이력을 변경하지 않음. 저장 형식4 유지.
- 기존 출력 정정은 새 표시 규칙과 비교해 재검토 필요로 표시할 수 있음. 미검토 정정으로 내보내기 불가.
- 웹 표의 관리 버튼은2×2로 배치해 행 높이가 불필요하게 커지는 문제 보완.
- 추가 메뉴/모바일 설정의 전체 기능 설명서에서 PDF·HTML을 새 탭으로 열기. 기본 환자자료와 계정파일의 공개 경로는 늘리지 않음.

## 실제 서버 검증
notes-server-v171.test.cjs는 인증된 실제 Node 서버에서 관리자 두 세션과 직원 세션으로 접속했습니다.
직원의 공통 양식 변경403, 관리자의 noteMode 저장·다른세션 조회, 낡은revision409, 세션 원본 불변,
암호화 파일에 가상 환자/메모 원문 미노출, 재시작 후 요약 설정·메모·정확한 치료 세션 보존을 확인했습니다.
/user-guide.pdf 와 /guide.html을 실제 HTTP 요청으로 읽고 MIME·형식을 확인했습니다.
계정·자료·소스·임의docs 경로는404, 인증 없는 상태 조회는401을 유지합니다.
문서에는 실제 환자·키·계정이 없으며 정적 사용 설명서만 공개됩니다.

## Excel
앱의 실제 JS 생성기로 XLSX를 만들고 artifact_tool로 import·키 범위 검사·렌더를 했습니다.
첫 시트의 간단 메모, Free 치료칸 공란, 빈 메모, 기타 상세의 원본 설명을 확인했습니다.
OOXML에서 A4:A11 날짜병합과 C4의 inlineStr=000001을 확인했고 수식 셀·오류값은0건입니다.
artifact_tool 이미지에서는 숫자형 문자열의 앞자리0이 생략될 수 있으나 저장된 값/XML은000001입니다.
가림 파일에서 실제 예시 이름·차트·원본 입실 메모와 기타 상세 시트가 빠지는 것을 검사했습니다.
이는 사용자 PC의 Excel/Google Sheets UI나 실제 OS클립보드 붙여넣기 시험이 아닙니다.

## PDF·전체 설명서
USER_GUIDE.pdf/BEGINNER_GUIDE.pdf는 같은37쪽 전체본입니다. 더 이상4쪽 업데이트 안내만 담은 파일이 아닙니다.
Windows/Mac 설치·업데이트·LAN·계정·병원브랜딩·베드·환자목록·이력·대기·이동·치료목록·묶음·타이머·체크·삭제,
도수/충격파/신장분사·Free·알람·OS배너·원격푸시 경계·퇴실·일지·기타·출력정정·내보내기·테마·모바일·가림,
담당자·마감·운영준비·저장·자동백업·복구·FAQ·실행파일·미연결범위를 다룹니다.
현재 앱 소스의 실제 메뉴/설정/권한과 비교해 작성했고 가상 UI 화면 일부를 인쇄 가독성을 위해 잘라 넣었습니다.
PDF 텍스트 검색,35개 장에 대한 목차 이동, 페이지번호,36개 문서책갈피,본문영역 넘침0을 확인했습니다.
폰트는 PDF에 포함하되 별도 폰트파일은 배포하지 않습니다.

## 브라우저 및 실기기 경계
이 환경의 일반 file:// 실제 탐색은 ERR_BLOCKED_BY_ADMINISTRATOR로 차단됐습니다(native-probe-v171.json).
정책을 우회하지 않았으며 UI에는 명시적 IndexedDB/localStorage/API/클립보드 시험 대체 구현을 사용했습니다.
실제 Chromium DOM에서 버튼·폼·복사문자열·다운로드를 검사했지만 브라우저디스크 영속성·OS소리·폰수신 시험이 아닙니다.
전달한 public/index.html에는 __notes/시험브리지/가상API·스토리지 주입이 들어 있지 않습니다.
Windows CMD, macOS Finder/Terminal, 스마트폰 키보드/터치/절전, 병원기기 연결, Supabase·이지스·푸시 실연동은 별도입니다.

## 실패를 수정한 사항
- 기존 메모 문구·반복 방문 설명 기대값은 새 간단 표시 규칙에 맞춰 수정하고 상세 보존을 따로 검사했습니다.
- 과거 긴 메모 정정 시험은 상세 모드를 명시해 원래 장문 정정 검증 의도를 유지했습니다.
- Free UI 시험이 동일시각 입실의 임의UUID 정렬을 고정행으로 가정해 실패했습니다. 실제 방문ID로 행을 찾고 날짜rowspan 위치를 고려하도록 수정했습니다.
- 새 설명서 메뉴 추가에 맞춰 모바일 메뉴 항목수를14로 갱신했습니다. 기존 기능을 제외하지 않았습니다.
- 처음 PDF는 여백 측정 차이로 빈 페이지가 생겼으나 렌더/추출에서 발견해37쪽과 목차 쪽수를 다시 맞췄습니다.
- HTML 설명서의 긴 실행파일명이 모바일에서 넘치던 것을 줄바꿈·고정표 레이아웃으로 수정하고 재시험했습니다.

## 재현
```sh
node scripts/build.cjs
node --test --test-concurrency=1 tests/*.test.cjs
python tests/ui_notes_v171.py
python tests/ui_services_v17.py
python tests/ui_workflow_v16.py
python tests/ui_journal.py
python tests/ui_appearance.py
python tests/ui_v13_core.py
python tests/ui_manual_check.py
python tests/ui_operations.py
python tests/ui_final.py
python tests/launcher_smoke.py
python tests/final_cli.py
# Mac package
python tests/mac_launcher_smoke.py
node scripts/check.cjs
```
실행 사용자에게는 Node만 필요합니다. 개발 UI검증에 Python/Playwright 등이 필요합니다.
이 프로그램은 치료 장비를 제어하지 않습니다. 원본자료·보안정책·실제 환자상태를 별도로 확인하세요.
