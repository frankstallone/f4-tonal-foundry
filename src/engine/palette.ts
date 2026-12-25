import type { BuildScaleOptions, Palette, PaletteSeed } from './types'
import { ramps } from './scale'

export function buildPalette(
  seed: PaletteSeed[],
  options: BuildScaleOptions = {},
): Palette {
  if (!Array.isArray(seed)) return { values: [] }
  const result = ramps(
    seed.map((entry) => (Array.isArray(entry.keys) ? entry.keys : [])),
    options,
  )
  return {
    values: seed.map(({ index, semantic }, i) => ({
      id: index ?? i,
      semantic,
      ...result[i],
    })),
  }
}
