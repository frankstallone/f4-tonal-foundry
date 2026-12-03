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
  loadPalettes,
  seedPalette,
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
  onSelect: (id: number) => void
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
    let active = true
    const timer = window.setTimeout(async () => {
      const stored = loadPalettes()
      const payload = share ? decodeSharePayload(share) : null
      if (payload) {
        try {
          const nextPalette = await createPaletteRecord()
          if (!active) return
          const sharedPalette = {
            ...nextPalette,
            name: payload.name?.trim() || `Shared Palette ${nextPalette.id}`,
            seed: payload.seed,
            outputSpace: payload.outputSpace ?? nextPalette.outputSpace,
          }
          setPaletteState(() => ({
            palettes: [sharedPalette, ...stored],
            selected: generatePreview(sharedPalette),
          }))
          return
        } catch (error) {
          if (!active) return
          toast.error(
            error instanceof Error
              ? error.message
              : 'Could not create the shared palette.',
          )
        }
      }

      setPaletteState((previous) => {
        const record =
          stored.find((palette) => palette.id === Number(selected)) ??
          stored.find(
            (palette) => palette.id === previous?.selected.record.id,
          ) ??
          stored[0] ??
          seedPalette
        return { palettes: stored, selected: generatePreview(record) }
      })
    }, 0)
    return () => {
      active = false
      window.clearTimeout(timer)
    }
  }, [share, selected])

  const selectPalette = useCallback((id: number) => {
    setPaletteState((current) => {
      if (!current || current.selected.record.id === id) return current
      const record = current.palettes.find((palette) => palette.id === id)
      if (!record) return current
      return {
        palettes: current.palettes,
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

  const handleCreatePalette = async () => {
    try {
      const nextPalette = await createPaletteRecord()
      usePaletteEditorStore.getState().stagePalette(nextPalette)
      router.push(`/palettes/${nextPalette.id}/edit`)
    } catch (error) {
      toast.error(
        error instanceof Error
          ? error.message
          : 'Could not create the palette.',
      )
    }
  }

  const handleEditPalette = () => {
    usePaletteEditorStore.getState().stagePalette(selectedPalette)
    router.push(`/palettes/${selectedPalette.id}/edit`)
  }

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
