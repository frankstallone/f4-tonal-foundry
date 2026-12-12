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
  name: 'Already saved',
  seed: [{ index: 1, semantic: 'existing', keys: ['#334455'] }],
}
const shared = {
  name: 'Shared source',
  outputSpace: 'srgb',
  seed: [
    { index: 4, semantic: 'Shared ocean', keys: ['#334455'] },
    { index: 1, semantic: 'Shared clay', keys: ['#aa5533'] },
  ],
}
const nameField = (page) =>
  page.getByRole('textbox', { name: 'Palette name', exact: true })
async function colorField(page, number = 1) {
  const format = page.getByRole('combobox', { name: 'Color format' })
  if ((await format.innerText()) !== 'CSS') {
    await format.click()
    await page.getByRole('option', { name: 'CSS', exact: true }).click()
  }
  return page.getByRole('textbox', { name: `Key color ${number}`, exact: true })
}
async function readColor(page, number) {
  const field = await colorField(page, number)
  return field.inputValue()
}
async function fillColor(page, value, number) {
  const field = await colorField(page, number)
  await field.fill(value)
}
const scaleNameField = (page) =>
  page.getByRole('textbox', { name: 'Scale name', exact: true })
const outputSpaceField = (page) =>
  page.getByRole('combobox', { name: 'Output space', exact: true })
const fieldValues = (locator) =>
  locator.evaluateAll((fields) => fields.map((field) => field.value))
async function anchorValues(page) {
  const values = []
  for (const field of await scaleNameField(page).all()) {
    await field.click()
    values.push(await readColor(page))
  }
  await scaleNameField(page).first().click()
  return values
}
const shareLink = (payload) =>
  origin +
  '/dashboard?share=' +
  encodeURIComponent(Buffer.from(JSON.stringify(payload)).toString('base64'))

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
          'tonalfoundry:library:v1',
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
        (lock) => lock.name === 'tonalfoundry:library:v1',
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
    await createFromDashboard(dashboard, {
      name: existing.name,
      color: '#334455',
    })
    const existingLink = dashboard.url()
    await save(dashboard, existing)
    await Promise.all(
      pages.map(async (page, i) => {
        await page.goto(origin + '/dashboard')
        await page
          .getByRole('button', { name: existing.name, exact: true })
          .waitFor()
        await page.getByRole('button', { name: 'Create palette' }).click()
        await nameField(page).fill(drafts[i].name)
        await fillColor(page, drafts[i].color)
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
      ['Prism', existing.name, ...drafts.map((d) => d.name)].sort(),
    )
    assert.notEqual(editLinks[0], editLinks[1])
    for (const [i, { name, color }] of drafts.entries()) {
      await dashboard.goto(editLinks[i])
      await nameField(dashboard).waitFor()
      assert.equal(await nameField(dashboard).inputValue(), name)
      assert.equal(await readColor(dashboard), color)
    }
    await dashboard.goto(existingLink)
    await nameField(dashboard).waitFor()
    assert.equal(await nameField(dashboard).inputValue(), existing.name)
    assert.equal(await readColor(dashboard), '#334455')
  })
}

async function openTabs(t) {
  const context = await browser.newContext()
  context.setDefaultTimeout(8000)
  t.after(() => context.close())
  return Promise.all([context.newPage(), context.newPage()])
}

async function createFromDashboard(page, draft) {
  await openDraft(page, 'new')
  await nameField(page).fill(draft.name)
  await fillColor(page, draft.color)
}

async function assertDraft(page, link, draft) {
  await page.goto(link)
  await nameField(page).waitFor()
  assert.equal(await nameField(page).inputValue(), draft.name)
  assert.equal(await readColor(page), draft.color)
}

async function assertUnavailable(page) {
  await page
    .getByRole('heading', { name: 'This palette is unavailable', exact: true })
    .waitFor()
  const dashboardLink = page.getByRole('link', {
    name: 'Back to dashboard',
    exact: true,
  })
  await dashboardLink.waitFor()
  assert.equal(await dashboardLink.getAttribute('href'), '/dashboard')
  assert.equal(
    await page.getByRole('button', { name: 'Save palette' }).count(),
    0,
  )
}

async function assertLibrary(page, names) {
  await page.getByRole('button', { name: 'Prism', exact: true }).waitFor()
  assert.deepEqual(
    (await page.locator('aside ul button').allTextContents()).sort(),
    names.toSorted(),
  )
}

async function openDraft(page, source) {
  if (source === 'shared') {
    await page.goto(shareLink(shared))
    await page.getByRole('button', { name: 'Edit palette' }).click()
    assert.equal(await nameField(page).inputValue(), shared.name)
    assert.deepEqual(
      await fieldValues(scaleNameField(page)),
      shared.seed.map((scale) => scale.semantic),
    )
    assert.deepEqual(
      await anchorValues(page),
      shared.seed.map((scale) => scale.keys[0]),
    )
    return
  }
  await page.goto(origin + '/dashboard')
  await page.getByRole('button', { name: 'Create palette' }).click()
  await nameField(page).waitFor()
}

