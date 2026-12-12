'use client'
import { useEffect, useState, useMemo } from 'react'
import Link from 'next/link'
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
  parseKey,
  previewRamp,
  selectedSwatch,
  type Selection,
} from '@/src/lib/inspector'
import { Button } from '@/components/ui/button'
import { ChevronRight, Plus } from 'lucide-react'
import { EditorToolbar } from './editor-toolbar'
import { PaletteGrid } from './palette-grid'
import { ColorInspector } from './color-inspector'
import styles from './editor.module.css'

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

  useEffect(() => {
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
  }, [paletteId, router])

  if (status === 'unavailable') {
    return (
      <main id="main" tabIndex={-1} className="mx-auto max-w-lg px-6 py-16">
        <h1 className="text-2xl font-semibold">This palette is unavailable</h1>
        <p className="mt-2 text-muted-foreground">
          Open a saved palette from the dashboard. If someone shared this
          palette with you, reopen the original share link.
        </p>
        <Link
          href="/dashboard"
          className="mt-6 inline-block text-sm font-medium underline underline-offset-4"
        >
          Back to dashboard
        </Link>
      </main>
    )
  }
  if (status !== 'ready') {
    return (
      <main id="main" tabIndex={-1} className="min-h-dvh bg-background p-6">
        <p role="status">Loading palette…</p>
      </main>
    )
  }
  return <ReadyPaletteEditor key={paletteId} paletteId={paletteId} />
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

function ReadyPaletteEditor({ paletteId }: { paletteId: PaletteId }) {
  const isDraft = usePaletteEditorStore(
    (state) => state.instanceAtOpen === null,
  )
  const order = usePaletteEditorStore((state) => state.scaleOrder)
  const scales = usePaletteEditorStore((state) => state.scales)
  const space = usePaletteEditorStore((state) => state.outputSpace)
  const [activeId, setActiveId] = useState(order[0])
  const [selection, setSelection] = useState<Selection>({ key: 0 })
  const [analysis, setAnalysis] = useState(false)
  const [inspecting, setInspecting] = useState(false)
  const preview = usePreviewSettings()
  const active = scales[activeId] ?? scales[order[0]]
  const keys = active?.keys
  const ramp = useMemo(
    () => (keys ? previewRamp(keys, space) : null),
    [keys, space],
  )
  const target =
    !keys?.length && 'key' in selection ? { index: middleIndex } : selection
  const selected = ramp && selectedSwatch(ramp, target)
  const invalidId = order.find((id) =>
    scales[id].keys.some((key) => !parseKey(key)),
  )

  const editingInvalidKey =
    invalidId !== undefined &&
    active.id === invalidId &&
    'key' in target &&
    !parseKey(active.keys[target.key])
  const select = (id: number, next: Selection = { key: 0 }) => {
    setActiveId(id)
    setSelection(next)
  }
  const addScale = (source?: number) => {
    const store = usePaletteEditorStore.getState()
    if (source === undefined) store.addScale()
    else store.duplicateScale(source)
    const id = usePaletteEditorStore.getState().scaleOrder.at(-1)!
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
      className={styles.editor}
      data-analysis={analysis}
      data-inspecting={inspecting}
    >
      <EditorToolbar
        paletteId={paletteId}
        hasInvalidKeys={invalidId !== undefined}
        preview={preview}
        analysis={analysis}
        onToggle={() => {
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
                key: scales[invalidId].keys.findIndex((key) => !parseKey(key)),
              })
              setInspecting(true)
            }}
          >
            Edit {scales[invalidId].name || 'scale'}
          </button>
        </div>
      )}
      <main id="main" tabIndex={-1} className={styles.workspace}>
        <h1 className="sr-only">Edit palette</h1>
        {active && ramp ? (
          <>
            <PaletteGrid
              active={active}
              ramp={ramp}
              selected={selected}
              analysis={analysis}
              preview={preview}
              onSelect={select}
              onInspect={(id) => {
                select(id)
                setInspecting(true)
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
              onClick={() => setInspecting(true)}
              aria-label="Open inspector"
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
                Inspect <ChevronRight size={17} />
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
