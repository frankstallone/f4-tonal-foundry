// Start the app, then run: node qa/two-tab-palettes.mjs [origin]
// Set PLAYWRIGHT_CORE to an external index.mjs or CHROME_PATH to a Chromium binary.
import assert from 'node:assert/strict'
import { test, after, before } from 'node:test'

const { chromium } = await import(
  process.env.PLAYWRIGHT_CORE || 'playwright-core'
)
const [origin = 'http://localhost:3000'] = process.argv.slice(2)
let browser
before(async () => {
  browser = await chromium.launch(
    process.env.CHROME_PATH
      ? { executablePath: process.env.CHROME_PATH }
      : { channel: 'chrome' },
  )
})
after(() => browser?.close())

const drafts = [
  { name: 'Ocean draft', color: '#2233aa' },
  { name: 'Orchid draft', color: '#bb1177' },
]
const existing = {
  id: 41,
  name: 'Saved before upgrade',
  seed: [{ index: 1, semantic: 'existing', keys: ['#334455'] }],
}
const nameField = (page) =>
  page.getByRole('textbox', { name: 'Palette name', exact: true })
const colorField = (page) =>
  page.getByRole('textbox', { name: 'Key color 1', exact: true })

async function save(page, draft) {
  await page.getByRole('button', { name: 'Save palette' }).click()
  await page.waitForURL('**/dashboard?selected=*')
  await page
    .locator('aside [aria-current=true]')
    .filter({ hasText: draft.name })
    .waitFor()
}

async function saveUnderContention(pages) {
  // Hold the real origin lock until both editor saves are queued.
  const [gate] = pages
  await gate.evaluate(
    () =>
      new Promise((acquired) => {
        navigator.locks.request(
          'tonalfoundry:palettes',
          () =>
            new Promise((release) => {
              window.releaseLibraryLock = release
              acquired()
            }),
        )
      }),
  )
  await Promise.all(
    pages.map((page) =>
      page.getByRole('button', { name: 'Save palette' }).click(),
    ),
  )
  await gate.waitForFunction(
    async () =>
      (await navigator.locks.query()).pending.filter(
        (lock) => lock.name === 'tonalfoundry:palettes',
      ).length === 2,
  )
  await gate.evaluate(() => window.releaseLibraryLock())
  await Promise.all(
    pages.map((page) => page.waitForURL('**/dashboard?selected=*')),
  )
}

for (const schedule of [
  'first tab first',
  'second tab first',
  'queued together',
]) {
  test(`both dashboard drafts survive reload: ${schedule}`, async (t) => {
    const context = await browser.newContext()
    t.after(() => context.close())
    const pages = await Promise.all([context.newPage(), context.newPage()])
    const [dashboard] = pages
    await dashboard.goto(origin)
    await dashboard.evaluate((record) => {
      localStorage.setItem('tonalfoundry:palettes', JSON.stringify([record]))
    }, existing)
    await Promise.all(
      pages.map(async (page, i) => {
        await page.goto(origin + '/dashboard?selected=41')
        await page
          .getByRole('button', { name: existing.name, exact: true })
          .waitFor()
        await page.getByRole('button', { name: 'Create palette' }).click()
        await nameField(page).fill(drafts[i].name)
        await colorField(page).fill(drafts[i].color)
      }),
    )
    const editLinks = pages.map((page) => page.url())
    if (schedule === 'queued together') {
      await saveUnderContention(pages)
    } else {
      for (const i of schedule === 'first tab first' ? [0, 1] : [1, 0]) {
        await save(pages[i], drafts[i])
      }
    }
    await dashboard.reload()
    await dashboard
      .getByRole('button', { name: existing.name, exact: true })
      .waitFor()
    const names = await dashboard.locator('aside ul button').allTextContents()
    assert.deepEqual(
      names.sort(),
      [existing.name, ...drafts.map((d) => d.name)].sort(),
    )
    assert.notEqual(editLinks[0], editLinks[1])
    for (const [i, { name, color }] of drafts.entries()) {
      await dashboard.goto(editLinks[i])
      await nameField(dashboard).waitFor()
      assert.equal(await nameField(dashboard).inputValue(), name)
      assert.equal(await colorField(dashboard).inputValue(), color)
    }
    await dashboard.goto(origin + '/palettes/41/edit')
    await nameField(dashboard).waitFor()
    assert.equal(await nameField(dashboard).inputValue(), existing.name)
    assert.equal(await colorField(dashboard).inputValue(), '#334455')
  })
}
