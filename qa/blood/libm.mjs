// Untimed control for the native diagnostic on macOS with Node 26.
// Use a separate WASM instance so the original JS Math vs native
// comparison stays intact, even if this control matches exactly.
import assert from 'node:assert/strict'
import { dlopen } from 'node:ffi'

assert.equal(process.platform, 'darwin')
const unary = { arguments: ['double'], return: 'double' }
const binary = { arguments: ['double', 'double'], return: 'double' }
const noText = () => assert.fail('Unexpected string in the native replay')

export function compareMath(image, src, targets, native, tween, dst, delta) {
  const { lib, functions } = dlopen('/usr/lib/libSystem.B.dylib', {
    pow: binary,
    atan2: binary,
    cbrt: unary,
    sin: unary,
    cos: unary,
    exp: unary,
    exp2: unary,
    log: unary,
    log2: unary,
  })
  try {
    const env = {
      append_number: noText,
      prefix_number: noText,
      parse_number: noText,
    }
    const hostDifferences = {}
    for (const [name, fn] of Object.entries(functions)) {
      const js = name === 'exp2' ? Math.pow.bind(null, 2) : Math[name]
      env[name] = (...args) => {
        const y = fn(...args)
        if (!Object.is(y, js(...args)))
          hostDifferences[name] = (hostDifferences[name] ?? 0) + 1
        return y
      }
    }
    const wasm = new WebAssembly.Instance(image, { env }).exports
    wasm.__wasm_call_ctors()
    const length = src.length + targets.length + native.length
    const ptr = wasm.blood_alloc(8 * length, 16) >>> 0
    assert.ok(ptr)
    const input = new Float64Array(
      wasm.memory.buffer,
      ptr,
      src.length + targets.length,
    )
    input.set(src)
    input.set(targets, src.length)
    const out = ptr + input.byteLength
    assert.equal(
      wasm.palette(
        ptr,
        src.length,
        ptr + src.byteLength,
        targets.length,
        out,
        native.length,
        tween,
        dst,
        delta,
      ),
      1,
    )
    const result = new Float64Array(wasm.memory.buffer, out, native.length)
    const differences = result.reduce(
      (n, x, i) => n + Number(!Object.is(x, native[i])),
      0,
    )
    wasm.blood_free(ptr, 8 * length)
    return { differences, hostDifferences }
  } finally {
    lib.close()
  }
}
