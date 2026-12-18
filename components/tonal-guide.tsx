import { ArrowUpRight } from 'lucide-react'
import { targets, weights } from '@/src/engine/constants'
import { tonalCategories } from '@/src/lib/tonal-categories'
import styles from './palette-workspace.module.css'

export function TonalGuide({ selected }: { selected?: number }) {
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
            Universal weight {weights[selected]} · L* {targets[selected]}
          </span>
        )}
      </a>
      <div className={styles.bands}>
        {targets.map((target, i) => (
          <small key={i} data-selected={i === selected}>
            {target}
          </small>
        ))}
        {tonalCategories.map(({ label, start, end }) => (
          <div
            key={start}
            style={{
              gridColumn: `${weights.indexOf(start) + 1} / ${weights.indexOf(end) + 2}`,
            }}
          >
            {label}
            <span>
              {start}–{end}
            </span>
          </div>
        ))}
      </div>
    </section>
  )
}
