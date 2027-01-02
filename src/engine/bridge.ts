import type Color from './input'
import { registry } from './css-data'
import binary from './image'
import type { ColorCoords } from './types'

// Same topological order as spaces.blood.
export const spaces = [
  'xyz-d65',
  'xyz-d50',
  'lab',
  'lch',
  'lab-d65',
  'oklab',
  'oklch',
  'srgb-linear',
  'srgb',
  'hsl',
  'hsv',
  'hwb',
  'p3-linear',
  'p3',
  'rec2020-linear',
  'rec2020',
  'rec2100hlg',
  'rec2100pq',
  'a98rgb-linear',
  'a98rgb',
  'prophoto-linear',
  'prophoto',
  'acescg',
  'acescc',
  'luv',
  'lchuv',
  'hsluv',
  'hpluv',
  'cam16-jmh',
  'hct',
  'xyz-abs-d65',
  'ictcp',
  'jzazbz',
  'jzczhz',
]
export const keySize = 6
export const rowSize = 30
export function spaceId(name: string) {
  if (typeof name !== 'string')
    throw new TypeError(name + ' is not a valid color space')
  const key = name.toLowerCase()
  const id = spaces.indexOf(key === 'xyz' ? 'xyz-d65' : key)
  if (id < 0)
    throw new TypeError('No color space found with id = "' + name + '"')
  return id
}

export function destinationId(name: string) {
  const space = spaceId(name)
  return spaces[space] === 'srgb' && name !== 'srgb' ? spaces.length + 1 : space
}

// An overlong function may parse in Color.js, then fail on the first
// gamut check (RGB) or serialization (other functions). Mapping drops
// excess channels, so an out-of-gamut key may still be accepted.
export function checkChannels(color: Color, destination?: string) {
  if (color.coords.length <= 3) return
  if (destination === 'srgb' && !color.inGamut('srgb')) return
  if (!color.inGamut()) return
  throw new TypeError(
    "Cannot destructure property 'fromRange' of 'coordFormats[i]' as it is undefined.",
  )
}

type VectorOp = (
  src: number,
  count: number,
  out: number,
  len: number,
  space: number,
) => number
type Exports = WebAssembly.Exports & {
  memory: WebAssembly.Memory
  blood_alloc(bytes: number, alignment: number): number
  blood_free(ptr: number, bytes: number): void
  __wasm_call_ctors(): void
  palette(
    src: number,
    count: number,
    targets: number,
    slots: number,
    out: number,
    len: number,
    tween: number,
    destination: number,
    delta: number,
  ): number
  convert: VectorOp
  swatch: VectorOp
  shadow: VectorOp
  contrast(src: number, len: number, method: number): number
  nearest(lightness: number, targets: number, len: number): number
  gray(lightness: number): number
  lightness_percent(l: number): number
  clamp_lightness(l: number): number
  contrast_from_black(a: number, b: number): number
  prefer_white(white: number, black: number, apca: number): number
  dps(a: number, b: number): number
  unit(x: number, kind: number): number
  scale_value(
    n: number,
    lo: number,
    hi: number,
    min: number,
    max: number,
  ): number
  opacity(n: number): number
  in_gamut(src: number, len: number, space: number, epsilon: number): number
  decimal(x: number): number
  channel(x: number): number
  percent(x: number): number
  pack(r: number, g: number, b: number): number
}

function decode() {
  const bytes = Uint8Array as typeof Uint8Array & {
    fromBase64?: (data: string) => Uint8Array<ArrayBuffer>
  }
  if (bytes.fromBase64) return bytes.fromBase64(binary)
  const data = atob(binary)
  const result = new Uint8Array(data.length)
  for (let i = 0; i < data.length; i++) result[i] = data.charCodeAt(i)
  return result
}
// Raw color() tokens use JS number spelling, even for addition inside
// interpolation. Keep their text only for the duration of this call.
const textBit = 0x80000000
const text: string[] = []
const env = Object.assign(Object.create(Math), {
  // Clang can lower pow(2,x) to exp2.
  exp2: Math.pow.bind(null, 2),
  append_number: (id: number, value: number) => {
    const index = text.push(text[id & 0x7fffffff] + String(value)) - 1
    return textBit + index
  },
  prefix_number: (value: number, id: number) =>
    Number(String(value) + text[id & 0x7fffffff]),
  parse_number: (id: number) => Number(text[id & 0x7fffffff]),
})
let compiled: WebAssembly.Module | undefined
function initialize() {
  try {
    compiled ??= new WebAssembly.Module(decode())
    const engine = new WebAssembly.Instance(compiled, { env })
      .exports as Exports
    engine.__wasm_call_ctors()
    return engine
  } catch (cause) {
    throw new Error('The Blood engine requires working WebAssembly.', { cause })
  }
}
// Blood retires an instance when an export throws. Keep stable wrappers
// for callers that cache functions, but resolve the current instance on
// each call. Recreate lazily so initialization cannot mask the first error.
let active: Exports | undefined = initialize()
export const wasm = {
  get memory() {
    return (active ??= initialize()).memory
  },
} as Exports
for (const [name, value] of Object.entries(active)) {
  if (typeof value !== 'function') continue
  wasm[name] = (...args: number[]) => {
    const engine = (active ??= initialize())
    const call = engine[name] as (...values: number[]) => number | void
    try {
      return call(...args)
    } catch (error) {
      active = undefined
      throw error
    }
  }
}

