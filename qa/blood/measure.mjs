// Run with node --expose-gc --import tsx from the app root, after npm pack.
import { workloads } from './workloads.mjs'
import { coast as input } from './coast.mjs'
import { createRequire } from 'node:module'
import { spawnSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { cpus } from 'node:os'
import { resolve } from 'node:path'
import assert from 'node:assert/strict'
import { getHeapStatistics } from 'node:v8'
const require = createRequire(resolve('package.json'))
const origin = process.argv[2] || 'http://127.0.0.1:41873'
const pkg = resolve('packages/tonal-foundry')
const { generatePalette } = require(pkg)
const body = JSON.stringify(input)
const digest = (v) =>
  createHash('sha256').update(JSON.stringify(v)).digest('hex')
const warmups = 15,
  samples = 45
const output = {
  node: process.version,
  cpu: cpus()[0].model,
  warmups,
  samples,
  results: {},
}
function timeGroup(runs) {
  const entries = Object.entries(runs)
  for (const [name] of entries) output.results[name] = { ms: [] }
  for (let i = -warmups; i < samples; i++) {
    for (const [name, run] of i % 2 === 0 ? entries : [...entries].reverse()) {
      const start = performance.now()
      const value = run()
      const elapsed = performance.now() - start
      if (i >= 0) output.results[name].ms.push(elapsed)
      if (i === samples - 1) output.results[name].sha256 = digest(value)
    }
  }
  for (const [name, run] of entries) {
    global.gc()
    const start = getHeapStatistics().total_allocated_bytes
    for (let i = 0; i < samples; i++) run()
    const end = getHeapStatistics().total_allocated_bytes
    output.results[name].v8BytesPerOp = (end - start) / samples
  }
}
timeGroup(workloads)
timeGroup({ npm: () => generatePalette(input) })
const want = output.results.npm.sha256
const http = (output.results.http = { ms: [] })
for (let i = -warmups; i < samples; i++) {
  const start = performance.now()
  const response = await fetch(origin + '/api/v1/palettes', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body,
  })
  const value = await response.json()
  const elapsed = performance.now() - start
  assert.equal(response.status, 200)
  assert.equal(digest(value), want)
  if (i === -warmups) http.firstMs = elapsed
  if (i >= 0) http.ms.push(elapsed)
}
const cli = (output.results.cli = { ms: [] })
const cold = (output.results.require = { ms: [], firstCallMs: [], rssKiB: [] })
for (let i = -warmups; i < samples; i++) {
  const start = performance.now()
  const r = spawnSync(process.execPath, [pkg + '/bin/tonal-foundry.mjs'], {
    input: body,
    encoding: 'utf8',
  })
  const elapsed = performance.now() - start
  assert.equal(r.status, 0, r.stderr)
  assert.equal(r.stderr, '')
  assert.equal(digest(JSON.parse(r.stdout)), want)
  const c = spawnSync(
    process.execPath,
    [
      '-e',
      `
    const input=JSON.parse(require('node:fs').readFileSync(0,'utf8'))
    const start=performance.now()
    const {generatePalette}=require('./packages/tonal-foundry')
    const loaded=performance.now()
    const value=generatePalette(input)
    const done=performance.now()
    console.log(JSON.stringify([loaded-start,done-loaded,process.resourceUsage().maxRSS,value]))
  `,
    ],
    { input: body, encoding: 'utf8' },
  )
  assert.equal(c.status, 0, c.stderr)
  const [load, first, rss, value] = JSON.parse(c.stdout)
  assert.equal(digest(value), want)
  if (i >= 0) {
    cli.ms.push(elapsed)
    cold.ms.push(load)
    cold.firstCallMs.push(first)
    cold.rssKiB.push(rss)
  }
}
console.log(JSON.stringify(output, null, 2))
