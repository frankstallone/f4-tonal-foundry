# Palette library review

12 December 2026. All eight working views reached the standing **10/10 visual target for each view**. None started at the target. The mean rose from 6.125 to 10.

## Toolbar follow-up

After the visual review, the brand became a dashboard link. **Create palette** now sits at the right edge and **Edit palette** has an outline. The tonal guide and export controls use text. Compact headers say **Tones**. The dashboard and editor use the same palette name style. The app now places every toast at the top center.

See the updated [dashboard](toolbar/dashboard.png), [library](toolbar/library.png), [editor](toolbar/editor.png), [chroma chart](toolbar/analysis.png), [phone dashboard](toolbar/phone.png), [phone editor](toolbar/editor-phone.png) and [toast](toolbar/toast.png). The browser checks cover these revisions. The scores and captures below document the earlier design review.

## Evidence

Two reviewers who did not build the interface independently scored captures against the approved [editor](../palette-inspector/final/edit.png), [chroma view](../palette-inspector/final/analysis.png) and [phone grid](../palette-inspector/final/phone.png). They received anonymized sets, the same rubric and the Prism values. Each score is the lower of the two judgments, with no rounding. The browser checks below measure behavior separately.

| View                |                           Before |                           First |                           Second |                           Third |                           Final | Main change                                                                                                                    |
| ------------------- | -------------------------------: | ------------------------------: | -------------------------------: | ------------------------------: | ------------------------------: | ------------------------------------------------------------------------------------------------------------------------------ |
| Dashboard           |     [5.75](before/dashboard.png) |      [9.5](first/dashboard.png) |       [10](second/dashboard.png) |       [10](final/dashboard.png) |       [10](final/dashboard.png) | The top bar leaves room for the full weight ruler. The selection bar identifies the fallback and gives both contrast readings. |
| Tonal categories    |          [5.5](before/guide.png) |          [9.5](first/guide.png) |         [9.75](second/guide.png) |         [9.75](third/guide.png) |           [10](final/guide.png) | The five groups, L\* targets and weights now share the swatch columns. The target and measured lightness are distinct.         |
| Shared preview      |        [4.75](before/shared.png) |        [9.25](first/shared.png) |          [10](second/shared.png) |          [10](final/shared.png) |          [10](final/shared.png) | The link indicator and **Edit a copy** distinguish the preview from a saved palette. Dark swatches have distinct edges.        |
| Library             |       [6.25](before/library.png) |       [9.75](first/library.png) |         [10](second/library.png) |         [10](third/library.png) |         [10](final/library.png) | Search and key colors replace a permanent list. Separate headings distinguish shared and saved palettes.                       |
| Phone               |         [4.75](before/phone.png) |         [7.25](first/phone.png) |          [9.5](second/phone.png) |           [10](final/phone.png) |           [10](final/phone.png) | Staggered names, a vertical ruler and a labeled **Inspect** action keep all eight scales visible.                              |
| Phone library       | [Menu](before/phone-library.png) | [Menu](first/phone-library.png) | [Menu](second/phone-library.png) | [Menu](third/phone-library.png) | [Menu](final/phone-library.png) | The phone score covers both captures. The popup is centered and identifies the selected palette.                               |
| Unavailable palette |    [7.5](before/unavailable.png) |   [9.75](first/unavailable.png) |     [10](second/unavailable.png) |     [10](final/unavailable.png) |     [10](final/unavailable.png) | The instructions cover saved and shared palettes. A single link leads to the dashboard.                                        |
| Missing page        |       [7.25](before/missing.png) |         [10](first/missing.png) |         [10](second/missing.png) |         [10](final/missing.png) |         [10](final/missing.png) | One way back replaces two links to the same place. The interrupted scale identifies the missing page.                          |
| Load failure        |         [7.25](before/error.png) |         [9.75](first/error.png) |           [10](second/error.png) |           [10](final/error.png) |           [10](final/error.png) | The warning scale, retry action and dashboard link clarify the recovery options.                                               |

Chrome captured the production build at 1600 × 900 and 390 × 844 with touch emulation. The shared preview and missing page use dark mode. The shared preview opens a Prism link alongside four example palettes saved in an isolated browser profile. Before the change, the library was always open on desktop. The failure screen uses deliberately malformed local data in a test context. The repairable key case has a separate browser test.

The first review caught truncated scale names on the phone, ambiguous hex values, low contrast along dark swatch edges, an undersized library popup and awkward line breaks in two recovery views. The second review led to a labeled Inspect button, a centered phone library and a label for the weight row. Both reviewers then saw that label sitting above its numbers. Measurement confirmed a six-pixel offset. The last change aligned their centers. The final review covered the three captures that differed and the phone grid. The other captures were byte-identical to the third round and share the same files.

## Rubric

Score each criterion from zero to two in quarter points. Ten is exemplary, nine is excellent, eight is polished with minor issues, seven has a noticeable flaw, six is usable but rough, and five is distracting. Scores below five indicate substantial problems.

