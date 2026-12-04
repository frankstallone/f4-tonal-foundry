import type { PaletteSeed } from '@/src/engine'

export type OutputSpace = 'auto' | 'srgb' | 'oklch' | 'p3'

export type PaletteId = number | `p-${string}`

export type PaletteRecord = {
  id: PaletteId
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
  routeId: PaletteId | null,
  initializedPaletteId: PaletteId | null,
  paletteId: PaletteId,
) =>
  routeId !== null && routeId === initializedPaletteId && routeId === paletteId

const getDefaultPalettes = (): PaletteRecord[] => [seedPalette]

// Older tabs still own these collection keys. Keep their changes visible and
// store writes from this release separately, so an old whole-array save can
// never replace a new dashboard draft.
const changesKey = 'tonalfoundry:palette-changes:v1'
type PaletteChange = {
  id: PaletteId
  record: PaletteRecord | null
  // For numeric IDs an old tab can still edit the same record. If its value
  // changes after our write, the later legacy edit (or delete) takes effect.
  legacy?: PaletteRecord | null
  // A first save through a missing numeric link keeps that link as an alias.
  alias?: number
  instance?: string
}

const readArray = <T>(raw: string | null): T[] => {
  if (raw === null) return []
  const value: unknown = JSON.parse(raw)
  if (!Array.isArray(value)) throw new Error('Invalid palette library')
  return value
}

// Old releases can delete a numeric record and recreate identical bytes at the
// same ID. Keep a document-local witness of removals while a view is open.
type LegacyLifetimes = { reset: number; removed: Map<PaletteId, number> }
const observedWindows = new WeakMap<Window, LegacyLifetimes>()
const observeLegacyLifetimes = () => {
  const active = observedWindows.get(window)
  if (active) return active
  const lifetimes: LegacyLifetimes = { reset: 0, removed: new Map() }
  observedWindows.set(window, lifetimes)
  const invalidateAll = () => {
    lifetimes.reset++
    lifetimes.removed.clear()
  }
  window.addEventListener('pageshow', (event) => {
    if (event.persisted) invalidateAll()
  })
  window.addEventListener('storage', (event) => {
    if (event.storageArea !== window.localStorage) return
    if (event.key === null) return invalidateAll()
    if (event.key !== storageKey && event.key !== legacyStorageKey) return
    if (
      event.key === legacyStorageKey &&
      window.localStorage.getItem(storageKey) !== null
    )
      return
    try {
      const before = readArray<PaletteRecord>(event.oldValue)
      const after = new Set(
        readArray<PaletteRecord>(event.newValue).map((record) => record.id),
      )
      for (const { id } of before) {
        if (!after.has(id))
          lifetimes.removed.set(id, (lifetimes.removed.get(id) ?? 0) + 1)
      }
    } catch {
      invalidateAll()
    }
  })
  return lifetimes
}

const readLibrary = () => {
  const lifetimes = observeLegacyLifetimes()
  const storage = window.localStorage
  const raw = storage.getItem(storageKey) ?? storage.getItem(legacyStorageKey)
  const old = readArray<PaletteRecord>(raw)
  const legacy = new Map(
    (old.length ? old : getDefaultPalettes()).map((record) => [
      record.id,
      normalizePalette(record),
    ]),
  )
  const visible = new Map(legacy)
  const changes = readArray<PaletteChange>(storage.getItem(changesKey))
  const instances = new Map<PaletteId, string>()
  for (const change of changes) {
    if (
      typeof change.id === 'number' &&
      JSON.stringify(legacy.get(change.id) ?? null) !==
        JSON.stringify(change.legacy)
    )
      continue
    if (change.instance) instances.set(change.id, change.instance)
    if (change.record) visible.set(change.id, change.record)
    else visible.delete(change.id)
  }
  const aliases = new Map<number, PaletteId>()
  for (const change of changes) {
    if (
      change.alias !== undefined &&
      visible.has(change.id) &&
      !visible.has(change.alias)
    ) {
      aliases.set(change.alias, change.id)
    }
  }
  // Legacy records have no generation token. A changed legacy value may be a
  // different palette reusing that numeric ID, so an open editor must reload.
  const reset = lifetimes.reset
  const removed = new Map(lifetimes.removed)
  const instanceOf = (id: PaletteId): string | null => {
    if (!visible.has(id)) return null
    const token = instances.get(id) ?? JSON.stringify(legacy.get(id))
    return typeof id === 'number'
      ? `${reset}/${removed.get(id) ?? 0}/${token}`
      : token
  }
  return { legacy, visible, changes, aliases, instances, instanceOf }
}

export const loadPaletteLibrary = () => {
  if (typeof window !== 'undefined') {
    try {
      const { visible, aliases, instanceOf } = readLibrary()
      return {
        palettes: visible.size
          ? Array.from(visible.values())
          : getDefaultPalettes(),
        aliases,
        instanceOf,
      }
    } catch {
      // Reads can still render the default palette when storage is unavailable.
    }
  }
  return {
    palettes: getDefaultPalettes(),
    aliases: new Map<number, PaletteId>(),
    instanceOf: (): string | null => null,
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
  return navigator.locks.request(storageKey, { signal }, () => {
    const { legacy, visible, changes, aliases, instances, instanceOf } =
      readLibrary()
    const instance = instanceOf(id)
    if (
      expectedInstance === null &&
      (instance !== null || (typeof id === 'number' && aliases.has(id)))
    ) {
      throw new Error(
        'This palette ID has already been saved. Reopen it to edit.',
      )
    }
    if (expectedInstance !== null && instance === null)
      throw new Error('This palette was deleted in another tab.')
    if (expectedInstance !== instance)
      throw new Error('This palette changed in another tab. Reopen it to edit.')
    const changeFor = (
      key: PaletteId,
      value: PaletteRecord | null,
    ): PaletteChange => ({
      id: key,
      record: value,
      ...(typeof key === 'number' && { legacy: legacy.get(key) ?? null }),
    })
    const next = new Map(changes.map((change) => [change.id, change]))
    let savedId = id
    if (expectedInstance === null && typeof id === 'number' && record) {
      // An older tab may already be staging this same numeric ID. Give both
      // first saves durable identities even if the old tab writes after ours.
      savedId = createPaletteId()
      if (visible.has(savedId))
        throw new Error('Could not allocate a new palette ID. Try again.')
      next.set(savedId, {
        id: savedId,
        record: { ...record, id: savedId },
        alias: id,
        instance: createPaletteId(),
      })
    } else if (!record && !legacy.has(id)) {
      next.delete(id)
    } else {
      next.set(id, {
        ...changeFor(id, record),
        alias: next.get(id)?.alias,
        instance: instance === null ? createPaletteId() : instances.get(id),
      })
    }
    // Deleting the final palette restores the default library, including when a
    // subsequent create adds a second palette.
    if (!record && visible.size <= 1)
      next.set(seedPalette.id, {
        ...changeFor(seedPalette.id, seedPalette),
        instance: createPaletteId(),
      })
    window.localStorage.setItem(
      changesKey,
      JSON.stringify(Array.from(next.values())),
    )
    return savedId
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
