import { colorCoords, lightnessPercent } from '@/src/engine/conversion'
import Color from '@/src/engine/input'
import { buildScaleRamp, toColor, weights, type Swatch } from '@/src/engine'
import type { OutputSpace } from './palettes'

export const middleIndex = weights.indexOf('500')
export type Selection = { key: number } | { index: number }

export const resolveOutputSpace = (value: OutputSpace) =>
  value === 'auto' ? undefined : value

export function parseKey(value: string) {
  try {
    return new Color(value.trim())
  } catch {
    return null
  }
}

export const normalizeKeys = (keys: string[]) =>
  keys.map((key) => key.trim()).filter((key) => parseKey(key))

function inspectRamp(keys: readonly string[], space: OutputSpace) {
  const colors = keys.map(parseKey)
  const valid = colors.flatMap((color, index) => (color ? [index] : []))
  const { swatches } = buildScaleRamp(
    valid.map((index) => keys[index].trim()),
    {
      destinationSpace: resolveOutputSpace(space),
    },
  )
  // Priority counts backwards through the valid keys. Multiple keys can
  // map to one weight, where only the last is visible in the ramp.
  const keyIndices = swatches.map(({ priority }) =>
    priority ? valid[valid.length - priority] : undefined,
  )
  return { swatches, keyIndices, colors }
}

export function previewRamp(keys: readonly string[], space: OutputSpace) {
  const { swatches, keyIndices } = inspectRamp(keys, space)
  return { swatches, keyIndices }
}

export type Ramp = ReturnType<typeof previewRamp>
export type EditorRamp = ReturnType<typeof inspectRamp>

// Editor key arrays are replaced on every key edit. Scope reuse to one
// mounted editor and output space. Old key arrays can be collected.
export function createRampReader(space: OutputSpace) {
  const byKeys = new WeakMap<readonly string[], EditorRamp>()
  return (keys: readonly string[]) => {
    const ramp = byKeys.get(keys)
    if (ramp) return ramp
    const next = inspectRamp(keys, space)
    byKeys.set(keys, next)
    return next
  }
}

export function selectionAt(ramp: Ramp, index: number): Selection {
  const key = ramp.keyIndices[index]
  return key === undefined ? { index } : { key }
}

export function selectedSwatch(
  ramp: Ramp,
  selection: Selection,
): Swatch | undefined {
  return 'key' in selection
    ? ramp.swatches[ramp.keyIndices.indexOf(selection.key)]
    : ramp.swatches[selection.index]
}

export function oklch(color: Color) {
  const [lightness, chroma, hue] = colorCoords(color, 'oklch').map(Number)
  return {
    l: lightnessPercent(lightness),
    c: chroma || 0,
    h: Number.isFinite(hue) ? hue : 0,
  }
}

export function chromaOf(swatch: Swatch) {
  return oklch(toColor(swatch.color)).c
}