| Criterion              | 0          | 1                            | 2                                                                                  |
| ---------------------- | ---------- | ---------------------------- | ---------------------------------------------------------------------------------- |
| Fidelity to the editor | Unrelated  | Partly related               | The top bar, four-bar mark, type, surfaces, spacing and controls form one product. |
| Information            | Misleading | Incomplete or hard to find   | Accurate palette data, measurements and guidance.                                  |
| Task clarity           | Lost       | Ambiguous next step          | The current context, action and recovery path are clear.                           |
| Legibility             | Broken     | Crowded, small or misaligned | Readable at the stated size with strong contrast and hierarchy.                    |
| Visual craft           | Incoherent | Competent with distractions  | Precise and deliberate composition.                                                |

Prism has eight scales and 25 weights. Primary 550 is an anchor outside sRGB. Its OKLCH coordinates are 52.95%, 0.1609 and 244.63°. Its CIE L* target is 45, its measured L* is 45.60, contrast is 5.26∶1 on white and 3.99∶1 on black, and its sRGB fallback is #0070C1. A menu may cover the canvas while open. A phone may transpose the grid or scroll with fixed labels.

## Higgsfield references

Each original was judged against its intended task. The two models supplied visual ideas. The app calculates all colors, labels and measurements with its existing engine. The scores below describe the original generations. The large reference files and prompt gallery remain local design materials.

| Image                               | Visual score | What informed the implementation                                                                                                  |
| ----------------------------------- | -----------: | --------------------------------------------------------------------------------------------------------------------------------- |
| S1 · Seedream 5.0 Pro · Dashboard   |         8.25 | The separated swatches and output labels made the scales easy to scan. The generated text lost part of a contrast label.          |
| N1 · Nano Banana 3 High · Dashboard |         8.75 | The selection bar put both contrast readings in reach. The mark and the hue of Positive drifted from the editor.                  |
| S2 · Seedream 5.0 Pro · Library     |         7.75 | Search looked natural in the top bar. The menu mixed shared and local palettes and several scale names disappeared.               |
| N2 · Nano Banana 3 High · Library   |         8.25 | Grouping by source and showing the key colors made saved palettes recognizable. The extra action and gamut label were misleading. |
| S3 · Seedream 5.0 Pro · Phone       |         7.25 | Staggered names made room for eight scales. The generated ruler skipped weights and repeated 550.                                 |
| N3 · Nano Banana 3 High · Phone     |         8.25 | The bottom row put the copy action within reach. The gamut label was wrong and the footer was crowded.                            |

## Automated checks

- [Dashboard checks](check.mjs) compare the position of every swatch to its ruler across 11 widths from 320 to 1600 CSS pixels. They check for clipped names, document overflow, and alignment within one pixel. They verify the selected target, both contrast readings, touch and keyboard selection, search, shared copies, all four export actions, invalid key repair and recovery.
- [Editor checks](../palette-inspector/check.mjs) compare all 200 swatches with the editor. The approved desktop, chroma, phone and phone inspector captures matched a fresh capture byte for byte. [Two-tab tests](../two-tab-palettes.mjs) verify saved data, isolated drafts, conflicts and retries through the top bar.
- The 390 × 844 grid fits the entire Prism palette. At smaller sizes the grid scrolls inside the workspace. Long custom names can truncate in the header. The palette menu shows the full name. Phone captures use desktop Chrome touch emulation. A physical phone was not tested.

## Performance

The [existing performance budgets](../performance/README.md) are separate from the visual ratings. Chrome 159 ran five fresh 1440 × 900 contexts per route with 4× CPU slowdown on a local server. Both routes met the 8/10 minimum. The JavaScript transfer and longest task earned partial credit.

| Route     |    Ready | JavaScript |    Fonts | Longest task |  Update | Score |
| --------- | -------: | ---------: | -------: | -----------: | ------: | ----: |
| Dashboard | 433.3 ms |  282.6 KiB | 36.6 KiB |       142 ms | 26.7 ms |  8/10 |
| Editor    | 478.8 ms |  279.3 KiB | 36.6 KiB |       124 ms | 40.9 ms |  8/10 |

The 80-record test verified the swatches and JSON export on return visits. The first switch took 49.6 ms and the 12 warm switches had a p95 of 28.5 ms. Each measurement runs from the option click through two animation frames and excludes the time to open the menu. Timing varies by machine and load.

## Reproduce

The tested installation uses Next.js 16.3.0. The manifest specifies 16.5.0. The dependency files were unchanged. Run the following with Chrome and Playwright Core available. Set `PLAYWRIGHT_CORE` to its external `index.mjs` if needed.

```sh
npm run lint
node_modules/.bin/tsc --noEmit
npm test
npm run build
npm run start -- --hostname 127.0.0.1 -p 3287
```

In a second terminal, run the browser checks in sequence.

```sh
origin=http://127.0.0.1:3287
node qa/palette-library/check.mjs "$origin"
node qa/palette-inspector/check.mjs "$origin"
node qa/two-tab-palettes.mjs "$origin"
node qa/performance/browser.mjs "$origin"
node qa/performance/library.mjs "$origin"
```
