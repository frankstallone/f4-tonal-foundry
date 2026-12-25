import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
const { chromium } = await import(
  process.env.PLAYWRIGHT_CORE || 'playwright-core'
)
const [origin = 'http://127.0.0.1:41873'] = process.argv.slice(2)
const browser = await chromium.launch({ channel: 'chrome', headless: true })
try {
  const page = await browser.newPage({
    viewport: { width: 1440, height: 900 },
    colorScheme: 'light',
  })
  const errors = []
  page.on('pageerror', (e) => errors.push(e.message))
  const cdp = await page.context().newCDPSession(page)
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 })
  await page.goto(origin + '/palettes/1/edit')
  await page.locator('#main [data-swatch-grid]').nth(7).waitFor()
  const slider = page.getByLabel('Hue slider')
  await slider.waitFor()
  await page.evaluate(async () => {
    await document.fonts.ready
    const grid = document.querySelector('#main [data-swatch-grid]')
    const colors = () =>
      Array.from(
        grid.querySelectorAll('[data-weight]'),
        (s) => s.style.backgroundColor,
      ).join('|')
    window.colors = colors
    window.changes = []
    document.addEventListener(
      'input',
      (e) => {
        if (
          !['Hue slider', 'Key color 1'].includes(
            e.target.getAttribute('aria-label'),
          )
        )
          return
        const start = performance.now()
        const before = colors()
        const observer = new MutationObserver(() => {
          const after = colors()
          if (after === before) return
          const gridMs = performance.now() - start
          observer.disconnect()
          requestAnimationFrame(() =>
            requestAnimationFrame(() =>
              window.changes.push({
                gridMs,
                paintMs: performance.now() - start,
                after,
              }),
            ),
          )
        })
        observer.observe(grid, {
          subtree: true,
          childList: true,
          attributes: true,
          attributeFilter: ['style'],
        })
      },
      true,
    )
  })
  const result = {
    chrome: browser.version(),
    rate: 4,
    warmups: 15,
    samples: 45,
  }
  for (const name of ['hue', 'css', 'drag']) {
    if (name === 'css') {
      await page.getByRole('combobox', { name: 'Color format' }).click()
      await page.getByRole('option', { name: 'CSS', exact: true }).click()
    } else await slider.focus()
    const input = page
      .getByRole('textbox', { name: 'Key color 1', exact: true })
      .first()
    await page.evaluate(() => {
      window.changes = []
    })
    const box = await slider.boundingBox()
    // Hold the mouse down and sample once per visible update. Waiting
    // for the two frames prevents a faster engine getting more events.
    for (let i = 0; i < 60; i++) {
      if (name === 'hue') await page.keyboard.press('ArrowRight')
      else if (name === 'drag') {
        assert.ok(box && box.width > 100)
        await page.mouse.move(
          box.x + box.width * (0.1 + (0.8 * i) / 59),
          box.y + box.height / 2,
        )
        if (!i) await page.mouse.down()
      } else
        await input.fill(
          [
            '#ee1199',
            '#035ef9',
            'color(display-p3 1 0.25 0)',
            'oklch(52.95% 0.1609 244.63)',
          ][i % 4],
        )
      await page.waitForFunction((n) => window.changes.length === n, i + 1, {
        timeout: 5000,
      })
    }
    if (name === 'drag') await page.mouse.up()
    const records = await page.evaluate(() => window.changes)
    assert.equal(records[0].after.split('|').length, 25)
    const times = records.slice(15)
    result[name] = {
      colorsSha256: createHash('sha256')
        .update(JSON.stringify(records.map((s) => s.after)))
        .digest('hex'),
      gridMs: times.map((s) => s.gridMs),
      paintMs: times.map((s) => s.paintMs),
    }
  }
  assert.deepEqual(errors, [])
  console.log(JSON.stringify(result, null, 2))
} finally {
  await browser.close()
}
