# Tonal Foundry

Tonal Foundry is a palette lab for building multi-scale color systems, comparing
contrast metrics, and previewing optimized swatches in real time. It is a
modern take on Kevin Muldoon's original Prism Color work, inspired by
[prismcolor.io](https://github.com/caoimghgin/prismcolor.io).

## Use a palette with an AI agent

Choose **Export → Copy agent prompt** on the dashboard or in the editor
to copy the current palette, keys, and swatches.
See the [agent guide](docs/agent-prompt.md) for privacy guidance and a prompt
to generate a palette from public brand colors.

## Generate palettes from the command line

With Node.js 20 or newer and `tonal-foundry` 1.1.0 or newer, generate a
palette locally from a file or standard input.

```sh
npx tonal-foundry palette.json
echo '{"scales":[{"name":"ocean","anchor":"#2563eb"}]}' | npx tonal-foundry
```

The CLI writes the same JSON as the [library and public API](packages/tonal-foundry/README.md).

## Generate palettes in code

Install [tonal-foundry](https://www.npmjs.com/package/tonal-foundry) with
`npm install tonal-foundry` to generate palettes locally.

```js
import { generatePalette } from 'tonal-foundry'

const palette = generatePalette({
  name: 'Coast',
  scales: [
    { name: 'ocean', anchor: '#2563eb', supporting: ['#67e8f9'] },
    { name: 'coral', anchor: '#f06449' },
  ],
})
```

The public API accepts the same input as JSON at
`POST https://tonal.frankstall.one/api/v1/palettes`. Both return swatches
per scale and a link to review the result. See the
[package and API reference](packages/tonal-foundry/README.md) for examples,
supported colors, limits, and errors.

## Highlights

- Create and manage multiple palettes with local persistence.
- Edit scales with multiple color keys and preview all 25 swatches as you type.
- Choose dark surfaces from 900, 925, 950, 975, and 999. These weights target
  CIE L* values of 10, 7.5, 5, 2.5, and 0. The 3/4 tones end at 900.
  Shadows span 925–999, mirroring Highlights at 000–075.
- Equinox is the default optimization and shows all 25 weights. Universal
  previews the 22 weights in Kevin Muldoon’s [The universal color palette](https://uxdesign.cc/the-universal-color-palette-9826deb94f7).
  It dims 075, 925, and 975 so you can compare the scales in place.
  Optimization presets affect the preview only. Exports keep all 25 weights.
- Compare contrast readouts across WCAG 2.1, APCA, CIE L*, Ok L*, CAM16, and HCT.
- Visual flags for anchors, key colors, locked endpoints, and out-of-gamut
  swatches.

## How it works

1. Start on the dashboard (`/dashboard`) to view all saved palettes.
2. Create or select a palette to open the editor (`/palettes/[id]/edit`).
3. Adjust key colors, locks, and scale settings to regenerate swatches live.
4. Review contrast metrics and optimization presets to validate the system.
5. Changes persist locally in the browser. The editor generates palettes
   locally even when the public API is offline.

## Tech stack

- Next.js 16 App Router + React 19
- Tailwind CSS v4 + Base UI + React Aria Components
- Zustand state + Color.js for color parsing
- Vitest for engine coverage

## Getting started

```bash
npm install
npm run dev
```

Open http://localhost:3000 to reach the dashboard.

## Scripts

```bash
npm run dev
npm run build
npm run start
npm run lint
npm run test
npm run test:watch
npm run format
```

## Project structure

```
.
├── app/                 # App Router routes and layouts
│   ├── dashboard/       # Palette dashboard
│   ├── palettes/        # Palette editor routes
│   ├── create/          # Redirects to dashboard
│   ├── layout.tsx       # Root layout
│   └── page.tsx         # Redirects to dashboard
├── components/          # Shared UI building blocks
├── public/              # Static assets
└── src/
    ├── engine/          # Palette and scale generation logic
    ├── lib/             # Client utilities and local storage helpers
    └── store/           # Zustand state containers
```

## Maintain the package and public API

The CLI, library, and API route all use `src/engine/generate.ts`. After
`npm ci`, run `node --test qa/cli.mjs` from the repository root. It packs
the package, installs the tarball in a clean project, and checks the CLI
against the installed library. Run `npm pack ./packages/tonal-foundry`
to produce a release tarball. Keep the package's `colorjs.io` version in
sync with the app lockfile.

The API runs locally by default. On Vercel, first configure a firewall rule
for `POST /api/v1/palettes` with a fixed window of ten requests per minute
per IP. Then set `PALETTE_API_ENABLED=1` on that project and deploy.
Other Vercel projects serving this repository return 503 for generation.

Monitor the team's rolling CPU usage. A per-IP limit does not cap total CPU
use. Set `PALETTE_API_ENABLED=0` and redeploy to pause new deployments. To
stop requests to all deployments immediately, deny that POST route in the
project firewall. The dashboard, editor, and npm package stay available.

## Notes

A fresh library starts with the built-in Prism palette. Saving a palette writes
the library to `tonalfoundry:library:v1` in the current browser's localStorage.
It reopens on the same origin and browser profile. Previous releases' storage
keys are left untouched.

Saving and deleting use an origin-wide Web Lock (HTTPS or localhost). Saves to
the same existing palette take effect in lock order. If an editor's record has
been deleted, its save reports the conflict. Cancel discards a queued save.
Viewing a shared palette requires no storage write or Web Lock. When you edit
a shared palette or create a new one, the draft stays in this tab's session
storage until you save or cancel. Reloading restores the latest draft if session
storage is available. Save adds it to the library. Cancel discards it. Reloading
an existing saved palette opens its last saved version. A missing editor link
offers a way back to the dashboard.

With the app running, run the two-tab regression with an installed Chrome and
Playwright Core:

```sh
node qa/two-tab-palettes.mjs http://localhost:3000
```

Set `PLAYWRIGHT_CORE` to an external Playwright Core `index.mjs` if needed.

## Production analytics

On `tonal.frankstall.one`, GA4 records dashboard and editor views using fixed
page labels. `palette_started` counts the dashboard's Create palette action.
`palette_saved` counts each successful Save to the local library, including
updates. `share_link_copied` counts successful clipboard writes from either
Share menu.

The Google tag runs in an isolated, credentialless frame on the production
Vercel alias. It receives only the event name and one of two page labels. The
frame cannot access the app document or its storage. Browsers without
credentialless iframe support skip measurement. Its temporary storage makes
counts of returning users and cross-reload sessions unreliable.

To exercise the actual shared tag against a local production build, follow the
setup at the top of `qa/analytics.mjs`. The test intercepts external requests.
