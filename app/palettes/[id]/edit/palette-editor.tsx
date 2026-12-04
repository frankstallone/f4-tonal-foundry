'use client'

import {
  memo,
  useCallback,
  useDeferredValue,
  useEffect,
  useMemo,
  useRef,
  useState,
  useId,
} from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import Color from 'colorjs.io'
import { Copy, EllipsisVertical, Plus, Share2, Trash2 } from 'lucide-react'
import { toast } from 'sonner'
import { measure } from '@/src/lib/analytics'
import { AppShell } from '@/components/app-shell'
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from '@/components/ui/alert-dialog'
import { Badge } from '@/components/ui/badge'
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
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import {
  SidebarContent,
  SidebarGroup,
  SidebarGroupContent,
} from '@/components/ui/sidebar'
import {
  ColorArea,
  ColorPicker,
  ColorSlider,
  ColorSwatch,
  ColorThumb,
  Dialog,
  DialogTrigger,
  Popover,
  SliderTrack,
  Button as AriaButton,
} from 'react-aria-components'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { buildPalette, buildScaleRamp, colorToHex } from '@/src/engine'
import type { PaletteSeed } from '@/src/engine'
import {
  deletePalette,
  clearPaletteDraft,
  readPaletteDraft,
  writePaletteDraft,
  loadPaletteLibrary,
  resolveEditorPalette,
  savePalette,
  type PaletteId,
  type PaletteRecord,
  type OutputSpace,
} from '@/src/lib/palettes'
import type { ContrastMetric } from '@/src/lib/swatch-display'
import { PreviewControls } from '@/components/preview-controls'
import { SwatchGrid } from '@/components/swatch-grid'
import { usePreviewSettings } from '@/components/use-preview-settings'
import { usePaletteEditorStore } from '@/src/store/palette-editor-store'
import { parseColor } from '@react-stately/color'
import { cn } from '@/lib/utils'
import {
  buildDtcgTokens,
  buildExportPayload,
  buildTailwindThemeExport,
  encodeSharePayload,
  type SharePayload,
} from '@/src/lib/share'

const outputSpaceOptions: Array<{ label: string; value: OutputSpace }> = [
  { label: 'Auto (match key)', value: 'auto' },
  { label: 'OKLCH', value: 'oklch' },
  { label: 'Display P3', value: 'p3' },
  { label: 'sRGB', value: 'srgb' },
]

const resolveOutputSpace = (value?: OutputSpace) =>
  value && value !== 'auto' ? value : undefined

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

const isValidColor = (value: string) => {
  if (!value.trim()) return false
  try {
    // Throws if invalid color string
    new Color(value)
    return true
  } catch {
    return false
  }
}

const normalizeKeys = (keys: string[]) =>
  keys
    .map((key) => key.trim())
    .filter((key) => key.length > 0 && isValidColor(key))

const toPickerColor = (value: string) => {
  const fallback = parseColor('#ffffff')
  if (!value.trim()) return fallback
  try {
    return parseColor(value)
  } catch {
    try {
      const color = new Color(value)
      const hex = colorToHex(color)
      return parseColor(hex)
    } catch {
      return fallback
    }
  }
}

type KeyRowProps = {
  scaleId: number
  index: number
  value: string
  onChange: (scaleId: number, keyIndex: number, value: string) => void
  onRemove: (scaleId: number, keyIndex: number) => void
}

