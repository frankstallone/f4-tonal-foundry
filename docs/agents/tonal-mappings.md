# Mise en Mode token matrix

Use these assignments as starting points for Mise en Mode consumers. The [palette model](../../.agents/skills/tonal-foundry/references/model.md#tonal-categories) defines the tonal categories. Choose weights from the generated scale and check the contrast of each foreground against its actual background in each mode.

| Consumer token             | Light weight | Dark weight |
| -------------------------- | ------------ | ----------- |
| `surface.page`             | 075          | 950         |
| `surface.chrome`           | 075          | 900         |
| `surface.content`          | 050          | 800         |
| `surface.raised`           | 025          | 900         |
| `surface.overlay`          | 000          | 999         |
| `control.bg`               | 025 or 050   | 850–900     |
| `control.border`           | 150–200      | 800–850     |
| `control.focusRing`        | 450–550      | 450–550     |
| `action.primary.bg`        | 550          | 550         |
| `action.primary.hover`     | 600          | 600         |
| `action.primary.pressed`   | 650          | 650         |
| `action.secondary.bg`      | 450          | 450         |
| `action.secondary.hover`   | 500          | 500         |
| `action.secondary.pressed` | 550          | 550         |
| `text.primary`             | 900          | 050         |
| `text.secondary`           | 650–700      | 300         |
| `text.muted`               | 600          | 350–400     |
| `border.default`           | 150          | 850         |
| `border.subtle`            | 100          | 800         |

- Surfaces use Highlights in light mode. In dark mode, page, overlay, chrome, and raised surfaces use Shadows. Content uses 3/4 Tones. Control backgrounds span both categories.
- Light borders and dividers use 1/4 Tones. Dark borders and dividers use 3/4 Tones. Focus rings use Mid Tones in both modes.
- Action fills use Mid Tones except for the primary pressed state. Its move from 600 to 650 carries it into 3/4 Tones. Try a Highlight foreground on a dark fill and verify the pair.
- In light mode, primary text uses a Shadow and secondary text uses a 3/4 Tone. Muted text uses a Mid Tone. In dark mode, primary text uses a Highlight, secondary text uses a 1/4 Tone, and muted text spans the 1/4 Tone and Mid Tone boundary.
