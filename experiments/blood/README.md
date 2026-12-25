# Blood engine experiment

This branch keeps TypeScript and Color.js as the normal build. The opt-in
build runs the same editor, dashboard, API, npm entry point and CLI with the
numerical engine in Blood 0.0.22. See the [latest Blood preview and results](../../qa/blood/NAVIGATION.md)
and [original Mac mini comparison](../../qa/blood/README.md) for the
replacement decision and measurement procedure.

## Try it locally

From the repository root, use the locked dependencies, Node 20.9+ and
[Blood 0.0.22](https://github.com/anomalyco/blood/releases/tag/v0.0.22).
The recorded measurements use Node 26.13.1.

```sh
HUSKY=0 npm ci
export PATH="$HOME/.blood/bin:$PATH"
blood --version
./experiments/blood/prepare-linker.sh
npm run blood:build
cd build/blood
npm run build
npm run start -- --hostname 127.0.0.1 --port 41874
```

[Edit Prism](http://127.0.0.1:41874/palettes/1/edit), drag the hue slider,
or choose CSS and paste `color(display-p3 1 .25 0)`. Use a separate port for
the standard build to keep the test library in a separate browser origin.

Apple Clang on the test machine did not provide the
[WebAssembly linker](https://github.com/anomalyco/blood/blob/v0.0.22/docs/targets.md).
The optional helper verifies the SHA-256 of the official
[WASI SDK 29.0 Apple Silicon release](https://github.com/WebAssembly/wasi-sdk/releases/tag/wasi-sdk-29)
and extracts just LLD, its wasm-ld link and LLVM library under the ignored
`build/` directory. It accepts a local archive as its first argument. If
you already have wasm-ld, skip the helper and set `BLOOD_WASM_LD` to its
absolute path. The compiler defaults to `~/.blood/bin/blood` or `blood`
on PATH. Set `BLOOD` to override it. No system install is needed.

In another terminal, from the repository root, test the local adapters.

```sh
cd build/blood
npm run scales -- --keys '#3366ff,#db3a8f' --output p3 --tween lab
npm pack ./packages/tonal-foundry --pack-destination ..
palette='{"scales":[{"name":"ocean","anchor":"#2563eb","supporting":["#67e8f9"]}]}'
printf '%s\n' "$palette" | node packages/tonal-foundry/bin/tonal-foundry.mjs -
node -e 'console.log(require("./packages/tonal-foundry").generatePalette(JSON.parse(process.argv[1])))' "$palette"
curl -sS -H 'Content-Type: application/json' --data "$palette" http://127.0.0.1:41874/api/v1/palettes
```

The staged package has the existing name and version. Use the local binary
or the generated tarball for testing. A registry install would exercise the
published TypeScript release.

## Build and rollback

The [build script](../../scripts/build-blood.mjs) compiles a release
`wasm32-unknown-unknown` image with optimization level 3, checks imports,
copies application sources into `build/blood/`, replaces the engine modules
with the [adapter](adapter), and links the root dependencies. The same
artifact backs all experimental entry points. A synchronous, embedded image
keeps the npm and editor APIs synchronous without a fetch or a new URL.

Edit files in the source tree. Stop the experimental server before restaging.
Rerun `npm run blood:build` from the root after changing Blood, the adapter
or shared sources, then rebuild Next and repack the library as needed.
Restaging replaces the generated sources and package output. Do not run
`npm ci` inside the staged tree.

For development, run `npm run dev -- --hostname 127.0.0.1 --port 41874`
in `build/blood` in place of the production server. The staged Tailwind
scan excludes generated `.next` HTML. The dev server watches the copies.
Restage after changing the original files.

For rollback, stop the staged process and run the usual root commands.
The storage schema and public request and response types are unchanged.
There is no automatic fallback. Failed WASM compilation, missing runtime
support, rejected buffers and allocation failures surface as errors. Check
that the target environment allows WebAssembly before considering a rollout.

## Numerical boundary

- The [space graph](spaces.blood) covers the 34 spaces registered in
  Color.js 0.5.2, including wide gamut, HDR and appearance spaces.
  [Blood's color package](https://github.com/anomalyco/blood/tree/v0.0.22/pkg/color)
  uses packed colors and single-precision components. This port uses
  binary64 through the final rounding step to match the existing engine.
  See [NOTICE](NOTICE) for the original implementations.
- Blood normalizes CSS units and alpha, converts coordinates, maps gamut,
  interpolates, subdivides by Lab delta E, resolves weights and collisions,
  computes the metrics, quantizes hex and CSS components, and samples
  missing shadow steps. The canonical targets and weight labels remain
  part of the shared app contract. The midpoint uses 49.75, ties keep the
  earlier candidate, and an authored collision keeps the last key. Existing
  collision errors in programmatic generation still apply.
- TypeScript tokenizes text, preserves observable boxed tokens, validates
  requests and assembles strings, records and errors. It supplies the
  existing target list, weight labels and static format and keyword tables
  [extracted at build time](../../scripts/blood-css.mjs). Raw string
  concatenation in a few permissive CSS syntaxes is preserved before
  numerical coercion. No runtime Color.js call performs the experiment's
  calculations. Its dependency declaration stays pinned for comparison.
- The [import list](host.imports) permits the math functions and three
  [lexical operations](lexical.blood) for spelling and coercing raw strings.
  Blood computes the numeric operands, including interpolation offsets.
  The WASM backend uses host `Math` to preserve each JS runtime's rounding.
  The native benchmark uses system libm and rejects batches with raw JS
  strings. Avoid fast math or replacing powers with multiplication without
  rerunning exact differential tests.
- The app retains React, CSS rendering, control geometry, text formatting,
  optimization label tables, validation, URL encoding, storage and history.
  The adapter's input class implements the operations this app uses. It is
  internal and does not implement the entire Color.js class or plugin API.

## Buffer layout

The [bridge](bridge.blood) uses caller-owned, nonoverlapping Float64Array
spans. Lengths count elements, pointers count bytes. The host allocates and
frees within one synchronous call and refreshes its view after possible
memory growth. A palette is one batch. Blood reuses subdivision buffers
across segments and scales within that call.

Each scale starts with its key count. Each key uses six entries for space
ID, three channels, alpha and flags. The flags include a reference into a
temporary string table for grammar-free CSS tokens such as `1e-1`.
The target array is separate. Each output scale starts with the resolved
destination ID, followed by one 30-value row per target.

| Row offsets | Contents                                                                      |
| ----------- | ----------------------------------------------------------------------------- |
| 0–4         | Space, coordinates and alpha                                                  |
| 5–9         | Index, priority, lock, out-of-sRGB and mapped flags                           |
| 10–17       | Two sets of display channels, rounded alpha and padded hex integer            |
| 18–25       | WCAG and APCA against white and black, Lab D65 L*, OKLab L, CAM16 J and HCT T |
| 26–29       | References to forwarded CSS tokens and malformed channel flags                |

The C ABI and memory layout are private to this experiment. Changes to
Blood or Color.js need a new compatibility review.
