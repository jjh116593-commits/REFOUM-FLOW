#!/bin/bash
set -euo pipefail
cd "$(dirname "$0")/.."
out="$PWD/mac-output"
app="$out/REFOUM FLOW Test.app"
R="$app/Contents/Resources/runtime"
mkdir -p "$R/layout" "$app/Contents/Helpers"
patch="releases/v1.9.182-r2/REFOUM_FLOW_v1.9.182_Update_R2.zip"
echo "e9a556cf11072a8763c0466dfcd61dc5cb9fbaecb74d7806cb64f13cb8863b35  $patch" | shasum -a 256 -c -
ditto -x -k "$patch" "$out/extract"
files="$out/extract/FLOW_1.9.182/files"
for folder in src public server scripts; do
  ditto "$folder" "$R/$folder"
  if test -d "$files/$folder"; then ditto "$files/$folder" "$R/$folder"; fi
done
ditto validation183/changed "$R"
cp validation181/layout/sage-seed.cjs mac-client/Resources/launch.cjs "$R/layout/"
sed -i '' 's/1\.9\.181/1.9.183/g' "$R/layout/sage-seed.cjs"
# The external lunch service is always off in this isolated copy.
sed -i '' "s/FLOW_LUNCH_ENABLED:'0'/FLOW_LUNCH_ENABLED:'0',REFOUM_LUNCH_DISABLED:'1'/" "$R/layout/sage-seed.cjs"
cd "$out"
version=v24.24.0
for arch in arm64 x64; do
  dir="node-$version-darwin-$arch"
  if [[ "$arch" == arm64 ]]; then
    sha=a729e07b7a04780eaf657544ab0a6d6c25a64a06f835cbc4caf50d9fe4126e14
  else
    sha=584e8ea7a28ae61bd74d550c23883026b6febf7c0def35588a0ff62128875272
  fi
  curl --fail --retry 3 --silent --show-error --location --proto '=https' "https://nodejs.org/dist/$version/$dir.tar.gz" -o "$dir.tar.gz"
  echo "$sha  $dir.tar.gz" | shasum -a 256 -c -
  tar -xzf "$dir.tar.gz" "$dir/bin/node" "$dir/LICENSE"
done
cp "node-$version-darwin-arm64/LICENSE" "$R/Node-LICENSE.txt"
helper="$app/Contents/Helpers/node"
xcrun lipo -create "node-$version-darwin-arm64/bin/node" "node-$version-darwin-x64/bin/node" -output "$helper"
xcrun lipo "$helper" -verify_arch arm64 x86_64
codesign --force --sign - --timestamp=none "$helper"
codesign --verify --strict "$helper"
"$helper" --version
echo "PASS bundled universal runtime"
