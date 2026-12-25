// Run against a production server. Hold route responses to inspect the real
// pending state and change the library before the editor is allowed to mount.
import assert from 'node:assert/strict'
import { after, before, test } from 'node:test'
const drivers = await import(process.env.PLAYWRIGHT_CORE || 'playwright-core')
const [origin = 'http://127.0.0.1:41874', engine = 'chromium'] =
  process.argv.slice(2)
assert.ok(['chromium', 'firefox', 'webkit'].includes(engine))
const library = 'tonalfoundry:library:v1'
const saved = ['Ocean', 'Orchid', 'Clay'].map((name, i) => ({
  record: {
    id: i + 1,
    name,
    seed: [
      {
        index: 4,
        semantic: name,
        keys: [['#2676b1', '#bb1177', '#cd7f52'][i]],
      },
    ],
  },
  instance: 'saved-' + i,
}))
const button = (p, name) => p.getByRole('button', { name, exact: true })
const nameField = (p) =>
  p.getByRole('textbox', { name: 'Palette name', exact: true })
const drafts = (p) =>
  p.evaluate(() =>
    Object.keys(sessionStorage).filter((k) =>
      k.startsWith('tonalfoundry:palette-draft:'),
    ),
  )
const colors = (p) =>
  p
    .locator('#main [data-weight]')
    .evaluateAll((cells) => cells.map((c) => c.style.backgroundColor))
let browser
before(async () => {
  browser = await drivers[engine].launch(
    engine === 'chromium' ? { channel: 'chrome' } : {},
  )
})
after(() => browser.close())

async function hold(
  t,
  {
    phone = false,
    url = '/dashboard?selected=2',
    records = saved,
    fail = false,
  } = {},
) {
  const context = await browser.newContext({
    viewport: phone
      ? { width: 390, height: 844 }
      : { width: 1440, height: 900 },
    hasTouch: phone,
    reducedMotion: phone ? 'reduce' : 'no-preference',
  })
  const page = await context.newPage()
  page.setDefaultTimeout(4500)
  const errors = [],
    requests = []
  page.on('pageerror', (e) => errors.push(e.message))
  let release
  const held = new Promise((resolve) => {
    release = resolve
  })
  t.after(async () => {
    release()
    await page.context().close()
    assert.deepEqual(errors, [])
  })
  await page.addInitScript(
    ([key, entries]) => {
      if (entries && localStorage.getItem(key) === null)
        localStorage.setItem(key, JSON.stringify(entries))
    },
    [library, records],
  )
  const leaving = url.startsWith('/palettes/')
  const destination = leaving ? '**/dashboard**' : '**/palettes/*/edit**'
  await page.route(destination, async (route) => {
    const req = route.request()
    if (req.headers().rsc === '1') {
      requests.push(new URL(req.url()).pathname)
      await held
      if (fail) return route.abort()
    }
    await route.continue()
  })
  await page.goto(origin + url)
  if (leaving) await nameField(page).waitFor()
  else await page.locator('[data-current-palette]').waitFor()
  return { page, requests, release }
}

async function waitForPrefetch(requests, id) {
  const deadline = Date.now() + 3000
  while (!requests.includes(`/palettes/${id}/edit`) && Date.now() < deadline)
    await new Promise((resolve) => setTimeout(resolve, 20))
  assert.ok(requests.includes(`/palettes/${id}/edit`))
}

test('only the selected palette prefetches, without drafts, even after switching', async (t) => {
  const { page, requests } = await hold(t)
  await waitForPrefetch(requests, 2)
  assert.deepEqual([...new Set(requests)], ['/palettes/2/edit'])
  await page.getByRole('combobox', { name: 'Switch palette' }).click()
  await page.getByRole('option', { name: 'Clay', exact: true }).click()
  await waitForPrefetch(requests, 3)
  assert.deepEqual(
    [...new Set(requests)],
    ['/palettes/2/edit', '/palettes/3/edit'],
  )
  assert.deepEqual(await drafts(page), [])
})

test('an early keyboard edit shows the real palette, then validates the current record', async (t) => {
  const { page, release } = await hold(t)
  const edit = button(page, 'Edit palette')
  const expected = await colors(page)
  const box = await edit.boundingBox()
  await edit.press('Enter')
  await page.locator('button[aria-busy="true"]').waitFor()
  const preview = page.locator('[data-editor-preview]')
  await preview.waitFor()
  assert.equal(await nameField(page).count(), 0)
  assert.equal(await button(page, 'Save palette').count(), 0)
  assert.equal(await page.getByLabel('Hue slider').count(), 0)
  assert.equal(
    await page.locator('[data-current-palette]').textContent(),
    'Orchid',
  )
  assert.deepEqual(await colors(page), expected)
  assert.deepEqual(await edit.boundingBox(), box)
  assert.deepEqual(await drafts(page), [])
  const latest = structuredClone(saved)
  latest[1].record.name = 'Newer orchid'
  latest[1].record.seed[0].keys = ['#ccaaff']
  await page.evaluate(
    ([k, rows]) => localStorage.setItem(k, JSON.stringify(rows)),
    [library, latest],
  )
  release()
  await page.waitForURL('**/palettes/2/edit')
  assert.equal(await nameField(page).inputValue(), 'Newer orchid')
  assert.notDeepEqual(await colors(page), expected)
  assert.equal(await preview.count(), 0)
  await page.goBack()
  await edit.waitFor()
  await page.goForward()
  assert.equal(await nameField(page).inputValue(), 'Newer orchid')
})

