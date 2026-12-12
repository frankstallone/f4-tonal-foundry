import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
  clearPaletteDraft,
  createPaletteRecord,
  deletePalette,
  loadPalettes,
  loadPaletteLibrary,
  parsePaletteRouteId,
  readPaletteDraft,
  resolveEditorPalette,
  seedPalette,
  savePalette,
  writePaletteDraft,
  type PaletteId,
  type PaletteRecord,
} from './palettes'

const palette = (
  id: PaletteId,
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

const storageKey = 'tonalfoundry:library:v1'
let storage: Map<string, string>
let sessionStorage: Map<string, string>

beforeEach(() => {
  storage = new Map()
  sessionStorage = new Map()
  vi.stubGlobal('window', {
    localStorage: {
      getItem: (key: string) => storage.get(key) ?? null,
      setItem: (key: string, value: string) => storage.set(key, value),
    },
    sessionStorage: {
      getItem: (key: string) => sessionStorage.get(key) ?? null,
      setItem: (key: string, value: string) => sessionStorage.set(key, value),
      removeItem: (key: string) => sessionStorage.delete(key),
    },
  })
  // Model exclusive requests by name; the two-tab browser test uses real Web Locks.
  const queues = new Map<string, Promise<unknown>>()
  vi.stubGlobal('navigator', {
    locks: {
      request: (
        name: string,
        _options: LockOptions,
        operation: () => unknown,
      ) => {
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
  it('creates routable IDs outside the numeric namespace without writing storage', () => {
    const first = createPaletteRecord()
    const second = createPaletteRecord()
    expect(first.id).not.toEqual(second.id)
    for (const draft of [first, second]) {
      expect(draft.id).toMatch(/^p-[0-9a-f]{32}$/)
      expect(parsePaletteRouteId(draft.id)).toBe(draft.id)
    }
    expect(storage.size).toBe(0)
    expect(sessionStorage.size).toBe(0)
    expect(loadPalettes()).toEqual([seedPalette])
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

describe('palette draft storage', () => {
  it('preserves exact editor input in session storage', () => {
    const draft = palette(createPaletteRecord().id, {
      name: '',
      outputSpace: 'p3',
      seed: [
        { index: 3, semantic: '  ', keys: ['', ' oklch(52%', ' #abcd '] },
        { index: 1, semantic: '', keys: [] },
        { index: 2, semantic: 'neutral', keys: null },
      ],
    })

    expect(writePaletteDraft(draft)).toBe(true)
    expect(readPaletteDraft(draft.id)).toEqual(draft)
    expect(storage.size).toBe(0)
  })

  it('keeps drafts separate when updating and clearing one palette', () => {
    const first = palette(1)
    const second = palette(2, { seed: [], outputSpace: undefined })
    expect(readPaletteDraft(first.id)).toBeNull()
    writePaletteDraft(first)
    writePaletteDraft(second)
    const update = { ...first, name: 'Updated' }
    writePaletteDraft(update)

    expect(readPaletteDraft(first.id)).toEqual(update)
    clearPaletteDraft(first.id)
    expect(readPaletteDraft(first.id)).toBeNull()
    expect(readPaletteDraft(second.id)).toEqual(second)
  })

  it.each([
    ['invalid JSON', '{'],
    ['null', 'null'],
    ['a different ID', JSON.stringify(palette(2))],
    ['an invalid name', JSON.stringify({ ...palette(1), name: 42 })],
    [
      'an invalid output space',
      JSON.stringify({ ...palette(1), outputSpace: 'lab' }),
    ],
    ['an invalid seed', JSON.stringify({ ...palette(1), seed: null })],
    ['an invalid scale', JSON.stringify({ ...palette(1), seed: [null] })],
    [
      'an invalid scale index',
      JSON.stringify({
        ...palette(1),
        seed: [{ index: '1', semantic: '', keys: null }],
      }),
    ],
    [
      'an invalid scale name',
      JSON.stringify({
        ...palette(1),
        seed: [{ index: 1, semantic: false, keys: null }],
      }),
    ],
    [
      'an invalid color key',
      JSON.stringify({
        ...palette(1),
        seed: [{ index: 1, semantic: '', keys: [null] }],
      }),
    ],
  ])('ignores %s in a stored draft', (_description, raw) => {
    vi.spyOn(window.sessionStorage, 'getItem').mockReturnValue(raw)

    expect(readPaletteDraft(1)).toBeNull()
  })

  it('discards the stale snapshot if writing the latest draft fails', () => {
    const first = palette(1)
    const second = palette(2)
    writePaletteDraft(first)
    writePaletteDraft(second)
    vi.spyOn(window.sessionStorage, 'setItem').mockImplementationOnce(() => {
      throw new Error('Storage quota exceeded')
    })

    expect(writePaletteDraft({ ...first, name: 'Latest' })).toBe(false)
    expect(readPaletteDraft(first.id)).toBeNull()
    expect(readPaletteDraft(second.id)).toEqual(second)
  })

  it('handles blocked session storage', () => {
    vi.stubGlobal('window', {
      get sessionStorage() {
        throw new Error('Storage unavailable')
      },
    })

    expect(readPaletteDraft(1)).toBeNull()
    expect(writePaletteDraft(palette(1))).toBe(false)
    expect(() => clearPaletteDraft(1)).not.toThrow()
  })

  it('handles calls outside the browser', () => {
    vi.stubGlobal('window', undefined)

    expect(readPaletteDraft(1)).toBeNull()
    expect(writePaletteDraft(palette(1))).toBe(false)
    expect(() => clearPaletteDraft(1)).not.toThrow()
  })
})

describe('resolveEditorPalette', () => {
  it('prefers the stored record for the route ID', () => {
    const stored = palette(2, { name: 'Stored' })
    const staged = palette(2, { name: 'Staged' })

    expect(resolveEditorPalette(2, [palette(1), stored], staged)).toBe(stored)
  })

  it('saves a same-ID staged Share draft alongside the stored palette', async () => {
    const original = seedPalette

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

    const id = await savePalette(resolved!, null)
    expect(loadPalettes()).toEqual([original, { ...staged, id }])
  })

  it('returns null without a stored record or a same-ID draft', () => {
    expect(resolveEditorPalette(42, [palette(1)], palette(2))).toBeNull()
    expect(resolveEditorPalette(42, [palette(1)], null)).toBeNull()
  })
})

describe('concurrent palette writes', () => {
  it('includes changes delivered just after the lock is granted', async () => {
    const other = createPaletteRecord()
    const current = createPaletteRecord()
    const saving = savePalette(current, null)
    setTimeout(() => {
      storage.set(
        storageKey,
        JSON.stringify([{ record: other, instance: 'other' }]),
      )
    }, 0)
    await saving
    expect(loadPalettes()).toEqual([other, current])
  })

  it('can still cancel when a newly granted lock is waiting to read storage', async () => {
    const controller = new AbortController()
    const saving = savePalette(createPaletteRecord(), null, controller.signal)
    await Promise.resolve()
    controller.abort()
    await expect(saving).rejects.toMatchObject({ name: 'AbortError' })
    expect(storage.has(storageKey)).toBe(false)
  })
  it('preserves a distinct save started between reading and replacing the library', async () => {
    const original = seedPalette
    const first = createPaletteRecord()
    const second = createPaletteRecord()
    let otherSave: ReturnType<typeof savePalette> | undefined
    vi.spyOn(window.localStorage, 'getItem').mockImplementationOnce((key) => {
      const snapshot = storage.get(key) ?? null
      otherSave = savePalette(second, null)
      return snapshot
    })
    await savePalette(first, null)
    expect(otherSave).toBeDefined()
    await otherSave
    expect(loadPalettes()).toEqual([original, first, second])
  })

  it('preserves an independent save while deleting another palette', async () => {
    const keep = palette(12)
    const added = createPaletteRecord()
    await savePalette(palette(11), null)
    await savePalette(keep, null)
    const originalInstance = loadPaletteLibrary().instanceOf(11)!
    let otherSave: ReturnType<typeof savePalette> | undefined
    vi.spyOn(window.localStorage, 'getItem').mockImplementationOnce((key) => {
      const snapshot = storage.get(key) ?? null
      otherSave = savePalette(added, null)
      return snapshot
    })
    await deletePalette(11, originalInstance)
    await otherSave
    expect(loadPalettes()).toEqual([seedPalette, keep, added])
  })

  it('rejects a write if the latest library cannot be read', async () => {
    const previous = JSON.stringify([palette(9)])
    storage.set(storageKey, previous)
    vi.spyOn(window.localStorage, 'getItem').mockImplementationOnce(() => {
      throw new Error('Storage unavailable')
    })
    await expect(savePalette(palette(10), null)).rejects.toThrow(
      'Storage unavailable',
    )
    expect(storage.get(storageKey)).toBe(previous)
  })
})

it('starts with Prism and leaves every earlier storage format untouched on save', async () => {
  const oldKeys = [
    'prismcolor:palettes',
    'tonalfoundry:palettes',
    'tonalfoundry:palette-changes:v1',
  ]
  for (const key of oldKeys) storage.set(key, 'old data')
  expect(loadPalettes()).toEqual([seedPalette])
  const added = createPaletteRecord()
  await savePalette(added, null)
  expect(JSON.parse(storage.get(storageKey)!)).toHaveLength(2)
  expect(loadPalettes()).toEqual([seedPalette, added])
  for (const key of oldKeys) expect(storage.get(key)).toBe('old data')
})

it('can edit the starter and restores Prism when the last palette is deleted', async () => {
  const initial = loadPaletteLibrary().instanceOf(seedPalette.id)!
  await savePalette({ ...seedPalette, name: 'Custom Prism' }, initial)
  expect(loadPalettes()[0].name).toBe('Custom Prism')
  await deletePalette(seedPalette.id, initial)
  expect(loadPalettes()).toEqual([seedPalette])
  await expect(deletePalette(seedPalette.id, initial)).rejects.toThrow(
    'changed in another tab',
  )
})

it('rejects a second first save at an occupied ID', async () => {
  const draft = createPaletteRecord()
  await savePalette(draft, null)
  await expect(
    savePalette({ ...draft, name: 'Another draft' }, null),
  ).rejects.toThrow('already been saved')
  expect(loadPalettes()).toEqual([seedPalette, draft])
})

it('rejects a stale editor after a palette is deleted and the same route is recreated', async () => {
  const original = createPaletteRecord()
  await savePalette(original, null)
  const originalInstance = loadPaletteLibrary().instanceOf(original.id)!
  await deletePalette(original.id, originalInstance)
  const replacement = { ...original, name: 'Different palette at this link' }
  await savePalette(replacement, null)
  await expect(savePalette(original, originalInstance)).rejects.toThrow(
    'changed in another tab',
  )
  await expect(deletePalette(original.id, originalInstance)).rejects.toThrow(
    'changed in another tab',
  )
  expect(loadPalettes()).toContainEqual(replacement)
})
