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

async function holdLibraryLock(gate) {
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
}
async function saveUnderContention(pages) {
  const [gate] = pages
  await holdLibraryLock(gate)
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

async function openTabs(t) {
  const context = await browser.newContext()
  context.setDefaultTimeout(8000)
  t.after(() => context.close())
  return Promise.all([context.newPage(), context.newPage()])
}

async function createFromDashboard(page, draft) {
  await page.goto(origin + '/dashboard')
  await page.getByRole('button', { name: 'Create palette' }).click()
  await nameField(page).fill(draft.name)
  await colorField(page).fill(draft.color)
}

async function assertDraft(page, link, draft) {
  await page.goto(link)
  await nameField(page).waitFor()
  assert.equal(await nameField(page).inputValue(), draft.name)
  assert.equal(await colorField(page).inputValue(), draft.color)
}

// Route the old tab's document, assets and navigations to a real build of the
// base release, while the browser still sees one origin and one storage area.
async function useOldRelease(page) {
  await page.route(origin + '/**', async (route) => {
    const url = new URL(route.request().url())
    const response = await route.fetch({
      url: new URL(url.pathname + url.search, process.env.LEGACY_ORIGIN).href,
    })
    await route.fulfill({ response })
  })
}
async function deleteFromEditor(page) {
  await page.getByRole('button', { name: 'More palette actions' }).click()
  await page.getByRole('menuitem', { name: 'Delete palette' }).click()
  await page
    .getByRole('alertdialog')
    .getByRole('button', { name: 'Delete palette' })
    .click()
  await page.waitForURL('**/dashboard')
}
for (const legacyFirst of [true, false]) {
  test(
    `mixed release dashboard creates, legacy save first = ${legacyFirst}`,
    { skip: !process.env.LEGACY_ORIGIN },
    async (t) => {
      const [oldTab, newTab] = await openTabs(t)
      await useOldRelease(oldTab)
      await createFromDashboard(oldTab, drafts[0])
      await createFromDashboard(newTab, drafts[1])
      const links = [oldTab.url(), newTab.url()]
      assert.match(new URL(links[0]).pathname, /\/palettes\/2\/edit$/)
      for (const i of legacyFirst ? [0, 1] : [1, 0])
        await save([oldTab, newTab][i], drafts[i])
      await newTab.reload()
      for (const draft of drafts)
        await newTab
          .getByRole('button', { name: draft.name, exact: true })
          .waitFor()
      await assertDraft(newTab, links[0], drafts[0])
      await assertDraft(newTab, links[1], drafts[1])
    },
  )
}

test('an unsaved numeric link and a dashboard create keep independent identities', async (t) => {
  const [direct, dashboard] = await openTabs(t)
  const link = origin + '/palettes/2/edit'
  await direct.goto(link)
  await nameField(direct).fill(drafts[0].name)
  await colorField(direct).first().fill(drafts[0].color)
  await createFromDashboard(dashboard, drafts[1])
  const newLink = dashboard.url()
  await save(dashboard, drafts[1])
  await save(direct, drafts[0])
  await assertDraft(dashboard, newLink, drafts[1])
  await direct.goto(link)
  assert.equal(await nameField(direct).inputValue(), drafts[0].name)
  assert.equal(await colorField(direct).first().inputValue(), drafts[0].color)
})

test('deleting the highest legacy ID leaves a stale editor unable to replace the next create', async (t) => {
  const [stale, dashboard] = await openTabs(t)
  await stale.goto(origin + '/icon.svg')
  await stale.evaluate((record) => {
    localStorage.setItem(
      'tonalfoundry:palettes',
      JSON.stringify([
        { ...record, id: 1, name: 'Keep' },
        { ...record, id: 2 },
      ]),
    )
  }, existing)
  const link = origin + '/palettes/2/edit'
  await Promise.all([stale.goto(link), dashboard.goto(link)])
  await nameField(stale).fill('Stale edit')
  await dashboard.getByRole('button', { name: 'More palette actions' }).click()
  await dashboard.getByRole('menuitem', { name: 'Delete palette' }).click()
  await dashboard
    .getByRole('alertdialog')
    .getByRole('button', { name: 'Delete palette' })
    .click()
  await dashboard.waitForURL('**/dashboard')
  await createFromDashboard(dashboard, drafts[1])
  const newLink = dashboard.url()
  await save(dashboard, drafts[1])
  await stale.getByRole('button', { name: 'Save palette' }).click()
  await stale.getByText('This palette was deleted in another tab.').waitFor()
  await dashboard.reload()
  assert.equal(
    await dashboard.getByRole('button', { name: 'Stale edit' }).count(),
    0,
  )
  await dashboard.getByRole('button', { name: 'Keep', exact: true }).waitFor()
  await assertDraft(dashboard, newLink, drafts[1])
})

for (const condition of ['full storage', 'missing Web Locks']) {
  test(`share preview is read-only with ${condition}`, async (t) => {
    const [page] = await openTabs(t)
    await page.addInitScript((condition) => {
      if (condition === 'missing Web Locks')
        Object.defineProperty(navigator, 'locks', { value: undefined })
      window.paletteWrites = []
      const orig = Storage.prototype.setItem
      Storage.prototype.setItem = function (key, value) {
        if (key.startsWith('tonalfoundry:')) {
          window.paletteWrites.push(key)
          if (condition === 'full storage')
            throw new DOMException('Full', 'QuotaExceededError')
        }
        return orig.call(this, key, value)
      }
    }, condition)
    const share = encodeURIComponent(
      Buffer.from(
        JSON.stringify({ name: 'Shared preview', seed: existing.seed }),
      ).toString('base64'),
    )
    await page.goto(origin + '/dashboard?share=' + share)
    await page
      .getByRole('button', { name: 'Shared preview', exact: true })
      .waitFor()
    await page.getByRole('heading', { name: 'existing', exact: true }).waitFor()
    assert.deepEqual(await page.evaluate(() => window.paletteWrites), [])
    await page.getByRole('button', { name: 'Edit palette' }).click()
    assert.equal(await nameField(page).inputValue(), 'Shared preview')
  })
}

test('Cancel aborts a queued save before another editor opens', async (t) => {
  const [editor, gate] = await openTabs(t)
  await createFromDashboard(editor, drafts[0])
  await gate.goto(origin + '/dashboard')
  await holdLibraryLock(gate)
  await editor.getByRole('button', { name: 'Save palette' }).click()
  await gate.waitForFunction(async () =>
    (await navigator.locks.query()).pending.some(
      (lock) => lock.name === 'tonalfoundry:palettes',
    ),
  )
  await editor.getByRole('button', { name: 'Cancel', exact: true }).click()
  await editor.waitForURL('**/dashboard')
  await editor.getByRole('button', { name: 'Edit palette' }).click()
  await nameField(editor).fill('Another unsaved edit')
  const secondLink = editor.url()
  await gate.evaluate(async () => {
    window.releaseLibraryLock()
    await navigator.locks.request('tonalfoundry:palettes', () => {})
  })
  await gate.reload()
  await gate.getByRole('button', { name: 'Prism', exact: true }).waitFor()
  assert.equal(
    await gate
      .getByRole('button', { name: drafts[0].name, exact: true })
      .count(),
    0,
  )
  assert.equal(editor.url(), secondLink)
  assert.equal(await nameField(editor).inputValue(), 'Another unsaved edit')
})

test('a stale dashboard cannot turn its deleted saved selection into a draft', async (t) => {
  const [cached, deleting] = await openTabs(t)
  await createFromDashboard(cached, drafts[0])
  const link = cached.url()
  await save(cached, drafts[0])
  await deleting.goto(link)
  await deleteFromEditor(deleting)
  await cached.getByRole('button', { name: 'Edit palette' }).click()
  await cached
    .getByText(
      'This palette changed or was deleted in another tab. Select it again.',
    )
    .waitFor()
  await cached.getByRole('button', { name: 'Create palette' }).waitFor()
  await cached.reload()
  await cached.getByRole('button', { name: 'Prism', exact: true }).waitFor()
  assert.equal(
    await cached
      .getByRole('button', { name: drafts[0].name, exact: true })
      .count(),
    0,
  )
})

test(
  'an old release deleting and recreating identical bytes invalidates a live numeric editor',
  { skip: !process.env.LEGACY_ORIGIN },
  async (t) => {
    const [old, stale] = await openTabs(t)
    await useOldRelease(old)
    const original = { name: 'New Palette 2', color: '#6366f1' }
    await createFromDashboard(old, original)
    const link = old.url()
    await save(old, original)
    const before = await old.evaluate(() =>
      localStorage.getItem('tonalfoundry:palettes'),
    )
    await stale.goto(link)
    await nameField(stale).fill('Edit from a previous lifetime')
    await old.goto(link)
    await deleteFromEditor(old)
    await createFromDashboard(old, original)
    assert.equal(old.url(), link)
    await save(old, original)
    assert.equal(
      await old.evaluate(() => localStorage.getItem('tonalfoundry:palettes')),
      before,
    )
    await stale.getByRole('button', { name: 'Save palette' }).click()
    await stale
      .getByText('This palette changed in another tab. Reopen it to edit.')
      .waitFor()
    await assertDraft(stale, link, original)
  },
)
