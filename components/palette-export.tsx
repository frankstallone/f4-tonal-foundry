import { toast } from 'sonner'
import { measure, type AnalyticsPage } from '@/src/lib/analytics'
import { buildPalette, type Palette } from '@/src/engine'
import { buildShareUrl } from '@/src/engine/serialize'
import type { PaletteRecord } from '@/src/lib/palettes'
import { resolveOutputSpace } from '@/src/lib/inspector'
import { Button } from '@/components/ui/button'
import {
  DropdownMenu,
  DropdownMenuTrigger,
  DropdownMenuContent,
  DropdownMenuItem,
} from '@/components/ui/dropdown-menu'
import {
  buildAgentPrompt,
  buildDtcgTokens,
  buildExportPayload,
  buildTailwindThemeExport,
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
    const shareUrl = buildShareUrl(window.location.origin, payload)
    try {
      await navigator.clipboard.writeText(shareUrl)
      measure('share_link_copied', page)
      toast.success('Share link copied.')
    } catch {
      window.prompt('Copy share link', shareUrl)
    }
  }

  const copyExport = async (
    format: 'agent prompt' | 'JSON' | 'DTCG tokens' | 'Tailwind theme',
  ) => {
    const palette = paletteData()
    const { seed, name, outputSpace } = palette
    const { values } =
      generated ??
      buildPalette(seed, {
        destinationSpace: resolveOutputSpace(outputSpace ?? 'auto'),
      })
    let text: string
    switch (format) {
      case 'agent prompt':
        text = buildAgentPrompt(palette, values)
        break
      case 'Tailwind theme':
        text = buildTailwindThemeExport(name, values).css
        break
      case 'DTCG tokens':
        text = JSON.stringify(buildDtcgTokens(name, values), null, 2)
        break
      case 'JSON':
        text = JSON.stringify(buildExportPayload(name, values), null, 2)
        break
    }
    try {
      await navigator.clipboard.writeText(text)
      toast.success(
        format === 'agent prompt'
          ? 'Agent prompt copied.'
          : format + ' copied.',
      )
    } catch {
      window.prompt('Copy ' + format, text)
    }
  }

  const copyPrompt = () => copyExport('agent prompt')

  return (
    <>
      <Button
        variant="outline"
        className="hidden min-[1440px]:inline-flex"
        onClick={copyPrompt}
        disabled={disabled}
      >
        Copy agent prompt
      </Button>
      <DropdownMenu>
        <DropdownMenuTrigger
          render={<Button variant="outline" disabled={disabled} />}
          aria-label="Export"
          title="Export"
        >
          Export
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-48">
          <DropdownMenuItem onClick={handleCopyShareLink}>
            Copy share link
          </DropdownMenuItem>
          <DropdownMenuItem
            className="min-[1440px]:hidden"
            onClick={copyPrompt}
          >
            Copy agent prompt
          </DropdownMenuItem>
          {(['JSON', 'DTCG tokens', 'Tailwind theme'] as const).map(
            (format) => (
              <DropdownMenuItem key={format} onClick={() => copyExport(format)}>
                Copy {format}
              </DropdownMenuItem>
            ),
          )}
        </DropdownMenuContent>
      </DropdownMenu>
    </>
  )
}
