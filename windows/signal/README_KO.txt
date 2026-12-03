RE:FOUM SIGNAL v1.9.145 직원 PC 안내

서버 PC를 v1.9.145로 업데이트한 다음 직원 PC에서 실행합니다.
서버 PC에서는 이 직원용 설치기를 실행하지 마세요.

기존 직원 앱: UPDATE_STAFF_FIX67.cmd
신규 일반 직원: INSTALL_STAFF_FIX67.cmd
신규 안내데스크: INSTALL_RECEPTION_PC.cmd
설치 후 검사: VERIFY_INSTALLED_STAFF.cmd
직원 앱 롤백: ROLLBACK_STAFF_FIX67.cmd

1. 트레이를 포함하여 기존 직원 앱을 정상 종료합니다.
2. 새 폴더에 직원용 ZIP을 압축 해제합니다.
3. 기존 PC는 UPDATE_STAFF_FIX67.cmd를 실행합니다.
4. VERIFY_INSTALLED_STAFF.cmd로 확인하고 기존 바로가기로 실행합니다.

실제 앱 이름: REFOUM-Flow-Unified.exe.
기존 개인 설정과 WebView 프로필을 보존합니다.
원본 앱 백업: %LOCALAPPDATA%\REFOUM-Flow-Integrated\App.before-1.9.145.
정상 종료 후 ROLLBACK_STAFF_FIX67.cmd로 복원합니다.
정상 롤백 후 재적용하면 이전 백업을 -restored- 이름으로 보존합니다.

직접 지원: 1.9.143-startup-integrity-repair.
서버 엔진 1.9.142 + Windows 복구 앱 1.9.143 + release 1.9.142 확인 정보의 배포 이력을 파일 해시로 검사합니다.
알 수 없는 혼합 파일, 손상된 백업, 승인/무결성 불일치는 중단합니다.

운영 배포본에는 동일 커밋과 Windows 실제 검사 결과에 연결된 RELEASE_APPROVAL.json이 포함됩니다.
사용자가 내부 승인 파일을 만들거나 검사 코드를 수정할 필요가 없습니다.
최종 ZIP을 승인 후 다시 설치·롤백·재적용한 결과와 실제 화면, SHA-256은 동봉 검증 보고서와 같은 커밋의 Actions 결과를 확인하세요.
