import { targets, weights } from '@/src/engine/constants'
import { gamutMap, toColor } from '@/src/engine/color'
import {
  generatePalette,
  PaletteInputError,
  type GeneratedPalette,
  type GeneratedSwatch,
  type PaletteInput,
} from '@/src/engine/generate'
import { buildScaleRamp } from '@/src/engine/scale'
import {
  buildShareUrl,
  exportSwatch,
  type OutputSpace,
} from '@/src/engine/serialize'
import type { PaletteSeed } from '@/src/engine/types'
import { parseKey, resolveOutputSpace } from './inspector'
import { decodeSharePayload } from './share'

export const maxImportSize = 2 * 1024 * 1024
type Scales = GeneratedPalette['scales']

export type Migration = {
  updated: GeneratedPalette
  current: Scales
  scales: {
    name: string
    space: string
    anchor: string
    added: string[]
    changed: string[]
  }[]
  note?: string
}

const previousTargets = targets.filter(
  (target) => target !== 7.5 && target !== 2.5,
)
export class MissingSourceKeysError extends Error {
  constructor() {
    super('Missing source keys')
  }
}
const reconstructed =
  'The Current row is reconstructed from your original keys using the previous 23 weights.'
const invalidLink =
  'Use a Tonal Foundry preview URL containing a valid share parameter.'

function readPreview(text: string) {
  const url = URL.canParse(text) ? new URL(text) : null
  const share = url?.searchParams.get('share')
  if (!share || !url || !['http:', 'https:'].includes(url.protocol))
    throw new Error(invalidLink)
  const payload = decodeSharePayload(share)
  if (!payload?.seed.length) throw new Error(invalidLink)
  const seed = payload.seed.map(({ index, semantic, keys }) => ({
    index,
    semantic,
    keys,
  }))
  return {
    name: payload.name?.trim() || 'Shared Palette',
    seed,
    outputSpace: payload.outputSpace ?? 'auto',
  }
}

function record(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === 'object' && !Array.isArray(value)
}

function isOklch(value: unknown): value is string {
  if (
    typeof value !== 'string' ||
    value.length > 128 ||
    !/^oklch\([^()\s]+\s+[^()\s]+\s+[^()\s]+\)$/i.test(value)
  )
    return false
  const color = parseKey(value)
  return (
    color?.spaceId === 'oklch' &&
    color.alpha === 1 &&
    color.coords.every(
      (channel, i) =>
        Number.isFinite(Number(channel)) ||
        (i === 2 && value.endsWith(' none)')),
    )
  )
}

function readSnapshot(scale: Record<string, unknown>): Scales[number] {
  const { name, swatches } = scale
  if (typeof name !== 'string' || !Array.isArray(swatches))
    throw new Error('Each scale needs a name and its full list of swatches.')
  const seen = new Set<string>()
  const colors = swatches.map((s): GeneratedSwatch => {
    if (
      !record(s) ||
      typeof s.weight !== 'string' ||
      !weights.some((w) => w === s.weight) ||
      seen.has(s.weight) ||
      typeof s.hex !== 'string' ||
      !/^#[0-9a-f]{6}$/i.test(s.hex) ||
      !isOklch(s.oklch) ||
      (s.key !== undefined && s.key !== 'anchor' && s.key !== 'supporting')
    ) {
      throw new Error(
        `Check the swatches in “${name}”. Each needs a unique weight, hex and OKLCH value.`,
      )
    }
    seen.add(s.weight)
    return { weight: s.weight, hex: s.hex, oklch: s.oklch, key: s.key }
  })
  if (
    weights.some(
      (w) => w !== '925' && w !== '975' && w !== '075' && !seen.has(w),
    )
  ) {
    throw new Error(
      `“${name}” is incomplete. Use the full CLI or API result, or paste the preview URL.`,
    )
  }
  return { name, swatches: colors }
}

function markedInput(scales: Scales) {
  // A byte-exact hex key can be recovered when both representations agree.
  const keyColor = (s: GeneratedSwatch) =>
    gamutMap(toColor(s.hex), 'oklch') === s.oklch ? s.hex : s.oklch
  return scales.map(({ name, swatches }) => {
    const anchors = swatches.filter((s) => s.key === 'anchor')
    if (anchors.length !== 1) throw new MissingSourceKeysError()
    return {
      name,
      anchor: keyColor(anchors[0]),
      supporting: swatches.filter((s) => s.key === 'supporting').map(keyColor),
    }
  })
}

type Source = ReturnType<typeof readPreview> & {
  updated?: GeneratedPalette
  current?: Scales
  note?: string
}

