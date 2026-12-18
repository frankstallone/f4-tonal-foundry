import { describe, expect, it } from 'vitest'
import Color from 'colorjs.io'
import { buildPalette } from '@/src/engine'
import { seedPalette } from './palettes'
import { extendCss } from './extend-css'

const neutral = '--Neutral-900: #1c1c1c; --Neutral-950: #111111;'
const blue = '--color-sea-blue-900: #001d39; --color-sea-blue-950: #001226;'

describe('CSS palette extension', () => {
  it('preserves all 191 inputs across nine synthetic scales with optional endpoints', () => {
    const { values } = buildPalette([
      ...seedPalette.seed,
      { index: 8, semantic: 'purple', keys: ['#7042ab'] },
    ])
    const lines = values.flatMap(({ semantic, swatches }) =>
      swatches
        .filter(
          (s) =>
            !['925', '975'].includes(s.weight) &&
            (semantic === 'neutral' || !['000', '999'].includes(s.weight)),
        )
        .map((s) => `--${semantic}-${s.weight}: ${s.hex};`),
    )
    const text = lines.join('\n')
    const { count, scales, declarations } = extendCss(`:root { ${text} }`, true)
    expect(count).toBe(191)
    expect(scales).toHaveLength(9)
    expect(scales.filter((s) => s.usesBlack)).toHaveLength(8)
    expect(scales.flatMap((s) => s.issues)).toEqual([])
    expect(declarations).toHaveLength(18)
    for (const scale of scales) {
      expect([...scale.additions.keys()]).toEqual(['925', '975'])
      for (const [w, color] of scale.additions) {
        const lightness = new Color(color).getAll('lab-d65')[0]
        expect(
          Math.abs(lightness - (w === '925' ? 7.5 : 2.5)),
        ).toBeLessThanOrEqual(0.3)
      }
    }
    const again = extendCss([text, ...declarations].join('\n'), true)
    expect(again.count).toBe(209)
    expect(again.declarations).toEqual([])
    expect(
      again.scales.flatMap((s) =>
        Array.from(
          s.colors,
          ([weight, value]) => `--${s.name}-${weight}: ${value};`,
        ),
      ),
    ).toEqual(expect.arrayContaining(lines))
    expect(extendCss(text, false).declarations).toHaveLength(10)
  })

  it('matches the prototype for hex ramps and keeps names, comments and omitted endpoints straight', () => {
    const css = `@theme inline { /* --Neutral-925: red; */ ${neutral} ${blue} --plain: 1px; }`
    expect(extendCss(css, true).declarations).toEqual([
      '--Neutral-925: #171717;',
      '--Neutral-975: #090909;',
      '--color-sea-blue-925: #00172f;',
      '--color-sea-blue-975: #000a18;',
    ])
    const disabled = extendCss(css, false)
    expect(disabled.declarations).toHaveLength(2)
    expect(disabled.scales[0].issues.join()).toMatch(/975 needs 999/)
  })

  it('keeps an existing weight and interpolates toward a supplied endpoint, even if it is not black', () => {
    const css = neutral + '--Neutral-925: #151515; --Neutral-999: #000407;'
    const result = extendCss(css, true)
    expect(result.scales[0].usesBlack).toBe(false)
    expect(result.declarations).toEqual(extendCss(css, false).declarations)
    expect(result.declarations).toHaveLength(1)
    expect(result.declarations[0]).toBe('--Neutral-975: #050a0c;')
  })

  it('accepts OKLCH, P3 and neutral colors without a numeric hue', () => {
    const css =
      '--a-900: oklch(22% 0 none); --a-950: oklch(17% 0 none); --b-900: color(display-p3 0.22 0 0); --b-950: color(display-p3 0.15 0 0);'
    const result = extendCss(css, true)
    expect(result.scales.flatMap((s) => s.issues)).toEqual([])
    expect(result.declarations).toHaveLength(4)
    for (const line of result.declarations) expect(line).toMatch(/oklch\(/)
  })

  it('never replaces aliases, transparent values or non-bracketing colors with guesses', () => {
    const css =
      neutral +
      '--Neutral-925: var(--ink);--Neutral-999: #0000; --a-900: #161616; --a-950: #1d1d1d;'
    const result = extendCss(css, true)
    // The 950 → black interval is still valid on the second scale.
    expect(result.declarations).toEqual(['--a-975: #090909;'])
    expect(result.scales[0].issues.join()).toContain('925, 999')
    expect(result.scales[1].issues.join()).toMatch(/Skipped 925/)
  })

  it('rejects malformed CSS, missing declarations, multiple themes and duplicate weights', () => {
    expect(() => extendCss(':root{', true)).toThrow()
    expect(() => extendCss('/* --red-900: #fff; */', true)).toThrow(
      /weighted CSS/,
    )
    expect(() => extendCss(`:root{${blue}} .dark{${blue}}`, true)).toThrow(
      /one rule/,
    )
    expect(() => extendCss(neutral + neutral, true)).toThrow(/Duplicate/)
  })
})
