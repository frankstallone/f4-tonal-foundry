import { eightBitToDecimal } from './numbers'
import type { ColorCoords } from './types'

export * from './numbers'

export const hexToDecimal = (value: string) => {
  return eightBitToDecimal(hexToRgb(value))
}

export const rgbObject = (rgb: number[]) => {
  return { r: rgb[0], g: rgb[1], b: rgb[2] }
}

export const hexToRgb = (hex: string) => {
  const result = /^#?([a-f\d]{2})([a-f\d]{2})([a-f\d]{2})$/i.exec(hex)
  return result
    ? [
        parseInt(result[1], 16),
        parseInt(result[2], 16),
        parseInt(result[3], 16),
      ]
    : null
}

export const toCoords = (value: string): ColorCoords => {
  const result = value.replace(/[|&;$%@"<>()+,a-z]/g, '')
  return result
    .split(' ')
    .map((item) => parseFloat(item))
    .slice(0, 3) as ColorCoords
}
