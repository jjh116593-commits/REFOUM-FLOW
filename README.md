# RE:FOUM FLOW v1.9.134 검증 후보

치료명·타이머·상태·더보기를 한 줄에 고정하고, 치료별 더보기의 버튼 표시 설정에서 부위·시간·일시정지·치료 상세를 상태 버튼 옆에 직접 배치할 수 있습니다. 기록은 더보기에 고정합니다. 폭이 좁으면 표시 열 수와 보조 버튼만 조절하고 저장된 사용자 설정은 보존합니다.

v1.9.133/R10_UIFix1의 서버·웹·통합앱·직원용 소스와 누적 설치·복원 도구를 포함합니다. 운영 기본 화면과 실제 베드 배치·환자 연결·업무 저장 로직은 유지합니다.

빌드: python3 scripts/materialize-build-assets.py 후 node scripts/build.cjs. 패키징: scripts/package-v1.9.134.py의 --commit과 --output을 사용합니다. 기존 생성 HTML은 보존하므로 실행 전 재빌드해야 합니다.

실제 Windows UI·배율·운영 PC 설치·운영 배포는 미검증입니다. docs/REFOUM_v1.9.134_Verification_KO.md를 확인하세요. 기본 브랜치 병합·운영 배포·공개 Release는 수행하지 않습니다.
