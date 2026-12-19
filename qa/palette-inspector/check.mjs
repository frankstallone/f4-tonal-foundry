// Start a production server, then run node qa/palette-inspector/check.mjs [origin].
import assert from 'node:assert/strict'
import { after, before, test } from 'node:test'

const { chromium } = await import(
  process.env.PLAYWRIGHT_CORE || 'playwright-core'
)
const [origin = 'http://localhost:3000'] = process.argv.slice(2)
const editor = origin + '/palettes/1/edit'
let browser
before(async () => {
  browser = await chromium.launch(
    process.env.CHROME_PATH
      ? { executablePath: process.env.CHROME_PATH }
      : { channel: 'chrome' },
  )
})
after(() => browser?.close())

async function open(t, phone = false) {
  const page = await browser.newPage({
    viewport: phone
      ? { width: 390, height: 844 }
      : { width: 1600, height: 900 },
    hasTouch: phone,
    colorScheme: 'light',
  })
  const errors = []
  page.on('pageerror', (error) => errors.push(error.message))
  page.setDefaultTimeout(6000)
  t.after(async () => {
    await page.context().close()
    assert.deepEqual(errors, [])
  })
  await page.goto(editor)
  await page.locator('[data-weight]').nth(199).waitFor()
  return page
}

const button = (page, name) => page.getByRole('button', { name, exact: true })
const group = (page, name) =>
  page.getByRole('group', { name: name + ' swatches' })
const guide = (page) =>
  page.getByRole('region', { name: 'Tonal category chart' })
const selected = (page) => page.locator('[aria-pressed=true][data-weight]')
async function choose(page, name, value) {
  await page.getByRole('combobox', { name, exact: true }).click()
  await page.getByRole('option', { name: value, exact: true }).click()
}

// Measure actual layout after resizing. Each swatch must share a center
// with its ruler label and, while analyzing, its chroma point.
async function checkLayout(page, width, height, vertical = false) {
  await page.setViewportSize({ width, height })
  const { ruler, cells, points, targets, guideBelow, overflow } =
    await page.evaluate((vertical) => {
      const center = (node) => {
        const r = node.getBoundingClientRect()
        return vertical ? r.top + r.height / 2 : r.left + r.width / 2
      }
      const centers = (selector) =>
        Array.from(document.querySelectorAll(selector), center)
      const chart = document.querySelector(
        '[aria-label="Tonal category chart"]',
      )
      const top = chart.getBoundingClientRect().top
      return {
        guideBelow: Array.from(
          document.querySelectorAll('[data-weight]'),
        ).every((el) => el.getBoundingClientRect().bottom <= top),
        targets: vertical
          ? []
          : centers('[aria-label="Tonal category chart"] small'),
        ruler: centers('span[title^="Equinox weight "]'),
        cells: centers('button[data-weight]'),
        points: centers('section[aria-label="Chroma by weight"] button'),
        overflow: document.documentElement.scrollWidth > innerWidth,
      }
    }, vertical)
  assert.equal(overflow, false)
  assert.ok(guideBelow, 'Guide must follow all scales at ' + width)
  if (!vertical) assert.equal(targets.length, 25)
  assert.equal(ruler.length, 25)
  assert.equal(cells.length, 200)
  assert.ok(ruler[0] > 0 && ruler.at(-1) < (vertical ? height : width))
  assert.ok(ruler.every((v, i) => i === 0 || v > ruler[i - 1]))
  if (points.length) assert.equal(points.length, 25)
  for (const [i, c] of [...cells, ...points, ...targets].entries())
    assert.ok(
      Math.abs(c - ruler[i % ruler.length]) < 1,
      'Misaligned swatch, target or point at ' + width + 'px',
    )
}

