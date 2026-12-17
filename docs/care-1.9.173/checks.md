# v1.9.173 변경 파일과 검증 내역

[이용·설치 안내](README.md) · [실행 화면 17장](screens.md) · [검증한 소스](https://github.com/jjh116593-commits/REFOUM-FLOW/tree/02cc44f242613e715a9843ddc1b5be1d53e8e270/validation173) · [빌드와 Windows 설치 검사](https://github.com/jjh116593-commits/REFOUM-FLOW/actions/runs/50130739385)

## 실제 확인한 항목

| 범위 | 결과 |
|---|---|
| 서버와 웹 | 자동 검사 1,157건 중 1,103건 통과, 0건 실패, 54건 건너뜀. 아래 Windows 검사는 별도 실행했습니다. |
| 호출 | 호출 종류, 구역, 수신 범위, 단말을 조합한 80가지 수신 경로를 검사했습니다. 동명이인 선택, 차트번호 앞자리 0, 확인 취소, 대기 중복 방지, 저장 응답 단절 후 재조회, 반대 방향 호출을 확인했습니다. |
| 배정과 현황 | 가상 환자 2명을 한 명씩 입실시키고 타이머가 추가 시작되지 않음을 확인했습니다. 다른 계정에서 대기 사유를 바꾸면 기존 배정창에서 저장이 중지됐습니다. 화면에서 직전 입실에 대한 취소 권한을 확인한 후 직접 복구했습니다. |
| 시간과 알림 | 베드 기록 변경 없이 시간만 경과할 때 종료 예정 건수가 갱신되는지 확인했습니다. 종료 임박·일시정지 표시, 다음 치료 확인 취소, 실제 시작, 이전 알림 별도 읽음 처리를 검사했습니다. |
| 인수인계 | 5분 내 종료와 10분 이상 정지 항목, 이력 검색, 환자명 가림 시 새 목록의 이름·대기 사유 숨김을 확인했습니다. |
| 채팅 | 초안 저장·조회·삭제와 다른 계정 조회 차단, 충돌한 덮어쓰기 거부, 개인 고정과 인용, 한 명만 받는 멘션, 전체 공지 전송 취소와 재확인, 검색 필터를 점검했습니다. |
| 창과 버전 | 배정 화면 1280×720, 1366×768, 1536×864, 1920×1080에서 확인 버튼과 체크박스가 표시되는지 검사했습니다. SIGNAL 폭 340·351·420px에서 가로 넘침, 초소형·기본형·상세형 전환, 재실행 후 모드 복원을 확인했습니다. 이전 설치본 버전을 전달하는 조건을 재현해 패치 안내를 확인했습니다. |
| Windows | 서버 23개, 직원용 24개의 이전 버전에서 업데이트 및 복구 과정을 검사했습니다. v1.9.168에서의 직접 업데이트, 통합앱과 직원용 설치, WebView2 창의 100·125·150% 확대, 서버·직원용 간 호출과 두 프로그램의 버전 확인 검사를 통과했습니다. |
| ZIP 무결성 | [대조 결과](checks/verified.txt)에서 두 ZIP의 SHA-256, 전체 내부 파일, 승인 정보, 서버와 직원용의 공통 설치 파일, v1.9.168 기준 및 180개 배포 파일을 확인할 수 있습니다. |

### SIGNAL 첫 화면 확인

[앞선 두 차례 검사](https://github.com/jjh116593-commits/REFOUM-FLOW/actions/runs/50127109462)에서 로그인 후 SIGNAL 첫 화면이 30초 안에 표시되지 않아 해당 빌드의 게시가 중단됐습니다. [검사 코드에 초기화 상태와 설치 버전 확인을 추가](https://github.com/jjh116593-commits/REFOUM-FLOW/commit/02cc44f242613e715a9843ddc1b5be1d53e8e270)하고 같은 앱 코드와 같은 30초 기준으로 다시 실행했습니다. 최종 검사에서는 서버와 직원용 앱에서 모두 통과했습니다. 앞선 지연의 원인은 확정되지 않았습니다. 업데이트 후 각 PC에서 로그인 직후 간편업무가 표시되고 호출을 받는지 확인하세요.

### 적용 범위

업무 화면은 Chromium에서 임시 로컬 서버와 테스트 계정으로 실행했습니다. 기존 미니게임도 회귀 검사 대상에 포함했습니다. 실제 병원 PC와 환자 데이터는 사용하지 않았습니다. 화면의 환자명과 번호는 모두 예시입니다.

확인되지 않은 항목은 현장 스피커의 실제 소리, 병원 네트워크 상태, 서로 다른 해상도의 실물 다중 모니터에서의 위치 복원입니다. 클라이언트에서 소리 재생 절차가 동작했다는 기록만으로 직원이 알림을 들었는지 판단할 수 없습니다.

### 재현용 자료

- [화면·배정·SIGNAL](checks/care.py) · [검사 출력](checks/care.txt)
- [종료 후 다음 치료와 복구](checks/test-more.py) · [검사 출력](checks/more.txt)
- [쪽지 범위와 검색](checks/test-msg.py) · [검사 출력](checks/msg.txt)
- [시간 단계와 가림 모드](checks/test-times.py) · [검사 출력](checks/times.txt)

화면 검사를 다시 실행할 때는 검증 소스와 같은 버전의 별도 테스트용 실행 폴더를 사용합니다. 배포 파일과 설치된 앱의 내부 폴더는 수정하지 마세요. 위 검사 스크립트와 같은 폴더의 `.cjs` 예시 데이터 생성기를 실행 폴더 아래 `layout` 폴더에 두고 Playwright와 Chromium 환경에서 각 Python 파일에 출력 폴더 경로를 인수로 전달합니다. 각각 임시 루프백 서버와 임의 비밀번호를 만들어 종료 시 정리합니다.

## 변경 파일

[전체 목록과 변경 전후 해시](checks/changed-files.json)에 앱 파일 27개와 Windows 소스 3개를 기록했습니다. `native`의 `after`는 기능 변경 직후, `packaged`는 설치본의 버전 표기를 갱신한 뒤의 해시입니다.

| 기능 | 파일 |
|---|---|
| 베드·타이머·인수인계 | `src/app.js`, `src/bed-board-ui.js`, `src/care-areas-v1943.js`, `src/work-next-ui.js`, `src/template.html` |
| 대기 및 배정 | `src/flow-ui-v1933.js`, `src/workflow-fix19.js`, `src/office-polish.js` |
| 호출 및 창 조작 | `src/interaction-r9.js`, `src/queue-call-ui.js`, `public/fix67/quick.js`, `server/fix67-quick.cjs` |
| 채팅·암호화 초안 | `public/fix67/ui.js`, `public/fix67/transport.js`, `server/server.cjs` |
| 화면 설정과 탐색 | `public/sage/theme.js`, `public/sage/theme.css`, `public/sage/workspace.js`, `src/work-nav.js`, `public/ui-polish.css` |
| 빌드와 안내 | `package.json`, `package-lock.json`, `release.json`, `scripts/release-check.cjs`, `public/index.html`, `public/training.html`, `public/training-board.html` |
| Windows | `ReceiverApp.cs`, `StaffChatWindow.cs`, `UnifiedCore.cs` |

### 배포 파일 직접 대조

두 ZIP과 SHA256SUMS.txt가 있는 폴더를 첫 인수로 전달합니다. [검증 스크립트](checks/verify-packages.py)와 [목록](checks/changed-files.json)은 같은 폴더에 둡니다.

```sh
python checks/verify-packages.py 다운로드폴더 02cc44f242613e715a9843ddc1b5be1d53e8e270 50130739385
```
