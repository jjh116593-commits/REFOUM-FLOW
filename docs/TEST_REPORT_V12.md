# CARE BOARD 1.2.0 — 알림·배치·가독성·환자별 일일 기록 검증

검증일: 2026-10-10(KST). 환경: Linux, Node.js 22.16.0, Chromium.
입력은 가상 환자·시험 계정·임시 키이며 실제 기관 자료는 사용하지 않았습니다.

## 실제 실행 결과

|검사|결과|증빙|
|---|---:|---|
|Node 단위·통합·회귀|220 통과 / 0 실패|tests-v12.tap|
|기존 치료 흐름 UI|24 통과 / JS 예외 0|ui-release-results.json|
|세션·운영 준비 UI|8 통과 / JS 예외 0|ui-operations-results.json|
|저장·백업·재시도 UI|6 통과 / JS 예외 0|ui-final-results.json|
|1.2 신규 UI|21 통과 / JS 예외 0|ui-v12-results.json|
|Mac 시작 도우미의 Linux Bash/PTY|7 통과|mac-launcher-results.json|
|공통 실행·계정 도구 Linux PTY|4 통과|launcher-results.json|
|설정·계정·전체 복구 도구 Linux PTY|3 통과|final-cli-results.json|
|생성 Excel 읽기|3시트, 요약8열·상세24열, 0·가림·메모 확인|xlsx-verification-v12.json|

UI는 총 59개 시나리오, 실행 흐름은 총 14개입니다. 서로 다른 지표이며 Node 테스트 수와 합산하지 않습니다.
과거 릴리스에서 수행한 횟수를 재실행 없이 더하지 않았습니다.

## 이번에 확인한 내용

### 알람
- 새 3개 패턴의 PCM 신호 평균 제곱 에너지가 이전 맑은 차임 대비 커졌음을 확인했습니다(동일한 신호 생성 조건의 RMS 3배 초과).
- 파형 피크 범위, 비정상 수치, 시작·끝 완화, 반복 AudioBuffer, 중복 루프 방지, 볼륨·무음·명시적 확인 처리를 시험했습니다.
- 이 수치는 음압(dB SPL), 체감 음량 배수, 스피커 출력 거리 검증이 아닙니다. 실제 청취 시험은 하지 않았습니다.

### 시스템 알림
- 명시적 권한 승인, 지원하지 않는 환경/거절 상태, 파일 직접 실행과 localhost/HTTPS 구분을 시험했습니다.
- 베드·치료명만 포함하고 환자명·차트번호·부위·메모를 포함하지 않는 페이로드를 검사했습니다.
- 페이지 내 중복 새 알림 방지, 동시 종료 묶음, ACK 후 닫기, 끄기, 늦은 로그아웃 클릭 방어, 5초 시험을 확인했습니다.
- 클릭은 베드 선택/알림 창으로 이동할 뿐 치료 기록을 확인 처리하지 않음을 검증했습니다.
- 테스트의 Notification 객체는 명시적 대체 구현입니다. 실제 Windows/Mac 시스템 배너가 표시되었다고 검증한 것이 아닙니다. 테스트 코드는 전달 HTML에 없습니다.
- 탭이 완전히 종료된 상태의 원격 푸시나 상시 백그라운드 OS 서비스는 이번 구현 범위가 아닙니다.

### 배치·글자
- 2열·4열, 1~6열 선택값 검증, 자동 열 수, 좁은 화면 1열을 확인했습니다.
- 드래그는 임의 좌표 대신 칸 순서 삽입. 바깥 드롭·Esc 취소, 키보드 이동, 서로 다른 높이 카드의 겹침 방지를 시험했습니다.
- 실제 HTTP 두 클라이언트에서 순서 공유, 낡은 revision 거절, 서버 재시작 후 같은 순서와 타이머 유지까지 확인했습니다.
- 100% 이름22px·차트16px·치료16px, 150% 배수, 200% 고정 열의 영역 스크롤, 390px 페이지 가로 넘침 없음 확인.
- 브라우저별 열 수·글자 크기 설정과 공유 베드 순서가 분리되어 있음을 확인했습니다.

