# RE:FOUM FLOW v1.9.167 세이지

[실행 화면 모음](screens.md) · [변경 파일과 검증 결과](checks.md) · [Windows 검사](https://github.com/jjh116593-commits/REFOUM-FLOW/actions/runs/49950927237)

[![통합앱과 웹의 세이지 화면](screens/flow.png)](screens/flow.png)

## 누적 패치 다운로드

| 적용 순서 | 대상 | 파일 |
|---|---|---|
| 1 | 서버 PC | [FLOW v1.9.167 누적 업데이트 ZIP](https://raw.githubusercontent.com/jjh116593-commits/REFOUM-FLOW/4a97dd6ab03657e043a0900b111c3992f650e504/releases/v1.9.167/REFOUM_FLOW_v1.9.167_Update.zip) |
| 2 | 직원 PC | [SIGNAL v1.9.167 설치·누적 업데이트 ZIP](https://raw.githubusercontent.com/jjh116593-commits/REFOUM-FLOW/4a97dd6ab03657e043a0900b111c3992f650e504/releases/v1.9.167/REFOUM_SIGNAL_v1.9.167_Install_Update.zip) |

[SHA-256 원문](https://raw.githubusercontent.com/jjh116593-commits/REFOUM-FLOW/4a97dd6ab03657e043a0900b111c3992f650e504/releases/v1.9.167/SHA256SUMS.txt) · [게시 커밋](https://github.com/jjh116593-commits/REFOUM-FLOW/commit/4a97dd6ab03657e043a0900b111c3992f650e504)

```text
c74922a2c8ae39c98aa732e021277d6198374b44b1b95aea2deae7756a1cae19  REFOUM_FLOW_v1.9.167_Update.zip
1673b2f48779d5ed54d8f1786e43fe3fe9e7f8398e6aefafee289e0faac332eb  REFOUM_SIGNAL_v1.9.167_Install_Update.zip
```

## 설치와 확인

1. **백업** — 서버 데이터와 계정 키, 기존 앱과 설정을 별도로 백업합니다. 직원 여행을 이어 하려면 `staff-travel-v1.enc`도 포함하세요. 대기 등록이나 치료 기록 수정 등 진행 중인 업무를 마치고 정비 시간에 업데이트합니다.
2. **파일 확인** — 두 파일의 SHA-256을 위 값과 비교한 뒤 각각 다른 폴더에 압축을 풉니다. 압축 안의 폴더 구조와 승인 파일을 유지하세요.
3. **서버 PC** — FLOW 폴더에서 `01_CHECK.cmd`를 실행합니다. 호환성 검사 통과 후 `02_APPLY.cmd`로 적용하고 `03_VERIFY.cmd`로 결과를 확인합니다. 사전 검사 실패 시 적용을 중단하고 현재 버전과 검사 메시지를 확인하세요.
4. **직원 PC** — 설치되어 있는 통합 직원 앱에는 SIGNAL 폴더의 `UPDATE_STAFF_FIX67.cmd`를 실행합니다. 새 설치에는 `INSTALL_STAFF_FIX67.cmd`를 사용합니다. 설치 후 `VERIFY_INSTALLED_STAFF.cmd`로 확인합니다.
5. **웹과 통합앱** — 통합앱을 다시 열고 웹을 새로고침합니다. 서버 연결 상세에서 화면과 서버 버전이 모두 v1.9.167인지 확인합니다. 실제 PC 두 대 이상에서 호출, 답신, 치료 종료 알림, 스피커 소리, 직원채팅을 확인한 뒤 업무를 재개하세요.

PowerShell에서 두 해시를 확인할 수 있습니다.

```powershell
Get-FileHash -Algorithm SHA256 -LiteralPath .\REFOUM_FLOW_v1.9.167_Update.zip
Get-FileHash -Algorithm SHA256 -LiteralPath .\REFOUM_SIGNAL_v1.9.167_Install_Update.zip
```

복구가 필요하면 백업과 검사 기록을 보존하고 기존 설치를 업데이트한 직원 PC에서는 `ROLLBACK_STAFF_FIX67.cmd`, 서버 PC에서는 `04_ROLLBACK.cmd`를 사용합니다. 다시 버전과 통신을 확인합니다.

## 달라진 위치

| 기능 | 여는 위치 |
|---|---|
| 기본 세이지·포레스트 그린·오션 블루·모카·그라파이트·직접 지정 | 상단 화면 설정 또는 운영·설정의 화면 설정 → 색상 및 유리 효과 |
| 간편업무 색상을 별도로 적용 | 같은 화면에서 ‘간편업무에 같은 색상 적용’ 해제 후 선택 |
| 2열 표준 베드 | 실시간 베드 현황 → 표준형 → 베드 화면 설정. 이전에 지정한 보기 방식은 유지합니다. |
| 베드 현황과 치료별 요약 | 상단 번호를 눌러 베드로 이동. 치료 요약 버튼으로 상세 요약 열기 |
| 대기와 배정 | 넓은 화면의 왼쪽 입실 대기 → 배정. 메뉴를 접으면 기존 업무 영역으로 돌아갑니다. |
| 치료 선택 | 베드의 치료 추가 → 첫 글자와 치료명으로 여러 개 선택. 더보기에서 개별 치료와 베드 관리 |
| 즐겨찾기 | 왼쪽 즐겨찾기 → 편집. 권한에 따라 최대 6개를 선택합니다. |
| 호출바 크기·위치·확대 | PC 하단 호출바 손잡이, 또는 운영·설정 → 화면 설정 → 호출바 설정. 벨 버튼은 접기와 펼치기 |
| 간편업무 | SIGNAL 상단 간편업무 → 환자 호출 또는 베드 현황. 직원채팅과 미니게임은 옆 탭에서 여세요. |

색과 즐겨찾기는 같은 기기의 계정별 앱 프로필에 저장됩니다. 같은 PC에서도 브라우저와 Windows 앱의 저장 공간이 다르면 각각 설정해야 합니다.
