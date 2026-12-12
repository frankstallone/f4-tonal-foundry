import { ChevronDown, Download } from 'lucide-react'
import { toast } from 'sonner'
import { measure, type AnalyticsPage } from '@/src/lib/analytics'
import { buildPalette, type Palette } from '@/src/engine'
import type { PaletteRecord } from '@/src/lib/palettes'
import { resolveOutputSpace } from '@/src/lib/inspector'
import { Button } from '@/components/ui/button'
import {
  DropdownMenu,
  DropdownMenuTrigger,
  DropdownMenuContent,
  DropdownMenuItem,
} from '@/components/ui/dropdown-menu'
import styles from './palette-workspace.module.css'
import {
  buildDtcgTokens,
  buildExportPayload,
  buildTailwindThemeExport,
  encodeSharePayload,
} from '@/src/lib/share'

export function PaletteExport({
  page,
  paletteData,
  generated,
  disabled = false,
}: {
  page: AnalyticsPage
  paletteData: () => Omit<PaletteRecord, 'id'>
  generated?: Palette
  disabled?: boolean
}) {
  const handleCopyShareLink = async () => {
    const payload = paletteData()
    const shareUrl = `${window.location.origin}/dashboard?share=${encodeSharePayload(payload)}`
    try {
      await navigator.clipboard.writeText(shareUrl)
      measure('share_link_copied', page)
      toast.success('Share link copied.')
    } catch {
      window.prompt('Copy share link', shareUrl)
    }
  }

  const copyExport = async (
    format: 'JSON' | 'DTCG tokens' | 'Tailwind theme',
  ) => {
    const { seed, name, outputSpace } = paletteData()
    const { values } =
      generated ??
      buildPalette(seed, {
        destinationSpace: resolveOutputSpace(outputSpace ?? 'auto'),
      })
    const text =
      format === 'Tailwind theme'
        ? buildTailwindThemeExport(name, values).css
        : JSON.stringify(
            format === 'DTCG tokens'
              ? buildDtcgTokens(name, values)
              : buildExportPayload(name, values),
            null,
            2,
          )
    try {
      await navigator.clipboard.writeText(text)
      toast.success(format + ' copied.')
    } catch {
      window.prompt('Copy ' + format, text)
    }
  }

  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        render={<Button variant="outline" disabled={disabled} />}
        aria-label="Export"
        title="Export"
      >
        <Download className={styles.download} />
        <span>Export</span>
        <ChevronDown className={styles.caret} />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-48">
        <DropdownMenuItem onClick={handleCopyShareLink}>
          Copy share link
        </DropdownMenuItem>
        {(['JSON', 'DTCG tokens', 'Tailwind theme'] as const).map((format) => (
          <DropdownMenuItem key={format} onClick={() => copyExport(format)}>
            Copy {format}
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
