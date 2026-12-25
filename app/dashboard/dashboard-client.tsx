'use client'

import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useSyncExternalStore,
  useRef,
  useState,
  useTransition,
} from 'react'
import { useRouter, useSearchParams } from 'next/navigation'
import { Plus } from 'lucide-react'
import { Brand, WorkspaceLoading } from '@/components/brand'
import { ThemeToggle } from '@/components/theme-toggle'
import { Button } from '@/components/ui/button'
import { Label } from '@/components/ui/label'
import { Switch } from '@/components/ui/switch'
import { PaletteExport } from '@/components/palette-export'
import { PreviewControls } from '@/components/preview-controls'
import { usePreviewSettings } from '@/components/use-preview-settings'
import { measure } from '@/src/lib/analytics'
import { buildPalette, type Palette } from '@/src/engine'
import {
  createPaletteRecord,
  clearPaletteDraft,
  loadPaletteLibrary,
  parsePaletteRouteId,
  seedPalette,
  writePaletteDraft,
  type PaletteId,
  type PaletteRecord,
} from '@/src/lib/palettes'
import { usePaletteEditorStore } from '@/src/store/palette-editor-store'
import { decodeSharePayload } from '@/src/lib/share'
import { parseKey, resolveOutputSpace } from '@/src/lib/inspector'
import workspace from '@/components/palette-workspace.module.css'
import { PaletteSwitcher } from './palette-switcher'
import { PaletteOverview } from './palette-overview'
import { EditorPreview } from './editor-preview'
import styles from './dashboard.module.css'

const grayscaleDescription = 'See how lightness lines up across color scales.'
const editorPath = (id: PaletteId) => `/palettes/${id}/edit`

function discardOpening(record: PaletteRecord) {
  const state = usePaletteEditorStore.getState()
  if (state.status !== 'staged' || state.paletteId !== record.id) return false
  if (state.instanceAtOpen === null) clearPaletteDraft(record.id)
  state.closeEditor()
  return true
}

type PalettePreview = {
  record: PaletteRecord
  generated?: Palette
}

type DashboardState = {
  share: string | null
  requested: string | null
  instanceOf: (id: PaletteId) => string | null
  palettes: PaletteRecord[]
  selected: PalettePreview
  previous?: PalettePreview
  shared?: PaletteRecord
}

function generatePreview(record: PaletteRecord): PalettePreview {
  const destinationSpace = resolveOutputSpace(record.outputSpace ?? 'auto')
  try {
    return {
      record,
      generated: buildPalette(record.seed, { destinationSpace }),
    }
  } catch (error) {
    // Keep the library and editor reachable when a key needs repair.
    if (
      record.seed.some((scale) => scale.keys?.some((key) => !parseKey(key)))
    ) {
      return { record }
    }
    throw error
  }
}

function readDashboard(
  share: string | null,
  requested: string | null,
  previous?: PaletteId,
): DashboardState {
  const { palettes, instanceOf } = loadPaletteLibrary()
  const id = parsePaletteRouteId(requested)
  const payload = share ? decodeSharePayload(share) : null
  if (payload) {
    const draft = createPaletteRecord()
    const shared = {
      ...draft,
      name: payload.name?.trim() || 'Shared Palette',
      seed: payload.seed,
      outputSpace: payload.outputSpace ?? draft.outputSpace,
    }
    return {
      share,
      requested,
      instanceOf,
      palettes: [shared, ...palettes],
      shared,
      selected: generatePreview(shared),
    }
  }
  const record =
    palettes.find((palette) => palette.id === id) ??
    palettes.find((palette) => palette.id === previous) ??
    palettes[0] ??
    seedPalette
  return {
    share,
    requested,
    instanceOf,
    palettes,
    selected: generatePreview(record),
  }
}

// The server has no local library. Hydrate its placeholder on direct loads,
// but return from the editor without a timer or an intervening loading frame.
const subscribe = () => () => {}
export default function DashboardClient() {
  const client = useSyncExternalStore(
    subscribe,
    () => true,
    () => false,
  )
  return client ? <Dashboard /> : <WorkspaceLoading />
}

