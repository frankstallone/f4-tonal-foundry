import { GripVertical } from 'lucide-react'
import { SwatchGrid, WeightRuler } from '@/components/swatch-grid'
import { TonalGuide } from '@/components/tonal-guide'
import { usePreviewSettings } from '@/components/use-preview-settings'
import { Button } from '@/components/ui/button'
import type { Palette } from '@/src/engine'
import { middleIndex, previewRamp } from '@/src/lib/inspector'
import type { PaletteRecord } from '@/src/lib/palettes'
import { resolveSwatchDisplay } from '@/src/lib/swatch-display'
import workspace from '@/components/palette-workspace.module.css'
import styles from './dashboard.module.css'

// Reuse the swatches already on screen. Only a new palette or a key that
// needs repair has no dashboard preview. Never mount editor actions here.
export function EditorPreview({
  record,
  palette,
  onCancel,
}: {
  record: PaletteRecord
  palette?: Palette
  onCancel: () => void
}) {
  const preview = usePreviewSettings()
  const scales =
    palette?.values ??
    record.seed.map(({ index, semantic, keys }) => ({
      id: index,
      semantic,
      swatches: previewRamp(keys ?? [], record.outputSpace ?? 'auto').swatches,
    }))
  const first = scales[0]
  const selected = record.seed[0]?.keys?.length
    ? first?.swatches.find((s) => s.isAnchor)
    : first?.swatches[middleIndex]
  const sample = (
    <span
      className={workspace.sample}
      style={{ backgroundColor: selected?.value.destination }}
    />
  )
  const cancel = (
    <Button variant="ghost" onClick={onCancel} aria-label="Cancel opening">
      Cancel
    </Button>
  )
  return (
    <main
      id="main"
      tabIndex={-1}
      ref={(main) => {
        // Review key colors and Add a scale live inside the replaced panel.
        // Keep Escape and Tab working if their button was just unmounted.
        if (document.activeElement === document.body)
          main?.focus({ preventScroll: true })
      }}
      className={workspace.workspace}
      data-editor-preview=""
    >
      <h1 className="sr-only">Opening {record.name} in the editor</h1>
      <div className={workspace.scroll} inert>
        {first ? (
          <>
            <div className={workspace.matrix}>
              <WeightRuler preview={preview} selected={selected} />
              {scales.map(({ id, semantic, swatches }, i) => (
                <div key={id} className={workspace.row} data-active={i === 0}>
                  <div className={workspace.scaleName}>
                    <button disabled>
                      <GripVertical />
                      <span className={workspace.mobileName}>{semantic}</span>
                    </button>
                    <span
                      className={
                        styles.desktopName + ' truncate pl-1 capitalize'
                      }
                    >
                      {semantic}
                    </span>
                  </div>
                  <SwatchGrid
                    swatches={swatches}
                    name={semantic}
                    preview={preview}
                    selected={i === 0 ? selected : undefined}
                  />
                </div>
              ))}
            </div>
            <TonalGuide preview={preview} selected={selected?.index} />
          </>
        ) : (
          <p className="p-6 text-muted-foreground">No scales yet</p>
        )}
      </div>
      <aside className={workspace.inspector}>
        <div className={workspace.inspectorTitle}>
          {sample}
          <h2 className="truncate capitalize">
            {first?.semantic ?? record.name} {selected?.weight}
          </h2>
        </div>
        {selected && (
          <div
            className={workspace.specimen}
            style={{
              backgroundColor: selected.value.destination,
              color: resolveSwatchDisplay(selected, 'WCAG21').foreground,
            }}
          >
            {selected.hex.toUpperCase()}
          </div>
        )}
        <div className={workspace.keyTitle}>
          <span>Opening editor…</span>
          {cancel}
        </div>
      </aside>
      <div className={workspace.summary}>
        {sample}
        <span className="mr-auto min-w-0 text-left">
          <strong className="block truncate capitalize">
            {first?.semantic ?? record.name} {selected?.weight}
          </strong>
          <span className="text-sm text-muted-foreground">Opening editor…</span>
        </span>
        {cancel}
      </div>
    </main>
  )
}
