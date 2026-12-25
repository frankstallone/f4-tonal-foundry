import { useState } from 'react'
import {
  ChevronLeft,
  Copy,
  Lock,
  Pipette,
  Plus,
  Trash2,
  TriangleAlert,
} from 'lucide-react'
import { toast } from 'sonner'
import { toColor, type Swatch } from '@/src/engine'
import {
  usePaletteEditorStore,
  type ScaleState,
} from '@/src/store/palette-editor-store'
import {
  oklch,
  type EditorRamp,
  type Ramp,
  type Selection,
} from '@/src/lib/inspector'
import { resolveSwatchDisplay, swatchRole } from '@/src/lib/swatch-display'
import type { usePreviewSettings } from '@/components/use-preview-settings'
import type { OutputSpace } from '@/src/lib/palettes'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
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
import { OklchPicker, ChannelFields } from './oklch-picker'
import styles from '@/components/palette-workspace.module.css'

const spaces = { auto: 'Auto', oklch: 'OKLCH', p3: 'Display P3', srgb: 'sRGB' }
const keyName = (i: number) => (i === 0 ? 'Anchor key' : 'Key ' + (i + 1))
const copy = async (value: string) => {
  try {
    await navigator.clipboard.writeText(value)
    toast.success('Color copied.')
  } catch {
    window.prompt('Copy color', value)
  }
}

type Props = {
  scale: ScaleState
  ramp: EditorRamp
  selected?: Swatch | null
  selection: Selection
  preview: ReturnType<typeof usePreviewSettings>
  analysis: boolean
  onSelect: (value: Selection) => void
  onClose: () => void
}

