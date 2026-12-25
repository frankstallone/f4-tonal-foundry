import { useLayoutEffect, useMemo, useRef, useState } from 'react'
import { ChevronUp, Copy, TriangleAlert } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { SwatchGrid, WeightRuler } from '@/components/swatch-grid'
import { TonalGuide } from '@/components/tonal-guide'
import type { usePreviewSettings } from '@/components/use-preview-settings'
import type { Palette, Swatch } from '@/src/engine'
import { middleIndex } from '@/src/lib/inspector'
import {
  resolveSwatchDisplay,
  swatchBackground,
  swatchRole,
} from '@/src/lib/swatch-display'
import workspace from '@/components/palette-workspace.module.css'
import { TonalSpotlight, useSpotlight } from './tonal-spotlight'
import styles from './dashboard.module.css'

type Preview = ReturnType<typeof usePreviewSettings>

export function PaletteOverview({
  palette,
  preview,
  grayscale,
  name,
  onEdit,
  editing,
}: {
  palette?: Palette
  preview: Preview
  grayscale: boolean
  name: string
  onEdit: () => void
  editing: boolean
}) {
  const scales = palette?.values ?? []
  const [inspection, setInspection] = useState(() => ({
    row: 0,
    index:
      scales[0]?.swatches.find((swatch) => swatch.isAnchor)?.index ??
      middleIndex,
  }))
  const { panel, openBand } = useSpotlight(
    scales,
    preview.optimization === 'Universal',
  )
  const selection = panel?.current ?? inspection
  const setSelection = panel?.pick ?? setInspection
  // Keep unchanged rows out of keyboard and pointer selection updates.
  const pick = useMemo(
    () =>
      Array.from(
        { length: scales.length },
        (_, row) => (index: number) => setSelection({ row, index }),
      ),
    [scales.length, setSelection],
  )
  const scale = scales[selection.row]
  const selected = scale?.swatches[selection.index]
  const scroll = useRef<HTMLDivElement>(null)
  const open = !!panel
  useLayoutEffect(() => {
    if (!open) return
    scroll.current
      ?.querySelector('[data-weight][aria-pressed=true]')
      ?.scrollIntoView({ block: 'center', inline: 'nearest' })
  }, [open, selection.row, selection.index])
  function closeSpotlight() {
    panel?.close()
    scroll.current
      ?.querySelector<HTMLButtonElement>('button[data-band][aria-pressed=true]')
      ?.focus({ preventScroll: true })
  }
  if (!scale || !selected)
    return (
      <main id="main" tabIndex={-1} className="m-auto text-center">
        <h1 className="mb-4 text-xl font-semibold">
          {palette
            ? 'No scales in ' + name
            : 'A key color in ' + name + ' is invalid'}
        </h1>
        <Button
          onClick={onEdit}
          aria-busy={editing || undefined}
          aria-disabled={editing || undefined}
        >
          {palette ? 'Add a scale' : 'Review key colors'}
        </Button>
      </main>
    )

  return (
    <main
      id="main"
      tabIndex={-1}
      className={styles.overview}
      data-spotlight={open}
      onKeyDown={(event) => {
        if (open && event.key === 'Escape') closeSpotlight()
      }}
    >
      <h1 className="sr-only">{name} palette</h1>
      <div ref={scroll} className={workspace.scroll}>
        <div className={workspace.matrix}>
          <WeightRuler preview={preview} selected={selected} />
          {scales.map(({ id, semantic, swatches, destinationSpace }, row) => {
            const active = row === selection.row
            const anchor = swatches.find((s) => s.isAnchor)
            return (
              <section key={id} className={workspace.row} data-active={active}>
                <h2 className={workspace.scaleName} title={semantic}>
                  <button
                    className={styles.scale}
                    onClick={() => pick[row](anchor?.index ?? middleIndex)}
                    aria-label={'Inspect ' + semantic}
                  >
                    <span className={workspace.mobileName}>{semantic}</span>
                    <span className={styles.desktopName}>
                      <span className="block truncate capitalize">
                        {semantic}
                      </span>
                      <small>
                        {destinationSpace === 'srgb'
                          ? 'sRGB'
                          : destinationSpace === 'p3'
                            ? 'Display P3'
                            : destinationSpace.toUpperCase()}
                      </small>
                    </span>
                  </button>
                </h2>
                <SwatchGrid
                  name={semantic}
                  swatches={swatches}
                  spotlight={panel?.current.band}
                  grayscale={grayscale}
                  preview={preview}
                  selected={active ? selected : undefined}
                  onPick={pick[row]}
                />
              </section>
            )
          })}
        </div>
        <TonalGuide
          preview={preview}
          selected={selected.index}
          active={panel?.current.band}
          onSelect={(i) =>
            i === panel?.current.band ? closeSpotlight() : openBand(i)
          }
        />
      </div>
      {panel && (
        <TonalSpotlight
          panel={panel}
          onClose={closeSpotlight}
          grayscale={grayscale}
        />
      )}
      <SwatchDetails
        name={scale.semantic}
        swatch={selected}
        grayscale={grayscale}
        preview={preview}
      />
    </main>
  )
}

