import {
  memo,
  useDeferredValue,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
} from 'react'
import {
  ArrowDown,
  ArrowUp,
  ChartSpline,
  ChevronRight,
  Copy,
  GripVertical,
  Trash2,
} from 'lucide-react'
import { weights, type Swatch } from '@/src/engine'
import {
  chromaOf,
  middleIndex,
  selectionAt,
  type Ramp,
  type Selection,
} from '@/src/lib/inspector'
import {
  navigateWeights,
  SwatchGrid,
  WeightRuler,
} from '@/components/swatch-grid'
import {
  usePaletteEditorStore,
  type ScaleState,
} from '@/src/store/palette-editor-store'
import type { usePreviewSettings } from '@/components/use-preview-settings'
import { TonalGuide } from '@/components/tonal-guide'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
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
import styles from '@/components/palette-workspace.module.css'

type GridProps = {
  active: ScaleState
  ramps: Record<number, Ramp>
  selected?: Swatch | null
  analysis: boolean
  preview: ReturnType<typeof usePreviewSettings>
  onSelect: (id: number, selection?: Selection) => void
  onInspect: (id: number) => void
  onDuplicate: (id: number) => void
  onDelete: (id: number) => void
}

export function PaletteGrid({
  fromDashboard,
  active,
  reveal,
  onRevealEnd,
  ramps,
  selected,
  analysis,
  preview,
  onSelect,
  onInspect,
  onDuplicate,
  onDelete,
}: GridProps & {
  fromDashboard: boolean
  reveal: number | 'chroma' | null
  onRevealEnd: () => void
}) {
  // On a direct load let the inspector paint first. From the dashboard
  // the complete grid is already visible, so keep every row in the handoff.
  const showAllRows = useDeferredValue(true, fromDashboard)
  const ramp = ramps[active.id]
  const order = usePaletteEditorStore((state) => state.scaleOrder)
  const [deleting, setDeleting] = useState<number | null>(null)
  const scroll = useRef<HTMLDivElement>(null)
  // Keep the selected point in view when switching from the vertical phone grid.
  useEffect(() => {
    const panel = scroll.current
    const cell = panel?.querySelector<HTMLButtonElement>('[aria-pressed=true]')
    if (panel && cell && panel.scrollWidth > panel.clientWidth) {
      cell.scrollIntoView({ block: 'nearest', inline: 'center' })
    }
  }, [analysis, active.id])

  return (
    <div className={styles.scroll} ref={scroll}>
      <div className={styles.matrix}>
        {analysis && (
          <ChromaChart
            name={active.name}
            onRevealEnd={reveal === 'chroma' ? onRevealEnd : undefined}
            swatches={ramp.swatches}
            selected={selected}
            onPick={(index) => onSelect(active.id, selectionAt(ramp, index))}
          />
        )}
        <WeightRuler selected={selected} preview={preview} />
        {order.map((id, position) => (
          <ScaleRow
            key={id}
            id={id}
            onRevealEnd={reveal === id ? onRevealEnd : undefined}
            position={position}
            last={position === order.length - 1}
            ramp={showAllRows || active.id === id ? ramps[id] : undefined}
            isActive={active.id === id}
            selected={active.id === id ? selected : undefined}
            preview={preview}
            analysis={analysis}
            onSelect={onSelect}
            onInspect={onInspect}
            onDuplicate={onDuplicate}
            onDelete={setDeleting}
          />
        ))}
      </div>
      <TonalGuide preview={preview} selected={selected?.index} />
      <AlertDialog
        open={deleting !== null}
        onOpenChange={(open) => {
          if (!open) setDeleting(null)
        }}
      >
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
              onClick={() => {
                if (deleting !== null) onDelete(deleting)
                setDeleting(null)
              }}
            >
              Delete scale
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  )
}

type ScaleRowProps = Omit<GridProps, 'active' | 'ramps'> & {
  id: number
  onRevealEnd?: () => void
  position: number
  last: boolean
  isActive: boolean
  ramp?: Ramp
}

