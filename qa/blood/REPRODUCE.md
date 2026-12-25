# Reproduce the Mac mini comparison

Start at the repository root on the experiment branch. See the
[local build guide](../../experiments/blood/README.md) for the compiler,
linker and sample CLI, npm and HTTP requests. All servers below bind to
loopback. The scripts use disposable browser profiles and npm consumers.
No registry publication, credentials or deployment are needed.

## Measure clean releases

Use the Apple Silicon Blood 0.0.22 toolchain, Apple Clang, Node 26.13.1
and npm 11.20.0 for the recorded configuration. The scripts use the macOS
versions of `time`, `shasum` and `sw_vers`. Use a local installation of
Google Chrome. The following keeps the browser harness outside the app
dependencies. Skip its installation if you already have Playwright Core
and set the same variables to the absolute paths of your installation.

```sh
export NEXT_TELEMETRY_DISABLED=1
export PATH="$HOME/.blood/bin:$PATH"
HUSKY=0 npm ci --no-audit --no-fund
./experiments/blood/prepare-linker.sh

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
up those two temporary directories and servers on exit. The recorded
experiment revision is `b61b3969e78ffda2840f95c150060b7c1fba9e6f`. The
root installation above populates the npm cache. Uncommitted edits will
not enter the timed run.

The [confirmation run](results/repeat.ndjson) used
`3e19a870c28404b57e021ab4caea2698675a844f`. The staging script now excludes
prerendered HTML in `.next` from Tailwind discovery. The generated WASM,
package and production CSS were byte-identical. Run
`node qa/blood/summary.mjs qa/blood/results/repeat.ndjson` for that run alone.
The primary report keeps the first completed run separate.

Run `node qa/blood/summary.mjs` with the printed path as its argument.
Omit the argument to verify the checked-in results against the independent
pre-edit hashes.

The summary checks sample counts, package integrity, output digests across
processes, all three image digests, editor colors, screenshots and browser
parity. The existing [engine harness](../performance/engine.mjs) keeps its
own thresholds and outputs medians and p95s. [measure.mjs](measure.mjs)
records individual samples separately, with the same four calls. The
throughput estimate is completed calls divided by total sampled wall time.
The instrumentation in [bridge.mjs](bridge.mjs), [crossings.mjs](crossings.mjs)
and [profile.mjs](profile.mjs) runs separately from those timings.

The collector includes one [80-palette trial](../performance/library.mjs)
per build. Because the initial warm result was slower, the checked-in run
also includes four more pairs in [checks.ndjson](results/checks.ndjson).
With the two production servers below running, repeat
`node qa/performance/library.mjs http://127.0.0.1:41874` and the same
command on port 41873, alternating which goes first. The first extra pair
used the experimental build first. Each script measures 12 warm switches.
The reported value for each metric is the median across all five trials.

## Check correctness independently

Build the local experiment and create a fresh reference without switching
branches or touching another worktree.

```sh
npm run blood:build
ref=$(mktemp -d)
git archive 310e83bed0737abfb5b5230095927f7d34eab071 | tar -xf - -C "$ref"
(cd "$ref" && HUSKY=0 npm ci --offline --no-fund --no-audit)

# Existing tests and installed CLI, once for each build.
npm run lint && npm test && npm run build && node_modules/.bin/tsc --noEmit
node --test qa/cli.mjs
(
  cd build/blood
  npm run lint && npm test && npm run build && node_modules/.bin/tsc --noEmit
  node --test ../../qa/cli.mjs
)

# The quick run still includes the fixed regressions.
node --import tsx qa/blood/parity.mjs "$ref"
CASES=12000 EDGES=55000 LEXICAL=100000 node --import tsx qa/blood/parity.mjs "$ref"
```

[parity.mjs](parity.mjs) compares the full returned objects, including
boxed values, coordinates, signed zero, missing values, strings, flags,
weights and metrics. For rejected inputs it compares the error class,
field and message. A matching parse failure does not count as a successful
conversion. [edges.mjs](edges.mjs) fixes the random seed and adds structured
cases around thresholds. Repeat with Node 20.9.0 to test the older runtime.
The oracle always runs under the same engine as the candidate. Hashes of
the reference can differ across JavaScript engines.

