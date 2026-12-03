'use client'

import { useEffect, useMemo, useState } from 'react'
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
import { buildPalette } from '@/src/engine'
import {
  createPaletteRecord,
  loadPalettes,
  seedPalette,
  type OutputSpace,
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

const resolveOutputSpace = (value?: OutputSpace) =>
  value && value !== 'auto' ? value : undefined

export default function DashboardClient() {
  const router = useRouter()
  const searchParams = useSearchParams()
  const preview = usePreviewSettings()
  const share = searchParams.get('share')
  const selected = searchParams.get('selected')

  const [paletteState, setPaletteState] = useState(() => ({
    palettes: [seedPalette],
    selectedId: seedPalette.id,
  }))

  const { palettes, selectedId } = paletteState
  const selectedPalette =
    palettes.find((palette) => palette.id === selectedId) ?? palettes[0]

  const palette = useMemo(() => {
    const outputSpace = resolveOutputSpace(selectedPalette?.outputSpace)
    return buildPalette(selectedPalette?.seed ?? [], {
      destinationSpace: outputSpace,
    })
  }, [selectedPalette])
  const handleCopyShareLink = async () => {
    if (!selectedPalette) return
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
    if (!selectedPalette) return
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
    if (!selectedPalette) return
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
    if (!selectedPalette) return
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

  useEffect(() => {
    let active = true
    queueMicrotask(() => {
      if (!active) return
      const stored = loadPalettes()
      const payload = share ? decodeSharePayload(share) : null
      if (payload) {
        const nextPalette = createPaletteRecord(stored)
        const sharedPalette = {
          ...nextPalette,
          name: payload.name?.trim() || `Shared Palette ${nextPalette.id}`,
          seed: payload.seed,
          outputSpace: payload.outputSpace ?? nextPalette.outputSpace,
        }
        setPaletteState({
          palettes: [sharedPalette, ...stored],
          selectedId: sharedPalette.id,
        })
        return
      }

      setPaletteState((prev) => ({
        palettes: stored,
        selectedId:
          stored.find((palette) => palette.id === Number(selected))?.id ??
          stored.find((palette) => palette.id === prev.selectedId)?.id ??
          stored[0]?.id ??
          seedPalette.id,
      }))
    })
    return () => {
      active = false
    }
  }, [share, selected])

  const handleCreatePalette = () => {
    const nextPalette = createPaletteRecord(paletteState.palettes)
    usePaletteEditorStore.getState().stagePalette(nextPalette)
    router.push(`/palettes/${nextPalette.id}/edit`)
  }

  const handleEditPalette = () => {
    if (!selectedPalette) return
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
                {palettes.map((paletteItem) => {
                  const isActive = paletteItem.id === selectedId

                  return (
                    <SidebarMenuItem key={paletteItem.id}>
                      <SidebarMenuButton
                        type="button"
                        isActive={isActive}
                        onClick={() =>
                          setPaletteState((prev) => ({
                            ...prev,
                            selectedId: paletteItem.id,
                          }))
                        }
                      >
                        <span className="min-w-0 wrap-anywhere">
                          {paletteItem.name}
                        </span>
                        {isActive && (
                          <CheckIcon
                            aria-hidden="true"
                            className="size-4 shrink-0"
                          />
                        )}
                      </SidebarMenuButton>
                    </SidebarMenuItem>
                  )
                })}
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
