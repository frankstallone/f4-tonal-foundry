import { notFound } from 'next/navigation'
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
  const scales = values.map(({ semantic, swatches }) => ({
    name: semantic,
    colors: Object.fromEntries(
      swatches.map(({ weight, value }) => [weight, value.destination]),
    ),
  }))
  return <Comparison scales={scales} />
}
