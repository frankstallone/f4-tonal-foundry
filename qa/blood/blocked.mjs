// Add a restrictive response policy in a disposable Chrome profile only.
// Keep the browser's normal security settings and the server unchanged.
import { createHash } from 'node:crypto'
import assert from 'node:assert/strict'
const { chromium } = await import(
  process.env.PLAYWRIGHT_CORE || 'playwright-core'
)
const [
  reference = 'http://127.0.0.1:41873',
  candidate = 'http://127.0.0.1:41874',
] = process.argv.slice(2)
const key = 'tonalfoundry:library:v1'
const edit = '/palettes/1/edit'
const digest = (s) => createHash('sha256').update(s).digest('hex')
const browser = await chromium.launch({ channel: 'chrome' })
async function restricted(route) {
  const response = await route.fetch()
  const headers = response.headers()
  const csp = 'content-security-policy'
  headers[csp] = [headers[csp], "script-src 'self' 'unsafe-inline'"]
    .filter(Boolean)
    .join(', ')
  await route.fulfill({ response, headers })
}
async function exercise(url, blood) {
  const origin = new URL(url)
  assert.ok(['127.0.0.1', 'localhost', '[::1]'].includes(origin.hostname))
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } })
  page.setDefaultTimeout(8000)
  const errors = []
  page.on('pageerror', (e) => errors.push(e.message))
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text())
  })
  const cells = page.locator('#main [data-swatch-grid] [data-weight]')
  const stored = () => page.evaluate((k) => localStorage.getItem(k), key)
  const colors = () =>
    cells.evaluateAll((nodes) => nodes.map((n) => n.style.backgroundColor))
  try {
    await page.goto(url + edit)
    await cells.nth(199).waitFor()
    const initial = await colors()
    await page.getByLabel('Hue slider').press('ArrowRight')
    await page.getByRole('button', { name: 'Save palette' }).click()
    await page.waitForURL('**/dashboard?selected=*')
    const saved = await stored()
    assert.ok(saved)
    await page.goto(url + edit)
    await cells.nth(199).waitFor()
    const expected = await colors()
    assert.equal(expected.length, 200)
    assert.notDeepEqual(expected, initial)
    await page.addInitScript(() => {
      window.blockedWasm = false
      document.addEventListener('securitypolicyviolation', (e) => {
        if (e.blockedURI === 'wasm-eval') window.blockedWasm = true
      })
    })
    const target = url + edit
    await page.route(target, restricted)
    await page.reload()
    if (blood) {
      await page.waitForFunction(() => window.blockedWasm)
      await page.getByText('This view couldn’t load', { exact: true }).waitFor()
    } else await cells.nth(199).waitFor()
    const blocked = await page.evaluate(() => window.blockedWasm)
    const count = await cells.count()
    const body = await page.locator('body').innerText()
    const diagnostic = errors.some((m) =>
      m.includes('experimental Blood engine requires working WebAssembly'),
    )
    assert.equal(blocked, blood)
    assert.equal(diagnostic, blood)
    assert.equal(count, blood ? 0 : 200)
    assert.equal(await stored(), saved)
    if (!blood) assert.deepEqual(await colors(), expected)
    await page.unroute(target, restricted)
    await page.reload()
    await cells.nth(199).waitFor()
    assert.deepEqual(await colors(), expected)
    assert.equal(await stored(), saved)
    return {
      blocked,
      count,
      diagnostic,
      recoveryVisible: body.includes('This view couldn’t load'),
      library: digest(saved),
      reopened: digest(JSON.stringify(expected)),
      ...(blood ? { visibleText: body.slice(0, 240) } : {}),
    }
  } finally {
    await page.context().close()
  }
}
try {
  const a = await exercise(reference, false)
  const b = await exercise(candidate, true)
  assert.equal(a.library, b.library)
  assert.equal(a.reopened, b.reopened)
  console.log(
    JSON.stringify(
      { chrome: browser.version(), reference: a, blood: b },
      null,
      2,
    ),
  )
} finally {
  await browser.close()
}
