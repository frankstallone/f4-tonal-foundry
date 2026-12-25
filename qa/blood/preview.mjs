// Follow the CLI preview locally, then verify the real dashboard's copy
// actions. The clipboard belongs only to the disposable page.
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { coast } from './coast.mjs'

const { chromium } = await import(
  process.env.PLAYWRIGHT_CORE || 'playwright-core'
)
const [
  reference = 'http://127.0.0.1:41873',
  candidate = 'http://127.0.0.1:41874',
] = process.argv.slice(2)
const body = JSON.stringify(coast)
const generated = JSON.parse(
  execFileSync(
    process.execPath,
    ['build/blood/packages/tonal-foundry/bin/tonal-foundry.mjs', '-'],
    { input: body, encoding: 'utf8' },
  ),
)
const preview = new URL(generated.previewUrl)
assert.equal(preview.origin, 'https://tonal.frankstall.one')
assert.equal(preview.pathname, '/dashboard')
assert.ok(preview.searchParams.has('share'))
const browser = await chromium.launch({ channel: 'chrome' })
async function copied(origin) {
  assert.ok(
    ['127.0.0.1', 'localhost', '[::1]'].includes(new URL(origin).hostname),
  )
  const api = await fetch(origin + '/api/v1/palettes', {
    method: 'POST',
    body,
    headers: { 'Content-Type': 'application/json' },
  })
  assert.equal(api.status, 200)
  assert.deepEqual(await api.json(), generated)
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } })
  page.setDefaultTimeout(10000)
  const errors = []
  page.on('pageerror', (e) => errors.push(e.message))
  try {
    await page.addInitScript(() => {
      Object.defineProperty(navigator, 'clipboard', {
        value: {
          writeText: async (text) => {
            window.copied = text
          },
        },
      })
    })
    await page.goto(origin + preview.pathname + preview.search)
    await page.getByRole('button', { name: 'Edit a copy' }).waitFor()
    const result = {}
    for (const format of [
      'JSON',
      'agent prompt',
      'Tailwind theme',
      'DTCG tokens',
    ]) {
      await page.evaluate(() => {
        delete window.copied
      })
      await page.getByRole('button', { name: 'Export', exact: true }).click()
      await page
        .getByRole('menuitem', { name: 'Copy ' + format, exact: true })
        .click()
      result[format] = await (
        await page.waitForFunction(() => window.copied)
      ).jsonValue()
    }
    // CLI-only input role metadata and the preview URL are not part of
    // the dashboard JSON contract. Compare every shared field.
    const expected = {
      name: generated.name,
      scales: generated.scales.map(({ name, swatches }) => ({
        name,
        swatches: swatches.map(({ weight, hex, oklch }) => ({
          weight,
          hex,
          oklch,
        })),
      })),
    }
    assert.deepEqual(JSON.parse(result.JSON), expected)
    const prompt = JSON.parse(result['agent prompt'].split('\n').at(-1))
    assert.equal(prompt.outputSpace, 'srgb')
    assert.deepEqual(
      prompt.scales.map(({ name, anchor, supporting }) => ({
        name,
        anchor,
        supporting,
      })),
      coast.scales.map((s) => ({ supporting: [], ...s })),
    )
    assert.deepEqual(errors, [])
    return result
  } finally {
    await page.context().close()
  }
}
try {
  const original = await copied(reference)
  const actual = await copied(candidate)
  assert.deepEqual(actual, original)
  console.log(
    JSON.stringify(
      {
        chrome: browser.version(),
        swatches: generated.scales.flatMap((s) => s.swatches).length,
        sha256: Object.fromEntries(
          Object.entries(actual).map(([k, v]) => [
            k,
            createHash('sha256').update(v).digest('hex'),
          ]),
        ),
      },
      null,
      2,
    ),
  )
} finally {
  await browser.close()
}
