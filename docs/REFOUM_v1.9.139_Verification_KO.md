# RE:FOUM v1.9.139 검증 후보

메뉴 정리·베드 이동·격리 연습 진입·웹보기 수명주기 개선입니다.
실제 운영 PC 설치·수동 Windows 배율 검사는 미검증입니다.
최종 검사 결과와 소스 커밋은 별도 최종 보고서를 확인하세요.

서버는 FLOW_1.9.139의 01_CHECK.cmd로 기존 폴더를 선택하고 종료 후 02_APPLY.cmd, 재시작 뒤 03_VERIFY.cmd를 실행합니다. Windows 동시 적용 절차와 빌드 중단 보호를 유지합니다. 서버만 교체해서는 네이티브 수정이 적용되지 않습니다.
직원 PC는 VERIFY_WINDOWS_BUILD.cmd 후 UPDATE_STAFF_FIX67.cmd, 신규는 INSTALL_STAFF_FIX67.cmd를 사용합니다.
서버 04_ROLLBACK.cmd, 직원 ROLLBACK_STAFF_FIX67.cmd로 코드 백업을 복원합니다. 최근 업무 DB는 과거로 덮어쓰지 않습니다.
공간형 전면 개편은 포함하지 않습니다.
