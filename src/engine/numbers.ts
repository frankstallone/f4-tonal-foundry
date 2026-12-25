import { targets, weights, type TargetValue } from './constants'
import { buffer, span, wasm } from './bridge'

export const eightBitToDecimal = (value: number[] | null): number[] | null =>
  value ? value.map(wasm.decimal) : null

export const decimalToEightBit = (value: number[]): number[] =>
  value.map(wasm.channel)

export const percentToEightBit = (value: number[]): number[] =>
  value.map(wasm.percent)

export const rgbToHex = (rgb: number[]) =>
  '#' + wasm.pack(rgb[0], rgb[1], rgb[2]).toString(16).slice(1)

function nearest(lightness: number, rampTargets: readonly TargetValue[]) {
  if (!rampTargets.length)
    throw new TypeError('Reduce of empty array with no initial value')
  return buffer(rampTargets.length, (ptr) => {
    span(ptr, rampTargets.length).set(rampTargets)
    return wasm.nearest(lightness, ptr, rampTargets.length)
  })
}
export const labD65LightnessToTarget = (
  lightness: number,
  rampTargets: readonly TargetValue[] = targets,
) => rampTargets[nearest(lightness, rampTargets)]

export const labD65LightnessToWeight = (lightness: number): string =>
  weights[nearest(lightness, targets)]

export const dpsContrast = (a: number, b: number) => wasm.dps(a, b).toFixed(2)
