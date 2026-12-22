// Run against a production build. All local storage and clipboard data are fixtures.
import assert from 'node:assert/strict'
import { after, before, test } from 'node:test'

const { chromium } = await import(
  process.env.PLAYWRIGHT_CORE || 'playwright-core'
)
const [origin = 'http://localhost:3000'] = process.argv.slice(2)
const dashboard = origin + '/dashboard'
const libraryKey = 'tonalfoundry:library:v1'
const button = (page, name) => page.getByRole('button', { name, exact: true })
const picker = (page) => page.getByRole('combobox', { name: 'Switch palette' })
const details = (page) => page.getByRole('region', { name: 'Swatch details' })
const selected = (page) =>
  page.locator('button[data-weight][aria-pressed=true]')
const option = (page, name) => page.getByRole('option', { name, exact: true })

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
  page.setDefaultTimeout(6000)
  const errors = []
  page.on('pageerror', (error) => errors.push(error.message))
  t.after(async () => {
    await page.context().close()
    assert.deepEqual(errors, [])
  })
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'clipboard', {
      value: {
        writeText: async (text) => {
          window.copied = text
        },
      },
    })
  })
  await page.goto(dashboard)
  await selected(page).waitFor()
  return page
}

async function choose(page, name, value) {
  await page.getByRole('combobox', { name, exact: true }).click()
  await option(page, value).click()
}
async function copy(page, format) {
  await page.evaluate(() => {
    delete window.copied
  })
  await button(page, 'Export').click()
  await page
    .getByRole('menuitem', { name: 'Copy ' + format, exact: true })
    .click()
  await page.waitForFunction(() => window.copied)
  return page.evaluate(() => window.copied)
}

test('the ruler follows all 200 swatches at phone, tablet and desktop widths', async (t) => {
  const page = await open(t)
  for (const width of [
    320, 360, 390, 430, 768, 820, 1000, 1101, 1280, 1440, 1600,
  ]) {
    const height = width < 820 ? 844 : width === 1280 ? 720 : 900
    await page.setViewportSize({ width, height })
    const { overflow, clipped, ruler, cells, inside, guideBelow } =
      await page.evaluate(() => {
        function center(el) {
          const r = el.getBoundingClientRect()
          return innerWidth < 820 ? r.top + r.height / 2 : r.left + r.width / 2
        }
        const swatches = Array.from(document.querySelectorAll('[data-weight]'))
        const top = document
          .querySelector('header')
          .getBoundingClientRect().bottom
        const bottom = document
          .querySelector('[aria-label="Swatch details"]')
          .getBoundingClientRect().top
        const guide = document
          .querySelector('[aria-label="Tonal category chart"]')
          .getBoundingClientRect()
        return {
          guideBelow:
            guide.bottom <= bottom &&
            swatches.every(
              (el) => el.getBoundingClientRect().bottom <= guide.top,
            ),
          overflow: document.documentElement.scrollWidth > innerWidth,
          clipped: Array.from(
            document.querySelectorAll('main h2 span, [data-current-palette]'),
          )
            .filter(
              (el) => el.clientWidth && el.scrollWidth > el.clientWidth + 1,
            )
            .map((el) => el.textContent),
          ruler: Array.from(
            document.querySelectorAll('span[title^="Equinox weight "]'),
            center,
          ),
          cells: swatches.map(center),
          inside: swatches.every((el) => {
            const r = el.getBoundingClientRect()
            return (
              r.top >= top &&
              r.bottom <= bottom &&
              r.left >= 0 &&
              r.right <= innerWidth
            )
          }),
        }
      })
    assert.equal(overflow, false, 'Document overflow at ' + width)
    assert.deepEqual(clipped, [], 'Clipped heading at ' + width)
    assert.ok(guideBelow, 'Guide must follow all scales at ' + width)
    assert.equal(ruler.length, 25)
    assert.equal(cells.length, 200)
    assert.ok(
      cells.every((c, i) => Math.abs(c - ruler[i % ruler.length]) < 1),
      'Misaligned grid at ' + width,
    )
    if (width >= 390) assert.ok(inside, 'Clipped grid at ' + width)
  }
})

