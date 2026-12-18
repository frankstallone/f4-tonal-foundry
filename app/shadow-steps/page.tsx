import { notFound } from 'next/navigation'
import Color from 'colorjs.io'
import { buildPalette } from '@/src/engine'
import { seedPalette } from '@/src/lib/palettes'
import { Comparison } from './comparison'

export default function ShadowStepsPage() {
  if (
    process.env.NODE_ENV !== 'development' &&
    process.env.VERCEL_ENV !== 'preview'
  ) {
    notFound()
  }

  const { values } = buildPalette(seedPalette.seed)
  const scales = values.map(({ semantic, swatches }) => {
    const colors = swatches.map(({ value }) => new Color(value.destination))
    const surfaces = swatches
      .filter((s) => s.weight >= '650')
      .map(({ weight, index, value }) => {
        // Scope controls to their parent. Test the actual fill before choosing its edge.
        const fill = colors[index - 1]
        let border = index - 2
        while (border > 0 && fill.contrast(colors[border], 'WCAG21') < 3)
          border--
        return [
          weight,
          {
            color: value.destination,
            control: swatches[index - 1].value.destination,
            border: swatches[border].value.destination,
            outline: swatches[index - 3].value.destination,
          },
        ] as const
      })
    return {
      name: semantic,
      chip: swatches.find((s) => s.weight === '500')!.value.destination,
      surfaces: Object.fromEntries(surfaces),
    }
  })
  return <Comparison scales={scales} />
}
