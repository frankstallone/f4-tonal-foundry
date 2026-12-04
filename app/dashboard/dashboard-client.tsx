'use client'

import { memo, useCallback, useEffect, useState } from 'react'
import { useRouter, useSearchParams } from 'next/navigation'
import { CheckIcon } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { measure } from '@/src/lib/analytics'
import { AppShell } from '@/components/app-shell'
import {
  SidebarContent,
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
} from '@/components/ui/sidebar'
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
import {
  buildDtcgTokens,
  buildExportPayload,
  buildTailwindThemeExport,
  decodeSharePayload,
  encodeSharePayload,
} from '@/src/lib/share'
import { PreviewControls } from '@/components/preview-controls'
import { SwatchGrid } from '@/components/swatch-grid'
import { usePreviewSettings } from '@/components/use-preview-settings'

type PalettePreview = {
  record: PaletteRecord
  generated: Palette
}

type DashboardState = {
  instanceOf: (id: PaletteId) => string | null
  palettes: PaletteRecord[]
  selected: PalettePreview
  previous?: PalettePreview
}

function generatePreview(record: PaletteRecord): PalettePreview {
  const destinationSpace =
    record.outputSpace && record.outputSpace !== 'auto'
      ? record.outputSpace
      : undefined
  return {
    record,
    generated: buildPalette(record.seed, { destinationSpace }),
  }
}

const PaletteMenuRow = memo(function PaletteMenuRow({
  record,
  isActive,
  onSelect,
}: {
  record: PaletteRecord
  isActive: boolean
  onSelect: (id: PaletteId) => void
}) {
  return (
    <SidebarMenuItem>
      <SidebarMenuButton
        type="button"
        isActive={isActive}
        onClick={() => onSelect(record.id)}
      >
        <span className="min-w-0 wrap-anywhere">{record.name}</span>
        {isActive && (
          <CheckIcon aria-hidden="true" className="size-4 shrink-0" />
        )}
      </SidebarMenuButton>
    </SidebarMenuItem>
  )
})

export default function DashboardClient() {
  const router = useRouter()
  const searchParams = useSearchParams()
  const preview = usePreviewSettings()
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

  if (!paletteState) return null

  const {
    palettes,
    selected: { record: selectedPalette, generated: palette },
  } = paletteState

  const handleCopyShareLink = async () => {
    const payload = {
      name: selectedPalette.name,
      seed: selectedPalette.seed,
      outputSpace: selectedPalette.outputSpace,
    }
    const shareUrl = `${window.location.origin}/dashboard?share=${encodeSharePayload(payload)}`
    try {
      await navigator.clipboard.writeText(shareUrl)
      measure('share_link_copied', 'dashboard')
      toast.success('Share link copied.')
    } catch {
      window.prompt('Copy this share link:', shareUrl)
    }
  }

  const handleCopyJson = async () => {
    const exportPayload = buildExportPayload(
      selectedPalette.name,
      palette.values,
    )
    const json = JSON.stringify(exportPayload, null, 2)
    try {
      await navigator.clipboard.writeText(json)
      toast.success('Palette JSON copied.')
    } catch {
      window.prompt('Copy this palette JSON:', json)
    }
  }

  const handleCopyDtcg = async () => {
    const tokens = buildDtcgTokens(selectedPalette.name, palette.values)
    const json = JSON.stringify(tokens, null, 2)
    try {
      await navigator.clipboard.writeText(json)
      toast.success('DTCG tokens copied.')
    } catch {
      window.prompt('Copy these DTCG tokens:', json)
    }
  }

  const handleCopyTailwind = async () => {
    const themeExport = buildTailwindThemeExport(
      selectedPalette.name,
      palette.values,
    )
    try {
      await navigator.clipboard.writeText(themeExport.css)
      toast.success('Tailwind theme copied.')
    } catch {
      window.prompt('Copy this Tailwind theme:', themeExport.css)
    }
  }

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

  return (
    <AppShell
      title="Dashboard"
      actions={
        <>
          <Button variant="outline" size="sm" onClick={handleEditPalette}>
            Edit palette
          </Button>
          <DropdownMenu>
            <DropdownMenuTrigger
              render={<Button variant="outline" size="sm" />}
            >
              Export
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-48">
              <DropdownMenuGroup>
                <DropdownMenuItem onClick={handleCopyShareLink}>
                  Copy share link
                </DropdownMenuItem>
                <DropdownMenuItem onClick={handleCopyJson}>
                  Copy JSON
                </DropdownMenuItem>
                <DropdownMenuItem onClick={handleCopyDtcg}>
                  Copy DTCG tokens
                </DropdownMenuItem>
                <DropdownMenuItem onClick={handleCopyTailwind}>
                  Copy Tailwind theme
                </DropdownMenuItem>
              </DropdownMenuGroup>
            </DropdownMenuContent>
          </DropdownMenu>
          <Button size="sm" onClick={handleCreatePalette}>
            Create palette
          </Button>
        </>
      }
      sidebar={
        <SidebarContent>
          <PreviewControls {...preview} />
          <SidebarGroup>
            <SidebarGroupLabel>Palettes</SidebarGroupLabel>
            <SidebarGroupContent>
              <SidebarMenu>
                {palettes.map((record) => (
                  <PaletteMenuRow
                    key={record.id}
                    record={record}
                    isActive={record.id === selectedPalette.id}
                    onSelect={selectPalette}
                  />
                ))}
              </SidebarMenu>
            </SidebarGroupContent>
          </SidebarGroup>
        </SidebarContent>
      }
    >
      <div className="flex h-full flex-col">
        <div className="divide-y divide-border">
          {palette.values.map((scale) => (
            <section key={scale.id} className="bg-card px-6 py-5">
              <div className="flex items-baseline justify-between gap-4">
                <h2 className="min-w-0 text-balance text-sm font-semibold wrap-anywhere capitalize">
                  {scale.semantic}
                </h2>
                <p className="shrink-0 text-xs whitespace-nowrap text-muted-foreground">
                  {scale.destinationSpace.toUpperCase()} output
                </p>
              </div>
              <SwatchGrid
                swatches={scale.swatches}
                contrast={preview.contrast}
                optimizationWeights={preview.optimizationWeights}
              />
            </section>
          ))}
        </div>
      </div>
    </AppShell>
  )
}
