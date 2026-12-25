import { targets, type TargetValue } from './constants'
import type { BuildScaleOptions, ColorInput, Scale } from './types'
import { toColor } from './color'
import { readSwatch } from './swatch'
import {
  buffer,
  check,
  checkChannels,
  destinationId,
  keySize,
  putColor,
  rowSize,
  spaceId,
  spaces,
  span,
  wasm,
} from './bridge'

export interface BuildScaleInput {
  id: number
  semantic: string
  keys: ColorInput[]
}

type Ramp = Omit<Scale, 'id' | 'semantic'>

export function ramps(
  groups: ColorInput[][],
  options: BuildScaleOptions,
  rampTargets: readonly TargetValue[] = targets,
): Ramp[] {
  if (!groups.length) return []
  const stepsDeltaE = options.stepsDeltaE ?? 0.5
  const tweenSpace = options.tweenSpace ?? 'oklch'
  const { destinationSpace } = options
  const colors = groups.map((keys) => keys.map(toColor))
  if (destinationSpace === '' && colors.some((keys) => !keys.length))
    throw new TypeError('space.from is not a function')
  const dst = destinationSpace ? destinationId(destinationSpace) : spaces.length
  // A legacy replay with no target still inserts its locked white endpoint.
  // With keys the original reduce fails before the interpolation step.
  if (!rampTargets.length) {
    if (colors.some((keys) => keys.length))
      throw new TypeError('Reduce of empty array with no initial value')
    rampTargets = [targets[0]]
  }
  const tween = spaceId(rampTargets.length === 1 ? 'lab' : tweenSpace || 'lab')
  for (const keys of colors) {
    for (const color of keys)
      checkChannels(color, destinationSpace || keys[0].spaceId)
  }
  const size = colors.reduce((n, keys) => n + 1 + keys.length * keySize, 0)
  const stride = 1 + rowSize * rampTargets.length
  const length = stride * colors.length
  return buffer(size + rampTargets.length + length, (ptr) => {
    const input = span(ptr, size + rampTargets.length)
    let cursor = 0
    for (const keys of colors) {
      input[cursor++] = keys.length
      for (const color of keys) {
        putColor(input, cursor, color)
        cursor += keySize
      }
    }
    input.set(rampTargets, size)
    const out = ptr + input.length * 8
    check(
      wasm.palette(
        ptr,
        size,
        ptr + size * 8,
        rampTargets.length,
        out,
        length,
        tween,
        dst,
        stepsDeltaE,
      ),
    )
    const data = span(out, length)
    return colors.map((keys, n) => {
      const start = n * stride
      const id = data[start]
      const swatches = rampTargets.map((_, j) =>
        readSwatch(data, start + 1 + j * rowSize, id, keys),
      )
      return {
        swatches,
        stepsDeltaE,
        tweenSpace,
        destinationSpace: destinationSpace || spaces[id],
      }
    })
  })
}

export const buildScaleRamp = (
  keys: ColorInput[],
  options: BuildScaleOptions = {},
  rampTargets: readonly TargetValue[] = targets,
): Ramp => ramps([keys], options, rampTargets)[0]

export const buildScale = (
  { id, semantic, keys }: BuildScaleInput,
  options: BuildScaleOptions = {},
): Scale => ({ id, semantic, ...buildScaleRamp(keys, options) })
