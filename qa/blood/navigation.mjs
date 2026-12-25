// Measure real dashboard -> Edit -> Cancel -> Edit in clean Chrome contexts.
// Only the dwell times are synthetic. Time input through live UI commits and
// the following frame. Do not count the preview or a suspended tree as usable.
import assert from 'node:assert/strict'
const { chromium } = await import(
  process.env.PLAYWRIGHT_CORE || 'playwright-core'
)
const [origin = 'http://127.0.0.1:41873'] = process.argv.slice(2)
const trials = Number(process.env.TRIALS || 7)
const modes = (process.env.MODES || 'normal,limited,immediate').split(',')
const browser = await chromium.launch({ channel: 'chrome' })
const limited = {
  offline: false,
  latency: 100,
  downloadThroughput: 1500000,
  uploadThroughput: 750000,
}
const round = (n) => +n.toFixed(1)

function observe() {
  const now = () => performance.now()
  const field = (label) =>
    document.querySelector(
      'input[aria-label="' + label + '"]:enabled:not([readonly])',
    )
  const all = () =>
    document.querySelectorAll('#main [data-swatch-grid] [data-weight]')
      .length === 200
  const elapsed = (t) => +(now() - t).toFixed(1)
  let start = 0,
    sample,
    frame
  const preview = () => {
    if (document.querySelector('[data-current-palette]') && all())
      window.dashboard = now()
    else requestAnimationFrame(preview)
  }
  requestAnimationFrame(preview)
  document.addEventListener(
    'click',
    (e) => {
      const target = e.target.closest('button')
      if (target?.textContent.trim() !== 'Edit palette') return
      start = now()
      sample = window.edit = { start: +start.toFixed(1) }
      let usable = false,
        complete = false
      function check() {
        const name = field('Palette name')
        const slider = field('Hue slider')
        const ready =
          name?.value === 'Prism' &&
          slider &&
          !slider.closest('[inert]') &&
          location.pathname === '/palettes/1/edit'
        if (!usable && ready) {
          sample.usable = elapsed(start)
          usable = true
        }
        if (!complete && ready && all()) {
          sample.complete = elapsed(start)
          complete = true
          observer.disconnect()
        }
      }
      const observer = new MutationObserver(check)
      observer.observe(document.body, {
        subtree: true,
        childList: true,
        attributes: true,
        attributeFilter: ['disabled', 'inert'],
      })
      function paint() {
        check()
        const shell = document.querySelector('[data-editor-preview]')
        const generic =
          document.querySelector('#main [role=status]')?.textContent ===
          'Loading palette…'
        const pressed =
          target.isConnected && target.getAttribute('aria-busy') === 'true'
        if (pressed) sample.pendingFrame ??= elapsed(start)
        if (shell) sample.shellFrame ??= elapsed(start)
        if (generic) sample.genericFrame ??= elapsed(start)
        if (usable) sample.usableFrame ??= elapsed(start)
        if (pressed || shell || generic || usable)
          sample.feedbackFrame ??= elapsed(start)
        if (complete) {
          sample.completeFrame = elapsed(start)
          requestAnimationFrame(() => {
            sample.nextFrame = elapsed(start)
          })
        } else frame = requestAnimationFrame(paint)
      }
      cancelAnimationFrame(frame)
      frame = requestAnimationFrame(paint)
    },
    { capture: true },
  )
}
async function run(mode) {
  const page = await browser.newPage({
    viewport: { width: 1440, height: 900 },
    colorScheme: 'light',
  })
  const errors = []
  page.on('pageerror', (e) => errors.push(e.message))
  try {
    const cdp = await page.context().newCDPSession(page)
    if (mode !== 'normal') {
      await cdp.send('Network.enable')
      await cdp.send('Network.emulateNetworkConditions', limited)
      await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 })
    }
    await page.addInitScript(observe)
    await page.goto(origin + '/dashboard', { waitUntil: 'commit' })
    await page.waitForFunction(() => window.dashboard)
    const dashboard = await page.evaluate(() => +window.dashboard.toFixed(1))
    const edit = page.getByRole('button', { name: 'Edit palette', exact: true })
    const click = async (dwell) => {
      if (dwell) await page.waitForTimeout(dwell)
      const box = await edit.boundingBox()
      assert.ok(box)
      await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2)
      await page.waitForFunction(() => window.edit?.nextFrame, null, {
        timeout: 10000,
      })
      const data = await page.evaluate(() => {
        const { start, ...sample } = window.edit
        const rsc = [],
          js = []
        for (const r of performance.getEntriesByType('resource')) {
          const path = new URL(r.name).pathname
          const times = [
            +(r.startTime - start).toFixed(1),
            +(r.responseEnd - start).toFixed(1),
            r.encodedBodySize,
          ]
          if (path === '/palettes/1/edit') rsc.push(times)
          if (path.endsWith('.js') && r.startTime >= window.dashboard - 20)
            js.push(times)
        }
        return { ...sample, start, rsc, js }
      })
      const slider = page.getByLabel('Hue slider')
      const grid = page.locator('#main [data-swatch-grid]').first()
      const before = await grid.innerHTML()
      await slider.press('ArrowRight')
      await page.waitForFunction(
        (before) =>
          document.querySelector('#main [data-swatch-grid]').innerHTML !==
          before,
        before,
      )
      return data
    }
    const cold = await click(mode === 'immediate' ? 0 : 900)
    await page.getByRole('button', { name: 'Cancel', exact: true }).click()
    await edit.waitFor()
    const warm = await click(mode === 'immediate' ? 0 : 450)
    assert.deepEqual(errors, [])
    return { dashboard, cold, warm }
  } finally {
    await page.context().close()
  }
}
try {
  console.log(
    JSON.stringify({
      chrome: browser.version(),
      origin,
      trials,
      limited,
      cpu: 4,
    }),
  )
  for (const mode of modes) {
    for (let i = 0; i < trials; i++) {
      const measurement = await run(mode)
      console.log(
        JSON.stringify({
          mode,
          i,
          ...measurement,
          firstDwell: round(measurement.cold.start - measurement.dashboard),
        }),
      )
    }
  }
} finally {
  await browser.close()
}
