'use client'
import {
  useEffect,
  useLayoutEffect,
  useState,
  useMemo,
  useTransition,
} from 'react'
import { WorkspaceLoading } from '@/components/brand'
import { Recovery } from '@/components/recovery'
import { useRouter } from 'next/navigation'
import { toast } from 'sonner'
import { usePaletteEditorStore } from '@/src/store/palette-editor-store'
import { usePreviewSettings } from '@/components/use-preview-settings'
import {
  clearPaletteDraft,
  readPaletteDraft,
  writePaletteDraft,
  loadPaletteLibrary,
  resolveEditorPalette,
  type PaletteId,
  type PaletteRecord,
} from '@/src/lib/palettes'
import {
  middleIndex,
  createRampReader,
  selectedSwatch,
  type Selection,
} from '@/src/lib/inspector'
import { Button } from '@/components/ui/button'
import { ChevronRight, Plus } from 'lucide-react'
import { EditorToolbar } from './editor-toolbar'
import { PaletteGrid } from './palette-grid'
import { ColorInspector } from './color-inspector'
import styles from '@/components/palette-workspace.module.css'

type EditorStoreSnapshot = ReturnType<
  (typeof usePaletteEditorStore)['getState']
>

const toDraftRecord = (state: EditorStoreSnapshot): PaletteRecord => ({
  id: state.paletteId,
  name: state.paletteName,
  outputSpace: state.outputSpace,
  seed: state.scaleOrder.map((scaleId, index) => {
    const scale = state.scales[scaleId]
    if (!scale) {
      return {
        index: index + 1,
        semantic: `Scale ${index + 1}`,
        keys: null,
      }
    }
    return {
      index: scale.id,
      semantic: scale.name,
      keys: scale.keys.length ? [...scale.keys] : null,
    }
  }),
})

export default function PaletteEditor({ paletteId }: { paletteId: PaletteId }) {
  const router = useRouter()
  const status = usePaletteEditorStore((state) =>
    state.paletteId === paletteId ? state.status : 'idle',
  )

  const [fromDashboard] = useState(status === 'staged')
  const [leaving, startTransition] = useTransition()
  const [exit, setExit] = useState<'save' | 'cancel'>()
  // Recheck the route against storage before painting any editor controls.
  // The dashboard preview is deliberately never a source of saved data.
  useLayoutEffect(() => {
    if (leaving) return
    const state = usePaletteEditorStore.getState()
    const { palettes, instanceOf } = loadPaletteLibrary()
    const instance = instanceOf(paletteId)
    const samePalette = state.paletteId === paletteId
    if (
      samePalette &&
      state.status === 'staged' &&
      state.instanceAtOpen !== null &&
      state.instanceAtOpen !== instance
    ) {
      toast.error(
        'This palette changed or was deleted in another tab. Select it again.',
      )
      router.replace('/dashboard')
      return
    }

    const sessionDraft = readPaletteDraft(paletteId)
    const liveDraft =
      samePalette &&
      state.instanceAtOpen === null &&
      (state.status === 'staged' || state.status === 'ready')
        ? toDraftRecord(state)
        : null
    const record = resolveEditorPalette(
      paletteId,
      palettes,
      liveDraft ?? sessionDraft,
    )
    if (!record) {
      state.markUnavailable(paletteId)
      return
    }

    state.initializePalette(paletteId, record, instance)
    if (instance !== null && sessionDraft) clearPaletteDraft(paletteId)
  }, [paletteId, router, leaving])

  const leave = (savedId?: PaletteId) => {
    if (leaving) return
    setExit(savedId === undefined ? 'cancel' : 'save')
    usePaletteEditorStore.getState().closeEditor()
    clearPaletteDraft(paletteId)
    startTransition(() =>
      router.push(
        savedId === undefined ? '/dashboard' : `/dashboard?selected=${savedId}`,
      ),
    )
  }

  if (status === 'unavailable') {
    return (
      <Recovery title="This palette is unavailable">
        Choose a saved palette from your dashboard. For a shared palette, reopen
        the original link.
      </Recovery>
    )
  }
  if (status !== 'ready' && !leaving) return <WorkspaceLoading />
  return (
    <ReadyPaletteEditor
      key={paletteId}
      paletteId={paletteId}
      fromDashboard={fromDashboard}
      leaving={leaving ? exit : undefined}
      onLeave={leave}
    />
  )
}

function DraftRecoveryNotice({ paletteId }: { paletteId: PaletteId }) {
  const [failed, setFailed] = useState(false)
  useEffect(() => {
    // Capture each edit before the browser can reload, including incomplete keys.
    const persist = (next: EditorStoreSnapshot) => {
      if (
        next.paletteId !== paletteId ||
        next.status !== 'ready' ||
        next.instanceAtOpen !== null
      )
        return
      setFailed(!writePaletteDraft(toDraftRecord(next)))
    }
    persist(usePaletteEditorStore.getState())
    return usePaletteEditorStore.subscribe(persist)
  }, [paletteId])

  return failed ? (
    <p role="status" className="border-b bg-muted px-4 py-3 text-sm sm:px-6">
      Your browser could not keep this draft. Save before reloading to keep your
      edits.
    </p>
  ) : null
}

