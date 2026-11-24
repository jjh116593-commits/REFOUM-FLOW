# RE:FOUM FLOW v1.9.133 개발 후보

기존 운영 화면을 유지하며 치료 기록을 더보기로 통합하고 베드 조작 문구를 간소화합니다. 직전 R10_UIFix1의 치료 자동 배치와 Windows 웹 보기 소스를 포함합니다.

아직 운영 배포본이 아닙니다. 실제 Windows 실행·설치·배율 검증과 보고서의 미검증 항목을 확인해야 합니다.

- 서버/웹: 기존 인증·암호화·호출·자동 대기등록·배정·예약·기록 저장 사용.
- Windows: windows/signal의 공통 소스와 설치 도구 사용. 설치 경로·인증·개인 설정을 초기화하지 않음.
- 빌드: python3 scripts/materialize-build-assets.py 실행 후 node scripts/build.cjs. 기존 테스트는 삭제하지 않으며 과거 테스트 실패는 별도로 기록.
- 검토: update/v1.9.133 브랜치와 PR에서 확인. 기본 브랜치 병합·운영 배포·공개 Release는 별도.

이전 설치/운영 안내는 docs/DEPLOYMENT_KO.md 및 기존 문서의 버전과 범위를 구분해서 참조하세요.
