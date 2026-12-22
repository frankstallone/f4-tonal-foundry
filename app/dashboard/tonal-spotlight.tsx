import { useState, type PointerEvent } from 'react'
import { useTheme } from 'next-themes'
import { ArrowUpRight, Files, Moon, RotateCcw, Sun, X } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { weights, type Scale, type WeightValue } from '@/src/engine'
import { swatchBackground } from '@/src/lib/swatch-display'
import { tonalCategories } from '@/src/lib/tonal-categories'
import styles from './tonal-spotlight.module.css'

type Pick = { row: number; index: number }
type Mode = 'light' | 'dark'
type Category = (typeof tonalCategories)[number]['label']

const lessons: Record<Category, Record<Mode, string>> = {
  Highlights: {
    light:
      'Light surfaces separate the card from the page. White text stands out on the button.',
    dark: 'Bright text and icons draw attention to the title and the primary action.',
  },
  '1/4 tones': {
    light:
      'A faint divider groups the actions below the request without competing with the text.',
    dark: 'Light gray keeps supporting details readable while giving the title more emphasis.',
  },
  'Mid tones': {
    light:
      'A solid button draws the eye first. A darker link gives the secondary action less weight.',
    dark: 'The button keeps its fill. A lighter link stays readable against the dark card.',
  },
  '3/4 tones': {
    light:
      'A dark heading leads the eye. A softer tone puts the supporting text second.',
    dark: 'A lighter surface raises the card above the page. A subtle divider groups the actions.',
  },
  Shadows: {
    light:
      'Near-black strokes keep small icons and fine details sharp on light surfaces.',
    dark: 'A deep page background makes the lighter card appear closer.',
  },
}

const assignments = [
  ['Card', '025', '900', 'Page'],
  ['Page', '075', '950', 'Card'],
  ['Heading', '900', '050', 'Card'],
  ['Details', '650', '300', 'Card'],
  ['Icon', '950', '050', 'Card'],
  ['Divider', '150', '850', 'Card'],
  ['Button', '550', '550', 'Label'],
  ['Link', '600', '400', 'Card'],
  ['Label', '000', '000', 'Button'],
] as const satisfies readonly [string, WeightValue, WeightValue, string][]

type Role = (typeof assignments)[number][0]

function category(weight: string) {
  return tonalCategories.findIndex(
    ({ start, end }) => weight >= start && weight <= end,
  )
}