const KeyRow = memo(
  ({ scaleId, index, value, onChange, onRemove }: KeyRowProps) => {
    const valid = isValidColor(value)
    const pickerColor = useMemo(() => toPickerColor(value), [value])

    return (
      <div className="flex items-center gap-2">
        <div className="relative flex-1">
          <DialogTrigger>
            <AriaButton
              aria-label="Open color picker"
              className="absolute left-2 top-1/2 z-10 flex size-5 -translate-y-1/2 items-center justify-center rounded-full touch-target"
            >
              <ColorSwatch
                color={pickerColor}
                className="size-4 rounded-full"
              />
            </AriaButton>
            <Popover className="z-50">
              <Dialog className="w-72 space-y-3 rounded-lg border bg-background p-3 shadow-lg">
                <ColorPicker
                  value={pickerColor}
                  onChange={(color) =>
                    onChange(scaleId, index, color.toString('hex'))
                  }
                >
                  <div className="space-y-3">
                    <ColorArea
                      colorSpace="hsb"
                      xChannel="saturation"
                      yChannel="brightness"
                      className="relative h-28 w-full overflow-hidden rounded-md border"
                    >
                      <ColorThumb className="size-3 rounded-full border border-background bg-white shadow" />
                    </ColorArea>
                    <ColorSlider colorSpace="hsb" channel="hue">
                      <SliderTrack className="relative h-3 w-full rounded-full border">
                        <ColorThumb className="size-3 rounded-full border border-background bg-white shadow" />
                      </SliderTrack>
                    </ColorSlider>
                  </div>
                </ColorPicker>
              </Dialog>
            </Popover>
          </DialogTrigger>
          <Input
            value={value}
            onChange={(event) => onChange(scaleId, index, event.target.value)}
            className={cn('pl-8', {
              'border-destructive': !valid,
            })}
            aria-label={`Key color ${index + 1}`}
            placeholder="#ffffff or oklch(...)"
          />
        </div>
        <AlertDialog>
          <AlertDialogTrigger
            render={
              <Button variant="ghost" size="icon-xs" aria-label="Remove key" />
            }
          >
            <Trash2 className="size-3" />
          </AlertDialogTrigger>
          <AlertDialogContent size="sm">
            <AlertDialogHeader>
              <AlertDialogTitle>Remove this key?</AlertDialogTitle>
              <AlertDialogDescription>
                This will delete the key color from the scale.
              </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel>Cancel</AlertDialogCancel>
              <AlertDialogAction
                variant="destructive"
                onClick={() => onRemove(scaleId, index)}
              >
                Remove key
              </AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      </div>
    )
  },
)
KeyRow.displayName = 'KeyRow'

type ScaleEditorCardProps = {
  scaleId: number
}

const ScaleEditorCard = memo(({ scaleId }: ScaleEditorCardProps) => {
  const scale = usePaletteEditorStore((state) => state.scales[scaleId])
  const updateScaleName = usePaletteEditorStore(
    (state) => state.updateScaleName,
  )
  const updateKey = usePaletteEditorStore((state) => state.updateKey)
  const addKey = usePaletteEditorStore((state) => state.addKey)
  const removeKey = usePaletteEditorStore((state) => state.removeKey)
  const duplicateScale = usePaletteEditorStore((state) => state.duplicateScale)
  const deleteScale = usePaletteEditorStore((state) => state.deleteScale)

  if (!scale) return null

  return (
    <div className="space-y-3 px-4 py-3">
      <div className="space-y-2">
        <div className="flex items-center justify-between gap-2">
          <Label
            htmlFor={`scale-name-${scale.id}`}
            className="text-xs font-medium text-muted-foreground"
          >
            Scale name
          </Label>
          <Badge variant="outline">{scale.keys.length} keys</Badge>
        </div>
        <Input
          id={`scale-name-${scale.id}`}
          value={scale.name}
          onChange={(event) => updateScaleName(scale.id, event.target.value)}
          placeholder="Scale name"
        />
      </div>
      <div className="flex flex-col gap-2">
        <p className="text-xs font-medium text-muted-foreground">Keys</p>
        <div className="flex flex-col gap-2">
          {scale.keys.map((key, index) => (
            <KeyRow
              key={`${scale.id}-${index}`}
              scaleId={scale.id}
              index={index}
              value={key}
              onChange={updateKey}
              onRemove={removeKey}
            />
          ))}
        </div>
        <Button variant="secondary" size="xs" onClick={() => addKey(scale.id)}>
          <Plus className="size-4" />
          Add key
        </Button>
      </div>
      <div className="flex items-center gap-1">
        <Button
          variant="ghost"
          size="icon-xs"
          aria-label="Duplicate scale"
          onClick={() => duplicateScale(scale.id)}
        >
          <Copy className="size-3" />
        </Button>
        <AlertDialog>
          <AlertDialogTrigger
            render={
              <Button
                variant="ghost"
                size="icon-xs"
                aria-label="Delete scale"
              />
            }
          >
            <Trash2 className="size-3" />
          </AlertDialogTrigger>
          <AlertDialogContent size="sm">
            <AlertDialogHeader>
              <AlertDialogTitle>Delete this scale?</AlertDialogTitle>
              <AlertDialogDescription>
                This removes the scale and its keys from the palette.
              </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel>Cancel</AlertDialogCancel>
              <AlertDialogAction
                variant="destructive"
                onClick={() => deleteScale(scale.id)}
              >
                Delete scale
              </AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      </div>
    </div>
  )
})
ScaleEditorCard.displayName = 'ScaleEditorCard'

type ScalePreviewCardProps = {
  scaleId: number
  contrast: ContrastMetric
  optimizationWeights: Map<number, string | undefined>
  outputSpace?: OutputSpace
}