test('a saved ID replaced in another tab never opens the stale editor', async (t) => {
  const { page, release } = await hold(t)
  await button(page, 'Edit palette').click()
  await page.locator('[data-editor-preview]').waitFor()
  await page.evaluate(() => {
    window.editable = false
    new MutationObserver(() => {
      if (document.querySelector('input[aria-label="Palette name"]:enabled'))
        window.editable = true
    }).observe(document.body, { childList: true, subtree: true })
  })
  const changed = structuredClone(saved)
  changed[1].instance = 'replacement'
  const other = await page.context().newPage()
  await other.goto(origin + '/icon.svg')
  await other.evaluate(
    ([k, data]) => localStorage.setItem(k, data),
    [library, JSON.stringify(changed)],
  )
  await page.waitForFunction(
    (k) => localStorage.getItem(k).includes('replacement'),
    library,
  )
  release()
  await page.getByText(/changed or was deleted in another tab/).waitFor()
  assert.equal(await page.evaluate(() => window.editable), false)
  await button(page, 'Edit palette').waitFor()
  assert.equal(await nameField(page).count(), 0)
  assert.deepEqual(await drafts(page), [])
  assert.deepEqual(
    await page.evaluate((k) => JSON.parse(localStorage.getItem(k)), library),
    changed,
  )
})

test('touch Create starts one draft under repeated activation and can be interrupted', async (t) => {
  const { page, release } = await hold(t, { phone: true })
  const create = button(page, 'Create palette')
  const box = await create.boundingBox()
  for (let i = 0; i < 2; i++)
    await page.touchscreen.tap(box.x + box.width / 2, box.y + box.height / 2)
  await page.locator('[data-editor-preview]').waitFor()
  assert.equal((await drafts(page)).length, 1)
  assert.equal(
    await create.evaluate(
      (b) => getComputedStyle(b, '::after').transitionDuration,
    ),
    '0s',
  )
  assert.equal((await colors(page)).length, 25)
  assert.ok(
    await page.getByText('New Palette', { exact: true }).first().isVisible(),
  )
  await button(page, 'Cancel opening').tap()
  await page.locator('[data-editor-preview]').waitFor({ state: 'detached' })
  assert.deepEqual(await drafts(page), [])
  release()
  await button(page, 'Edit palette').tap()
  assert.equal(await nameField(page).inputValue(), 'Orchid')
})

test('a shared copy is staged once, can be interrupted with Escape and reopened', async (t) => {
  const shared = {
    name: 'Ocean from link',
    seed: [saved[0].record.seed[0], { ...saved[1].record.seed[0], index: 5 }],
    outputSpace: 'p3',
  }
  const url =
    '/dashboard?share=' +
    encodeURIComponent(Buffer.from(JSON.stringify(shared)).toString('base64'))
  const { page, release } = await hold(t, { url })
  const edit = button(page, 'Edit a copy')
  const expected = await colors(page)
  assert.deepEqual(await drafts(page), [])
  await edit.press('Enter')
  await page.keyboard.press('Enter')
  const preview = page.locator('[data-editor-preview]')
  await preview.waitFor()
  assert.deepEqual(await colors(page), expected)
  assert.equal((await drafts(page)).length, 1)
  assert.equal(await edit.evaluate((b) => b.matches(':focus')), true)
  await page.keyboard.press('Escape')
  await preview.waitFor({ state: 'detached' })
  assert.deepEqual(await drafts(page), [])
  assert.equal(await edit.evaluate((b) => b.matches(':focus')), true)
  await edit.press('Enter')
  await preview.waitFor()
  release()
  assert.equal(await nameField(page).inputValue(), shared.name)
  assert.deepEqual(await colors(page), expected)
  await button(page, 'Cancel').click()
  await button(page, 'Edit palette').waitFor()
  assert.deepEqual(await drafts(page), [])
  assert.deepEqual(
    await page.evaluate(
      (key) => JSON.parse(localStorage.getItem(key)),
      library,
    ),
    saved,
  )
})

test('a failed RSC navigation recovers through the document route with the draft', async (t) => {
  const { page, release, requests } = await hold(t, { fail: true })
  await button(page, 'Create palette').click()
  await page.locator('[data-editor-preview]').waitFor()
  assert.equal((await drafts(page)).length, 1)
  release()
  await page.waitForURL('**/palettes/*/edit')
  assert.ok(requests.some((path) => path.startsWith('/palettes/p-')))
  assert.equal(await nameField(page).inputValue(), 'New Palette')
  await button(page, 'Cancel').click()
  await button(page, 'Create palette').waitFor()
  assert.deepEqual(await drafts(page), [])
})

