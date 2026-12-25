#!/bin/sh
# Optional source rebuild tools. Keep the SDK local to this checkout.
# Pass an official archive as the first argument for an offline install.
set -eu
case "$(uname -sm)" in
  'Darwin arm64')
    sdk=wasi-sdk-29.0-arm64-macos
    hash=e11552913e3f99e834d7fe7da1bd081abaf764759ed76b6097a34c63fc83665e ;;
  'Linux x86_64')
    sdk=wasi-sdk-29.0-x86_64-linux
    hash=87d1d1a2879d139cdc624b968efad3d4a97b8078cdff95e63ac88ecafd1a0171 ;;
  'Linux aarch64')
    sdk=wasi-sdk-29.0-arm64-linux
    hash=052ad773397dc9e5aa99fb4cfef694175e6b1e81bb2ad1d3c8e7b3fc81441b7c ;;
  *)
    echo "Rebuild on Apple Silicon or 64-bit Linux (x86 or ARM)." >&2
    exit 1 ;;
esac
root=$(cd "$(dirname "$0")/.." && pwd)
dest="$root/build/wasi-sdk-29"
if [ ! -d "$dest" ]; then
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
  tar -xzf "$archive" -C "$tmp"
  test ! -e "$dest"
  mv "$tmp/$sdk" "$dest"
fi
"$dest/bin/clang" --version
"$dest/bin/wasm-ld" --version