function Dashboard() {
  const router = useRouter()
  const searchParams = useSearchParams()
  const preview = usePreviewSettings()
  const [grayscale, setGrayscale] = useState(false)
  const share = searchParams.get('share')
  const selected = searchParams.get('selected')

  const [paletteState, setPaletteState] = useState(() =>
    readDashboard(share, selected),
  )
  const selectedId = paletteState.selected.record.id
  if (paletteState.share !== share || paletteState.requested !== selected) {
    setPaletteState(readDashboard(share, selected, selectedId))
  }
  useEffect(() => {
    // This route is dynamic. Warm just the current selection after its
    // preview commits. Staging and draft creation belong to the click.
    router.prefetch(editorPath(selectedId), { kind: 'full' })
  }, [router, selectedId])

  const [pending, startTransition] = useTransition()
  const [opening, setOpening] = useState<PaletteRecord>()
  const [slow, setSlow] = useState(false)
  const trigger = useRef<HTMLElement | null>(null)
  const editButton = useRef<HTMLButtonElement>(null)
  useLayoutEffect(() => {
    if (!pending) {
      // A superseding navigation can leave this dashboard mounted. Drop
      // only our own staging record, never an initialized editor.
      if (opening && trigger.current) {
        discardOpening(opening)
        const origin = trigger.current
        if (origin.isConnected) origin.focus({ preventScroll: true })
        else editButton.current?.focus({ preventScroll: true })
      }
      trigger.current = null
      return
    }
    // Let fast navigations finish without ever mounting a loading view.
    const timer = window.setTimeout(() => setSlow(true), 100)
    return () => window.clearTimeout(timer)
  }, [pending, opening])

  const selectPalette = useCallback((id: PaletteId) => {
    setPaletteState((current) => {
      if (current.selected.record.id === id) return current
      const record = current.palettes.find((palette) => palette.id === id)
      if (!record) return current
      return {
        ...current,
        selected:
          current.previous?.record === record
            ? current.previous
            : generatePreview(record),
        previous: current.selected,
      }
    })
  }, [])

  const {
    palettes,
    selected: { record: selectedPalette, generated: palette },
  } = paletteState

  const openEditor = (record: PaletteRecord, instance: string | null) => {
    if (trigger.current) return
    trigger.current =
      document.activeElement instanceof HTMLElement
        ? document.activeElement
        : document.body
    if (instance === null) writePaletteDraft(record)
    usePaletteEditorStore.getState().stagePalette(record, instance)
    setOpening(record)
    setSlow(false)
    startTransition(() => router.push(editorPath(record.id)))
  }

  const handleCreatePalette = () => {
    if (trigger.current) return
    openEditor(createPaletteRecord(), null)
    measure('palette_started', 'dashboard')
  }

  const handleEditPalette = () =>
    openEditor(selectedPalette, paletteState.instanceOf(selectedPalette.id))

  const shared = paletteState.shared === selectedPalette
  const creating = pending && opening !== selectedPalette
  const editing = pending && !creating
  const waiting = pending && slow && opening
  const interrupt = () => {
    if (!opening || !discardOpening(opening)) return
    router.replace(
      window.location.pathname + window.location.search + window.location.hash,
      {
        scroll: false,
      },
    )
  }
  return (
    <div
      className={
        waiting ? workspace.surface : workspace.surface + ' ' + styles.dashboard
      }
      data-analysis="false"
      onKeyDown={(event) => {
        if (pending && event.key === 'Escape') interrupt()
      }}
    >
      <header className={workspace.toolbar}>
        <Brand />
        <span className={workspace.slash}>/</span>
        {waiting && creating ? (
          <span className={styles.switcher} data-current-palette>
            {waiting.name}
          </span>
        ) : (
          <PaletteSwitcher
            inert={pending}
            current={selectedPalette}
            shared={paletteState.shared}
            palettes={palettes}
            onSelect={selectPalette}
          />
        )}
        <div className={workspace.tools} inert={pending}>
          <Label className={styles.grayscale} title={grayscaleDescription}>
            <Switch
              aria-label="Grayscale"
              aria-description={grayscaleDescription}
              className="cursor-pointer bg-muted-foreground"
              checked={grayscale}
              onCheckedChange={setGrayscale}
            />
            Grayscale
          </Label>
          <PreviewControls {...preview} />
          <ThemeToggle />
          <div className={workspace.separator} />
          <PaletteExport
            page="dashboard"
            disabled={!palette}
            generated={palette}
            paletteData={() => ({
              name: selectedPalette.name,
              seed: selectedPalette.seed,
              outputSpace: selectedPalette.outputSpace,
            })}
          />
        </div>
        <div className={workspace.actions}>
          <Button
            ref={editButton}
            variant="outline"
            onClick={handleEditPalette}
            aria-busy={editing || undefined}
            aria-disabled={pending || undefined}
          >
            {shared ? 'Edit a copy' : 'Edit palette'}
          </Button>
          <Button
            aria-label="Create palette"
            title="Create palette"
            onClick={handleCreatePalette}
            aria-busy={creating || undefined}
            aria-disabled={pending || undefined}
          >
            <Plus className={styles.createIcon} />
            <span>
              Create<span className={styles.suffix}> palette</span>
            </span>
          </Button>
        </div>
      </header>
      <span role="status" className="sr-only">
        {pending ? 'Opening ' + opening?.name + ' in the editor…' : ''}
      </span>
      {waiting ? (
        <EditorPreview
          record={waiting}
          palette={creating ? undefined : palette}
          onCancel={interrupt}
        />
      ) : (
        <PaletteOverview
          key={selectedPalette.id}
          palette={palette}
          preview={preview}
          grayscale={grayscale}
          name={selectedPalette.name}
          onEdit={handleEditPalette}
          editing={editing && !palette?.values.length}
        />
      )}
    </div>
  )
}
