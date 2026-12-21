#!/bin/bash
set -euo pipefail
cd "$(dirname "$0")/../.."
base="$PWD/mac-output"
client="$base/REFOUM FLOW Test.app"
export RF_SHOTS="$base/screens"
mkdir -p "$RF_SHOTS"
"$client/Contents/MacOS/REFOUM-FLOW" > "$base/release.log" 2>&1 &
releasepid=$!
sleep 4
kill -0 "$releasepid"
kill "$releasepid"
wait "$releasepid" || true
echo "PASS release process start"
testapp="$base/QA.app"
ditto "$client" "$testapp"
xcrun swiftc -swift-version 5 -D VALIDATION -target "$(uname -m)-apple-macos14.0" -sdk "$(xcrun --show-sdk-path)" mac-client/Sources/*.swift mac-client/tests/Smoke.swift -o "$testapp/Contents/MacOS/REFOUM-FLOW"
codesign --force --sign - --timestamp=none "$testapp"
"$testapp/Contents/MacOS/REFOUM-FLOW"
