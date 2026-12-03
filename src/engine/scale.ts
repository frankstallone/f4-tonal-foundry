import Color from 'colorjs.io'
import { targets } from './constants'
import type { BuildScaleOptions, ColorInput, Scale, Swatch } from './types'
import { toColor } from './color'
import { buildSwatch } from './swatch'

export interface BuildScaleInput {
  id: number
  semantic: string
  keys: ColorInput[]
}

const labD65 = Color.Space.get('lab-d65')

const getLabD65Lightness = (color: Color) =>
  color.space.to(labD65, color.coords)[0]

const fillWithTweenedSwatches = (
  swatches: Array<Swatch | null>,
  destinationSpace: string,
  tweenSpace: string,
  stepsDeltaE: number,
) => {
  const candidates: Array<{ color: Color; lightness: number }> = []
  const tween = swatches.filter(Boolean) as Swatch[]

  for (let i = 0; i + 1 < tween.length; i += 1) {
    const start = toColor(tween[i].color)
    const stop = toColor(tween[i + 1].color)
    const steps = Color.steps(start, stop, {
      space: tweenSpace,
      outputSpace: tweenSpace,
      maxDeltaE: stepsDeltaE,
    })
    steps.forEach((color) => {
      // Generated candidates are opaque even when a key has alpha.
      color.alpha = 1
      candidates.push({ color, lightness: getLabD65Lightness(color) })
    })
  }

  return swatches.map((swatch, idx) => {
    if (swatch) return swatch
    const target = targets[idx] === 50 ? 49.75 : targets[idx]
    let candidate = candidates[0]
    let distance = Math.abs(candidate.lightness - target)
    for (let i = 1; i < candidates.length; i += 1) {
      const other = candidates[i]
      const otherDistance = Math.abs(other.lightness - target)
      if (otherDistance < distance) {
        candidate = other
        distance = otherDistance
      }
    }

    const generated = buildSwatch({
      color: candidate.color,
      destinationSpace,
      isKey: false,
      targetIndex: idx,
    })
    // Gamut mapping can change this candidate before a later target selects it.
    candidate.lightness = generated.lab_d65_l
    return generated
  })
}

export const buildScaleRamp = (
  keys: ColorInput[],
  options: BuildScaleOptions = {},
): Omit<Scale, 'id' | 'semantic'> => {
  const stepsDeltaE = options.stepsDeltaE ?? 0.5
  const tweenSpace = options.tweenSpace ?? 'oklch'

  const initialSwatches: Array<Swatch | null> = Array.from(
    { length: targets.length },
    () => null,
  )
  const colors = keys.map(toColor)
  let destinationSpace = options.destinationSpace ?? 'srgb'

  if (colors.length && !options.destinationSpace) {
    destinationSpace = colors[0].space.id
  }

  colors.forEach((color, index) => {
    const swatch = buildSwatch({
      color,
      destinationSpace,
      priority: colors.length - index,
      isKey: index === 0 ? false : true,
      isAnchor: index === 0 ? true : false,
    })
    initialSwatches[swatch.index] = swatch
  })

  if (!initialSwatches[0]) {
    const color = new Color('White')
    initialSwatches[0] = buildSwatch({
      color,
      destinationSpace,
      isLock: true,
      targetIndex: 0,
    })
  }

  const lastIndex = targets.length - 1
  if (!initialSwatches[lastIndex]) {
    const color = new Color('Black')
    initialSwatches[lastIndex] = buildSwatch({
      color,
      destinationSpace,
      isLock: true,
      targetIndex: lastIndex,
    })
  }

  const swatches = fillWithTweenedSwatches(
    initialSwatches,
    destinationSpace,
    tweenSpace,
    stepsDeltaE,
  )

  return {
    swatches,
    stepsDeltaE,
    tweenSpace,
    destinationSpace,
  }
}

export const buildScale = (
  { id, semantic, keys }: BuildScaleInput,
  options: BuildScaleOptions = {},
): Scale => ({ id, semantic, ...buildScaleRamp(keys, options) })
