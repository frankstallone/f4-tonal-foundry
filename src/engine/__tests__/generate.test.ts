import { describe, expect, it } from 'vitest'
import { buildExportPayload, decodeSharePayload } from '@/src/lib/share'
import {
  generatePalette,
  PaletteInputError,
  type PaletteInput,
} from '../generate'
import { buildPalette } from '../palette'
import { weightContract } from './fixtures/scale-goldens'

const ocean = { name: 'ocean', anchor: '#2563eb', supporting: ['#67e8f9'] }
const coral = { name: 'coral', anchor: '#f06449' }

describe('generatePalette', () => {
  it('reproduces every dashboard swatch and identifies the supplied keys', () => {
    const input = { name: 'Côte 🌊', scales: [ocean, coral] }
    const { name, scales, previewUrl } = generatePalette(input)
    const preview = new URL(previewUrl)
    expect(preview.origin + preview.pathname).toBe(
      'https://tonal.frankstall.one/dashboard',
    )
    const payload = decodeSharePayload(preview.searchParams.get('share')!)
    const seed = [
      { index: 0, semantic: 'ocean', keys: ['#2563eb', '#67e8f9'] },
      { index: 1, semantic: 'coral', keys: ['#f06449'] },
    ]
    expect(payload).toEqual({ name: input.name, seed, outputSpace: 'srgb' })

    const dashboard = buildPalette(seed, { destinationSpace: 'srgb' })
    const exported = buildExportPayload(name, dashboard.values)
    expect(scales).toMatchObject(exported.scales)
    for (const scale of scales) {
      expect(scale.swatches.map((s) => s.weight)).toEqual(weightContract)
    }
    expect(scales.flatMap((s) => s.swatches.filter((w) => w.key))).toEqual([
      expect.objectContaining({
        weight: '150',
        key: 'supporting',
        hex: '#67e8f9',
      }),
      expect.objectContaining({ weight: '550', key: 'anchor', hex: '#2563eb' }),
      expect.objectContaining({ weight: '400', key: 'anchor', hex: '#f06449' }),
    ])
    expect(scales[0].swatches[12]).toMatchObject({
      weight: '500',
      hex: '#0c72ef',
    })
    expect(generatePalette(input)).toEqual({ name, scales, previewUrl })
  })

  it.each([
    ['#ABC', '#aabbcc'],
    ['oklch(50% 0 none)', '#636363'],
    ['oklch(.5 20% 300deg)', '#6a588a'],
    ['color(display-p3 1 0 0)', '#ff0b0c'],
  ])('maps %s to the editor’s sRGB output', (anchor, hex) => {
    const palette = generatePalette({ scales: [{ name: 'brand', anchor }] })
    expect(palette.name).toBe('Shared Palette')
    expect(
      palette.scales[0].swatches.find((s) => s.key === 'anchor')?.hex,
    ).toBe(hex)
  })

  it('exports the same OKLCH as the dashboard after normalization', () => {
    const scales = [
      { name: 'neutral', anchor: 'oklch(50% 0 none)' },
      { name: 'mapped', anchor: 'oklch(.55 .4 -40deg)' },
      { name: 'wide', anchor: 'color(display-p3 1 .25 0)' },
      { name: 'ends', anchor: '#fff', supporting: ['#000'] },
    ]
    const generated = generatePalette({ scales })
    const dashboard = buildPalette(
      scales.map(({ name, anchor, supporting = [] }, index) => ({
        index,
        semantic: name,
        keys: [anchor, ...supporting],
      })),
      { destinationSpace: 'srgb' },
    )
    const exported = buildExportPayload(generated.name, dashboard.values)
    expect(generated.scales).toMatchObject(exported.scales)
  })

  it('does not impose the hosted scale or key limits on local generation', () => {
    const scales = Array.from({ length: 6 }, (_, i) => ({
      name: 'scale-' + i,
      anchor: '#111',
      supporting: ['#333', '#555', '#777', '#999', '#bbb'],
    }))
    expect(generatePalette({ scales }).scales).toHaveLength(6)
  })

  it.each([
    [null, 'palette'],
    [{}, 'scales'],
    [{ scales: [] }, 'scales'],
    [{ name: '  ', scales: [ocean] }, 'name'],
    [{ name: 'a'.repeat(65), scales: [coral] }, 'name'],
    [{ scales: [null] }, 'scales[0]'],
    [{ scales: [coral, { ...ocean, name: ' coral ' }] }, 'scales[1].name'],
    [{ scales: [{ ...ocean, stepsDeltaE: 0 }] }, 'scales[0]'],
    [{ scales: [{ name: 'ocean' }] }, 'scales[0].anchor'],
    [{ scales: [{ ...coral, supporting: null }] }, 'scales[0].supporting'],
    [
      { scales: [{ ...coral, supporting: ['#fff', {}] }] },
      'scales[0].supporting[1]',
    ],
    [
      { scales: [{ ...coral, supporting: ['#f06448'] }] },
      'scales[0].supporting',
    ],
  ])('reports the invalid field for %j', (input, field) => {
    const run = () => generatePalette(input as PaletteInput)
    expect(run).toThrow(PaletteInputError)
    expect(run).toThrow(expect.objectContaining({ field }))
  })

  it.each([
    '',
    '#12345678',
    'not a color',
    'oklch(1 2 3)',
    'oklch(50% 0.2 none)',
    'oklch(0.5 0.2 100 / 0.5)',
    'color(display-p3 1 1)',
    'color(display-p3 2 0 0)',
    'color(display-p3 1 1 1 1)',
    'oklch(0.5 .1 1' + '0'.repeat(500) + ')',
  ])('rejects unsupported or out-of-range key %s', (anchor) => {
    expect(() =>
      generatePalette({ scales: [{ name: 'blue', anchor }] }),
    ).toThrow(PaletteInputError)
  })
})
