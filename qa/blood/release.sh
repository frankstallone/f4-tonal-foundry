#!/bin/sh
# Run after npm ci and npm run build. Use a pristine TypeScript release
# for real package, CLI and HTTP comparisons. Never start a public server.
set -eu
ref=$(mktemp -d)
cleanup() {
  if [ -n "${current_pid:-}" ]; then kill "$current_pid" 2>/dev/null || :; fi
  if [ -n "${previous_pid:-}" ]; then kill "$previous_pid" 2>/dev/null || :; fi
  wait || :
  rm -r "$ref"
}
trap cleanup EXIT
reference=310e83bed0737abfb5b5230095927f7d34eab071
git archive "$reference" | tar -xf - -C "$ref"
cmp package-lock.json "$ref/package-lock.json"
(
  cd "$ref"
  HUSKY=0 npm ci --offline --no-audit --no-fund
  npm run build
)
previous=http://127.0.0.1:41873
current=http://127.0.0.1:41874
(cd "$ref" && exec node node_modules/next/dist/bin/next start --hostname 127.0.0.1 --port 41873) &
previous_pid=$!
node node_modules/next/dist/bin/next start --hostname 127.0.0.1 --port 41874 &
current_pid=$!
for url in "$previous" "$current"; do
  curl --fail --silent --show-error --retry-connrefused --retry 6 --retry-delay 1 "$url/dashboard" -o /dev/null
done
kill -0 "$previous_pid" "$current_pid"
node qa/blood/contracts.mjs "$ref" "$previous" "$current"
node qa/blood/hosted.mjs "$current" "$ref"
node qa/blood/preview.mjs "$previous" "$current"
node qa/palette-navigation.mjs "$current"
