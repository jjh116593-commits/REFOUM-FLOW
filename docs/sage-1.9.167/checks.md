# 변경 내용과 검증 범위

[설치 안내](README.md) · [실행 화면](screens.md) · [파일별 SHA-256](checks/changed-files.json)

## 변경 파일

기준은 v1.9.166으로 승인된 FLOW와 SIGNAL 누적 ZIP입니다. [배포 소스](https://github.com/jjh116593-commits/REFOUM-FLOW/tree/041137d24857b9e5ea8a2676ff81831892dd696d/validation167)에서 기존 배포 파일과의 차이를 관리합니다.

| 경로 | 내용 |
|---|---|
| `public/sage/theme.js`, `theme.css` | 계정별 색상과 투명도, 선택 취소와 복원, 타이머 크기, 소형 창과 고대비 설정 대응 |
| `public/sage/workspace.js` | 권한이 있는 기존 메뉴와 연결된 바로가기, 즐겨찾기, 호출바 이동·축소·확대 |
| `public/sage/pretendard.woff2`, `LICENSE.txt`, `rf.svg`, `satin.png` | 로컬 글꼴과 라이선스, 로고와 배경 |
| `src/template.html`, `src/bed-board-ui.js` | 베드 요약, 2열 표준 보기, 남은 시간과 치료 조작, 빈 베드 축소 |
| `src/work-nav.js`, `src/interaction-r9.js` | 치료 선택과 프리셋, 호출바 위치, 간편업무의 베드 작업 연결 |
| `src/app.js`, `src/ux-v12.js`, `src/nav-refresh.js` | 최초 화면 비율, 대기·기기 공간, 화면 설정 연결 |
| `public/fix67/index.html`, `public/fix67/quick.js` | SIGNAL과 웹 사이드바의 베드 상세, 타이머, 접기, 창 크기 요청 |
| `public/ui-polish.css`, `server/server.cjs` | 버전 표기와 같은 서버에서 제공하는 로컬 정적 리소스 경로 |
| `package.json`, `package-lock.json`, `release.json`, `scripts/release-check.cjs` | 버전과 릴리스 확인 기준 |
| `public/index.html`, `public/training.html`, `public/training-board.html` | 새 소스에서 다시 빌드한 업무·교육 화면 |
| `WindowsApp/src/UnifiedWindow.cs` | 현재 문서와 출처가 일치할 때만 유효한 제목줄 색상 수신. Windows 고대비 모드 유지 |

위 목록은 기능과 버전 변경이 들어간 FLOW 파일 25개와 Windows 소스 1개입니다. 설치 패키지 안에서는 버전 표기, 호환 버전 목록, 파일별 해시, 시작 프로그램 및 승인 정보도 업데이트됩니다. 서버의 임상 명령 처리, 환자 데이터 형식, 미니게임 규칙에는 변화가 없습니다.

## 검증

- [Windows 실행과 검사 로그](https://github.com/jjh116593-commits/REFOUM-FLOW/actions/runs/49950927237)
- 합성 데이터로 로컬 실행한 서버·웹 회귀 검사 1,157건 중 1,103건 통과, 실패 0건, 건너뜀 54건입니다. 이 숫자에는 별도 Windows 작업이 포함되지 않습니다.
- 오목·스도쿠 등 공통 검사 12건과 여행 검사 6건을 실행했습니다. SIGNAL의 간편업무·직원채팅·미니게임 전환과 여행 화면은 100%, 125%, 150%, 200%에서 확인했습니다.
- 기존 메뉴는 390px, 1,500px에서 기존 유리 효과 옵션을 켜고 끄며 총 32건 검사했습니다. 호출 방향, 동명이인 선택, 응답 누락 후 복구, 수신자별 중복 방지, 채팅·호출 초안 유지도 확인했습니다.
- 세이지 외 네 가지 테마와 직접 지정 색상, 취소 및 복원, 사용자 전환, 간편업무 색상 연동과 별도 지정, 호출바 크기 변경을 확인했습니다. 340~1,585px에서 일반 타이머 숫자는 원 지름의 약 57%를 차지했습니다.
- 간편업무에서 치료 추가·자리 비움·퇴실 화면을 열고 취소한 전후에 서버 기록의 리비전이 같았습니다. 일시정지와 재개에서는 각각 한 번씩 바뀌었습니다.
- 폭 414px의 간편업무에서 상세를 접었을 때 콘텐츠가 요청하는 높이가 약 838px에서 550px로 줄었습니다. 이 값은 브라우저의 CSS 단위입니다. 실제 창은 모니터의 작업 영역과 수동 크기 설정을 따릅니다.
- 이 확인에는 Linux, Node.js 24.22.3, Python 3.12, Playwright 1.62.0, Chromium 156을 사용했습니다. 배포용 Windows 검사는 별도 GitHub Actions 환경에서 실행했습니다.

승인된 ZIP을 다시 푼 뒤 Windows 설치·실행·복구 검사에서 27건 통과, 실패 0건, 건너뜀 2건을 기록했습니다. 건너뛴 2건은 설치를 의도적으로 중단하는 복구 시험입니다. 승인 전 후보 검사에서 실행했고 최종 ZIP 단계에서는 반복하지 않았습니다. v1.9.166에서 직접 업데이트하고 실행한 뒤 이전 설치로 복구하는 시험도 통과했습니다.

Windows 빌드와 설치·복구 검증 후 두 ZIP을 내려받아 내부 파일 목록, 소스 커밋, 승인 정보와 SHA-256을 다시 대조했습니다. 승인 항목 25개를 모두 통과했고 공개 주소에서 받은 ZIP의 해시도 일치했습니다. 통합앱에 포함된 직원 프로그램과 별도 직원용 패키지의 파일 목록과 해시가 일치합니다. [패키지 대조 결과](checks/verified.txt)

### 설치 파일 자체 확인

[검증 스크립트](checks/verify-packages.py)는 같은 폴더에 둔 [변경 파일 목록](checks/changed-files.json)을 사용합니다. 아래 예시에서 마지막 인수 두 개는 소스 커밋과 검증 실행 번호입니다. 두 ZIP과 `SHA256SUMS.txt`를 다운로드한 폴더를 첫 인수로 지정합니다.

```sh
python verify-packages.py ./downloads 041137d24857b9e5ea8a2676ff81831892dd696d 49950927237
```

실제 병원의 스피커 소리, 의료진별 모니터·프린터·바코드 장치, 사설망 연결과 현재 설치본의 변형 여부는 현장 확인 대상입니다. 설치 전 원본을 별도로 보관하세요.