function SwatchDetails({
  name,
  swatch,
  grayscale,
  preview,
}: {
  name: string
  swatch: Swatch
  grayscale: boolean
  preview: Preview
}) {
  const [expanded, setExpanded] = useState(false)
  const { contrast, optimization, optimizationWeights } = preview
  const { label } = resolveSwatchDisplay(swatch, contrast)
  const apca = contrast === 'APCA'
  const title = name + ' ' + swatch.weight
  const copy = async (value: string) => {
    try {
      await navigator.clipboard.writeText(value)
      toast.success('Color copied.')
    } catch {
      window.prompt('Copy color', value)
    }
  }
  const copyCss = (
    <Button
      className={styles.copyCss}
      variant="outline"
      title={swatch.value.destination}
      onClick={() => copy(swatch.value.destination)}
    >
      Copy CSS
    </Button>
  )
  return (
    <section
      aria-label="Swatch details"
      className={styles.details}
      data-expanded={expanded}
    >
      <div className={styles.selection} aria-live="polite">
        <span
          className={workspace.sample}
          style={{ backgroundColor: swatchBackground(swatch, grayscale) }}
        />
        <div className="min-w-0">
          <strong className="block truncate capitalize" title={title}>
            {title}
          </strong>
          <span className={styles.keyRole}>{swatchRole(swatch)}</span>
          <span className={styles.mobileValue}>
            {label}
            {swatch.isOutOfGamut && (
              <span className={styles.gamut}> · Outside sRGB</span>
            )}
          </span>
        </div>
      </div>
      <div className={styles.copyGroup}>
        {swatch.isOutOfGamut && (
          <span className={workspace.warning}>
            <TriangleAlert size={16} />
            Outside sRGB
          </span>
        )}
        <Button
          variant="ghost"
          aria-label="Copy hex"
          title={swatch.isOutOfGamut ? 'Copy sRGB fallback' : 'Copy hex'}
          onClick={() => copy(swatch.hex)}
        >
          {swatch.isOutOfGamut && (
            <span className={styles.hexLabel}>sRGB fallback</span>
          )}
          {swatch.hex.toUpperCase()} <Copy />
        </Button>
        {copyCss}
        <Button
          variant="ghost"
          aria-label={expanded ? 'Close swatch details' : 'Inspect swatch'}
          aria-expanded={expanded}
          onClick={() => setExpanded(!expanded)}
        >
          {expanded ? 'Close' : 'Inspect'} <ChevronUp />
        </Button>
      </div>
      <div className={styles.more}>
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
              <dt>{contrast === 'CIE L* (d65)' ? 'CIE L*' : contrast}</dt>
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
          <div>
            <dt>{apca ? 'APCA' : 'Contrast'} on black</dt>
            <dd>
              {apca
                ? 'Lc ' + swatch.apca_black.toFixed(1)
                : swatch.wcag_black.toFixed(2) + ':1'}
            </dd>
          </div>
        </dl>
        <div className={styles.mobileActions}>
          <span>{swatchRole(swatch)}</span>
          {copyCss}
        </div>
      </div>
    </section>
  )
}
