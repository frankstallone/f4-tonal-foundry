// Lexical compatibility with Color.js 0.5.2 (see NOTICE). Preserve its
// boxed numbers: callers distinguish explicit "none" and functional alpha
// from numeric NaN and numeric alpha. All unit/range math runs in Blood.
import type { ColorCoords } from './types'
import { registry } from './css-data'
import { spaceId, spaces, wasm, withColor } from './bridge'

type Bounds = [number, number, number, number]
type Grammar = { name: string; rules: Record<string, Bounds | null> }[]
export interface CSSData {
  spaces: Record<
    string,
    { name: string; cssId: string; prefix: string; grammar?: Grammar }
  >
  functions: Record<
    string,
    { id: string; grammar: Grammar; lastAlpha?: boolean }
  >
  names: Record<string, string>
  keywords: Record<string, ColorCoords>
}
type Token = number & {
  none?: boolean
  alpha?: boolean
  type?: string
  unit?: string
  raw?: string
}
const runtime = globalThis as { process?: { env?: { NODE_ENV?: string } } }
const units = ['deg', '%', 'grad', 'rad', 'turn']

function token(raw: string, alpha: boolean): Token | string {
  const suffix = raw.match(/%|deg|g?rad|turn$/)?.[0]
  const none = raw === 'none'
  const numeric = /^-?[\d.]+$/.test(raw)
  if (!suffix && !numeric && !none && !alpha) return raw
  const n = suffix
    ? wasm.unit(Number(raw.slice(0, -suffix.length)), units.indexOf(suffix))
    : Number(raw)
  const value = Object(n) as Token
  if (suffix === '%') value.type = '<percentage>'
  else if (suffix) {
    value.type = '<angle>'
    value.unit = suffix
  } else if (numeric) value.type = '<number>'
  else if (none) value.none = true
  if (alpha) value.alpha = true
  value.raw = raw
  return value
}

function normalize(name: string, coords: Token[], grammar?: Grammar) {
  grammar?.forEach(({ name: channel, rules }, i) => {
    const arg = coords[i]
    if (arg.none) return
    const rule = arg.type && rules[arg.type]
    if (rule === undefined)
      throw new TypeError(
        (arg.type ?? arg.raw) +
          ' not allowed for ' +
          channel +
          ' in ' +
          name +
          '()',
      )
    if (rule) coords[i] = wasm.scale_value(arg, ...rule)
  })
  return coords as ColorCoords
}

function functional(name: string, raw: string) {
  const args = Array.from(
    raw.matchAll(/\/?\s*(none|[-\w.]+(?:%|deg|g?rad|turn)?)/g),
    ([match, arg]) => token(arg, match.startsWith('/')),
  )
  if (name === 'color') {
    const key = args.shift() as string
    if (key !== undefined && typeof key !== 'string')
      throw new TypeError('id.startsWith is not a function')
    const alt = key.startsWith('--') ? key.slice(2) : '--' + key
    const id = Object.hasOwn(registry.names, key)
      ? registry.names[key]
      : registry.names[alt]
    if (!id || !Object.hasOwn(registry.spaces, id)) {
      const space = Object.hasOwn(registry.spaces, key)
        ? registry.spaces[key]
        : registry.spaces[alt]
      const hint = space?.cssId
        ? 'Did you mean color(' + space.cssId + ')?'
        : 'Missing a plugin?'
      throw new TypeError('Cannot parse color(' + key + '). ' + hint)
    }
    const { cssId, name: title, grammar } = registry.spaces[id]
    if (runtime.process?.env?.NODE_ENV?.toLowerCase() !== 'test') {
      if (cssId.startsWith('--') && !key.startsWith('--'))
        console.warn(
          title +
            ' is a non-standard space and not currently supported in the CSS spec. Use prefixed color(' +
            cssId +
            ') instead of color(' +
            key +
            ').',
        )
      if (key.startsWith('--') && !cssId.startsWith('--'))
        console.warn(
          title +
            ' is a standard space and supported in the CSS spec. Use color(' +
            cssId +
            ') instead of prefixed color(' +
            key +
            ').',
        )
    }
    const alpha = raw.indexOf('/') > 0 ? (args.pop() as number) : 1
    const channels = [args[0] || 0, args[1] || 0, args[2] || 0] as Token[]
    return { id, coords: normalize(name, channels, grammar), alpha }
  }
  if (Object.hasOwn(registry.functions, name)) {
    const { id, grammar, lastAlpha } = registry.functions[name]
    const values = args as Token[]
    const alpha =
      lastAlpha || values[values.length - 1].alpha ? values.pop() : 1
    return { id, coords: normalize(name, values, grammar), alpha }
  }
}

function parse(input: string) {
  if (!input) throw new TypeError('Empty color reference')
  const value = input.trim()
  const match = /^([a-z]+)\((.+?)\)$/i.exec(value)
  if (match) {
    const parsed = functional(match[1].toLowerCase(), match[2])
    if (parsed) return parsed
  } else if (/^#([a-f0-9]{3,4}){1,2}$/i.test(value)) {
    const hex = value.length <= 5 ? value.replace(/[a-f0-9]/gi, '$&$&') : value
    const channels = hex
      .match(/[a-f0-9]{2}/gi)!
      .map((s) => wasm.decimal(parseInt(s, 16)))
    return {
      id: 'srgb',
      coords: channels.slice(0, 3) as ColorCoords,
      alpha: channels[3],
    }
  } else {
    const key = value.toLowerCase()
    if (key === 'transparent')
      return { id: 'srgb', coords: registry.keywords.black, alpha: 0 }
    if (Object.hasOwn(registry.keywords, key))
      return { id: 'srgb', coords: registry.keywords[key], alpha: 1 }
  }
  throw new TypeError(
    'Could not parse ' + input + ' as a color. Missing a plugin?',
  )
}

// Internal editor input, deliberately limited to the operations it uses.
// The public library exposes GeneratedPalette, never this class.
export default class Color {
  readonly space: { id: string }
  coords: ColorCoords
  alpha: number

  constructor(input: string, coords?: ColorCoords, alpha?: number) {
    if (arguments.length !== 1 && input == null)
      throw new TypeError(
        'Cannot read properties of ' + input + " (reading 'coords')",
      )
    const color =
      arguments.length === 1
        ? parse(input)
        : // Falsy non-null space references survive construction in Color.js
          // with an undefined id and fail on the first color operation.
          {
            id: input ? spaces[spaceId(input)] : (Object(input).id as string),
            coords,
            alpha,
          }
    this.space = { id: color.id }
    this.coords = color.coords ? [...color.coords] : [0, 0, 0]
    for (let i = 0; i < this.coords.length; i++) {
      if (Object.is(this.coords[i], 'NaN')) this.coords[i] = NaN
    }
    const a = color.alpha === undefined ? 1 : color.alpha
    const clamped = wasm.opacity(a)
    this.alpha = Object.is(Number(a), clamped) ? a : clamped
  }

  get spaceId() {
    return this.space.id
  }

  inGamut(space = this.spaceId, { epsilon = 0.000075 } = {}) {
    return withColor(this, 0, (ptr, len) => {
      const result = wasm.in_gamut(
        ptr,
        len,
        spaceId(space || this.spaceId),
        epsilon,
      )
      if (result === 2)
        throw new TypeError(
          "Cannot read properties of undefined (reading 'type')",
        )
      return result === 1
    })
  }

  toJSON(): { spaceId: string; coords: ColorCoords; alpha?: number } {
    return { spaceId: this.spaceId, coords: this.coords, alpha: this.alpha }
  }
}