### 환자별 요약과 Excel
- 환자 ID+KST 날짜로 묶고, 같은 이름/다른 차트는 분리합니다. 동일 환자 당일 재방문은 한 행, 반복 치료는 시간·건수를 합산합니다.
- 대기/미시행0분, 중도종료, 일시정지 제외 경과, 종료 미확인, 자정 경계, 정정 차트/이름, 치료 후 메모를 시험했습니다.
- 미시행 사유를 중도종료 사유로 중복 표시하던 신규 경로를 발견해 수정 후 회귀를 추가했습니다.
- 요약은 뷰/내보내기만 바꾸고 개별 세션 원본·시간변경·감사 데이터를 삭제하지 않습니다.
- 새 XLSX를 artifact_tool로 실제 읽어 3시트, 환자별2행/치료별5행 예시, 원본 메모와 가림, 차트 문자열 000123을 확인했습니다.
- 차트번호는 OOXML inlineStr 및 텍스트 서식(numFmtId49)을 사용합니다. artifact_tool의 이미지 렌더러에서는 앞의 0이 표시되지 않는 현상이 있었지만 값과 원본 XML은 000123으로 유지되었습니다. 실제 Excel/Google Sheets UI의 표시·붙여넣기는 별도 현장 확인이 필요합니다. 렌더 이미지는 검증 참고이며 배포 앱 화면이 아닙니다.
- 외부 소프트웨어가 내보낸 파일을 숫자로 다시 해석하지 않도록 차트열을 텍스트로 유지해야 합니다. TSV도 앞자리0·수식 시작 문자를 보호합니다.

## 실제 브라우저 탐색의 제한

실제 로컬 Node 서버 주소 http://localhost:8896/에 Chromium으로 탐색을 시도했지만 `ERR_BLOCKED_BY_ADMINISTRATOR`로 차단되었습니다.
정책을 우회하지 않았습니다. 증빙은 browser-native-probe-v12.json입니다.
따라서 UI는 page.set_content와 명시적 IndexedDB/localStorage/API/Notification 시험 대체 구현으로 검사했습니다.
실제 브라우저 디스크 영속성, 완전 종료 후 재시작, OS 알림 권한 승인·전달·배너 위치, 실제 스피커 출력·절전·기기 네트워크 시험을 했다는 뜻은 아닙니다.
실제 Node HTTP/HTTPS와 암호화 파일 저장·재시작은 별도 통합시험으로 수행했습니다.

## 미검증 범위

실제 Windows CMD·macOS Finder/Terminal, Safari/Chrome/Edge의 기기별 권한·오디오 출력·거리, 다른 프로그램/최소화 상태의 실제 배너, 절전·탭 폐기·방해 금지·다중 물리PC, 실 Supabase/휴대폰 푸시, 실제 Google Sheets UI, 장기 운영·기관 보관·개인정보 검토는 수행하지 않았습니다.
이 보고서가 의료기기 인증이나 실제 치료 안전성 승인을 대신하지 않습니다. 앱은 장비를 제어하지 않습니다.

## 실행 재현

```sh
node scripts/build.cjs
node --test tests/*.test.cjs
python tests/ui_release.py
python tests/ui_operations.py
python tests/ui_final.py
python tests/ui_v12.py
python tests/mac_launcher_smoke.py
python tests/launcher_smoke.py
python tests/final_cli.py
node scripts/check.cjs
```

소스를 변경하면 배포 해시가 바뀝니다. 시험용 개발자는 변경 검토 후 SHA256SUMS.txt를 다시 생성해야 하며, 일반 사용자는 원본 패키지의 점검을 끄지 마세요.
일반 사용에는 Python이 필요하지 않습니다. UI 개발 시험에만 Playwright/Chromium과 시험 의존성이 필요합니다.
