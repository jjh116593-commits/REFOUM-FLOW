RE:FOUM SIGNAL v1.9.140 직원용 설치·업데이트

직원 설정 백업 중 WebView 캐시 경로 오류를 수정한 직원용 설치기입니다.
제품 버전 1.9.140 / 설치기 식별자 staff-settings-backup-20261202
기존 Windows 앱 소스와 실행파일 버전은 변경하지 않았습니다.

1. 리포움을 트레이 아이콘에서도 완전히 종료합니다.
2. ZIP을 C:\REFOUM 같은 짧은 위치에 새로 압축 해제합니다.
3. 기존 직원 PC: UPDATE_STAFF_FIX67.cmd 실행
   신규 직원 PC만: INSTALL_STAFF_FIX67.cmd 실행
4. 완료 후 VERIFY_INSTALLED_STAFF.cmd로 설치 버전·무결성을 확인합니다.
5. 기존 바로가기로 실행해 서버 주소·로그인·호출 설정을 확인합니다.

기존 사용자와 같은 Windows 계정으로 실행하세요.
내부 CMD 파일명은 기존 설치와의 호환성을 위해 유지합니다.
서버 PC에는 직원용 설치기를 실행하지 마세요. 이번 수정 때문에 서버를 재설치할 필요는 없습니다.
서버 버전과 직원용 실행파일 버전은 별도로 확인해야 합니다.

UserData와 REFOUM-Receiver의 설정·암호화 계정 파일은 원래 위치에 보존합니다.
별도 설정 백업은 안정적인 파일만 SHA-256으로 확인하며,
WebProfiles·ExternalWebProfiles는 삭제·초기화·이동하지 않고 백업 복사에서만 제외합니다.
계정 파일을 백업하지 못하면 앱 교체 전에 중단합니다.

기존 코드 백업: %LOCALAPPDATA%\REFOUM-Flow-Integrated\App.before-1.9.140
복원: 트레이까지 종료한 후 ROLLBACK_STAFF_FIX67.cmd 실행
기존 백업을 덮어쓰거나 UserData·캐시·확인 파일을 수동 삭제하지 마세요.

화면에 Fix34로 표시된 운영 PC의 원본 실행파일은 확보하지 못했습니다.
Fix34 설치 확인 정보·해시 검사 규칙은 유지하며, 알 수 없는 혼합 설치본은 허용하지 않습니다.
해당 PC의 실제 업데이트·로그인 확인은 설치 후 별도 검증이 필요합니다.
