// Diagnostic run. Separate browser task cost, DOM churn, and calls through
// the WASM bridge. Timing runs use no proxies. Run with node --import tsx.
import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import { createHash } from 'node:crypto'
const { chromium } = await import(
  process.env.PLAYWRIGHT_CORE || 'playwright-core'
)
const require = createRequire(import.meta.url)
const { seedPalette } = require('../../src/lib/palettes.ts')
const [origin = 'http://127.0.0.1:41874'] = process.argv.slice(2)
const records = Array.from({ length: 80 }, (_, i) => {
  const record = structuredClone(seedPalette)
  record.id = i + 1
  record.name = 'Library ' + (i + 1)
  if (i) record.seed[0].keys = [`oklch(52.95% 0.1609 ${(i * 41) % 360})`]
  return { record, instance: 'record-' + i }
})
const browser = await chromium.launch({ channel: 'chrome' })
const cpu = 4
try {
  const page = await browser.newPage({
    viewport: { width: 1440, height: 900 },
    colorScheme: 'light',
  })
  page.setDefaultTimeout(7000)
  const cdp = await page.context().newCDPSession(page)
  await cdp.send('Performance.enable')
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: cpu })
  const errors = []
  page.on('pageerror', (e) => errors.push(e.message))
  await page.addInitScript((entries) => {
    localStorage.setItem('tonalfoundry:library:v1', JSON.stringify(entries))
    window.stats = { added: 0, removed: 0, attributes: 0, bytes: 0, wasm: {} }
    new MutationObserver((changes) => {
      const { stats } = window
      for (const c of changes) {
        stats.added += c.addedNodes.length
        stats.removed += c.removedNodes.length
        stats.attributes += Number(c.type === 'attributes')
      }
    }).observe(document, { attributes: true, childList: true, subtree: true })
    WebAssembly.Instance = new Proxy(WebAssembly.Instance, {
      construct(target, args) {
        const instance = Reflect.construct(target, args),
          e = instance.exports
        if (!e.palette || !e.swatch) return instance
        const out = { ...e }
        for (const [name, fn] of Object.entries(e))
          if (typeof fn === 'function')
            out[name] = (...values) => {
              const s = window.stats
              s.wasm[name] = (s.wasm[name] || 0) + 1
              if (name === 'blood_alloc') s.bytes += values[0]
              return fn(...values)
            }
        return { exports: out }
      },
    })
  }, records)
  const metrics = async () =>
    Object.fromEntries(
      (await cdp.send('Performance.getMetrics')).metrics
        .filter((m) =>
          [
            'ScriptDuration',
            'TaskDuration',
            'LayoutDuration',
            'RecalcStyleDuration',
            'LayoutCount',
            'Nodes',
          ].includes(m.name),
        )
        .map((m) => [m.name, m.value]),
    )
  const start = await metrics()
  const result = { origin, chrome: browser.version(), cpu }
  const button = (name) => page.getByRole('button', { name, exact: true })
  const current = page.locator('[data-current-palette]')
  const grid = page.locator('#main [data-weight]')
  const mark = async (label, run) => {
    const prev = label === 'load' ? start : await metrics()
    await run()
    await page.evaluate(
      () =>
        new Promise((resolve) =>
          requestAnimationFrame(() => requestAnimationFrame(() => resolve())),
        ),
    )
    const next = await metrics()
    const data = await page.evaluate(() => {
      const s = window.stats
      window.stats = { added: 0, removed: 0, attributes: 0, bytes: 0, wasm: {} }
      return s
    })
    const timing = Object.fromEntries(
      Object.keys(prev).map((k) => [
        k,
        +((next[k] - prev[k]) * (k.endsWith('Duration') ? 1000 : 1)).toFixed(2),
      ]),
    )
    const colors = await grid.evaluateAll((nodes) =>
      nodes.map((n) => n.style.backgroundColor),
    )
    assert.equal(colors.length, 200)
    const sha256 = createHash('sha256')
      .update(JSON.stringify(colors))
      .digest('hex')
    result[label] = { ...timing, ...data, sha256 }
  }
  await mark('load', async () => {
    await page.goto(origin + '/dashboard')
    await grid.nth(199).waitFor()
    await page.waitForTimeout(550)
  })
  const open = () =>
    page.getByRole('combobox', { name: 'Switch palette' }).click()
  await mark('open80', open)
  const select = async (name) => {
    await page.getByRole('option', { name, exact: true }).click()
    await page.waitForFunction(
      (name) =>
        document.querySelector('[data-current-palette]')?.textContent === name,
      name,
    )
  }
  await mark('switch', () => select('Library 2'))
  await page.waitForTimeout(300)
  await mark('reopen80', open)
  await mark('return', () => select('Library 1'))
  assert.equal(await current.textContent(), 'Library 1')
  await page.waitForTimeout(550)
  const active = page.locator('[aria-pressed=true][data-weight]')
  await active.focus()
  const repeat = async (action) => {
    for (let i = 0; i < 12; i++) await action(i)
  }
  await mark('inspect12', () =>
    repeat((i) => page.keyboard.press(i % 2 ? 'ArrowLeft' : 'ArrowRight')),
  )
  const slider = page.getByLabel('Hue slider')
  await mark('edit', async () => {
    await button('Edit palette').click()
    await slider.waitFor()
    await grid.nth(199).waitFor()
  })
  await slider.focus()
  await mark('hue12', () => repeat(() => page.keyboard.press('ArrowRight')))
  await mark('rows12', () =>
    repeat((i) =>
      page
        .locator('#main [data-swatch-grid]')
        .nth(i % 2 ? 0 : 1)
        .locator('[data-weight="500"]')
        .click(),
    ),
  )
  await mark('cancel', async () => {
    await button('Cancel').click()
    await current.waitFor()
  })
  assert.equal(result.cancel.sha256, result.load.sha256)
  assert.deepEqual(errors, [])
  console.log(JSON.stringify(result))
} finally {
  await browser.close()
}
