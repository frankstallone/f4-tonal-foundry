// Compare in the same JS VM, then exercise each production Next application
// in a fresh browser context. This run is separate from timing.
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { resolve } from 'node:path'
import { build } from 'esbuild'

const drivers = await import(process.env.PLAYWRIGHT_CORE || 'playwright-core')
const [
  root,
  referenceUrl = 'http://127.0.0.1:41873',
  bloodUrl = 'http://127.0.0.1:41874',
] = process.argv.slice(2)
assert.ok(
  root && resolve(root) !== resolve('.'),
  'Pass a TypeScript reference checkout',
)
const edits = [
  '#2563eb',
  'color(display-p3 1 .25 0)',
  'oklch(52.95% 0.1609 244.63)',
  'rgb(100% 65% 0% / 40%)',
  '#ee1199',
]
const library = 'tonalfoundry:library:v1'
const fixtures = [
  [],
  ...edits.map((text) => [text]),
  ['#867356', '#3a2f1e', '#cec6b9'],
  ['#035ef9', '#d2e3ff', '#013391', '#0248c3', '#91b9ff'],
  ['transparent', 'color(srgb -0.000076 0.04046 1.000076)'],
  ['oklch(.53 0 none)', 'oklch(75% .19 355)'],
  ['color(rec2020 .5 .8 .9)', 'color(display-p3 0 1 0)'],
]
async function bundle(dir, globalName) {
  const result = await build({
    stdin: {
      resolveDir: resolve(dir, 'src/engine'),
      contents:
        "export * from './index.ts';" +
        (globalName === 'alternative'
          ? "export {spaces} from './bridge.ts';"
          : ''),
    },
    bundle: true,
    platform: 'browser',
    format: 'iife',
    target: 'es2022',
    globalName,
    write: false,
    metafile: true,
  })
  const colorJs = Object.keys(result.metafile.inputs).some((file) =>
    file.includes('/colorjs.io/'),
  )
  assert.equal(colorJs, globalName === 'original')
  return result.outputFiles[0].text
}
const original = await bundle(root, 'original')
const alternative = await bundle('.', 'alternative')
async function compare(browser) {
  const page = await browser.newPage()
  try {
    await page.addScriptTag({ content: original })
    await page.addScriptTag({ content: alternative })
    return await page.evaluate(
      ({ fixtures }) => {
        const a = window.original,
          b = window.alternative
        function diff(x, y, path = '') {
          if (Object.is(x, y)) return
          if (!x || !y || typeof x !== 'object' || typeof y !== 'object')
            return { path, x, y }
          if (
            (x instanceof Number || y instanceof Number) &&
            !Object.is(x.valueOf(), y.valueOf())
          )
            return { path, x, y }
          for (const key of new Set([...Object.keys(x), ...Object.keys(y)])) {
            if (!Object.hasOwn(x, key) || !Object.hasOwn(y, key))
              return { path: path + '.' + key, x: x[key], y: y[key] }
            const d = diff(x[key], y[key], path + '.' + key)
            if (d) return d
          }
        }
        let ramps = 0,
          failures = 0
        const examples = []
        function check(keys, options) {
          const expected = a.buildScaleRamp(keys, options)
          const actual = b.buildScaleRamp(keys, options)
          ramps++
          const mismatch = diff(expected, actual)
          if (mismatch) {
            failures++
            if (examples.length < 4)
              examples.push({ keys, options, ...mismatch })
          }
        }
        for (const keys of fixtures) {
          check(keys, {})
          check(keys, { destinationSpace: 'srgb', stepsDeltaE: 0.25 })
          check(keys, {
            destinationSpace: 'p3',
            tweenSpace: 'lab',
            stepsDeltaE: 2,
          })
        }
        for (const space of b.spaces) {
          check(['#3366ff', 'color(display-p3 1 .25 0)'], {
            tweenSpace: space,
            destinationSpace: 'srgb',
            stepsDeltaE: 3,
          })
          check(['oklch(.57 .26 330)'], {
            destinationSpace: space,
            stepsDeltaE: 2,
          })
        }
        for (const [tweenSpace, key] of [
          ['srgb', 'color(srgb 1e-1 .4 .5)'],
          ['p3', 'color(display-p3 1e-1 .4 1)'],
          ['xyz-d65', 'color(xyz 1e-2 .1 .1)'],
          ['a98rgb', 'color(a98-rgb 1e-2 .3 .4)'],
          ['oklch', 'color(oklch 1e-1 1e-1 1e-1)'],
        ]) {
          for (const destinationSpace of ['p3', 'srgb'])
            check([key, '#7ac'], {
              tweenSpace,
              destinationSpace,
              stepsDeltaE: 1,
            })
        }
        return { ramps, failures, examples }
      },
      { fixtures },
    )
  } finally {
    await page.context().close()
  }
}
async function app(browser, url, usesBlood) {
  const page = await browser.newPage({
    viewport: { width: 1440, height: 900 },
    colorScheme: 'light',
  })
  const errors = []
  page.on('pageerror', (error) => errors.push(error.message))
  page.setDefaultTimeout(10000)
  try {
    await page.addInitScript(() => {
      window.paletteCalls = 0
      WebAssembly.Instance = new Proxy(WebAssembly.Instance, {
        construct(target, args) {
          const mod = Reflect.construct(target, args)
          const e = mod.exports
          if (!e.palette || !e.swatch) return mod
          return {
            exports: {
              ...e,
              palette(...params) {
                window.paletteCalls++
                return e.palette(...params)
              },
            },
          }
        },
      })
    })
    await page.goto(url + '/palettes/1/edit')
    const swatches = page.locator('#main [data-swatch-grid] [data-weight]')
    await swatches.nth(199).waitFor()
    const colors = () =>
      swatches.evaluateAll((nodes) => nodes.map((n) => n.style.backgroundColor))
    const output = [await colors()]
    assert.equal(output[0].length, 200)
    let calls = await page.evaluate(() => window.paletteCalls)
    assert.equal(calls > 0, usesBlood)
    const slider = page.getByLabel('Hue slider')
    await slider.focus()
    async function changed() {
      await page.waitForFunction(
        (prev) =>
          Array.from(
            document.querySelectorAll('#main [data-swatch-grid] [data-weight]'),
          ).some((n, i) => n.style.backgroundColor !== prev[i]),
        output.at(-1),
      )
      output.push(await colors())
      const next = await page.evaluate(() => window.paletteCalls)
      assert.equal(next > calls, usesBlood)
      calls = next
    }
    await page.keyboard.press('ArrowRight')
    await changed()
    await page.getByRole('combobox', { name: 'Color format' }).click()
    await page.getByRole('option', { name: 'CSS', exact: true }).click()
    for (const css of edits) {
      await page
        .getByRole('textbox', { name: 'Key color 1', exact: true })
        .first()
        .fill(css)
      await changed()
    }
    await page.getByRole('button', { name: 'Save palette' }).click()
    await page.waitForURL('**/dashboard?selected=*')
    const saved = await page.evaluate((k) => localStorage.getItem(k), library)
    const [{ record }] = JSON.parse(saved)
    assert.equal(record.seed[0].keys[0], edits.at(-1))
    assert.deepEqual(errors, [])
    return { output, saved }
  } finally {
    await page.context().close()
  }
}