function ReadyPaletteEditor({
  fromDashboard,
  paletteId,
  leaving,
  onLeave,
}: {
  paletteId: PaletteId
  fromDashboard: boolean
  leaving?: 'save' | 'cancel'
  onLeave: (savedId?: PaletteId) => void
}) {
  const isDraft = usePaletteEditorStore(
    (state) => state.instanceAtOpen === null,
  )
  const order = usePaletteEditorStore((state) => state.scaleOrder)
  const scales = usePaletteEditorStore((state) => state.scales)
  const space = usePaletteEditorStore((state) => state.outputSpace)
  const [activeId, setActiveId] = useState(order[0])
  const [selection, setSelection] = useState<Selection>({ key: 0 })
  const [analysis, setAnalysis] = useState(false)
  const [reveal, setReveal] = useState<number | 'chroma' | null>(null)
  const [inspecting, setInspecting] = useState(false)
  const preview = usePreviewSettings()
  const active = scales[activeId] ?? scales[order[0]]
  const keys = active?.keys
  const readRamp = useMemo(() => createRampReader(space), [space])
  const ramps = useMemo(
    () =>
      Object.fromEntries(order.map((id) => [id, readRamp(scales[id].keys)])),
    [scales, order, readRamp],
  )
  const ramp = active && ramps[active.id]
  const target =
    !keys?.length && 'key' in selection ? { index: middleIndex } : selection
  const selected = ramp && selectedSwatch(ramp, target)
  const invalidId = order.find((id) => ramps[id].colors.includes(null))

  const editingInvalidKey =
    invalidId !== undefined &&
    active.id === invalidId &&
    'key' in target &&
    !ramp.colors[target.key]
  const select = (id: number, next: Selection = { key: 0 }) => {
    setActiveId(id)
    setSelection(next)
  }
  const openInspector = () => {
    // Hiding the phone grid cancels its CSS animations before animationend.
    setReveal(null)
    setInspecting(true)
  }
  const addScale = (source?: number) => {
    const store = usePaletteEditorStore.getState()
    if (source === undefined) store.addScale()
    else store.duplicateScale(source)
    const id = usePaletteEditorStore.getState().scaleOrder.at(-1)!
    setReveal(source === undefined ? id : null)
    select(id)
    setInspecting(false)
    requestAnimationFrame(() => {
      const input = document.getElementById(
        'scale-name-' + id,
      ) as HTMLInputElement | null
      input?.focus()
      input?.select()
    })
  }
  const removeScale = (id: number) => {
    usePaletteEditorStore.getState().deleteScale(id)
    if (active.id === id) {
      select(order[order.indexOf(id) + 1] ?? order[order.indexOf(id) - 1])
      setInspecting(false)
    }
  }

  return (
    <div
      className={styles.surface}
      data-analysis={analysis}
      data-inspecting={inspecting}
    >
      <EditorToolbar
        paletteId={paletteId}
        leaving={leaving}
        onLeave={onLeave}
        hasInvalidKeys={invalidId !== undefined}
        preview={preview}
        analysis={analysis}
        onToggle={() => {
          setReveal(analysis ? null : 'chroma')
          setAnalysis(!analysis)
          setInspecting(false)
        }}
        onAdd={() => addScale()}
      />
      {isDraft && <DraftRecoveryNotice paletteId={paletteId} />}
      {invalidId !== undefined && !editingInvalidKey && (
        <div
          role="alert"
          className="border-b bg-background px-5 py-2 text-sm text-destructive"
        >
          Fix invalid keys before saving.{' '}
          <button
            className="underline"
            onClick={() => {
              select(invalidId, {
                key: ramps[invalidId].colors.indexOf(null),
              })
              openInspector()
            }}
          >
            Edit {scales[invalidId].name || 'scale'}
          </button>
        </div>
      )}
      <main
        id="main"
        tabIndex={-1}
        className={styles.workspace}
        inert={!!leaving}
      >
        <h1 className="sr-only">Edit palette</h1>
        {active && ramp ? (
          <>
            <PaletteGrid
              fromDashboard={fromDashboard}
              active={active}
              reveal={reveal}
              onRevealEnd={() => setReveal(null)}
              ramps={ramps}
              selected={selected}
              analysis={analysis}
              preview={preview}
              onSelect={select}
              onInspect={(id) => {
                select(id)
                openInspector()
              }}
              onDuplicate={addScale}
              onDelete={removeScale}
            />
            <ColorInspector
              scale={active}
              ramp={ramp}
              selected={selected}
              selection={target}
              preview={preview}
              analysis={analysis}
              onSelect={setSelection}
              onClose={() => setInspecting(false)}
            />
            <button
              className={styles.summary}
              onClick={openInspector}
              aria-label={selected ? 'Inspect swatch' : 'Edit key'}
            >
              <span
                className={styles.sample}
                style={{ background: selected?.value.destination }}
              />
              <span className="min-w-0 text-left">
                <strong className="block truncate capitalize">
                  {active.name} {selected?.weight}
                </strong>
                <span className="text-sm text-muted-foreground">
                  {selected
                    ? selected.hex.toUpperCase() +
                      ' · L* ' +
                      selected.lab_d65_l.toFixed(2)
                    : editingInvalidKey
                      ? 'Fix invalid key'
                      : 'Edit key'}
                </span>
              </span>
              <span className="ml-auto flex items-center gap-1 text-primary">
                {selected ? 'Inspect' : 'Edit'} <ChevronRight size={17} />
              </span>
            </button>
          </>
        ) : (
          <div className="col-span-full m-auto text-center">
            <h2 className="mb-4 text-xl font-semibold">No scales yet</h2>
            <Button onClick={() => addScale()}>
              <Plus /> Add a scale
            </Button>
          </div>
        )}
      </main>
    </div>
  )
}
