import { declaration, type CssExtension } from '@/src/lib/extend-css'
import styles from './migration.module.css'

export const cssExample = `:root {
  --neutral-800: #303030;
  --neutral-850: #262626;
  --neutral-900: #1c1c1c;
  --neutral-950: #111111;
  --neutral-999: #000000;

  --primary-800: #00325b;
  --primary-850: #00284a;
  --primary-900: #001d39;
  --primary-950: #001226;

  --positive-800: #003a00;
  --positive-850: #002d00;
  --positive-900: #002200;
  --positive-950: #001600;
}`

const columns = ['800', '850', '900', '925', '950', '975', '999']

export function CssComparison({
  extension,
  onlyAdditions,
}: {
  extension: CssExtension
  onlyAdditions: boolean
}) {
  return (
    <div className={styles.comparison}>
      {extension.scales.map(
        ({ name, colors, additions, issues, usesBlack }) => (
          <section className={styles.cssScale} aria-label={name} key={name}>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="font-semibold wrap-anywhere">{name}</h3>
              {additions.has('975') && (
                <span className="text-sm text-muted-foreground">
                  {usesBlack
                    ? '975 uses a black reference'
                    : '975 uses your 999'}
                </span>
              )}
            </div>
            {!onlyAdditions && (
              <div className={styles.ramp}>
                {columns.map((weight) => {
                  const added = additions.get(weight)
                  const value = added ?? colors.get(weight)
                  const label = `${name} ${weight} · ${added ? 'Added · ' : ''}${value ?? 'Unavailable'}`
                  return (
                    <div key={weight}>
                      <div
                        role="img"
                        title={label}
                        aria-label={label}
                        data-change={added ? 'Added' : undefined}
                        data-missing={!value}
                        className={styles.swatch}
                        style={{ backgroundColor: value }}
                      />
                      <div className={styles.weight}>{weight}</div>
                    </div>
                  )
                })}
              </div>
            )}
            {additions.size > 0 && (
              <div className={styles.declarations}>
                {Array.from(additions, ([weight, color]) => (
                  <code key={weight}>+ {declaration(name, weight, color)}</code>
                ))}
              </div>
            )}
            {issues.map((issue) => (
              <p key={issue} className={styles.changed}>
                {issue}
              </p>
            ))}
            {!additions.size && !issues.length && (
              <p className="text-sm text-muted-foreground">
                Both weights already exist.
              </p>
            )}
          </section>
        ),
      )}
    </div>
  )
}
