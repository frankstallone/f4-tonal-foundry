import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
  createPaletteRecord,
  deletePalette,
  isEditorReady,
  loadPalettes,
  parsePaletteRouteId,
  resolveEditorPalette,
  seedPalette,
  upsertPalette,
  type PaletteRecord,
} from './palettes'

const palette = (
  id: number,
  overrides: Partial<PaletteRecord> = {},
): PaletteRecord => ({
  id,
  name: `Palette ${id}`,
  seed: [
    {
      index: 1,
      semantic: 'primary',
      keys: ['#3366ff'],
    },
  ],
  outputSpace: 'auto',
  ...overrides,
})

const storageKey = 'tonalfoundry:palettes'
let storage: Map<string, string>

beforeEach(() => {
  storage = new Map()
  vi.stubGlobal('window', {
    localStorage: {
      getItem: (key: string) => storage.get(key) ?? null,
      setItem: (key: string, value: string) => storage.set(key, value),
    },
  })
  // Model exclusive requests by name; the two-tab browser test uses real Web Locks.
  const queues = new Map<string, Promise<unknown>>()
  vi.stubGlobal('navigator', {
    locks: {
      request: (name: string, operation: () => unknown) => {
        const result = (queues.get(name) ?? Promise.resolve()).then(operation)
        queues.set(
          name,
          result.catch(() => {}),
        )
        return result
      },
    },
  })
})
afterEach(() => vi.unstubAllGlobals())

describe('createPaletteRecord', () => {
  it('reserves distinct IDs for simultaneous drafts without saving either', async () => {
    const drafts = await Promise.all([
      createPaletteRecord(),
      createPaletteRecord(),
    ])
    expect(drafts.map((draft) => draft.id)).toEqual([2, 3])
    expect(loadPalettes()).toEqual([seedPalette])
  })

  it('allocates above the maximum in a large, unsorted saved library', async () => {
    const size = 150_000
    storage.set(
      storageKey,
      JSON.stringify(
        Array.from({ length: size }, (_, i) => palette(size - i, { seed: [] })),
      ),
    )
    expect((await createPaletteRecord()).id).toBe(size + 1)
  })

  it('refuses to allocate an unroutable ID after the maximum safe integer', async () => {
    storage.set(storageKey, JSON.stringify([palette(Number.MAX_SAFE_INTEGER)]))
    await expect(createPaletteRecord()).rejects.toThrow()
  })
})

describe('parsePaletteRouteId', () => {
  it.each([
    ['1', 1],
    ['42', 42],
    ['9007199254740991', Number.MAX_SAFE_INTEGER],
  ])('accepts canonical route ID %s', (value, expected) => {
    expect(parsePaletteRouteId(value)).toBe(expected)
  })

  it.each([
    undefined,
    null,
    '',
    '0',
    '-1',
    '1.0',
    '1e2',
    '0x10',
    ' 1',
    '1 ',
    '01',
    '9007199254740992',
    ['1'],
  ])('rejects non-canonical route ID %j', (value) => {
    expect(parsePaletteRouteId(value)).toBeNull()
  })
})

describe('resolveEditorPalette', () => {
  it('prefers the stored record for the route ID', () => {
    const stored = palette(2, { name: 'Stored' })
    const staged = palette(2, { name: 'Staged' })

    expect(resolveEditorPalette(2, [palette(1), stored], staged)).toBe(stored)
  })

  it('saves a same-ID staged Share draft alongside the stored palette', async () => {
    const original = palette(1)
    storage.set(storageKey, JSON.stringify([original]))

    const staged = palette(3, {
      name: 'Shared',
      outputSpace: 'p3',
      seed: [
        { index: 2, semantic: 'secondary', keys: ['#867356', '#3a2f1e'] },
        { index: 1, semantic: 'primary', keys: ['#3366ff'] },
      ],
    })
    const resolved = resolveEditorPalette(3, loadPalettes(), staged)
    expect(resolved).toBe(staged)

    await upsertPalette(resolved)
    expect(loadPalettes()).toEqual([original, staged])
  })

  it('ignores a stale draft and creates a route-scoped fallback', () => {
    const resolved = resolveEditorPalette(42, [palette(1)], palette(2))

    expect(resolved.id).toBe(42)
    expect(resolved.name).toBe('Palette 42')
    expect(resolved.seed).toEqual(seedPalette.seed)
    expect(resolved.seed).not.toBe(seedPalette.seed)
  })
})

describe('isEditorReady', () => {
  it.each([
    [1, 1, 1, true],
    [2, 2, 2, true],
    [null, 1, 1, false],
    [1, null, 1, false],
    [1, 1, 2, false],
    [2, 1, 1, false],
    [2, 2, 1, false],
  ] as const)(
    'checks route %s, initialized %s, and store %s',
    (routeId, initializedId, storeId, expected) => {
      expect(isEditorReady(routeId, initializedId, storeId)).toBe(expected)
    },
  )
})

describe('concurrent palette writes', () => {
  it('preserves a distinct save started between reading and replacing the library', async () => {
    const original = palette(1)
    const first = palette(2)
    const second = palette(3)
    storage.set(storageKey, JSON.stringify([original]))
    let otherSave: ReturnType<typeof upsertPalette> | undefined
    vi.spyOn(window.localStorage, 'getItem').mockImplementationOnce((key) => {
      const snapshot = storage.get(key) ?? null
      otherSave = upsertPalette(second)
      return snapshot
    })
    await upsertPalette(first)
    expect(otherSave).toBeDefined()
    await otherSave
    expect(loadPalettes()).toEqual([original, first, second])
  })

  it('preserves an independent save while deleting from a legacy library', async () => {
    const keep = palette(12)
    const added = palette(13)
    storage.set('prismcolor:palettes', JSON.stringify([palette(11), keep]))
    let otherSave: ReturnType<typeof upsertPalette> | undefined
    vi.spyOn(window.localStorage, 'getItem').mockImplementationOnce((key) => {
      const snapshot = storage.get(key) ?? null
      otherSave = upsertPalette(added)
      return snapshot
    })
    await deletePalette(11)
    await otherSave
    expect(loadPalettes()).toEqual([keep, added])
  })

  it('rejects a write if the latest library cannot be read', async () => {
    const previous = JSON.stringify([palette(9)])
    storage.set(storageKey, previous)
    vi.spyOn(window.localStorage, 'getItem').mockImplementationOnce(() => {
      throw new Error('Storage unavailable')
    })
    await expect(upsertPalette(palette(10))).rejects.toThrow(
      'Storage unavailable',
    )
    expect(storage.get(storageKey)).toBe(previous)
  })
})
