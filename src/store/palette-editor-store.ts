import { create } from 'zustand'
import {
  seedPalette,
  type PaletteId,
  type PaletteRecord,
  type OutputSpace,
} from '@/src/lib/palettes'

export type ScaleState = {
  id: number
  name: string
  keys: string[]
}

type PaletteEditorState = {
  paletteId: PaletteId
  status: 'idle' | 'staged' | 'ready' | 'unavailable'
  closeEditor: () => void
  markUnavailable: (id: PaletteId) => void
  instanceAtOpen: string | null
  paletteName: string
  outputSpace: OutputSpace
  scaleOrder: number[]
  scales: Record<number, ScaleState>
  stagePalette: (palette: PaletteRecord, instance?: string | null) => void
  initializePalette: (
    routeId: PaletteId,
    palette: PaletteRecord,
    instanceAtOpen: string | null,
  ) => void
  setPaletteName: (name: string) => void
  setOutputSpace: (space: OutputSpace) => void
  updateScaleName: (id: number, name: string) => void
  addScale: () => void
  duplicateScale: (id: number) => void
  moveScale: (id: number, position: number) => void
  deleteScale: (id: number) => void
  updateKey: (scaleId: number, keyIndex: number, value: string) => void
  addKey: (scaleId: number, value: string) => void
  removeKey: (scaleId: number, keyIndex: number) => void
}

const buildScaleState = (palette: PaletteRecord) => {
  const scales: Record<number, ScaleState> = {}
  const scaleOrder: number[] = []

  palette.seed.forEach((scale, index) => {
    const id = scale.index ?? index + 1
    scaleOrder.push(id)
    scales[id] = {
      id,
      name: scale.semantic,
      keys: scale.keys ?? [],
    }
  })

  return { scales, scaleOrder }
}

const buildPaletteState = (palette: PaletteRecord) => {
  const { scales, scaleOrder } = buildScaleState(palette)
  return {
    paletteId: palette.id,
    paletteName: palette.name,
    outputSpace: palette.outputSpace ?? 'auto',
    scales,
    scaleOrder,
  }
}

const initialPaletteState = buildPaletteState(seedPalette)

export const usePaletteEditorStore = create<PaletteEditorState>((set) => ({
  ...initialPaletteState,
  status: 'idle',
  closeEditor: () => set({ status: 'idle' }),
  markUnavailable: (paletteId) => set({ paletteId, status: 'unavailable' }),
  instanceAtOpen: null,
  stagePalette: (palette, instanceAtOpen = null) => {
    set({
      ...buildPaletteState(palette),
      status: 'staged',
      instanceAtOpen,
    })
  },
  initializePalette: (routeId, palette, instanceAtOpen) => {
    if (routeId !== palette.id) return
    set({
      ...buildPaletteState(palette),
      status: 'ready',
      instanceAtOpen,
    })
  },
  setPaletteName: (paletteName) => set({ paletteName }),
  setOutputSpace: (outputSpace) => set({ outputSpace }),
  updateScaleName: (id, name) =>
    set((state) => ({
      scales: {
        ...state.scales,
        [id]: {
          ...state.scales[id],
          name,
        },
      },
    })),
  addScale: () =>
    set((state) => {
      const nextId = state.scaleOrder.length
        ? Math.max(...state.scaleOrder) + 1
        : 1
      return {
        scaleOrder: [...state.scaleOrder, nextId],
        scales: {
          ...state.scales,
          [nextId]: {
            id: nextId,
            name: `New scale ${nextId}`,
            keys: ['#6366f1'],
          },
        },
      }
    }),
  duplicateScale: (id) =>
    set((state) => {
      const source = state.scales[id]
      if (!source) return state
      const nextId = state.scaleOrder.length
        ? Math.max(...state.scaleOrder) + 1
        : 1
      return {
        scaleOrder: [...state.scaleOrder, nextId],
        scales: {
          ...state.scales,
          [nextId]: {
            id: nextId,
            name: `${source.name} copy`,
            keys: [...source.keys],
          },
        },
      }
    }),
  moveScale: (id, position) =>
    set((state) => {
      const from = state.scaleOrder.indexOf(id)
      if (
        from < 0 ||
        from === position ||
        position < 0 ||
        position >= state.scaleOrder.length
      )
        return state
      const scaleOrder = [...state.scaleOrder]
      scaleOrder.splice(from, 1)
      scaleOrder.splice(position, 0, id)
      return { scaleOrder }
    }),
  deleteScale: (id) =>
    set((state) => {
      const rest = { ...state.scales }
      delete rest[id]
      return {
        scaleOrder: state.scaleOrder.filter((scaleId) => scaleId !== id),
        scales: rest,
      }
    }),
  updateKey: (scaleId, keyIndex, value) =>
    set((state) => {
      const scale = state.scales[scaleId]
      if (!scale) return state
      const nextKeys = [...scale.keys]
      nextKeys[keyIndex] = value
      return {
        scales: {
          ...state.scales,
          [scaleId]: {
            ...scale,
            keys: nextKeys,
          },
        },
      }
    }),
  addKey: (scaleId, value) =>
    set((state) => {
      const scale = state.scales[scaleId]
      if (!scale) return state
      return {
        scales: {
          ...state.scales,
          [scaleId]: {
            ...scale,
            keys: [...scale.keys, value],
          },
        },
      }
    }),
  removeKey: (scaleId, keyIndex) =>
    set((state) => {
      const scale = state.scales[scaleId]
      if (!scale) return state
      return {
        scales: {
          ...state.scales,
          [scaleId]: {
            ...scale,
            keys: scale.keys.filter((_, index) => index !== keyIndex),
          },
        },
      }
    }),
}))
