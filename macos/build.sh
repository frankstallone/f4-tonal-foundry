#!/bin/bash
# Build locally without installing a toolchain or touching the web package.
set -euo pipefail
here=$(cd "$(dirname "$0")" && pwd)
root=$(cd "$here/.." && pwd)
out="$root/build/macos"
mkdir -p "$out"
cd "$out"

version=0.0.24
grep -Fq "toolchain: \"$version\"" "$root/blood/package.blood"
case "$(uname -s)-$(uname -m)" in
  Darwin-arm64)
    platform=macos-arm64
    digest=092cfc0b1a1b47b59e237d0ccf419a0c39ccc57e2f88b348fea947490574fac7
    xcrun clang --version
    ;;
  Linux-x86_64)
    # Development tests only. Never package this executable as a Mac app.
    platform=linux-x86_64
    digest=e17a873659d8efbc8b772a50fdfda5d4caa34918f03d69b7bbc519028aceda94
    ;;
  *) echo 'Use an Apple silicon Mac with Xcode Command Line Tools 16.3+.' >&2; exit 1 ;;
esac

fetch() {
  if [[ ! -f "$1" ]]; then
    curl --proto '=https' --fail --silent --show-error --location --retry 3 "$2" -o "$1.part"
    echo "$3  $1.part" | shasum -a 256 -c -
    mv "$1.part" "$1"
  else
    echo "$3  $1" | shasum -a 256 -c -
  fi
}

archive="blood-$version-$platform.tar.gz"
fetch "$archive" "https://github.com/anomalyco/blood/releases/download/v$version/$archive" "$digest"
rev=41b020de0f8213cccfbd1d538d937ca0eb4b9c1a
fetch "$rev.tar.gz" "https://codeload.github.com/anomalyco/blood/tar.gz/$rev" \
  8e19020cbab9370e42d8beb592cdd8453f30293e68ab4d5a31d6443ec38274bd

work=$(mktemp -d "$out/work.XXXXXXXX")
trap 'rm -rf "$work"' EXIT
mkdir "$work/compiler" "$work/source"
tar -xzf "$archive" -C "$work/compiler"
tar -xzf "$rev.tar.gz" -C "$work/source" --strip-components 1
export BLOOD_TOOLCHAIN=local
blood="$work/compiler/blood"
"$blood" --version
test "$("$blood" --version | cut -d ' ' -f 2)" = "$version"

# build_palette and its types are private to the tonal package. Stage one
# workspace member beside ui, inheriting the web package's FFI allowlist.
# Test the model before adding UI. This avoids loading the entire upstream
# UI and compiler test workspace just to exercise the engine.
mkdir "$work/tonal"
cp "$root"/blood/*.blood "$here"/prism*.blood "$work/tonal/"
(cd "$work/tonal" && "$blood" test --release)
cd "$work/source"
mv "$work/tonal" pkg/tonal
cp "$here"/{desktop,main,smoke}.blood pkg/tonal/
sed '/toolchain:/c\
    caps: [.Env, .Stdio]\
    deps: [Dep { name: "ui", allow_ffi: true }, Dep { name: "ui.tokens" }]
' "$root/blood/package.blood" > pkg/tonal/package.blood

"$blood" check tonal.main
"$blood" build tonal.main --release -o "$work/TonalFoundry"
if [[ "$platform" == linux-x86_64 ]]; then
  mv "$work/TonalFoundry" "$out/scene-test"
  exit
fi

app="$out/Tonal Foundry.app"
mkdir -p "$app/Contents/MacOS"
install -m 755 "$work/TonalFoundry" "$app/Contents/MacOS/TonalFoundry"
install -m 644 "$here/Info.plist" "$app/Contents/Info.plist"
plutil -lint "$app/Contents/Info.plist"
codesign --force --sign - --timestamp=none "$app"
codesign --verify --strict --verbose=2 "$app"
file "$app/Contents/MacOS/TonalFoundry"
otool -L "$app/Contents/MacOS/TonalFoundry"
wc -c "$app/Contents/MacOS/TonalFoundry"
du -sk "$app"
