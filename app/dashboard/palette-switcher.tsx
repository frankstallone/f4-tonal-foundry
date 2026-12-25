import { Link2 } from 'lucide-react'
import {
  Combobox,
  ComboboxTrigger,
  ComboboxContent,
  ComboboxInput,
  ComboboxLabel,
  ComboboxList,
  ComboboxGroup,
  ComboboxCollection,
  ComboboxItem,
  ComboboxEmpty,
} from '@/components/ui/combobox'
import type { PaletteRecord, PaletteId } from '@/src/lib/palettes'
import styles from './dashboard.module.css'

type Group = { label: string; items: PaletteRecord[] }

export function PaletteSwitcher({
  current,
  palettes,
  shared,
  inert,
  onSelect,
}: {
  current: PaletteRecord
  palettes: PaletteRecord[]
  shared?: PaletteRecord
  inert: boolean
  onSelect: (id: PaletteId) => void
}) {
  const groups: Group[] = shared
    ? [
        { label: 'Shared link', items: [shared] },
        {
          label: 'On this device',
          items: palettes.filter((p) => p !== shared),
        },
      ]
    : [{ label: 'On this device', items: palettes }]
  return (
    <div className={styles.switcher} inert={inert}>
      <Combobox<PaletteRecord>
        items={groups}
        value={current}
        itemToStringLabel={(record) => record.name}
        itemToStringValue={(record) => String(record.id)}
        onValueChange={(record) => {
          if (record) onSelect(record.id)
        }}
      >
        <ComboboxTrigger
          className={styles.trigger}
          aria-label="Switch palette"
          title={'Switch palette · ' + current.name}
        >
          <span data-current-palette>{current.name}</span>
        </ComboboxTrigger>
        <ComboboxContent
          className={styles.menu}
          sideOffset={10}
          collisionPadding={10}
        >
          <ComboboxInput
            aria-label="Find a palette"
            placeholder="Find a palette"
            showTrigger={false}
          />
          <ComboboxEmpty>No matching palettes</ComboboxEmpty>
          <ComboboxList>
            {(group: Group) => (
              <ComboboxGroup key={group.label} items={group.items}>
                <ComboboxLabel>{group.label}</ComboboxLabel>
                <ComboboxCollection>
                  {(record: PaletteRecord) => (
                    <ComboboxItem
                      key={record.id}
                      value={record}
                      title={record.name}
                    >
                      <span className="min-w-0 flex-1 wrap-anywhere">
                        {record.name}
                      </span>
                      <span aria-hidden="true" className={styles.signature}>
                        {record.seed.slice(0, 8).map((scale, i) => (
                          <i
                            key={i}
                            style={{
                              backgroundColor:
                                scale.keys?.[0] ?? 'var(--prism-neutral-500)',
                            }}
                          />
                        ))}
                      </span>
                    </ComboboxItem>
                  )}
                </ComboboxCollection>
              </ComboboxGroup>
            )}
          </ComboboxList>
        </ComboboxContent>
      </Combobox>
      {shared === current && (
        <span className={styles.shared} title="Shared preview">
          <Link2 size={16} />
          Shared
        </span>
      )}
    </div>
  )
}
