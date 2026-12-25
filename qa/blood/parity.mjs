// node --import tsx qa/blood/parity.mjs [pristine-checkout]
// Use relative engine imports here. App entry points with @/ aliases run
// in separate processes rooted at the application under test.
import { generator, edges, functions, systematic } from './edges.mjs'
import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import { resolve } from 'node:path'
import { inspect, isDeepStrictEqual } from 'node:util'
import { createHash } from 'node:crypto'

process.env.NODE_ENV = 'test'
const ref = createRequire(resolve(process.argv[2] || '.', 'package.json'))
const exp = createRequire(resolve('package.json'))
const before = ref(
  process.argv[2] ? './src/engine/index.ts' : './qa/blood/reference/index.ts',
)
const after = exp('./src/engine/index.ts')
assert.notEqual(
  before.buildScaleRamp,
  after.buildScaleRamp,
  'Use a TypeScript reference checkout',
)
const {
  colorCoords,
  pairContrast,
  grayLuminance,
  lightnessPercent,
  clampLightness,
  contrastFromBlack,
  preferWhite,
} = exp('./src/engine/conversion.ts')
const { spaces } = exp('./src/engine/bridge.ts')
const Color = ref('colorjs.io').default
assert.deepEqual([...spaces].sort(), Color.Space.all.map((s) => s.id).sort())
assert.deepEqual(Object.keys(after).sort(), Object.keys(before).sort())
const { targets } = before
const seed = Number(process.env.PARITY_SEED ?? 0x310e83b)
assert.ok(Number.isInteger(seed) && seed >= 0 && seed <= 0xffffffff)
const { random, pick } = generator(seed)
const count = Number(process.env.CASES || 128)
const edgeCount = Number(process.env.EDGES || 512)
const lexicalCount = Number(process.env.LEXICAL || 512)
for (const n of [count, edgeCount, lexicalCount])
  assert.ok(Number.isSafeInteger(n) && n >= 0)