export function ColorInspector({
  scale,
  ramp,
  selected,
  selection,
  preview,
  analysis,
  onSelect,
  onClose,
}: Props) {
  const [confirming, setConfirming] = useState(false)
  const [format, setFormat] = useState('OKLCH')
  const addKey = usePaletteEditorStore((state) => state.addKey)
  const update = usePaletteEditorStore((state) => state.updateKey)
  const remove = usePaletteEditorStore((state) => state.removeKey)
  const index = 'key' in selection ? selection.key : null
  const raw =
    index === null
      ? (selected?.value.destination ?? '')
      : (scale.keys[index] ?? '')
  const color =
    index !== null ? ramp.colors[index] : selected && toColor(selected.color)
  const picking = index !== null && !analysis
  const channels =
    color && (picking || format === 'OKLCH')
      ? { coords: oklch(color), alpha: color.alpha }
      : null
  const setColor = (value: string) => {
    if (index !== null) update(scale.id, index, value)
  }
  const add = () => {
    // Start new keys on an unused interior weight to keep the existing keys visible.
    const swatch =
      index === null
        ? selected
        : (ramp.swatches.find((w) => w.weight === '250' && !w.priority) ??
          ramp.swatches.find((w) => !w.priority && !w.isLock))
    if (!swatch) return
    addKey(scale.id, swatch.value.origin)
    onSelect({ key: scale.keys.length })
  }
  const canAdd =
    index === null
      ? !selected?.isLock
      : ramp.swatches.some((w) => !w.priority && !w.isLock)
  const title =
    index !== null ? keyName(index) : selected && swatchRole(selected)
  const showSelect =
    scale.keys.length > 1 || (index === null && scale.keys.length > 0)

  return (
    <aside
      className={styles.inspector}
      aria-label={selected ? 'Swatch inspector' : 'Key inspector'}
    >
      <div className={styles.inspectorTitle}>
        <Button
          className={styles.back}
          variant="ghost"
          size="icon"
          onClick={onClose}
          aria-label="Back to scales"
        >
          <ChevronLeft />
        </Button>
        <span
          className={styles.sample}
          style={{ backgroundColor: selected?.value.destination }}
        />
        <h2 className="truncate capitalize" title={scale.name}>
          {scale.name || 'Scale'} {selected?.weight}
        </h2>
        {index !== null && (
          <Button
            variant="ghost"
            size="icon"
            title="Pick a color"
            aria-label="Pick a color"
            onClick={async () => {
              const Picker = (
                window as Window & {
                  EyeDropper?: new () => {
                    open: () => Promise<{ sRGBHex: string }>
                  }
                }
              ).EyeDropper
              if (!Picker) {
                const native = document.createElement('input')
                native.type = 'color'
                native.value = selected?.hex ?? '#000000'
                native.onchange = () => setColor(native.value)
                native.click()
                return
              }
              try {
                const result = await new Picker().open()
                setColor(result.sRGBHex)
              } catch (error) {
                if (!(
                  error instanceof DOMException && error.name === 'AbortError'
                ))
                  toast.error('Could not open the eyedropper.')
              }
            }}
          >
            <Pipette />
          </Button>
        )}
      </div>
      {picking && channels ? (
        <OklchPicker {...channels} onChange={setColor} />
      ) : selected ? (
        <button
          className={styles.specimen}
          style={{
            background: selected.value.destination,
            color: resolveSwatchDisplay(selected, 'WCAG21').foreground,
          }}
          onClick={() => copy(selected.hex)}
          aria-label="Copy hex"
          title="Copy hex"
        >
          <span>{selected.hex.toUpperCase()}</span>
          <Copy size={17} />
        </button>
      ) : (
        <div className={styles.placeholder} aria-hidden="true">
          <div className={analysis ? styles.specimen : styles.plane} />
        </div>
      )}
      <div className={styles.keyTitle}>
        {showSelect ? (
          <Select
            value={index === null ? 'generated' : String(index)}
            onValueChange={(v) => {
              if (v !== null && v !== 'generated') onSelect({ key: Number(v) })
            }}
          >
            <SelectTrigger
              aria-label={index === null ? 'Selected swatch' : 'Selected key'}
            >
              <SelectValue>{title}</SelectValue>
            </SelectTrigger>
            <SelectContent className="w-auto min-w-48">
              {index === null && (
                <SelectItem value="generated">{title}</SelectItem>
              )}
              {scale.keys.map((value, i) => (
                <SelectItem key={i} value={String(i)}>
                  <span
                    className="inline-block size-3 rounded-full border border-black/10"
                    style={{ backgroundColor: value }}
                  />
                  {keyName(i)}
                  {!ramp.colors[i] ? ' · Invalid' : ''}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        ) : (
          <span>{title}</span>
        )}

        <Select
          value={color ? format : 'CSS'}
          onValueChange={(v) => setFormat(v ?? 'OKLCH')}
        >
          <SelectTrigger aria-label="Color format">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="OKLCH" disabled={!color}>
              OKLCH
            </SelectItem>
            <SelectItem value="CSS">CSS</SelectItem>
          </SelectContent>
        </Select>
      </div>
      {format === 'OKLCH' && channels ? (
        <ChannelFields
          key={index ?? 'generated'}
          {...channels}
          onChange={setColor}
          readOnly={index === null}
        />
      ) : (
        <div className={styles.raw}>
          {index !== null ? (
            <Input
              aria-label={'Key color ' + (index + 1)}
              value={raw}
              onChange={(e) => {
                setFormat('CSS')
                setColor(e.target.value)
              }}
              aria-invalid={!color}
              placeholder="#ffffff or oklch(…)"
            />
          ) : (
            <Input
              readOnly
              aria-label="Swatch CSS value"
              value={raw}
              onFocus={(e) => e.target.select()}
            />
          )}
          <Button
            variant="ghost"
            size="icon"
            title="Copy CSS"
            aria-label="Copy CSS"
            onClick={() => copy(raw)}
          >
            <Copy />
          </Button>
        </div>
      )}
      {!selected && (
        <p className="mb-3 text-sm text-destructive" role="status">
          {color
            ? 'Another key occupies this weight. Adjust lightness to separate them.'
            : 'Enter a valid CSS color.'}
        </p>
      )}

      <div className="mt-3 flex items-center gap-2">
        {canAdd && (
          <Button
            className={styles.addKey}
            variant="outline"
            onClick={add}
            disabled={!color}
          >
            <Plus />
            {index === null ? 'Use as key' : 'Add key'}
          </Button>
        )}

        {index !== null && (
          <AlertDialog open={confirming} onOpenChange={setConfirming}>
            <AlertDialogTrigger
              render={
                <Button
                  variant="outline"
                  size="icon-lg"
                  aria-label="Remove key"
                  title="Remove key"
                />
              }
            >
              <Trash2 />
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
                  onClick={() => {
                    setConfirming(false)
                    remove(scale.id, index)
                    onSelect({ key: Math.max(index - 1, 0) })
                  }}
                >
                  Remove key
                </AlertDialogAction>
              </AlertDialogFooter>
            </AlertDialogContent>
          </AlertDialog>
        )}
      </div>
      {selected && (
        <Metrics
          swatch={selected}
          preview={preview}
          analysis={analysis}
          ramp={ramp}
        />
      )}
    </aside>
  )
}

function Metrics({
  swatch,
  preview,
  analysis,
  ramp,
}: {
  swatch: Swatch
  preview: ReturnType<typeof usePreviewSettings>
  analysis: boolean
  ramp: Ramp
}) {
  const space = usePaletteEditorStore((state) => state.outputSpace)
  const setSpace = usePaletteEditorStore((state) => state.setOutputSpace)
  const { contrast, optimization, optimizationWeights } = preview
  const apca = contrast === 'APCA'
  const label = resolveSwatchDisplay(swatch, contrast).label
  const locks = ramp.swatches.filter((s) => s.isLock).length
  return (
    <>
      <dl className={styles.metrics}>
        {!preview.isEquinox && (
          <div>
            <dt>{optimization} weight</dt>
            <dd>
              {optimizationWeights.get(Number(swatch.weight)) ?? 'Excluded'}
            </dd>
          </div>
        )}
        {!apca && contrast !== 'WCAG21' && (
          <div>
            <dt>{contrast === 'CIE L* (d65)' ? 'CIE L* (D65)' : contrast}</dt>
            <dd>{label.split(' ').at(-1)}</dd>
          </div>
        )}
        <div>
          <dt>{apca ? 'APCA' : 'Contrast'} on white</dt>
          <dd>
            {apca
              ? 'Lc ' + swatch.apca_white.toFixed(1)
              : swatch.wcag_white.toFixed(2) + ':1'}
          </dd>
        </div>
        {(analysis || apca || contrast === 'WCAG21') && (
          <div>
            <dt>{apca ? 'APCA' : 'Contrast'} on black</dt>
            <dd>
              {apca
                ? 'Lc ' + swatch.apca_black.toFixed(1)
                : swatch.wcag_black.toFixed(2) + ':1'}
            </dd>
          </div>
        )}
        <div>
          <dt>Output space</dt>
          <dd>
            <Select
              value={space}
              onValueChange={(v) => setSpace((v ?? 'auto') as OutputSpace)}
            >
              <SelectTrigger aria-label="Output space">
                <SelectValue>{spaces[space]}</SelectValue>
              </SelectTrigger>
              <SelectContent className="w-auto min-w-44">
                {Object.entries(spaces).map(([value, name]) => (
                  <SelectItem key={value} value={value}>
                    {value === 'auto' ? 'Auto (match key)' : name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </dd>
        </div>
        {analysis && (
          <div>
            <dt>Endpoints</dt>
            <dd className="flex items-center gap-2 font-sans">
              {locks > 0 && <Lock size={14} />}
              {locks === 2 ? 'Locked' : locks === 1 ? 'One locked' : 'Keys'}
            </dd>
          </div>
        )}
      </dl>
      {!analysis && (swatch.isKey || swatch.isAnchor) && (
        <div className={styles.hex}>
          <span>{swatch.isOutOfGamut ? 'sRGB fallback' : 'Hex'}</span>
          <Button
            variant="ghost"
            className="font-mono"
            onClick={() => copy(swatch.hex)}
            aria-label="Copy hex"
            title="Copy hex"
          >
            {swatch.hex.toUpperCase()} <Copy />
          </Button>
        </div>
      )}
      {swatch.isOutOfGamut && (
        <p className={styles.warning}>
          <TriangleAlert size={16} /> Outside sRGB
        </p>
      )}
    </>
  )
}
