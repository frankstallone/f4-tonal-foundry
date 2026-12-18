import { describe, expect, it } from 'vitest'
import { buildPalette, weights } from '@/src/engine'
import { generatePalette } from '@/src/engine/generate'
import { buildShareUrl } from '@/src/engine/serialize'
import { migratePalette } from './migrate'
import { seedPalette } from './palettes'
import {
  buildAgentPrompt,
  buildExportPayload,
  decodeSharePayload,
} from './share'

const coast = {
  name: 'Côte 🌊',
  scales: [
    { name: 'Sea blue', anchor: '#2563eb', supporting: ['#67e8f9', '#123456'] },
    { name: 'Flame', anchor: 'color(display-p3 1 0 0)' },
  ],
}
const migrate = (data: unknown) => migratePalette(JSON.stringify(data))
function previousPalette() {
  const result = generatePalette(coast)
  for (const scale of result.scales) {
    scale.swatches = scale.swatches.filter(
      (s) => !['925', '975'].includes(s.weight),
    )
  }
  return result
}

describe('palette migration', () => {
  it('prefers original keys from the preview over mapped or rounded result colors', () => {
    const old = previousPalette()
    const { current, updated, scales, note } = migrate(old)
    expect(current).toEqual(old.scales)
    expect(note).toBeUndefined()
    expect(updated).toEqual(generatePalette(coast))
    expect(scales).toMatchObject(
      coast.scales.map(({ name }) => ({
        name,
        added: ['925', '975'],
        changed: [],
      })),
    )
    expect(migrate(updated).scales).toMatchObject([
      { added: [], changed: [] },
      { added: [], changed: [] },
    ])
  })

  it('compares by weight and detects changed hex and OKLCH values outside the shadows', () => {
    const old = previousPalette()
    const cells = old.scales[0].swatches
    cells[1].hex = '#abcdef'
    cells[2].oklch = 'oklch(80% 0 none)'
    cells.reverse()
    const result = migrate(old)
    expect(result.scales[0].changed).toEqual(['025', '050'])
    expect(result.scales[1].changed).toEqual([])
    expect(result.updated).toEqual(generatePalette(coast))
  })

  it('replays the old targets for input and links when a dark anchor changes position', () => {
    const input = {
      scales: [
        { name: 'Dusk', anchor: '#171717' },
        { name: 'Ink', anchor: '#090909' },
      ],
    }
    const newPalette = generatePalette(input)
    const result = migrate(input)
    expect(migratePalette(newPalette.previewUrl)).toEqual(result)
    expect(result.updated).toEqual(newPalette)
    expect(result.note).toMatch(/reconstructed/)
    expect(
      result.current.map((scale) => scale.swatches.find((s) => s.key)?.weight),
    ).toEqual(['900', '999'])
    expect(
      result.updated.scales.map(
        (scale) => scale.swatches.find((s) => s.key)?.weight,
      ),
    ).toEqual(['925', '975'])
    expect(result.scales.map((scale) => scale.changed)).toEqual([
      ['900'],
      ['999'],
    ])
  })

  it('accepts marked results without a URL and warns about key precision', () => {
    const { name, scales } = previousPalette()
    const result = migrate({ name, scales })
    expect(result.note).toMatch(/marked/)
    expect(result.updated.scales[0]).toEqual(generatePalette(coast).scales[0])
  })

  it('keeps shared editor names, output space and a keyless neutral scale', () => {
    const url = buildShareUrl('http://localhost:3000', seedPalette)
    const result = migratePalette(url)
    const { values } = buildPalette(seedPalette.seed)
    const { name, scales } = buildExportPayload('Prism', values)
    expect(result.updated).toMatchObject({ name, scales })
    const share = new URL(result.updated.previewUrl).searchParams.get('share')!
    expect(decodeSharePayload(share)).toMatchObject({
      seed: seedPalette.seed,
      outputSpace: 'auto',
    })
    const json = buildAgentPrompt(seedPalette, values).split('\n').at(-1)!
    expect(migratePalette(json).updated.scales).toEqual(result.updated.scales)
    expect(() => migrate({ name, scales })).toThrow(/Missing source keys/)
  })

  it('does not silently drop keys that collide in the new scale', () => {
    const seed = [{ index: 0, semantic: 'Blue', keys: ['#123456', '#123457'] }]
    expect(() =>
      migratePalette(buildShareUrl('https://example.org', { seed })),
    ).toThrow(/share a weight/)
  })

  it('prevents incomplete or mismatched imports from replacing a palette', () => {
    const old = previousPalette()
    expect(() => migratePalette(':root { --sea-500: #123456 }')).toThrow(
      /Missing source keys/,
    )
    expect(() => migrate({ scales: [{ name: 'Blue' }] })).toThrow(
      /Missing source keys/,
    )
    old.scales[0].name = 'Other'
    expect(() => migrate(old)).toThrow(/different palettes/)
    old.scales[0].swatches.pop()
    expect(() => migrate(old)).toThrow(/incomplete/)
    expect(() =>
      migratePalette('https://example.org/dashboard?share=bad'),
    ).toThrow(/preview URL/)
    expect(() => migratePalette('{bad')).toThrow(/valid Tonal Foundry JSON/)
    expect(() => migrate({ color: { blue: { '900': '#123456' } } })).toThrow(
      /Missing source keys/,
    )
    expect(() =>
      migrate({ scales: [{ name: 'Blue', anchor: 'oops' }] }),
    ).toThrow(/scales\[0\].anchor/)
    expect(
      migrate(coast).updated.scales[0].swatches.map((s) => s.weight),
    ).toEqual(weights)
  })
})
