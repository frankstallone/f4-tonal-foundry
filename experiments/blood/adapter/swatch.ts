import type Color from './input'
import { weights } from './constants'
import type { Swatch } from './types'
import {
  buffer,
  check,
  checkChannels,
  destinationId,
  css,
  keySize,
  putColor,
  rowSize,
  spaceId,
  spaces,
  span,
  restore,
  wasm,
} from './bridge'

export interface BuildSwatchOptions {
  color: Color
  destinationSpace: string
  priority?: number
  isKey?: boolean
  isAnchor?: boolean
  isLock?: boolean
  targetIndex?: number
}

export function readSwatch(
  data: Float64Array,
  i: number,
  destination: number,
  keys: Color[],
  direct = false,
): Swatch {
  const space = data[i]
  const index = data[i + 5]
  const priority = data[i + 6]
  const locked = Boolean(data[i + 7])
  const key = direct
    ? keys[0]
    : priority
      ? keys[keys.length - priority]
      : undefined
  const id = spaces[space]
  const coords = restore(data, i + 1, i + 26, keys)
  const alpha = key ? key.alpha : data[i + 4]
  const origin = css(data, i + 10, space, alpha, data[i + 16], data[i + 29])
  const dest =
    destination === space
      ? origin
      : css(data, i + 13, destination, alpha, data[i + 16], data[i + 29] >> 3)
  const hex = '#' + data[i + 17].toString(16).slice(1)
  return {
    color: {
      spaceId: id,
      coords,
      alpha: key && typeof key.alpha !== 'number' ? 1 : alpha,
    },
    value: { origin, destination: dest, hex },
    weight: weights[index],
    index,
    priority,
    isKey: locked ? undefined : priority > 0 && priority !== keys.length,
    isAnchor: key ? priority === keys.length : undefined,
    isLock: locked || undefined,
    isOutOfGamut: Boolean(data[i + 8]),
    wcag_white: data[i + 18],
    wcag_black: data[i + 19],
    apca_white: data[i + 20],
    apca_black: data[i + 21],
    // An unchanged component carries the original CSS token, including
    // its raw spelling. This also applies to OKLCH -> OKLab lightness.
    lab_d65_l: id === 'lab-d65' ? coords[0] : data[i + 22],
    oklab_l:
      data[i + 26] && (id === 'oklab' || id === 'oklch')
        ? coords[0]
        : data[i + 23],
    cam16_j: id === 'cam16-jmh' ? coords[0] : data[i + 24],
    hct_t: id === 'hct' ? coords[2] : data[i + 25],
    hex,
  }
}

export function buildSwatch({
  color,
  destinationSpace,
  priority,
  isKey,
  isAnchor,
  isLock,
  targetIndex,
}: BuildSwatchOptions): Swatch {
  checkChannels(color, destinationSpace)
  const dst = destinationId(destinationSpace)
  return buffer(keySize + rowSize, (ptr) => {
    putColor(span(ptr, keySize), 0, color)
    const out = ptr + 8 * keySize
    check(wasm.swatch(ptr, keySize, out, rowSize, dst))
    const row = span(out, rowSize)
    const value = readSwatch(row, 0, spaceId(destinationSpace), [color], true)
    if (row[9]) color.coords = [...value.color.coords]
    const index = targetIndex ?? value.index
    return {
      ...value,
      index,
      weight: weights[index],
      priority: priority ?? 0,
      isKey,
      isAnchor,
      isLock,
    }
  })
}
