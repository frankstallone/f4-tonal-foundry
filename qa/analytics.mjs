// Start a production build locally, then run this script with its origin.
// Set GA_TAG_FILE to a freshly downloaded public shared tag:
// curl -fsSL 'https://www.googletagmanager.com/gtag/js?id=G-NJMVWJT1D7' -o /tmp/tonal-gtag.js
// PLAYWRIGHT_CORE and CHROME_PATH have the same meaning as in two-tab-palettes.mjs.
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { setTimeout as delay } from 'node:timers/promises'
import { after, before, test } from 'node:test'

const { chromium } = await import(
  process.env.PLAYWRIGHT_CORE || 'playwright-core'
)
const local = new URL(process.argv[2] || 'http://127.0.0.1:3000')
assert.ok(['localhost', '127.0.0.1', '[::1]'].includes(local.hostname))
const site = 'https://tonal.frankstall.one'
const alias = 'https://f4-tonal-foundry.vercel.app'
const preview = 'https://preview.example.test'
const helper = alias + '/measurement.html'
const id = 'G-NJMVWJT1D7'
const loader = 'https://www.googletagmanager.com/gtag/js?id=' + id
const tag = await readFile(process.env.GA_TAG_FILE)
let browser
before(async () => {
  browser = await chromium.launch(
    process.env.CHROME_PATH
      ? { executablePath: process.env.CHROME_PATH }
      : { channel: 'chrome' },
  )
})
after(() => browser?.close())

async function setup(t) {
  const context = await browser.newContext({
    serviceWorkers: 'block',
    storageState: {
      cookies: [],
      origins: [
        {
          origin: alias,
          localStorage: [
            {
              name: 'tonalfoundry:library:v1',
              value: JSON.stringify([
                {
                  instance: 'alias-instance-canary',
                  record: { id: 1, name: 'alias-storage-canary', seed: [] },
                },
              ]),
            },
          ],
        },
      ],
    },
  })
  context.setDefaultTimeout(12000)
  t.after(() => context.close())
  const external = []
  const frames = []
  await context.route('**/*', async (route) => {
    const request = route.request()
    const url = new URL(request.url())
    if ([site, alias, preview, local.origin].includes(url.origin)) {
      if (url.pathname === '/measurement.html')
        frames.push(await request.allHeaders())
      if (url.pathname === '/private-opener') {
        return route.fulfill({
          contentType: 'text/html',
          body: '<title>opener-title-canary</title>',
        })
      }
      const response = await route.fetch({
        url: new URL(url.pathname + url.search, local).href,
        maxRedirects: 0,
      })
      return route.fulfill({ response })
    }
    // All external requests terminate here, including tag diagnostics.
    external.push({
      url,
      body: request.postData() || '',
      headers: await request.allHeaders(),
    })
    if (url.href === loader)
      return route.fulfill({ contentType: 'application/javascript', body: tag })
    return route.fulfill({
      status: 204,
      headers: { 'access-control-allow-origin': '*' },
    })
  })
  const hits = () =>
    external
      .filter((r) => r.url.pathname === '/g/collect')
      .flatMap((r) =>
        (r.body || '').split('\n').map((line) => {
          const params = new URLSearchParams(r.url.search)
          for (const [k, v] of new URLSearchParams(line)) params.set(k, v)
          return params
        }),
      )
  const count = (name) => hits().filter((p) => p.get('en') === name).length
  async function waitForCount(name, expected) {
    for (let i = 0; i < 100 && count(name) < expected; i++) await delay(100)
    assert.equal(count(name), expected, name)
  }
  return { context, external, frames, hits, count, waitForCount }
}

async function copy(page, menu) {
  await page.getByRole('button', { name: menu, exact: true }).click()
  if (menu === 'More palette actions') {
    await page.getByRole('menuitem', { name: 'Share', exact: true }).hover()
  }
  await page.getByRole('menuitem', { name: 'Copy share link' }).click()
}

