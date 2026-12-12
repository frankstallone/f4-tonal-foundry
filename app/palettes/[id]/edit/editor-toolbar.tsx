import { useEffect, useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
import {
  BookOpen,
  ChevronDown,
  ChartSpline,
  Download,
  Monitor,
  Plus,
  Trash2,
} from 'lucide-react'
import { toast } from 'sonner'
import { ThemeOptions } from '@/components/theme-toggle'
import { PreviewControls } from '@/components/preview-controls'
import { TonalGuide } from '@/components/tonal-guide'
import type { usePreviewSettings } from '@/components/use-preview-settings'
import { usePaletteEditorStore } from '@/src/store/palette-editor-store'
import { normalizeKeys, resolveOutputSpace } from '@/src/lib/inspector'
import { buildPalette } from '@/src/engine'
import {
  deletePalette,
  clearPaletteDraft,
  savePalette,
  type PaletteId,
  type PaletteRecord,
} from '@/src/lib/palettes'
import { Input } from '@/components/ui/input'
import styles from './editor.module.css'
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog'
import { Button } from '@/components/ui/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import {
  buildDtcgTokens,
  buildExportPayload,
  buildTailwindThemeExport,
  encodeSharePayload,
} from '@/src/lib/share'

export function EditorToolbar({
  paletteId,
  hasInvalidKeys,
  preview,
  analysis,
  onToggle,
  onAdd,
}: {
  paletteId: PaletteId
  hasInvalidKeys: boolean
  preview: ReturnType<typeof usePreviewSettings>
  analysis: boolean
  onToggle: () => void
  onAdd: () => void
}) {
  const [guide, setGuide] = useState(false)
  const name = usePaletteEditorStore((state) => state.paletteName)
  const rename = usePaletteEditorStore((state) => state.setPaletteName)
  const router = useRouter()
  const paletteActionsRef = useRef<HTMLButtonElement>(null)
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false)
  const pending = useRef<AbortController | null>(null)
  useEffect(() => () => pending.current?.abort(), [paletteId])
  const paletteData = () => {
    const state = usePaletteEditorStore.getState()
    const seed = state.scaleOrder.map((scaleId, index) => {
      const scale = state.scales[scaleId]
      if (!scale) {
        return {
          index: index + 1,
          semantic: `Scale ${index + 1}`,
          keys: null,
        }
      }
      const keys = normalizeKeys(scale.keys)
      return {
        index: scale.id ?? index + 1,
        semantic: scale.name.trim() || `Scale ${index + 1}`,
        keys: keys.length ? keys : null,
      }
    })
    return {
      name: state.paletteName.trim() || `Palette ${paletteId}`,
      seed,
      outputSpace: state.outputSpace,
    }
  }

  const handleCopyShareLink = async () => {
    const payload = paletteData()
    const shareUrl = `${window.location.origin}/dashboard?share=${encodeSharePayload(payload)}`
    try {
      await navigator.clipboard.writeText(shareUrl)
      toast.success('Share link copied.')
    } catch {
      window.prompt('Copy this share link:', shareUrl)
    }
  }

  const runMutation = async (
    write: (signal: AbortSignal) => Promise<PaletteId>,
    onSuccess: (id: PaletteId) => void,
  ) => {
    if (pending.current) return
    const operation = new AbortController()
    pending.current = operation
    try {
      const id = await write(operation.signal)
      if (!operation.signal.aborted) onSuccess(id)
    } catch (error) {
      if (!operation.signal.aborted) {
        toast.error(
          error instanceof Error
            ? error.message
            : 'Could not update the palette.',
        )
      }
    } finally {
      if (pending.current === operation) pending.current = null
    }
  }

  const handleSavePalette = async () => {
    const state = usePaletteEditorStore.getState()
    if (
      hasInvalidKeys ||
      state.status !== 'ready' ||
      state.paletteId !== paletteId
    ) {
      return
    }
    const nextRecord: PaletteRecord = { id: paletteId, ...paletteData() }

    await runMutation(
      (signal) => savePalette(nextRecord, state.instanceAtOpen, signal),
      (savedId) => {
        closeEditor()
        router.push(`/dashboard?selected=${savedId}`)
      },
    )
  }

  const closeEditor = () => {
    usePaletteEditorStore.getState().closeEditor()
    clearPaletteDraft(paletteId)
  }

  const handleCancel = () => {
    closeEditor()
    pending.current?.abort()
    router.push('/dashboard')
  }

  const handleDeletePalette = async () => {
    const instance = usePaletteEditorStore.getState().instanceAtOpen
    if (instance === null) {
      handleCancel()
      return
    }
    await runMutation(
      (signal) => deletePalette(paletteId, instance, signal),
      handleCancel,
    )
  }

  const copyExport = async (
    format: 'JSON' | 'DTCG tokens' | 'Tailwind theme',
  ) => {
    const { seed, name, outputSpace } = paletteData()
    const { values } = buildPalette(seed, {
      destinationSpace: resolveOutputSpace(outputSpace),
    })
    const text =
      format === 'Tailwind theme'
        ? buildTailwindThemeExport(name, values).css
        : JSON.stringify(
            format === 'DTCG tokens'
              ? buildDtcgTokens(name, values)
              : buildExportPayload(name, values),
            null,
            2,
          )
    try {
      await navigator.clipboard.writeText(text)
      toast.success(format + ' copied.')
    } catch {
      window.prompt('Copy ' + format, text)
    }
  }

  return (
    <>
      <header className={styles.toolbar}>
        <div className={styles.brand}>
          <span
            aria-hidden="true"
            className="size-[21px] shrink-0 bg-current mask-[url('/tone-gauge.svg')] mask-contain mask-no-repeat"
          />
          <span>Tonal Foundry</span>
        </div>
        <span className={styles.slash}>/</span>
        <div className={styles.name}>
          <Input
            aria-label="Palette name"
            value={name}
            onChange={(e) => rename(e.target.value)}
            placeholder="Palette name"
            title={name}
          />
          <DropdownMenu>
            <DropdownMenuTrigger
              render={
                <Button
                  ref={paletteActionsRef}
                  variant="ghost"
                  size="icon-sm"
                />
              }
              aria-label="More palette actions"
              title="More palette actions"
            >
              <ChevronDown />
            </DropdownMenuTrigger>
            <DropdownMenuContent className="w-48">
              <DropdownMenuSub>
                <DropdownMenuSubTrigger>
                  <Monitor /> Theme
                </DropdownMenuSubTrigger>
                <DropdownMenuSubContent>
                  <ThemeOptions />
                </DropdownMenuSubContent>
              </DropdownMenuSub>
              <DropdownMenuItem onClick={() => setGuide(!guide)}>
                <BookOpen />
                {guide ? 'Hide tonal categories' : 'Tonal categories'}
              </DropdownMenuItem>
              <DropdownMenuSeparator />
              <DropdownMenuItem
                variant="destructive"
                onClick={() => setDeleteDialogOpen(true)}
              >
                <Trash2 />
                Delete palette
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
        <div className={styles.tools}>
          <Button
            variant="ghost"
            aria-label="Chroma"
            aria-pressed={analysis}
            title="Chroma by weight"
            onClick={onToggle}
          >
            <ChartSpline />
            <span>Chroma</span>
          </Button>
          <PreviewControls {...preview} compact />
          <div className={styles.separator} />
          <Button
            variant="outline"
            aria-label="Add scale"
            title="Add scale"
            onClick={onAdd}
          >
            <Plus />
            <span>Add scale</span>
          </Button>
          <DropdownMenu>
            <DropdownMenuTrigger
              render={<Button variant="outline" disabled={hasInvalidKeys} />}
              aria-label="Export"
              title="Export"
            >
              <Download className={styles.download} />
              <span>Export</span>
              <ChevronDown className={styles.caret} />
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-48">
              <DropdownMenuItem onClick={handleCopyShareLink}>
                Copy share link
              </DropdownMenuItem>
              {(['JSON', 'DTCG tokens', 'Tailwind theme'] as const).map(
                (format) => (
                  <DropdownMenuItem
                    key={format}
                    onClick={() => copyExport(format)}
                  >
                    Copy {format}
                  </DropdownMenuItem>
                ),
              )}
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
        <div className={styles.actions}>
          <Button variant="ghost" onClick={handleCancel}>
            Cancel
          </Button>
          <Button onClick={handleSavePalette} disabled={hasInvalidKeys}>
            Save palette
          </Button>
        </div>
      </header>
      {guide && (
        <section
          className="border-b bg-background px-5 py-3"
          aria-label="Tonal categories"
        >
          <TonalGuide />
        </section>
      )}
      <AlertDialog open={deleteDialogOpen} onOpenChange={setDeleteDialogOpen}>
        <AlertDialogContent size="sm" finalFocus={paletteActionsRef}>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete this palette?</AlertDialogTitle>
            <AlertDialogDescription>
              This action cannot be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              variant="destructive"
              onClick={handleDeletePalette}
            >
              Delete palette
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  )
}
