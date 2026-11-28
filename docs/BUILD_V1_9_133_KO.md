# v1.9.133 소스 빌드

R10_UIFix1의 치료 반응형·Windows 웹 보기 소스와 이번 변경을 함께 포함합니다.

1. `python3 scripts/materialize-build-assets.py`: 원본 SHA-256으로 고정된 WebView2 DLL·기존 아이콘·소리 등 빌드 의존성 복원.
2. `node scripts/build.cjs`: public/index.html, training-board.html, training.html 생성. 이 세 파일은 생성물이며 저장소에서 직접 수정하지 않습니다.
3. `python3 scripts/package-v1.9.133.py --commit <실제 커밋 SHA> --output <새 출력 폴더>`

Windows 앱은 Windows에서 동봉된 검증·빌드 스크립트로 빌드해야 합니다. Linux 검사와 실제 Windows 실행 검사는 다릅니다.

기존 저장소의 생성 HTML은 삭제하지 않고 보존합니다. 저장소에서 직접 여는 생성 HTML은 이전 빌드일 수 있으므로, v1.9.133 실행·패키징 전 반드시 위 빌드를 수행합니다. 배포 ZIP에는 최종 소스로 새로 생성하고 해시를 검사한 HTML만 포함됩니다.