test('real GA requests contain only public page classes during private palette flows', async (t) => {
  const { context, external, frames, hits, count, waitForCount } =
    await setup(t)
  const opener = await context.newPage()
  await opener.goto(site + '/private-opener?from=opener-query-canary')
  const payload = {
    name: 'palette-name-canary',
    outputSpace: 'p3',
    seed: [{ index: 1, semantic: 'scale-seed-canary', keys: ['#8163ba'] }],
  }
  const encoded = Buffer.from(JSON.stringify(payload)).toString('base64')
  const target =
    site +
    '/dashboard?share=' +
    encodeURIComponent(encoded) +
    '&q=search-canary#hash-canary'
  const popup = opener.waitForEvent('popup')
  await opener.evaluate((url) => window.open(url, '_blank'), target)
  const page = await popup
  await page.getByRole('button', { name: payload.name, exact: true }).waitFor()
  assert.match(
    await page.evaluate(() => document.referrer),
    /opener-query-canary/,
  )
  await waitForCount('page_view', 1)
  const frame = page.frames().find((f) => f.url() === helper)
  assert.ok(frame)
  assert.deepEqual(
    await frame.evaluate(() => {
      let parentReadable
      try {
        parentReadable = !!parent.document
      } catch {
        parentReadable = false
      }
      return [
        window.credentialless,
        document.referrer,
        parentReadable,
        localStorage.getItem('tonalfoundry:library:v1'),
      ]
    }),
    [true, '', false, null],
  )
  await page.evaluate(() => {
    document.title = 'document-title-canary'
  })
  await context.grantPermissions(['clipboard-read', 'clipboard-write'], {
    origin: site,
  })
  // Real successful dashboard copy and a rejected copy in the editor.
  await copy(page, 'Export')
  await waitForCount('share_link_copied', 1)
  const copied = await page.evaluate(() => navigator.clipboard.readText())
  assert.match(copied, /dashboard\?share=/)
  await page.getByRole('button', { name: 'Edit palette' }).click()
  const name = page.getByRole('textbox', { name: 'Palette name', exact: true })
  assert.equal(await name.inputValue(), payload.name)
  await waitForCount('page_view', 2)
  assert.equal(count('palette_started'), 0)
  const sharedId = new URL(page.url()).pathname.split('/')[2]
  await page.evaluate(() => {
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: {
        writeText: async () => {
          throw new Error('clipboard-error-canary')
        },
      },
    })
  })
  const prompt = page.waitForEvent('dialog').then(async (dialog) => {
    assert.equal(dialog.type(), 'prompt')
    await dialog.dismiss()
  })
  await copy(page, 'More palette actions')
  await prompt
  assert.equal(
    await frame.evaluate(
      () =>
        window.dataLayer.filter(
          (entry) => entry[0] === 'event' && entry[1] === 'share_link_copied',
        ).length,
    ),
    1,
  )
  await page.evaluate(() => {
    delete navigator.clipboard
  })
  await copy(page, 'More palette actions')
  await waitForCount('share_link_copied', 2)
  // Cancel the shared draft and create a new palette.
  await page.getByRole('button', { name: 'Cancel', exact: true }).click()
  await waitForCount('page_view', 3)
  await page.getByRole('button', { name: 'Create palette' }).click()
  await name.fill('edited-name-canary')
  await waitForCount('palette_started', 1)
  await waitForCount('page_view', 4)
  const newId = new URL(page.url()).pathname.split('/')[2]
  await page.reload()
  assert.equal(await name.inputValue(), 'edited-name-canary')
  await waitForCount('page_view', 5)
  await page.evaluate(() => {
    const write = Storage.prototype.setItem
    Storage.prototype.setItem = function (key, value) {
      if (this === localStorage && key === 'tonalfoundry:library:v1') {
        Storage.prototype.setItem = write
        throw new Error('storage-error-canary')
      }
      return write.call(this, key, value)
    }
  })
  const save = page.getByRole('button', { name: 'Save palette' })
  await save.click()
  await page.getByText('storage-error-canary', { exact: true }).waitFor()
  assert.equal(count('palette_saved'), 0)
  const reloadedFrame = page.frames().find((f) => f.url() === helper)
  assert.equal(
    await reloadedFrame.evaluate(() =>
      window.dataLayer.some(
        (entry) => entry[0] === 'event' && entry[1] === 'palette_saved',
      ),
    ),
    false,
  )
  await save.click()
  await page.waitForURL('**/dashboard?selected=*')
  await waitForCount('palette_saved', 1)
  await waitForCount('page_view', 6)
  await page.getByRole('button', { name: 'Edit palette' }).click()
  assert.equal(await name.inputValue(), 'edited-name-canary')
  await waitForCount('page_view', 7)
  await save.click()
  await waitForCount('palette_saved', 2)
  await waitForCount('page_view', 8)
  assert.equal(count('palette_started'), 1)
  assert.equal(count('share_link_copied'), 2)
  // Native History API and noisy page content never reach enhanced measurement.
  await page.evaluate(() => {
    history.replaceState(
      history.state,
      '',
      '?selected=query-only-canary#fragment-canary',
    )
    window.scrollTo(0, document.body.scrollHeight)
  })
  await delay(1200)
  const raw = JSON.stringify(external).toLowerCase()
  for (const secret of [
    payload.name,
    payload.seed[0].semantic,
    '8163ba',
    encoded,
    sharedId,
    newId,
    new URL(copied).searchParams.get('share'),
    'canary',
    '?share=',
    'share%3d',
  ]) {
    assert.ok(
      !raw.includes(secret.toLowerCase()),
      'private input in analytics transport',
    )
  }
  assert.equal(count('page_view'), 8)
  for (const { headers } of [
    ...external,
    ...frames.map((headers) => ({ headers })),
  ]) {
    assert.equal(headers.referer, undefined)
  }
  const allowed = [
    'page_view',
    'palette_started',
    'palette_saved',
    'share_link_copied',
    'user_engagement',
  ]
  for (const params of hits()) {
    assert.ok(allowed.includes(params.get('en')), params.get('en'))
    assert.equal(params.get('tid'), id)
    assert.ok(
      [site + '/', site + '/dashboard', site + '/palettes/edit'].includes(
        params.get('dl'),
      ),
    )
    assert.equal(params.get('dt'), 'Tonal Foundry')
    assert.ok(!params.get('dr'))
  }
  assert.deepEqual(
    hits()
      .filter((p) => p.get('en') === 'share_link_copied')
      .map((p) => p.get('dl')),
    [site + '/dashboard', site + '/palettes/edit'],
  )
})

