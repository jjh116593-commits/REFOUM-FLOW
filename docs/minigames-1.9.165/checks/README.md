# v1.9.165 검사를 다시 실행하는 방법

이 폴더에는 합성 데이터용 브라우저 시나리오와 독립 스도쿠 해 검증기가 있습니다. 실행 결과는 [검사 로그](test-summary.txt)에 정리했습니다. Windows 설치·업데이트·롤백은 [별도 워크플로](../../../.github/workflows/windows-minigames165.yml)에서 검사합니다.

## Linux와 Chromium

Git 이력을 포함한 이 브랜치, Node.js 24, npm, Python 3.11 이상, 한글 글꼴과 Playwright Chromium을 사용합니다. 저장소 최상위에서 실행합니다. 마지막 인자는 새로 만들 결과 폴더입니다.

```sh
python3 -m venv .venv-check
.venv-check/bin/python -m pip install playwright==1.62.0
.venv-check/bin/python -m playwright install --with-deps chromium
.venv-check/bin/python docs/minigames-1.9.165/checks/replay.py . output-165
```

시스템 Chromium을 쓰려면 `REFOUM_CHROME` 환경 변수로 실행 경로를 지정합니다. 설치된 병원 서버에 연결할 필요가 없습니다.

1. `replay.py`는 기본 런타임을 임시 폴더에 풀고 SHA-256이 일치하는 v1.9.164 패키지를 적용합니다. 이어서 v1.9.165 변경 파일 49개의 변경 전후 해시를 대조합니다.
2. `preview.cjs`는 `127.0.0.1`에서 무작위 포트와 일회용 암호로 테스트 서버를 시작합니다. 매 시나리오에 새 임시 데이터와 브라우저 세션을 사용합니다. 샘플 계정과 가상의 대기·베드 정보만 씁니다.
3. `games.py`에서 오목, 스도쿠, 두 직원 대전과 대국 채팅, 업무 전환, 치료 종료, 계정 분리를 검사합니다. 게임 모듈 요청을 한 번 차단해서 업무 입력이 정상인지 검사하므로 의도한 `ERR_FAILED` 한 건이 출력될 수 있습니다.
4. `workflow.py`에서 상단 메뉴, 버튼 표시 설정, 대기 메모, 세로 2열 기본값, 호출 입력, 점심 추첨, 좁은 화면 경고를 검사합니다.
5. `games/`와 `work/`에는 테스트 중 생성된 화면이 저장됩니다. 무작위 퍼즐과 경과 시간에 따라 이미지 속 숫자가 달라집니다.

## 규칙만 검사하기

```sh
node --test validation165/mini.test.cjs
node docs/minigames-1.9.165/checks/verify-sudoku.cjs validation165/changed/public/fix67/mini/rules.js
```

독립 검증기는 각 칸의 값을 324개 제약에 대한 정확 덮개 문제로 바꿔 두 번째 해가 있는지 탐색합니다. 게임 엔진 내부의 비트마스크 풀이와 분리해 정답 수 및 실제 정답을 대조합니다. 5개 난이도의 100개씩과 서울 기준 2026년의 365개 일일 문제를 검사한 뒤 매 단계 힌트로 끝까지 풉니다.