// Synchronous, scoped ownership. Allocation and the call itself can grow
// linear memory. Never retain a typed array across a call into the engine.
export function buffer<T>(size: number, run: (ptr: number) => T): T {
  const bytes = size * 8
  if (!Number.isSafeInteger(bytes) || bytes < 0 || bytes > 0xffffffff)
    throw new RangeError('Palette buffer exceeds the WASM address space.')
  const ptr = wasm.blood_alloc(bytes, 16) >>> 0
  if (!ptr) throw new RangeError('Blood could not allocate a palette buffer.')
  const owner = active
  const base = text.length
  try {
    return run(ptr)
  } finally {
    if (text.length !== base) text.length = base
    if (active === owner) wasm.blood_free(ptr, bytes)
  }
}

export function span(ptr: number, count: number) {
  return new Float64Array(wasm.memory.buffer, ptr, count)
}

export function withColor<T>(
  color: Color,
  outputSize: number,
  run: (ptr: number, len: number) => T,
) {
  const len = keySize + Math.max(0, color.coords.length - 3)
  return buffer(len + outputSize, (ptr) => {
    const input = span(ptr, len)
    putColor(input, 0, color)
    for (let i = 3; i < color.coords.length; i++) {
      const v = color.coords[i]
      input[keySize + i - 3] = Number.isNaN(v) ? 0 : v
    }
    return run(ptr, len)
  })
}

export function putColor(view: Float64Array, start: number, color: Color) {
  if (!color.spaceId)
    throw new TypeError(
      "Cannot assign to read only property 'space' of object '[object Object]'",
    )
  const id = spaceId(color.spaceId)
  view[start] = id
  let mask = 0
  const base = text.length
  for (let i = 0; i < 3; i++) {
    const v = color.coords[i]
    view[start + i + 1] = v
    if (typeof v === 'number') continue
    mask |= 1 << i
    if (!(v as { none?: boolean })?.none && Number.isNaN(Number(v)))
      mask |= 8 << i
    if (typeof v === 'string') {
      mask |= 64 << i
      text.push(v)
    }
  }
  view[start + 4] = color.alpha
  view[start + 5] = mask + (text.length === base ? 0 : (base + 1) * 512)
}

export function triple(data: Float64Array, i: number): ColorCoords {
  return [data[i], data[i + 1], data[i + 2]]
}

// The last three slots identify parser tokens forwarded verbatim by a
// conversion or an interpolation with a missing endpoint component.
export function restore(
  data: Float64Array,
  start: number,
  tokens: number,
  inputs: Color[],
): ColorCoords {
  const coords = triple(data, start)
  for (let i = 0; i < 3; i++) {
    const token = data[tokens + i]
    if (token >= textBit) coords[i] = text[token - textBit] as unknown as number
    else if (token)
      coords[i] = inputs[Math.floor((token - 1) / 3)].coords[(token - 1) % 3]
  }
  return coords
}

const formats = spaces.map((id) => registry.spaces[id].prefix)
function part(x: number, unit: string, invalid: number) {
  if (Number.isNaN(x)) return invalid ? 'NaN' : 'none'
  return String(x) + unit
}

// Blood supplies rounded, gamut-mapped display components and alpha.
// JS only spells numbers, delimiters and units using the public CSS syntax.
export function css(
  data: Float64Array,
  i: number,
  space: number,
  alpha: number,
  rounded: number,
  invalid = 0,
) {
  const id = spaces[space]
  const rgb = id === 'srgb'
  const percent =
    rgb || ['hsl', 'hsv', 'hwb', 'hsluv', 'hpluv', 'hct'].includes(id)
  const a = part(
    data[i],
    rgb || id === 'oklab' || id === 'oklch' ? '%' : '',
    invalid & 1,
  )
  const b = part(data[i + 1], percent ? '%' : '', invalid & 2)
  const c = part(data[i + 2], percent ? '%' : '', invalid & 4)
  const invalidAlpha =
    typeof alpha !== 'number' && !(alpha as { none?: boolean })?.none
  const suffix =
    alpha >= 1 ? '' : ' / ' + part(rounded, '', Number(invalidAlpha))
  return formats[space] + a + ' ' + b + ' ' + c + suffix + ')'
}

export function check(ok: number) {
  if (ok !== 1) throw new Error('Blood rejected an invalid engine buffer.')
}
