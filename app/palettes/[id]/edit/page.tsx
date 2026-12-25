import { redirect } from 'next/navigation'
import { parsePaletteRouteId } from '@/src/lib/palettes'
import { PaletteEditor } from '@/app/palette-workspace'

export default async function EditPalettePage({
  params,
}: PageProps<'/palettes/[id]/edit'>) {
  const { id } = await params
  const paletteId = parsePaletteRouteId(id)
  if (paletteId === null) redirect('/dashboard')
  return <PaletteEditor paletteId={paletteId} />
}
