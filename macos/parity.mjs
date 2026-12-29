// Compare what the user sees against the web path and its independent
// TypeScript/Color.js reference. Node and WASM are only used by this test.
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'

const require = createRequire(import.meta.url)
const { seedPalette } = require('../src/lib/palettes.ts')
const web = require('../src/engine/index.ts')
const reference = require('../qa/blood/reference/index.ts')
const lines = readFileSync(process.argv[2], 'utf8').trimEnd().split(/\r?\n/)
assert.equal(
  lines.pop(),
  'Prism smoke passed',
  'The app must finish its interaction checks',
)
assert.equal(lines.length, 400)

const options = { destinationSpace: 'srgb' }
const seed = structuredClone(seedPalette.seed)
const metrics = ['wcag_white', 'wcag_black', 'apca_white', 'apca_black']
let index = 0
for (const edited of [false, true]) {
  if (edited) seed[1].keys[0] = '#c43e78'
  const palette = web.buildPalette(seed, options)
  assert.deepEqual(palette, reference.buildPalette(seed, options))
  for (const scale of palette.values) {
    for (const swatch of scale.swatches) {
      const [id, hex, priority, outside, ...values] = lines[index++].split(' ')
      assert.equal(id, `${scale.semantic}-${swatch.weight}`)
      assert.equal(hex, swatch.hex, id)
      assert.equal(Number(priority), swatch.priority, id)
      assert.equal(Number(outside), Number(swatch.isOutOfGamut), id)
      assert.equal(values.length, metrics.length)
      for (const [i, key] of metrics.entries()) {
        const error = Math.abs(Number(values[i]) - swatch[key])
        assert.ok(error < 1e-7, `${id} ${key}: ${values[i]} vs ${swatch[key]}`)
      }
    }
  }
}
assert.equal(index, lines.length)
console.log(
  'Matched all 400 sRGB swatches against web and TypeScript reference.',
)
