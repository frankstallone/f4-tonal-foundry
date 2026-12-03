import { Anchor, AlertTriangle, Key, Lock } from 'lucide-react'
import type { Swatch } from '@/src/engine'
import {
  resolveSwatchDisplay,
  type ContrastMetric,
} from '@/src/lib/swatch-display'
import { cn } from '@/lib/utils'

type SwatchGridProps = {
  swatches: Swatch[]
  contrast: ContrastMetric
  optimizationWeights: Map<number, string | undefined>
}

export function SwatchGrid({
  swatches,
  contrast,
  optimizationWeights,
}: SwatchGridProps) {
  return (
    <div className="mt-4 grid grid-cols-swatch gap-y-2">
      {swatches.map((swatch) => {
        const weightLabel = optimizationWeights.get(Number(swatch.weight))
        const isDisabled = !weightLabel
        const presentation = resolveSwatchDisplay(swatch, contrast)
        return (
          <div
            key={swatch.weight}
            className="flex flex-col items-center gap-2 text-xs font-medium tabular-nums"
          >
            <span className="text-muted-foreground">{weightLabel ?? '—'}</span>
            <div
              className={cn(
                'flex h-16 w-full flex-col justify-between px-2 py-1 text-2xs',
                isDisabled &&
                  'border border-dashed bg-muted text-muted-foreground opacity-80',
              )}
              style={{
                background: isDisabled ? undefined : swatch.value.destination,
                color: isDisabled ? undefined : presentation.foreground,
              }}
            >
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-1">
                  {swatch.isAnchor && (
                    <Anchor
                      role="img"
                      aria-label="Anchor color"
                      size={12}
                      strokeWidth={1.8}
                    />
                  )}
                  {swatch.isKey && (
                    <Key
                      role="img"
                      aria-label="Key color"
                      size={12}
                      strokeWidth={1.8}
                    />
                  )}
                  {swatch.isLock && (
                    <Lock
                      role="img"
                      aria-label="Locked endpoint"
                      size={12}
                      strokeWidth={1.8}
                    />
                  )}
                  {swatch.isOutOfGamut && (
                    <AlertTriangle
                      role="img"
                      aria-label="Out of sRGB gamut"
                      size={12}
                      strokeWidth={1.8}
                    />
                  )}
                </div>
                <span>{swatch.weight}</span>
              </div>
              <div className="flex items-center justify-between">
                <span>{presentation.label}</span>
              </div>
            </div>
          </div>
        )
      })}
    </div>
  )
}
