// Keep these four calls identical to qa/performance/engine.mjs.
import { createRequire } from 'node:module'
import { resolve } from 'node:path'
const require = createRequire(resolve('package.json'))
const { buildScale } = require('./src/engine/scale.ts')
const { buildPalette } = require('./src/engine/palette.ts')
const { seed } = require('./src/lib/palettes.ts').seedPalette
const info = seed.find((s) => s.semantic === 'info')
export const workloads = {
  srgb: () => buildScale({ id: 1, semantic: 'primary', keys: ['#3366ff'] }),
  prism: () => buildPalette(seed),
  p3: () =>
    buildScale(
      { id: 2, semantic: 'wide', keys: ['color(display-p3 1 0.25 0)'] },
      { destinationSpace: 'p3' },
    ),
  dense: () =>
    buildScale(
      { id: info.index, semantic: info.semantic, keys: info.keys },
      { stepsDeltaE: 0.25 },
    ),
}