for (const [label, destination, mode] of [
  ['preview', preview, ''],
  ['provider alias', alias, ''],
  ['localhost', local.origin, ''],
  ['unsupported browser', site, 'unsupported'],
  ['site opt-out', site, 'optout'],
]) {
  test(label + ' never initializes analytics', async (t) => {
    const { context, external, frames } = await setup(t)
    if (mode === 'unsupported')
      await context.addInitScript(() => {
        delete HTMLIFrameElement.prototype.credentialless
      })
    if (mode === 'optout')
      await context.addInitScript(() => {
        window['ga-disable-G-NJMVWJT1D7'] = true
      })
    const page = await context.newPage()
    await page.goto(destination + '/dashboard?q=private')
    await page.getByRole('button', { name: 'Create palette' }).click()
    await page.getByRole('button', { name: 'Save palette' }).click()
    await page.waitForURL('**/dashboard?selected=*')
    assert.equal(frames.length, 0)
    assert.equal(external.length, 0)
  })
}
test('direct visits to the helper never load the tag', async (t) => {
  const { context, external } = await setup(t)
  const page = await context.newPage()
  for (const url of [
    helper,
    helper + '?q=private#payload',
    site + '/measurement.html',
  ]) {
    await page.goto(url)
    await page.evaluate(() =>
      window.postMessage({ name: 'page_view', page: 'dashboard' }, '*'),
    )
  }
  assert.equal(external.length, 0)
})

test('helper rejects other embedders, noncanonical URLs and noncredentialless frames', async (t) => {
  const { context, external } = await setup(t)
  for (const [origin, url, credentialless] of [
    [preview, helper, true],
    [site, helper + '?q=embed-query-canary#embed-hash-canary', true],
    [site, helper, false],
  ]) {
    const page = await context.newPage()
    await page.goto(origin + '/private-opener')
    await page.evaluate(
      async ({ url, credentialless, alias }) => {
        const frame = document.createElement('iframe')
        frame.referrerPolicy = 'no-referrer'
        frame.credentialless = credentialless
        frame.sandbox = 'allow-scripts allow-same-origin'
        frame.src = url
        const loaded = new Promise((resolve) => {
          frame.onload = resolve
        })
        document.body.append(frame)
        await loaded
        frame.contentWindow.postMessage(
          { name: 'page_view', page: 'dashboard' },
          alias,
        )
      },
      { url, credentialless, alias },
    )
    await delay(150)
    await page.close()
  }
  assert.equal(external.length, 0)
})
