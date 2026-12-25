import type Color from './input'
import {
  buffer,
  check,
  css,
  keySize,
  putColor,
  spaceId,
  span,
  restore,
  triple,
  wasm,
} from './bridge'
import { rgbToHex } from './numbers'
import type { ColorCoords } from './types'

function convert<T>(
  color: Color,
  space: string,
  read: (data: Float64Array, id: number) => T,
): T {
  const id = spaceId(space)
  return buffer(keySize + 11, (ptr) => {
    putColor(span(ptr, keySize), 0, color)
    const out = ptr + 8 * keySize
    check(wasm.convert(ptr, keySize, out, 11, id))
    return read(span(out, 11), id)
  })
}

export const colorCoords = (color: Color, space: string): ColorCoords =>
  convert(color, space, (data) => restore(data, 0, 7, [color]))

export const gamutMap = (color: Color, space: string) =>
  convert(color, space, (data, id) =>
    css(data, 3, id, color.alpha, data[6], data[10]),
  )

export const describeColor = (color: Color, space: string) =>
  convert(color, space, (data, id) => {
    const coords = restore(data, 0, 7, [color])
    return {
      coords,
      alpha: color.alpha,
      css: css(data, 3, id, color.alpha, data[6], data[10]),
    }
  })

export const grayLuminance = (lightness: number) => wasm.gray(lightness)
export const lightnessPercent = wasm.lightness_percent
export const clampLightness = wasm.clamp_lightness
export const contrastFromBlack = wasm.contrast_from_black
export const preferWhite = (white: number, black: number, apca: boolean) =>
  !!wasm.prefer_white(white, black, Number(apca))

function pair(ptr: number, a: Color, b: Color) {
  const data = span(ptr, 2 * keySize)
  putColor(data, 0, a)
  putColor(data, keySize, b)
}

export const pairContrast = (a: Color, b: Color, method: 'WCAG21' | 'APCA') =>
  buffer(keySize * 2, (ptr) => {
    pair(ptr, a, b)
    return wasm.contrast(ptr, 2 * keySize, method === 'APCA' ? 1 : 0)
  })

export function shadowStep(a: Color, b: Color, target: number) {
  return buffer(keySize * 2 + 3, (ptr) => {
    pair(ptr, a, b)
    const out = ptr + 16 * keySize
    const result = wasm.shadow(ptr, 2 * keySize, out, 3, target)
    if (result === 1) return
    const data = span(out, 3)
    if (result === 2) return rgbToHex(triple(data, 0))
    if (result === 3) return css(data, 0, spaceId('oklch'), 1, 1)
    throw new Error('Blood rejected the shadow interval.')
  })
}
