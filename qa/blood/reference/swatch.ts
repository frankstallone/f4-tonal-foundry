import Color from 'colorjs.io'
import { weights } from './constants'
import type { Swatch } from './types'
import { srgbCssToHex, toColorDTO } from './color'
import { labD65LightnessToWeight } from './utils'

const white = new Color('White')
const black = new Color('Black')

export interface BuildSwatchOptions {
  color: Color
  destinationSpace: string
  priority?: number
  isKey?: boolean
  isAnchor?: boolean
  isLock?: boolean
  targetIndex?: number
}

export const buildSwatch = ({
  color,
  destinationSpace,
  priority,
  isKey,
  isAnchor,
  isLock,
  targetIndex,
}: BuildSwatchOptions): Swatch => {
  const inputSrgb = color.space.id === 'srgb' ? color : color.to('srgb')
  const outOfSrgb = !inputSrgb.inGamut()
  const mapToSrgb = destinationSpace === 'srgb' && outOfSrgb
  const normalized = mapToSrgb ? color.toGamut({ space: 'srgb' }) : color
  const srgb = mapToSrgb ? normalized.to('srgb') : inputSrgb
  const isOutOfGamut = mapToSrgb ? !srgb.inGamut() : outOfSrgb
  const lightness = normalized.getAll('lab-d65')[0]
  const weight =
    targetIndex === undefined
      ? labD65LightnessToWeight(lightness)
      : weights[targetIndex]
  const index = targetIndex ?? weights.findIndex((item) => item === weight)
  const origin = normalized.toString()
  const srgbValue = normalized.space.id === 'srgb' ? origin : srgb.toString()
  let destination = origin
  if (destinationSpace === 'srgb') {
    destination = srgbValue
  } else if (destinationSpace !== normalized.space.id) {
    destination = normalized.to(destinationSpace).toString()
  }
  const hex = srgbCssToHex(srgbValue)

  return {
    color: toColorDTO(normalized),
    value: { origin, destination, hex },
    weight,
    index,
    priority: priority ?? 0,
    isKey,
    isAnchor,
    isLock,
    isOutOfGamut,
    wcag_white: normalized.contrast(white, 'WCAG21'),
    wcag_black: normalized.contrast(black, 'WCAG21'),
    apca_white: srgb.contrast(white, 'APCA'),
    apca_black: srgb.contrast(black, 'APCA'),
    lab_d65_l: lightness,
    oklab_l: normalized.oklab.l,
    cam16_j: normalized.cam16_jmh.j,
    hct_t: normalized.hct.t,
    hex,
  }
}
