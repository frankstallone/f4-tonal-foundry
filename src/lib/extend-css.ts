import Color from 'colorjs.io'
import parse from 'postcss/lib/parse'
import { targets, weights } from '@/src/engine/constants'
import { maxImportSize } from './migrate'
import { parseKey } from './inspector'

export type CssScale = {
  name: string
  colors: Map<string, string>
  additions: Map<string, string>
  issues: string[]
  usesBlack: boolean
}

export type CssExtension = {
  scales: CssScale[]
  count: number
  declarations: string[]
}

export const declaration = (name: string, weight: string, value: string) =>
  `--${name}-${weight}: ${value};`

function readScales(text: string) {
  // Parse syntax only. Never load source maps, evaluate selectors or apply imported CSS.
  const root = parse(text, { map: false })
  const nodes = root.nodes.filter((node) => node.type !== 'comment')
  const [first] = nodes
  const declarations =
    nodes.length === 1 && (first.type === 'rule' || first.type === 'atrule')
      ? (first.nodes ?? [])
      : nodes
  const groups = new Map<string, Map<string, string>>()
  for (const node of declarations) {
    if (node.type === 'comment') continue
    if (node.type !== 'decl')
      throw new Error(
        'Paste one rule or declaration list at a time to keep themes separate.',
      )
    const match = /^--([\w-]+)-(\d{3})$/.exec(node.prop)
    if (!match) continue
    const [, name, weight] = match
    const group = groups.get(name) ?? new Map<string, string>()
    if (group.has(weight))
      throw new Error(`Duplicate ${node.prop}. Paste one value per weight.`)
    group.set(weight, node.value.trim())
    groups.set(name, group)
  }
  if (!groups.size)
    throw new Error(
      'Paste weighted CSS variables such as --primary-900: #001d39;',
    )
  return groups
}

function literal(value: string) {
  if (
    value.length > 160 ||
    !/^(?:#[\da-f]{3,8}|black|white|(?:rgba?|hsla?|oklch|oklab|color)\([^()]+\))$/i.test(
      value,
    )
  )
    return
  if (typeof CSS !== 'undefined' && !CSS.supports('color', value)) return
  const color = parseKey(value)
  if (color?.alpha === 1 && Number.isFinite(lightness(color))) return color
}

const lightness = (c: Color) => c.getAll('lab-d65')[0]

// Sample the OKLCH path and measure the serialized color against the
// engine's D65 target so rounding to 8-bit channels is part of the decision.
function between(a: Color, b: Color, weight: '925' | '975') {
  const target = targets[weights.indexOf(weight)]
  const top = lightness(a)
  const bottom = lightness(b)
  if (!(top > target && target > bottom)) return
  const hex = a.spaceId === 'srgb' && b.spaceId === 'srgb'
  const path = Color.range(a, b, { space: 'oklch' })
  let best: string | undefined
  let error = Infinity
  for (let i = 1; i < 96; i++) {
    const c = path(i / 96)
    const value = hex
      ? c
          .to('srgb')
          .toGamut({ space: 'srgb' })
          .toString({ format: 'hex', collapse: false })
      : c.toString({ precision: 8 })
    const l = lightness(new Color(value))
    const distance = Math.abs(l - target)
    if (l < top && l > bottom && distance < error) {
      best = value
      error = distance
    }
  }
  // Allow up to 0.3 L* for quantization. Don't emit guesses outside the interval.
  return error <= 0.3 ? best : undefined
}

function extendScale(
  name: string,
  input: Map<string, string>,
  useBlack: boolean,
): CssScale {
  const colors = new Map<string, string>()
  const additions = new Map<string, string>()
  const issues: string[] = []
  const parsed = new Map<string, Color>()
  for (const [weight, value] of input) {
    const c = literal(value)
    if (c) {
      parsed.set(weight, c)
      colors.set(weight, value)
    }
  }
  const unresolved = [...input.keys()].filter((w) => !colors.has(w))
  if (unresolved.length)
    issues.push(
      `Unresolved weights · ${unresolved.join(', ')}. Use opaque color values.`,
    )
  const useReference = useBlack && !input.has('999')
  for (const [weight, from, to] of [
    ['925', '900', '950'],
    ['975', '950', '999'],
  ] as const) {
    if (input.has(weight)) continue
    const a = parsed.get(from)
    const b = to === '999' && useReference ? new Color('black') : parsed.get(to)
    if (!a || !b) {
      const need = [
        !a && from,
        !b &&
          (to === '999' && !input.has(to) ? '999 or a black reference' : to),
      ].filter(Boolean)
      issues.push(`${weight} needs ${need.join(' and ')}.`)
      continue
    }
    const color = between(a, b, weight)
    if (!color) {
      issues.push(
        `Skipped ${weight}. Check that ${from} and ${to} span the target lightness.`,
      )
      continue
    }
    additions.set(weight, color)
  }
  return {
    name,
    colors,
    additions,
    issues,
    usesBlack: useReference && additions.has('975'),
  }
}

export function extendCss(text: string, useBlack: boolean): CssExtension {
  if (text.length > maxImportSize) throw new Error('Use a palette under 2 MB.')
  const groups = readScales(text)
  const scales: CssScale[] = []
  let count = 0
  const declarations: string[] = []
  for (const [name, group] of groups) {
    const scale = extendScale(name, group, useBlack)
    scales.push(scale)
    count += group.size
    for (const [weight, value] of scale.additions)
      declarations.push(declaration(name, weight, value))
  }
  return { scales, count, declarations }
}
