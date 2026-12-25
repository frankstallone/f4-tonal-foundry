import { toColor } from './color'
import { buildPalette } from './palette'
import { buildShareUrl, exportSwatch } from './serialize'

export interface ScaleInput {
  name: string
  anchor: string
  supporting?: readonly string[]
}

export interface PaletteInput {
  name?: string
  scales: readonly ScaleInput[]
}

export interface GeneratedSwatch {
  weight: string
  hex: string
  oklch: string
  key?: 'anchor' | 'supporting'
}

export interface GeneratedPalette {
  name: string
  scales: { name: string; swatches: GeneratedSwatch[] }[]
  previewUrl: string
}

export class PaletteInputError extends Error {
  constructor(
    readonly field: string,
    message: string,
  ) {
    super(message)
    this.name = 'PaletteInputError'
  }
}

function checkFields(value: unknown, path: string, allowed: string[]) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    throw new PaletteInputError(path, 'Expected an object.')
  }
  if (Object.keys(value).some((key) => !allowed.includes(key))) {
    throw new PaletteInputError(
      path,
      `Allowed fields are ${allowed.join(', ')}.`,
    )
  }
}

function readName(value: unknown, field: string) {
  const name = typeof value === 'string' ? value.trim() : ''
  if (!name || name.length > 64) {
    throw new PaletteInputError(field, 'Use a name of 1 to 64 characters.')
  }
  return name
}

// Bound the grammar before invoking Color.js. Its CSS parser also accepts
// incomplete functions, extra coordinates and arbitrary numeric ranges.
const hex = /^#(?:[\da-f]{3}|[\da-f]{6})$/i
const decimal = String.raw`(?:\d*\.)?\d+`
const channel = `${decimal}%?`
const oklch = new RegExp(
  `^oklch\\( *${channel} +${channel} +(?:-?${decimal}(?:deg)?|none) *\\)$`,
)
const p3 = new RegExp(
  `^color\\( *display-p3 +${channel} +${channel} +${channel} *\\)$`,
)

function readKey(value: unknown, field: string) {
  const key = typeof value === 'string' ? value.trim() : ''
  if (hex.test(key)) return key
  if (key.length <= 96 && (oklch.test(key) || p3.test(key))) {
    const color = toColor(key)
    const channels = color.coords.map(Number)
    if (color.spaceId === 'p3') {
      if (channels.every((channel) => channel <= 1)) return key
    } else {
      const [lightness, chroma, hue] = channels
      const validHue =
        Math.abs(hue) <= 360 || (chroma === 0 && Number.isNaN(hue))
      if (lightness <= 1 && chroma <= 0.4 && validHue) return key
    }
  }
  throw new PaletteInputError(
    field,
    'Use an opaque hex, OKLCH or Display P3 color within range.',
  )
}

/** Generate a palette locally. The preview URL encodes the inputs and makes no network request. */
export function generatePalette(input: PaletteInput): GeneratedPalette {
  checkFields(input, 'palette', ['name', 'scales'])
  const name =
    input.name === undefined ? 'Shared Palette' : readName(input.name, 'name')
  if (!Array.isArray(input.scales) || !input.scales.length) {
    throw new PaletteInputError('scales', 'Provide at least one scale.')
  }

  const names = new Set<string>()
  const seed = Array.from(input.scales, (scale: ScaleInput, index) => {
    const path = `scales[${index}]`
    checkFields(scale, path, ['name', 'anchor', 'supporting'])
    const semantic = readName(scale.name, `${path}.name`)
    if (names.has(semantic)) {
      throw new PaletteInputError(`${path}.name`, 'Scale names must be unique.')
    }
    names.add(semantic)
    const anchor = readKey(scale.anchor, `${path}.anchor`)
    const { supporting = [] } = scale
    if (!Array.isArray(supporting)) {
      throw new PaletteInputError(
        `${path}.supporting`,
        'Expected an array of colors.',
      )
    }
    const keys = [
      anchor,
      ...Array.from(supporting, (key, i) =>
        readKey(key, `${path}.supporting[${i}]`),
      ),
    ]
    return { index, semantic, keys }
  })

  const { values } = buildPalette(seed, { destinationSpace: 'srgb' })
  const scales = values.map((scale, i) => {
    // The editor only displays the last key at a weight. Never silently
    // drop an input color from a programmatically generated palette.
    const placed = scale.swatches.filter((s) => s.isAnchor || s.isKey)
    if (placed.length !== seed[i].keys.length) {
      throw new PaletteInputError(
        `scales[${i}].supporting`,
        'Two keys share a weight. Choose colors with different lightness.',
      )
    }
    return {
      name: scale.semantic,
      swatches: scale.swatches.map((swatch) => {
        // These opaque swatches come straight from the engine. For an
        // OKLCH origin its already formatted CSS is the export value.
        // Reconstruct other colors through the usual conversion path.
        const result: GeneratedSwatch =
          swatch.color.spaceId === 'oklch'
            ? {
                weight: swatch.weight,
                hex: swatch.hex,
                oklch: swatch.value.origin,
              }
            : exportSwatch(swatch)
        if (swatch.isAnchor) result.key = 'anchor'
        if (swatch.isKey) result.key = 'supporting'
        return result
      }),
    }
  })
  const previewUrl = buildShareUrl('https://tonal.frankstall.one', {
    name,
    seed,
    outputSpace: 'srgb',
  })
  return { name, scales, previewUrl }
}