const confirmDeleteButton = (page) =>
  page.getByRole('alertdialog').getByRole('button', { name: 'Delete palette' })

async function confirmDeleteFromEditor(page) {
  await page.getByRole('button', { name: 'More palette actions' }).click()
  await page.getByRole('menuitem', { name: 'Delete palette' }).click()
  await confirmDeleteButton(page).click()
}

async function deleteFromEditor(page) {
  await confirmDeleteFromEditor(page)
  await page.waitForURL('**/dashboard')
}

for (const source of ['new', 'shared']) {
  test(`reload restores the latest ${source} draft in its tab until Save`, async (t) => {
    const [editor, observer] = await openTabs(t)
    await openDraft(editor, source)
    const link = editor.url()
    const draft = drafts[0]
    await nameField(editor).fill('First edit')
    await scaleNameField(editor).first().fill('First scale')
    await fillColor(editor, '#123456')
    await editor
      .getByRole('button', { name: 'Add key', exact: true })
      .first()
      .click()
    await fillColor(editor, '#112233', 2)
    await editor.getByRole('button', { name: 'Add scale', exact: true }).click()
    await scaleNameField(editor).last().fill('Last scale')
    await fillColor(editor, '#abcdef')
    await outputSpaceField(editor).click()
    await editor
      .getByRole('option', { name: 'Display P3', exact: true })
      .click()
    await nameField(editor).fill(draft.name)
    await scaleNameField(editor).first().click()
    await fillColor(editor, draft.color)
    await editor.reload()

    assert.equal(editor.url(), link)
    assert.equal(await nameField(editor).inputValue(), draft.name)
    const middle = source === 'shared' ? [shared.seed[1]] : []
    assert.deepEqual(await fieldValues(scaleNameField(editor)), [
      'First scale',
      ...middle.map((scale) => scale.semantic),
      'Last scale',
    ])
    assert.deepEqual(await anchorValues(editor), [
      draft.color,
      ...middle.map((scale) => scale.keys[0]),
      '#abcdef',
    ])
    await editor.getByRole('combobox', { name: 'Selected key' }).click()
    await editor.getByRole('option', { name: 'Key 2', exact: true }).click()
    assert.equal(await readColor(editor, 2), '#112233')
    await outputSpaceField(editor)
      .getByText('Display P3', { exact: true })
      .waitFor()

    await observer.goto(link)
    await assertUnavailable(observer)
    await observer.goto(origin + '/dashboard')
    await assertLibrary(observer, ['Prism'])
    assert.equal(
      await observer.evaluate(() =>
        localStorage.getItem('tonalfoundry:library:v1'),
      ),
      null,
    )
    await save(editor, draft)
    await observer.reload()
    await assertLibrary(observer, ['Prism', draft.name])
  })

  test(`Cancel makes a ${source} draft unavailable on Back and direct re-entry`, async (t) => {
    const [page] = await openTabs(t)
    await openDraft(page, source)
    const link = page.url()
    await nameField(page).fill('Canceled draft')
    await fillColor(page, '#123456')
    await page.getByRole('button', { name: 'Cancel', exact: true }).click()
    await page.waitForURL('**/dashboard')
    await assertLibrary(page, ['Prism'])
    await page.goBack()
    assert.equal(page.url(), link)
    await assertUnavailable(page)
    await page.goto(link)
    await assertUnavailable(page)
    await page.getByRole('link', { name: 'Back to dashboard' }).click()
    await page.waitForURL('**/dashboard')
    await assertLibrary(page, ['Prism'])
    if (source === 'shared') await openDraft(page, source)
  })
}

test('reload and Cancel discard edits to an already saved palette', async (t) => {
  const [page] = await openTabs(t)
  const draft = drafts[0]
  await createFromDashboard(page, draft)
  const link = page.url()
  await save(page, draft)

  await assertDraft(page, link, draft)
  await nameField(page).fill('Discard on reload')
  await fillColor(page, '#123456')
  await page.reload()
  assert.equal(await nameField(page).inputValue(), draft.name)
  assert.equal(await readColor(page), draft.color)

  await nameField(page).fill('Discard on Cancel')
  await fillColor(page, '#abcdef')
  await page.getByRole('button', { name: 'Cancel', exact: true }).click()
  await page.waitForURL('**/dashboard')
  await assertLibrary(page, ['Prism', draft.name])
  await page.goBack()
  assert.equal(page.url(), link)
  assert.equal(await nameField(page).inputValue(), draft.name)
  assert.equal(await readColor(page), draft.color)
})

test('a failed Save leaves the draft available to reload and retry', async (t) => {
  const [page] = await openTabs(t)
  await createFromDashboard(page, drafts[0])
  const link = page.url()
  await page.evaluate(() => {
    const write = Storage.prototype.setItem
    Storage.prototype.setItem = function (key, value) {
      if (this === localStorage) throw new Error('The library is full.')
      return write.call(this, key, value)
    }
  })
  await page.getByRole('button', { name: 'Save palette' }).click()
  await page.getByText('The library is full.').waitFor()
  assert.equal(page.url(), link)
  await page.reload()
  assert.equal(await nameField(page).inputValue(), drafts[0].name)
  assert.equal(await readColor(page), drafts[0].color)
  await save(page, drafts[0])
})

