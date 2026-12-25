// Run from build/blood after packing. Instrument in this process only,
// never in the paired engine, public API or browser timing runs.
import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { resolve } from 'node:path'
const warmups = 15,
  samples = 45
const require = createRequire(resolve('package.json'))
const output = {
  node: process.version,
  warmups,
  samples,
  initialization: {
    decodeMs: [],
    compileMs: [],
    instantiateMs: [],
    totalMs: [],
  },
  bytes: {},
  results: {},
}
const init = output.initialization
// Each process loads the actual packaged bridge. Time the native calls
// without including process launch or the read of the embedded JS image.
for (let i = -warmups; i < samples; i++) {
  const data = JSON.parse(
    execFileSync(
      process.execPath,
      [
        '-e',
        `
   const timers={}
   function measure(obj,key) {
     const now=()=>performance.now()
     const trap=(target,args,construct)=>{
       const start=now()
       const value=construct?Reflect.construct(target,args):target.apply(obj,args)
       timers[key]=now()-start
       if(key==='fromBase64')timers.start=start
       return value
     }
     obj[key]=new Proxy(obj[key],{construct:(t,a)=>trap(t,a,true),apply:(t,_,a)=>trap(t,a,false)})
   }
   measure(Uint8Array,'fromBase64')
   measure(WebAssembly,'Module')
   measure(WebAssembly,'Instance')
   const { wasm } = require('./packages/tonal-foundry/dist/bridge.js')
   console.log(JSON.stringify([timers.fromBase64,timers.Module,timers.Instance,performance.now()-timers.start,wasm.memory.buffer.byteLength]))
 `,
      ],
      { encoding: 'utf8' },
    ),
  )
  if (i >= 0) {
    init.decodeMs.push(data[0])
    init.compileMs.push(data[1])
    init.instantiateMs.push(data[2])
    init.totalMs.push(data[3])
  }
  output.bytes.initial = data[4]
}

const Instance = WebAssembly.Instance
let replay
let calls = 0,
  inner = 0,
  wire = 0
WebAssembly.Instance = new Proxy(Instance, {
  construct(target, args) {
    const instance = Reflect.construct(target, args)
    const e = instance.exports
    if (!e.palette) return instance
    const image = args[0]
    return {
      exports: {
        ...e,
        palette(...args) {
          calls++
          wire = (args[1] + args[3] + args[5]) * Float64Array.BYTES_PER_ELEMENT
          const start = performance.now()
          const status = e.palette(...args)
          inner = performance.now() - start
          if (replay) replay(image, e.memory.buffer, args)
          return status
        },
      },
    }
  },
})
const { workloads } = await import('./workloads.mjs')
const { wasm } = require('./src/engine/bridge.ts')
WebAssembly.Instance = Instance
const names = Object.keys(workloads)
for (const key of names)
  output.results[key] = { totalMs: [], callMs: [], outsideMs: [] }
for (let i = -warmups; i < samples; i++) {
  for (const name of i % 2 ? names : [...names].reverse()) {
    const run = workloads[name]
    calls = 0
    const start = performance.now()
    const value = run()
    const ms = performance.now() - start
    assert.equal(calls, 1, 'each workload must dispatch one full batch')
    if (i < 0) continue
    const row = output.results[name]
    row.totalMs.push(ms)
    row.callMs.push(inner)
    row.outsideMs.push(ms - inner)
    row.wireBytes = wire
    if (i === samples - 1)
      row.sha256 = createHash('sha256')
        .update(JSON.stringify(value))
        .digest('hex')
  }
}
const size = () => wasm.memory.buffer.byteLength
const bytes = output.bytes
bytes.warm = size()
for (let i = 0; i < 1000; i++) workloads.prism()
bytes.afterThousand = size()
assert.equal(bytes.afterThousand, bytes.warm, 'WASM memory kept growing')
const { buildPalette } = require('./src/engine/palette.ts')
const { seed } = require('./src/lib/palettes.ts').seedPalette
const large = buildPalette(Array(32).fill(seed).flat())
assert.equal(large.values.length, 256)
for (let i = 0; i < 32; i++)
  assert.deepEqual(
    large.values.slice(i * 8, (i + 1) * 8),
    workloads.prism().values,
  )
bytes.afterLarge = size()
for (let i = 0; i < 50; i++) workloads.prism()
bytes.reused = size()
assert.equal(bytes.reused, bytes.afterLarge)
// Optional ABI diagnostic, after timing. Replay the actual inputs and
// compare every scalar. Never use a partial native call as an app score.
const native = process.argv[2]
if (native) {
  output.native = {}
  const { rowSize } = require('./src/engine/bridge.ts')
  const compareMath =
    process.argv[3] === '--libm'
      ? (await import('./libm.mjs')).compareMath
      : null
  for (const name of names) {
    replay = (
      image,
      memory,
      [src, n, targets, slots, out, len, tween, dst, delta],
    ) => {
      const input = Buffer.concat([
        Buffer.from(new Uint32Array([n, slots, len, tween, dst]).buffer),
        Buffer.from(new Float64Array([delta]).buffer),
        Buffer.from(memory, src, n * 8),
        Buffer.from(memory, targets, slots * 8),
      ])
      const bytes = execFileSync(native, [], { input })
      assert.equal(bytes.byteLength, 8 * (samples + len))
      const values = new Float64Array(
        bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.length),
      )
      const expected = new Float64Array(memory, out, len)
      const stride = 1 + rowSize * slots
      const diff = { coordinates: 0, metrics: 0, display: 0, identity: 0 }
      let worst = 0
      for (let i = 0; i < len; i++) {
        const x = expected[i],
          y = values[i + samples]
        if (Object.is(x, y)) continue
        const j = ((i % stride) - 1) % rowSize
        if (j >= 1 && j <= 4) diff.coordinates++
        else if (j >= 18 && j <= 25) diff.metrics++
        else if (j >= 10 && j <= 16) diff.display++
        else diff.identity++
        worst = Math.max(worst, Math.abs(x - y))
      }
      output.native[name] = {
        slots: len,
        differences: diff,
        maxAbsoluteDifference: worst,
        exact: Object.values(diff).every((v) => v === 0),
        kernelMs: [...values.slice(0, samples)],
      }
      if (compareMath)
        output.native[name].libm = compareMath(
          image,
          new Float64Array(memory, src, n),
          new Float64Array(memory, targets, slots),
          values.subarray(samples),
          tween,
          dst,
          delta,
        )
    }
    workloads[name]()
    assert.ok(output.native[name])
  }
}
console.log(JSON.stringify(output, null, 2))
