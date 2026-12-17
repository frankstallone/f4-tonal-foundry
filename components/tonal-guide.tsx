import { ArrowUpRight } from 'lucide-react'
import { targets, weights } from '@/src/engine/constants'
import styles from './palette-workspace.module.css'

const tonalGroups = [
  { label: 'Highlights', start: 0, end: 3 },
  { label: '1/4 tones', start: 4, end: 9 },
  { label: 'Mid tones', start: 10, end: 14 },
  { label: '3/4 tones', start: 15, end: 19 },
  { label: 'Shadows', start: 20, end: weights.length - 1 },
]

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
        {tonalGroups.map(({ label, start, end }) => (
          <div
            key={start}
            style={{ gridColumn: start + 1 + ' / ' + (end + 2) }}
          >
            {label}
            <span>
              {weights[start]}–{weights[end]}
            </span>
          </div>
        ))}
      </div>
    </section>
  )
}