test('a failed Delete preserves the saved palette and can be retried in the editor', async (t) => {
  const [page] = await openTabs(t)
  const draft = drafts[0]
  await createFromDashboard(page, draft)
  const link = page.url()
  await save(page, draft)
  await assertDraft(page, link, draft)

  const libraryKey = 'tonalfoundry:library:v1'
  const message = 'The library write failed.'
  const savedLibrary = await page.evaluate(
    ({ libraryKey, message }) => {
      const write = Storage.prototype.setItem
      Storage.prototype.setItem = function (key, value) {
        if (this === localStorage && key === libraryKey) {
          Storage.prototype.setItem = write
          throw new Error(message)
        }
        return write.call(this, key, value)
      }
      return localStorage.getItem(libraryKey)
    },
    { libraryKey, message },
  )
  assert.ok(savedLibrary)

  await confirmDeleteFromEditor(page)
  await page.getByText(message, { exact: true }).waitFor()
  assert.equal(page.url(), link)
  assert.equal(
    await page.evaluate((key) => localStorage.getItem(key), libraryKey),
    savedLibrary,
  )

  await confirmDeleteButton(page).click()
  await page.waitForURL('**/dashboard')
  await assertLibrary(page, ['Prism'])
  await page.reload()
  await assertLibrary(page, ['Prism'])
  await page.goto(link)
  await assertUnavailable(page)
})

test('a missing numeric palette link opens the unavailable view', async (t) => {
  const [page] = await openTabs(t)
  await page.goto(origin + '/palettes/2/edit')
  await assertUnavailable(page)
})

test('a draft can be edited and saved live with session storage blocked', async (t) => {
  const [page] = await openTabs(t)
  await page.addInitScript(() => {
    Object.defineProperty(window, 'sessionStorage', {
      get() {
        throw new DOMException('Blocked', 'SecurityError')
      },
    })
  })
  await createFromDashboard(page, drafts[0])
  await page
    .getByRole('status')
    .filter({
      hasText:
        'Your browser could not keep this draft. Save before reloading to keep your edits.',
    })
    .waitFor()
  const link = page.url()
  await save(page, drafts[0])
  await assertDraft(page, link, drafts[0])
})

test('deleting a palette leaves its stale editor unable to replace the next create', async (t) => {
  const [stale, dashboard] = await openTabs(t)
  await createFromDashboard(dashboard, drafts[0])
  const link = dashboard.url()
  await save(dashboard, drafts[0])
  await Promise.all([stale.goto(link), dashboard.goto(link)])
  await nameField(stale).fill('Stale edit')
  await deleteFromEditor(dashboard)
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
  await dashboard.getByRole('button', { name: 'Prism', exact: true }).waitFor()
  await assertDraft(dashboard, newLink, drafts[1])
  await dashboard.goto(link)
  await assertUnavailable(dashboard)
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
    await page.goto(shareLink({ name: 'Shared preview', seed: existing.seed }))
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
      (lock) => lock.name === 'tonalfoundry:library:v1',
    ),
  )
  await editor.getByRole('button', { name: 'Cancel', exact: true }).click()
  await editor.waitForURL('**/dashboard')
  await editor.getByRole('button', { name: 'Edit palette' }).click()
  await nameField(editor).fill('Another unsaved edit')
  const secondLink = editor.url()
  await gate.evaluate(async () => {
    window.releaseLibraryLock()
    await navigator.locks.request('tonalfoundry:library:v1', () => {})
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

test('begins with Prism, isolates old data and saves into the new library', async (t) => {
  const [page, other] = await openTabs(t)
  const oldKeys = [
    'tonalfoundry:palettes',
    'prismcolor:palettes',
    'tonalfoundry:palette-changes:v1',
  ]
  await page.goto(origin + '/icon.svg')
  const old = JSON.stringify([existing])
  await page.evaluate(
    ({ oldKeys, old }) => {
      for (const key of oldKeys) localStorage.setItem(key, old)
    },
    { oldKeys, old },
  )
  await page.goto(origin + '/dashboard')
  await page.getByRole('button', { name: 'Prism', exact: true }).waitFor()
  assert.deepEqual(await page.locator('aside ul button').allTextContents(), [
    'Prism',
  ])
  await createFromDashboard(page, drafts[0])
  const link = page.url()
  await save(page, drafts[0])
  assert.deepEqual(
    await page.evaluate(
      (keys) => keys.map((key) => localStorage.getItem(key)),
      oldKeys,
    ),
    oldKeys.map(() => old),
  )
  await other.goto(origin + '/dashboard')
  await other
    .getByRole('button', { name: drafts[0].name, exact: true })
    .waitFor()
  await other.getByRole('button', { name: 'Prism', exact: true }).waitFor()
  await assertDraft(other, link, drafts[0])
})
