import { useState, type CSSProperties, type PointerEvent } from 'react'
import type Color from '@/src/engine/input'
import { oklch } from '@/src/lib/inspector'
import styles from '@/components/palette-workspace.module.css'

// Each horizontal slice interpolates chroma at a constant OKLab lightness.
// The native CSS color pipeline handles the display gamut.
const slices = 160
const plane = Array.from({ length: slices }, (_, i) => {
  const l = 1 - i / (slices - 1)
  return `linear-gradient(to right in oklab, oklch(${l} 0 var(--h)), oklch(${l} var(--max-c) var(--h))) 0 ${(1 - l) * 100}% / 100% calc(${100 / slices}% + 1px) no-repeat`
}).join(',')
const spectrum =
  'linear-gradient(to right,' +
  Array.from({ length: 37 }, (_, i) => 'oklch(.66 .19 ' + i * 10 + ')').join(
    ',',
  ) +
  ')'

type Props = {
  color: Color
  onChange: (value: string) => void
}

function cssColor({ l, c, h }: ReturnType<typeof oklch>, alpha: number) {
  return `oklch(${+l.toFixed(4)}% ${+c.toFixed(6)} ${+h.toFixed(4)}${alpha < 1 ? ' / ' + alpha : ''})`
}

export function OklchPicker({ color, onChange }: Props) {
  const coords = oklch(color)
  const { l, c, h } = coords
  const maxC = Math.max(0.25, c)
  const pick = (event: PointerEvent<HTMLDivElement>) => {
    const rect = event.currentTarget.getBoundingClientRect()
    const ratio = (n: number) => Math.min(1, Math.max(0, n))
    onChange(
      cssColor(
        {
          l: 100 * ratio((rect.bottom - event.clientY) / rect.height),
          c: maxC * ratio((event.clientX - rect.left) / rect.width),
          h,
        },
        color.alpha,
      ),
    )
  }
  return (
    <div className={styles.picker}>
      <div
        className={styles.plane}
        aria-hidden="true"
        style={
          { '--h': h, '--max-c': maxC, background: plane } as CSSProperties
        }
        onPointerDown={(e) => {
          if (e.button !== 0 || !e.isPrimary) return
          e.currentTarget.setPointerCapture(e.pointerId)
          pick(e)
        }}
        onPointerMove={(e) => {
          if (e.currentTarget.hasPointerCapture(e.pointerId)) pick(e)
        }}
      >
        <span
          style={{
            left: Math.min(100, (c / maxC) * 100) + '%',
            top: Math.min(100, Math.max(0, 100 - l)) + '%',
            background: cssColor(coords, 1),
          }}
        />
      </div>
      <input
        type="range"
        min="0"
        max="360"
        step="0.1"
        aria-label="Hue slider"
        value={h}
        style={
          {
            '--spectrum': spectrum,
            '--thumb': 'oklch(.66 .19 ' + h + ')',
          } as CSSProperties
        }
        onChange={(e) =>
          onChange(
            cssColor({ ...coords, h: e.target.valueAsNumber }, color.alpha),
          )
        }
      />
    </div>
  )
}

const channels = [
  { axis: 'l', label: 'Lightness', max: 100, suffix: '%', digits: 2, step: 1 },
  { axis: 'c', label: 'Chroma', max: 1, suffix: '', digits: 4, step: 0.001 },
  { axis: 'h', label: 'Hue', max: 360, suffix: '°', digits: 2, step: 1 },
] as const

export function ChannelFields({
  color,
  onChange,
  readOnly,
}: Props & { readOnly: boolean }) {
  const coords = oklch(color)
  const [draft, setDraft] = useState<{ axis: string; text: string } | null>(
    null,
  )
  return (
    <div className={styles.channels}>
      {channels.map(({ axis, label, max, suffix, digits, step }) => {
        const change = (text: string) => {
          setDraft({ axis, text })
          const n = Number(text.replace(/[%°]$/, ''))
          if (text.trim() && Number.isFinite(n) && n >= 0 && n <= max)
            onChange(cssColor({ ...coords, [axis]: n }, color.alpha))
        }
        return (
          <label key={axis}>
            <span>{axis.toUpperCase()}</span>
            <input
              type="text"
              inputMode="decimal"
              aria-label={label}
              readOnly={readOnly}
              value={
                draft?.axis === axis
                  ? draft.text
                  : coords[axis].toFixed(digits) + suffix
              }
              onFocus={(e) => e.target.select()}
              onBlur={() => setDraft(null)}
              onChange={(e) => change(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') e.currentTarget.blur()
                if (readOnly || (e.key !== 'ArrowDown' && e.key !== 'ArrowUp'))
                  return
                e.preventDefault()
                const delta =
                  (e.key === 'ArrowUp' ? 1 : -1) * step * (e.shiftKey ? 10 : 1)
                change(
                  Math.min(max, Math.max(0, coords[axis] + delta)).toFixed(
                    digits,
                  ),
                )
              }}
            />
          </label>
        )
      })}
    </div>
  )
}
