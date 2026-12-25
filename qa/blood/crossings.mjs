// Untimed pass. Count every crossing, including the Math intrinsics used
// inside a batch. Assert these exact outputs again in summary.mjs.
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { createRequire } from 'node:module'
import { resolve } from 'node:path'
import { coast } from './coast.mjs'

const require = createRequire(resolve('package.json'))
const original = WebAssembly.Instance
let row
function counted(direction, key, fn) {
  return (...args) => {
    if (row) row[direction][key] = (row[direction][key] || 0) + 1
    return fn(...args)
  }
}
WebAssembly.Instance = new Proxy(original, {
  construct(target, [module, imports]) {
    if (
      !WebAssembly.Module.exports(module).some(
        (entry) => entry.name === 'palette',
      )
    )
      return new target(module, imports)
    const env = {}
    for (const { name } of WebAssembly.Module.imports(module))
      env[name] = counted('toHost', name, imports.env[name])
    const { exports } = new target(module, { env })
    const wrapped = { ...exports }
    for (const [name, fn] of Object.entries(exports))
      if (typeof fn === 'function') wrapped[name] = counted('toWasm', name, fn)
    return { exports: wrapped }
  },
})
const { workloads } = await import('./workloads.mjs')
const { generatePalette } = require('./packages/tonal-foundry')
WebAssembly.Instance = original
const result = {}
for (const [name, run] of Object.entries({
  ...workloads,
  npm: () => generatePalette(coast),
})) {
  row = result[name] = { toWasm: {}, toHost: {} }
  const value = run()
  assert.equal(row.toWasm.palette, 1)
  assert.equal(row.toWasm.blood_alloc, row.toWasm.blood_free)
  for (const op of ['append_number', 'prefix_number', 'parse_number'])
    assert.ok(!row.toHost[op])
  row.sha256 = createHash('sha256').update(JSON.stringify(value)).digest('hex')
}
console.log(JSON.stringify(result))
