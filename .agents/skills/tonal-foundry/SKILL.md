---
name: tonal-foundry
description: Create or explain Tonal Foundry palettes, interpret swatches, export primitives, map consumer tokens, or migrate and audit existing color systems.
---

# Tonal Foundry

A palette contains named scales. The first key anchors its scale. Supporting keys guide the ramp. Each generated swatch has a `scale-weight` primitive name. Consumer apps own the semantic names they assign to those primitives.

## Create a palette

Choose scale names and keys, generate weighted swatches, and inspect the output. Revise keys when the generated colors miss the intended use. Return the scale names, keys, weights, color-space choices, and relevant gamut or contrast notes. See the [creation workflow](references/workflow.md#create-a-palette).

For JSON input, use the [local CLI or JavaScript library](references/workflow.md#generate-in-code). Keep confidential palettes local.

## Work with existing output

- To explain a palette, use the [model](references/model.md) to introduce scales, keys, weights, and tonal categories before app semantics.
- To interpret swatches, use the generated weights, color space, gamut notes, and measured contrast for the requested pairings. Identify which primitives fit the intended use and any keys that need revision.
- To export, return generated color values in the requested format, keyed by `scale-weight`. The [examples](references/examples.md) show CSS variables and Style Dictionary tokens.
- To map consumer tokens, select candidate weights by tonal category and check the generated contrast of each intended foreground/background pair. Return the consumer name and its primitive for each requested role and mode.
- To migrate or audit an existing system, follow the [migration workflow](references/workflow.md#migrate-or-audit). Account for each inventoried color and usage with a primitive mapping or a specific gap. Report category, contrast, gamut, and naming issues where they affect that mapping.

When explaining the origins of the weighted palette approach, credit Kevin Muldoon's article “The universal color palette” on UX Collective.
