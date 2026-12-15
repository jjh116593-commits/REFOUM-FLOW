# v1.9.166 검사를 재현하는 방법

[검증 보고서](../verification.md) · [재실행 결과에서 추린 통과 항목](results.txt) · [개별 파일의 변경 전후 SHA-256](changed-files.json)

## 새 작업 폴더에서 브라우저와 규칙 검사

전체 Git 이력을 받은 검증 브랜치에서 Node.js 24, npm, Python 3.12와 한글 글꼴을 사용합니다. 저장소 최상위 경로에서 다음 명령을 실행합니다. 결과 폴더는 새 이름을 사용합니다.

```sh
python3 -m venv .venv-check
.venv-check/bin/python -m pip install playwright==1.62.0
.venv-check/bin/python -m playwright install --with-deps chromium
.venv-check/bin/python docs/world-travel-1.9.166/checks/replay.py . output-166
```

시스템 Chromium으로 검증한 환경에서는 `REFOUM_CHROME`에 실행 파일의 경로를 지정했습니다.

1. `replay.py`는 임시 폴더에 보존된 런타임 이력을 복원합니다. 공식 v1.9.165 FLOW ZIP과 새 파일의 해시를 확인하고 변경한 29개 파일을 덮어씁니다. 검사 후 다시 대조합니다. 기존 환자 DB나 실제 서버로 연결하지 않습니다.
2. `preview.cjs`는 임의 포트의 루프백 서버에서 일회용 암호와 가상 계정을 만듭니다. `ui.py`는 저장, 게임 전환, 업무 알림, 직원 대전, 실패 처리 등을 검사합니다. 일부러 모듈을 차단하는 경우와 설정 서버가 일시 오류를 반환하도록 한 경우에는 브라우저 콘솔에 오류가 나타납니다. 원래 업무 화면과 다시 시도가 유지되는지 검사합니다.
3. `test-restart.py`와 `resume-test.cjs`는 별도 임시 경로로 직원 두 명만 참여한 여행 방을 만들고 구매 전에 정지합니다. 양쪽 브라우저와 Node 서버 프로세스를 종료하고, 암호화 자료를 같은 키로 여는 새 서버와 빈 브라우저 프로필에서 재개합니다. 주사위, 구매 조건과 남은 시간은 실행마다 달라집니다. 한 실행에서 저장 전후 값이 같은지 검사합니다. [첫 실행 결과](restart-results.txt)와 [독립 재실행 결과](results.txt)를 남겼습니다.
4. `workflow.py`는 대기 행, 상단 메뉴 고정, 2열 베드, 호출창과 하단 메뉴 충돌, 점심 도구를 검사합니다. `verify-sudoku.cjs`는 별도의 정확 덮개 알고리즘으로 스도쿠 정답 수를 검증합니다.
5. `checkpoints.cjs`는 게임 규칙을 그대로 사용하고 시계와 난수만 제어합니다. 엽서 7종, 여행권, 마지막 정산, 시간 경계, 재대결, 코스 보너스와 무료 건설을 검사합니다. `simulate.cjs`로 작성한 `simulation.json`은 [배포한 결과](../simulation.json)와 비교할 수 있습니다.
6. `test-access.py`는 [별도 명암비 검사](contrast-results.txt)입니다. `preview.cjs`와 함께 합성 테스트 런타임의 하위 폴더에 두고 `python3 test-access.py 새결과경로`로 실행합니다. 불투명한 단색 배경을 특정한 항목만 계산합니다. 0건은 해당 화면에서 이 알고리즘으로 분리할 수 있는 표본이 없다는 의미입니다.

## 패키지와 Windows 검증

저장소의 `validation166/prepare.py`가 기존 패키지를 검증하고 갱신합니다. `validation166/gen_ci.py`로 이전 버전의 설치·복구 시나리오와 새 검사를 연결합니다. 이 작업은 임시 파일과 검사용 사본을 수정하므로 전용 체크아웃에서 실행합니다. 설치 승인과 배포는 [Windows 워크플로](../../../.github/workflows/windows-travel166.yml)에서 진행합니다. 위 로컬 브라우저 검사는 설치 승인을 만들지 않습니다.


별도의 `test-finale.py`는 같은 임시 환경에서 두 사람의 12라운드를 끝내고 재대결을 수락합니다. [실행 결과](finish-results.txt)의 시간은 자동 클릭 속도에 따라 달라집니다. `test-restart.py`에 `REFOUM_LONG_REST=1` 환경 변수를 지정하면 두 사용자의 창을 닫고 서버가 실행 중인 상태로 31분간 기다린 뒤 프로세스를 종료하고 복구 검사를 계속합니다. 일반 실행은 대기 시간을 생략합니다.

## 내려받은 설치 ZIP 검사

`verify-packages.py`는 압축을 풀지 않고 두 파일과 내부 목록 전체를 검사합니다. 아래 마지막 두 값은 [검증 보고서](../verification.md)의 패치 원본 커밋 전체 해시와 Actions 실행 번호입니다.

```sh
python3 docs/world-travel-1.9.166/checks/verify-packages.py releases/v1.9.166 2ae96c1dfeea4328576b7114baf32754f882d244 49518235521
```
