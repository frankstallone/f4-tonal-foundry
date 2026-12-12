// Run against a production server. Use an installed Playwright Core and Chrome.
import { mkdir } from 'node:fs/promises'
import { join } from 'node:path'

const { chromium } = await import(
  process.env.PLAYWRIGHT_CORE || 'playwright-core'
)

const budgets = {
  readyMs: [1000, 2500],
  jsKiB: [250, 350],
  fontKiB: [50, 90],
  longestTaskMs: [100, 200],
  updateMs: [100, 200],
}

const [origin = 'http://localhost:3000', captures] = process.argv.slice(2)
const median = (values) =>
  [...values].sort((a, b) => a - b)[Math.floor(values.length / 2)]

async function measure(browser, route, capture) {
  const editor = route.includes('/edit')
  const page = await browser.newPage({
    viewport: { width: 1440, height: 900 },
    colorScheme: 'light',
  })
  try {
    const cdp = await page.context().newCDPSession(page)
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 })
    await page.addInitScript((editor) => {
      window.longTasks = []
      new PerformanceObserver((entries) => {
        window.longTasks.push(
          ...entries.getEntries().map((entry) => entry.duration),
        )
      }).observe({ type: 'longtask', buffered: true })
      function checkPreview() {
        const ready =
          document.querySelectorAll('#main [data-swatch-grid]').length === 8
        const save =
          editor &&
          Array.from(document.querySelectorAll('button')).find(
            (b) => b.textContent === 'Save palette',
          )
        if (ready && (!editor || (save && !save.disabled))) {
          requestAnimationFrame(() => {
            window.previewReady = performance.now()
          })
        } else {
          requestAnimationFrame(checkPreview)
        }
      }
      requestAnimationFrame(checkPreview)
    }, editor)
    await page.goto(origin + route)
    await page.waitForFunction(() => window.previewReady)
    await page.evaluate(() => document.fonts.ready)
    await page.waitForTimeout(500)
    const startup = await page.evaluate(() => {
      const resources = performance.getEntriesByType('resource')
      function kib(ext) {
        return (
          resources
            .filter((r) => new URL(r.name).pathname.endsWith(ext))
            .reduce((sum, r) => sum + r.encodedBodySize, 0) / 1024
        )
      }
      return {
        readyMs: window.previewReady,
        jsKiB: kib('.js'),
        fontKiB: kib('.woff2'),
        longestTaskMs: Math.max(0, ...window.longTasks),
      }
    })
    if (capture) await page.screenshot({ path: capture })
    const firstGrid = page.locator('#main [data-swatch-grid]').first()
    const before = await firstGrid.innerHTML()
    if (editor) {
      await page.getByRole('combobox', { name: 'Color format' }).click()
      await page.getByRole('option', { name: 'CSS', exact: true }).click()
    } else await page.getByRole('combobox', { name: 'Contrast' }).click()
    await page.evaluate(
      ({ editor, before }) => {
        document.addEventListener(
          editor ? 'input' : 'pointerdown',
          () => {
            const start = performance.now()
            const grid = document.querySelector('#main [data-swatch-grid]')
            const observer = new MutationObserver(() => {
              if (grid.innerHTML === before) return
              observer.disconnect()
              requestAnimationFrame(() =>
                requestAnimationFrame(() => {
                  window.editTime = performance.now() - start
                }),
              )
            })
            observer.observe(grid, {
              childList: true,
              subtree: true,
              attributes: true,
              characterData: true,
            })
          },
          { once: true, capture: true },
        )
      },
      { editor, before },
    )
    if (editor)
      await page
        .getByRole('textbox', { name: 'Key color 1', exact: true })
        .first()
        .fill('#ee1199')
    else await page.getByRole('option', { name: 'WCAG21', exact: true }).click()
    await page.waitForFunction(() => window.editTime)
    return { ...startup, updateMs: await page.evaluate(() => window.editTime) }
  } finally {
    await page.context().close()
  }
}

async function main() {
  if (captures) await mkdir(captures, { recursive: true })
  const browser = await chromium.launch({ channel: 'chrome', headless: true })
  try {
    console.log('Chrome', browser.version())
    for (const route of ['/dashboard', '/palettes/1/edit']) {
      const samples = []
      for (let run = 0; run < 5; run++) {
        const image = route.includes('/edit') ? 'editor.png' : 'dashboard.png'
        samples.push(
          await measure(
            browser,
            route,
            captures && run === 0 ? join(captures, image) : undefined,
          ),
        )
      }
      const metrics = Object.fromEntries(
        Object.keys(samples[0]).map((k) => [
          k,
          median(samples.map((s) => s[k])),
        ]),
      )
      const score = Object.entries(budgets).reduce(
        (total, [key, [full, partial]]) => {
          return (
            total + (metrics[key] <= full ? 2 : metrics[key] <= partial ? 1 : 0)
          )
        },
        0,
      )
      console.log(route, JSON.stringify({ samples, median: metrics, score }))
      if (score < 8) process.exitCode = 1
    }
  } finally {
    await browser.close()
  }
}
main().catch((error) => {
  console.error(error)
  process.exitCode = 1
})
