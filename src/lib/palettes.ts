import type { PaletteSeed } from '@/src/engine'
import type { OutputSpace } from '@/src/engine/serialize'

export type { OutputSpace }

export type PaletteId = number | `p-${string}`

export type PaletteRecord = {
  id: PaletteId
  name: string
  seed: PaletteSeed[]
  outputSpace?: OutputSpace
}

const storageKey = 'tonalfoundry:library:v1'
const draftStorageKey = (id: PaletteId) => `tonalfoundry:palette-draft:v1:${id}`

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

export const parsePaletteRouteId = (value: unknown): PaletteId | null => {
  if (typeof value === 'string' && /^p-[a-f0-9]{32}$/.test(value))
    return value as PaletteId
  if (typeof value !== 'string' || !/^[1-9]\d*$/.test(value)) return null
  const id = Number(value)
  return Number.isSafeInteger(id) ? id : null
}

export const resolveEditorPalette = (
  routeId: PaletteId,
  stored: PaletteRecord[],
  draft: PaletteRecord | null,
): PaletteRecord | null => {
  const storedPalette = stored.find((palette) => palette.id === routeId)
  if (storedPalette) return storedPalette
  return draft?.id === routeId ? draft : null
}

export const isPaletteSeed = (value: unknown): value is PaletteSeed => {
  if (!value || typeof value !== 'object') return false
  const scale = value as PaletteSeed
  return (
    Number.isFinite(scale.index) &&
    typeof scale.semantic === 'string' &&
    (scale.keys === null ||
      (Array.isArray(scale.keys) &&
        scale.keys.every((key) => typeof key === 'string')))
  )
}

export const readPaletteDraft = (id: PaletteId): PaletteRecord | null => {
  if (typeof window === 'undefined') return null
  try {
    const raw = window.sessionStorage.getItem(draftStorageKey(id))
    if (raw === null) return null
    const draft = JSON.parse(raw) as PaletteRecord | null
    if (
      draft?.id !== id ||
      typeof draft.name !== 'string' ||
      !Array.isArray(draft.seed) ||
      !draft.seed.every(isPaletteSeed) ||
      (draft.outputSpace !== undefined &&
        !['auto', 'srgb', 'oklch', 'p3'].includes(draft.outputSpace))
    ) {
      return null
    }
    return draft
  } catch {
    return null
  }
}

export const clearPaletteDraft = (id: PaletteId): void => {
  if (typeof window === 'undefined') return
  try {
    window.sessionStorage.removeItem(draftStorageKey(id))
  } catch {
    // Session storage can be unavailable even when the editor is open.
  }
}

export const writePaletteDraft = (record: PaletteRecord): boolean => {
  if (typeof window === 'undefined') return false
  try {
    window.sessionStorage.setItem(
      draftStorageKey(record.id),
      JSON.stringify(record),
    )
    return true
  } catch {
    clearPaletteDraft(record.id)
    return false
  }
}

type StoredPalette = { record: PaletteRecord; instance: string }

const starter = { record: seedPalette, instance: 'starter-prism' }

const readEntries = (): StoredPalette[] => {
  const raw = window.localStorage.getItem(storageKey)
  if (raw === null) return [starter]
  const entries: StoredPalette[] = JSON.parse(raw)
  if (
    !Array.isArray(entries) ||
    !entries.length ||
    !entries.every(
      (entry) =>
        entry?.record &&
        typeof entry.instance === 'string' &&
        parsePaletteRouteId(String(entry.record.id)) === entry.record.id &&
        typeof entry.record.name === 'string' &&
        Array.isArray(entry.record.seed),
    )
  ) {
    throw new Error('Could not read the saved palette library.')
  }
  return entries
}

export const loadPaletteLibrary = () => {
  let entries = [starter]
  if (typeof window !== 'undefined') {
    try {
      entries = readEntries()
    } catch {
      // Keep read-only previews available. Writes must successfully read storage.
    }
  }
  const instances = new Map(
    entries.map(({ record, instance }) => [record.id, instance]),
  )
  return {
    palettes: entries.map(({ record }) => record),
    instanceOf: (id: PaletteId) => instances.get(id) ?? null,
  }
}

export const loadPalettes = () => loadPaletteLibrary().palettes

const writePalette = async (
  id: PaletteId,
  record: PaletteRecord | null,
  expectedInstance: string | null,
  signal?: AbortSignal,
): Promise<PaletteId> => {
  if (typeof window === 'undefined' || !navigator.locks) {
    throw new Error(
      'Saving and deleting palettes require Web Locks on HTTPS or localhost.',
    )
  }
  return navigator.locks.request(storageKey, { signal }, async () => {
    // Chrome can grant the next lock before it delivers the previous tab's
    // storage change. Allow one frame for propagation before reading. A timer
    // also runs in background tabs where animation frames are suspended.
    await new Promise<void>((resolve) => setTimeout(resolve, 16))
    signal?.throwIfAborted()
    const entries = readEntries()
    const index = entries.findIndex((entry) => entry.record.id === id)
    const current = entries[index]
    if (expectedInstance === null && current)
      throw new Error(
        'This palette ID has already been saved. Reopen it to edit.',
      )
    if (expectedInstance !== null && !current)
      throw new Error('This palette was deleted in another tab.')
    if (current && expectedInstance !== current.instance)
      throw new Error('This palette changed in another tab. Reopen it to edit.')

    if (record && current)
      entries[index] = { record, instance: current.instance }
    else if (record) entries.push({ record, instance: createPaletteId() })
    else entries.splice(index, 1)
    if (!entries.length)
      entries.push({ record: seedPalette, instance: createPaletteId() })
    window.localStorage.setItem(storageKey, JSON.stringify(entries))
    return id
  })
}

export const savePalette = (
  palette: PaletteRecord,
  expectedInstance: string | null,
  signal?: AbortSignal,
) =>
  writePalette(palette.id, normalizePalette(palette), expectedInstance, signal)

export const deletePalette = (
  id: PaletteId,
  expectedInstance: string,
  signal?: AbortSignal,
) => writePalette(id, null, expectedInstance, signal)

const createPaletteId = (): `p-${string}` => {
  // getRandomValues also works on HTTP. The p- namespace is disjoint from
  // every ID old dashboards can allocate or users can open as a numeric link.
  const bytes = crypto.getRandomValues(new Uint8Array(16))
  return `p-${Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('')}`
}

export const createPaletteRecord = (): PaletteRecord => {
  return normalizePalette({
    id: createPaletteId(),
    name: 'New Palette',
    seed: [{ index: 1, semantic: 'Scale 1', keys: ['#6366f1'] }],
  })
}
