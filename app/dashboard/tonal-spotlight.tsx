import { useState } from 'react'
import { useTheme } from 'next-themes'
import { CalendarDays, RotateCcw, X } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { weights, type Scale, type WeightValue } from '@/src/engine'
import { swatchBackground } from '@/src/lib/swatch-display'
import { tonalCategories } from '@/src/lib/tonal-categories'
import styles from './tonal-spotlight.module.css'

type Pick = { row: number; index: number }
type Example = 'Card' | 'Button' | 'Text'
type Role = [
  label: string,
  light: WeightValue,
  dark: WeightValue,
  scale?: 'primary',
]

const examples: Record<Example, Role[]> = {
  Card: [
    ['Page', '075', '950'],
    ['Card', '025', '900'],
    ['Heading', '900', '050'],
    ['Details', '650', '300'],
  ],
  Button: [
    ['Default', '550', '550', 'primary'],
    ['Hover', '600', '600', 'primary'],
    ['Pressed', '650', '650', 'primary'],
    ['Label', '000', '000'],
  ],
  Text: [
    ['Heading', '950', '050'],
    ['Details', '650', '300'],
    ['Divider', '150', '850'],
    ['Link', '600', '350', 'primary'],
  ],
}

const categoryExamples: Record<string, [Example, number][]> = {
  light: [
    ['Card', 1],
    ['Text', 2],
    ['Button', 0],
    ['Card', 2],
    ['Text', 0],
  ],
  dark: [
    ['Card', 2],
    ['Card', 3],
    ['Button', 0],
    ['Card', 1],
    ['Card', 0],
  ],
}

const tips = [
  'Try a bright card against a pale page, or light text on a dark card.',
  'Try a subtle divider on a light card or secondary text on a dark one.',
  'Use nearby mid tones for a button and its hover state.',
  'Try dark text on a light card, or use the same tone for the card in dark mode.',
  'Near-black tones can anchor a dark page or give a light page a strong heading.',
]

function category(weight: string) {
  return tonalCategories.findIndex(
    ({ start, end }) => weight >= start && weight <= end,
  )
}

export function useSpotlight(scales: Scale[], universal: boolean) {
  const { resolvedTheme, setTheme } = useTheme()
  const mode = resolvedTheme === 'dark' ? 'dark' : 'light'
  const [example, setExample] = useState<Example | null>(null)
  const [role, setRole] = useState(0)
  const [changes, setChanges] = useState<Record<string, Pick>>({})
  const key = (i: number) => [mode, example, i].join('/')
  function show(next: Example, i: number) {
    setExample(next)
    setRole(i)
  }
  function openBand(i: number) {
    const [next, position] = categoryExamples[mode][i]
    const target = [mode, next, position].join('/')
    if (changes[target] && category(weights[changes[target].index]) !== i) {
      const remaining = { ...changes }
      delete remaining[target]
      setChanges(remaining)
    }
    show(next, position)
  }
  function close() {
    setExample(null)
    setChanges({})
  }
  if (!example || !scales.length) return { openBand, panel: null }

  const rowFor = (name: string) =>
    Math.max(
      0,
      scales.findIndex((s) => s.semantic.toLowerCase() === name),
    )
  const neutral = scales[rowFor('neutral')]
  const roles = examples[example].map(
    ([label, light, dark, scale = 'neutral'], i) => {
      const weight =
        mode === 'dark' ? dark : universal && light === '075' ? '050' : light
      const { row, index } = changes[key(i)] ?? {
        row: rowFor(scale),
        index: weights.indexOf(weight),
      }
      const swatch = scales[row].swatches[index]
      return {
        label,
        row,
        index,
        swatch,
        name: scales[row].semantic,
        band: category(swatch.weight),
      }
    },
  )
  const current = roles[role]
  return {
    openBand,
    panel: {
      example,
      role,
      roles,
      current,
      show,
      close,
      mode,
      setTheme,
      surface:
        neutral.swatches[weights.indexOf(mode === 'dark' ? '900' : '025')],
      changed: roles.some((_, i) => changes[key(i)]),
      reset: () =>
        setChanges(
          Object.fromEntries(
            Object.entries(changes).filter(
              ([id]) => !id.startsWith(mode + '/' + example + '/'),
            ),
          ),
        ),
      pick: (pick: Pick) => setChanges({ ...changes, [key(role)]: pick }),
    },
  }
}

type Panel = NonNullable<ReturnType<typeof useSpotlight>['panel']>

