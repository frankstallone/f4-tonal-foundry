import { useMemo, useState } from 'react'
import { equinox, optimizations } from '@/src/engine'
import { contrastOptions, type ContrastMetric } from '@/src/lib/swatch-display'

export function usePreviewSettings() {
  const [optimization, setOptimization] = useState(equinox.name)
  const [contrast, setContrast] = useState<ContrastMetric>(contrastOptions[0])
  const optimizationWeights = useMemo(() => {
    const selected =
      optimizations.find((item) => item.name === optimization) ?? equinox
    const map = new Map<number, string | undefined>()
    selected.values.forEach((value) => {
      map.set(value.universalWeight, value.weight)
    })
    return map
  }, [optimization])

  return {
    optimization,
    isEquinox: optimization === equinox.name,
    setOptimization,
    contrast,
    setContrast,
    optimizationWeights,
  }
}
