# Original Blood experiment on the Mac mini

The [current engine](../../blood/README.md) ships in the normal build.
This report records the original experiment and decision at the time.
See the [follow-up measurements](NAVIGATION.md) for editor navigation
and a second round of engine optimization.

**Keep TypeScript in production. Continue the local WASM experiment.**
Blood 0.0.22 generated a complete Prism palette **37.1× faster**. In the
editor, a hue drag reached the second animation frame 8.1 ms sooner.
Keyboard edits still took 32.4 ms. The package grew, clients need
synchronous WASM, and native numerical parity is incomplete.

Blood handles conversions across 34 spaces, gamut mapping, interpolation,
swatches, weights, palettes, WCAG, APCA and the other lightness metrics.
The [adapter](../../blood/README.md#numerical-boundary)
tokenizes CSS, formats output and supplies host math functions. No
TypeScript color calculations run on the measured Blood path.

[Run the app](../../blood/README.md) ·
[Reproduce the checks](REPRODUCE.md) ·
[Pre-edit data](results/before.ndjson) ·
[Paired runs](results/mac-mini.ndjson) ·
[Repeat run](results/repeat.ndjson) ·
[Verification](results/checks.ndjson)

## Matched timings

Times are **median / p95 in milliseconds**. Speedups divide TypeScript
time by Blood time before display rounding. The four engine workloads
return full objects with CSS, hex, flags, weights and metrics. All public
paths use [Coast](coast.mjs), four scales with five keys.

| Workload                   |      TypeScript |      Blood WASM | Speedup, median / p95 | Calls/s, TS → Blood |
| -------------------------- | --------------: | --------------: | --------------------: | ------------------: |
| sRGB, one key              |   4.327 / 4.726 |   0.151 / 0.172 |       28.66× / 27.48× |         235 → 8,571 |
| Prism, eight scales        | 30.122 / 33.382 |   0.811 / 0.899 |       37.14× / 37.13× |        33.8 → 1,245 |
| Display P3, one key        |   8.652 / 9.462 |   0.233 / 0.254 |       37.13× / 37.25× |         117 → 4,420 |
| Dense Info, ΔE 0.25        |   7.571 / 8.049 |   0.218 / 0.243 |       34.73× / 33.12× |         134 → 4,527 |
| npm generatePalette        | 16.137 / 18.232 |   0.501 / 0.579 |       32.24× / 31.46× |        61.4 → 1,956 |
| HTTP POST and JSON read    | 17.724 / 19.280 |   1.408 / 1.745 |       12.58× / 11.05× |          53.3 → 690 |
| CLI, new process and stdin | 63.265 / 65.088 | 35.383 / 37.044 |         1.79× / 1.76× |         15.8 → 28.1 |

The [existing harness](../performance/engine.mjs) alternated order after
15 warmups and recorded 45 samples. The table shows the median of three
trial medians and of three p95s. Throughput uses separate, single-engine
runs. HTTP is sequential on loopback. CLI times include process startup.

Before editing, three standalone runs on the same Mac mini gave sRGB
4.256 / 4.543 ms, Prism 29.445 / 32.309 ms, P3 8.419 / 8.914 ms and Dense
Info 7.401 / 8.986 ms. Ratios use the interleaved reference. A second
clean run after the development server fix measured 29.64×, 36.93×,
37.11× and 34.83× respectively. No MacBook Air data enters either run.

## Editor and dashboard

Chrome ran at 4× CPU throttling and 1440 × 900, with three trials of 15
warmups and 45 edits per control. Grid time ends at a style change. Two
animation frames give a proxy for a paint opportunity. The pointer stayed
down between updates. Every edit produced matching colors.

| Edit                 |        Grid, TS → Blood |    Two frames, TS → Blood | Median speedup, grid / frames |
| -------------------- | ----------------------: | ------------------------: | ----------------------------: |
| Hue slider, pointer  | 17.6 / 30.7 → 3.9 / 4.5 | 24.5 / 37.0 → 16.4 / 18.2 |                 4.51× / 1.49× |
| Hue slider, keyboard | 16.5 / 19.5 → 3.7 / 4.4 | 32.4 / 34.4 → 32.4 / 34.3 |                 4.46× / 1.00× |
| CSS field            | 23.6 / 38.3 → 4.7 / 5.8 | 34.3 / 49.7 → 26.8 / 29.0 |                 5.02× / 1.28× |

Across five fresh contexts per route, preview readiness improved from
505.7 to 361.3 ms on the dashboard and from 553.5 to 402.5 ms in the editor.
Their longest tasks fell from 158 to 63 ms and 140 to 118 ms. Screenshots
matched byte for byte. Initial JavaScript grew about 22.7 KiB on each
route, to 319.54 and **345.86 KiB**. The editor has 4.14 KiB left under
the 350 KiB partial budget. Dashboard and editor scores moved from
8/10 and 8/10 to 9/10 and 8/10.

The unthrottled 80-palette library opened the first selection in 40.4 →
30.0 ms. Warm switches took 23.75 / 32.1 → 25.05 / 31.1 ms. The median
was 5.5% slower. The trial ranges overlapped across five runs with
12 switches each, so there is no clear win here.

## Costs and bottlenecks

- **CPU.** Matrix multiplication took 43.4% of pre-edit CPU samples
  and 45.6% in the warm reference. Interpolation sampling and OKLab → XYZ
  led the WASM profile. Prism made one palette call and 46,202 host math
  calls. The raw-string hooks never ran on timed workloads.
- **Transfer.** The embedded 82,311-byte image compresses to 27,917 bytes
  gzip or 23,746 Brotli. The npm tarball grew **11,161 → 60,386 bytes**.
  Including loaded dependencies, CommonJS gzip bytes went from 53,894 to
  53,772 and Brotli from 44,047 to 46,951. Color.js remains installed
  but is absent from the experimental runtime graph.
- **Build and startup.** Clean builds took 3.84 → 4.39 seconds including
  staging. Blood compilation and linking took 492 ms. Cold package load
  took 4.485 / 4.849 → 3.542 / 4.014 ms. First calls took 29.094 / 30.152 →
  4.312 / 4.584 ms. WASM initialization alone took 0.611 / 0.726 ms.
- **Bridge and memory.** An instrumented Prism call spent a median
  0.698 ms in the batch and 0.076 ms outside, including parsing, packing
  and formatting. V8 allocation volume fell from 164.19 to 0.92 MiB per
  call. WASM linear memory separately held at 1.44 MiB through another
  1,000 calls and retained 2.88 MiB after a 256-scale batch. Cold Node
  peak RSS fell from 82.2 to 58.9 MiB. [See all counters](REPRODUCE.md#reading-memory-startup-and-crossing-counts).

## Replacement decision

Reference `310e83b`, experiment `b61b396` and confirmation `3e19a87` used
the same lockfile on one 14-core M4 Pro Mac mini with 64 GiB RAM, macOS
27.2.1, Node 26.13.1, Next 16.5.0 and Chrome 159. All six Blood release
builds at optimization level 3 produced the same WASM digest.

- Node 20.9.0 and 26.13.1 each passed 438,170 exact differential checks,
  including rejected inputs. The original harness also compared 160 scales
  and five Prism configurations before each paired trial. No existing
  golden, threshold or numerical tolerance changed.
- Both builds passed 159 TypeScript tests and four CLI tests. Blood passed
  32 tests, including seven properties with 2,048 seeds each, plus guard
  and sanitizer runs. Installed library and CLI cases, the scales command,
  34 HTTP checks, app exports and 1,200 CSS shadow migrations matched.
- Chrome, Firefox and WebKit each matched 111 ramps and seven live editor
  states. Saves reopened across builds in both directions. All 42 existing
  Chrome inspector, library and two-tab tests passed. The CLI preview
  opened locally with 100 swatches. All four copy actions matched,
  including on the default TypeScript rollback build.
- **No fallback.** When Chrome blocked WASM, the standard editor worked.
  The experiment showed the recovery screen and logged a WASM diagnostic.
  The saved library stayed intact and reopened under normal policy.
  Rollback means running the standard build. Node also fails explicitly
  if WASM is unavailable.
- **Native parity failed.** The optional C replay found 208 unequal fields
  out of 8,261, all coordinates or metrics, with maximum absolute error
  8.53 × 10⁻¹³. Display values, weights, hex and flags matched. In a
  [separate control](REPRODUCE.md#isolate-the-native-rounding-differences),
  changing only the WASM math imports from JS Math to macOS libm reproduced
  all 8,261 native values exactly. The app retains JS Math for parity with
  TypeScript. Native timings exclude the public adapters and appear only
  in the raw data.

Keep this build opt-in. A rollout would need a supported policy for hosts
that block WASM, a bundle budget decision, and repeatable parity on target
devices after every pre-alpha toolchain change. These local checks cover
desktop browsers and emulated phone layouts. They do not establish results
on physical mobile devices, deployed servers or every CSS string.