```sh
(
  cd experiments/blood
  export BLOOD_NO_VERDICT_CACHE=1
  blood check
  blood lint --dead
  blood test --dev
  blood test --release
  blood test --release --guard
  blood test --release --guard=underflow
  blood test --release --asan
  blood test --release --ubsan
  blood test --release --seeds 2048
  blood build tonal --release --opt 3 --emit cdylib --emit-header ../../build/tonal.h -o ../../build/tonal.dylib
)
```

The seeded invocation selects the eight property tests. The six other
test invocations include all 37 tests. The original run had seven properties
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

After staging and packing, use the following optional diagnostic on
macOS with Node 26.13.1. Only the untimed control uses Node's experimental
`node:ffi` to call the system math library. Neither app loads it.

```sh
(cd experiments/blood && blood build tonal --release --opt 3 --emit staticlib --emit-header ../../build/tonal.h -o ../../build/libtonal.a)
clang -std=c17 -O3 -Wall -Wextra -Werror -I build qa/blood/native.c build/libtonal.a -lm -o build/tonal-native
(cd build/blood && node --import tsx ../../qa/blood/bridge.mjs ../tonal-native --libm > ../native-control.json)
```

For each workload, `native.*.differences` compares native Blood with the
app's WASM batch. The [control](libm.mjs) creates a second instance of
the same compiled module, passes identical buffers and swaps in macOS
math functions. No text callbacks run. `libm.differences` compares this
result with the same native output. It fell to zero in all four workloads.
`libm.hostDifferences` counts calls where JS and system math gave unequal
answers for identical operands on this second pass. These involved
`cbrt`, `atan2`, `sin` and `cos`. The [saved checks](results/checks.ndjson)
include both sets of field counts under `nativeControl`.

## Exercise the public adapters and editor

Keep the shell variables from above. The reference must be built before
starting its production server. Stop both servers before restaging.

```sh
(cd "$ref" && npm run build)
node "$ref/node_modules/next/dist/bin/next" start "$ref" --hostname 127.0.0.1 --port 41873 &
ref_pid=$!
node build/blood/node_modules/next/dist/bin/next start build/blood --hostname 127.0.0.1 --port 41874 &
blood_pid=$!
# After both servers report ready
node qa/blood/contracts.mjs "$ref"
node qa/blood/browsers.mjs "$ref"
node qa/blood/blocked.mjs
node qa/blood/preview.mjs
node qa/palette-inspector/check.mjs http://127.0.0.1:41874
node qa/palette-library/check.mjs http://127.0.0.1:41874
node qa/two-tab-palettes.mjs http://127.0.0.1:41874
kill "$ref_pid" "$blood_pid"
```

[contracts.mjs](contracts.mjs) packs each library, installs it in an
isolated consumer and checks npm, the CLI, the scales command, exports,
migration and real HTTP responses. [browsers.mjs](browsers.mjs) also checks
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

To check rollback, run the root TypeScript build on a third port alongside
the experimental production server. After both are ready, compare them.

```sh
node node_modules/next/dist/bin/next start --hostname 127.0.0.1 --port 41876 &
rollback_pid=$!
orig=http://127.0.0.1:41876
wasm=http://127.0.0.1:41874
# After the root server reports ready
node qa/blood/contracts.mjs . "$orig" "$wasm"
BROWSERS=chromium node qa/blood/browsers.mjs . "$orig" "$wasm"
node qa/blood/preview.mjs "$orig" "$wasm"
kill "$rollback_pid"
```

For the development regression, stop the experimental production server
and start `npm run dev -- --hostname 127.0.0.1 --port 41874` in `build/blood`
with the production output still present. Rerun
`BROWSERS=chromium node qa/blood/browsers.mjs "$ref"` and send the POST
from the build guide. Before the source exclusion both routes returned
500 because an escaped URL from prerendered HTML was scanned as CSS.

To check the service toggle, launch a separate `build/blood` server with
`PALETTE_API_ENABLED=0` and send the example POST. Expect HTTP 503. A
missing WASM runtime is tested separately in an isolated Node process.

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

All figures below refer to the primary run. Initialization and in-process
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

