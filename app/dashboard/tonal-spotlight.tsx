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
    ['Link', '600', '400', 'primary'],
  ],
}

type Mode = 'light' | 'dark'
type Application = [example: Example, role: number]
type Category = (typeof tonalCategories)[number]['label']

const lessons: Record<
  Category,
  { description: string; light: Application; dark: Application }
> = {
  Highlights: {
    description:
      'Light surfaces, elevated backgrounds, and foreground elements on dark surfaces.',
    light: ['Card', 1],
    dark: ['Card', 2],
  },
  '1/4 tones': {
    description:
      'Subtle borders, dividers, tinted backgrounds, and secondary text in dark mode.',
    light: ['Text', 2],
    dark: ['Text', 1],
  },
  'Mid tones': {
    description:
      'Interactive elements, primary actions, focus indicators, and accents.',
    light: ['Button', 0],
    dark: ['Text', 3],
  },
  '3/4 tones': {
    description:
      'Primary text, icons, pressed states, and elevated surfaces in dark mode.',
    light: ['Card', 2],
    dark: ['Card', 1],
  },
  Shadows: {
    description:
      'Dark backgrounds, overlays, and the strongest foreground contrast on light surfaces.',
    light: ['Text', 0],
    dark: ['Card', 0],
  },
}

function category(weight: string) {
  return tonalCategories.findIndex(
    ({ start, end }) => weight >= start && weight <= end,
  )
}

export function useSpotlight(scales: Scale[], universal: boolean) {
  const { resolvedTheme, setTheme } = useTheme()
  const mode = resolvedTheme === 'dark' ? 'dark' : 'light'
  const [selection, setSelection] = useState<{
    band: number
    manual?: { mode: Mode; example: Example; role: number }
  } | null>(null)
  const [changes, setChanges] = useState<Record<string, Pick>>({})
  function openBand(band: number) {
    setSelection({ band })
  }
  function close() {
    setSelection(null)
    setChanges({})
  }
  if (!selection || !scales.length) return { openBand, panel: null }

  const { band, manual } = selection
  const lesson = lessons[tonalCategories[band].label]
  // A manual choice belongs to its theme. The other theme shows the same category in use.
  const [example, role] =
    manual?.mode === mode
      ? ([manual.example, manual.role] as const)
      : lesson[mode]
  const key = (example: Example, i: number) => [mode, example, i].join('/')
  function defaultWeight(example: Example, i: number) {
    const [, light, dark] = examples[example][i]
    return mode === 'dark' ? dark : universal && light === '075' ? '050' : light
  }
  function show(
    next: Example,
    i: number,
    pick: Pick | null = changes[key(next, i)],
  ) {
    const weight = pick ? weights[pick.index] : defaultWeight(next, i)
    setSelection({
      band: category(weight),
      manual: { mode, example: next, role: i },
    })
  }

  const rowFor = (name: string) =>
    Math.max(
      0,
      scales.findIndex((s) => s.semantic.toLowerCase() === name),
    )
  const neutral = scales[rowFor('neutral')]
  const roles = examples[example].map(([label, , , scale = 'neutral'], i) => {
    const change = changes[key(example, i)]
    // Don't let an earlier experiment outside the selected band move the spotlight.
    const useChange =
      change && (i !== role || category(weights[change.index]) === band)
    const { row, index } = useChange
      ? change
      : {
          row: rowFor(scale),
          index: weights.indexOf(defaultWeight(example, i)),
        }
    const swatch = scales[row].swatches[index]
    return {
      label,
      changed: !!useChange,
      row,
      index,
      swatch,
      name: scales[row].semantic,
      band: category(swatch.weight),
    }
  })
  const current = roles[role]
  return {
    openBand,
    panel: {
      example,
      description: lesson.description,
      role,
      roles,
      current,
      show,
      close,
      mode,
      setTheme,
      surface:
        neutral.swatches[weights.indexOf(mode === 'dark' ? '900' : '025')],
      changed: roles.some((r) => r.changed),
      reset: () => {
        const remaining = { ...changes }
        roles.forEach((_, i) => delete remaining[key(example, i)])
        setChanges(remaining)
        show(example, role, null)
      },
      pick: (pick: Pick) => {
        setChanges({ ...changes, [key(example, role)]: pick })
        show(example, role, pick)
      },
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
            {current.label === 'Default'
              ? 'button fill'
              : current.label.toLowerCase()}
          </h2>
          <p>{panel.description}</p>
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
