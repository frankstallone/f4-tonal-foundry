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
  optimization,
  setOptimization,
  contrast,
  setContrast,
}: ReturnType<typeof usePreviewSettings>) {
  const optimizationLabelId = useId()
  const contrastLabelId = useId()
  return (
    <SidebarGroup>
      <SidebarGroupContent className="mt-0">
        <div className="space-y-2">
          <Label id={optimizationLabelId}>Optimization</Label>
          <Select
            value={optimization}
            onValueChange={(value) =>
              setOptimization(value ?? optimizations[0]?.name ?? 'Universal')
            }
          >
            <SelectTrigger
              size="sm"
              className="w-full"
              aria-labelledby={optimizationLabelId}
            >
              <SelectValue placeholder="Select optimization" />
            </SelectTrigger>
            <SelectContent>
              {optimizations.map((item) => (
                <SelectItem key={item.name} value={item.name}>
                  {item.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div className="space-y-2">
          <Label id={contrastLabelId}>Contrast</Label>
          <Select
            value={contrast}
            onValueChange={(value) =>
              setContrast(isContrastMetric(value) ? value : contrastOptions[0])
            }
          >
            <SelectTrigger
              size="sm"
              className="w-full"
              aria-labelledby={contrastLabelId}
            >
              <SelectValue placeholder="Select contrast" />
            </SelectTrigger>
            <SelectContent>
              {contrastOptions.map((item) => (
                <SelectItem key={item} value={item}>
                  {item}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </SidebarGroupContent>
    </SidebarGroup>
  )
}