export function useSpotlight(scales: Scale[], universal: boolean) {
  const { resolvedTheme, setTheme } = useTheme()
  const mode: Mode = resolvedTheme === 'dark' ? 'dark' : 'light'
  const [selection, setSelection] = useState<{
    band: number
    role?: Role
  } | null>(null)
  const [changes, setChanges] = useState<
    Record<Mode, Partial<Record<Role, Pick>>>
  >({ light: {}, dark: {} })
  function openBand(band: number) {
    setSelection({ band })
  }
  function close() {
    setSelection(null)
    setChanges({ light: {}, dark: {} })
  }
  if (!selection || !scales.length) return { openBand, panel: null }

  const { band } = selection
  const defaults = assignments.map(([label, light, dark, against]) => {
    const scale = label === 'Button' || label === 'Link' ? 'primary' : 'neutral'
    const weight =
      mode === 'dark' ? dark : universal && light === '075' ? '050' : light
    const row = Math.max(
      0,
      scales.findIndex((s) => s.semantic.toLowerCase() === scale),
    )
    return {
      label,
      against,
      row,
      index: weights.indexOf(weight),
      band: category(weight),
    }
  })
  const edits = changes[mode]
  const hasMatch = defaults.some(
    ({ label, index }) =>
      category(weights[edits[label]?.index ?? index]) === band,
  )
  const preview = defaults.map((base) => {
    // A category can lose its last match after a manual edit. Restore only its examples.
    const { row, index } =
      !hasMatch && base.band === band ? base : (edits[base.label] ?? base)
    const swatch = scales[row].swatches[index]
    return {
      label: base.label,
      against: base.against,
      row,
      index,
      swatch,
      name: scales[row].semantic,
      band: category(swatch.weight),
      defaultBand: base.band,
    }
  })
  const matches = preview.filter((role) => role.band === band)
  const current =
    matches.find((role) => role.label === selection.role) ?? matches[0]

  return {
    openBand,
    panel: {
      role: (label: Role) => preview.find((r) => r.label === label)!,
      matches,
      current,
      close,
      mode,
      setTheme,
      select: (role: Role, band: number) => setSelection({ role, band }),
      changed: Object.keys(edits).length > 0,
      reset: () => {
        setChanges({ ...changes, [mode]: {} })
        setSelection({
          role: current.label,
          band: current.defaultBand,
        })
      },
      pick: (pick: Pick) => {
        setChanges({
          ...changes,
          [mode]: { ...edits, [current.label]: pick },
        })
        setSelection({
          role: current.label,
          band: category(weights[pick.index]),
        })
      },
    } as const,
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
  const { current, mode, setTheme, select, matches, role } = panel
  const category = tonalCategories[current.band]
  const [hovered, setHovered] = useState<Role | null>(null)

  function pair(label: Role) {
    return {
      'data-hovered': hovered === label,
      onPointerEnter: (event: PointerEvent) => {
        if (event.pointerType === 'touch') return
        // The label sits over the fill. Treat the whole button as the target
        // when the fill is highlighted and the label is not.
        const target =
          label === 'Label' && role(label).band !== current.band
            ? 'Button'
            : label
        setHovered(role(target).band === current.band ? target : null)
      },
      onPointerLeave: () => setHovered(null),
    }
  }

  function part(label: Role, property: 'backgroundColor' | 'color' = 'color') {
    const item = role(label)
    return {
      ...pair(label),
      'data-role': label,
      'data-highlighted': item.band === current.band,
      'aria-label':
        property === 'backgroundColor' || label === 'Icon'
          ? 'Inspect ' + label.toLowerCase()
          : undefined,
      'aria-pressed': item === current,
      onClick: () => select(label, item.band),
      style: { [property]: swatchBackground(item.swatch, grayscale) },
    }
  }
  return (
    <section className={styles.panel} aria-label="Tonal spotlight">
      <div className={styles.lesson}>
        <div className={styles.group} role="group" aria-label="Theme">
          {(['light', 'dark'] as const).map((theme) => {
            const Icon = theme === 'light' ? Sun : Moon
            return (
              <button
                key={theme}
                aria-pressed={mode === theme}
                onClick={() => setTheme(theme)}
              >
                <Icon size={14} />
                {theme === 'light' ? 'Light' : 'Dark'}
              </button>
            )
          })}
        </div>
        <h2>{category.label}</h2>
        <p aria-live="polite">{lessons[category.label][mode]}</p>
      </div>
      <div
        className={styles.demo}
        role="group"
        aria-label="Design review request"
      >
        <button
          className={styles.surface}
          {...part('Page', 'backgroundColor')}
        />
        <div className={styles.card}>
          <button
            className={styles.surface}
            {...part('Card', 'backgroundColor')}
          />
          <div className={styles.request}>
            <button className={styles.icon} {...part('Icon')}>
              <Files size={24} strokeWidth={1.6} />
            </button>
            <button
              className={styles.heading}
              {...part('Heading')}
              title="Inspect heading"
            >
              Homepage redesign
            </button>
            <button
              className={styles.details}
              {...part('Details')}
              title="Inspect details"
            >
              Maya Chen requested your review
            </button>
          </div>
          <button
            className={styles.divider}
            {...part('Divider', 'backgroundColor')}
          />
          <div className={styles.footer}>
            <button
              className={styles.link}
              {...part('Link')}
              title="Inspect link"
            >
              View project <ArrowUpRight size={14} />
            </button>
            <div className={styles.primary}>
              <button
                className={styles.surface}
                {...part('Button', 'backgroundColor')}
              />
              <button {...part('Label')} title="Inspect label">
                Review files
              </button>
            </div>
          </div>
        </div>
      </div>
      <div
        className={styles.roles}
        role="group"
        aria-label="Highlighted colors"
      >
        {matches.map(({ label, swatch, name, against }) => {
          // WCAG ratios against black share a denominator, so it cancels for this pair.
          const relative = swatch.wcag_black / role(against).swatch.wcag_black
          const contrast = Math.max(relative, 1 / relative).toFixed(2)
          return (
            <button
              key={label}
              {...pair(label)}
              aria-pressed={label === current.label}
              onClick={() => select(label, current.band)}
            >
              <i
                style={{ backgroundColor: swatchBackground(swatch, grayscale) }}
              />
              <span>{label}</span>
              <code title={name + ' ' + swatch.weight}>
                {name} {swatch.weight}
              </code>
              <small>
                Contrast with {against.toLowerCase()} · {contrast}:1
              </small>
            </button>
          )
        })}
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
