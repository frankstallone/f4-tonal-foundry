import { ArrowUpRight, ChevronDown } from 'lucide-react'
import { targets, weights } from '@/src/engine/constants'
import { tonalCategories } from '@/src/lib/tonal-categories'
import type { usePreviewSettings } from './use-preview-settings'
import styles from './palette-workspace.module.css'

export function TonalGuide({
  selected,
  preview,
  active,
  onSelect,
}: {
  selected?: number
  active?: number
  onSelect?: (band: number) => void
  preview: ReturnType<typeof usePreviewSettings>
}) {
  const universal = preview.optimization === 'Universal'
  return (
    <section className={styles.guide} aria-label="Tonal category chart">
      <a
        href="https://medium.com/user-experience-design-1/the-universal-color-palette-9826deb94f7"
        target="_blank"
        rel="noreferrer"
        title="The universal color palette by Kevin Muldoon"
      >
        L* targets <ArrowUpRight size={15} />
        {selected !== undefined && (
          <span className={styles.mobileTarget}>
            Equinox weight {weights[selected]} · L* {targets[selected]}
          </span>
        )}
      </a>
      <div className={styles.bands}>
        {targets.map((target, i) => (
          <small key={i} data-selected={i === selected}>
            {universal && !preview.optimizationWeights.get(Number(weights[i]))
              ? '–'
              : target}
          </small>
        ))}
        {tonalCategories.map((category, i) => {
          const { label } = category
          const start =
            universal && category.start === '925' ? '950' : category.start
          const end = universal && category.end === '075' ? '050' : category.end
          return (
            <div
              key={start}
              style={{
                gridColumn: `${weights.indexOf(start) + 1} / ${weights.indexOf(end) + 2}`,
              }}
            >
              {onSelect ? (
                <button
                  data-band={label}
                  aria-pressed={i === active}
                  onClick={() => onSelect(i)}
                  title={i === active ? 'Close spotlight' : 'Explore ' + label}
                >
                  {label}
                  <ChevronDown size={14} aria-hidden />
                </button>
              ) : (
                label
              )}
              <span>
                {start}–{end}
              </span>
            </div>
          )
        })}
      </div>
    </section>
  )
}
