import type { PaletteSeed } from '@/src/engine'

export type OutputSpace = 'auto' | 'srgb' | 'oklch' | 'p3'

export type PaletteRecord = {
  id: number
  name: string
  seed: PaletteSeed[]
  outputSpace?: OutputSpace
}

const storageKey = 'tonalfoundry:palettes'
const legacyStorageKey = 'prismcolor:palettes'

const defaultOutputSpace: OutputSpace = 'auto'

const normalizePalette = (palette: PaletteRecord): PaletteRecord => ({
  ...palette,
  outputSpace: palette.outputSpace ?? defaultOutputSpace,
})

export const seedPalette: PaletteRecord = normalizePalette({
  id: 1,
  name: 'Prism',
  seed: [
    { index: 1, semantic: 'primary', keys: ['oklch(52.95% 0.1609 244.63)'] },
    {
      index: 2,
      semantic: 'secondary',
      keys: ['#867356', '#3a2f1e', '#cec6b9'],
    },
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
  ],
})

export const parsePaletteRouteId = (value: unknown): number | null => {
  if (typeof value !== 'string' || !/^[1-9]\d*$/.test(value)) return null
  const id = Number(value)
  return Number.isSafeInteger(id) ? id : null
}

export const resolveEditorPalette = (
  routeId: number,
  stored: PaletteRecord[],
  staged: PaletteRecord | null,
): PaletteRecord => {
  const storedPalette = stored.find((palette) => palette.id === routeId)
  if (storedPalette) return storedPalette
  if (staged?.id === routeId) return staged

  return {
    ...seedPalette,
    id: routeId,
    name: `Palette ${routeId}`,
    seed: seedPalette.seed.map((scale) => ({
      ...scale,
      keys: scale.keys ? [...scale.keys] : null,
    })),
  }
}

export const isEditorReady = (
  routeId: number | null,
  initializedPaletteId: number | null,
  paletteId: number,
) =>
  routeId !== null && routeId === initializedPaletteId && routeId === paletteId

const getDefaultPalettes = (): PaletteRecord[] => [seedPalette]

// Reading legacy data is side-effect free. Its first mutation migrates it under
// the same lock as every other collection write.
const readPalettes = (): PaletteRecord[] => {
  const raw =
    window.localStorage.getItem(storageKey) ??
    window.localStorage.getItem(legacyStorageKey)
  if (raw === null) return getDefaultPalettes()
  const parsed: PaletteRecord[] = JSON.parse(raw)
  if (!Array.isArray(parsed)) throw new Error('Invalid palette library')
  return parsed.length ? parsed.map(normalizePalette) : getDefaultPalettes()
}

export const loadPalettes = (): PaletteRecord[] => {
  if (typeof window === 'undefined') return getDefaultPalettes()
  try {
    return readPalettes()
  } catch {
    return getDefaultPalettes()
  }
}

const withLibraryLock = async <T>(operation: () => T): Promise<T> => {
  if (typeof window === 'undefined' || !navigator.locks) {
    throw new Error(
      'Palette changes require a browser with Web Locks on HTTPS or localhost.',
    )
  }
  return navigator.locks.request(storageKey, operation)
}

const updatePalettes = (update: (stored: PaletteRecord[]) => PaletteRecord[]) =>
  withLibraryLock(() => {
    const next = update(readPalettes())
    window.localStorage.setItem(
      storageKey,
      JSON.stringify(next.length ? next : getDefaultPalettes()),
    )
    return next
  })

export const upsertPalette = (palette: PaletteRecord) =>
  updatePalettes((stored) => {
    const record = normalizePalette(palette)
    const index = stored.findIndex((item) => item.id === record.id)
    if (index === -1) stored.push(record)
    else stored[index] = record
    return stored
  })

export const deletePalette = (id: number) =>
  updatePalettes((stored) => stored.filter((palette) => palette.id !== id))

const lastIdKey = 'tonalfoundry:last-palette-id'

export const createPaletteRecord = () =>
  withLibraryLock((): PaletteRecord => {
    const lastReserved = window.localStorage.getItem(lastIdKey)
    const highWater =
      lastReserved === null ? 0 : parsePaletteRouteId(lastReserved)
    if (highWater === null) throw new Error('Invalid palette ID counter')
    const nextId =
      readPalettes().reduce(
        (max, palette) => Math.max(max, palette.id),
        highWater,
      ) + 1
    if (!Number.isSafeInteger(nextId)) throw new Error('Palette IDs exhausted')
    // Abandoned drafts leave gaps. Reusing their IDs could invalidate open links.
    window.localStorage.setItem(lastIdKey, String(nextId))
    return normalizePalette({
      id: nextId,
      name: `New Palette ${nextId}`,
      seed: [
        {
          index: 1,
          semantic: 'Scale 1',
          keys: ['#6366f1'],
        },
      ],
    })
  })
