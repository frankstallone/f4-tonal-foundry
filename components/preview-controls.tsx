import { useId } from 'react'
import { optimizations } from '@/src/engine'
import { contrastOptions, isContrastMetric } from '@/src/lib/swatch-display'
import { Label } from '@/components/ui/label'
import { SidebarGroup, SidebarGroupContent } from '@/components/ui/sidebar'
import type { usePreviewSettings } from './use-preview-settings'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'

export function PreviewControls({
  compact = false,
  optimization,
  setOptimization,
  contrast,
  setContrast,
}: ReturnType<typeof usePreviewSettings> & { compact?: boolean }) {
  const optimizationLabelId = useId()
  const contrastLabelId = useId()
  const controls = (
    <>
      <div className={compact ? 'contents' : 'space-y-2'}>
        <Label
          className={compact ? 'sr-only' : undefined}
          id={optimizationLabelId}
        >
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
            className={
              compact
                ? 'max-w-40 border-transparent bg-transparent shadow-none dark:bg-transparent hover:bg-muted'
                : 'w-full'
            }
            aria-labelledby={optimizationLabelId}
          >
            <SelectValue placeholder="Select optimization" />
          </SelectTrigger>
          <SelectContent className={compact ? 'w-auto min-w-48' : undefined}>
            {optimizations.map((item) => (
              <SelectItem key={item.name} value={item.name}>
                {item.name}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
      <div className={compact ? 'contents' : 'space-y-2'}>
        <Label className={compact ? 'sr-only' : undefined} id={contrastLabelId}>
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
            className={
              compact
                ? 'max-w-40 border-transparent bg-transparent shadow-none dark:bg-transparent hover:bg-muted'
                : 'w-full'
            }
            aria-labelledby={contrastLabelId}
          >
            <SelectValue>
              {compact && contrast === 'CIE L* (d65)' ? 'CIE L*' : contrast}
            </SelectValue>
          </SelectTrigger>
          <SelectContent className={compact ? 'w-auto min-w-48' : undefined}>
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
  if (compact) return controls
  return (
    <SidebarGroup>
      <SidebarGroupContent className="mt-0">{controls}</SidebarGroupContent>
    </SidebarGroup>
  )
}