const output = {
  node: process.version,
  seed,
  count,
  edgeCount,
  lexicalCount,
  spaces: spaces.length,
  checks: {},
  failures: {},
}
const hash = createHash('sha256')
function attempt(fn) {
  try {
    return { result: fn() }
  } catch (e) {
    return { error: e.name, field: e.field, message: e.message }
  }
}
function firstDiff(a, b, path = '') {
  if (typeof a === 'object' && typeof b === 'object' && a && b) {
    for (const key of new Set([...Object.keys(a), ...Object.keys(b)])) {
      if (!isDeepStrictEqual(a[key], b[key]))
        return firstDiff(a[key], b[key], path + '.' + key)
    }
  }
  return { path, expected: a, actual: b }
}
function compare(group, label, expected, actual) {
  const a = attempt(expected)
  const b = attempt(actual)
  output.checks[group] = (output.checks[group] || 0) + 1
  hash.update(JSON.stringify(a) + '\n')
  if (!isDeepStrictEqual(a, b)) {
    output.failures[group] = (output.failures[group] || 0) + 1
    if (output.failures[group] <= Number(process.env.SHOW || 5))
      console.error(
        group,
        inspect(
          { label, ...firstDiff(a, b) },
          { depth: 6, breakLength: 180, maxArrayLength: 5 },
        ),
      )
  }
}
const css = [
  '#123',
  '#1234',
  '#3366ff',
  '#00000000',
  '#fEFdFc80',
  '#fff0',
  ' transparent ',
  'Black',
  'WHITE',
  'rebeccapurple',
  'hsl(180 100% 50% / 50%)',
  'hsl(none 0% 33%)',
  'hsla(-30deg, 77%, 44%, .3)',
  'hsl(.375turn 30% 50%)',
  'hsl(-1.57rad 80% 70%)',
  'HSL(400grad 30% 72%)',
  'hwb(120 10% 20%)',
  'rgb(0,128,255)',
  'rgba(0,0,255,.25)',
  'rgb(23% 123% -1%)',
  'rgb(1 1 1 / none)',
  'rgb(none 5 255)',
  'rgb(0 0 0 / 155%)',
  'rgba(1,2,3,-.25)',
  'rgb(1.5 2.5 3.5 / 0.00001)',
  'lab(56 40 -40)',
  'lab(26% 20% -33%)',
  'lab(none none none)',
  'lch(65 100 350)',
  'lch(65 45 none)',
  'oklch(.5 .1 none / 35%)',
  'oklch(70% 0.29 40)',
  'oklch(0.5 0 360deg)',
  'oklch(0% .1 -179.9)',
  'oklch(100% .1 32)',
  'oklch(66% 45% 88.8deg / 0)',
  'oklab(.55 .3 -.2)',
  'oklab(52% 55% -32%)',
  'color(display-p3 1 0.25 0)',
  'color(display-p3 0 .7 1 / .6)',
  'color(display-p3 1 .4)',
  'color(display-p3 1 0 0 0)',
  'color(srgb-linear 0.0031308 .5 1)',
  'color(srgb -0.000075 0.04045 1.000075)',
  'color(srgb -0.000076 0.04046 1.000076)',
  'color(rec2020 0.7 1 0.3)',
  'color(prophoto-rgb .5 .4 .9)',
  'color(a98-rgb .3 .7 .5)',
  'color(xyz .2 .4 .6)',
  'color(xyz-d50 .4 .5 .7)',
  'color(lab-d65 50.5 3 50)',
  'color(--cam16-jmh 55 32 150)',
  'color(--hct 123 42 61)',
  'color(--hsluv 143 20% 50%)',
  'color(--hpluv 340 40 60)',
  'color(--hsv 33 45 78)',
  'color(rec2100-hlg .45 .55 .65)',
  'color(rec2100-pq .7 .4 .2)',
  'color(--acescc .3 .42 .39)',
  'color(--acescg .3 .25 .19)',
  'color(jzazbz .2 .1 .04)',
  'color(jzczhz .15 .1 160)',
  'color(ictcp .32 .1 -.05)',
]
const invalid = [
  '',
  ' ',
  'currentColor',
  'foo',
  '#',
  '123456',
  '#12345',
  '#12345z',
  '#fffffffff',
  'var(--key)',
  'rgb(5 6',
  'rgb()',
  'rgb(1 2)',
  'rgb(1 2 3 4)',
  'rgba(20 30 40)',
  'rgb(1 2 foo)',
  'rgb(1e-3 2 3)',
  'hsl(20 1 2)',
  'hsl(blue 0% 0%)',
  'oklch(0.5 0.22 90 37)',
  'oklch(50% 0.4 90%)',
  'oklch(50%)',
  'color(p3 1 0 0)',
  'color(missing .2 .3 .4)',
  'color(1 2 3)',
  'color(srgb 1 foo 0)',
  'color(display-p3 none 0 1)',
]
const keywords = Object.keys(exp('./src/engine/css-data.ts').registry.keywords)
assert.equal(keywords.length, 148)
for (const input of [...css, ...invalid, ...keywords]) {
  const parse = (e) => e.toColor(input).toJSON()
  compare(
    'parse',
    input,
    () => parse(before),
    () => parse(after),
  )
}
for (const text of [
  '#000',
  '#fff',
  '#888',
  '#3366ff',
  '#ffc70080',
  'color(display-p3 1 0.25 0)',
  'oklch(50% 0.2 -30)',
]) {
  const source = new Color(text)
  for (const src of spaces) {
    const value = source.to(src).toJSON()
    const color = before.toColor(value)
    const other = after.toColor(value)
    for (const dst of spaces) {
      compare(
        'conversion',
        [text, src, dst],
        () => [
          color.to(dst).coords,
          color.to(dst).toString(),
          color.inGamut(dst),
        ],
        () => [
          colorCoords(other, dst),
          after.gamutMap(other, dst),
          other.inGamut(dst),
        ],
      )
    }
  }
}
for (const input of css) {
  const a = before.toColor(input)
  const b = after.toColor(input)
  for (const id of spaces) {
    compare(
      'cssConversion',
      [input, id],
      () => [a.to(id).coords, a.to(id).toString(), a.inGamut(id)],
      () => [colorCoords(b, id), after.gamutMap(b, id), b.inGamut(id)],
    )
  }
}
// These forms parse, but their extra channels survive only until
// conversion or mapping. Check each operation independently so an
// expected serialization error cannot hide a coordinate mismatch.
for (const input of [
  'rgb(1 2 3 4)',
  'rgb(1 2 300 4)',
  'rgb(200% 0 0 4)',
  'rgba(5 2 4 40 .15)',
  'hsl(10 10% 20% 5)',
  'hsl(10 -10% 5% 7)',
  'hwb(10 -1 10 50)',
  'oklch(50% .2 260 5)',
  'lab(30% 20 0 1)',
]) {
  const a = before.toColor(input)
  const b = after.toColor(input)
  for (const id of spaces) {
    compare(
      'extraCoords',
      [input, id],
      () => a.to(id).coords,
      () => colorCoords(b, id),
    )
    compare(
      'extraCSS',
      [input, id],
      () => before.gamutMap(a, id),
      () => after.gamutMap(b, id),
    )
    compare(
      'extraGamut',
      [input, id],
      () => a.inGamut(id),
      () => b.inGamut(id),
    )
    if (['srgb', 'p3', 'oklch', a.spaceId, 'lab', 'hsl'].includes(id))
      ramp([input, '#7ac'], {
        tweenSpace: id,
        destinationSpace: 'p3',
        stepsDeltaE: 1,
      })
  }
}
for (const spaceId of [
  null,
  undefined,
  '',
  false,
  0,
  42,
  {},
  true,
  'missing',
  'SRGB',
  'xyz',
  'P3',
]) {
  const input = { spaceId, coords: [0.1, 0.2, 0.3], alpha: 1 }
  compare(
    'object',
    input,
    () => before.toColor(input).toJSON(),
    () => after.toColor(input).toJSON(),
  )
  ramp([input])
  ramp(['#ff4535'], { destinationSpace: spaceId })
  ramp(['#ff4535'], { tweenSpace: spaceId })
}
for (const input of [...css, ...invalid]) {
  for (const destinationSpace of ['srgb', 'p3', 'oklch']) {
    const run = (e) => {
      const color = e.toColor(input)
      const swatch = e.buildSwatch({
        color,
        destinationSpace,
        priority: 3,
        isAnchor: true,
        isKey: false,
      })
      return { swatch, mutated: color.toJSON() }
    }
    compare(
      'swatch',
      [input, destinationSpace],
      () => run(before),
      () => run(after),
    )
  }
  ramp([input], { destinationSpace: 'srgb', stepsDeltaE: 3 })
}