// Use fresh, isolated browser contexts. Transfer only this fixture's
// unmodified localStorage bytes between the two loopback origins.
async function reopen(browser, url, { saved, output }) {
  const page = await browser.newPage({
    storageState: {
      cookies: [],
      origins: [
        {
          origin: new URL(url).origin,
          localStorage: [{ name: library, value: saved }],
        },
      ],
    },
  })
  try {
    page.setDefaultTimeout(10000)
    await page.goto(url + '/palettes/1/edit')
    const cells = page.locator('#main [data-swatch-grid] [data-weight]')
    await cells.nth(199).waitFor()
    assert.deepEqual(
      await cells.evaluateAll((nodes) =>
        nodes.map((n) => n.style.backgroundColor),
      ),
      output.at(-1),
    )
    assert.equal(
      await page.evaluate((k) => localStorage.getItem(k), library),
      saved,
    )
  } finally {
    await page.context().close()
  }
}

const result = {}
for (const engine of (process.env.BROWSERS || 'chromium,firefox,webkit').split(
  ',',
)) {
  const browser = await drivers[engine].launch(
    engine === 'chromium' ? { channel: 'chrome' } : {},
  )
  try {
    const detail = await compare(browser)
    result[engine] = { version: browser.version(), ...detail }
    const reference = await app(browser, referenceUrl, false)
    const current = await app(browser, bloodUrl, true)
    assert.deepEqual(current, reference)
    await reopen(browser, bloodUrl, reference)
    await reopen(browser, referenceUrl, current)
    result[engine].persistence = 'TS to WASM and WASM to TS'
    result[engine].grids = current.output.length
    result[engine].gridSha256 = createHash('sha256')
      .update(JSON.stringify(current.output))
      .digest('hex')
    result[engine].librarySha256 = createHash('sha256')
      .update(current.saved)
      .digest('hex')
  } finally {
    await browser.close()
  }
}
console.log(JSON.stringify(result, null, 2))
for (const value of Object.values(result)) assert.equal(value.failures, 0)
