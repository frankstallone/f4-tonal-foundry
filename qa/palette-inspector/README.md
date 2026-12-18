# Palette editor review

12 December 2026. Target 10/10 on each of the three working views. Judge the live browser captures against the approved N1 key inspector, S2 chroma analysis, and a phone adaptation of the same workflow. The benchmark is a polished professional palette design tool. Visual scores are judgments. Browser checks cover interactions separately.

See the [toolbar follow-up](../palette-library/README.md#toolbar-follow-up) for the updated name styling, dashboard link and text-only export button. The captures below show the original review.

## Rubric

| Criterion        | 0                        | 1                                   | 2                                                                                                      |
| ---------------- | ------------------------ | ----------------------------------- | ------------------------------------------------------------------------------------------------------ |
| Palette accuracy | Wrong or missing palette | Recognizable data with errors       | Faithful Prism ramps, correct labels and meaningful measurements                                       |
| Comparison       | Cannot compare weights   | Requires tracing or wrapping        | Aligned, uninterrupted scales on one ruler. Analysis also aligns chroma with weight                    |
| Editing context  | No way to work           | Partial or unclear tools            | Clear selection, editable keys, discoverable actions and save. Analysis also shows the selected chroma |
| Legibility       | Broken or clipped        | Small, redundant or awkward details | Crisp text, readable values, contrast and hierarchy at the intended size                               |
| Visual craft     | Incoherent               | Competent with distractions         | Refined, deliberate composition true to the chosen direction                                           |

Use quarter points per criterion. A 10 is best in class, 9 is excellent with little to fix, 8 is polished with minor issues, 7 has a noticeable flaw, 6 is usable but rough, 5 distracts from the idea. Lower scores indicate serious problems. The phone may scroll a single grid horizontally with fixed names or adapt the orientation and show the inspector separately. Assess the phone captures as a single workflow.

Prism has eight scales in order. Primary is blue, Secondary is umber, Positive is green, Negative is red, Highlight is amber, Info and System are blue, and Neutral is gray. The shared weights are 000 025 050 075 100 150 200 250 300 350 400 450 500 550 600 650 700 750 800 850 900 950 999. Primary 550 has OKLCH coordinates 52.95%, 0.1609, 244.63°, CIE L\* 45.60, contrast on white 5.26 and black 3.99, and sRGB fallback #0070C1.

## Results

Two reviewers who did not build the editor scored each set of Chrome screenshots independently against the same rubric. Each reviewer saw the same benchmark, without the other reviewer's scores. Each cell below links to the screen and reports the lower total. The desktop captures are 1600 × 900. The phone captures are 390 × 844 with touch emulation. The earlier editor had no chroma chart, so its dark view is the baseline for analysis.

| View                         |                          Before |                      First build |                      Final build | Change                                                                                                             |
| ---------------------------- | ------------------------------: | -------------------------------: | -------------------------------: | ------------------------------------------------------------------------------------------------------------------ |
| Edit                         |            [5](before/edit.png) |           [9.75](first/edit.png) |             [10](final/edit.png) | One ruler replaces wrapped weights. The inspector shows OKLCH or CSS on demand.                                    |
| Chroma                       |     [4.25](before/analysis.png) |       [9.75](first/analysis.png) |         [10](final/analysis.png) | The selected point lines up with its swatch. One eyedropper and one hex copy action remain.                        |
| Phone                        |           [4](before/phone.png) |           [9.5](first/phone.png) |            [10](final/phone.png) | Scales run down the screen with staggered headings. The inspector keeps the selection and shows the gamut warning. |
| Phone detail, included above | [Sidebar](before/inspector.png) | [Inspector](first/inspector.png) | [Inspector](final/inspector.png) | The selected key has a full-width picker and editable channels.                                                    |

These are visual judgments of rendered states. The final production screenshots matched the reviewed files byte for byte. Both reviewers gave each final screen 2 points per criterion.

| View   | Round  | Accuracy | Comparison | Editing context | Legibility | Visual craft |
| ------ | ------ | -------: | ---------: | --------------: | ---------: | -----------: |
| Edit   | Before |     1.75 |       0.75 |               1 |       0.75 |         0.75 |
| Edit   | First  |        2 |          2 |               2 |       1.75 |            2 |
| Chroma | Before |      1.5 |        0.5 |            0.75 |       0.75 |         0.75 |
| Chroma | First  |        2 |          2 |               2 |          2 |         1.75 |
| Phone  | Before |      1.5 |        0.5 |            0.75 |        0.5 |         0.75 |
| Phone  | First  |        2 |          2 |               2 |       1.75 |         1.75 |

## Verification

The [editor browser tests](check.mjs) compare all 200 Prism colors with the dashboard and check ruler and graph positions within one CSS pixel. They also exercise keyboard and touch input, a drag, the scale menu, OKLCH and CSS edits, invalid input, saving, reopening, preview settings and all four export actions. The tests capture clipboard payloads in the page. They leave the system clipboard alone.

The default grid fits at tested widths from 360 to 1600 pixels. At 320 pixels, extra scales scroll sideways with the ruler pinned. The phone chart also scrolls horizontally with fixed scale names. The tests use isolated Chrome profiles. Touch emulation does not verify a physical phone.

The [two-tab checks](../two-tab-palettes.mjs) exposed a race in the existing library write path. In a separate stress run, both tabs sometimes read the same old local storage value despite the Web Lock. Two of 12 queued save pairs lost a draft. Waiting one zero-delay timer turn still lost one of 40 pairs. Giving the previous write 16 ms to propagate before reading retained both drafts in all 60 subsequent pairs. This adds a short delay inside the lock for saves and deletes. It reduces the observed risk without guaranteeing storage propagation in every browser. A pending operation checks for cancellation again before it reads. The record format is unchanged.

The local production build passed lint, TypeScript, formatting, all 93 Vitest tests, the five editor browser tests and all 18 two-tab tests. The installed Next.js was 16.3.0. The manifest specifies 16.5.0. No packages were changed.

### Performance

Chrome 159, five fresh contexts per route with 4× CPU throttling at 1440 × 900. Medians use the [existing performance budgets](../performance/README.md). The performance target is 8/10 per route. Initial JavaScript and the longest startup task earned partial credit on both routes.

| Route     | Preview ready | Initial JS |    Fonts | Longest task |  Update | Performance |
| --------- | ------------: | ---------: | -------: | -----------: | ------: | ----------: |
| Dashboard |      405.5 ms |  262.4 KiB | 36.6 KiB |       137 ms | 26.8 ms |        8/10 |
| Editor    |        467 ms |  275.1 KiB | 36.6 KiB |       129 ms | 40.4 ms |        8/10 |

### Repeat the checks

Run the production app and use the preview origin for each browser script. Use an installed Chrome and Playwright Core. If Playwright Core lives outside the repository, set `PLAYWRIGHT_CORE` to the absolute path of its `index.mjs`.

```sh
npm run lint
npm test
npm run build
npx tsc --noEmit
npm run start -- --hostname 127.0.0.1 -p 3287
```

In another terminal, run the browser scripts one at a time.

```sh
node qa/palette-inspector/check.mjs http://127.0.0.1:3287
node qa/two-tab-palettes.mjs http://127.0.0.1:3287
node qa/performance/browser.mjs http://127.0.0.1:3287
```
