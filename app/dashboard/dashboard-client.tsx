'use client'

import { useCallback, useEffect, useState } from 'react'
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
import styles from './dashboard.module.css'

const grayscaleDescription = 'See how lightness lines up across color scales.'

type PalettePreview = {
  record: PaletteRecord
  generated?: Palette
}

type DashboardState = {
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

export default function DashboardClient() {
  const router = useRouter()
  const searchParams = useSearchParams()
  const preview = usePreviewSettings()
  const [guide, setGuide] = useState(false)
  const [grayscale, setGrayscale] = useState(false)
  const share = searchParams.get('share')
  const selected = searchParams.get('selected')

  const [paletteState, setPaletteState] = useState<DashboardState | null>(null)

  useEffect(() => {
    const timer = window.setTimeout(() => {
      const { palettes: stored, instanceOf } = loadPaletteLibrary()
      const selectedId = parsePaletteRouteId(selected)
      const payload = share ? decodeSharePayload(share) : null
      if (payload) {
        const nextPalette = createPaletteRecord()
        const sharedPalette = {
          ...nextPalette,
          name: payload.name?.trim() || 'Shared Palette',
          seed: payload.seed,
          outputSpace: payload.outputSpace ?? nextPalette.outputSpace,
        }
        setPaletteState(() => ({
          instanceOf,
          palettes: [sharedPalette, ...stored],
          shared: sharedPalette,
          selected: generatePreview(sharedPalette),
        }))
        return
      }

      setPaletteState((previous) => {
        const record =
          stored.find((palette) => palette.id === selectedId) ??
          stored.find(
            (palette) => palette.id === previous?.selected.record.id,
          ) ??
          stored[0] ??
          seedPalette
        return {
          instanceOf,
          palettes: stored,
          selected: generatePreview(record),
        }
      })
    }, 0)
    return () => window.clearTimeout(timer)
  }, [share, selected])

  const selectPalette = useCallback((id: PaletteId) => {
    setPaletteState((current) => {
      if (!current || current.selected.record.id === id) return current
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

  if (!paletteState) return <WorkspaceLoading />

  const {
    palettes,
    selected: { record: selectedPalette, generated: palette },
  } = paletteState

  const openEditor = (record: PaletteRecord, instance: string | null) => {
    if (instance === null) writePaletteDraft(record)
    usePaletteEditorStore.getState().stagePalette(record, instance)
    router.push(`/palettes/${record.id}/edit`)
  }

  const handleCreatePalette = () => {
    openEditor(createPaletteRecord(), null)
    measure('palette_started', 'dashboard')
  }

  const handleEditPalette = () =>
    openEditor(selectedPalette, paletteState.instanceOf(selectedPalette.id))

  const shared = paletteState.shared === selectedPalette
  return (
    <div
      className={workspace.surface + ' ' + styles.dashboard}
      data-analysis="false"
      data-guide={guide}
    >
      <header className={workspace.toolbar}>
        <Brand />
        <span className={workspace.slash}>/</span>
        <PaletteSwitcher
          current={selectedPalette}
          shared={paletteState.shared}
          palettes={palettes}
          onSelect={selectPalette}
        />
        <div className={workspace.tools + ' ' + styles.previewTools}>
          <div className={styles.viewOptions}>
            <Button
              variant="ghost"
              aria-label="Tonal categories"
              title="Tonal categories"
              aria-pressed={guide}
              onClick={() => setGuide(!guide)}
            >
              <span className={styles.fullGuide}>Tonal categories</span>
              <span className={styles.compactGuide}>Tones</span>
            </Button>
            <Label
              className="min-h-10 cursor-pointer"
              title={grayscaleDescription}
            >
              <Switch
                aria-label="Grayscale"
                aria-description={grayscaleDescription}
                className="cursor-pointer bg-muted-foreground"
                checked={grayscale}
                onCheckedChange={setGrayscale}
              />
              Grayscale
            </Label>
          </div>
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
          <Button variant="outline" onClick={handleEditPalette}>
            {shared ? 'Edit a copy' : 'Edit palette'}
          </Button>
          <Button
            aria-label="Create palette"
            title="Create palette"
            onClick={handleCreatePalette}
          >
            <Plus className={styles.createIcon} />
            <span>
              Create<span className={styles.suffix}> palette</span>
            </span>
          </Button>
        </div>
      </header>
      <PaletteOverview
        key={selectedPalette.id}
        palette={palette}
        preview={preview}
        guide={guide}
        grayscale={grayscale}
        name={selectedPalette.name}
        onEdit={handleEditPalette}
      />
    </div>
  )
}
