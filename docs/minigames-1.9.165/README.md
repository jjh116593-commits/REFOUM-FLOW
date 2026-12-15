# 리포움 플로우 v1.9.165 · 간편업무 미니게임

[화면 비교와 업무 복귀](design-qa.md) · [Windows 검증](https://github.com/jjh116593-commits/REFOUM-FLOW/actions/runs/49480035586) · [변경 파일](https://github.com/jjh116593-commits/REFOUM-FLOW/blob/cf99cd258fbe83ba6d0fc5882cf6b8224dae1217/validation165/delta.json) · [검사 기록](checks/test-summary.txt) · [검사 재현](checks/README.md)

직원채팅 왼쪽의 게임패드나 통합앱의 **대기 · 베드 · 미니게임**에서 시작합니다. 두 게임은 같은 테마와 소리 설정을 씁니다. ‘업무로’를 누르면 원래 작성하던 화면과 분할 배치로 돌아갑니다.

| 포근한 스도쿠 | 도시락 오목 | 별밤 스도쿠 |
|---|---|---|
| [![포근한 스도쿠](screens/su-cozy.png)](screens/su-cozy.png) | [![도시락 오목](screens/go-lunch.png)](screens/go-lunch.png) | [![별밤 스도쿠](screens/su-night.png)](screens/su-night.png) |

[시연용 HTML](REFOUM-FLOW-165-Minigames.html)을 내려받아 열면 한 브라우저에서 직원을 전환해 게임을 시험할 수 있습니다. 이 파일의 두 직원은 연습용으로만 동작하며 실제 업무 데이터에는 연결되지 않습니다.

## 누적 패치

| 용도 | 다운로드 | SHA-256 |
|---|---|---|
| 서버 PC | [FLOW 누적 업데이트](https://raw.githubusercontent.com/jjh116593-commits/REFOUM-FLOW/b585fcabf8d648b82e679349e0ad3b85c5db3dee/releases/v1.9.165/REFOUM_FLOW_v1.9.165_Update.zip) | `121fb1cf1b6260ddfc15d13028b2a91ca7b526074524efd7e9604614fe4fb90f` |
| 직원 PC | [SIGNAL 설치 및 누적 업데이트](https://raw.githubusercontent.com/jjh116593-commits/REFOUM-FLOW/b585fcabf8d648b82e679349e0ad3b85c5db3dee/releases/v1.9.165/REFOUM_SIGNAL_v1.9.165_Install_Update.zip) | `3095cedc6bfe75563c0bd66808dde78752ab7e802d974a9e38d512e699498c66` |

[SHA256SUMS.txt](https://github.com/jjh116593-commits/REFOUM-FLOW/blob/b585fcabf8d648b82e679349e0ad3b85c5db3dee/releases/v1.9.165/SHA256SUMS.txt) · [패키지 등록 커밋](https://github.com/jjh116593-commits/REFOUM-FLOW/commit/b585fcabf8d648b82e679349e0ad3b85c5db3dee) · [개발 변경 내역](https://github.com/jjh116593-commits/REFOUM-FLOW/compare/c563f51defec20b54265bc5230088fe132132f12...cf99cd258fbe83ba6d0fc5882cf6b8224dae1217)

두 파일은 공개 검증 브랜치에 있습니다. 기본 브랜치와 운영 PC는 변경하지 않았습니다.

1. 기존 자료와 설정을 백업한 뒤 각 ZIP을 별도 폴더로 풉니다. 스크립트와 하위 폴더를 함께 유지합니다.
2. 서버 PC에서 FLOW의 `01_CHECK.cmd`로 설치 상태와 지원 버전을 확인합니다. 통과하면 `02_APPLY.cmd`를 실행하고 `03_VERIFY.cmd`로 확인합니다.
3. 서버 확인 후 기존 직원 PC에는 SIGNAL의 `UPDATE_STAFF_FIX67.cmd`를 사용합니다. 새 직원 PC는 `INSTALL_STAFF_FIX67.cmd`를 사용합니다. `VERIFY_INSTALLED_STAFF.cmd`로 확인합니다.
4. 현장 PC 두 대에서 실제 호출·답신·스피커·채팅 알림을 점검하세요. 복구 시에는 각각의 이전 설치 백업을 보존한 상태로 해당 패키지의 `04_ROLLBACK.cmd` 또는 `ROLLBACK_STAFF_FIX67.cmd`를 사용합니다.

## Windows 실행 화면

검증용 Windows 환경의 WebView2에서 게임을 연 직후 351×706 픽셀로 촬영했습니다. 각 이미지를 누르면 원본 크기로 열립니다.

| 설치 유형 | 스도쿠 | 오목 |
|---|---|---|
| 서버 PC | [![서버 PC 스도쿠](screens/connected-server-mini-sudoku.png)](screens/connected-server-mini-sudoku.png) | [![서버 PC 오목](screens/connected-server-mini-gomoku.png)](screens/connected-server-mini-gomoku.png) |
| 직원 PC | [![직원 PC 스도쿠](screens/connected-staff-mini-sudoku.png)](screens/connected-staff-mini-sudoku.png) | [![직원 PC 오목](screens/connected-staff-mini-gomoku.png)](screens/connected-staff-mini-gomoku.png) |

## 확인한 내용

| 항목 | 실제로 실행한 검사 |
|---|---|
| Windows | 설치 유형별 실행, 간편업무에서 스도쿠 81칸과 키패드 9개, 오목 225점, 업무 복귀 후 창 위치·크기와 입력값 복원 |
| 업데이트 | v1.9.143~146, v1.9.148~149, v1.9.151~164에 해당하는 기준 버전 20개로 설치·업데이트·복구 확인. 별도로 구형 독립 실행 직원 앱의 이전도 검사 |
| 기존 업무 | 서버·웹 1,103개 통과, 54개 건너뜀, 실패 0개. 호출 수신 조건 80개, 답신 재연결, 빠른 호출, 양방향 채팅과 임시 입력값 유지 확인 |
| 업무 우선 | 환자 호출과 직원 메시지 수신, 가상 베드의 3초 타이머 만료 후 상단 종료 알림의 읽음 처리 확인. 게임 파일 로드 실패를 유도한 뒤 간편업무 입력 확인 |
| 게임 규칙 | 12개 자동 검사 통과. 오목 자유룰 5개 이상, 렌주 선공 삼삼·사사·장목 및 가짜 삼, 진행 중 테마 교체, AI 3단계, 미리보기와 무르기 |
| 직원 대전 | 별도 인증 세션 2개로 직접 초대와 6자리 코드, 거절·수락, 착수 순서 및 점유 칸·금수 거부, 비공개 양방향 대화, 복귀·기권·재대국·승리 확인. 제3자 및 열람 전용 계정 접근 제한 확인 |
| 스도쿠 | 5단계 × 100문제와 서울 날짜 기준 2026년 일일 문제 365개. 독립적인 정확 덮개 풀이로 **865개 모두 정답이 하나**임을 확인. 힌트를 따라 총 40,055칸을 채워 완료 확인 |
| 스도쿠 화면 | 고정 숫자 잠금, 터치·키보드·마우스, 오류 우선 안내, 3단계 힌트, 후보 정리, 지우기, 실행 취소, 일시정지, 일반·일일 문제 분리와 기록·배지 확인 |
| 화면 | 게임 2개와 테마 3개로 폭·테마 조합 42개를 검사. 340~420px의 세로 창과 넓은 창에서 게임판 비율과 가로 넘침 확인. 업무 화면은 일반 및 분할 각 10개 너비와 320px 경고 표시 확인 |
| 배포본 | 두 ZIP의 SHA-256, 압축 무결성, 내부 파일 목록, 승인 정보, 소스 커밋을 서로 대조. 서버 내장 직원 앱과 직원 ZIP이 일치하고 제출한 변경 파일 50개의 내용도 일치 |

## 파일 구성

v1.9.164의 [승인된 누적 패키지](https://github.com/jjh116593-commits/REFOUM-FLOW/tree/c563f51defec20b54265bc5230088fe132132f12/releases/v1.9.164)를 기준으로 [검증한 소스](https://github.com/jjh116593-commits/REFOUM-FLOW/tree/cf99cd258fbe83ba6d0fc5882cf6b8224dae1217/validation165)를 적용했습니다. 설치·검증용 파일을 제외한 변경 내역은 FLOW 49개와 Windows 창 소스 1개입니다. 저장소 최상위의 이전 개발 파일을 바로 실행하면 배포본과 다를 수 있습니다.

- [공통 미니게임](https://github.com/jjh116593-commits/REFOUM-FLOW/tree/cf99cd258fbe83ba6d0fc5882cf6b8224dae1217/validation165/changed/public/fix67/mini) 27개 파일에 두 게임의 규칙, 별도 연산 작업자, 계정별 설정, 테마, 일러스트·아이콘·글꼴 및 라이선스를 담았습니다.
- [서버](https://github.com/jjh116593-commits/REFOUM-FLOW/blob/cf99cd258fbe83ba6d0fc5882cf6b8224dae1217/validation165/changed/server/server.cjs)는 직원 인증과 `/api/staff/gomoku` 경로를 사용합니다. 서버와 UI가 같은 규칙으로 착수와 금수를 검사하고 서버가 대국 결과를 확정합니다.
- [간편업무](https://github.com/jjh116593-commits/REFOUM-FLOW/tree/cf99cd258fbe83ba6d0fc5882cf6b8224dae1217/validation165/changed/public/fix67)와 [통합앱](https://github.com/jjh116593-commits/REFOUM-FLOW/tree/cf99cd258fbe83ba6d0fc5882cf6b8224dae1217/validation165/changed/src)에 단일 게임 진입점과 업무 전환을 연결했습니다. 기존 상단 메뉴와 대기 행, 베드, 채팅, 교육 화면의 변경도 포함했습니다.
- [Windows 창](https://github.com/jjh116593-commits/REFOUM-FLOW/blob/cf99cd258fbe83ba6d0fc5882cf6b8224dae1217/validation165/StaffChatWindow.cs)은 게임 진입 전 크기와 위치를 기억하고 최소화·숨김을 게임에 알립니다. 두 패키지에서 같은 코드를 사용합니다.
- [준비 스크립트](https://github.com/jjh116593-commits/REFOUM-FLOW/blob/cf99cd258fbe83ba6d0fc5882cf6b8224dae1217/validation165/prepare.py)는 설치 파일과 무결성 목록, 호환 버전, 이전 버전 확인 정보를 함께 갱신합니다. [검증 워크플로](https://github.com/jjh116593-commits/REFOUM-FLOW/blob/cf99cd258fbe83ba6d0fc5882cf6b8224dae1217/.github/workflows/windows-minigames165.yml)는 승인된 ZIP 두 개와 체크섬을 같은 검증 브랜치에 등록합니다.

## 사용 시 알아둘 점

- 테마, 일반·일일 퍼즐, AI 대국, 최고 기록과 배지는 현재 기기의 브라우저 또는 앱 프로필에 직원별로 저장됩니다. 다른 PC와 자동 동기화되지 않으며 앱 데이터를 삭제하면 사라질 수 있습니다. 기존 오목 테마는 직원 ID에 연결된 설정만 가져옵니다.
- AI 대전은 사람이 선공입니다. 난이도는 AI의 수 선택 범위와 수읽기, 스도쿠는 제공 숫자 수로 구분합니다. 렌주 금수는 주요 패턴을 검사했습니다. 공인 대회의 전체 판정 규칙에 대한 인증은 받지 않았습니다.
- 직원 대전은 같은 로컬 서버에서 메시지 권한이 있는 계정으로 실행합니다. 초대는 2분 동안 유효합니다. 업무로 돌아가도 대국이 유지되며 서버를 재시작하거나 30분 동안 착수가 없으면 종료됩니다. 끝난 방은 10분 뒤 정리 대상이 됩니다.
- 대국 대화는 방마다 최근 80개까지 서버 메모리에 둡니다. 환자·진료·근태 기록에 게임 데이터를 쓰지 않습니다. 대국 채팅에는 환자 정보를 입력하지 마세요.
- 브라우저 대전은 같은 테스트 장비의 독립된 인증 세션 두 개로 검증했습니다. 실제 병원망의 두 PC, 실제 환자 자료, 현장 스피커의 체감 음량은 시험 대상에서 제외했습니다. Windows 가상 환경에서 WebView2 배율 100·125·150%로 기존 업무 화면도 확인했습니다.
