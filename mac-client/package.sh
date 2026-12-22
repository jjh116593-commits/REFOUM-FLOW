#!/bin/bash
set -euo pipefail
cd "$(dirname "$0")/.."
out="$PWD/mac-output"
d="$out/delivery"
staging="$out/disc"
root="$out/pkgroot"
mnt="$out/mount"
APP="REFOUM FLOW Test.app"
EXEC="$APP/Contents/MacOS/REFOUM-FLOW"
file="REFOUM_FLOW_Test_Mac_v1.9.183"
mkdir -p "$d" "$staging" "$mnt" "$root"
ditto "$out/$APP" "$staging/$APP"
ditto "$out/$APP" "$root/$APP"
cp mac-client/README_KO.txt "$d/"
cp mac-client/README_KO.txt "$staging/"
ln -s /Applications "$staging/Applications"
hdiutil create -volname "REFOUM FLOW Test" -fs HFS+ -srcfolder "$staging" -format UDZO -ov "$d/$file.dmg"
hdiutil verify "$d/$file.dmg"
hdiutil attach "$d/$file.dmg" -readonly -nobrowse -mountpoint "$mnt"
trap 'hdiutil detach "$mnt" || true' EXIT
test "$(readlink "$mnt/Applications")" = /Applications
test -x "$mnt/$EXEC"
cmp "$mnt/$EXEC" "$out/$EXEC"
codesign --verify --strict --deep --verbose=2 "$mnt/$APP"
hdiutil detach "$mnt"
trap - EXIT
echo "PASS mounted DMG contents and executable"
pkgbuild --analyze --root "$root" "$out/components.plist"
/usr/libexec/PlistBuddy -c 'Set :0:BundleIsRelocatable false' "$out/components.plist"
pkgbuild --root "$root" --component-plist "$out/components.plist" --install-location /Applications --identifier com.refoum.flow.test.mac --version 1.9.183 "$d/$file.pkg"
pkgutil --expand-full "$d/$file.pkg" "$out/expanded"
test ! -e "$out/expanded/Scripts"
cmp "$out/expanded/Payload/$EXEC" "$out/$EXEC"
codesign --verify --strict --deep --verbose=2 "$out/expanded/Payload/$APP"
echo "PASS PKG payload and executable (no installer scripts)"
cd "$d"
shasum -a 256 "$file.dmg" "$file.pkg" README_KO.txt > SHA256SUMS.txt
shasum -a 256 -c SHA256SUMS.txt
