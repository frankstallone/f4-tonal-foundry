import type { Migration } from '@/src/lib/migrate'
import { weights } from '@/src/engine/constants'
import styles from './migration.module.css'

export function Comparison({
  migration,
  onlyAdditions,
}: {
  migration: Migration
  onlyAdditions: boolean
}) {
  const { scales, current, updated } = migration
  const columns = weights.filter((weight) =>
    scales.some(
      (scale) =>
        scale.added.includes(weight) ||
        (!onlyAdditions && (weight >= '800' || scale.changed.includes(weight))),
    ),
  )
  if (!columns.length)
    return (
      <p className="m-auto text-muted-foreground">No new swatches to show.</p>
    )
  return (
    <div className={styles.comparison} key={onlyAdditions ? 'new' : 'all'}>
      {scales.map(({ name, space, anchor, added, changed }, i) => (
        <section
          key={name}
          aria-label={name}
          className={styles.scale}
          style={{
            gridTemplateColumns: `var(--label) repeat(${columns.length}, minmax(var(--min), ${onlyAdditions ? '104px' : '1fr'}))`,
          }}
        >
          <div className={styles.identity}>
            <span className={styles.chip} style={{ backgroundColor: anchor }} />
            <div className="min-w-0">
              <h3 className="truncate font-semibold" title={name}>
                {name}
              </h3>
              <div className="text-sm text-muted-foreground">{space}</div>
            </div>
          </div>
          {columns.map((weight) => (
            <div className={styles.weight} key={weight}>
              {weight}
            </div>
          ))}
          <div className={styles.rowLabel}>Current</div>
          {columns.map((weight) => {
            const swatch = current[i].swatches.find((s) => s.weight === weight)
            const label = `${name} ${weight} · Current · ${swatch ? swatch.hex + ' · ' + swatch.oklch : 'Missing'}`
            return (
              <div
                key={weight}
                role="img"
                title={label}
                aria-label={label}
                className={styles.swatch}
                data-missing={!swatch}
                style={{ backgroundColor: swatch?.oklch }}
              />
            )
          })}
          <div className={styles.rowLabel}>Updated</div>
          {columns.map((weight) => {
            const swatch = updated.scales[i].swatches.find(
              (s) => s.weight === weight,
            )!
            const change = added.includes(weight)
              ? 'Added'
              : changed.includes(weight)
                ? 'Changed'
                : 'Unchanged'
            const label = `${name} ${weight} · Updated · ${change} · ${swatch.hex} · ${swatch.oklch}`
            return (
              <div
                key={weight}
                role="img"
                title={label}
                aria-label={label}
                className={styles.swatch}
                data-change={change}
                style={{ backgroundColor: swatch.oklch }}
              />
            )
          })}
          {changed.length > 0 && !onlyAdditions && (
            <p className={styles.changed} style={{ gridColumn: '1 / -1' }}>
              Changed weights · {changed.join(', ')}
            </p>
          )}
        </section>
      ))}
    </div>
  )
}