test('an invalid key remains repairable from the alternate edit action', async (t) => {
  const records = structuredClone(saved)
  records[1].record.seed[0].keys = ['#not-a-color']
  const { page, release } = await hold(t, { records })
  const action = button(page, 'Review key colors')
  await action.press('Space')
  const pending = page.locator('[data-editor-preview]')
  await pending.waitFor()
  await page.keyboard.press('Escape')
  await pending.waitFor({ state: 'detached' })
  await button(page, 'Edit palette').and(page.locator(':focus')).waitFor()
  await action.press('Space')
  await pending.waitFor()
  assert.deepEqual(await drafts(page), [])
  release()
  assert.equal(await nameField(page).inputValue(), 'Orchid')
  assert.equal(await button(page, 'Save palette').isDisabled(), true)
})

for (const action of ['Save palette', 'Cancel']) {
  test(
    action + ' holds a stable, inert editor until the dashboard arrives',
    async (t) => {
      const { page, release } = await hold(t, { url: '/palettes/2/edit' })
      const name = nameField(page)
      const expected = await colors(page)
      const trigger = button(page, action)
      const box = await trigger.boundingBox()
      await name.fill('Renamed orchid')
      await trigger.press('Enter')
      await page.locator('#main[inert]').waitFor()
      await page
        .getByRole('status')
        .filter({ hasText: 'Returning to dashboard' })
        .waitFor()
      assert.equal(await trigger.getAttribute('aria-busy'), 'true')
      assert.deepEqual(await trigger.boundingBox(), box)
      assert.deepEqual(await colors(page), expected)
      assert.equal(
        await page
          .locator('[aria-label="Palette name"]')
          .evaluate((el) => !!el.closest('[inert]')),
        true,
      )
      await page.keyboard.press('Enter')
      const after = await page.evaluate(
        (k) => JSON.parse(localStorage.getItem(k)),
        library,
      )
      assert.equal(after.length, saved.length)
      const expectedName = action === 'Cancel' ? 'Orchid' : 'Renamed orchid'
      assert.equal(after[1].record.name, expectedName)
      release()
      await button(page, 'Edit palette').waitFor()
      assert.deepEqual(
        await page.evaluate(
          (k) => JSON.parse(localStorage.getItem(k)),
          library,
        ),
        after,
      )
      await page.goBack()
      assert.equal(await name.inputValue(), expectedName)
    },
  )
}

test('the read-only preview hands all 200 swatches to the editor without a blank frame or grid shift', async (t) => {
  const { page, release } = await hold(t, { records: null, url: '/dashboard' })
  const edit = button(page, 'Edit palette')
  const box = await edit.boundingBox()
  await page.mouse.move(box.x + 10, box.y + 10)
  await page.mouse.down()
  const opacity = () =>
    edit.evaluate((b) => Number(getComputedStyle(b).opacity))
  assert.ok((await opacity()) < 1)
  await page.evaluate(() => {
    window.partial = []
    const check = () => {
      const count = document.querySelectorAll('#main [data-weight]').length
      if (count !== 200) window.partial.push(count)
      window.frame = requestAnimationFrame(check)
    }
    check()
  })
  const js = []
  page.on('request', (req) => {
    if (
      req.resourceType() === 'script' &&
      req.url().includes('/_next/static/chunks/')
    )
      js.push(req.url())
  })
  await page.mouse.up()
  const preview = page.locator('[data-editor-preview]')
  await preview.waitFor()
  await page.waitForFunction(() => {
    const b = document.querySelector('button[aria-busy=true]')
    return b && Number(getComputedStyle(b, '::after').opacity) > 0
  })
  assert.deepEqual(await edit.boundingBox(), box)
  assert.match(
    await page
      .locator('[role=status]')
      .filter({ hasText: 'Opening' })
      .first()
      .textContent(),
    /Prism/,
  )
  const geometry = async () => {
    const boxes = []
    for (const width of [320, 390, 768, 820, 1000, 1440]) {
      await page.setViewportSize({ width, height: width < 600 ? 844 : 900 })
      boxes.push(
        await page.evaluate(() => {
          const rects = [
            ...document.querySelectorAll('#main [data-weight], #main aside'),
          ].map((el) => {
            const { x, y, width, height } = el.getBoundingClientRect()
            return [x, y, width, height]
          })
          return [document.body.scrollWidth, ...rects]
        }),
      )
      assert.equal(boxes.at(-1)[0], width)
    }
    return boxes
  }
  const before = await geometry()
  const expected = await colors(page)
  release()
  assert.equal(await nameField(page).inputValue(), 'Prism')
  assert.deepEqual(await colors(page), expected)
  assert.deepEqual(await geometry(), before)
  assert.deepEqual(js, [])
  await button(page, 'Cancel').click()
  await edit.waitFor()
  const partial = await page.evaluate(() => {
    cancelAnimationFrame(window.frame)
    return window.partial
  })
  assert.deepEqual(partial, [])
})