const ScalePreviewCard = memo(
  ({
    scaleId,
    contrast,
    optimizationWeights,
    outputSpace,
  }: ScalePreviewCardProps) => {
    const scale = usePaletteEditorStore((state) => state.scales[scaleId])
    // Let the controls paint before generating the first set of swatches.
    const keys = useDeferredValue(scale?.keys ?? null, null)
    const swatches = useMemo(() => {
      if (!keys) return null
      return buildScaleRamp(normalizeKeys(keys), {
        destinationSpace: resolveOutputSpace(outputSpace),
      }).swatches
    }, [keys, outputSpace])

    if (!scale || !swatches) return null

    return (
      <section className="bg-card px-6 py-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-balance text-sm font-semibold capitalize">
            {scale.name}
          </h2>
          <p className="text-xs text-muted-foreground tabular-nums">
            {swatches.length} swatches
          </p>
        </div>
        <SwatchGrid
          swatches={swatches}
          contrast={contrast}
          optimizationWeights={optimizationWeights}
        />
      </section>
    )
  },
)
ScalePreviewCard.displayName = 'ScalePreviewCard'

function PaletteActions({
  paletteId,
  hasInvalidKeys,
}: {
  paletteId: PaletteId
  hasInvalidKeys: boolean
}) {
  const router = useRouter()
  const paletteActionsRef = useRef<HTMLButtonElement>(null)
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false)
  const pending = useRef<AbortController | null>(null)
  useEffect(() => () => pending.current?.abort(), [paletteId])
  const buildPaletteSeed = () => {
    const state = usePaletteEditorStore.getState()
    return state.scaleOrder.map((scaleId, index) => {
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
  }

  const buildSharePayload = (): SharePayload => {
    const state = usePaletteEditorStore.getState()
    const seed = buildPaletteSeed()
    return {
      name: state.paletteName.trim() || `Palette ${paletteId}`,
      seed,
      outputSpace: state.outputSpace,
    }
  }

  const handleCopyShareLink = async () => {
    const payload = buildSharePayload()
    const shareUrl = `${window.location.origin}/dashboard?share=${encodeSharePayload(payload)}`
    try {
      await navigator.clipboard.writeText(shareUrl)
      measure('share_link_copied', 'editor')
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
    const seed: PaletteSeed[] = buildPaletteSeed()

    const nextRecord: PaletteRecord = {
      id: paletteId,
      name: state.paletteName.trim() || `Palette ${paletteId}`,
      seed,
      outputSpace: state.outputSpace,
    }

    await runMutation(
      (signal) => savePalette(nextRecord, state.instanceAtOpen, signal),
      (savedId) => {
        measure('palette_saved', 'editor')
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

  const handleCopyJson = async () => {
    const state = usePaletteEditorStore.getState()
    const seed = buildPaletteSeed()
    const exportPayload = buildExportPayload(
      state.paletteName.trim() || `Palette ${paletteId}`,
      buildPalette(seed, {
        destinationSpace: resolveOutputSpace(state.outputSpace),
      }).values,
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
    const state = usePaletteEditorStore.getState()
    const seed = buildPaletteSeed()
    const tokens = buildDtcgTokens(
      state.paletteName.trim() || `Palette ${paletteId}`,
      buildPalette(seed, {
        destinationSpace: resolveOutputSpace(state.outputSpace),
      }).values,
    )
    const json = JSON.stringify(tokens, null, 2)
    try {
      await navigator.clipboard.writeText(json)
      toast.success('DTCG tokens copied.')
    } catch {
      window.prompt('Copy these DTCG tokens:', json)
    }
  }

  const handleCopyTailwind = async () => {
    const state = usePaletteEditorStore.getState()
    const seed = buildPaletteSeed()
    const themeExport = buildTailwindThemeExport(
      state.paletteName.trim() || `Palette ${paletteId}`,
      buildPalette(seed, {
        destinationSpace: resolveOutputSpace(state.outputSpace),
      }).values,
    )
    try {
      await navigator.clipboard.writeText(themeExport.css)
      toast.success('Tailwind theme copied.')
    } catch {
      window.prompt('Copy this Tailwind theme:', themeExport.css)
    }
  }

  return (
    <>
      <Button variant="outline" size="sm" onClick={handleCancel}>
        Cancel
      </Button>
      <DropdownMenu>
        <DropdownMenuTrigger
          render={
            <Button ref={paletteActionsRef} variant="outline" size="icon-sm" />
          }
          aria-label="More palette actions"
          title="More palette actions"
        >
          <EllipsisVertical aria-hidden="true" />
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-36">
          <DropdownMenuSub>
            <DropdownMenuSubTrigger>
              <Share2 aria-hidden="true" />
              Share
            </DropdownMenuSubTrigger>
            <DropdownMenuSubContent className="w-40">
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
            </DropdownMenuSubContent>
          </DropdownMenuSub>
          <DropdownMenuSeparator />
          <DropdownMenuItem
            variant="destructive"
            onClick={() => setDeleteDialogOpen(true)}
          >
            <Trash2 aria-hidden="true" />
            Delete palette
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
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
      <Button size="sm" onClick={handleSavePalette} disabled={hasInvalidKeys}>
        Save palette
      </Button>
    </>
  )
}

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
  return <ReadyPaletteEditor paletteId={paletteId} />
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
  const paletteName = usePaletteEditorStore((state) => state.paletteName)
  const setPaletteName = usePaletteEditorStore((state) => state.setPaletteName)
  const outputSpace = usePaletteEditorStore((state) => state.outputSpace)
  const setOutputSpace = usePaletteEditorStore((state) => state.setOutputSpace)
  const scaleOrder = usePaletteEditorStore((state) => state.scaleOrder)
  const addScale = usePaletteEditorStore((state) => state.addScale)
  const paletteNameId = useId()
  const outputSpaceLabelId = useId()
  const preview = usePreviewSettings()
  const hasInvalidKeys = usePaletteEditorStore(
    useCallback(
      (state) =>
        state.scaleOrder.some((scaleId) => {
          const scale = state.scales[scaleId]
          if (!scale) return false
          return scale.keys.some(
            (key) => key.trim().length > 0 && !isValidColor(key),
          )
        }),
      [],
    ),
  )

  return (
    <AppShell
      title="Edit palette"
      actions={
        <PaletteActions paletteId={paletteId} hasInvalidKeys={hasInvalidKeys} />
      }
      sidebar={
        <SidebarContent>
          <SidebarGroup>
            <SidebarGroupContent className="mt-0">
              <div className="space-y-2">
                <Label htmlFor={paletteNameId}>Palette name</Label>
                <Input
                  id={paletteNameId}
                  value={paletteName}
                  onChange={(event) => setPaletteName(event.target.value)}
                  placeholder="Palette name"
                />
              </div>
              {hasInvalidKeys ? (
                <p className="text-xs text-destructive">
                  Fix invalid keys before saving.
                </p>
              ) : null}
              <div className="space-y-2">
                <Label id={outputSpaceLabelId}>Output space</Label>
                <Select
                  value={outputSpace}
                  onValueChange={(value) =>
                    setOutputSpace((value as OutputSpace) ?? 'auto')
                  }
                >
                  <SelectTrigger
                    size="sm"
                    className="w-full"
                    aria-labelledby={outputSpaceLabelId}
                  >
                    <SelectValue>
                      {outputSpaceOptions.find(
                        (item) => item.value === outputSpace,
                      )?.label ?? 'Auto (match key)'}
                    </SelectValue>
                  </SelectTrigger>
                  <SelectContent>
                    {outputSpaceOptions.map((item) => (
                      <SelectItem
                        key={item.value}
                        value={item.value}
                        label={item.label}
                      >
                        {item.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </SidebarGroupContent>
          </SidebarGroup>
          <PreviewControls {...preview} />
          <SidebarGroup>
            <SidebarGroupContent className="-mx-4 mt-0 space-y-0 divide-y divide-border">
              {scaleOrder.map((scaleId) => (
                <ScaleEditorCard key={scaleId} scaleId={scaleId} />
              ))}
              <div className="px-4 py-3">
                <Button
                  variant="outline"
                  size="sm"
                  className="w-full"
                  onClick={addScale}
                >
                  <Plus className="size-4" />
                  Add scale
                </Button>
              </div>
            </SidebarGroupContent>
          </SidebarGroup>
        </SidebarContent>
      }
    >
      <div className="flex h-full flex-col">
        {isDraft && <DraftRecoveryNotice paletteId={paletteId} />}
        <div className="divide-y divide-border">
          {scaleOrder.map((scaleId) => (
            <ScalePreviewCard
              key={scaleId}
              scaleId={scaleId}
              contrast={preview.contrast}
              optimizationWeights={preview.optimizationWeights}
              outputSpace={outputSpace}
            />
          ))}
        </div>
      </div>
    </AppShell>
  )
}