function ramp(keys, options = {}, subset = undefined) {
  const run = (e) => e.buildScaleRamp(keys, options, subset)
  compare(
    'ramp',
    { keys, options, subset },
    () => run(before),
    () => run(after),
  )
}
// Regressions found by seeded generation. The first is an authored
// channel at a nearly clipped boundary. The second borrows a JzCzHz hue.
ramp(['#d54792', 'color(srgb -0.000076 0.04046 1.000076)'], {
  stepsDeltaE: 10000,
  tweenSpace: 'hsl',
  destinationSpace: 'p3',
})
ramp(['#ffdb7c', 'color(jzczhz .15 .1 160)'], {
  stepsDeltaE: 1,
  tweenSpace: 'jzczhz',
  destinationSpace: 'p3',
})
for (const keys of [[], ['#3366ff']]) {
  ramp(keys, {}, [])
  ramp(keys, { tweenSpace: 'missing' }, [100])
  ramp(keys, { destinationSpace: '' })
  ramp(keys, { tweenSpace: '', stepsDeltaE: 0 })
}
const wide = ['color(display-p3 1 .25 0)', 'oklch(45% .28 256 / 0.3)']
for (const id of [...spaces, 'xyz', 'SRGB', 'unknown']) {
  ramp(wide, { tweenSpace: id, stepsDeltaE: 2, destinationSpace: 'srgb' })
  ramp(wide, { destinationSpace: id, stepsDeltaE: 1.5 })
}
for (const stepsDeltaE of [
  -1,
  0,
  0.0001,
  0.25,
  0.5,
  1,
  20,
  1e4,
  Infinity,
  NaN,
  null,
]) {
  ramp(['blue'], { stepsDeltaE, destinationSpace: 'srgb' })
  ramp(['#ffd700', '#b10954', '#370047'], {
    stepsDeltaE,
    destinationSpace: 'oklch',
    tweenSpace: 'lch',
  })
}
for (const keys of [
  [],
  ['transparent'],
  ['#fff', '#000'],
  ['#000', '#000'],
  ['#ff0000', '#ff0101'],
  wide,
  ['oklch(0.45 .19 10)', 'oklch(0.75 .18 190)'],
  ['oklch(0.65 .18 355)', 'oklch(0.9 .15 5)'],
  ['oklch(50% 0 none)', 'oklch(75% .12 270)'],
  [{ spaceId: 'oklch', coords: [0.65, 0.28, 43], alpha: 0.2 }],
  targets.map((l) => ({ spaceId: 'lab-d65', coords: [l, 0, 0], alpha: 1 })),
]) {
  ramp(keys)
  ramp(
    keys,
    { tweenSpace: 'srgb', destinationSpace: 'p3' },
    targets.filter((x) => x !== 2.5 && x !== 7.5),
  )
}
for (const l of [
  ...targets,
  ...targets.slice(1).map((x, i) => (x + targets[i]) / 2),
  -1,
  104,
  NaN,
  Infinity,
  -Infinity,
]) {
  const stats = (e) => [
    e.labD65LightnessToTarget(l),
    e.labD65LightnessToWeight(l),
    e.dpsContrast(l, 50),
  ]
  compare(
    'targets',
    l,
    () => stats(before),
    () => stats(after),
  )
  compare(
    'gray',
    l,
    () => (l > 8 ? ((l + 16) / 116) ** 3 : l * (3 / 29) ** 3),
    () => grayLuminance(l),
  )
}
for (const value of [
  null,
  [0, 1, 127, 128, 254, 255],
  [-1, -0, 0, 0.00001, 0.5, 1, 100],
  [NaN, Infinity, -Infinity],
  Array.from({ length: 256 }, (_, i) => (i * 100) / 255),
]) {
  const run = (e) => [
    e.eightBitToDecimal(value),
    value && e.decimalToEightBit(value),
    value && e.percentToEightBit(value),
    value && e.rgbToHex(value),
  ]
  compare(
    'numeric',
    value,
    () => run(before),
    () => run(after),
  )
}
for (const text of css) {
  for (const fg of ['white', 'black', '#9765a2', 'color(display-p3 1 1 0)']) {
    const a = before.toColor(text),
      b = before.toColor(fg)
    const c = after.toColor(text),
      d = after.toColor(fg)
    for (const method of ['APCA', 'WCAG21']) {
      compare(
        'contrast',
        [text, fg, method],
        () => a.contrast(b, method),
        () => pairContrast(c, d, method),
      )
    }
  }
}
const prism = ref('./src/lib/palettes.ts').seedPalette.seed
for (const entries of [
  prism,
  [],
  null,
  [
    { semantic: 'empty', keys: null },
    { semantic: 'collision', keys: ['red', 'red'] },
  ],
  [...prism, ...prism, ...prism],
]) {
  const run = (e) => e.buildPalette(entries, { destinationSpace: 'srgb' })
  compare(
    'palette',
    entries?.length,
    () => run(before),
    () => run(after),
  )
}
const hex = () =>
  '#' +
  Math.floor(random() * 16777216)
    .toString(16)
    .padStart(6, '0')
