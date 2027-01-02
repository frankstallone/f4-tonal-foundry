# Reproduce the Mac mini comparison

Use a checkout with Git history, including the TypeScript baseline. See the
[local build guide](../../blood/README.md) for the compiler,
linker and sample CLI, npm and HTTP requests. All servers below bind to
loopback. The scripts use disposable browser profiles and npm consumers.
No registry publication, credentials or deployment are needed.

## Measure clean releases

Use the Apple Silicon Blood 0.0.30 toolchain for the current checkout.
The [original comparison](RELEASE.md#typescript-to-blood) used Blood 0.0.22.
Both use Apple Clang for native replay, Node 26.13.1 and npm 11.20.0.
The scripts use the macOS versions of `time`, `shasum` and `sw_vers`.
Use a local installation of Google Chrome. The following keeps the browser
harness outside the app dependencies. If you already have Playwright Core,
set the same variables to the absolute paths of your installation.

```sh
export NEXT_TELEMETRY_DISABLED=1
export PATH="$HOME/.blood/toolchains/v0.0.30:$PATH"
export BLOOD="$(command -v blood)"
HUSKY=0 npm ci --no-audit --no-fund
./blood/prepare-wasi.sh

export PLAYWRIGHT_CORE="$PWD/build/tools/node_modules/playwright-core/index.mjs"
export PLAYWRIGHT_BROWSERS_PATH="$PWD/build/browsers"
npm install --prefix "$PWD/build/tools" --no-save --no-audit --no-fund playwright-core@1.65.1
node build/tools/node_modules/playwright-core/cli.js install firefox webkit

node qa/blood/collect.mjs
```

[collect.mjs](collect.mjs) prints a new `build/results-…/results.ndjson`
path. Allow several minutes with the machine otherwise idle. It archives
`310e83bed0737abfb5b5230095927f7d34eab071` and the **committed HEAD** of
the current branch, installs the same lockfile offline in each, and cleans
up those two temporary directories and servers on exit. The root
installation populates the npm cache. Uncommitted edits stay out of the
comparison. Each candidate build verifies the embedded
image as part of the ordinary Next build. Blood moved its workspace store
out of `.blood/` in [0.0.23](https://github.com/anomalyco/blood/releases/tag/v0.0.23).
Each timed source rebuild uses a fresh `BLOOD_DB` outside the checkout.
The shared compiler cache stays warm between trials.

Pass the printed path to `node qa/blood/summary.mjs`. To review the
[normal build](RELEASE.md) and earlier experiments, use these commands.

```sh
node qa/blood/summary.mjs qa/blood/results/standard.ndjson
node qa/blood/summary.mjs qa/blood/results/portable.ndjson
node qa/blood/navigation-summary.mjs --clicks qa/blood/results/edit-before.ndjson qa/blood/results/edit-git.ndjson
node qa/blood/summary.mjs qa/blood/results/release.ndjson
node qa/blood/summary.mjs
node qa/blood/navigation-summary.mjs
```

The no-argument summaries verify the original experiments against their
own controls. The [first normal build](results/standard.ndjson) used Apple Clang for
Blood and WASI SDK 29 for linking. The [repeat](results/portable.ndjson)
uses the SDK's Clang and linker together. The initial [Mac run](results/mac-mini.ndjson) and
[confirmation](results/repeat.ndjson) used staged builds at `b61b396` and
`3e19a87`. The [navigation run](results/release.ndjson) used `36358f9`.
Keep the results separate when comparing performance.

The summary checks sample counts, package integrity, output digests across
processes, all three image digests, editor colors, screenshots and browser
parity. The existing [engine harness](../performance/engine.mjs) keeps its
own thresholds and outputs medians and p95s. [measure.mjs](measure.mjs)
records individual samples separately, with the same four calls. The
throughput estimate is completed calls divided by total sampled wall time.
The instrumentation in [bridge.mjs](bridge.mjs), [crossings.mjs](crossings.mjs)
and [profile.mjs](profile.mjs) runs separately from those timings.

The collector includes one [80-palette trial](../performance/library.mjs)
per build. The first [experiment](README.md) had a slower warm result. That study
also includes four more pairs in [checks.ndjson](results/checks.ndjson).
With the two production servers below running, repeat
`node qa/performance/library.mjs http://127.0.0.1:41874` and the same
command on port 41873, alternating which goes first. The first extra pair
used the experimental build first. Each script measures 12 warm switches.
Only that study reports the median across five trials.

## Check correctness independently

From a clean checkout, run `npm ci`. The default tests use the checked-in
image and the [TypeScript reference](reference). The API test records a
real call into the verified module. Separate negative tests deliberately
modify an isolated copy of the source, WASM and CSS registry.

```sh
npm run blood:verify
npm run lint && npm test && npm run test:parity
node --import tsx --test qa/blood/release.test.mjs
npm run build && node_modules/.bin/tsc --noEmit
node --test qa/cli.mjs
```

For the full comparison create a clean archive without switching branches.
Keep the resulting directory for the adapter and browser checks.

```sh
ref=$(mktemp -d)
git archive 310e83bed0737abfb5b5230095927f7d34eab071 | tar -xf - -C "$ref"
(cd "$ref" && HUSKY=0 npm ci --prefer-offline --no-fund --no-audit &&
  npm run build && npm pack ./packages/tonal-foundry)
for seed in 0x310e83b 0xd3adf89; do
  CASES=12000 EDGES=55000 LEXICAL=100000 PARITY_SEED="$seed" \
    node --import tsx qa/blood/parity.mjs "$ref" || exit 1
done
```

[parity.mjs](parity.mjs) compares the full returned objects, including
boxed values, coordinates, signed zero, missing values, strings, flags,
weights and metrics. For rejected inputs it compares the error class,
field and message. A matching parse failure does not count as a successful
conversion. [edges.mjs](edges.mjs) fixes the random seed and adds structured
cases around thresholds. Repeat with Node 20.9.0 and 24.24.0 to test the
minimum supported and CI runtimes.
The oracle always runs under the same engine as the candidate. Hashes of
the reference can differ across JavaScript engines.

```sh
(
  cd blood
  export BLOOD_NO_VERDICT_CACHE=1
  mkdir -p ../build
  blood check
  blood lint --dead
  blood test --dev
  blood test --release
  blood test --release --guard
  blood test --release --guard=underflow
  blood test --release --asan
  blood test --release --ubsan
  blood test --release --seeds 2048
  blood build tonal --release --opt 3 --emit cdylib --emit-header ../build/tonal.h -o ../build/tonal.dylib
)
npm run blood:check
```

The seeded invocation selects the eight property tests. The six other
test invocations include all 38 tests. The original run had seven properties
among 32 tests. The standalone C harness in
[native.c](native.c) uses the generated header and a release static library.
The collector builds it with `clang -std=c17 -O3` and replays the exact input
and target arrays from each WASM call. Its kernel timings exclude parsing,
packing and conversion back into application objects.

Only the independent Blood unit tests in this experiment use approximate numerical bounds.
Forward and inverse matrix and transfer operations round at multiple
steps, so those properties allow errors of 10⁻¹² to 10⁻¹⁰. The Bradford
reference-white check allows 10⁻⁶ because the adaptation matrix and white
chromaticities have finite precision. The APCA examples compare against
decimal constants. The application differential checks use no tolerance,
including for the native diagnostic's mismatch count.

## Isolate the native rounding differences

After running the compiler checks, use the following optional diagnostic on
macOS with Node 26.13.1. Only the untimed control uses Node's experimental
`node:ffi` to call the system math library. Neither app loads it.

```sh
npm pack ./packages/tonal-foundry --pack-destination build
(cd blood && blood build tonal --release --opt 3 --emit staticlib --emit-header ../build/tonal.h -o ../build/libtonal.a)
clang -std=c17 -O3 -Wall -Wextra -Werror -I build qa/blood/native.c build/libtonal.a -lm -o build/tonal-native
node --import tsx qa/blood/bridge.mjs build/tonal-native --libm > build/native-control.json
```

For each workload, `native.*.differences` compares native Blood with the
app's WASM batch. The [control](libm.mjs) creates a second instance of
the same compiled module, passes identical buffers and swaps in macOS
math functions. No text callbacks run. `libm.differences` compares this
result with the same native output. It fell to zero in all four workloads.
`libm.hostDifferences` counts calls where JS and system math gave unequal
answers for identical operands on this second pass. These involved
`cbrt`, `atan2`, `sin` and `cos`. The [saved checks](results/standard-checks.ndjson)
include both sets of field counts under `nativeControl`.

## Exercise the public adapters and editor

After `npm run build`, with `PLAYWRIGHT_CORE` set as above, run
`./qa/blood/release.sh` for the CI checks. It creates and removes its
own baseline, local servers and disposable consumers. For more detailed
testing, use the archive from the previous section and start these servers.

```sh
(cd "$ref" && exec node node_modules/next/dist/bin/next start --hostname 127.0.0.1 --port 41873) &
ref_pid=$!
node node_modules/next/dist/bin/next start --hostname 127.0.0.1 --port 41874 &
blood_pid=$!
# After both servers report ready
node qa/blood/contracts.mjs "$ref"
node qa/blood/browsers.mjs "$ref"
node qa/blood/blocked.mjs
node qa/blood/preview.mjs
origin=http://127.0.0.1:41874
node qa/blood/hosted.mjs "$origin" "$ref"
node qa/palette-inspector/check.mjs "$origin"
node qa/palette-library/check.mjs "$origin"
node qa/two-tab-palettes.mjs "$origin"
for browser in chromium firefox webkit; do
  node qa/palette-navigation.mjs "$origin" "$browser" || exit 1
done
kill "$ref_pid" "$blood_pid"
```

[contracts.mjs](contracts.mjs) packs each library, installs it in an
isolated consumer and checks npm, the CLI, the scales command, exports,
migration and real HTTP responses. The old package can fetch metadata
for its pinned dependency on a cold runner. The test checks the installed package
integrity against the original lockfile and installs the new package
offline. [browsers.mjs](browsers.mjs) also checks
that each edit calls the selected engine, saves through the UI and reopens
the same storage bytes on the other build. Both accept explicit reference
and experiment origins after `"$ref"`. For the Node 20 check, launch both
Next servers and the contract runner with Node 20.9.0 using the same
production builds. The recorded pack and build toolchain used Node 26.

[blocked.mjs](blocked.mjs) restricts scripts on a single response in
a disposable Chrome profile. It verifies the blocked WASM compilation,
recovery screen and unmodified storage, then reloads under normal policy.
It does not change browser settings or the server.

[preview.mjs](preview.mjs) runs after packing. It substitutes the local
origins for the CLI preview's public origin, checks each API against
the CLI and captures the dashboard's copy actions in a fixture clipboard.

For development, start `npm run dev -- --hostname 127.0.0.1 --port 41874`
from the root and rerun the Chromium checks with the reference server
running. To test the service toggle, launch a separate Next server with
`PALETTE_API_ENABLED=0` and send the example POST. Expect HTTP 503.

To smoke-test an authorized deployment, run
`node qa/blood/hosted.mjs "$origin" "$ref"` with the approved origin.
It sends one stateless Coast request and compares the exact response
against the packed baseline CLI. It hashes the actual module compiled
in Chrome, observes calls to the palette export and exercises a hue
edit, Save, reopen and Cancel in disposable desktop and phone layouts.

## Recreate the original baseline

The pre-edit results are in [before.ndjson](results/before.ndjson). The
standalone script ran three times on an unchanged checkout, with a separate
CPU sample and production build. With the reference above, the equivalent
commands are below. The profile summary keeps self-sample counts and
basenames, omitting absolute paths and the raw V8 call graph.

```sh
root=$PWD
(
  cd "$ref"
  npm test
  for i in 1 2 3; do node --import tsx qa/performance/engine.mjs; done
  node --cpu-prof --cpu-prof-dir="$root/build" --cpu-prof-name=reference.cpuprofile --import tsx qa/performance/engine.mjs
  /usr/bin/time -l env NEXT_TELEMETRY_DISABLED=1 npm run build
  npm pack ./packages/tonal-foundry --json
)
node qa/blood/profile.mjs build/reference.cpuprofile
```

With that reference server running again at port 41873, execute these in
sequence. The initial interaction capture covered keyboard and CSS edits.
The matched run adds pointer drags on both builds.

```sh
(
  cd "$ref"
  node qa/performance/browser.mjs http://127.0.0.1:41873 "$root/build/reference-images"
  node --expose-gc --import tsx "$root/qa/blood/measure.mjs" http://127.0.0.1:41873
  node "$root/qa/blood/interactions.mjs" http://127.0.0.1:41873
)
```

## Reading memory, startup and crossing counts

The figures in this section describe the [initial run](results/mac-mini.ndjson). Initialization and in-process
timings are median / p95 in milliseconds. Allocation volumes use changes
in V8's `total_allocated_bytes` over 45 more calls after an explicit GC.
They include temporary objects and exclude the WASM heap and native
allocator. The before and after peak RSS readings come from fresh Node
children after requiring the package and generating Coast.

| Workload   | V8 MiB per call, TS → WASM | Batch in/out bytes |  Inside batch | Outside batch | Host math calls |
| ---------- | -------------------------: | -----------------: | ------------: | ------------: | --------------: |
| sRGB       |             23.711 → 0.130 |              6,264 | 0.102 / 0.110 | 0.011 / 0.015 |           6,792 |
| Prism      |            164.189 → 0.920 |             48,952 | 0.698 / 0.742 | 0.076 / 0.126 |          46,202 |
| P3         |             49.016 → 0.216 |              6,264 | 0.206 / 0.256 | 0.012 / 0.016 |          13,196 |
| Dense Info |             42.368 → 0.211 |              6,456 | 0.200 / 0.209 | 0.013 / 0.018 |          12,844 |
| npm Coast  |             89.963 → 0.666 |                  — |             — |             — |          26,019 |

Inside the batch includes imported math. Outside is the paired difference
per call, including CSS parsing, allocations, input conversion, buffer
copies, formatting and JS object construction. It measures more than FFI
dispatch alone. In a separate run, counters wrapped both directions of the
same module and verified the same public outputs. Prism crossed into Blood
once for the palette, with separate scalar input operations. The npm export
also requested 100 OKLCH conversions and made 101 buffer allocations and
101 frees.

The initial WASM buffer was 1,114,112 bytes. Fresh-process decode took
0.017 / 0.019 ms, module compilation 0.189 / 0.252 and instantiation
0.350 / 0.412. The full 0.611 / 0.726 ms includes constructors and the
measurement wrapper. The one observed Next process startup took 110.2 →
116.6 ms and the first loopback POST took 75.6 → 46.4 ms. Each is a single
observation, so use the 45-sample results for the warm path.

Three clean builds used a fresh application output directory and Blood
build cache, with installed dependencies and normal OS file caching. Next
alone took 3.84 → 3.78 seconds and peak build RSS was 737.0 → 741.1 MiB.
Staging took 0.62 seconds including Blood. The median total uses paired
sums. Packing took 0.41 → 0.44 seconds. The optional macOS arm64 native
replay executable occupied 462,672 bytes including its runtime and C
harness. It is absent from the web app and npm package.

## Compare two Blood builds

For the [compiler upgrade](RELEASE.md#compiler-upgrade), compare this checkout
to the last 0.0.22 release. Run `npm ci` here first. Both builds use the
committed WASM images. Each run checks 160 scales and five Prism configurations
before interleaving the timings. Alternate which build runs first and track
the version by directory. The script labels the working directory `current`.

```sh
current=$PWD
prior=$(mktemp -d)
git archive 972f7042d37ec3f63d72174c0e3752ffab7bb1e7 | tar -xf - -C "$prior"
(cd "$prior" && HUSKY=0 npm ci --prefer-offline --no-audit --no-fund)
for pair in 1 2 3 4 5 6; do
  node --import tsx qa/performance/engine.mjs "$prior" || exit 1
  (cd "$prior" && node --import tsx qa/performance/engine.mjs "$current") || exit 1
done
```

For HTTP and editor timings, build and pack both checkouts, then start
their production servers as in [the adapter checks](#exercise-the-public-adapters-and-editor)
with `$prior` in place of `$ref`. From each checkout, run
`node --expose-gc --import tsx qa/blood/measure.mjs "$origin"` and
`node qa/blood/interactions.mjs "$origin"` against its own server.
Use the TypeScript checkout for the original release checks.

The [navigation follow-up](NAVIGATION.md) compares earlier Blood
(`e48a933`) to `d3adf89` on the same Mac. To reproduce those specific
staged builds, use a disposable archive of
[`a5fbd6a`](https://github.com/frankstallone/f4-tonal-foundry/blob/a5fbd6a3ac182e48c1d631e3ea7de100f16e9d2a/qa/blood/REPRODUCE.md#compare-two-blood-builds)
and follow its instructions. If the commits are missing after a squash,
fetch the PR history with `git fetch origin refs/pull/38/head`.
The normal build now includes the image directly.

For a current click comparison, measure the two authorized origins with
the same local Chrome version and no concurrent timing runs. Each run
uses fresh contexts, local storage and a real keyboard edit. Output is an
environment line followed by one JSON object per pair of clicks.

```sh
before=http://127.0.0.1:41873
after=http://127.0.0.1:41874
node qa/blood/navigation.mjs "$before" > build/before-local.ndjson
node qa/blood/navigation.mjs "$after" > build/after-local.ndjson
node qa/blood/navigation-summary.mjs --clicks build/before-local.ndjson build/after-local.ndjson
```

With the two local servers from the adapter section this compares
TypeScript to the current release. For the historical Blood comparison,
use the two preview origins from the report. The archived
[paired runs](results/revisit.ndjson) and [navigation data](results/navigation.ndjson)
retain their own deployment hashes. The historical scripts and results
refer to the images running at that time.

### Why the shell lives on the dashboard

The dashboard [prefetches](https://nextjs.org/docs/app/guides/prefetching#manual-prefetch)
the selected route in full once its preview commits. The route action
stages local state before calling [router.push](https://nextjs.org/docs/app/api-reference/functions/use-router).
[useLinkStatus](https://nextjs.org/docs/app/api-reference/functions/use-link-status)
requires a Link descendant. These buttons use
[useTransition](https://react.dev/reference/react/useTransition) to follow
the actual navigation. A [route loading boundary](https://nextjs.org/docs/app/api-reference/file-conventions/loading)
can itself be waiting for a prefetch. The mounted dashboard can respond
immediately and show real swatches after 100 ms if the request is still
pending. The timeout never delays the route. The preview exposes no editing
controls. The destination reads the library, validates instance identity
and resolves drafts before enabling the editor.
