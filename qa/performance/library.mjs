// Run against a production server with Playwright Core and Chrome installed.
import assert from 'node:assert/strict'

const { chromium } = await import(
  process.env.PLAYWRIGHT_CORE || 'playwright-core'
)
const [origin = 'http://localhost:3000'] = process.argv.slice(2)
const scales = [
  ['primary', null],
  ['secondary', ['#867356', '#3a2f1e', '#cec6b9']],
  ['positive', ['#007c00']],
  ['negative', ['#d80000']],
  ['highlight', ['#ffc107']],
  ['info', ['#035ef9', '#d2e3ff', '#013391', '#0248c3', '#91b9ff']],
  ['system', ['#0A66D8']],
  ['neutral', null],
]
const records = Array.from({ length: 80 }, (_, index) => ({
  id: index + 1,
  name: `Fixture palette ${String(index + 1).padStart(2, '0')}`,
  outputSpace: 'auto',
  seed: scales.map(([semantic, keys], scaleIndex) => ({
    index: scaleIndex + 1,
    semantic: scaleIndex === 0 ? `primary-${index + 1}` : semantic,
    keys:
      scaleIndex === 0 ? [`oklch(52.95% 0.1609 ${(index * 41) % 360})`] : keys,
  })),
}))

async function openLibrary(page) {
  await page.getByRole('combobox', { name: 'Switch palette' }).click()
  await page.getByRole('option').first().waitFor()
}

async function switchPalette(page, record) {
  await openLibrary(page)
  await page.evaluate(
    ({ name, scale }) => {
      delete window.selectionPaintMs
      document.addEventListener(
        'click',
        () => {
          const start = performance.now()
          const observer = new MutationObserver(() => {
            const active = document.querySelector('[data-current-palette]')
            const heading = document.querySelector('main h2')
            if (active?.textContent !== name || heading?.title !== scale) return
            observer.disconnect()
            requestAnimationFrame(() => {
              requestAnimationFrame(() => {
                window.selectionPaintMs = performance.now() - start
              })
            })
          })
          observer.observe(document.body, {
            childList: true,
            characterData: true,
            subtree: true,
          })
        },
        { capture: true, once: true },
      )
    },
    { name: record.name, scale: record.seed[0].semantic },
  )
  await page.getByRole('option', { name: record.name, exact: true }).click()
  await page.waitForFunction(() => window.selectionPaintMs)
  return page.evaluate(() => window.selectionPaintMs)
}

async function snapshot(page, record) {
  const preview = await page
    .locator('main [data-swatch-grid]')
    .first()
    .innerHTML()
  await page.evaluate(() => {
    delete window.copiedPalette
  })
  await page.getByRole('button', { name: 'Export', exact: true }).click()
  await page.getByRole('menuitem', { name: 'Copy JSON', exact: true }).click()
  await page.waitForFunction(() => window.copiedPalette)
  const exported = await page.evaluate(() => JSON.parse(window.copiedPalette))
  assert.equal(exported.name, record.name)
  assert.equal(exported.scales.length, record.seed.length)
  assert.equal(exported.scales[0].name, record.seed[0].semantic)
  assert.equal(exported.scales[0].swatches.length, 23)
  return { preview, exported }
}

const browser = await chromium.launch({ channel: 'chrome', headless: true })
try {
  const page = await browser.newPage({
    viewport: { width: 1440, height: 1000 },
  })
  await page.addInitScript((fixture) => {
    localStorage.setItem(
      'tonalfoundry:library:v1',
      JSON.stringify(
        fixture.map((record) => ({ record, instance: String(record.id) })),
      ),
    )
    Object.defineProperty(navigator, 'clipboard', {
      value: {
        writeText: async (text) => {
          window.copiedPalette = text
        },
      },
    })
  }, records)
  const recent = [records[79], records[78]]
  await page.goto(`${origin}/dashboard?selected=${recent[0].id}`)
  await page.waitForFunction(
    (name) =>
      document.querySelector('[data-current-palette]')?.textContent === name,
    recent[0].name,
  )
  await page.evaluate(() => document.fonts.ready)
  await openLibrary(page)
  assert.equal(await page.getByRole('option').count(), records.length)
  await page.keyboard.press('Escape')
  const original = [await snapshot(page, recent[0])]
  const firstSelectionMs = await switchPalette(page, recent[1])
  original.push(await snapshot(page, recent[1]))
  assert.notEqual(original[0].preview, original[1].preview)
  assert.notDeepEqual(
    original[0].exported.scales[0].swatches,
    original[1].exported.scales[0].swatches,
  )

  const samples = []
  for (let index = 0; index < 12; index++)
    samples.push(await switchPalette(page, recent[index % 2]))

  assert.deepEqual(await snapshot(page, recent[1]), original[1])
  await switchPalette(page, recent[0])
  assert.deepEqual(await snapshot(page, recent[0]), original[0])

  const sorted = [...samples].sort((a, b) => a - b)
  console.log(
    JSON.stringify({
      chrome: browser.version(),
      records: records.length,
      scalesPerRecord: scales.length,
      firstSelectionMs,
      warmClickToPaintMs: {
        median: (sorted[5] + sorted[6]) / 2,
        p95: sorted[Math.ceil(sorted.length * 0.95) - 1],
        samples,
      },
    }),
  )
} finally {
  await browser.close()
}
