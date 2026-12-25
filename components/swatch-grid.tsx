import { memo, useMemo, type KeyboardEvent } from 'react'
import { Anchor, KeyRound, Lock, TriangleAlert } from 'lucide-react'
import { weights, type Swatch } from '@/src/engine'
import { tonalCategories } from '@/src/lib/tonal-categories'
import { middleIndex } from '@/src/lib/inspector'
import {
  resolveSwatchDisplay,
  swatchBackground,
  swatchRole,
} from '@/src/lib/swatch-display'
import type { usePreviewSettings } from './use-preview-settings'
import styles from './palette-workspace.module.css'

type Preview = ReturnType<typeof usePreviewSettings>

export function WeightRuler({
  preview,
  selected,
}: {
  preview: Preview
  selected?: Swatch | null
}) {
  const labels = weights.map((weight) =>
    preview.optimizationWeights.get(Number(weight)),
  )

  return (
    <div className={styles.axis}>
      <span className={styles.axisLabel}>Weight</span>
      {weights.map((weight, i) => (
        <span
          key={weight}
          title={'Equinox weight ' + weight}
          data-selected={selected?.index === i}
        >
          {labels[i] ?? '–'}
        </span>
      ))}
    </div>
  )
}

export const SwatchGrid = memo(function SwatchGrid({
  name,
  swatches,
  preview,
  selected,
  analysis = false,
  grayscale = false,
  spotlight,
  onPick,
}: {
  name: string
  swatches: Swatch[]
  preview: Preview
  selected?: Swatch | null
  analysis?: boolean
  grayscale?: boolean
  spotlight?: number
  onPick?: (index: number) => void
}) {
  const band = spotlight === undefined ? null : tonalCategories[spotlight]
  // Selection only moves the pressed state and tab stop. The accessible
  // labels, contrast choices and preview colors depend on the row itself.
  const cells = useMemo(
    () =>
      swatches.map((swatch) => {
        const { index, weight, isAnchor, isKey, isLock, isOutOfGamut } = swatch
        const { foreground, label } = resolveSwatchDisplay(
          swatch,
          preview.contrast,
        )
        const enabled =
          preview.optimizationWeights.get(Number(weight)) !== undefined
        const title = [
          name + ' ' + weight,
          swatchRole(swatch),
          swatch.hex.toUpperCase(),
          label,
          isOutOfGamut ? 'Outside sRGB' : '',
          !enabled ? 'Excluded by ' + preview.optimization : '',
        ]
          .filter(Boolean)
          .join(' · ')
        const Icon = isAnchor ? Anchor : isKey ? KeyRound : isLock ? Lock : null
        const style = {
          backgroundColor: swatchBackground(swatch, grayscale),
          color: foreground,
        }
        return { index, weight, isOutOfGamut, enabled, title, Icon, style }
      }),
    [name, swatches, preview, grayscale],
  )
  return (
    <div
      className={styles.cells}
      data-swatch-grid
      role="group"
      aria-label={name + ' swatches'}
    >
      {cells.map(
        ({ index, weight, isOutOfGamut, enabled, title, Icon, style }, i) => {
          const current = selected?.index === i
          return (
            <button
              type="button"
              key={weight}
              title={title}
              aria-label={title}
              aria-pressed={current}
              data-weight={weight}
              data-dimmed={
                (band && (weight < band.start || weight > band.end)) ||
                undefined
              }
              data-excluded={!enabled}
              tabIndex={i === (selected?.index ?? middleIndex) ? 0 : -1}
              style={style}
              disabled={!onPick}
              onClick={() => onPick?.(index)}
              onKeyDown={navigateWeights}
            >
              {current && analysis ? (
                <span className={styles.pin} />
              ) : (
                Icon && <Icon size={17} aria-hidden="true" />
              )}
              {isOutOfGamut && !current && !Icon && (
                <TriangleAlert size={14} aria-hidden="true" />
              )}
            </button>
          )
        },
      )}
    </div>
  )
})

export function navigateWeights(event: KeyboardEvent<HTMLButtonElement>) {
  const group = event.currentTarget.parentElement!
  const vertical = getComputedStyle(group).gridAutoFlow === 'row'
  const buttons = Array.from(group.querySelectorAll('button'))
  const index = buttons.indexOf(event.currentTarget)
  const key = event.key
  let next: number
  if (key === 'Home') next = 0
  else if (key === 'End') next = buttons.length - 1
  else if (key === (vertical ? 'ArrowDown' : 'ArrowRight')) next = index + 1
  else if (key === (vertical ? 'ArrowUp' : 'ArrowLeft')) next = index - 1
  else return
  event.preventDefault()
  buttons[next]?.focus()
  buttons[next]?.click()
}
