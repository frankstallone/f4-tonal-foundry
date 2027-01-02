# Tonal Foundry color engine

The dashboard, editor, HTTP endpoint, npm package and CLI use the same
[Blood 0.0.30](https://github.com/anomalyco/blood/releases/tag/v0.0.30)
WebAssembly image through the [TypeScript adapter](../src/engine/bridge.ts).
The [Mac mini comparison](../qa/blood/RELEASE.md#compiler-upgrade) separates
engine time from browser, bridge and startup costs.

## Run it

A clean checkout needs Node 20.9+ and the locked dependencies. The generated
image and CSS grammar are committed. Normal CI, Vercel, the CLI and browsers
can load them without installing Blood or fetching another asset.

```sh
npm ci
npm run test:parity
npm run build
npm start -- --hostname 127.0.0.1 --port 41874
```

[Edit Prism](http://127.0.0.1:41874/dashboard), change hue or paste
`color(display-p3 1 .25 0)` in CSS mode, then save and reopen.

In another terminal, from the repository root, test the local adapters.

```sh
mkdir -p build
npm run scales -- --keys '#3366ff,#db3a8f' --output p3 --tween lab
npm pack ./packages/tonal-foundry --pack-destination build
palette='{"scales":[{"name":"ocean","anchor":"#2563eb","supporting":["#67e8f9"]}]}'
printf '%s\n' "$palette" | node packages/tonal-foundry/bin/tonal-foundry.mjs -
node -e 'console.log(require("./packages/tonal-foundry").generatePalette(JSON.parse(process.argv[1])))' "$palette"
curl -sS -H 'Content-Type: application/json' --data "$palette" http://127.0.0.1:41874/api/v1/palettes
```

## Regenerate and verify

Edit the Blood sources in this directory. The canonical build uses the
official Blood release and both Clang and the LLVM linker from
[WASI SDK 29.0](https://github.com/WebAssembly/wasi-sdk/releases/tag/wasi-sdk-29).
The [CI workflow](../.github/workflows/engine.yml) rebuilds the same bytes
with the pinned Linux x86-64 releases. On Apple Silicon, native checks
require Apple Clang 17+ or upstream Clang 18+. The official
`blood-0.0.30-macos-arm64.tar.gz` archive has SHA-256
`302e8fa1c7cdf15822870f8c4577eb7fd1f4796f06beedba6f545f2ac55007ed`.
The helper checks the WASI archive digest, extracts the SDK under `build/`
and leaves system tools unchanged. It also accepts a local archive path.

```sh
export PATH="$HOME/.blood/toolchains/v0.0.30:$PATH"
export BLOOD="$(command -v blood)"
blood --version
./blood/prepare-wasi.sh
(cd blood && blood check && blood lint --dead && blood test --release)
npm run blood:build
npm run blood:check
npm run test:parity
```

The [generator](../scripts/build-blood.mjs) checks the selected binary
against the [manifest pin](package.blood) and compiles for
`wasm32-unknown-unknown` with release optimization level 3. Commit
`src/engine/image.ts` and `src/engine/css-data.ts` with their sources.
`blood:check` recompiles and compares both generated files byte for byte.
`blood:verify` checks the input fingerprint, image digest, imports and
grammar without compiling. It runs before dev, build and package creation.
See [full verification](../qa/blood/REPRODUCE.md).

## Runtime requirements and rollback

Synchronous WebAssembly must be available. Blocked initialization raises
an explicit error and the app shows its recovery view. No alternate
engine runs. If a WebAssembly export throws, the adapter preserves the error
and discards the instance as required by the
[Blood host contract](https://github.com/anomalyco/blood/blob/v0.0.30/docs/guide/ffi.md#webassembly).
The next call creates a fresh instance from the compiled module.
There is no change to the saved library or draft format.
A release rollback can restore the previous version with a Git revert.
The [TypeScript reference](../qa/blood/reference) runs only in QA.
Blood is pre-alpha. Review each compiler upgrade and rerun the parity
suite before replacing the checked-in image.

## Numerical boundary

- The [space graph](spaces.blood) covers the 34 spaces registered in
  Color.js 0.5.2, including wide gamut, HDR and appearance spaces.
  [Blood's color package](https://github.com/anomalyco/blood/tree/v0.0.30/pkg/color)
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
  [extracted at build time](../scripts/blood-css.mjs). Raw string
  concatenation in a few permissive CSS syntaxes is preserved before
  numerical coercion. Color.js supplies grammar metadata at build time
  and is the test oracle. The shipped engine has no Color.js calls.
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

The C ABI and memory layout are private to this engine. Changes to
Blood or Color.js need a new compatibility review.
