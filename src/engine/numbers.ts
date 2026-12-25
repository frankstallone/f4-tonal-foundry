import { targets, type TargetValue } from './constants'

export const eightBitToDecimal = (value: number[] | null) => {
  if (!value) return null
  return value.map((item) => item / 255)
}

export const decimalToEightBit = (value: number[]) => {
  return value.map((item) => item * 255)
}

export const percentToEightBit = (value: number[]) => {
  return value.map((item) => Math.round((item / 100) * 255))
}

export const rgbToHex = (rgb: number[]) => {
  return `#${((1 << 24) + (rgb[0] << 16) + (rgb[1] << 8) + rgb[2])
    .toString(16)
    .slice(1)}`
}

export const labD65LightnessToTarget = (
  lightness: number,
  rampTargets: readonly TargetValue[] = targets,
) => {
  return rampTargets.reduce((prev, curr) => {
    return Math.abs(curr - lightness) < Math.abs(prev - lightness) ? curr : prev
  })
}

export const labD65LightnessToWeight = (lightness: number) => {
  const value = labD65LightnessToTarget(lightness)
  const result = String((100 - value) * 10).padStart(3, '0')
  return result === '1000' ? '999' : result
}

export const dpsContrast = (a: number, b: number) => {
  return (Math.abs(a ** 1.618 - b ** 1.618) ** 0.618 * 1.414 - 40).toFixed(2)
}
