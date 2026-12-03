import { describe, expect, it } from 'vitest'
import { buildScale } from '@/src/engine/scale'
import { buildDtcgTokens } from './share'

const inheritedNames = [
  '__proto__',
  'constructor',
  'prototype',
  'toString',
  'hasOwnProperty',
]

const ambientTargets = [
  Object,
  Object.prototype,
  Object.prototype.toString,
  Object.prototype.hasOwnProperty,
]

type AmbientSnapshot = Array<{
  target: object
  descriptors: PropertyDescriptorMap
}>

const captureAmbient = (): AmbientSnapshot =>
  ambientTargets.map((target) => ({
    target,
    descriptors: Object.getOwnPropertyDescriptors(target),
  }))

const restoreAmbient = (snapshot: AmbientSnapshot) => {
  snapshot.forEach(({ target, descriptors }) => {
    Reflect.ownKeys(target).forEach((key) => {
      if (!Object.hasOwn(descriptors, key)) {
        Reflect.deleteProperty(target, key)
      }
    })
    Object.defineProperties(target, descriptors)
  })
}

const makeScale = (semantic: string, key = '#3366ff') => {
  const scale = buildScale({ id: 1, semantic, keys: [key] })
  const anchor = scale.swatches.find((swatch) => swatch.isAnchor)
  if (!anchor) throw new Error('Missing fixture anchor')
  return { ...scale, swatches: [anchor] }
}

const exportWithAmbientGuard = (paletteName: string, scaleName: string) => {
  const before = captureAmbient()
  let after: AmbientSnapshot | undefined
  let tokens: ReturnType<typeof buildDtcgTokens> | undefined

  try {
    tokens = buildDtcgTokens(paletteName, [makeScale(scaleName)])
    after = captureAmbient()
  } finally {
    restoreAmbient(before)
  }

  if (!tokens || !after) throw new Error('DTCG export did not complete')
  expect(after).toEqual(before)
  return tokens
}

describe('buildDtcgTokens', () => {
  it.each(inheritedNames)('treats %s as an inert Palette name', (name) => {
    const tokens = exportWithAmbientGuard(name, 'primary')

    expect(Object.getPrototypeOf(tokens.color)).toBeNull()
    expect(Object.hasOwn(tokens.color, name)).toBe(true)
    expect(Object.getPrototypeOf(tokens.color[name])).toBeNull()
    expect(Object.hasOwn(tokens.color[name], 'primary')).toBe(true)
    expect(Object.getPrototypeOf(tokens.color[name].primary)).toBeNull()
    expect(Object.keys(JSON.parse(JSON.stringify(tokens)).color)).toContain(
      name,
    )
  })

  it.each(inheritedNames)('treats %s as an inert Scale name', (name) => {
    const tokens = exportWithAmbientGuard('Prism', name)
    const palette = tokens.color.Prism

    expect(Object.getPrototypeOf(tokens.color)).toBeNull()
    expect(Object.getPrototypeOf(palette)).toBeNull()
    expect(Object.hasOwn(palette, name)).toBe(true)
    expect(Object.getPrototypeOf(palette[name])).toBeNull()
    expect(Object.hasOwn(palette[name], '500')).toBe(true)
    expect(
      Object.keys(JSON.parse(JSON.stringify(tokens)).color.Prism),
    ).toContain(name)
  })

  it('serializes missing endpoint hues in a full scale', () => {
    const scale = buildScale({ id: 1, semantic: 'primary', keys: ['#3366ff'] })
    const tokens = buildDtcgTokens('Prism', [scale])
    const swatches = JSON.parse(JSON.stringify(tokens)).color.Prism.primary

    expect(swatches['999'].$value.components).toEqual([0, 0, 'none'])
    expect(swatches['000'].$value.components).toEqual([
      1,
      expect.closeTo(0, 12),
      'none',
    ])
    expect(swatches['500'].$value.components[2]).toBeCloseTo(265.28, 2)
  })

  it('preserves explicitly missing OKLCH components in JSON', () => {
    const scale = makeScale('neutral', 'oklch(50% none none)')
    const tokens = buildDtcgTokens('Prism', [scale])
    const swatches = JSON.parse(JSON.stringify(tokens)).color.Prism.neutral

    expect(swatches['600'].$value.components).toEqual([0.5, 'none', 'none'])
  })

  it('keeps the ordinary JSON contract and distinct Scale groups', () => {
    const tokens = buildDtcgTokens('Prism', [
      makeScale('primary'),
      makeScale('secondary', '#867356'),
    ])

    expect(JSON.parse(JSON.stringify(tokens))).toEqual({
      color: {
        Prism: {
          primary: {
            '500': {
              $type: 'color',
              $value: {
                colorSpace: 'oklch',
                components: [
                  0.5725937358706883, 0.2337523292587603, 265.2835592281915,
                ],
                alpha: 1,
              },
              $extensions: {
                hex: '#3366ff',
                css: 'oklch(57.259% 0.23375 265.28)',
              },
            },
          },
          secondary: {
            '500': {
              $type: 'color',
              $value: {
                colorSpace: 'oklch',
                components: [
                  0.5657577786586568, 0.0482236064325899, 78.04336588596732,
                ],
                alpha: 1,
              },
              $extensions: {
                hex: '#867356',
                css: 'oklch(56.576% 0.04822 78.043)',
              },
            },
          },
        },
      },
    })
  })
})