The [navigation follow-up](NAVIGATION.md) uses the same Mac, compiler,
browser and lock as above. Its starting point is the previous Blood
build, `e48a933`. The final preview is `d3adf89`. The engine trials used `36358f9`.
Only the pending mobile footer and its tests changed between them.
First set up the tools
under [Measure clean releases](#measure-clean-releases). For the separate
TypeScript comparison, run `node qa/blood/collect.mjs` on committed
source, then pass its output path to `node qa/blood/summary.mjs`.
The committed [clean release run](results/release.ndjson) is from
`36358f9`. Read that run with
`node qa/blood/summary.mjs qa/blood/results/release.ndjson`.

To repeat the Blood comparison, stop local servers on 41873 and 41874
first. The following commands work in one shell from the repository root.
The earlier version lives in a temporary archive. Both servers use the
same pinned linker and build their own packages. Rebuilding replaces the
ignored `build/blood` directory.

```sh
export BLOOD_WASM_LD="$PWD/build/wasi-sdk-29.0-arm64-macos/bin/wasm-ld"
prior=$(mktemp -d)
git archive e48a93314851a9fe5cc9d1f88cd62a2e9cc54db1 | tar -xf - -C "$prior"
(cd "$prior" && HUSKY=0 npm ci --offline --no-fund --no-audit)
for root in "$prior" "$PWD"; do
  (cd "$root" && npm run blood:build && cd build/blood &&
    npm run build && npm pack ./packages/tonal-foundry --pack-destination ..)
done
(cd "$prior/build/blood" && exec node node_modules/next/dist/bin/next start --hostname 127.0.0.1 --port 41873) &
old_server=$!
(cd build/blood && exec node node_modules/next/dist/bin/next start --hostname 127.0.0.1 --port 41874) &
new_server=$!
```

After both print Ready, keep the machine otherwise idle. The benchmark
alternates the order of the processes across trials. The original engine
benchmark also alternates individual samples. The 80-palette library test
uses its existing 12 switches per trial. Other interaction and API timings
use 15 warmups and 45 measured samples. The diagnostic pass runs last.

```sh
before=http://127.0.0.1:41873
after=http://127.0.0.1:41874
node qa/blood/revisit.mjs "$prior" > build/revisit.ndjson
node qa/blood/navigation-summary.mjs build/revisit.ndjson
node qa/blood/navigation.mjs "$before" > build/before-local.ndjson
node qa/blood/navigation.mjs "$after" > build/after-local.ndjson
node qa/blood/navigation-summary.mjs --clicks build/before-local.ndjson build/after-local.ndjson
node qa/performance/browser.mjs "$before" build/previous-shots
node qa/performance/browser.mjs "$after" build/current-shots
for browser in chromium firefox webkit; do
  node qa/palette-navigation.mjs "$after" "$browser"
done
kill "$old_server" "$new_server"
```

[Navigation timings](navigation.mjs) print a JSON environment line
followed by one row per pair of clicks. Substitute the two preview origins
from [the report](NAVIGATION.md) for hosted measurements. These checks use
fresh contexts and local storage. [Hosted verification](hosted.mjs)
additionally posts Coast to the palette endpoint and compares its exact
JSON with the ordinary local CLI. Pack the root TypeScript package with
`npm pack ./packages/tonal-foundry --pack-destination build` first. Then
run `node qa/blood/hosted.mjs "$origin"` from the corresponding checkout
with its local Blood image in place. It checks the compiled module digest,
counts real calls, changes a hue, saves, reopens and cancels in desktop
and phone layouts.

Run `node qa/blood/navigation-summary.mjs` without arguments for the
archived comparison. Argument one selects a [matched run](results/revisit.ndjson).
Argument two selects a [navigation record](results/navigation.ndjson).
Records use one `{name, data}` per line. The `before`, `first`, `optimized` and `after`
prefixes identify the original build, first navigation preview, optimized
engine and final mobile fix. The `.preview`
and `.local` records group each unmodified stream as `{environment, rows}`.
The summary verifies the image digests against the recorded deployments.
When measuring a different build, use its own hosted records and timings.

The normal Git preview uses TypeScript. The linked Blood deployment was
built from the staged application source with the original lockfile, local
WASM already embedded and Vercel's normal Next build. No package output,
`node_modules`, credentials or environment files went into the source
upload. No deployment is part of either measurement command.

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
