#!/bin/bash
set -euo pipefail
cd "$(dirname "$0")/../.."
base="$PWD/mac-output"
client="$base/REFOUM FLOW.app"
testapp="$base/QA.app"
export RF_SHOTS="$base/screens"
mkdir -p "$RF_SHOTS"
# Launch the actual delivery binary first. Test-only code goes into a different app.
"$client/Contents/MacOS/REFOUM-FLOW" > "$base/release.log" 2>&1 &
releasepid=$!
sleep 5
kill -0 "$releasepid"
kill "$releasepid"
wait "$releasepid" || true
echo "PASS release process start"
ditto "$client" "$testapp"
xcrun swiftc -swift-version 5 -D VALIDATION -target "$(uname -m)-apple-macos14.0" -sdk "$(xcrun --show-sdk-path)" mac-client/Sources/*.swift mac-client/tests/Smoke.swift -o "$testapp/Contents/MacOS/REFOUM-FLOW"
codesign --force --sign - --timestamp=none "$testapp"
R="$base/runtime"
mkdir -p "$R/layout"
cp -R server scripts src public "$R/"
patch="releases/v1.9.181/REFOUM_FLOW_v1.9.181_Update.zip"
echo "73830198848d38bb13a594f84c048497b8d526a679c225184dc41807f87ae6d2  $patch" | shasum -a 256 -c -
ditto -x -k "$patch" "$base/extract"
ditto "$base/extract/FLOW_1.9.181/files" "$R"
cp validation181/layout/sage-seed.cjs "$R/layout/"
node "$R/layout/sage-seed.cjs" > "$base/synthetic" 2> "$base/seed-errors" &
pid=$!
trap 'kill "$pid" 2>/dev/null || true' EXIT
for ((i=0;i<90;i++)); do
  if ! kill -0 "$pid"; then head -c 300 "$base/seed-errors"; exit 1; fi
  if grep -q '^암호  ' "$base/synthetic"; then break; fi
  sleep 0.5
done
export RF_ORIGIN="$(awk '/^주소  / {print $2}' "$base/synthetic")"
export RF_PASS="$(awk '/^암호  / {print $2}' "$base/synthetic")"
[[ "$RF_ORIGIN" == http://127.0.0.1:* && -n "$RF_PASS" ]]
"$testapp/Contents/MacOS/REFOUM-FLOW"
