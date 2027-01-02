# Blood release comparison

## Compiler upgrade

[Blood 0.0.30](https://github.com/anomalyco/blood/releases/tag/v0.0.30)
reduced the WASM image from 83,714 to 80,252 bytes (4.1%). Its SHA-256 is
`c8d71f5d4c7e37dc469cd4b5c6e71f466fe65bd52b0cb30732ae0424bc7600f3`.
The [adapter](../../src/engine/bridge.ts) now replaces the instance after
an export throws. The palette algorithms and CSS registry are unchanged.
The timings below cover the earlier builds.

### Blood 0.0.22 to 0.0.24

Blood 0.0.24 reduced the WASM image from 84,260 to 83,714 bytes
(28,674 gzip, 24,208 Brotli). The new SHA-256 is
`dd616af246b757859c0a18d8178b7d623bfac432b74378048dee4060ef60635f`.
The [migration](https://github.com/anomalyco/blood/releases/tag/v0.0.24)
only changed the package pin. The CSS registry and palette algorithms stayed
the same.

We [compared the new build](REPRODUCE.md#compare-two-blood-builds) with
[the 0.0.22 release](https://github.com/frankstallone/f4-tonal-foundry/commit/972f7042d37ec3f63d72174c0e3752ffab7bb1e7)
on the same M4 Pro Mac mini with Node 26.13.1, WASI SDK 29 and release
optimization level 3. Each cell gives median / p95 in milliseconds.
We alternated the order and took the median of each statistic over 12
engine trials and six package, HTTP and CLI trials, with 15 warmups and
45 samples per trial.

| Operation           |    Blood 0.0.22 |    Blood 0.0.24 |
| ------------------- | --------------: | --------------: |
| sRGB single key     |   0.109 / 0.125 |   0.109 / 0.120 |
| Prism, 200 swatches |   0.702 / 0.779 |   0.700 / 0.782 |
| P3 single key       |   0.185 / 0.218 |   0.183 / 0.216 |
| Dense Info          |   0.198 / 0.213 |   0.198 / 0.216 |
| npm Coast           |   0.419 / 0.497 |   0.418 / 0.491 |
| Local HTTP POST     |   1.294 / 1.498 |   1.260 / 1.536 |
| CLI process         | 34.496 / 36.180 | 34.258 / 36.050 |

All four engine medians stayed within 1%. In 12 paired Chrome 159 trials
at 4× CPU slowdown, the median time to the second animation frame was
32.35 → 32.40 ms for keyboard edits, 27.10 → 26.85 ms for CSS input and
16.55 → 16.50 ms for dragging. The edited grids matched in every trial.

With empty user caches, the optional WASM compile and link took 3.79 → 4.03
seconds across six paired trials.
The compiler profile placed most of the extra time in `select`. A fresh
workspace with a warm shared cache took 481 → 505 ms and rebuilding the same
workspace took 13.6 → 7.0 ms. Ordinary Next builds verify the committed image
without compiling Blood.

The TypeScript reference matched 876,295 comparisons per runtime on Node
20.9.0, 24.24.0 and 26.13.1. Each backend reproduced its own 8,261 raw fields
byte for byte across compilers. The same 208 native versus WASM differences
disappeared with the [system math control](REPRODUCE.md#isolate-the-native-rounding-differences).
Chrome, Firefox and WebKit each matched 111 ramps and seven editor states.
Saved palettes reopened with unchanged storage bytes in both directions.

## TypeScript to Blood

**Ship the pinned WASM build. Keep native Blood out of the release.**
Prism generation fell from 30.443 to 0.736 ms, a **41.36×** gain. A
hue drag reached the second animation frame in 16.5 ms instead of 24.1 ms.
Keyboard edits reached that frame in 32.4 ms on both builds.

[Reproduce](REPRODUCE.md) · [Raw timings](results/standard.ndjson) ·
[Parity and diagnostics](results/standard-checks.ndjson) ·
[Engine and rollback](../../blood/README.md)

We compared the unmodified TypeScript release
[`310e83b`](https://github.com/frankstallone/f4-tonal-foundry/commit/310e83bed0737abfb5b5230095927f7d34eab071)
with the normal Git build at
[`7b2afc3`](https://github.com/frankstallone/f4-tonal-foundry/commit/7b2afc31adbf5e092aeb1f59550cb7d70ad7bc8c).
Both ran from clean archives with the same lockfile on a 14-core M4 Pro
Mac mini, 64 GiB, macOS 27.2.1, Node 26.13.1 and Chrome 159. The candidate
uses Blood 0.0.22 at release optimization level 3. A
[repeat with the pinned SDK](results/portable.ndjson) at
[`a7ece38`](https://github.com/frankstallone/f4-tonal-foundry/commit/a7ece38a153a5f4c75da7dc4f2e91130c5e63190)
measured 30.383 → 0.727 ms for Prism. Both runs and the independent
[Linux rebuild](https://github.com/frankstallone/f4-tonal-foundry/actions/runs/51790562280/job/160110696549)
produced identical WASM bytes.

| Complete operation              |   TypeScript ms |        Blood ms | Median speedup | Calls/s, TS → Blood |
| ------------------------------- | --------------: | --------------: | -------------: | ------------------: |
| sRGB single key                 |   4.391 / 4.898 |   0.142 / 0.168 |         30.92× |         235 → 9,119 |
| Prism, 200 swatches             | 30.443 / 33.829 |   0.736 / 0.774 |         41.36× |          33 → 1,377 |
| P3 single key                   |   8.745 / 9.637 |   0.198 / 0.220 |         44.17× |         116 → 5,222 |
| Dense Info                      |   7.681 / 8.398 |   0.202 / 0.218 |         38.02× |         134 → 4,955 |
| npm Coast                       | 16.609 / 18.639 |   0.431 / 0.502 |         38.54× |          59 → 2,267 |
| Local HTTP POST, including JSON | 17.843 / 18.689 |   1.368 / 1.661 |         13.05× |            54 → 721 |
| CLI process, stdin to exit      | 63.956 / 66.080 | 35.358 / 36.989 |          1.81× |             16 → 28 |

Times are median / p95 in milliseconds, each the median of three trials
with 15 warmups and 45 samples. The existing interleaved engine harness
compares 160 scales and five Prism configurations before each trial.
Throughput uses an independent series of the same calls, counted over
sampled wall time. Every comparison includes the public result or full
engine objects. Instrumented bridge, CPU and allocation runs are separate.

| Editor input | Grid update ms, TS → Blood | Second frame ms, TS → Blood | Frame speedup |
| ------------ | -------------------------: | --------------------------: | ------------: |
| Pointer drag |    17.2 / 30.0 → 3.9 / 4.8 |   24.1 / 37.2 → 16.5 / 18.2 |         1.46× |
| Keyboard hue |    16.9 / 20.9 → 3.8 / 4.5 |   32.4 / 34.2 → 32.4 / 34.1 |         1.00× |
| CSS input    |    23.6 / 38.5 → 4.6 / 5.9 |   34.6 / 50.2 → 26.6 / 28.8 |         1.30× |

The direct-load dashboard became ready in 512.5 → 359.8 ms and the
editor in 562.6 → 394.4 ms across five local Chrome loads. Changing
dashboard contrast took 30.2 → 31.4 ms. A single 80-palette library
trial gave 28.25 → 26.75 ms median across 12 warm switches. That small
difference needs more trials. Animation frames measure opportunities
to paint. Physical display and device latency can differ.

## Opening the editor

For a like-for-like hosted comparison, Chrome opened the
[previous Blood preview](https://f4-tonal-foundry-44ldvtgz1-frankstallonedevs-projects.vercel.app/dashboard)
and the [Git preview](https://f4-tonal-foundry-hjuygbqlj-frankstallonedevs-projects.vercel.app/dashboard)
in seven fresh contexts per condition. Each visit included a keyboard hue
change, Cancel and another Edit. Times are medians in milliseconds. The raw
[earlier](results/edit-before.ndjson) and [current](results/edit-git.ndjson)
traces include request timing and readiness for every click.

| Edit palette                             | First feedback frame | Usable controls | Speedup to usable |
| ---------------------------------------- | -------------------: | --------------: | ----------------: |
| First click                              |         118.3 → 18.6 |    115.8 → 38.4 |             3.02× |
| Repeat                                   |           72.1 → 1.3 |     71.6 → 12.8 |             5.59× |
| Throttled first click                    |         313.5 → 28.9 |   308.5 → 115.4 |             2.67× |
| Throttled repeat                         |          151.1 → 4.6 |    148.7 → 52.6 |             2.83× |
| Throttled click before prefetch finished |         323.6 → 28.9 |   308.4 → 227.5 |             1.36× |

Under throttling, the first feedback frame arrived **10.85× faster**. The live editor required a validated record, enabled
name and hue controls and a working edit. In all seven early clicks the
read-only shell showed the staged swatches before editing was available.
Prefetch removed post-click route requests after the 900 ms dwell. An
immediate click could still overlap a prefetch and request the route twice.
Throttling used 100 ms CDP latency, 1.5 MB/s down, 0.75 MB/s up and 4×
CPU slowdown. The normal first dashboard preview took 263.6 → 299.5 ms
on these deployments. Connection and cache conditions vary.

The [separate Blood-to-Blood profile](NAVIGATION.md) found a **1.14×**
Prism improvement from sharing conversions, skipping redundant subdivision
work and reusing generated export values. The evidence does not support
another 10× gain across the engine or the whole editor.

## Costs and remaining work

- In the TypeScript profile, 7,085 of 15,836 self samples came from
  Color.js matrix operations. In Blood, OKLab conversion and interpolation
  still account for 165 of 393 samples. The crossing to host math took
  56 samples. JS Math preserves each host's rounding.
- Prism used one palette call, 48,952 bytes of input and output, and
  42,671 calls to host math. The instrumented batch took 0.623 / 0.695 ms.
  Parsing, marshaling, formatting and object construction outside it took
  0.085 / 0.207 ms. These are independently summarized distributions.
- V8 allocated 164.21 → 0.91 MiB per Prism and 89.98 → 0.57 MiB per
  Coast export. WASM memory is separate. It stayed at 1.44 MiB over
  1,000 warm calls and retained 2.88 MiB after a 256-scale batch.
  Fresh Node peak RSS after the first export fell from 82.2 to 58.9 MiB.
- WASM initialization took 0.676 / 0.902 ms. Cold package loading took
  4.53 → 3.54 ms median and first generation took 29.31 → 4.10 ms.
  One server startup took 113.0 → 114.4 ms and its first POST
  75.5 → 47.0 ms. Treat these two single observations as diagnostic.
- The 84,260-byte image compresses to 28,735 bytes gzip or 24,264 Brotli.
  It is embedded once in the JS graph. Compressed JS loaded by Chrome
  grew from 296.89 to 339.78 KiB on the dashboard, including prefetch,
  and 323.20 to 339.78 KiB on direct editor loads. Both fit the 350 KiB
  budget. The npm archive grew from 11,161 to 62,313 bytes. Counting
  all loaded CommonJS files, including the old external dependency,
  gzip size went from 53,894 to 55,612 bytes.
- Ordinary builds took 4.33 → 4.61 seconds median, including image
  verification. A separate source rebuild check took 0.77 seconds
  with Apple Clang and 0.60 seconds using WASI SDK 29 for both Clang
  and the linker. Pinning the linker alone left different Clang versions
  free to generate different bytes on Linux.
  Packing took 0.43 → 0.49 seconds. The optional Mac native replay
  executable is 459,456 bytes and stays outside shipped artifacts.

## Release checks

The two seeds passed **876,295 exact comparisons per runtime** on
Node 20.9 and 26.13 across 34 spaces. The second seed exposed a signed
zero in extended HSL saturation. The fix now has a permanent regression
test. The goldens and thresholds are unchanged. On those versions and
Node 24.24 Linux, 27 installed package and CLI cases, 512 generated
exports, two scales commands, 34 HTTP cases and 1,200 shadow migrations
matched their same-runtime references. All four dashboard copy formats
matched, including JSON and DTCG.

Blood passed 38 tests in development, release, guarded and sanitizer
runs and eight properties with 2,048 seeds each. The app passed 161
tests, four CLI tests and 42 existing browser checks. Chrome, Firefox
and WebKit each matched 111 ramps and seven editor states, reopened
saved data in both directions and passed ten navigation tests. The
settled Chrome dashboard and editor screenshots matched TypeScript.
Phone layouts were emulated. Physical phones and screen readers remain
untested.

The [API probe](release.test.mjs) observes the actual WASM palette call.
An independent trace of both local Next production servers on Node 20.9
and 26.13 recorded one call for Coast and none for an invalid request.
A clean Git preview instantiated the same bytes in Chrome and returned
exact Coast JSON. Changing the embedded image, source fingerprint or CSS
registry independently failed the build check. The 0.0.22 WASM SHA-256
is `df943201f150329443435873cdd61941bd7fa8f40e1cef76df78fa800593a199`.

The compiler is pre-alpha and pinned. Native replay differs on **208 of
8,261 fields** by at most 8.53 × 10⁻¹³. Swapping only the diagnostic
WASM instance's imports to macOS libm reproduced the native fields
exactly. The released image uses JS Math. A host that blocks WASM sees
recovery UI and retains its saved library. There is no runtime fallback.
A Git revert restores the previous build without a data migration.
No npm publication is part of this release.
