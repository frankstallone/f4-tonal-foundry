# Tonal Foundry

![Three folded paper strips show blue, brown, and gold swatches progressing from light to dark.](design/readme/seedream-paper.webp)

Turn a brand color into 25 swatches for user interface design. Combine color
scales into a palette, check contrast, and export design tokens.

[Open Tonal Foundry](https://tonal.frankstall.one/dashboard) ·
[Use the CLI or API](packages/tonal-foundry/README.md)

## Build a palette

1. Edit **Prism**, the starter palette, or choose **Create palette**.
2. Start each scale with an anchor color. Add supporting colors to shape
   the transition from light to dark.
3. Select **Save palette** to keep your changes in this browser profile.

The editor generates swatches locally, even when the public API is offline.

To update an older palette, paste its JSON or preview link into the
[migration tool](https://tonal.frankstall.one/migrate) to compare changes.
If you only have CSS variables, paste a rule with weights like
`--primary-900` to add missing shadow colors.

## Read a scale

Each swatch has a three-digit weight from `000` (lightest) to `999` (darkest).
Combine the scale name and weight to identify a color, such as `ocean-550`.
The anchor’s lightness determines its weight.

Use **Grayscale** on the dashboard to compare lightness across scales. In the
editor, **Chroma** shows how color intensity changes across weights. For dark
surfaces, compare `900`, `925`, `950`, `975`, and `999`.

The default **Equinox** preview shows all 25 weights. **Universal** dims
`075`, `925`, and `975` to show the 22 weights from Kevin Muldoon’s
[The universal color palette](https://uxdesign.cc/the-universal-color-palette-9826deb94f7).
Exports keep all 25 weights.

## Export and share

Open **Export** on the dashboard or in the editor to copy JSON, DTCG design
tokens, or a Tailwind theme.

- **Copy share link** lets others view the palette and edit a copy. Anyone
  with the link can read the palette names and colors.
- **Copy agent prompt** includes the original keys and all swatches, including
  unsaved edits. See the [agent guide](docs/agent-prompt.md) for how to
  generate CSS custom properties and keep confidential palettes local.

## Use the CLI

Generate a palette locally with Node.js 20 or newer.

```sh
npx tonal-foundry palette.json
```

[CLI, JavaScript, and API documentation](packages/tonal-foundry/README.md)

## Run the app locally

Run these commands from the repository root with Node.js 20.9 or newer.

```sh
npm ci
npm run dev
```

Open [localhost:3000](http://localhost:3000). See the
[maintainer guide](docs/maintenance.md) for the project structure, tests,
storage behavior, deployment, and analytics.

The [color engine](blood/README.md) runs in WebAssembly compiled from
Blood 0.0.30. The compiled image is included in the checkout. See the
[Mac mini comparison](qa/blood/RELEASE.md#compiler-upgrade) for measured performance.

Tonal Foundry builds on Kevin Muldoon’s [Prism Color](https://github.com/caoimghgin/prismcolor.io).
