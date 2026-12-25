// From a focused dashboard swatch, alternate arrow keys. In the editor,
// switch scales using real pointer clicks while keeping the same weight.
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
const { chromium } = await import(
  process.env.PLAYWRIGHT_CORE || 'playwright-core'
)
const [origin = 'http://127.0.0.1:41874'] = process.argv.slice(2)
const browser = await chromium.launch({ channel: 'chrome' })
const warmups = 15,
  samples = 45,
  rate = 4
const result = { origin, chrome: browser.version(), warmups, samples, rate }
try {
  for (const kind of ['inspect', 'scale']) {
    const page = await browser.newPage({
      viewport: { width: 1440, height: 900 },
      colorScheme: 'light',
    })
    const errors = []
    page.on('pageerror', (e) => errors.push(e.message))
    const cdp = await page.context().newCDPSession(page)
    await cdp.send('Emulation.setCPUThrottlingRate', { rate })
    const dashboard = kind === 'inspect'
    await page.goto(origin + (dashboard ? '/dashboard' : '/palettes/1/edit'))
    const cells = page.locator('#main [data-weight]')
    await cells.nth(199).waitFor()
    const read = () =>
      cells.evaluateAll((nodes) => nodes.map((n) => n.style.backgroundColor))
    const colors = await read()
    const selected = page.locator('#main [data-weight][aria-pressed=true]')
    const targets = []
    if (dashboard) await selected.focus()
    else
      for (const n of [1, 0]) {
        const box = await page
          .locator('#main [data-swatch-grid]')
          .nth(n)
          .locator('[data-weight="500"]')
          .boundingBox()
        targets.push([box.x + box.width / 2, box.y + box.height / 2])
      }
    await page.waitForTimeout(500)
    await page.evaluate((dashboard) => {
      window.picks = []
      document.addEventListener(
        dashboard ? 'keydown' : 'click',
        () => {
          const start = performance.now()
          const previous = document.querySelector(
            '#main [data-weight][aria-pressed=true]',
          )
          const observer = new MutationObserver(() => {
            const current = document.querySelector(
              '#main [data-weight][aria-pressed=true]',
            )
            if (!current || current === previous) return
            const gridMs = performance.now() - start
            observer.disconnect()
            requestAnimationFrame(() =>
              requestAnimationFrame(() => {
                const paintMs = performance.now() - start
                const active = document.querySelector(
                  '#main [data-weight][aria-pressed=true]',
                )
                window.picks.push({
                  gridMs,
                  paintMs,
                  label: active.getAttribute('aria-label'),
                })
              }),
            )
          })
          observer.observe(document.getElementById('main'), {
            subtree: true,
            attributes: true,
            attributeFilter: ['aria-pressed'],
          })
        },
        true,
      )
    }, dashboard)
    for (let i = 0; i < warmups + samples; i++) {
      if (dashboard)
        await page.keyboard.press(i % 2 ? 'ArrowLeft' : 'ArrowRight')
      else await page.mouse.click(...targets[i % 2])
      await page.waitForFunction((n) => window.picks.length === n, i + 1, {
        timeout: 4000,
      })
    }
    const rows = await page.evaluate(() => window.picks)
    for (const [i, row] of rows.entries()) {
      const expected = dashboard
        ? i % 2
          ? 'primary 550'
          : 'primary 600'
        : i % 2
          ? 'primary 500'
          : 'secondary 500'
      assert.ok(row.label.toLowerCase().startsWith(expected), row.label)
    }
    assert.deepEqual(await read(), colors)
    assert.deepEqual(errors, [])
    const times = rows.slice(warmups)
    result[kind] = {
      sha256: createHash('sha256')
        .update(JSON.stringify([colors, rows.map((r) => r.label)]))
        .digest('hex'),
      gridMs: times.map((r) => r.gridMs),
      paintMs: times.map((r) => r.paintMs),
    }
    await page.close()
  }
  console.log(JSON.stringify(result))
} finally {
  await browser.close()
}
