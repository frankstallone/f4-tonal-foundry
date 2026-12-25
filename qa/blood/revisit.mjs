// Compare two already staged, built and packed Blood trees. Run all timed
// work serially. The CPU sampler, bridge counters and DOM observers only
// run in separate processes after the paired time series.
import { execFileSync } from 'node:child_process'
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { cpus } from 'node:os'
import { resolve } from 'node:path'
import { brotliCompressSync, gzipSync } from 'node:zlib'

const [
  prior,
  before = 'http://127.0.0.1:41873',
  after = 'http://127.0.0.1:41874',
] = process.argv.slice(2)
assert.ok(prior, 'Pass the path to the earlier Blood checkout')
const pairs = [
  ['before', resolve(prior, 'build/blood'), before],
  ['after', resolve('build/blood'), after],
]
const hash = (data) => createHash('sha256').update(data).digest('hex')
function image(dir) {
  const wasm = readFileSync(resolve(dir, '../tonal.wasm'))
  return {
    bytes: wasm.length,
    gzip: gzipSync(wasm, { level: 9 }).length,
    brotli: brotliCompressSync(wasm).length,
    sha256: hash(wasm),
  }
}
const lock = readFileSync('package-lock.json')
assert.ok(lock.equals(readFileSync(resolve(prior, 'package-lock.json'))))
for (const [, , origin] of pairs)
  assert.ok(
    ['127.0.0.1', 'localhost', '[::1]'].includes(new URL(origin).hostname),
  )
function record(name, data) {
  console.log(JSON.stringify({ name, data }))
  console.error(name)
}
record('environment', {
  date: new Date().toISOString(),
  cpu: cpus()[0].model,
  node: process.version,
  lock: hash(lock),
  before: image(pairs[0][1]),
  after: image(pairs[1][1]),
})
function run(cwd, file, ...args) {
  return execFileSync(
    process.execPath,
    [
      ...(file === 'blood/measure' ? ['--expose-gc'] : []),
      '--import',
      'tsx',
      resolve('qa', file + '.mjs'),
      ...args,
    ],
    { encoding: 'utf8', cwd },
  )
}
for (let i = 1; i <= 3; i++) {
  const result = run(pairs[1][1], 'performance/engine', pairs[0][1])
  assert.match(
    result,
    /Output parity passed for 160 scales and 5 Prism palette configurations/,
  )
  record('paired.' + i, JSON.parse(result.slice(result.indexOf('{'))))
  for (const [key, dir, origin] of i % 2 ? pairs : [...pairs].reverse()) {
    for (const file of [
      'blood/measure',
      'blood/selection',
      'blood/interactions',
      'performance/library',
    ]) {
      record(
        [key, file.split('/')[1], i].join('.'),
        JSON.parse(run(dir, file, origin)),
      )
    }
  }
}
for (const [key, dir, origin] of pairs) {
  for (const file of ['profile', 'crossings', 'bridge', 'activity']) {
    record(
      key + '.' + file,
      JSON.parse(
        run(dir, 'blood/' + file, ...(file === 'activity' ? [origin] : [])),
      ),
    )
  }
}
