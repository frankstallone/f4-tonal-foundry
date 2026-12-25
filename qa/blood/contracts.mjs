// Run from the repository root with a clean reference and both Next builds
// on loopback. Compares the actual package consumers, apps and API bytes.
import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import { spawnSync, execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

import { coast } from './coast.mjs'
import { generator } from './edges.mjs'

const single = (anchor, supporting) => ({
  scales: [{ name: 'A', anchor, supporting }],
})
const valid = [
  coast,
  single('#a9F'),
  single('oklch(.5 0 none)'),
  single('oklch(60% 50% -360deg)'),
  single('color(display-p3 100% 0% 4%)'),
  single('#035ef9', ['#d2e3ff', '#013391', '#0248c3', '#91b9ff']),
]
const bad = [
  null,
  {},
  { scales: [] },
  { ...coast, extra: true },
  { ...coast, name: '  ' },
  { scales: [coast.scales[0], coast.scales[0]] },
  single('#000', ['#000']),
  single('#ff0000', ['#ff0101']),
  single('#fff', null),
  ...[
    42,
    null,
    'red',
    '#1234',
    '#12345678',
    'oklch(50% .1 none)',
    'oklch(.5 .2 361)',
    'oklch(.51 .401 7)',
    'oklch(.5 .2 30 / .5)',
    'color(display-p3 101% 0 0)',
    'rgb(1 2 3 4)',
    'var(--brand)',
  ].map((k) => single(k)),
]
const inputs = [...valid, ...bad]
const hash = (data) => createHash('sha256').update(data).digest('hex')
const shadowCases = 1200

// Compare the installed packages, including CSS for the authored swatch,
// generated swatches and locked endpoints. Always use a pristine reference
// when checking the generated palette serializer.
function checkExports(reference, current) {
  const { random, pick } = generator(0xe48a933)
  const unit = () => random().toFixed(7)
  const pct = () => (100 * random()).toFixed(6) + '%'
  const digest = createHash('sha256')
  const count = 512
  for (let i = 0; i < count; i++) {
    const hue = (random() * 720 - 360).toFixed(5)
    const anchor = pick([
      `oklch(${unit()} 0 none)`,
      `oklch(${pct()} ${pct()} ${hue}deg)`,
      `oklch(${unit()} ${(random() * 0.4).toFixed(6)} ${hue})`,
      `color(display-p3 ${pct()} ${unit()} ${unit()})`,
      '#' +
        Math.floor(random() * 0x1000000)
          .toString(16)
          .padStart(6, '0'),
    ])
    const input = single(anchor)
    const expected = JSON.stringify(reference.generatePalette(input))
    assert.equal(
      JSON.stringify(current.generatePalette(input)),
      expected,
      anchor,
    )
    digest.update(expected)
  }
  return { count, sha256: digest.digest('hex') }
}

function shadows(extend) {
  const { random, pick } = generator(0x310e83b)
  const key = (limit) => {
    const n = () => Number((limit * random()).toFixed(6))
    return pick([
      '#' +
        [n(), n(), n()]
          .map((v) =>
            Math.floor(v * 255)
              .toString(16)
              .padStart(2, '0'),
          )
          .join(''),
      `oklch(${n()} ${n()} ${n() * 1000})`,
      `color(display-p3 ${n()} ${n()} ${n()})`,
      `oklch(${n()} 0 none)`,
      `rgb(${n() * 255} ${n() * 255} ${n() * 255})`,
    ])
  }
  return Array.from({ length: shadowCases }, () => {
    const a = key(0.35),
      b = key(0.1),
      c = pick(['black', '#000', key(0.03)])
    return extend(`--case-900: ${a};--case-950: ${b};--case-999: ${c};`, true)
  })
}
function invoke(cwd, args, input) {
  const result = spawnSync(process.execPath, args, {
    cwd,
    encoding: 'utf8',
    input,
    timeout: 30000,
    maxBuffer: 8 * 1024 * 1024,
  })
  assert.ifError(result.error)
  const { status, stdout, stderr } = result
  assert.notEqual(status, null, result.signal)
  return { status, stdout, stderr }
}

function app() {
  const load = createRequire(resolve('package.json'))
  const { buildPalette } = load('./src/engine/index.ts')
  const { generatePalette } = load('./src/engine/generate.ts')
  const { seedPalette } = load('./src/lib/palettes.ts')
  const share = load('./src/lib/share.ts')
  const { migratePalette } = load('./src/lib/migrate.ts')
  const { extendCss } = load('./src/lib/extend-css.ts')
  const { swatchBackground, contrastOptions, resolveSwatchDisplay } = load(
    './src/lib/swatch-display.ts',
  )
  const { previewRamp, oklch } = load('./src/lib/inspector.ts')
  const { toColor } = load('./src/engine/color.ts')
  const exported = ['auto', 'srgb', 'oklch', 'p3'].map((outputSpace) => {
    const seed = [
      ...seedPalette.seed,
      {
        index: 9,
        semantic: 'Wide',
        keys: ['color(display-p3 1 .25 0 / .3)', '#12132980'],
      },
      { index: 10, semantic: 'Achromatic', keys: ['oklch(.6 0 none)'] },
    ]
    const { values } = buildPalette(seed, {
      destinationSpace: outputSpace === 'auto' ? undefined : outputSpace,
    })
    const name = 'Color keys 🎨'
    const css = share.buildTailwindThemeExport(name, values)
    const legacy = css.css
      .split('\n')
      .filter((line) => !/-9[27]5:/.test(line))
      .join('\n')
    return [
      share.buildExportPayload(name, values),
      share.buildDtcgTokens(name, values),
      css,
      share.buildAgentPrompt({ name, seed, outputSpace }, values),
      values.flatMap((v) =>
        v.swatches.map((s) => [
          swatchBackground(s, true),
          oklch(toColor(s.color)),
          contrastOptions.map((option) => resolveSwatchDisplay(s, option)),
        ]),
      ),
      extendCss(legacy, true),
      previewRamp(
        ['#fe2', 'invalid', 'oklch(.72 .24 340)', 'color(display-p3 0 0 1)'],
        outputSpace,
      ),
    ]
  })
  const palette = generatePalette(coast)
  const migration = [
    JSON.stringify(coast),
    JSON.stringify(palette),
    palette.previewUrl,
  ].map(migratePalette)
  const hasColorJs = Object.keys(load.cache).some((p) =>
    p.includes('/colorjs.io/'),
  )
  if (process.argv[3] === 'blood') {
    assert.equal(hasColorJs, false, 'Color.js ran in the Blood app')
    assert.ok(
      load('./src/engine/bridge.ts').wasm.memory instanceof WebAssembly.Memory,
    )
  } else assert.ok(hasColorJs)
  process.stdout.write(
    JSON.stringify(
      { exported, migration, shadows: shadows(extendCss) },
      (k, v) => (v instanceof Map ? [...v] : v),
    ),
  )
}

async function install(root, dir, usesBlood) {
  const [pkg] = JSON.parse(
    execFileSync(
      'npm',
      ['pack', './packages/tonal-foundry', '--pack-destination', dir, '--json'],
      { cwd: root, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] },
    ),
  )
  writeFileSync(join(dir, 'package.json'), '{"private":true}')
  execFileSync(
    'npm',
    [
      'install',
      // npm ci caches the tarball, but a clean runner still needs registry
      // metadata to resolve the TypeScript package's pinned colorjs.io.
      usesBlood ? '--offline' : '--prefer-offline',
      '--no-fund',
      '--no-audit',
      '--ignore-scripts',
      './' + pkg.filename,
    ],
    { cwd: dir, stdio: 'pipe' },
  )
  const dependency = 'node_modules/colorjs.io'
  const installed = JSON.parse(readFileSync(join(dir, 'package-lock.json')))
  if (usesBlood) assert.equal(installed.packages[dependency], undefined)
  else {
    const locked = JSON.parse(readFileSync(join(root, 'package-lock.json')))
    assert.equal(
      installed.packages[dependency].integrity,
      locked.packages[dependency].integrity,
    )
  }
  const load = createRequire(join(dir, 'package.json'))
  const mod = load('tonal-foundry')
  const bin = join(dir, 'node_modules/tonal-foundry/bin/tonal-foundry.mjs')
  const types = readFileSync(
    join(dir, 'node_modules/tonal-foundry/dist/generate.d.ts'),
    'utf8',
  )
  const calls = inputs.map((input, i) => {
    let result
    try {
      result = { result: mod.generatePalette(input) }
    } catch (e) {
      assert.ok(e instanceof mod.PaletteInputError)
      result = { name: e.name, field: e.field, message: e.message }
    }
    assert.equal('result' in result, i < valid.length)
    const cli = invoke(dir, [bin, '-'], JSON.stringify(input))
    assert.equal(cli.status, i < valid.length ? 0 : 1, cli.stderr)
    if (i < valid.length) {
      assert.equal(cli.stdout, JSON.stringify(result.result) + '\n')
      assert.equal(cli.stderr, '')
    } else {
      assert.equal(cli.stdout, '')
      assert.deepEqual(JSON.parse(cli.stderr).error, {
        field: result.field,
        message: result.message,
      })
    }
    return { result, cli }
  })
  const esm = invoke(dir, [
    '--input-type=module',
    '-e',
    "import { generatePalette } from 'tonal-foundry'; console.log(JSON.stringify(generatePalette(" +
      JSON.stringify(coast) +
      ')))',
  ])
  assert.deepEqual(esm, calls[0].cli)
  if (usesBlood) {
    assert.ok(
      !Object.keys(load.cache).some(
        (path) => path.startsWith(dir) && path.includes('/colorjs.io/'),
      ),
    )
    const missing = invoke(dir, [
      '-e',
      "globalThis.WebAssembly=undefined;require('tonal-foundry')",
    ])
    assert.equal(missing.status, 1)
    assert.match(missing.stderr, /Blood engine requires working WebAssembly/)
  }
  const snapshot = invoke(root, [
    '--import',
    'tsx',
    fileURLToPath(import.meta.url),
    'app',
    usesBlood ? 'blood' : 'reference',
  ])
  assert.equal(snapshot.status, 0, snapshot.stderr)
  const scales = [
    ['--keys', '#3366ff,#db3a8f', '--output', 'p3', '--tween', 'lab'],
    [
      '--key',
      'color(display-p3 1 .25 0)',
      '--key',
      'oklch(.25 .12 350 / .5)',
      '--output',
      'srgb',
      '--format',
      'table',
    ],
  ].map((args) => {
    const result = invoke(root, [
      '--import',
      'tsx',
      'scripts/generate-scale.ts',
      ...args,
    ])
    assert.equal(result.status, 0, result.stderr)
    return result.stdout
  })
  return { types, calls, scales, snapshot: snapshot.stdout, mod }
}
const routes = [
  ...inputs.map((v, i) => [i < valid.length ? 200 : 422, JSON.stringify(v)]),
  [422, JSON.stringify({ scales: Array(6).fill(coast.scales[0]) })],
  [422, JSON.stringify(single('#000', Array(5).fill('#fff')))],
  [400, '{'],
  [400, new Uint8Array([0xff])],
  [415, '{}', 'text/plain'],
  [413, 'x'.repeat(8193)],
  [204, null],
]
async function api(origin, lib) {
  const url = new URL('/api/v1/palettes', origin)
  assert.ok(['127.0.0.1', 'localhost', '[::1]'].includes(url.hostname))
  const output = []
  for (const [
    i,
    [status, body, type = 'application/json'],
  ] of routes.entries()) {
    const response = await fetch(url, {
      method: body === null ? 'OPTIONS' : 'POST',
      headers: { 'content-type': type },
      body,
      redirect: 'error',
    })
    const value = await response.text()
    assert.equal(response.status, status, value.slice(0, 180))
    if (status === 200)
      assert.equal(value, JSON.stringify(lib[i].result.result))
    const headers = [
      'content-type',
      'cache-control',
      'access-control-allow-origin',
      'access-control-allow-methods',
      'access-control-allow-headers',
      'access-control-max-age',
    ].map((h) => response.headers.get(h))
    assert.equal(headers[2], '*')
    output.push({ status, headers, value })
  }
  return output
}
if (process.argv[2] === 'app') app()
else {
  const [root, a = 'http://127.0.0.1:41873', b = 'http://127.0.0.1:41874'] =
    process.argv.slice(2)
  assert.ok(
    root && resolve(root) !== resolve('.'),
    'Pass a TypeScript reference checkout',
  )
  const dirs = [
    mkdtempSync(join(tmpdir(), 'ts-')),
    mkdtempSync(join(tmpdir(), 'blood-')),
  ]
  try {
    const reference = await install(resolve(root), dirs[0], false)
    const current = await install(resolve('.'), dirs[1], true)
    assert.equal(current.types, reference.types)
    assert.deepEqual(current.calls, reference.calls)
    assert.deepEqual(current.scales, reference.scales)
    const generated = checkExports(reference.mod, current.mod)
    assert.equal(
      hash(current.snapshot),
      hash(reference.snapshot),
      'app exports and migration',
    )
    const responses = await api(a, reference.calls)
    assert.deepEqual(await api(b, current.calls), responses)
    console.log(
      JSON.stringify(
        {
          node: process.version,
          packageAndCli: inputs.length,
          valid: valid.length,
          errors: bad.length,
          scaleCli: current.scales.length,
          api: routes.length,
          shadowCases,
          generated,
          typesSha256: hash(current.types),
          callsSha256: hash(JSON.stringify(current.calls)),
          apiSha256: hash(JSON.stringify(responses)),
          appSha256: hash(current.snapshot),
        },
        null,
        2,
      ),
    )
  } finally {
    for (const dir of dirs) rmSync(dir, { recursive: true })
  }
}
