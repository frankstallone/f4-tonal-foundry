import { describe, expect, it } from 'vitest'
import { buildPalette } from '../palette'
import { targets } from '../constants'
import { secondaryGolden, weightContract } from './fixtures/scale-goldens'

const paletteSeed = [
  { index: 9, semantic: 'primary', keys: ['oklch(52.95% 0.1609 244.63)'] },
  { index: 2, semantic: 'secondary', keys: ['#867356', '#3a2f1e', '#cec6b9'] },
  { index: 3, semantic: 'positive', keys: ['#007c00'] },
  { index: 4, semantic: 'negative', keys: ['#d80000'] },
  { index: 5, semantic: 'highlight', keys: ['#ffc107'] },
  {
    index: 6,
    semantic: 'info',
    keys: ['#035ef9', '#d2e3ff', '#013391', '#0248c3', '#91b9ff'],
  },
  { index: 7, semantic: 'system', keys: ['#0A66D8'] },
  { index: 8, semantic: 'neutral', keys: null },
]

describe('buildPalette', () => {
  it('targets evenly spaced shadow lightness across Prism scales', () => {
    const palette = buildPalette(paletteSeed)
    for (const scale of palette.values) {
      const shadows = scale.swatches.slice(-5)
      const expected = [10, 7.5, 5, 2.5, 0]
      shadows.forEach((swatch, i) => {
        expect(targets[swatch.index]).toBe(expected[i])
        expect(Math.abs(swatch.lab_d65_l - expected[i])).toBeLessThan(0.25)
      })
    }
  })

  it('preserves seed order, scale IDs, and the requested destination space', () => {
    const expectedOrder = paletteSeed.map(({ index, semantic }) => [
      index,
      semantic,
    ])
    const palette = buildPalette(paletteSeed, { destinationSpace: 'srgb' })

    expect(palette.values.map(({ id, semantic }) => [id, semantic])).toEqual(
      expectedOrder,
    )
    palette.values.forEach((scale) => {
      expect(scale.destinationSpace).toBe('srgb')
      expect(scale.swatches).toHaveLength(targets.length)
      expect(scale.swatches.map((swatch) => swatch.weight)).toEqual(
        weightContract,
      )
    })

    expect(palette.values[0].swatches[0].value.destination).toBe(
      'rgb(100% 100% 100%)',
    )
    const secondary = palette.values.find(
      (scale) => scale.semantic === secondaryGolden.semantic,
    )
    expect(secondary?.swatches[12].value.destination).toBe(
      secondaryGolden.representative[1].destination,
    )
  })
})
