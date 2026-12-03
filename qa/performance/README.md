# Tonal Foundry performance scorecard

December 3, 2026. The target is at least 8/10 **in each area**. The benchmark is the production app on the same Apple M5 against the same workloads at commit `fa8a85f`. The scores are judgments about acceptable budgets. Measurements determine the points.

| Area           | Baseline |                    Final |
| -------------- | -------: | -----------------------: |
| Dashboard      |        5 |                        8 |
| Editor         |        3 |                        8 |
| Saved library  |        2 |                       10 |
| Palette engine |        2 | 8 standalone, 6–8 paired |

The dashboard and editor first reached 7 after cutting startup work and font downloads. Deferring the editor ramps and further reducing generation cost brought both to 8. Two investigators measured the library and engine separately. A third ran the browser benchmarks and integration checks. The library investigator independently checked the browser scoring against the recorded budgets.

## Browser routes

Each criterion earns 2 points within the full budget, 1 within the partial budget and 0 above it. Score the median of five fresh desktop Chrome contexts per route. The two routes use the same thresholds.

| Criterion            |     Full |  Partial | Measurement                                                                                                                              |
| -------------------- | -------: | -------: | ---------------------------------------------------------------------------------------------------------------------------------------- |
| Preview ready        | 1,000 ms | 2,500 ms | Next frame after all eight scale grids appear. The editor also requires an enabled Save button.                                          |
| Initial JavaScript   |  250 KiB |  350 KiB | Sum of encoded JavaScript response bodies before opening a control.                                                                      |
| Initial fonts        |   50 KiB |   90 KiB | Sum of encoded WOFF2 response bodies.                                                                                                    |
| Longest startup task |   100 ms |   200 ms | Longest observed main-thread task through 500 ms after preview and font readiness.                                                       |
| Preview update       |   100 ms |   200 ms | Input event to two frames after a grid mutation. Change the dashboard contrast to WCAG21 or replace the first editor key with `#ee1199`. |

| Route and build     |    Ready | JavaScript |    Fonts | Longest task | Update | Score |
| ------------------- | -------: | ---------: | -------: | -----------: | -----: | ----: |
| Dashboard, baseline | 1,345 ms |  269.5 KiB | 87.8 KiB |     1,137 ms |  32 ms |     5 |
| Dashboard, final    |   393 ms |  269.8 KiB | 36.6 KiB |       135 ms |  27 ms |     8 |
| Editor, baseline    | 1,718 ms |  329.3 KiB | 87.8 KiB |       207 ms | 211 ms |     3 |
| Editor, final       |   509 ms |  329.5 KiB | 36.6 KiB |       112 ms |  45 ms |     8 |

![Production dashboard and editor captures from the baseline, first round, and final build with median preview times](browser-rounds.webp)

The images show the settled interface for each run. The baseline and final PNG captures matched byte for byte on both routes. The labels give five-run medians.

Chrome 158 ran headless at 1440 × 900 with 4× CPU slowdown and a local, unthrottled network. All measurements use the eight-scale Prism fixture. Ready times include server response, transferred resources, client work and a frame opportunity. Two animation frames approximate paint. These runs do not measure production network latency or field Core Web Vitals.

The editor now resolves the route's palette before generating any swatches, lets React schedule the eight ramps separately, and reuses them when only a scale name changes. An on-demand picker trial added a first-open delay. Restoring the original picker brought the median from 342 ms in the trial to 89 ms in the final build, compared with 97 ms at baseline across three cold opens. Both routes request only the Roboto font used by the interface.

## Saved palette library

An 80-record library with eight scales per record exercises selection, rendering and export. The warm workload alternates between two records 12 times. The dashboard retains the current and previous previews. Selecting a third distinct record can require generation again.

