RE:FOUM FLOW v1.9.144 누적 업데이트 안내

지원 기준: 1.9.143-startup-integrity-repair.
서버 엔진 1.9.142 + 복구된 Windows 앱 1.9.143 + release 1.9.142 설치 확인 정보 조합을 정확한 파일 해시로 확인합니다.
다른 혼합 설치본이나 임의로 수정한 실행 파일은 허용하지 않습니다.

서버 PC
1. 트레이를 포함하여 기존 앱과 서버를 정상 종료합니다.
2. 새 폴더에 서버 ZIP을 압축 해제합니다.
3. 01_CHECK.cmd를 실행하고 현재 서버 폴더를 선택합니다. 배포 승인, 전체 파일 무결성, 설치 기준, Windows 빌드와 호출창을 검사합니다.
4. 02_APPLY.cmd를 실행하고 같은 폴더를 선택합니다.
5. 기존 원클릭 바로가기로 서버와 통합앱을 실행합니다.
6. 03_VERIFY.cmd로 서버가 새 화면 파일을 제공하는지 검사합니다.
7. 직원 PC들을 아래 순서대로 업데이트합니다.

직원 PC
- 기존 설치 업데이트: UPDATE_STAFF_FIX67.cmd
- 신규 일반 직원 설치: INSTALL_STAFF_FIX67.cmd
- 안내데스크 신규 설치: INSTALL_RECEPTION_PC.cmd
- 직원 앱 확인: VERIFY_INSTALLED_STAFF.cmd.
- 직원용 롤백: ROLLBACK_STAFF_FIX67.cmd
- 서버 PC에서 직원용 설치기를 실행하지 마세요.

실행 파일은 REFOUM-Flow-Unified.exe이며 기존 개인 설정과 WebView 프로필을 유지합니다.

백업 및 복구
- 서버 코드 및 데이터 보존 스냅샷: 서버 폴더의 REFOUM_FLOW_1.9.144_BACKUP.
- 통합앱 원본: %LOCALAPPDATA%\REFOUM-Flow-Integrated\Native.before-1.9.144.
- 직원 앱 원본: %LOCALAPPDATA%\REFOUM-Flow-Integrated\App.before-1.9.144.
- 정상 롤백 후 다시 적용하면 이전 백업을 -restored- 이름으로 보존합니다.
- 서버/통합앱 복귀: 정상 종료 후 04_ROLLBACK.cmd.
- 서버 코드 롤백은 업데이트 이후 추가된 업무 기록을 이전 시점으로 덮어쓰지 않습니다.
- 설치 중단 후에는 04_ROLLBACK.cmd로 원본 파일 일치 여부를 검사하여 복구한 다음 다시 적용합니다.
- 05_DIAGNOSE.cmd는 민감한 환자 자료와 계정을 수집하지 않고 코드 해시와 설치 확인 상태를 기록합니다.

검증과 배포 상태
배포용 ZIP은 동일 소스 커밋과 파일 목록에 연결된 RELEASE_APPROVAL.json을 포함하며, Windows 필수 검사와 최종 ZIP 설치 검사를 통과한 파일만 배포합니다.
별도 승인 파일 작성이나 코드 수정은 필요하지 않습니다. 승인 정보가 없거나 패키지 내용과 다르면 사전 검사와 적용이 모두 중단됩니다.
후보 ZIP을 임의로 승인하거나 다른 빌드의 검증 결과를 재사용하면 안 됩니다.
정확한 소스 커밋, 실행 로그, 실제 화면, 최종 SHA-256은 동봉 검증 자료 및 같은 커밋의 GitHub Actions 결과를 확인하세요.
