#!/bin/bash
set -e
REFOUM_URL="${1%/}"
case "$REFOUM_URL" in https://*|http://localhost:*|http://127.0.0.1:*) ;; *) echo 'HTTPS 또는 localhost 서버 주소가 필요합니다.'; exit 1;; esac
case "$REFOUM_URL" in *'@'*|*' '*|*'"'*) echo '사용자 정보나 공백 없는 서버 주소를 입력하세요.'; exit 1;; esac
REFOUM_SCHEME="${REFOUM_URL%%://*}"
REFOUM_AUTHORITY="${REFOUM_URL#*://}"
REFOUM_AUTHORITY="${REFOUM_AUTHORITY%%/*}"
REFOUM_AUTHORITY="${REFOUM_AUTHORITY%%\?*}"
REFOUM_AUTHORITY="${REFOUM_AUTHORITY%%#*}"
[ -n "$REFOUM_AUTHORITY" ] || exit 1
REFOUM_URL="$REFOUM_SCHEME://$REFOUM_AUTHORITY"
if [ -d '/Applications/Google Chrome.app' ] || [ -d "$HOME/Applications/Google Chrome.app" ]; then
 /usr/bin/open -a 'Google Chrome' "$REFOUM_URL/"
 /usr/bin/open -na 'Google Chrome' --args "--app=$REFOUM_URL/signal.html" --window-size=480,780
else
 /usr/bin/open "$REFOUM_URL/"
 /usr/bin/open "$REFOUM_URL/signal.html"
 echo '플로우와 시그널을 각각 열었습니다. Chrome이 있으면 시그널을 별도 업무창으로 엽니다.'
fi
echo '시그널 창에서 로그인 후 호출 소리 켜기를 누르세요. 창을 열어 두어야 수신합니다.'
