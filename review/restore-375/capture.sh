#!/usr/bin/env bash
set -euo pipefail

# Linux x86-64. An optional second argument is a built UI from PR commit 03c3557.
out=$(realpath -m "${1:-restore-375}")
for image in before-375.png after-375.png; do
  if [[ -e "$out/$image" ]]; then
    echo "Choose a new output directory; $out/$image already exists." >&2
    exit 1
  fi
done
script_dir=$(cd "$(dirname "$0")" && pwd)
stage=$(mktemp -d)
trap 'rm -rf -- "$stage"' EXIT
mkdir -p "$stage/screens"
release=https://github.com/Whisparr/whisparr-next/releases/download/v5.0.0-develop.374
archive=Whisparr.develop.5.0.0-develop.374.linux-x64.tar.gz
curl -fsSL --retry 3 "$release/$archive" -o "$stage/base.tar.gz"
echo "a097330cef36c3c61c0b643e33dd4b31fca86e451de2e00c5045d19006935851  $stage/base.tar.gz" | sha256sum --check
tar -xzf "$stage/base.tar.gz" -C "$stage"
binary=$(find "$stage" -type f -name Whisparr -perm -u+x -print -quit)
test -n "$binary"
app_dir=$(dirname "$binary")
test -f "$app_dir/UI/index.html"

if [[ -n ${2:-} ]]; then
  patched_ui=$(realpath "$2")
else
  gh api repos/Whisparr/whisparr-next/actions/artifacts/16489182860/zip > "$stage/ui.zip"
  echo "013442a6c15e789d53e1482ca3e353d4dd1b748e46064e321884236f5395ccba  $stage/ui.zip" | sha256sum --check
  patched_ui="$stage/patched-ui"
  unzip -q "$stage/ui.zip" -d "$patched_ui"
fi
test -f "$patched_ui/index.html"

npm install --prefix "$stage/deps" --no-audit --no-fund --ignore-scripts playwright-core@1.55.0
export NODE_PATH="$stage/deps/node_modules"
node "$script_dir/dialog.cjs" "$binary" "$stage" before
mv "$app_dir/UI" "$stage/original-ui"
mkdir "$app_dir/UI"
cp -a "$patched_ui/." "$app_dir/UI/"
node "$script_dir/dialog.cjs" "$binary" "$stage" after
mkdir -p "$out"
cp -n "$stage/screens/"*.png "$out/"
echo "SFW captures at 375 × 812 CSS pixels: $out"
