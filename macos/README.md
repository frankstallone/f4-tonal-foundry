# Tonal Foundry for macOS

An Apple silicon development build. The [Blood UI](desktop.blood) and
[palette editor](prism.blood) call the same [engine](../blood/palette.blood)
as the web app. All editing is local to the current session.

## Try it

On an Apple silicon Mac with Xcode Command Line Tools 16.3 or newer, from
the repository root, run

```sh
./macos/build.sh
open "build/macos/Tonal Foundry.app"
```

On first use the [builder](build.sh) downloads the pinned compiler and UI
sources to `build/macos/`, verifies both SHA-256 digests and builds in a
temporary workspace. It makes no system-wide installs. Double-click the
bundle in Finder to reopen it. No Node, WASI SDK or web server is required.

1. Select a swatch or use arrow keys outside the editor. The sidebar keeps
   the same weight when changing scales.
2. On Secondary, replace the anchor with `#c43e78` and press Return or
   Apply. Selection follows the new anchor to 500. The supporting keys at
   200 and 800 stay in place. Neutral has no anchor.
3. Click **Copy CSS token** or use ⌘C outside a text selection. Paste into a
   text editor and expect `--secondary-500: #c43e78;`.
4. **Reset Prism** restores all eight original scales and selects Primary 550. Quitting discards edits.

The field accepts six hex digits with an optional `#`. It rejects invalid
input or a collision with a supporting key. Reapplying the displayed hex of
the unchanged Primary anchor preserves the original OKLCH input.

## What Blood was like to build with

- **Reuse was straightforward.** [The existing numerical batch](../blood/README.md#buffer-layout)
  produces all 200 values, weights and metrics before drawing. The view
  only formats the results. A first pass used `ui.run`. The editor uses the
  public [window loop](main.blood) for access to the host pasteboard.
- **Service boundaries affected the design.** The compiler rejected
  `provide { Math, Lexical }` inside a helper with a `service_wiring`
  diagnostic. Provide the services at the entry point and declare
  `needs` on helpers. The UI callback records edits and the loop applies
  them before rendering the next frame. Use stable keys for controls and
  step the scene between simulated inputs so keyboard bindings reflect the
  new selection.
- **Tooling is early.** The [0.0.24 release](https://github.com/anomalyco/blood/releases/tag/v0.0.24)
  matches the [web pin](../blood/package.blood). [0.0.26](https://github.com/anomalyco/blood/releases/tag/v0.0.26)
  lists breaking changes. Evaluate that upgrade separately with both parity
  suites. There is no `blood fmt` in 0.0.24. Its package toolchain pin is
  root-only, so the staged workspace member inherits the FFI list and the
  builder verifies the compiler version explicitly. The compiler also rejected calls to
  the exported WASM `decimal` function from a helper. Reserve exports for
  entry points and use plain Blood helpers for shared logic.
- **Keep test dependencies small.** Test the model in a
  separate package before staging the UI. In the full upstream workspace,
  the Linux test process was killed with exit 137. The isolated run passed
  all 40 tests.
- **Build size and app size differ substantially.** The two compressed Mac
  inputs total 189,452,988 bytes, including the whole upstream source archive.
  The [initial inspector build](https://github.com/frankstallone/f4-tonal-foundry/actions/runs/52544858513/job/162571792147)
  on macOS 15 with Apple Clang 17 produced a 1,456,816-byte arm64 executable
  and a 1,432 KiB ad hoc signed app on disk. These measurements predate the
  editor and its smoke mode. The builder prints both sizes on every run.
  The [native host](https://github.com/anomalyco/blood/blob/v0.0.24/pkg/ui/package.blood)
  links system frameworks including AppKit, Metal, QuartzCore and CoreText.
  The app ships no compiler, browser runtime or third-party dylib. File size
  says nothing about working memory or frame time.

## Evidence and limits

The [native CI job](../.github/workflows/native-macos.yml) runs on
`macos-26`. The initial macOS 15 build passed 38 engine tests and rendered
a 2640 × 1600 PNG through Metal and CoreText. The runner exposes an Apple Paravirtual device.
A Metal PNG exercises the renderer. It cannot measure a real display,
physical input latency or sustained frame rate.

The [scene check](smoke.blood) uses Blood's real view and message handler
with fake text and GPU backends. It clicks a laid-out cell, navigates with
an arrow, replaces the anchor through a focused field, presses Return,
activates copy and resets. [Unit tests](prism_tests.blood) cover bad input,
collision handling, neutral and preserving OKLCH. To repeat the [comparison](parity.mjs)
after building, use Node 24 from the repository root.

```sh
npm ci
app="build/macos/Tonal Foundry.app/Contents/MacOS/TonalFoundry"
"$app" --check-prism > build/macos/prism.txt
node --import tsx macos/parity.mjs build/macos/prism.txt
"$app" --headless-render "$PWD/build/macos/prism.png" --frames 2
```

The test compares Prism before and after the Secondary edit against both
[web Blood](../src/engine/palette.ts) and the [TypeScript reference](../qa/blood/reference/palette.ts).
Primitive names, hex, key priority and out-of-gamut flags must match
exactly. WCAG and APCA allow less than `1e-7` absolute error for native
libm versus JavaScript Math. Explicit sRGB matters. Primary 550 is
`#0070c1` with WCAG white 5.12 here. Web Auto keeps the wide input and
reports 5.26. Other palettes, output spaces and arbitrary CSS strings are
outside this check.

The separate CI-only `--test-window-copy` option writes to the system
pasteboard. Use only on a disposable runner. Interactive launch never
writes until a copy action.

## What still needs a Mac

1. Check mouse selection, resizing, Return, Tab, arrows, copy with and
   without selected text and focus visibility on a laptop. With VoiceOver
   and Accessibility Inspector, check each button announces scale, weight,
   hex and selection, and that edits and errors are announced. Blood's
   [accessibility bridge](https://github.com/anomalyco/blood/blob/v0.0.24/pkg/ui/mac/a11y_mac.m)
   maps semantic nodes to [AppKit roles](https://developer.apple.com/documentation/appkit/custom-controls).
   A node count alone cannot prove the spoken experience.
2. Compare Primary 550 and a neutral to the web editor set to sRGB on
   the same calibrated display. The [Metal host](https://github.com/anomalyco/blood/blob/v0.0.24/pkg/ui/mac/metal_mac.m#L5509-L5517)
   uses BGRA8 sRGB and [tags the layer for color matching](https://developer.apple.com/documentation/quartzcore/cametallayer/colorspace).
   A P3 experiment needs wide-gamut coordinates preserved through rendering,
   a matching layer color space and physical comparison. Relabeling these
   eight-bit sRGB values would change their meaning.
3. Profile launch, repeated edits and continuous resize in Instruments on
   real hardware. Compare clean and incremental builds before investing in
   persistent compiler caching.

## Release boundary

[The bundle](Info.plist) uses a development identifier and placeholder
version. The local ad hoc signature provides no distribution identity.
Developer ID, notarization, stapling and Gatekeeper checks remain separate
[release work](../docs/releases.md#native-app-activation-checklist).
There is no macOS entry in the live manifest. The read-only workflow
uploads only a test screenshot. The [offline rehearsal](release.mjs) uses
tracked paths and the real manifest parser to check that this feature
proposes no web release and a shared engine change still reaches web.

```sh
npm ci --prefix .github/release --ignore-scripts
node --test macos/release.mjs .github/release/manifest.test.mjs
```
