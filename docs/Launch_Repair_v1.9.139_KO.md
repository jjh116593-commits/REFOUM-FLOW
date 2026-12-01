# v1.9.139 실행 무결성 오류 분석 및 복구

원본 전달 ZIP SHA-256: 8ff4d7f718d8cf338adfc3ac6db2dcbc13a58cc85f75bd72970dfabead27b6cb

## 확인된 원인

사용자 화면의 package-lock.json 오류를 원본 패키지로 재현했습니다.
이름이나 경로 길이가 원인이 아니라 최종 배포 파일과 실행기의 고정 검사값이 불일치한 패키지 제작 오류입니다.
첫 검사에서 package-lock.json이 걸렸으며 이것만 수정하면 뒤의 파일에서도 실패합니다.
패키지 파일 자체의 무결성 검사는 통과해도 원클릭 실행기의 별도 검사까지 통과한다는 뜻은 아니었습니다.

원본 실행기의 우선 검사 목록에서 배포 파일과 다른 16개:
package-lock.json, package.json, public/index.html, public/training-board.html,
public/training.html, release.json, scripts/release-check.cjs, server/server.cjs,
src/app.js, src/features.js, src/interaction-model-r9.js, src/interaction-r9.css,
src/interaction-r9.js, src/template.html, src/work-nav.js, tests/menu-v132.test.cjs.

## 수정

최종 배포 manifest의 85개 파일 해시로 v1.9.139 전용 실행 검사를 생성했습니다.
서버용 및 통합앱용 실행기에 동일한 검사 기준을 적용했습니다.
과거 버전의 검사 경로는 유지하며 알 수 없는 버전을 허용하지 않습니다.
배포본에 없는 개발용 테스트만 선택 사항이며, 존재하는 테스트의 변조는 거부합니다.
package-lock.json 등 필수 실행/배포 파일의 누락·변조는 여전히 중단합니다.
복구 설치는 알려진 v1.9.139 실행기 SHA와 기존 EXE·확인 JSON의 일치를 검사하고 두 파일만 교체합니다.
백업·재적용·롤백·교체 실패 시 복원을 제공합니다.
패키징 스크립트에도 두 실제 실행기의 파일 검사를 추가해 재발을 막습니다.

## 직접 검증한 항목

Linux Node.js 24: launcher-integrity-v139.test.cjs 8개 시나리오 통과.
- 원본 실행기에서 동일 package-lock.json 오류 재현.
- 두 실행기 각각 검사·복구·재검사·재적용·롤백과 보호 파일 바이트 보존.
- 두 실행기 × 85개 파일의 개별 변조 거부(170개 변조 시도).
- 없는 개발용 테스트 허용, 필수 package-lock.json 누락 거부.
- 알 수 없는 실행기·EXE 불일치·소스 변조 시 변경 전 중단.
- 설치 확인 JSON 교체 실패를 주입했을 때 실행기·JSON 원상복원.
- 가상 암호화 계정/보드로 실제 원클릭 start 수행, HTTP 응답과 기존 서버 재사용 확인.

## Windows 및 운영 검증 상태

Windows CI에 PowerShell 구문 검사와 동일한 실제 서버 시작 회귀검사를 추가했습니다.
CI 실행 결과는 전달 시 안내합니다. 로컬 Linux 검사는 Windows 실행 검사로 간주하지 않습니다.
사용자 운영 PC의 적용·재실행, 실제 환자 자료, Windows 수동 UI·배율 검사는 직접 확인하지 않았습니다.
기존 패치의 화면·임상 업무 기능이 이번 검사만으로 재검증된 것은 아닙니다.
이번 복구는 설치된 EXE를 재컴파일하거나 변경하지 않습니다.