function parseSource(text: string): Source {
  if (/^https?:/i.test(text))
    return { ...readPreview(text), note: reconstructed }
  if (!text.startsWith('{') && !text.startsWith('['))
    throw new MissingSourceKeysError()
  let data: unknown
  try {
    data = JSON.parse(text)
  } catch {
    throw new Error('Paste valid Tonal Foundry JSON or a preview URL.')
  }
  if (
    !record(data) ||
    !Array.isArray(data.scales) ||
    !data.scales.length ||
    !data.scales.every(record)
  )
    throw new MissingSourceKeysError()

  const current = data.scales.some((s) => 'swatches' in s)
    ? data.scales.map(readSnapshot)
    : undefined
  if ('previewUrl' in data) {
    if (typeof data.previewUrl !== 'string') throw new Error(invalidLink)
    const source = readPreview(data.previewUrl)
    if (
      !current ||
      data.name !== source.name ||
      current.length !== source.seed.length ||
      current.some((scale, i) => scale.name !== source.seed[i].semantic)
    ) {
      throw new Error(
        'The preview URL and JSON describe different palettes. Use the original result or paste just the preview URL.',
      )
    }
    return { ...source, current }
  }

  // The JSON in an editor agent prompt carries keys alongside its swatches.
  if (current && data.scales.every((s) => 'anchor' in s)) {
    const seed = data.scales.map(({ name, anchor, supporting = [] }, index) => {
      if (
        typeof name !== 'string' ||
        !(anchor === null || typeof anchor === 'string') ||
        !Array.isArray(supporting) ||
        !supporting.every((key) => typeof key === 'string') ||
        (anchor === null && supporting.length)
      )
        throw new MissingSourceKeysError()
      return {
        index,
        semantic: name,
        keys: anchor === null ? null : [anchor, ...supporting],
      }
    })
    const outputSpace = data.outputSpace ?? 'srgb'
    if (
      outputSpace !== 'srgb' &&
      outputSpace !== 'p3' &&
      outputSpace !== 'auto' &&
      outputSpace !== 'oklch'
    )
      throw new Error('Unknown palette output space.')
    return {
      name: typeof data.name === 'string' ? data.name : 'Shared Palette',
      seed,
      outputSpace,
      current,
    }
  }
  if (!current && data.scales.some((s) => !('anchor' in s)))
    throw new MissingSourceKeysError()
  const input: unknown = current
    ? { name: data.name, scales: markedInput(current) }
    : data
  // Let the CLI's own validator handle original input, including colliding keys.
  const updated = generatePalette(input as PaletteInput)
  return {
    ...readPreview(updated.previewUrl),
    updated,
    current,
    note: current
      ? 'Using marked key colors. For original precision, paste the preview URL.'
      : reconstructed,
  }
}

function replay(
  seed: PaletteSeed[],
  outputSpace: OutputSpace,
  previous: boolean,
): Scales {
  return seed.map(({ semantic: name, keys }) => {
    const { swatches } = buildScaleRamp(
      keys ?? [],
      { destinationSpace: resolveOutputSpace(outputSpace) },
      previous ? previousTargets : targets,
    )
    if (
      !previous &&
      swatches.filter((s) => s.isKey || s.isAnchor).length !==
        (keys?.length ?? 0)
    ) {
      throw new Error(
        `Two keys in “${name}” share a weight. Separate them before migrating.`,
      )
    }
    return {
      name,
      swatches: swatches.map((s) => {
        const color: GeneratedSwatch = exportSwatch(s)
        if (s.isAnchor) color.key = 'anchor'
        if (s.isKey) color.key = 'supporting'
        return color
      }),
    }
  })
}

function sameColor(a: GeneratedSwatch, b: GeneratedSwatch) {
  if (a.hex.toLowerCase() !== b.hex.toLowerCase()) return false
  return (
    a.oklch === b.oklch ||
    gamutMap(toColor(a.oklch), 'oklch') === gamutMap(toColor(b.oklch), 'oklch')
  )
}

export function migratePalette(text: string): Migration {
  if (text.length > maxImportSize) throw new Error('Use a palette under 2 MB.')
  try {
    const source = parseSource(text.trim())
    const { name, seed, outputSpace } = source
    const names = new Set<string>()
    for (const { semantic, keys } of seed) {
      if (!semantic.trim() || names.has(semantic))
        throw new Error('Give each scale a unique name.')
      names.add(semantic)
      if (
        keys?.some((key) => key.length > 256 || parseKey(key)?.alpha !== 1) ||
        (keys?.length ?? 0) > weights.length
      )
        throw new Error(`Check the source keys for “${semantic}”.`)
    }
    const updated = source.updated ?? {
      name,
      scales: replay(seed, outputSpace, false),
      previewUrl: buildShareUrl('https://tonal.frankstall.one', {
        name,
        seed,
        outputSpace,
      }),
    }
    const current = source.current ?? replay(seed, outputSpace, true)
    const scales = updated.scales.map(({ name, swatches }, i) => {
      const old = new Map(current[i].swatches.map((s) => [s.weight, s]))
      const changed: string[] = []
      const added: string[] = []
      for (const swatch of swatches) {
        const before = old.get(swatch.weight)
        if (!before) added.push(swatch.weight)
        else if (!sameColor(before, swatch)) changed.push(swatch.weight)
      }
      const key = seed[i].keys?.[0]
      const space = key ? toColor(key).spaceId : 'srgb'
      const anchor =
        swatches.find((s) => s.key === 'anchor') ??
        swatches.find((s) => s.weight === '500')!
      return {
        name,
        anchor: anchor.oklch,
        space:
          space === 'srgb'
            ? 'sRGB'
            : space === 'p3'
              ? 'Display P3'
              : space.toUpperCase(),
        added,
        changed,
      }
    })
    return { current, updated, scales, note: source.note }
  } catch (error) {
    if (error instanceof PaletteInputError)
      throw new Error(`${error.field} · ${error.message}`)
    throw error
  }
}
