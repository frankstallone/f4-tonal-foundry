import { useState, type ReactNode } from 'react'
import { Check, Info, X } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Switch } from '@/components/ui/switch'
import type { Migration } from '@/src/lib/migrate'
import styles from './surfaces.module.css'
import shared from './migration.module.css'

const layers = ['Page', 'Card', 'Sheet', 'Dialog']
const mappings = [
  { name: 'Current', weights: ['950', '900', '850', '800'] },
  { name: 'Suggested', weights: ['975', '950', '925', '900'] },
]

export function Surfaces({
  migration,
  back,
}: {
  migration: Migration
  back: ReactNode
}) {
  const [index, setIndex] = useState(() =>
    Math.max(
      0,
      migration.scales.findIndex((s) => s.name.toLowerCase() === 'neutral'),
    ),
  )
  const [borders, setBorders] = useState(false)
  const selected = migration.scales[index]
  const rows = mappings.map(({ name, weights }, i) => {
    const scale =
      i === 0 ? migration.current[index] : migration.updated.scales[index]
    return {
      name,
      swatches: weights.map((weight) =>
        scale.swatches.find((s) => s.weight === weight)!,
      ),
    }
  })
  return (
    <>
      <aside className={styles.sidebar}>
        <h2 className="px-3 text-sm font-semibold text-muted-foreground">
          Scales
        </h2>
        <div className={styles.options}>
          {migration.scales.map(({ name, anchor }, i) => (
            <Button
              key={name}
              variant="ghost"
              aria-pressed={i === index}
              onClick={() => setIndex(i)}
            >
              <span
                className={shared.chip}
                style={{ backgroundColor: anchor }}
              />
              <span className="truncate" title={name}>
                {name}
              </span>
              {i === index && <Check className="ml-auto text-primary" />}
            </Button>
          ))}
        </div>
      </aside>
      <section
        className={styles.preview}
        aria-label={selected.name + ' dark surfaces'}
      >
        <div className={shared.reviewBar}>
          <h2>Dark surfaces</h2>
          {back}
          <label className="flex items-center gap-3">
            <Switch checked={borders} onCheckedChange={setBorders} />
            Borders
          </label>
        </div>
        <div className={styles.scenes} data-borders={borders}>
          {rows.map(({ name, swatches }) => (
            <figure key={name}>
              <figcaption>{name}</figcaption>
              <Scene colors={swatches.map((s) => s.oklch)} />
            </figure>
          ))}
        </div>
        <div className={styles.table}>
          <table aria-label="Example surface mapping">
            <thead>
              <tr>
                <th>Surface</th>
                {rows.map((row) => (
                  <th key={row.name}>{row.name}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {layers.map((layer, i) => (
                <tr key={layer}>
                  <th scope="row">{layer}</th>
                  {rows.map(({ name, swatches }) => {
                    const { weight, oklch, hex } = swatches[i]
                    return (
                      <td key={name}>
                        <span
                          className="inline-flex items-center gap-2 align-middle"
                          title={hex + ' · ' + oklch}
                        >
                          <span
                            className={shared.chip}
                            style={{ backgroundColor: oklch }}
                          />
                          {weight}
                          {name === 'Suggested' &&
                            selected.added.includes(weight) && (
                              <span
                                role="img"
                                aria-label="New swatch"
                                className="size-1.5 rounded-full bg-primary"
                              />
                            )}
                        </span>
                      </td>
                    )
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="flex items-center gap-2 text-sm text-muted-foreground">
          <Info size={15} />
          Suggestions only. Your tokens stay unchanged.
        </p>
      </section>
    </>
  )
}

function Scene({ colors: [page, card, sheet, dialog] }: { colors: string[] }) {
  return (
    <div
      className={styles.scene}
      aria-hidden="true"
      style={{ backgroundColor: page }}
    >
      <div className={styles.bar}>
        <i />
        <i />
        <i />
        <span />
        <span />
      </div>
      <div className={styles.card} style={{ backgroundColor: card }}>
        <strong>Project details</strong>
        <div className={styles.status}>In progress</div>
        <div className={styles.details}>
          {['Owner', 'Team', 'Due date', 'Files'].map((text) => (
            <div key={text}>
              {text}
              <i />
            </div>
          ))}
        </div>
      </div>
      <div className={styles.sheet} style={{ backgroundColor: sheet }}>
        <div>
          Edit project <X />
        </div>
        {['Name', 'Summary', 'Team', 'Access'].map((text) => (
          <div key={text}>
            {text}
            <i />
          </div>
        ))}
      </div>
      <div className={styles.dialog} style={{ backgroundColor: dialog }}>
        <strong>Delete project?</strong>
        <p>This will permanently remove the project and all its files.</p>
        <div>
          <span>Cancel</span>
          <span>Delete</span>
        </div>
      </div>
    </div>
  )
}