const ScaleRow = memo(function ScaleRow({
  id,
  onRevealEnd,
  position,
  last,
  ramp,
  isActive,
  selected,
  preview,
  analysis,
  onSelect,
  onInspect,
  onDuplicate,
  onDelete,
}: ScaleRowProps) {
  const scale = usePaletteEditorStore((state) => state.scales[id])
  const rename = usePaletteEditorStore((state) => state.updateScaleName)
  const move = usePaletteEditorStore((state) => state.moveScale)
  const name = scale?.name || 'Scale ' + (position + 1)
  const [over, setOver] = useState(false)

  if (!scale) return null
  return (
    <div
      className={styles.row}
      data-active={isActive}
      data-reveal={Boolean(onRevealEnd)}
      onAnimationEnd={onRevealEnd}
      data-over={over}
      onDragOver={(e) => {
        if (e.dataTransfer.types.includes('application/x-tonal-scale')) {
          e.preventDefault()
          setOver(true)
        }
      }}
      onDragLeave={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget as Node)) setOver(false)
      }}
      onDrop={(e) => {
        e.preventDefault()
        setOver(false)
        const source = e.dataTransfer.getData('application/x-tonal-scale')
        if (source) move(Number(source), position)
      }}
    >
      <div className={styles.scaleName}>
        <DropdownMenu>
          <DropdownMenuTrigger
            render={<Button variant="ghost" size="icon-xs" />}
            // Let a mouse drag start before opening the menu on click.
            onPointerDown={(event) => event.preventBaseUIHandler()}
            onMouseDown={(event) => event.preventBaseUIHandler()}
            draggable
            aria-label={'Manage ' + name + ' scale'}
            title="Drag or open scale actions"
            onDragStart={(event) => {
              event.dataTransfer.setData(
                'application/x-tonal-scale',
                String(id),
              )
              event.dataTransfer.effectAllowed = 'move'
            }}
          >
            <GripVertical />
            <span className={styles.mobileName}>{name}</span>
          </DropdownMenuTrigger>
          <DropdownMenuContent className="min-w-44">
            <DropdownMenuItem onClick={() => onInspect(id)}>
              Inspect scale
            </DropdownMenuItem>
            <DropdownMenuItem
              className="max-[819px]:flex hidden"
              onClick={() => {
                requestAnimationFrame(() => {
                  const field = document.getElementById(
                    'scale-name-' + id,
                  ) as HTMLInputElement | null
                  field?.focus()
                  field?.select()
                })
              }}
            >
              Rename scale
            </DropdownMenuItem>
            <DropdownMenuItem
              disabled={position === 0}
              onClick={() => move(id, position - 1)}
            >
              <ArrowUp />
              Move earlier
            </DropdownMenuItem>
            <DropdownMenuItem
              disabled={last}
              onClick={() => move(id, position + 1)}
            >
              <ArrowDown />
              Move later
            </DropdownMenuItem>
            <DropdownMenuSeparator />
            <DropdownMenuItem onClick={() => onDuplicate(id)}>
              <Copy />
              Duplicate scale
            </DropdownMenuItem>
            <DropdownMenuItem
              variant="destructive"
              onClick={() => onDelete(id)}
            >
              <Trash2 />
              Delete scale
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
        <Input
          aria-label="Scale name"
          id={'scale-name-' + id}
          value={scale.name}
          title={name}
          placeholder={'Scale ' + (position + 1)}
          onFocus={() => onSelect(id)}
          onChange={(e) => rename(id, e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') e.currentTarget.blur()
          }}
        />
      </div>
      {ramp && (
        <SwatchGrid
          name={name}
          swatches={ramp.swatches}
          preview={preview}
          selected={selected}
          analysis={analysis}
          onPick={(i) => onSelect(id, selectionAt(ramp, i))}
        />
      )}
    </div>
  )
})

function ChromaChart({
  name,
  onRevealEnd,
  swatches,
  selected,
  onPick,
}: {
  name: string
  onRevealEnd?: () => void
  swatches: Swatch[]
  selected?: Swatch | null
  onPick: (index: number) => void
}) {
  const fillId = useId()
  const values = useMemo(() => swatches.map(chromaOf), [swatches])
  const ceiling = Math.max(0.05, Math.ceil(Math.max(...values) * 5) * 0.2)
  const levels = [4, 3, 2, 1, 0].map((n) => (n * ceiling) / 4)
  const points = values
    .map((c, i) => i + 0.5 + ',' + (1 - c / ceiling))
    .join(' ')
  return (
    <section aria-label="Chroma by weight">
      <div className={styles.caption}>
        Chroma by weight <ChevronRight size={15} />
        <span>{name}</span>
        <small>
          <ChartSpline size={17} /> OKLCH
        </small>
      </div>
      <div className={styles.graph}>
        <div className={styles.levels}>
          {levels.map((c) => (
            <span key={c}>{c.toFixed(ceiling < 0.1 ? 3 : 2)}</span>
          ))}
        </div>
        <div className={styles.plot}>
          {levels.map((c) => (
            <div
              key={c}
              className={styles.gridline}
              style={{ bottom: (100 * c) / ceiling + '%' }}
            />
          ))}
          <svg
            data-reveal={Boolean(onRevealEnd)}
            onAnimationEnd={onRevealEnd}
            aria-hidden="true"
            viewBox={'0 0 ' + values.length + ' 1'}
            preserveAspectRatio="none"
          >
            <defs>
              <linearGradient id={fillId} x1="0" x2="0" y1="0" y2="1">
                <stop stopColor="currentColor" stopOpacity=".2" />
                <stop offset="1" stopColor="currentColor" stopOpacity=".02" />
              </linearGradient>
            </defs>
            <polygon
              points={'0.5,1 ' + points + ' ' + (values.length - 0.5) + ',1'}
              fill={'url(#' + fillId + ')'}
            />
            <polyline
              points={points}
              stroke="currentColor"
              strokeWidth="2"
              vectorEffect="non-scaling-stroke"
              fill="none"
              strokeLinejoin="round"
            />
          </svg>
          {values.map((c, i) => {
            const label =
              'Equinox weight ' + weights[i] + ' · Chroma ' + c.toFixed(4)
            return (
              <button
                key={weights[i]}
                title={label}
                aria-label={label}
                aria-pressed={selected?.index === i}
                tabIndex={i === (selected?.index ?? middleIndex) ? 0 : -1}
                onKeyDown={navigateWeights}
                onClick={() => onPick(i)}
              >
                <i style={{ bottom: (c / ceiling) * 100 + '%' }}>
                  {selected?.index === i && (
                    <span className={i > 19 ? styles.left : undefined}>
                      {c.toFixed(4)}
                    </span>
                  )}
                </i>
              </button>
            )
          })}
        </div>
      </div>
    </section>
  )
}
