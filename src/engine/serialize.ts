import { gamutMap, toColor } from './color'
import type { PaletteSeed, Scale, Swatch } from './types'

export type OutputSpace = 'auto' | 'srgb' | 'oklch' | 'p3'

export type SharePayload = {
  name?: string
  seed: PaletteSeed[]
  scales?: Scale[]
  outputSpace?: OutputSpace
}

export const buildShareUrl = (origin: string, payload: SharePayload) => {
  const base64 = btoa(unescape(encodeURIComponent(JSON.stringify(payload))))
  return `${origin}/dashboard?share=${encodeURIComponent(base64)}`
}

export const exportSwatch = (swatch: Swatch) => ({
  weight: swatch.weight,
  hex: swatch.hex ?? swatch.value.hex,
  oklch: gamutMap(toColor(swatch.color), 'oklch'),
})
