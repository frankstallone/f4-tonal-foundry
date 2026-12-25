import {
  grayLuminance,
  lightnessPercent,
  preferWhite,
} from '@/src/engine/conversion'
import Color from '@/src/engine/input'
import type { Swatch } from '@/src/engine'

export const contrastOptions = [
  'CIE L* (d65)',
  'WCAG21',
  'APCA',
  'Ok L*',
  'CAM16',
  'HCT T%',
] as const

export type ContrastMetric = (typeof contrastOptions)[number]

export type SwatchDisplayMetrics = Pick<
  Swatch,
  | 'wcag_white'
  | 'wcag_black'
  | 'apca_white'
  | 'apca_black'
  | 'lab_d65_l'
  | 'oklab_l'
  | 'cam16_j'
  | 'hct_t'
>

type Foreground = '#ffffff' | '#000000'

export function swatchRole(swatch: Swatch) {
  if (swatch.isAnchor) return 'Anchor key'
  if (swatch.isKey) return 'Supporting key'
  if (swatch.isLock) return 'Locked endpoint'
  return 'Generated swatch'
}

export function swatchBackground(swatch: Swatch, grayscale: boolean) {
  const { destination } = swatch.value
  if (!grayscale) return destination

  // Invert the measured D65 L* to luminance Y. Equal linear sRGB channels
  // at Y give a neutral with the same lightness, including near black.
  const y = grayLuminance(swatch.lab_d65_l)
  const alpha = destination.includes('/') ? new Color(destination).alpha : 1
  return `color(srgb-linear ${y} ${y} ${y} / ${alpha})`
}

export const isContrastMetric = (value: unknown): value is ContrastMetric =>
  contrastOptions.some((option) => option === value)

export const resolveSwatchDisplay = (
  swatch: SwatchDisplayMetrics,
  contrast: ContrastMetric,
): { foreground: Foreground; label: string } => {
  if (contrast === 'WCAG21') {
    const useWhite = preferWhite(swatch.wcag_white, swatch.wcag_black, false)
    const ratio = useWhite ? swatch.wcag_white : swatch.wcag_black
    return {
      foreground: useWhite ? '#ffffff' : '#000000',
      label: `${ratio.toFixed(2)}:1`,
    }
  }

  const useWhite = preferWhite(swatch.apca_white, swatch.apca_black, true)
  const foreground = useWhite ? '#ffffff' : '#000000'

  if (contrast === 'APCA') {
    const ratio = useWhite ? swatch.apca_white : swatch.apca_black
    return { foreground, label: `Lc ${ratio.toFixed(2)}` }
  }
  if (contrast === 'CIE L* (d65)') {
    return { foreground, label: `L* ${swatch.lab_d65_l.toFixed(2)}` }
  }
  if (contrast === 'Ok L*') {
    return {
      foreground,
      label: `L* ${lightnessPercent(swatch.oklab_l).toFixed(2)}`,
    }
  }
  if (contrast === 'CAM16') {
    return { foreground, label: `J ${swatch.cam16_j.toFixed(2)}` }
  }
  return { foreground, label: `T% ${swatch.hct_t.toFixed(2)}` }
}