export function TonalSpotlight({
  panel,
  onClose,
  grayscale,
}: {
  onClose: () => void
  panel: Panel
  grayscale: boolean
}) {
  const { example, role, roles, current, show, mode, setTheme, surface } = panel
  const [a, b, c, d] = roles.map((r) => swatchBackground(r.swatch, grayscale))
  const backdrop = swatchBackground(surface, grayscale)
  const [first, second, , last] = roles
  const against =
    example === 'Button'
      ? role === 3
        ? first.swatch
        : last.swatch
      : example === 'Text'
        ? surface
        : role === 1
          ? first.swatch
          : second.swatch
  // WCAG ratios against black share a denominator, so it cancels for this pair.
  const relative = current.swatch.wcag_black / against.wcag_black
  const contrast = Math.max(relative, 1 / relative).toFixed(2)
  const hot = (i: number) => (role === i ? styles.hot : undefined)
  return (
    <section className={styles.panel} aria-label="Tonal spotlight">
      <div className={styles.lesson}>
        <div className={styles.controls}>
          <div className={styles.group} role="group" aria-label="Example">
            {(['Card', 'Button', 'Text'] as const).map((item) => (
              <button
                key={item}
                aria-pressed={example === item}
                onClick={() => show(item, item === 'Card' ? 1 : 0)}
              >
                {item}
              </button>
            ))}
          </div>
          <div className={styles.group} role="group" aria-label="Theme">
            {['light', 'dark'].map((theme) => (
              <button
                key={theme === 'light' ? 'Light' : 'Dark'}
                aria-pressed={mode === theme}
                onClick={() => setTheme(theme)}
              >
                {theme === 'light' ? 'Light' : 'Dark'}
              </button>
            ))}
          </div>
        </div>
        <div aria-live="polite">
          <h2>
            {tonalCategories[current.band].label} ·{' '}
            {current.label.toLowerCase()}
          </h2>
          <p>{tips[current.band]}</p>
          <small>
            Contrast with{' '}
            {example === 'Button'
              ? role === 3
                ? 'default fill'
                : 'label'
              : example === 'Card' && role === 1
                ? 'page'
                : 'card'}{' '}
            · {contrast}:1
          </small>
        </div>
      </div>
      <div
        className={styles.demo}
        style={{ backgroundColor: example === 'Card' ? a : backdrop }}
        data-page={example === 'Card' && role === 0}
      >
        {example === 'Card' ? (
          <div
            className={styles.card}
            data-active={role === 1}
            style={{ backgroundColor: b, color: c }}
          >
            <CalendarDays size={23} />
            <div>
              <strong className={hot(2)}>Weekly digest</strong>
              <span className={hot(3)} style={{ color: d }}>
                Every Friday at 9 am
              </span>
            </div>
          </div>
        ) : example === 'Button' ? (
          roles.slice(0, 3).map(({ label }, i) => (
            <button
              key={label}
              className={styles.state}
              onClick={() => show(example, i)}
            >
              <strong
                className={hot(i)}
                style={{ backgroundColor: [a, b, c][i], color: d }}
              >
                <span className={hot(3)}>Save</span>
              </strong>
              <span>{label}</span>
            </button>
          ))
        ) : (
          <div className={styles.text}>
            <strong className={hot(0)} style={{ color: a }}>
              Weekly digest
            </strong>
            <span className={hot(1)} style={{ color: b }}>
              Every Friday at 9 am
            </span>
            <hr className={hot(2)} style={{ backgroundColor: c }} />
            <b className={hot(3)} style={{ color: d }}>
              Edit schedule →
            </b>
          </div>
        )}
      </div>
      <div className={styles.roles} role="group" aria-label="Preview colors">
        {roles.map(({ label, swatch, name, band }, i) => (
          <button
            key={label}
            aria-pressed={i === role}
            onClick={() => show(example, i)}
          >
            <i
              style={{ backgroundColor: swatchBackground(swatch, grayscale) }}
            />
            {label}
            <code title={name + ' ' + swatch.weight}>
              {name} {swatch.weight}
            </code>
            <span>{tonalCategories[band].label}</span>
          </button>
        ))}
      </div>
      <div className={styles.actions}>
        <Button
          variant="ghost"
          size="icon-sm"
          aria-label="Close spotlight"
          title="Close spotlight"
          onClick={onClose}
        >
          <X />
        </Button>
        {panel.changed && (
          <Button
            variant="ghost"
            size="icon-sm"
            aria-label="Reset example"
            title="Reset example"
            onClick={panel.reset}
          >
            <RotateCcw />
          </Button>
        )}
      </div>
    </section>
  )
}