test('Prism matches the dashboard, including all 200 colors and the Primary 550 measurements', async (t) => {
  const page = await open(t)
  const colors = await page
    .locator('button[data-weight]')
    .evaluateAll((cells) => cells.map((c) => c.style.backgroundColor))
  assert.equal(await selected(page).getAttribute('data-weight'), '550')
  assert.ok(await page.getByText('Weight', { exact: true }).isVisible())
  const metrics = await page
    .getByRole('complementary', { name: 'Swatch inspector' })
    .innerText()
  for (const value of ['45.60', '5.26:1', '#0070C1', 'Outside sRGB'])
    assert.ok(metrics.includes(value))
  for (const [width, height] of [
    [1000, 720],
    [1024, 768],
    [1280, 800],
    [1600, 900],
  ])
    await checkLayout(page, width, height)
  await button(page, 'Chroma').click()
  await checkLayout(page, 1280, 800)
  await checkLayout(page, 1600, 900)
  assert.match(await page.locator('aside').innerText(), /3\.99:1/)
  const peak = button(page, 'Equinox weight 550 · Chroma 0.1609')
  assert.equal(await peak.getAttribute('aria-pressed'), 'true')
  await peak.press('ArrowRight')
  assert.equal(await selected(page).getAttribute('data-weight'), '600')
  assert.equal(
    await guide(page).locator('small[data-selected=true]').innerText(),
    '40',
  )
  assert.match(await selected(page).getAttribute('title'), /Generated swatch/)
  assert.equal(
    await page.getByRole('combobox', { name: 'Selected swatch' }).innerText(),
    'Generated swatch',
  )
  await selected(page).press('Home')
  assert.equal(await selected(page).getAttribute('data-weight'), '000')
  assert.equal(
    await page.getByRole('combobox', { name: 'Selected swatch' }).innerText(),
    'Locked endpoint',
  )
  assert.equal(await button(page, 'Use as key').count(), 0)
  await choose(page, 'Color format', 'CSS')
  assert.ok(
    await page.getByRole('textbox', { name: 'Swatch CSS value' }).isVisible(),
  )
  await page.goto(origin + '/dashboard')
  const dashboard = page.locator('#main [data-swatch-grid] > button')
  await dashboard.nth(199).waitFor()
  assert.deepEqual(
    colors,
    await dashboard.evaluateAll((cells) =>
      cells.map((c) => c.style.backgroundColor),
    ),
  )
})

test('edit a key, promote a swatch and repair invalid CSS before saving', async (t) => {
  const page = await open(t)
  await page.getByLabel('Hue slider').press('ArrowRight')
  assert.equal(
    await page.getByRole('textbox', { name: 'Hue', exact: true }).inputValue(),
    '244.70°',
  )
  const l = page.getByRole('textbox', { name: 'Lightness', exact: true })
  await l.fill('74')
  await l.press('Enter')
  assert.notEqual(await selected(page).getAttribute('data-weight'), '550')
  await group(page, 'primary').locator('[data-weight="750"]').click()
  await button(page, 'Use as key').click()
  await choose(page, 'Color format', 'CSS')
  const key = page.getByLabel('Key color 2', { exact: true })
  const validPosition = await key.boundingBox()
  await key.fill('oklch(')
  assert.equal((await key.boundingBox()).y, validPosition.y)
  assert.ok(await guide(page).isVisible())
  assert.equal(
    await guide(page).locator('small[data-selected=true]').count(),
    0,
  )
  assert.ok(
    await page
      .getByRole('complementary', { name: 'Key inspector' })
      .isVisible(),
  )
  assert.ok(await button(page, 'Save palette').isDisabled())
  assert.ok(await button(page, 'Export').isDisabled())
  await key.fill('#123456')
  await button(page, 'Save palette').click()
  await page.waitForURL('**/dashboard?selected=1')
  await button(page, 'Edit palette').click()
  await choose(page, 'Selected key', 'Key 2')
  await choose(page, 'Color format', 'CSS')
  assert.equal(await key.inputValue(), '#123456')
  await button(page, 'Remove key').click()
  await button(page.getByRole('alertdialog'), 'Remove key').click()
  await page.getByRole('alertdialog').waitFor({ state: 'hidden' })
  assert.equal(await page.getByLabel('Selected key').count(), 0)
})

