import Color from 'colorjs.io'

export const colorCoords = (color: Color, space: string) =>
  color.to(space).coords

export const gamutMap = (color: Color, space: string) =>
  color.to(space).toString()

export const describeColor = (color: Color, space: string) => {
  const result = color.to(space)
  return { coords: result.coords, alpha: result.alpha, css: result.toString() }
}

export const grayLuminance = (lightness: number) =>
  lightness > 8 ? ((lightness + 16) / 116) ** 3 : lightness * (3 / 29) ** 3

export const lightnessPercent = (l: number) => l * 100
export const clampLightness = (l: number) => Math.min(1, Math.max(0, l))

export const preferWhite = (white: number, black: number, apca: boolean) =>
  apca ? Math.abs(white) > Math.abs(black) : white > black

// The two WCAG ratios against black have the same denominator.
export function contrastFromBlack(a: number, b: number) {
  const relative = a / b
  return Math.max(relative, 1 / relative)
}

export const pairContrast = (a: Color, b: Color, method: 'WCAG21' | 'APCA') =>
  a.contrast(b, method)

const lightness = (c: Color) => c.getAll('lab-d65')[0]

// Sample the OKLCH path and measure the serialized color against the
// engine's D65 target so rounding to 8-bit channels is part of the decision.
export function shadowStep(a: Color, b: Color, target: number) {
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
