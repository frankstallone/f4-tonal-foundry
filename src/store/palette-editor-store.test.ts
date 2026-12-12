import { beforeEach, describe, expect, it } from 'vitest'
import { seedPalette, type PaletteRecord } from '@/src/lib/palettes'
import { usePaletteEditorStore } from './palette-editor-store'

const draftPalette: PaletteRecord = {
  id: 2,
  name: 'Draft Palette',
  outputSpace: 'p3',
  seed: [
    { index: 4, semantic: 'secondary', keys: ['#867356', '#3a2f1e'] },
    { index: 1, semantic: 'primary', keys: ['#3366ff'] },
  ],
}

const editorSnapshot = () => {
  const state = usePaletteEditorStore.getState()
  return {
    paletteId: state.paletteId,
    status: state.status,
    instanceAtOpen: state.instanceAtOpen,
    paletteName: state.paletteName,
    outputSpace: state.outputSpace,
    scaleOrder: state.scaleOrder,
    scales: state.scales,
  }
}

describe('palette editor transitions', () => {
  beforeEach(() => {
    usePaletteEditorStore.getState().stagePalette(seedPalette)
  })

  it('moves a scale without changing its ID, keys or other scales', () => {
    const store = usePaletteEditorStore.getState()
    store.stagePalette(draftPalette)
    const { scales } = editorSnapshot()
    store.moveScale(4, 1)
    expect(editorSnapshot().scaleOrder).toEqual([1, 4])
    expect(editorSnapshot().scales).toBe(scales)
    store.moveScale(1, -1)
    store.moveScale(1, 2)
    store.moveScale(7, 0)
    expect(editorSnapshot().scaleOrder).toEqual([1, 4])
    store.moveScale(4, 0)
    expect(editorSnapshot().scaleOrder).toEqual([4, 1])
  })

  it('adds a generated color as a key without changing the original palette', () => {
    const store = usePaletteEditorStore.getState()
    store.stagePalette(draftPalette)
    store.addKey(1, '#88aaff')
    expect(editorSnapshot().scales[1].keys).toEqual(['#3366ff', '#88aaff'])
    expect(draftPalette.seed[1].keys).toEqual(['#3366ff'])
    store.removeKey(1, 1)
    expect(editorSnapshot().scales[1].keys).toEqual(['#3366ff'])
  })

  it('stages the draft and clears editor readiness', () => {
    usePaletteEditorStore.getState().initializePalette(1, seedPalette, 'saved')

    usePaletteEditorStore.getState().stagePalette(draftPalette)

    expect(editorSnapshot()).toEqual({
      paletteId: 2,
      status: 'staged',
      instanceAtOpen: null,
      paletteName: 'Draft Palette',
      outputSpace: 'p3',
      scaleOrder: [4, 1],
      scales: {
        4: {
          id: 4,
          name: 'secondary',
          keys: ['#867356', '#3a2f1e'],
        },
        1: { id: 1, name: 'primary', keys: ['#3366ff'] },
      },
    })
  })

  it('initializes a matching route and Palette atomically', () => {
    const notifications: ReturnType<typeof editorSnapshot>[] = []
    const unsubscribe = usePaletteEditorStore.subscribe(() => {
      notifications.push(editorSnapshot())
    })

    usePaletteEditorStore.getState().initializePalette(2, draftPalette, null)
    unsubscribe()

    expect(notifications).toHaveLength(1)
    expect(notifications[0]).toEqual({
      paletteId: 2,
      status: 'ready',
      instanceAtOpen: null,
      paletteName: 'Draft Palette',
      outputSpace: 'p3',
      scaleOrder: [4, 1],
      scales: {
        4: {
          id: 4,
          name: 'secondary',
          keys: ['#867356', '#3a2f1e'],
        },
        1: { id: 1, name: 'primary', keys: ['#3366ff'] },
      },
    })
  })

  it('ignores initialization when route and Palette IDs differ', () => {
    usePaletteEditorStore.getState().stagePalette(draftPalette)
    const before = usePaletteEditorStore.getState()

    usePaletteEditorStore.getState().initializePalette(3, draftPalette, null)

    expect(usePaletteEditorStore.getState()).toBe(before)
  })
})