test('the guide distinguishes targets from measured lightness and follows keyboard selection', async (t) => {
  const page = await open(t)
  const summary = await details(page).innerText()
  for (const text of [
    'Primary 550',
    '45.60',
    '5.26:1',
    '3.99:1',
    'Outside sRGB',
    'sRGB fallback',
    '#0070C1',
  ])
    assert.ok(summary.includes(text), text)
  const guide = page.getByRole('region', { name: 'Tonal category chart' })
  assert.equal(await guide.locator('small').count(), 25)
  assert.equal(await guide.locator('div[style]').count(), 5)
  assert.deepEqual(
    (await guide.locator('div[style] span').allTextContents()).slice(-2),
    ['650–900', '925–999'],
  )
  assert.equal(
    await guide.locator('small[data-selected=true]').innerText(),
    '45',
  )
  const [label, first] = await Promise.all([
    page.getByText('Weight', { exact: true }).boundingBox(),
    page.locator('[title="Equinox weight 000"]').boundingBox(),
  ])
  assert.ok(
    Math.abs(label.y + label.height / 2 - first.y - first.height / 2) < 1,
    'Weight label must share the ruler baseline',
  )
  const offsets = await guide.locator('small').evaluateAll((nodes) => {
    const weights = document.querySelectorAll('span[title^="Equinox weight "]')
    return nodes.map((el, i) =>
      Math.abs(
        el.getBoundingClientRect().x - weights[i].getBoundingClientRect().x,
      ),
    )
  })
  assert.ok(offsets.every((offset) => offset < 1))
  await selected(page).press('ArrowRight')
  assert.equal(await selected(page).getAttribute('data-weight'), '600')
  assert.equal(
    await guide.locator('small[data-selected=true]').innerText(),
    '40',
  )
  await selected(page).press('End')
  for (const [weight, target] of [
    ['975', '2.5'],
    ['950', '5'],
    ['925', '7.5'],
    ['900', '10'],
  ]) {
    await selected(page).press('ArrowLeft')
    assert.equal(await selected(page).getAttribute('data-weight'), weight)
    assert.equal(await selected(page).getAttribute('data-excluded'), 'false')
    assert.equal(
      await guide.locator('small[data-selected=true]').innerText(),
      target,
    )
  }
  await button(page, 'Inspect primary').click()
  await choose(page, 'Contrast', 'APCA')
  await details(page).getByText('APCA on white').waitFor()
  await choose(page, 'Optimization', 'Genome')
  assert.equal(
    await page.locator('span[title="Equinox weight 550"]').innerText(),
    '400',
  )
  await details(page).getByText('Genome weight', { exact: true }).waitFor()
  assert.ok(await guide.isVisible())
})

test('Universal marks three gaps and switching back to Equinox restores the full scale', async (t) => {
  const page = await open(t)
  const preset = page.getByRole('combobox', { name: 'Optimization' })
  const ranges = page.locator(
    '[aria-label="Tonal category chart"] div[style] span',
  )
  const excluded = page.locator('[data-weight][data-excluded=true]')
  assert.equal(await preset.innerText(), 'Equinox')
  assert.equal(await excluded.count(), 0)
  await page.getByRole('button', { name: /^neutral 925 / }).click()
  await choose(page, 'Optimization', 'Universal')
  assert.deepEqual(
    await excluded.evaluateAll((cells) =>
      cells.map((cell) => cell.dataset.weight),
    ),
    Array(8).fill(['075', '925', '975']).flat(),
  )
  for (const weight of ['075', '925', '975']) {
    assert.equal(
      await page
        .locator('span[title="Equinox weight ' + weight + '"]')
        .innerText(),
      '–',
    )
  }
  assert.deepEqual(await ranges.allTextContents(), [
    '000–050',
    '100–350',
    '400–600',
    '650–900',
    '950–999',
  ])
  await details(page).getByText('Universal weight', { exact: true }).waitFor()
  await details(page).getByText('Excluded', { exact: true }).waitFor()
  await choose(page, 'Optimization', 'Equinox')
  assert.equal(await selected(page).getAttribute('data-weight'), '925')
  assert.equal(await excluded.count(), 0)
  assert.equal(
    await page.locator('span[title="Equinox weight 925"]').innerText(),
    '925',
  )
  assert.deepEqual(await ranges.allTextContents(), [
    '000–075',
    '100–350',
    '400–600',
    '650–900',
    '925–999',
  ])
})

