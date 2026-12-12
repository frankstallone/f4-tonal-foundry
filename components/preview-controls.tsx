import { useId } from 'react'
import { optimizations } from '@/src/engine'
import { contrastOptions, isContrastMetric } from '@/src/lib/swatch-display'
import { Label } from '@/components/ui/label'
import type { usePreviewSettings } from './use-preview-settings'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'

export function PreviewControls({
  optimization,
  setOptimization,
  contrast,
  setContrast,
}: ReturnType<typeof usePreviewSettings>) {
  const optimizationLabelId = useId()
  const contrastLabelId = useId()
  return (
    <>
      <div className="contents">
        <Label className="sr-only" id={optimizationLabelId}>
          Optimization
        </Label>
        <Select
          value={optimization}
          onValueChange={(value) =>
            setOptimization(value ?? optimizations[0]?.name ?? 'Universal')
          }
        >
          <SelectTrigger
            size="sm"
            className="max-w-40 border-transparent bg-transparent shadow-none dark:bg-transparent hover:bg-muted"
            aria-labelledby={optimizationLabelId}
          >
            <SelectValue placeholder="Select optimization" />
          </SelectTrigger>
          <SelectContent className="w-auto min-w-48">
            {optimizations.map((item) => (
              <SelectItem key={item.name} value={item.name}>
                {item.name}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
      <div className="contents">
        <Label className="sr-only" id={contrastLabelId}>
          Contrast
        </Label>
        <Select
          value={contrast}
          onValueChange={(value) =>
            setContrast(isContrastMetric(value) ? value : contrastOptions[0])
          }
        >
          <SelectTrigger
            size="sm"
            className="max-w-40 border-transparent bg-transparent shadow-none dark:bg-transparent hover:bg-muted"
            aria-labelledby={contrastLabelId}
          >
            <SelectValue>
              {contrast === 'CIE L* (d65)' ? 'CIE L*' : contrast}
            </SelectValue>
          </SelectTrigger>
          <SelectContent className="w-auto min-w-48">
            {contrastOptions.map((item) => (
              <SelectItem key={item} value={item}>
                {item}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
    </>
  )
}
