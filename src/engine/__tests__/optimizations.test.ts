import { describe, expect, it } from 'vitest'
import { targets, weights } from '../constants'
import { equinox, optimizations } from '../optimizations'
import { weightContract } from './fixtures/scale-goldens'

describe('optimization presets', () => {
  it('lists Equinox first with all 25 generated weights', () => {
    expect(optimizations[0]).toBe(equinox)
    expect(equinox.name).toBe('Equinox')
    expect(equinox.values.map(({ weight }) => weight)).toEqual(weightContract)
  })

  it('keeps the original 22 Universal weights in their Equinox columns', () => {
    const universal = optimizations.find(({ name }) => name === 'Universal')!
    expect(
      universal.values.map(({ weight }) => weight).filter(Boolean),
    ).toEqual(
      '000 025 050 100 150 200 250 300 350 400 450 500 550 600 650 700 750 800 850 900 950 999'.split(
        ' ',
      ),
    )
  })

  it('aligns every preset with the same lightness targets and weight positions', () => {
    for (const preset of optimizations) {
      expect(preset.values.map(({ target }) => target)).toEqual(targets)
      expect(
        preset.values.map(({ universalWeight }) => universalWeight),
      ).toEqual(weights.map(Number))
    }
  })
})
