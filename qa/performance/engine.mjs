// Run with node --import tsx qa/performance/engine.mjs [baseline-checkout]
// Both checkouts must have the same locked dependencies installed.
import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import { cpus } from 'node:os'
import { resolve } from 'node:path'

const require = createRequire(import.meta.url)

function loadEngine(root) {
  return {
    buildScale: require(resolve(root, 'src/engine/scale.ts')).buildScale,
    buildPalette: require(resolve(root, 'src/engine/palette.ts')).buildPalette,
    seed: require(resolve(root, 'src/lib/palettes.ts')).seedPalette.seed,
  }
}

const cases = [
  { name: 'sRGB single key', full: [4, 8], partial: [8, 16] },
  { name: 'Prism palette', full: [16, 32], partial: [32, 64] },
  { name: 'P3 single key', full: [4, 8], partial: [8, 16] },
  { name: 'Dense Info scale', full: [8, 16], partial: [16, 32] },
]

function workloads(version, { buildScale, buildPalette, seed }) {
  const info = seed.find(({ semantic }) => semantic === 'info')
  const runs = [
    () => buildScale({ id: 1, semantic: 'primary', keys: ['#3366ff'] }),
    () => buildPalette(seed),
    () =>
      buildScale(
        { id: 2, semantic: 'wide', keys: ['color(display-p3 1 0.25 0)'] },
        { destinationSpace: 'p3' },
      ),
    () =>
      buildScale(
        { id: info.index, semantic: info.semantic, keys: info.keys },
        { stepsDeltaE: 0.25 },
      ),
  ]
  return cases.map((item, i) => ({
    ...item,
    version,
    run: runs[i],
    samples: [],
  }))
}

function assertParity(baseline, current) {
  const keySets = [
    [],
    ['white'],
    ['black'],
    ['transparent'],
    ['blue'],
    ['#3366ff'],
    ['#867356', '#3a2f1e', '#cec6b9'],
    ['oklch(70% 0.29 40)'],
    ['rgb(100% 65% 0% / 40%)'],
    ['color(display-p3 1 0.25 0)'],
    ['color(display-p3 1 0.25 0)', 'color(display-p3 0 0.7 1)'],
    [{ spaceId: 'oklch', coords: [0.65, 0.28, 43], alpha: 0.2 }],
    ['#ff0000', '#ff0101'],
    ['#222222', '#232323', '#fdfdfd'],
    ['color(rec2020 0.7 1 0.3)', 'oklch(45% 0.38 30)'],
    current.seed.find(({ semantic }) => semantic === 'info').keys,
    ...Array.from({ length: 16 }, (_, i) => [
      `hsl(${i * 23} 98% 38%)`,
      `hsl(${360 - i * 18} 95% 78%)`,
    ]),
  ]
  const options = [
    {},
    { destinationSpace: 'p3', tweenSpace: 'lab' },
    { destinationSpace: 'srgb', stepsDeltaE: 20 },
    { destinationSpace: 'oklch', tweenSpace: 'lch', stepsDeltaE: 8 },
    { destinationSpace: 'srgb', tweenSpace: 'srgb', stepsDeltaE: 1000 },
  ]
  for (const [i, keys] of keySets.entries()) {
    const input = { id: i + 1, semantic: 'parity', keys }
    for (const settings of options) {
      assert.deepStrictEqual(
        current.buildScale(input, settings),
        baseline.buildScale(input, settings),
      )
    }
  }
  for (const settings of options) {
    assert.deepStrictEqual(
      current.buildPalette(current.seed, settings),
      baseline.buildPalette(baseline.seed, settings),
    )
  }
  console.log(
    `Output parity passed for ${keySets.length * options.length} scales and ${options.length} Prism palette configurations.`,
  )
}

const [baselineRoot] = process.argv.slice(2)
const current = loadEngine(process.cwd())
const baseline = baselineRoot ? loadEngine(baselineRoot) : undefined
if (baseline) assertParity(baseline, current)

const entries = [
  ...(baseline ? workloads('baseline', baseline) : []),
  ...workloads('current', current),
]
const warmups = 15
const sampleCount = 45
for (let i = 0; i < warmups; i++) {
  for (const { run } of entries) run()
}
for (let i = 0; i < sampleCount; i++) {
  const order = i % 2 === 0 ? entries : [...entries].reverse()
  for (const entry of order) {
    const start = performance.now()
    entry.run()
    entry.samples.push(performance.now() - start)
  }
}

const results = entries.map(({ name, version, samples, full, partial }) => {
  samples.sort((a, b) => a - b)
  const median = samples[Math.ceil(samples.length * 0.5) - 1]
  const p95 = samples[Math.ceil(samples.length * 0.95) - 1]
  const meets = ([medianLimit, p95Limit]) =>
    median <= medianLimit && p95 <= p95Limit
  return {
    version,
    name,
    medianMs: +median.toFixed(3),
    p95Ms: +p95.toFixed(3),
    score: meets(full) ? 2 : meets(partial) ? 1 : 0,
  }
})
console.log(
  JSON.stringify(
    {
      node: process.version,
      cpu: cpus()[0].model,
      warmups,
      sampleCount,
      results,
    },
    null,
    2,
  ),
)