test('drag and menu actions move the same scale and retain its selected key', async (t) => {
  const page = await open(t)
  const grip = button(page, 'Manage primary scale')
  const index = () =>
    page
      .getByLabel('Scale name', { exact: true })
      .evaluateAll((fields) => fields.findIndex((f) => f.value === 'primary'))
  await grip.dragTo(group(page, 'positive'))
  assert.equal(await index(), 2)
  await grip.click()
  await page.getByRole('menuitem', { name: 'Move earlier' }).click()
  assert.equal(await index(), 1)
  assert.equal(await selected(page).getAttribute('data-weight'), '550')
})

test('new scales and Chroma reveal once without delaying edits or selection', async (t) => {
  const page = await open(t, true)
  await page.emulateMedia({ reducedMotion: 'no-preference' })
  await page.evaluate(() => {
    window.reveals = []
    document.addEventListener('animationstart', ({ target }) => {
      if (target.matches('[data-swatch-grid]')) window.reveals.push('scale')
      if (target.matches('svg[viewBox]')) window.reveals.push('chart')
    })
  })
  await button(page, 'Add scale').tap()
  const field = page.locator('input[aria-label="Scale name"]:focus')
  await field.fill('Accent')
  await field.press('Enter')
  await page.waitForFunction(() => window.reveals.includes('scale'))
  assert.equal(await selected(page).getAttribute('data-weight'), '500')
  await button(page, 'Chroma').tap()
  await page.waitForFunction(() => window.reveals.includes('chart'))
  await group(page, 'Accent').locator('[data-weight="600"]').tap()
  await button(page, 'Inspect swatch').tap()
  await button(page, 'Back to scales').tap()
  assert.equal(await selected(page).getAttribute('data-weight'), '600')
  assert.equal(
    await page.evaluate(
      () => window.reveals.filter((v) => v === 'chart').length,
    ),
    1,
  )
})

test('the phone guide follows selection and stays in view when panning Chroma', async (t) => {
  const page = await open(t, true)
  await button(page, 'More palette actions').tap()
  await page.getByRole('menuitem', { name: 'Delete palette' }).waitFor()
  assert.equal(
    await page.getByRole('menuitem', { name: /tonal categories/i }).count(),
    0,
  )
  await page.keyboard.press('Escape')
  await group(page, 'primary').locator('[data-weight="600"]').tap()
  const target = guide(page).getByText('Equinox weight 600 · L* 40')
  await target.waitFor()
  await button(page, 'Chroma').tap()
  await page.getByRole('region', { name: 'Chroma by weight' }).waitFor()
  await group(page, 'primary').locator('[data-weight="999"]').tap()
  await guide(page).getByText('Equinox weight 999 · L* 0').waitFor()
  const box = await guide(page).boundingBox()
  const summary = await button(page, 'Inspect swatch').boundingBox()
  assert.ok(
    box.x >= 0 && box.x + box.width <= 390 && box.y + box.height <= summary.y,
  )
  await button(page, 'Inspect swatch').tap()
  assert.equal(await guide(page).isVisible(), false)
  await button(page, 'Back to scales').tap()
  assert.ok(await guide(page).isVisible())
})

