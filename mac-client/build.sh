#!/bin/bash
set -euo pipefail
cd "$(dirname "$0")/.."
M="$PWD/mac-client"
out="$PWD/mac-output"
app="$out/REFOUM FLOW Test.app"
echo "Verifying on $(sw_vers -productVersion) / $(uname -m)"
xcodebuild -version
mkdir -p "$app/Contents/MacOS" "$app/Contents/Resources" "$out/screens"
cp "$M/Info.plist" "$app/Contents/"
plutil -lint "$app/Contents/Info.plist"
cp "$M/Resources/Connect.html" "$app/Contents/Resources/"
bash mac-client/runtime.sh
for cpu in arm64 x86_64; do
  xcrun swiftc -swift-version 5 -O -target "$cpu-apple-macos14.0" -sdk "$(xcrun --show-sdk-path)" "$M"/Sources/*.swift -o "$out/flow-$cpu"
done
bin="$app/Contents/MacOS/REFOUM-FLOW"
xcrun lipo -create "$out/flow-arm64" "$out/flow-x86_64" -output "$bin"
xcrun lipo "$bin" -verify_arch arm64 x86_64
file "$bin"
xcrun swift "$M/icon.swift" "$PWD/public/brand-static/symbol.svg" "$out/AppIcon.iconset"
iconutil --convert icns "$out/AppIcon.iconset" -o "$app/Contents/Resources/AppIcon.icns"
codesign --force --sign - --timestamp=none "$app"
codesign --verify --strict --deep --verbose=2 "$app"
echo "PASS Universal 2 client and ad hoc signature"
