// Measure the actual CommonJS dependency graph, including the reference
// engine's external Color.js dependency. Compress each loaded file separately.
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { createHash } from 'node:crypto'
import { createRequire } from 'node:module'
import { gzipSync, brotliCompressSync } from 'node:zlib'
import assert from 'node:assert/strict'

function size(path) {
  const buffer = readFileSync(path)
  return {
    bytes: buffer.length,
    gzip: gzipSync(buffer, { level: 9 }).length,
    brotli: brotliCompressSync(buffer).length,
  }
}
function loaded(root, reference) {
  const load = createRequire(resolve(root, 'package.json'))
  const prior = new Set(Object.keys(load.cache))
  load('./packages/tonal-foundry')
  const files = Object.keys(load.cache).filter(
    (f) => !prior.has(f) && /\.c?js$/.test(f),
  )
  const colorJs = files.some((f) => f.includes('/colorjs.io/'))
  assert.equal(colorJs, reference)
  const total = { bytes: 0, gzip: 0, brotli: 0 }
  for (const file of files) {
    const sizes = size(file)
    for (const key in total) total[key] += sizes[key]
  }
  return { ...total, files: files.length, colorJs }
}
const wasm = 'build/tonal.wasm'
console.log(
  JSON.stringify(
    {
      reference: loaded(process.argv[2], true),
      blood: loaded('build/blood', false),
      wasm: {
        ...size(wasm),
        sha256: createHash('sha256').update(readFileSync(wasm)).digest('hex'),
      },
      native: size('build/tonal-native'),
    },
    null,
    2,
  ),
)
