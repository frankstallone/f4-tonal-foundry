# Editing a palette in Blood

These measurements predate the [normal Blood build](RELEASE.md).
The release fixes the signed-zero discrepancy found in this preview.

[Try the Blood preview](https://f4-tonal-foundry-orj5hnrz9-frankstallonedevs-projects.vercel.app/dashboard) ·
[Review the deployed changes](https://github.com/frankstallone/f4-tonal-foundry/compare/e48a933...d3adf89) ·
[Reproduce the measurements](REPRODUCE.md#compare-two-blood-builds)

The hosted editor
became usable **3.0× faster** on the first click and **5.9× faster** on
a repeat. Under throttling, the first feedback frame came **10.8× faster**.
The editor itself opened **2.8× faster**. The new Blood engine generated
Prism **1.14× faster** than the previous Blood engine.

## What a click costs

Each row compares [previous Blood](https://f4-tonal-foundry-44ldvtgz1-frankstallonedevs-projects.vercel.app/dashboard)
(`e48a933`) with the preview above (`d3adf89`). Medians in milliseconds
come from [seven fresh Chrome contexts per condition](results/navigation.ndjson).
Each opened Prism, edited the hue, cancelled and reopened the editor.

| Hosted Edit                         | First feedback frame | Usable editor | Speedup to usable | All 200 swatches |
| ----------------------------------- | -------------------: | ------------: | ----------------: | ---------------: |
| First click                         |         135.1 → 18.8 |  115.3 → 38.8 |             2.97× |     140.4 → 38.8 |
| Repeat                              |           73.7 → 0.9 |   73.1 → 12.4 |             5.90× |      76.5 → 12.4 |
| Throttled first click               |         306.0 → 28.3 | 301.0 → 107.5 |             2.80× |    325.5 → 107.5 |
| Throttled repeat                    |          146.9 → 3.9 |  143.4 → 47.4 |             3.03× |     159.3 → 47.5 |
| Throttled, before prefetch finished |         304.7 → 27.3 | 300.7 → 218.0 |             1.38× |    326.0 → 218.6 |

Feedback is the first animation frame with a visible response, including
the pressed button. This measures a paint opportunity. The physical
display can refresh later. Usability starts at the live route's enabled
name and hue controls. Each trial required a keyboard change to update
the grid. The read-only preview never counts as usable.

Chrome 159 ran at 1440 × 900. Throttling used 4× CPU, 100 ms CDP latency,
1.5 MB/s down and 0.75 MB/s up. The script allowed 900 ms before Edit
and 450 ms before repeating. With no timed wait, finding and clicking the
button took 101 → 89 ms after dashboard readiness. Samples are small.
The slowest normal first click took 516.3 → 40.6 ms. Server warmth and
network conditions can vary.

- **After prefetch**, all 14 first clicks needed zero additional editor
  route or script requests. Previously each needed a route response and
  two scripts. Only the selected route warms. Prefetch creates no draft.
- **During prefetch**, Next issued two overlapping route requests per
  click. There was one navigation and no extra script fetch. The shell
  appeared at 114.7 ms. The first iteration still needed the scripts
  and regressed to 324 ms usable. Sharing one workspace client entry
  brought that down to 218 ms.
- **Earlier loading has a cost.** Dashboard JS rose from 319.54 to
  339.70 KiB. Editor JS fell from 345.86 to 339.70 KiB. Both meet the
  350 KiB partial budget. Dashboard and editor kept their 9/10 and 8/10
  scores. Hosted dashboard readiness was 265.0 → 263.7 ms normally
  and 780.7 → 797.7 ms throttled. On unthrottled loopback the first controls
  appeared later, 23.1 → 38.6 ms, but the complete grid appeared sooner,
  49.1 → 38.7 ms.

## What changed inside Blood

The [matched trials](results/revisit.ndjson) compared `e48a933` with
`36358f9`. Only the mobile opening footer and its tests changed afterward.
The trials use identical full outputs,
15 warmups and 45 samples. Each cell is the median of three trial medians
or three p95s in ms. The four engine rows use the interleaved harness.
Separate processes measure throughput and the three Coast entry points.

| Operation               | Previous Blood, median / p95 | Current Blood, median / p95 | Median speedup |       Calls/s |
| ----------------------- | ---------------------------: | --------------------------: | -------------: | ------------: |
| sRGB key                |                0.115 / 0.159 |               0.108 / 0.146 |          1.06× | 8,551 → 9,157 |
| Prism, eight scales     |                0.788 / 0.856 |               0.690 / 0.823 |          1.14× | 1,250 → 1,407 |
| P3 key                  |                0.221 / 0.247 |               0.181 / 0.195 |          1.22× | 4,385 → 5,358 |
| Dense Info              |                0.216 / 0.258 |               0.196 / 0.240 |          1.10× | 4,499 → 5,061 |
| npm                     |                0.493 / 0.589 |               0.426 / 0.503 |          1.16× | 1,982 → 2,306 |
| HTTP and JSON, loopback |                1.345 / 1.650 |               1.233 / 1.468 |          1.09× |     719 → 794 |
| CLI with startup        |              35.398 / 36.908 |             35.136 / 37.274 |          1.01× |   28.2 → 28.4 |

Sampling and OKLab → XYZ still lead the CPU profile. Ordered ramps use
binary search with the first rounded tie. Reversals, including those
introduced by gamut mapping, use the original scan. Terminal refinement
keeps every candidate and skips only distances that cannot affect a
further subdivision. Reusing D65 coordinates and batch viewing conditions
reduced Prism's host math calls from 46,202 to 42,671. Coast now reuses
fresh opaque OKLCH strings and makes 12 extra conversions instead of 100.

Prism's instrumented WASM call took 0.695 → 0.618 ms. The rest of the
operation took 0.080 → 0.083 ms, already about the entire 0.079 ms target
for another 10×. Wire size stayed at 48,952 bytes. WASM memory stayed at
1.44 MiB over another 1,000 calls. The module grew from 82,311 to 84,239
bytes (27,917 → 28,732 gzip) and initialization took 0.624 → 0.739 ms.
CLI p95 also increased.

## Selection and editing

At 4× CPU, dashboard keyboard selection updated the grid in 3.5 → 2.5 ms.
Switching scales in the editor took 10.6 → 9.5 ms. Twelve selections
between unchanged rows avoided 24 ramp builds and reduced requested
bridge storage from 153,936 to 1,632 bytes. The cache lives only in the
mounted editor and is keyed by immutable keys and output space. Twelve
real hue changes still caused twelve palette calls.

Two-frame medians barely moved. Pointer hue edits took 16.7 → 16.6 ms,
keyboard edits 32.4 → 32.4 ms and CSS input 26.6 → 27.1 ms. Switching
among 80 palettes took 25.5 → 25.7 ms without throttling. Opening that
list involved about 1,000 DOM nodes and zero Blood calls. Faster math
has limited effect on layout, style and frame scheduling.

## Compared with TypeScript

In a separate [clean build comparison](results/release.ndjson) against
`310e83b`, Prism took 30.100 / 33.739 → 0.726 / 0.765 ms, a **41.46×**
median gain. The npm, HTTP and CLI medians improved 38.63×, 13.20× and
1.81×. Dragging hue updated the grid in 17.6 → 3.8 ms and reached the
second frame in 24.1 → 16.6 ms. Building took 3.96 → 4.44 s and the
npm archive grew from 11,161 to 62,068 bytes. The [earlier report](README.md)
documents the first port. All comparisons used the same 14-core M4 Pro
Mac mini, Node 26.13.1 and lockfile.

## Verification and limits

The preview's WASM digest matched the local build. The API returned
byte-identical Coast JSON. Chrome, Firefox and WebKit passed ten
navigation checks each locally and on Vercel, including held and aborted
responses, keyboard, touch emulation, new and shared drafts, stale IDs,
Back, Save and Cancel. At six widths the shell and editor had identical
grid geometry. Screenshots of the settled dashboard and editor matched
the previous Blood build. Physical phones and screen readers remain
untested.

The first corpus passed 438,170 exact checks on each of Node 20.9 and
26.13. A second seed subsequently exposed one **signed zero** discrepancy
in this preview's HSL saturation for `color(lab-d65 360 0 0)`. This
snapshot required a correction before release. Native replay also remains
unsuitable for replacement. macOS libm differed in 208 of 8,261 raw
fields, up to 8.53 × 10⁻¹³. The WASM build uses JS Math. It has no
automatic fallback when WASM is blocked.
