// Verify an explicit Blood deployment with disposable browser storage. Run
// separately from timings. The proxies below add measurement overhead.
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { resolve } from 'node:path'
import { readImage } from '../../scripts/blood-image.mjs'
import { coast } from './coast.mjs'
const { chromium } = await import(
  process.env.PLAYWRIGHT_CORE || 'playwright-core'
)
const { origin, hostname, protocol } = new URL(process.argv[2])
assert.ok(
  ['localhost', '127.0.0.1'].includes(hostname) ||
    (protocol === 'https:' &&
      (origin === 'https://tonal.frankstall.one' ||
        /^f4-tonal-foundry-[a-z0-9]+-frankstallonedevs-projects\.vercel\.app$/.test(
          hostname,
        ))),
)
const hash = (data) => createHash('sha256').update(data).digest('hex')
const wasm = hash(readImage())
assert.ok(process.argv[3], 'Pass a packed TypeScript reference checkout')
const ref = resolve(process.argv[3])
assert.notEqual(ref, resolve('.'))
const body = JSON.stringify(coast)
const reference = JSON.parse(
  execFileSync(
    process.execPath,
    ['packages/tonal-foundry/bin/tonal-foundry.mjs', '-'],
    { cwd: ref, input: body, encoding: 'utf8' },
  ),
)
const response = await fetch(origin + '/api/v1/palettes', {
  method: 'POST',
  headers: { 'Content-Type': 'application/json' },
  body,
  redirect: 'error',
})
assert.equal(response.status, 200)
const output = await response.text()
assert.equal(output, JSON.stringify(reference))
const browser = await chromium.launch({ channel: 'chrome' })
const actions = []
try {
  for (const width of [1440, 390]) {
    const mobile = width < 600
    const page = await browser.newPage({
      viewport: { width, height: mobile ? 844 : 900 },
      hasTouch: mobile,
      reducedMotion: mobile ? 'reduce' : 'no-preference',
    })
    const errors = []
    page.on('pageerror', (e) => errors.push(e.message))
    page.setDefaultTimeout(12000)
    await page.addInitScript(() => {
      window.calls = 0
      WebAssembly.Module = new Proxy(WebAssembly.Module, {
        construct(target, args) {
          const compiled = Reflect.construct(target, args)
          if (target.exports(compiled).some((x) => x.name === 'palette'))
            window.image = crypto.subtle
              .digest('SHA-256', args[0])
              .then((bytes) =>
                Array.from(new Uint8Array(bytes), (b) =>
                  b.toString(16).padStart(2, '0'),
                ).join(''),
              )
          return compiled
        },
      })
      WebAssembly.Instance = new Proxy(WebAssembly.Instance, {
        construct(target, args) {
          const instance = Reflect.construct(target, args)
          const e = instance.exports
          if (!e.palette || !e.swatch) return instance
          return {
            exports: {
              ...e,
              palette(...values) {
                window.calls++
                return e.palette(...values)
              },
            },
          }
        },
      })
    })
    const click = async (name) => {
      const b = page.getByRole('button', { name, exact: true })
      if (mobile) await b.tap()
      else await b.click()
    }
    const count = () => page.evaluate(() => window.calls)
    const swatches = page.locator('#main [data-swatch-grid] [data-weight]')
    const colors = () =>
      swatches.evaluateAll((nodes) => nodes.map((n) => n.style.backgroundColor))
    const name = page.getByLabel('Palette name', { exact: true })
    await page.goto(origin + '/dashboard')
    await swatches.nth(199).waitFor()
    assert.equal(await page.evaluate(() => window.image), wasm)
    const initial = await colors()
    const dashboard = await count()
    assert.ok(dashboard > 0)
    await click('Edit palette')
    await page.waitForURL('**/palettes/1/edit')
    assert.equal(await name.inputValue(), 'Prism')
    assert.deepEqual(await colors(), initial)
    const editor = await count()
    if (mobile) await click('Inspect swatch')
    await page.getByLabel('Hue slider').waitFor()
    await page.getByLabel('Hue slider').press('ArrowRight')
    await page.waitForFunction((prior) => window.calls > prior, editor)
    const edited = await count()
    assert.ok(edited > editor)
    if (mobile) await click('Back to scales')
    await name.fill('Preview check')
    await click('Save palette')
    await page.waitForURL('**/dashboard?selected=1')
    await swatches.nth(199).waitFor()
    const saved = await colors()
    assert.notDeepEqual(saved, initial)
    assert.equal(
      await page.locator('[data-current-palette]').textContent(),
      'Preview check',
    )
    await click('Edit palette')
    assert.equal(await name.inputValue(), 'Preview check')
    assert.deepEqual(await colors(), saved)
    await click('Cancel')
    await page.waitForURL('**/dashboard')
    await swatches.nth(199).waitFor()
    assert.deepEqual(await colors(), saved)
    assert.deepEqual(errors, [])
    actions.push({
      width,
      dashboard,
      editor,
      edited,
      saved: hash(JSON.stringify(saved)),
    })
    await page.close()
  }
  console.log(
    JSON.stringify({
      origin,
      chrome: browser.version(),
      wasm,
      api: hash(output),
      actions,
    }),
  )
} finally {
  await browser.close()
}
