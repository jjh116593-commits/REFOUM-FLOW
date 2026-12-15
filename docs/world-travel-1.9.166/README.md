# REFOUM-FLOW v1.9.166

[실행 화면과 전후 비교](screens.md) · [변경 파일과 이유](changes.md) · [검증 결과와 미실시 항목](verification.md) · [12만 판의 모의실험](balance.md) · [검사 재현](checks/README.md)

간편업무, 직원채팅, 미니게임이 같은 단계의 메뉴로 바뀌었습니다. 통합앱과 웹에서는 왼쪽 도구를 눌러 오른쪽 사이드바에 열고, SIGNAL에서는 제목 아래의 탭을 누릅니다. **두근두근 세계여행**은 AI를 포함해 2~4명이 함께할 수 있습니다. 기존 오목과 스도쿠도 같은 목록에 있습니다.

| SIGNAL의 미니게임 | 직원 4명의 우주 탐험 | 바닷속 탐험 결과 |
|---|---|---|
| [![게임 선택](screens/games.png)](screens/games.png) | [![함께 일시정지](screens/pause0.png)](screens/pause0.png) | [![세계여행 점수](screens/travel-score.png)](screens/travel-score.png) |

## Windows 누적 패치

[검증 이력](https://github.com/jjh116593-commits/REFOUM-FLOW/actions/runs/49518235521) · [승인 ZIP 게시 커밋](https://github.com/jjh116593-commits/REFOUM-FLOW/commit/3b3a1f6efbdac74212243c7663f184fa34ed27ea) · [검증값 파일](../../releases/v1.9.166/SHA256SUMS.txt) · [두 ZIP의 내부 파일 대조](checks/package-results.txt)

| 설치 순서 | 파일 | SHA-256 |
|---|---|---|
| 1. 서버 PC | [FLOW v1.9.166 누적 업데이트](https://raw.githubusercontent.com/jjh116593-commits/REFOUM-FLOW/3b3a1f6efbdac74212243c7663f184fa34ed27ea/releases/v1.9.166/REFOUM_FLOW_v1.9.166_Update.zip) | `fd6d662f706233179acfbbd17ad472535e71a3de27f4fd11e2f00b57ce4a4d42` |
| 2. 직원 PC | [SIGNAL v1.9.166 설치·누적 업데이트](https://raw.githubusercontent.com/jjh116593-commits/REFOUM-FLOW/3b3a1f6efbdac74212243c7663f184fa34ed27ea/releases/v1.9.166/REFOUM_SIGNAL_v1.9.166_Install_Update.zip) | `325a9cd26238d225152dae9ecbbf9ae92ad669991efb54421dfb70db5552f2ab` |

두 ZIP과 보고서는 검증 브랜치에 올렸습니다. 기본 브랜치와 병원 운영 PC는 변경하지 않았습니다.

1. 실사용 전 기존 앱, 설정, 서버 데이터와 계정 키를 함께 백업하세요. 저장한 여행을 유지하려면 서버 데이터 경로의 `staff-travel-v1.enc`를 동일한 계정 키와 함께 보존해야 합니다.
2. 내려받은 ZIP의 SHA-256을 확인하고 각각 다른 폴더에 압축을 풉니다. 내부 구조와 승인 파일을 유지합니다.
3. **서버 PC**에서 `01_CHECK.cmd`로 설치 상태와 버전 호환성을 먼저 검사합니다. 통과하면 `02_APPLY.cmd`로 적용하고 `03_VERIFY.cmd`로 확인합니다.
4. **직원 PC**는 기존 통합 직원 앱이면 `UPDATE_STAFF_FIX67.cmd`, 새 설치라면 `INSTALL_STAFF_FIX67.cmd`를 실행합니다. `VERIFY_INSTALLED_STAFF.cmd`로 확인합니다. 이미 열려 있던 웹 페이지는 새로고침합니다.
5. 운영 전 두 PC에서 실제 호출, 답신, 치료 종료, 알림 소리와 채팅을 점검합니다. 복구 시에는 교체 전 백업을 유지한 채 직원용 `ROLLBACK_STAFF_FIX67.cmd`와 서버용 `04_ROLLBACK.cmd`로 해당 설치를 복구합니다. 구버전에서는 새 여행 기록을 열 수 없습니다.

Windows PowerShell에서 다운로드한 두 ZIP의 해시를 확인할 수 있습니다.

```powershell
Get-FileHash -Algorithm SHA256 -LiteralPath .\REFOUM_FLOW_v1.9.166_Update.zip
Get-FileHash -Algorithm SHA256 -LiteralPath .\REFOUM_SIGNAL_v1.9.166_Install_Update.zip
```

## 처음 사용하는 분께

- **상단 도구**는 SIGNAL의 설정 또는 더보기에서 ‘상단 메뉴 편집’을 엽니다. 고정·더보기·숨김과 순서를 개인별로 적용합니다. 기본은 추가 고정 0개입니다. 창을 좁히면 넘친 항목은 잠시 더보기로 이동합니다.
- **함께 보기**는 간편업무와 직원채팅을 차례로 열면 됩니다. 게임에서 돌아오면 분할과 작성 중이던 문구를 복원합니다. ‘입력’은 하단 호출바에 내용을 옮깁니다. ‘호출’은 발신 동작입니다.
- **여행 시작**은 미니게임에서 두근두근 세계여행을 선택한 뒤 여행지, 모드, 인원과 AI 수를 정합니다. 방장이 온라인 동료를 초대하거나 6자리 코드를 공유하고 전원이 준비하면 시작합니다.
- **잠시 자리 비우기**는 간편업무 탭이나 ‘업무로’를 누르면 됩니다. 혼자 AI와 하는 여행은 자동 정지합니다. 직원이 둘 이상이면 다른 사람의 판은 계속되며 제한 시간에 선택을 하지 않으면 구매·건설·여행권을 건너뛰고 필수 통행료를 냅니다.
- **함께 멈추기**는 정지 버튼으로 요청합니다. 참여 직원 전원이 동의한 뒤 ‘저장하고 나가기’를 선택합니다. 같은 서버에서 본인 계정으로 ‘이어하기’를 열고 전원이 준비하면 3초 뒤 이어집니다. 기권과 AI 위임은 별도의 선택입니다.
- **개인 테마**는 게임 제목 옆 화살표나 목록의 ‘테마 설정’에서 고릅니다. 포근한 테마가 기본입니다. 도시락·별밤으로 바꿔도 같은 방의 다른 직원에게는 영향을 주지 않습니다. 게임 소리는 기본 음소거입니다.

## Windows 실행 화면

다음 이미지는 테스트용 Windows WebView2에서 실제로 연 화면입니다. 각 셀을 누르면 원본을 열 수 있습니다.

| 환경 | 스도쿠 | 오목 | 세계여행 |
|---|---|---|---|
| 서버용 통합창 | [![서버용 통합창 스도쿠](screens/connected-server-sudoku.png)](screens/connected-server-sudoku.png) | [![서버용 통합창 오목](screens/connected-server-gomoku.png)](screens/connected-server-gomoku.png) | [![서버용 통합창 여행](screens/connected-server-travel.png)](screens/connected-server-travel.png) |
| 직원용 SIGNAL | [![직원용 SIGNAL 스도쿠](screens/connected-staff-sudoku.png)](screens/connected-staff-sudoku.png) | [![직원용 SIGNAL 오목](screens/connected-staff-gomoku.png)](screens/connected-staff-gomoku.png) | [![직원용 SIGNAL 여행](screens/connected-staff-travel.png)](screens/connected-staff-travel.png) |

[작은 창과 넓은 화면, 여섯 여행지, 메모와 업무 알림을 더 보려면 화면 비교 문서를 여세요.](screens.md)
