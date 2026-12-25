#!/bin/sh
# Optional local linker for Apple Silicon. Accept an existing SDK archive
# as the first argument for offline use. Never install anything system-wide.
set -eu
[ "$(uname -sm)" = "Darwin arm64" ] || {
  echo "Use BLOOD_WASM_LD with a native wasm-ld on this platform." >&2
  exit 1
}
root=$(cd "$(dirname "$0")/../.." && pwd)
sdk=wasi-sdk-29.0-arm64-macos
hash=e11552913e3f99e834d7fe7da1bd081abaf764759ed76b6097a34c63fc83665e
dest="$root/build/$sdk"
if [ -x "$dest/bin/wasm-ld" ]; then
  exec "$dest/bin/wasm-ld" --version
fi
mkdir -p "$root/build"
tmp=$(mktemp -d "$root/build/.wasi.XXXXXXXX")
trap 'rm -R "$tmp"' EXIT
archive=${1:-"$tmp/$sdk.tar.gz"}
if [ "$#" -eq 0 ]; then
  curl --proto '=https' --fail --location --retry 3 --show-error --silent \
    "https://github.com/WebAssembly/wasi-sdk/releases/download/wasi-sdk-29/$sdk.tar.gz" \
    -o "$archive"
fi
printf '%s  %s\n' "$hash" "$archive" | shasum -a 256 -c -
tar -xzf "$archive" -C "$tmp" "$sdk/bin/lld" "$sdk/bin/wasm-ld" "$sdk/lib/libLLVM.dylib"
"$tmp/$sdk/bin/wasm-ld" --version
test ! -e "$dest"
mv "$tmp/$sdk" "$dest"
