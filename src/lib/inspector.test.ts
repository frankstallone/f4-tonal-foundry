import { describe, expect, it } from 'vitest'
import { toColor, weights } from '@/src/engine'
import { seedPalette } from './palettes'
import {
  chromaOf,
  createRampReader,
  normalizeKeys,
  oklch,
  previewRamp,
  selectedSwatch,
  selectionAt,
} from './inspector'

describe('palette inspector', () => {
  it('reuses unchanged editor keys and revalidates edits and output space changes', () => {
    const read = createRampReader('srgb')
    const keys = ['color(display-p3 1 0 0)', 'oklch(']
    const initial = read(keys)
    expect(initial.colors[1]).toBeNull()
    expect(read(keys)).toBe(initial)
    const repaired = read([keys[0], '#fff'])
    expect(repaired.colors.every(Boolean)).toBe(true)
    expect(selectionAt(repaired, 0)).toEqual({ key: 1 })
    expect(read(keys)).toBe(initial)
    const wide = createRampReader('p3')(keys)
    const preview = previewRamp(keys, 'p3')
    expect(wide.swatches).toEqual(preview.swatches)
    expect(preview).toStrictEqual({
      swatches: wide.swatches,
      keyIndices: wide.keyIndices,
    })
    expect(wide.swatches).not.toEqual(initial.swatches)
  })

  it('uses the engine’s Prism values and weight order in the grid and chart', () => {
    const ramp = previewRamp(seedPalette.seed[0].keys!, 'auto')
    const anchor = selectedSwatch(ramp, { key: 0 })!
    expect(ramp.swatches.map((s) => s.weight)).toEqual(weights)
    expect(anchor.weight).toBe('550')
    expect(anchor.hex.toUpperCase()).toBe('#0070C1')
    expect(anchor.isOutOfGamut).toBe(true)
    expect(anchor.wcag_white.toFixed(2)).toBe('5.26')
    expect(anchor.wcag_black.toFixed(2)).toBe('3.99')
    expect(anchor.lab_d65_l.toFixed(2)).toBe('45.60')
    expect(chromaOf(anchor)).toBeCloseTo(0.1609, 5)
    expect(oklch(toColor(anchor.color)).h).toBeCloseTo(244.63)
  })

  it('tracks the selected key as its weight changes and keeps generated selections by weight', () => {
    const ramp = previewRamp(['#345', '#fff'], 'srgb')
    const anchor = selectedSwatch(ramp, { key: 0 })!
    const selection = selectionAt(ramp, anchor.index)
    const lighter = previewRamp(['#ddd', '#fff'], 'srgb')
    expect(selection).toEqual({ key: 0 })
    expect(selectedSwatch(lighter, selection)!.index).toBeLessThan(anchor.index)
    expect(selectionAt(ramp, 0)).toEqual({ key: 1 })
    expect(selectionAt(ramp, 12)).toEqual({ index: 12 })
    expect(selectedSwatch(lighter, { index: 12 })!.weight).toBe('500')
  })

  it('does not assign incomplete or overlapping keys to another key’s swatch', () => {
    const keys = [' #fff ', 'oklch(', '', '#ffffff', 'black']
    const ramp = previewRamp(keys, 'p3')
    expect(normalizeKeys(keys)).toEqual(['#fff', '#ffffff', 'black'])
    for (const key of [0, 1, 2])
      expect(selectedSwatch(ramp, { key })).toBeUndefined()
    expect(selectionAt(ramp, 0)).toEqual({ key: 3 })
    expect(selectionAt(ramp, weights.indexOf('999'))).toEqual({ key: 4 })
    expect(ramp.swatches[0].value.destination).toContain('display-p3')
  })

  it('keeps the neutral ramp available with no keys and a finite hue', () => {
    const ramp = previewRamp([], 'auto')
    expect(ramp.swatches).toHaveLength(weights.length)
    expect(ramp.swatches.filter((s) => s.isLock).map((s) => s.weight)).toEqual([
      '000',
      '999',
    ])
    expect(ramp.keyIndices.every((i) => i === undefined)).toBe(true)
    expect(oklch(toColor('#888')).h).toBe(0)
    expect(chromaOf(ramp.swatches[12])).toBeCloseTo(0)
  })
})