| Criterion                                        | 2 points                                                          | 1 point                |                        Before |     After |
| ------------------------------------------------ | ----------------------------------------------------------------- | ---------------------- | ----------------------------: | --------: |
| Cold palette builds for a saved selection        | ≤1                                                                | 2                      |                             3 |         1 |
| Builds over 12 warm switches                     | 0                                                                 | 1–6                    |                            12 |         0 |
| Warm generation p95                              | ≤8 ms                                                             | ≤16.7 ms               |                      265.4 ms |      0 ms |
| Sidebar row renders, contrast change / selection | 0 / ≤2                                                            | ≤80 / ≤80              |                        0 / 80 |     0 / 2 |
| New ID allocation                                | Correct for 150,000 records in one pass with constant extra space | Correct for 80 records | Large input raised RangeError | ID 150001 |

Larger costs or failed normal workloads earn 0. The library scored **2 → 10**. Chromium coverage counted function executions separately from elapsed-time runs. The portable browser check uses real clicks and compares both the swatch grid and the complete JSON export after revisits. Its unthrottled p95 time from click to painted preview fell from 232.2 ms to 32.0 ms. The first uncached switch fell from 214.4 ms to 34.8 ms. Timing changes depend on both the engine and the dashboard.

## Palette generation

For each workload, both the median and p95 must meet a band. Times are milliseconds. Each timing row earns 2 points for the full band, 1 for partial and 0 otherwise. Output fidelity earns 2 for passing the existing golden tests and matching the baseline over at least 100 complete results, 1 for either check, and 0 for neither.

| Workload                 | Full median / p95 | Partial median / p95 |   Baseline paired |    Final paired | Final standalone |
| ------------------------ | ----------------: | -------------------: | ----------------: | --------------: | ---------------: |
| Single sRGB key          |             4 / 8 |               8 / 16 |   36.267 / 42.626 |   4.147 / 4.832 |    3.683 / 4.055 |
| Eight-scale Prism        |           16 / 32 |              32 / 64 | 242.102 / 253.821 | 28.289 / 31.055 |  25.425 / 27.932 |
| Single Display P3 key    |             4 / 8 |               8 / 16 |   69.961 / 83.764 |   8.123 / 9.663 |    7.367 / 8.488 |
| Five-key Info at ΔE 0.25 |            8 / 16 |              16 / 32 |   56.059 / 66.890 |   7.024 / 8.851 |    6.455 / 7.030 |

The table reports the median of each statistic across three runs. All three standalone runs reached **8/10**. The paired runs scored **8, 6, 6** against the same budgets. Single-key sRGB and P3 crossed their 4 ms and 8 ms median thresholds in two paired runs. The matched runs still showed 8.0–8.7× speedups on all four workloads. Further changes to the interpolation algorithm would require independent color-fidelity validation.

The engine benchmark uses Node 26.13.1, 15 warmups and 45 timed calls per workload. It alternates baseline and updated execution order. The scorer checks every field of 160 generated scales and five complete palettes across empty, transparent, opaque, wide-gamut, multiple-key, and sparse interpolation inputs. Independent application calls still compute their own results. The engine reuses candidate lightness during a single scale build and retains its updated value after gamut mapping.

## Behavior checks

All 71 tests, lint and the production build passed. Desktop and mobile browser flows covered creation, editing, invalid key validation, keyboard color picking, focus restoration, saving and reopening. Library checks covered legacy storage migration, shared P3 palette import, saving, cached JSON export and mode changes. A malformed shared color reached the route error boundary and recovered through its dashboard action.

## Reproduce

Install locked dependencies with `npm ci`. Run `npm run build` and `npm start`. The browser scripts use an installed Chrome and Playwright Core. If Playwright Core is installed outside the project, set `PLAYWRIGHT_CORE` to its absolute `index.mjs` path.

```sh
node qa/performance/browser.mjs http://localhost:3000 /tmp/tonal-captures
node qa/performance/library.mjs http://localhost:3000
node --import tsx qa/performance/engine.mjs /path/to/baseline-checkout
npm test
npm run lint
```

Build the baseline checkout with its locked dependencies to repeat the browser comparison. Run the same benchmark scripts against both servers. Omit the baseline path to measure the engine alone. Run the engine tests alongside it to check the correctness criterion. The browser budget check exits with a failure if either route scores below 8. Compare multiple runs on an idle machine for changes close to a threshold.