test('phone grid, touch editing and back navigation preserve the selected color', async (t) => {
  const page = await open(t, true)
  await checkLayout(page, 360, 800, true)
  await checkLayout(page, 390, 844, true)
  await button(page, 'Manage secondary scale').tap()
  await page.getByRole('menuitem', { name: 'Inspect scale' }).tap()
  await page
    .locator('aside h2')
    .filter({ hasText: /secondary/i })
    .waitFor()
  await button(page, 'Back to scales').tap()
  await group(page, 'primary').locator('[data-weight="550"]').tap()
  await button(page, 'Inspect swatch').tap()
  const warning = await page
    .getByText('Outside sRGB', { exact: true })
    .boundingBox()
  assert.ok(warning && warning.y + warning.height <= 844)
  await page
    .locator('aside [style*="--max-c"]')
    .tap({ position: { x: 70, y: 70 } })
  const changed = await selected(page).getAttribute('data-weight')
  assert.ok(changed && changed !== '550')
  await button(page, 'Back to scales').tap()
  assert.equal(await selected(page).getAttribute('data-weight'), changed)
  await button(page, 'Manage primary scale').tap()
  await page.getByRole('menuitem', { name: 'Rename scale' }).tap()
  const field = page.locator('input[aria-label="Scale name"]:focus')
  await field.waitFor()
  assert.ok(
    await field.evaluate((el) => {
      const r = el.getBoundingClientRect()
      return document.elementFromPoint(r.right - 20, r.top + 12) === el
    }),
  )
  await field.fill('Accent')
  await field.press('Enter')
  await button(page, 'Manage Accent scale').waitFor()
})

test('preview controls and all export actions work with edited palette data', async (t) => {
  const page = await open(t)
  await page.evaluate(() => {
    // Capture the payload without touching the system clipboard.
    Object.defineProperty(navigator, 'clipboard', {
      value: {
        writeText: async (text) => {
          window.copied = text
        },
      },
    })
  })
  await page.getByLabel('Palette name').fill('Ocean')
  await choose(page, 'Color format', 'CSS')
  await page.getByLabel('Key color 1', { exact: true }).fill('#2563eb')
  await choose(page, 'Contrast', 'APCA')
  await page.getByText('APCA on black').waitFor()
  assert.equal(
    await page.getByRole('combobox', { name: 'Optimization' }).innerText(),
    'Equinox',
  )
  await choose(page, 'Optimization', 'Universal')
  assert.equal(
    await group(page, 'primary').locator('[data-excluded=false]').count(),
    22,
  )
  await page.getByText('Universal weight', { exact: true }).waitFor()
  await choose(page, 'Optimization', 'Genome')
  assert.equal(
    await page.locator('[title="Equinox weight 550"]').innerText(),
    '400',
  )
  await page.getByText('Genome weight', { exact: true }).waitFor()
  await choose(page, 'Output space', 'Display P3')
  async function copy(name) {
    await button(page, 'Export').click()
    await page.getByRole('menuitem', { name, exact: true }).click()
    return page.evaluate(() => window.copied)
  }
  const share = new URL(await copy('Copy share link'))
  const shared = JSON.parse(
    Buffer.from(share.searchParams.get('share'), 'base64'),
  )
  assert.equal(shared.outputSpace, 'p3')
  assert.equal(shared.name, 'Ocean')
  const json = JSON.parse(await copy('Copy JSON'))
  assert.equal(json.name, 'Ocean')
  assert.equal(json.scales.length, 8)
  assert.equal(json.scales[0].swatches.length, 25)
  assert.equal(await button(page, 'Copy agent prompt').count(), 0)
  const prompt = await copy('Copy agent prompt')
  await page.getByText('Agent prompt copied.').waitFor()
  const palette = JSON.parse(prompt.split('\n').at(-1))
  assert.equal(palette.name, 'Ocean')
  assert.equal(palette.outputSpace, 'p3')
  assert.equal(palette.scales[0].anchor, '#2563eb')
  assert.deepEqual(palette.scales[1].supporting, ['#3a2f1e', '#cec6b9'])
  assert.equal(palette.scales[7].anchor, null)
  assert.deepEqual(
    palette.scales.map(({ name, swatches }) => ({ name, swatches })),
    json.scales,
  )
  const tokens = JSON.parse(await copy('Copy DTCG tokens'))
  assert.equal(tokens.color.Ocean.primary['550'].$type, 'color')
  assert.match(
    await copy('Copy Tailwind theme'),
    /--color-primary-550: oklch\(/,
  )
})
