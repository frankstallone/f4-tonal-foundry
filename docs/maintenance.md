# Maintain Tonal Foundry

Follow the [local setup instructions](../README.md#run-the-app-locally)
before running checks from the repository root.

## Project structure

- `app/` contains the Next.js 16 App Router routes and React 19 layouts.
  Both `/` and `/create` redirect to `/dashboard`. The editor lives at
  `/palettes/[id]/edit` and the migration tool at `/migrate`.
- `components/` contains shared UI built with Tailwind CSS v4, Base UI,
  and React Aria Components. Static assets live in `public/`.
- [Blood](../blood/README.md) computes color values and generates palettes.
  `src/engine/` loads the committed WASM image, parses CSS and formats results.
  The CLI, library, and API route share [generate.ts](../src/engine/generate.ts).
- `src/lib/` contains browser storage and export helpers. `src/store/`
  holds the Zustand stores.

## Checks and builds

Run `npm run lint` for ESLint and `npm test` for Vitest. Use
`npm run test:watch` during development. `npm run format` rewrites files
with Prettier. Run `npm run build` before `npm start` to test a production build.

Run `node --test qa/cli.mjs` to pack the npm package, install it in a clean
project, and compare CLI output with the installed library. Run
`npm pack ./packages/tonal-foundry` to produce a release tarball. Run
`npm run test:parity` against the TypeScript reference. Color.js provides
CSS metadata and reference conversions during development. See the
[release checks](../qa/blood/REPRODUCE.md) before changing the engine.

See [product releases](releases.md) for squash titles, versioning and release checks.

## Palette storage

A fresh library starts with Prism. Saving writes the library to
`tonalfoundry:library:v1` in localStorage for the current origin and browser
profile. Earlier releases’ storage keys stay untouched.

New palettes and editable copies of shared palettes use the current tab’s
session storage until you save or cancel. Reloading restores the latest
draft if session storage is available. Reloading an existing saved palette
opens its last saved version. A missing editor link offers a way back to
the dashboard.

Saving and deleting require an origin-wide Web Lock over HTTPS or localhost.
Saves to the same existing palette take effect in lock order. If another tab
deletes the record, saving reports a conflict. Cancel discards a queued save.
Viewing a shared palette requires no storage write or Web Lock.

With the app running, Chrome installed, and Playwright Core available, run
the two-tab regression test. Set `PLAYWRIGHT_CORE` to an external Playwright
Core `index.mjs` if needed.

```sh
node qa/two-tab-palettes.mjs http://localhost:3000
```

## Public API

The API runs locally by default. On Vercel, first configure a firewall rule
for `POST /api/v1/palettes` with a fixed window of ten requests per minute
per IP. Then set `PALETTE_API_ENABLED=1` on that project and deploy.
Other Vercel projects serving this repository return 503 for generation
unless explicitly enabled.

Monitor the team’s rolling CPU usage. A per-IP limit does not cap total CPU
use. Set `PALETTE_API_ENABLED=0` and redeploy to disable generation on new
deployments. To stop requests to all deployments immediately, deny that POST
route in the project firewall. The dashboard, editor, and npm package stay
available.

## Production analytics

On `tonal.frankstall.one`, GA4 records dashboard and editor views using fixed
page labels.

- `palette_started` counts selections of **Create palette** on the dashboard.
- `palette_saved` counts successful saves, including updates.
- `share_link_copied` counts successful clipboard writes from **Export → Copy
  share link** on the dashboard and in the editor.

The Google tag runs in an isolated, credentialless frame on the production
Vercel alias. The app sends only the event name and one of two page labels.
The frame cannot access the app document or its storage. Browsers without
credentialless iframe support skip measurement. Temporary storage makes
counts of returning users and sessions across reloads unreliable.

To exercise the shared tag against a local production build, follow the
setup at the top of [qa/analytics.mjs](../qa/analytics.mjs). The test
intercepts external requests.