for (let i = 0; i < count; i++) {
  const a = hex()
  const b = pick([
    hex(),
    pick(css),
    'oklch(' +
      random() +
      ' ' +
      random() * 0.4 +
      ' ' +
      (random() * 720 - 360) +
      ')',
  ])
  const keys = i % 3 === 0 ? [a, b, hex()] : [a, b]
  const options = {
    stepsDeltaE: pick([0.25, 0.5, 1, 5, 10, 50, 1e4]),
    tweenSpace: pick([...spaces, 'oklch', 'oklch']),
    destinationSpace: pick(['srgb', 'p3', 'oklch', pick(spaces)]),
  }
  ramp(keys, options)
  const input = new Color(a).to(pick(spaces)).toJSON()
  input.alpha = random()
  const run = (e) =>
    e.buildSwatch({
      color: e.toColor(input),
      destinationSpace: options.destinationSpace,
      isLock: false,
      targetIndex: i % 25,
    })
  compare(
    'randomSwatch',
    [input, options.destinationSpace],
    () => run(before),
    () => run(after),
  )
}
// All branches use independently constructed inputs. Do not allow a
// failed parse to count as a successful conversion or a swatch.
function parsePair(input, group) {
  const a = attempt(() => before.toColor(input).toJSON())
  const b = attempt(() => after.toColor(input).toJSON())
  compare(
    group,
    input,
    () => a,
    () => b,
  )
  return 'result' in a && 'result' in b
}
function checkConversion(input, dst, group) {
  const a = before.toColor(input),
    b = after.toColor(input)
  compare(
    group,
    [input, dst],
    () => [a.to(dst).coords, a.to(dst).toString(), a.inGamut(dst)],
    () => [colorCoords(b, dst), after.gamutMap(b, dst), b.inGamut(dst)],
  )
}
function checkSwatch(input, destinationSpace, group) {
  const run = (e) =>
    e.buildSwatch({ color: e.toColor(input), destinationSpace })
  compare(
    group,
    [input, destinationSpace],
    () => run(before),
    () => run(after),
  )
}
// These formulas lived in the original dashboard, inspector and DTCG
// formatter, outside the original engine's module exports.
for (const a of [
  -Infinity,
  -0.01,
  -0,
  0,
  0.5,
  1,
  1.01,
  4.5,
  21,
  Infinity,
  NaN,
]) {
  for (const b of [-4.5, 1, 4.5, 21]) {
    compare(
      'display',
      [a, b],
      () => [
        a * 100,
        Math.min(1, Math.max(0, a)),
        Math.max(a / b, 1 / (a / b)),
        a > b,
        Math.abs(a) > Math.abs(b),
      ],
      () => [
        lightnessPercent(a),
        clampLightness(a),
        contrastFromBlack(a, b),
        preferWhite(a, b, false),
        preferWhite(a, b, true),
      ],
    )
  }
}
const spaceNames = Color.Space.all.map((space) => space.cssId)
// Grammar-free color() tokens can reach interpolation as strings, even
// at positions that force an out-of-gamut OKLCH chroma search. Exercise
// both the text table and its lifetime across consecutive batches.
const rawTokens = [
  '1e-1',
  '1e-2',
  '0e0',
  '-3e-1',
  '1e0',
  '1E-4',
  'none',
  'bogus',
]
for (const space of Color.Space.all) {
  if (space.getFormat('color').coordGrammar) continue
  const channels = new Color('#8badc8')
    .to(space)
    .coords.map((n) => n.toFixed(5))
  for (let axis = 0; axis <= 3; axis++) {
    for (const token of rawTokens) {
      const parts = channels.map((n, i) =>
        i === axis || axis === 3 ? token : n,
      )
      const input = 'color(' + space.cssId + ' ' + parts.join(' ') + ')'
      if (!parsePair(input, 'tokenParse')) continue
      for (const destinationSpace of ['p3', 'srgb']) {
        const options = {
          tweenSpace: space.id,
          destinationSpace,
          stepsDeltaE: 1.5,
        }
        const run = (e) => e.buildScaleRamp([input, '#7ac'], options)
        compare(
          'tokenRamp',
          [input, options],
          () => run(before),
          () => run(after),
        )
      }
    }
  }
}
for (const tweenSpace of ['p3', 'srgb', 'xyz-d65', 'oklch']) {
  const run = (e) =>
    e.buildPalette(
      [
        { semantic: 'blue', keys: ['color(display-p3 1e-1 .4 1)', '#7ac'] },
        { semantic: 'grey', keys: ['color(srgb 1e-1 .4 .5)'] },
        { semantic: 'empty', keys: [] },
        {
          semantic: 'purple',
          keys: ['color(xyz 1e-2 .1 .1)', 'color(a98-rgb 1e-2 .3 .4)'],
        },
        { semantic: 'black', keys: ['color(oklch 1e-1 1e-1 1e-1)'] },
      ],
      { tweenSpace, destinationSpace: 'p3', stepsDeltaE: 1 },
    )
  compare(
    'tokenPalette',
    tweenSpace,
    () => run(before),
    () => run(after),
  )
}
// A one-ulp spread around an out-of-gamut neutral can produce -0 saturation.
checkConversion('color(lab-d65 360 0 0)', 'hsl', 'signedZero')
for (const input of systematic(spaceNames)) {
  if (!parsePair(input, 'systematicParse')) continue
  for (const dst of spaces) checkConversion(input, dst, 'systematicConversion')
  for (const dst of ['srgb', 'p3', 'oklch'])
    checkSwatch(input, dst, 'systematicSwatch')
}
for (const input of functions(seed, lexicalCount, spaceNames)) {
  if (!parsePair(input, 'lexicalParse')) continue
  for (const dst of ['srgb', 'p3']) checkSwatch(input, dst, 'lexicalSwatch')
}
for (const { input, conversion, destinationSpace, options } of edges(
  seed,
  edgeCount,
  spaces,
)) {
  if (!parsePair(input, 'edgeParse')) continue
  checkConversion(input, conversion, 'edgeConversion')
  checkSwatch(input, destinationSpace, 'edgeSwatch')
  if (options) ramp([input, '#d95570'], options)
}
output.referenceSha256 = hash.digest('hex')
console.log(JSON.stringify(output, null, 2))
assert.deepEqual(output.failures, {})