test('Grayscale previews the grid without changing selection, readings or exports', async (t) => {
  const page = await open(t)
  const toggle = page.getByRole('switch', { name: 'Grayscale', exact: true })
  const colors = () =>
    page
      .locator('[data-weight]')
      .evaluateAll((cells) =>
        cells.map((cell) => getComputedStyle(cell).backgroundColor),
      )
  assert.equal(await toggle.isChecked(), false)
  await button(page, 'Inspect highlight').click()
  const original = await colors()
  const summary = await details(page).innerText()
  const json = await copy(page, 'JSON')
  await toggle.press('Space')
  assert.equal(await toggle.isChecked(), true)
  assert.equal(await details(page).innerText(), summary)
  assert.match(summary, /#FFC107/)
  assert.equal(await selected(page).getAttribute('data-weight'), '200')
  assert.ok(
    (await colors()).every((color) =>
      /^color\(srgb-linear (\S+) \1 \1\)$/.test(color),
    ),
  )
  assert.equal(await copy(page, 'JSON'), json)
  await button(page, 'Copy hex').click()
  assert.equal(
    (await page.evaluate(() => window.copied)).toUpperCase(),
    '#FFC107',
  )
  await toggle.click()
  assert.deepEqual(await colors(), original)
})

test('phone inspection, keyboard selection and copies preserve the correct color', async (t) => {
  const page = await open(t, true)
  await picker(page).tap()
  const popup = page.getByRole('dialog')
  await popup.evaluate((el) =>
    Promise.all(el.getAnimations().map((animation) => animation.finished)),
  )
  const menu = await popup.boundingBox()
  assert.ok(Math.abs(menu.x * 2 + menu.width - 390) < 2)
  await page.keyboard.press('Escape')
  await button(page, 'Inspect swatch').tap()
  assert.match(await details(page).innerText(), /5\.26:1/)
  await button(page, 'Copy hex').tap()
  assert.equal(
    (await page.evaluate(() => window.copied)).toUpperCase(),
    '#0070C1',
  )
  await button(page, 'Copy CSS').tap()
  assert.match(await page.evaluate(() => window.copied), /^oklch\(/)
  await button(page, 'Close swatch details').tap()
  await button(page, 'Copy CSS').waitFor({ state: 'hidden' })
  await selected(page).press('ArrowDown')
  assert.equal(await selected(page).getAttribute('data-weight'), '600')
  await page.getByText('Equinox weight 600 · L* 40').waitFor()
})

test('phone details open and close immediately with reduced motion', async (t) => {
  const page = await open(t, true)
  await page.emulateMedia({ reducedMotion: 'reduce' })
  const collapsed = await details(page).boundingBox()
  await button(page, 'Inspect swatch').press('Enter')
  assert.ok((await details(page).boundingBox()).height > collapsed.height)
  await page.keyboard.press('Tab')
  assert.ok(
    await button(page, 'Copy CSS').evaluate((el) => el.matches(':focus')),
  )
  await button(page, 'Close swatch details').tap()
  assert.deepEqual(await details(page).boundingBox(), collapsed)
  assert.equal(await button(page, 'Copy CSS').count(), 0)
})

test('all export formats, search, switching and editing a shared copy use the current record', async (t) => {
  const page = await open(t)
  const json = JSON.parse(await copy(page, 'JSON'))
  assert.equal(json.scales.length, 8)
  assert.equal(json.scales[0].swatches[13].hex.toUpperCase(), '#0070C1')
  assert.equal(
    JSON.parse(await copy(page, 'DTCG tokens')).color.Prism.primary['550']
      .$type,
    'color',
  )
  assert.match(
    await copy(page, 'Tailwind theme'),
    /--color-primary-550: oklch\(/,
  )
  const url = new URL(await copy(page, 'share link'))
  const shared = JSON.parse(
    Buffer.from(url.searchParams.get('share'), 'base64'),
  )
  assert.equal(shared.name, 'Prism')
  shared.name = 'Prism proof'
  url.searchParams.set(
    'share',
    Buffer.from(JSON.stringify(shared)).toString('base64'),
  )
  await page.goto(url.href)
  await button(page, 'Edit a copy').waitFor()
  assert.equal(await button(page, 'Copy agent prompt').count(), 0)
  const prompt = await copy(page, 'agent prompt')
  await page.getByText('Agent prompt copied.').waitFor()
  const reopened = JSON.parse(prompt.split('\n').at(-1))
  assert.equal(reopened.name, 'Prism proof')
  assert.deepEqual(
    reopened.scales.map(({ name, swatches }) => ({ name, swatches })),
    json.scales,
  )
  await picker(page).click()
  for (const name of ['On this device', 'Shared link'])
    await page.getByRole('group', { name, exact: true }).waitFor()
  const search = page.getByRole('combobox', { name: 'Find a palette' })
  await search.fill('no matches')
  await page.getByText('No matching palettes').waitFor()
  await search.fill('prism')
  await option(page, 'Prism').click()
  await button(page, 'Edit palette').waitFor()
  assert.equal(JSON.parse(await copy(page, 'JSON')).name, 'Prism')
  await page.setViewportSize({ width: 390, height: 844 })
  const compactPrompt = await copy(page, 'agent prompt')
  assert.equal(JSON.parse(compactPrompt.split('\n').at(-1)).name, 'Prism')
  await picker(page).click()
  await search.fill('proof')
  assert.equal(await page.getByRole('option').count(), 1)
  await search.press('ArrowDown')
  await search.press('Enter')
  await button(page, 'Edit a copy').click()
  assert.equal(
    await page.getByLabel('Palette name').inputValue(),
    'Prism proof',
  )
  assert.equal(
    await page.evaluate((key) => localStorage.getItem(key), libraryKey),
    null,
  )
})

test('a bad key can be repaired or bypassed without changing the library', async (t) => {
  const page = await open(t)
  const records = ['Invalid', 'Valid'].map((name, i) => ({
    record: {
      id: i + 1,
      name,
      seed: [
        {
          index: 1,
          semantic: 'primary',
          keys: [i ? '#212223' : 'invalidcolor'],
        },
      ],
    },
    instance: String(i),
  }))
  const fixture = JSON.stringify(records)
  await page.evaluate(
    ([key, data]) => localStorage.setItem(key, data),
    [libraryKey, fixture],
  )
  await page.reload()
  await button(page, 'Review key colors').waitFor()
  assert.ok(await button(page, 'Export').isDisabled())
  await choose(page, 'Switch palette', 'Valid')
  await selected(page).waitFor()
  await choose(page, 'Switch palette', 'Invalid')
  await button(page, 'Review key colors').click()
  assert.ok(await button(page, 'Save palette').isDisabled())
  await choose(page, 'Color format', 'CSS')
  await page.getByRole('textbox', { name: 'Key color 1' }).fill('#0044cc')
  await button(page, 'Save palette').click({ trial: true })
  assert.ok(await button(page, 'Save palette').isEnabled())
  assert.equal(
    await page.evaluate((key) => localStorage.getItem(key), libraryKey),
    fixture,
  )
})

test('a missing page and a failed render both offer a route to the dashboard', async (t) => {
  const page = await open(t)
  const back = page.getByRole('link', { name: 'Back to dashboard' })
  await page.goto(origin + '/no-such-page')
  await back.click()
  await selected(page).waitFor()
  // Simulate a transient read of malformed data in this isolated browser.
  await page.evaluate(
    (key) =>
      localStorage.setItem(
        key,
        JSON.stringify([
          { record: { id: 1, name: 'Broken', seed: [null] }, instance: 'test' },
        ]),
      ),
    libraryKey,
  )
  await page.reload()
  await button(page, 'Try again').waitFor()
  assert.equal(await back.getAttribute('href'), '/dashboard')
  await page.evaluate((key) => localStorage.removeItem(key), libraryKey)
  await button(page, 'Try again').click()
  await selected(page).waitFor()
  assert.equal(await picker(page).innerText(), 'Prism')
})

test('the brand navigates home and the toolbar keeps the same palette type on both routes', async (t) => {
  const page = await open(t)
  const brand = page.getByRole('link', { name: 'Tonal Foundry dashboard' })
  const edit = button(page, 'Edit palette')
  const create = button(page, 'Create palette')
  const name = page.getByLabel('Palette name', { exact: true })
  const typography = (locator) =>
    locator.evaluate((el) => {
      const { fontFamily, fontSize, fontWeight, lineHeight, letterSpacing } =
        getComputedStyle(el)
      return { fontFamily, fontSize, fontWeight, lineHeight, letterSpacing }
    })
  const checkToolbar = async () => {
    assert.equal(await brand.getAttribute('href'), '/dashboard')
    const exp = button(page, 'Export')
    assert.equal(await exp.innerText(), 'Export')
    assert.equal(await exp.locator('svg').count(), 0)
    const clipped = await page
      .locator('header [data-slot="select-value"]')
      .evaluateAll((nodes) =>
        nodes
          .filter((el) => el.clientWidth < el.scrollWidth)
          .map((el) => el.textContent),
      )
    assert.deepEqual(clipped, [])
  }

  for (const width of [1600, 390, 320]) {
    await page.setViewportSize({ width, height: 844 })
    await checkToolbar()
    assert.equal(await button(page, 'Tonal categories').count(), 0)
    const dashboardType = await typography(picker(page))
    assert.equal(dashboardType.fontSize, '16px')
    const rightmost = await page
      .locator('header button')
      .last()
      .getAttribute('aria-label')
    assert.equal(rightmost, 'Create palette')
    const [e, c] = await Promise.all([edit.boundingBox(), create.boundingBox()])
    assert.ok(e.x + e.width <= c.x && e.y === c.y)
    await edit.click()
    await name.waitFor()
    await checkToolbar()
    assert.deepEqual(await typography(name), dashboardType)
    await brand.click()
    await page.waitForURL(dashboard)
    await picker(page).waitFor()
  }
})

test('color copies display a top-centered toast', async (t) => {
  const page = await open(t)
  await button(page, 'Copy hex').click()
  const toast = page
    .locator('[data-sonner-toast]')
    .filter({ hasText: 'Color copied.' })
  assert.equal(await toast.getAttribute('data-y-position'), 'top')
  assert.equal(await toast.getAttribute('data-x-position'), 'center')
})

test('one review request highlights every use of the selected category in both themes', async (t) => {
  const page = await open(t)
  const guide = page.getByRole('region', { name: 'Tonal category chart' })
  const panel = page.getByRole('region', { name: 'Tonal spotlight' })
  const example = panel.getByRole('group', { name: 'Design review request' })
  const list = panel.getByRole('group', { name: 'Highlighted colors' })
  for (const [band, light, dark] of [
    ['Highlights', ['Card', 'Page', 'Label'], ['Heading', 'Icon', 'Label']],
    ['1/4 tones', ['Divider'], ['Details']],
    ['Mid tones', ['Button', 'Link'], ['Button', 'Link']],
    ['3/4 tones', ['Heading', 'Details'], ['Card', 'Divider']],
    ['Shadows', ['Icon'], ['Page']],
  ]) {
    const category = button(guide, band)
    await category.click()
    assert.equal(await panel.getByRole('group', { name: 'Example' }).count(), 0)
    const description = await panel.locator('p').innerText()
    const check = async (roles) => {
      assert.equal(await category.getAttribute('aria-pressed'), 'true')
      assert.equal(await panel.getByRole('heading').innerText(), band)
      assert.match(await example.innerText(), /Homepage redesign/)
      assert.equal(await example.locator('[data-role]').count(), 9)
      assert.deepEqual(
        await example
          .locator('[data-highlighted=true]')
          .evaluateAll((elements) =>
            elements.map((el) => el.dataset.role).sort(),
          ),
        [...roles].sort(),
      )
      assert.deepEqual(await list.locator('span').allTextContents(), roles)
      assert.equal(await list.locator('small').count(), roles.length)
      assert.match(
        await list.locator('[aria-pressed=true] code').innerText(),
        new RegExp((await selected(page).getAttribute('data-weight')) + '$'),
      )
    }
    await check(light)
    await button(panel, 'Dark').click()
    await check(dark)
    assert.notEqual(await panel.locator('p').innerText(), description)
    await button(panel, 'Light').click()
    await check(light)
    assert.equal(await panel.locator('p').innerText(), description)
  }
})

test('hover pairs the example and its color rows without changing the selected swatch', async (t) => {
  const page = await open(t)
  const panel = page.getByRole('region', { name: 'Tonal spotlight' })
  const list = panel.getByRole('group', { name: 'Highlighted colors' })
  const row = (label) =>
    list.getByRole('button', { name: new RegExp('^' + label) })
  const part = (label) => panel.locator('[data-role="' + label + '"]')
  const outline = (loc) =>
    loc.evaluate((el) => getComputedStyle(el).outlineWidth)
  const ring = (loc) => loc.evaluate((el) => getComputedStyle(el).boxShadow)
  await button(page, 'Mid tones').click()
  const initial = await selected(page).getAttribute('aria-label')
  const normal = await outline(part('Link'))
  await part('Link').hover()
  assert.notEqual(await ring(row('Link')), 'none')
  assert.equal(await ring(row('Button')), 'none')
  await panel.getByRole('heading').hover()
  assert.equal(await ring(row('Link')), 'none')
  await row('Link').hover()
  assert.notEqual(await outline(part('Link')), normal)
  assert.equal(await row('Button').getAttribute('aria-pressed'), 'true')
  assert.equal(await selected(page).getAttribute('aria-label'), initial)
  await part('Label').hover()
  assert.notEqual(await ring(row('Button')), 'none')
  assert.equal(await outline(part('Link')), normal)
  await button(panel, 'Dark').click()
  await button(page, 'Highlights').click()
  await part('Label').hover()
  assert.notEqual(await ring(row('Label')), 'none')
  await row('Icon').hover()
  assert.equal(await part('Icon').getAttribute('data-hovered'), 'true')
  await panel.getByRole('heading').hover()
  assert.equal(await panel.locator('[data-hovered=true]').count(), 0)
})

test('inspecting a part selects its category and keeps the same role when possible', async (t) => {
  const page = await open(t)
  const panel = page.getByRole('region', { name: 'Tonal spotlight' })
  await button(page, 'Highlights').click()
  await button(panel, 'View project').click()
  assert.equal(await panel.getByRole('heading').innerText(), 'Mid tones')
  assert.equal(await selected(page).getAttribute('data-weight'), '600')
  await button(panel, 'Dark').click()
  assert.equal(await selected(page).getAttribute('data-weight'), '400')
  await panel
    .getByRole('group', { name: 'Highlighted colors' })
    .getByRole('button', { name: /Button/ })
    .click()
  assert.equal(await selected(page).getAttribute('data-weight'), '550')
  await button(panel, 'Light').click()
  assert.equal(await selected(page).getAttribute('data-weight'), '550')
})

test('spotlight follows a manually chosen category through the toolbar theme menu without editing the palette', async (t) => {
  const page = await open(t)
  const guide = page.getByRole('region', { name: 'Tonal category chart' })
  const panel = page.getByRole('region', { name: 'Tonal spotlight' })
  const initial = await selected(page).getAttribute('aria-label')
  const palette = await page.evaluate(
    (key) => localStorage.getItem(key),
    libraryKey,
  )
  await button(guide, 'Mid tones').click()
  assert.match(await panel.innerText(), /5\.26:1/)
  assert.equal(
    await page.locator('[data-weight][data-dimmed=true]').count(),
    160,
  )
  await selected(page).press('ArrowRight')
  await selected(page).press('ArrowRight')
  assert.equal(await selected(page).getAttribute('data-weight'), '650')
  await button(page, 'Theme').click()
  await page.getByRole('menuitemradio', { name: 'Dark' }).click()
  await page.keyboard.press('Escape')
  assert.match(await selected(page).getAttribute('aria-label'), /neutral 900/i)
  assert.equal(
    await button(guide, '3/4 tones').getAttribute('aria-pressed'),
    'true',
  )
  await button(panel, 'Light').click()
  assert.match(await panel.innerText(), /primary 650/i)
  await button(panel, 'Reset example').click()
  assert.equal(await selected(page).getAttribute('data-weight'), '550')
  assert.equal(
    await button(guide, 'Mid tones').getAttribute('aria-pressed'),
    'true',
  )
  await button(panel, 'Close spotlight').click()
  assert.equal(await selected(page).getAttribute('aria-label'), initial)
  assert.equal(
    await page.evaluate((key) => localStorage.getItem(key), libraryKey),
    palette,
  )
})

test('on phones the active tone stays visible between the scale names and the guide', async (t) => {
  const page = await open(t, true)
  const guide = page.getByRole('region', { name: 'Tonal category chart' })
  for (const band of [
    'Highlights',
    '1/4 tones',
    'Mid tones',
    '3/4 tones',
    'Shadows',
  ]) {
    await button(guide, band).click()
    assert.ok(
      await selected(page).evaluate((el) => {
        const r = el.getBoundingClientRect()
        return (
          document
            .elementFromPoint(r.left + r.width / 2, r.top + r.height / 2)
            ?.closest('[data-weight]') === el
        )
      }),
      band,
    )
  }
})

test('the review request, theme controls and mono contrast stay in place', async (t) => {
  const page = await open(t)
  const guide = page.getByRole('region', { name: 'Tonal category chart' })
  await button(guide, 'Mid tones').click()
  const panel = page.getByRole('region', { name: 'Tonal spotlight' })
  const contrast = panel.locator('small').first()
  assert.equal(await contrast.innerText(), 'Contrast with label · 5.26:1')
  assert.equal(
    await contrast.evaluate((el) => getComputedStyle(el).fontFamily),
    await panel
      .locator('code')
      .first()
      .evaluate((el) => getComputedStyle(el).fontFamily),
  )
  for (const [width, height] of [
    [1600, 900],
    [960, 800],
    [920, 790],
    [390, 844],
    [375, 667],
    [320, 720],
  ]) {
    await page.setViewportSize({ width, height })
    assert.ok(
      await panel.evaluate(
        (el) =>
          el.scrollHeight === el.clientHeight &&
          el.scrollWidth === el.clientWidth,
      ),
      'panel fits at ' + width,
    )
    const positions = async () => [
      await panel.getByRole('group', { name: 'Theme' }).boundingBox(),
      await button(panel, 'Inspect card').boundingBox(),
      (await contrast.boundingBox()).y,
    ]
    const initial = await positions()
    for (const band of [
      'Highlights',
      'Shadows',
      '3/4 tones',
      '1/4 tones',
      'Mid tones',
    ]) {
      await button(guide, band).click()
      for (const theme of ['Dark', 'Light']) {
        await button(panel, theme).click()
        assert.deepEqual(
          await positions(),
          initial,
          [band, theme, width].join(' '),
        )
      }
    }
  }
})
