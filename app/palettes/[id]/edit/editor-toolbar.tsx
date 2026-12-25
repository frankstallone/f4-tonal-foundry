import { useEffect, useRef, useState } from 'react'
import { ChevronDown, ChartSpline, Monitor, Plus, Trash2 } from 'lucide-react'
import { toast } from 'sonner'
import { ThemeOptions } from '@/components/theme-toggle'
import { PreviewControls } from '@/components/preview-controls'
import type { usePreviewSettings } from '@/components/use-preview-settings'
import { usePaletteEditorStore } from '@/src/store/palette-editor-store'
import { measure } from '@/src/lib/analytics'
import { normalizeKeys } from '@/src/lib/inspector'
import {
  deletePalette,
  savePalette,
  type PaletteId,
  type PaletteRecord,
} from '@/src/lib/palettes'
import { Input } from '@/components/ui/input'
import styles from '@/components/palette-workspace.module.css'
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
import { Brand } from '@/components/brand'
import { PaletteExport } from '@/components/palette-export'

export function EditorToolbar({
  paletteId,
  leaving,
  onLeave,
  hasInvalidKeys,
  preview,
  analysis,
  onToggle,
  onAdd,
}: {
  paletteId: PaletteId
  leaving?: 'save' | 'cancel'
  onLeave: (savedId?: PaletteId) => void
  hasInvalidKeys: boolean
  preview: ReturnType<typeof usePreviewSettings>
  analysis: boolean
  onToggle: () => void
  onAdd: () => void
}) {
  const name = usePaletteEditorStore((state) => state.paletteName)
  const rename = usePaletteEditorStore((state) => state.setPaletteName)
  const [writing, setWriting] = useState(false)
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

  const runMutation = async (
    write: (signal: AbortSignal) => Promise<PaletteId>,
    onSuccess: (id: PaletteId) => void,
  ) => {
    if (pending.current || leaving) return
    const operation = new AbortController()
    pending.current = operation
    setWriting(true)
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
      if (pending.current === operation) {
        pending.current = null
        setWriting(false)
      }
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
        measure('palette_saved', 'editor')
        onLeave(savedId)
      },
    )
  }

  const handleCancel = () => {
    pending.current?.abort()
    onLeave()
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

  return (
    <>
      <header className={styles.toolbar}>
        <Brand />
        <span className={styles.slash}>/</span>
        <div className={styles.name} inert={!!leaving}>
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
        <div className={styles.tools} inert={!!leaving}>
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
          <PreviewControls {...preview} />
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
          <PaletteExport
            page="editor"
            paletteData={paletteData}
            disabled={hasInvalidKeys}
          />
        </div>
        <div className={styles.actions}>
          <Button
            variant="ghost"
            onClick={handleCancel}
            aria-busy={leaving === 'cancel' || undefined}
            aria-disabled={!!leaving || undefined}
          >
            Cancel
          </Button>
          <Button
            onClick={handleSavePalette}
            disabled={hasInvalidKeys}
            aria-busy={writing || leaving === 'save' || undefined}
            aria-disabled={writing || !!leaving || undefined}
          >
            Save palette
          </Button>
        </div>
      </header>
      <span className="sr-only" role="status">
        {leaving
          ? 'Returning to dashboard…'
          : writing
            ? 'Updating palette…'
            : ''}
      </span>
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
