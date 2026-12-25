// Validate the two Blood builds separately from the TypeScript comparison
// in summary.mjs. Durations are in ms. Do not round before taking ratios.
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'

const read = (file) =>
  Object.fromEntries(
    readFileSync(file, 'utf8')
      .trim()
      .split('\n')
      .map((line) => {
        const { name, data } = JSON.parse(line)
        return [name, data]
      }),
  )
const builds = ['before', 'after']
const trials = [1, 2, 3]
function quantile(values, p) {
  assert.ok(values.length && values.every(Number.isFinite))
  return [...values].sort((a, b) => a - b)[Math.ceil(values.length * p) - 1]
}
const median = (v) => quantile(v, 0.5)
const rate = (v) => (v.length * 1000) / v.reduce((a, b) => a + b)
const compare = ([a, b]) => ({ before: a, after: b, ratio: a / b })
if (process.argv[2] === '--clicks') {
  assert.equal(
    process.argv.length,
    5,
    'Pass the before and after navigation.mjs output files',
  )
  const visits = process.argv.slice(3).map((file) => {
    const [environment, ...rows] = readFileSync(file, 'utf8')
      .trim()
      .split('\n')
      .map(JSON.parse)
    return { environment, rows }
  })
  console.log(JSON.stringify(navigation(visits), null, 2))
  process.exit(0)
}

const paired = read(
  process.argv[2] || new URL('results/revisit.ndjson', import.meta.url),
)
const routes = read(
  process.argv[3] || new URL('results/navigation.ndjson', import.meta.url),
)
const summary = {
  navigation: {},
  page: {},
  interleaved: {},
  work: {},
  runtime: {},
  browser: {},
  activity: {},
}
const [before, after] = builds.map((k) => routes[k + '.verified'])
assert.deepEqual(before.actions, after.actions)
assert.equal(before.api, after.api)
assert.deepEqual(
  routes['before.browser'].captures,
  routes['after.browser'].captures,
)
for (const route of ['/dashboard', '/palettes/1/edit']) {
  const pages = builds.map((side) => routes[side + '.browser'][route].median)
  assert.ok(pages[1].jsKiB <= 350)
  assert.ok(routes['after.browser'][route].score >= 8)
  summary.page[route] = pages
}
for (const v of ['v20.9.0', 'v26.13.1']) {
  const parity = routes['parity.' + v]
  assert.equal(parity.spaces, 34)
  assert.deepEqual(parity.failures, {})
  assert.equal(
    Object.values(parity.checks).reduce((a, b) => a + b),
    438170,
  )
  assert.equal(routes['contracts.' + v].generated.count, 512)
}
for (const browser of Object.values(routes.browsers)) {
  assert.equal(browser.failures, 0)
  assert.equal(browser.grids, 7)
}
// Check the archived snapshots against the independent clean release and
// native replay. The final change affected the mobile loading view only.
if (!process.argv[3]) {
  const release = read(new URL('results/release.ndjson', import.meta.url))
  assert.equal(release.environment.revision, routes.source.optimized)
  assert.equal(release.environment.reference, routes.source.reference)
  assert.equal(release.sizes.wasm.sha256, after.wasm)
  assert.deepEqual(release.browsers, routes.browsers)
  assert.deepEqual(
    release.contracts,
    routes['contracts.' + release.environment.node],
  )
  assert.deepEqual(
    release['blood.browser'].captures,
    routes['after.browser'].captures,
  )
  for (const [id, { libm, ...control }] of Object.entries(
    routes.nativeControl,
  )) {
    const { kernelMs, ...replay } = release.bridge.native[id]
    assert.equal(kernelMs.length, 45)
    assert.deepEqual(control, replay)
    assert.equal(libm.differences, 0)
    assert.equal(control.differences.identity, 0)
    assert.equal(control.differences.display, 0)
  }
  for (const run of [
    'navigation',
    'nav-firefox',
    'nav-webkit',
    'nav-ref',
    'hosted-navigation',
    'hosted-firefox',
    'hosted-webkit',
  ]) {
    assert.equal(routes.checks[run], 10)
  }
  assert.ok(
    routes.blocked.blood.blocked && routes.blocked.blood.recoveryVisible,
  )
  assert.equal(routes.blocked.reference.library, routes.blocked.blood.library)
}
for (const trial of trials) {
  const p = paired['paired.' + trial]
  assert.equal(p.sampleCount, 45)
  assert.equal(p.warmups, 15)
  assert.equal(p.results.length, 8)
}
for (const name of [
  'sRGB single key',
  'Prism palette',
  'P3 single key',
  'Dense Info scale',
]) {
  const runs = ['baseline', 'current'].map((version) =>
    trials.map((i) => {
      const matches = paired['paired.' + i].results.filter(
        (r) => r.name === name && r.version === version,
      )
      assert.equal(matches.length, 1)
      return matches[0]
    }),
  )
  summary.interleaved[name] = {
    median: compare(runs.map((group) => median(group.map((v) => v.medianMs)))),
    p95: compare(runs.map((group) => median(group.map((v) => v.p95Ms)))),
  }
}
summary.startup = builds.map((side) => {
  const bridge = paired[side + '.bridge']
  assert.equal(bridge.initialization.totalMs.length, 45)
  return {
    totalMs: median(bridge.initialization.totalMs),
    linearMemory: bridge.bytes,
    module: paired.environment[side],
  }
})
for (const side of builds) {
  const deployment = routes[side + '.verified']
  assert.equal(deployment.wasm, paired.environment[side].sha256)
  assert.equal(deployment.api, paired[side + '.crossings'].npm.sha256)
  for (const action of deployment.actions)
    assert.ok(action.dashboard > 0 && action.edited > action.editor)
}
for (const target of ['preview', 'local']) {
  const visits = builds.map((k) => routes[k + '.' + target])
  if (target === 'preview')
    for (const [index, visit] of visits.entries())
      assert.equal(
        visit.environment.origin,
        routes[builds[index] + '.verified'].origin,
      )
  summary.navigation[target] = navigation(visits)
}
function navigation(visits) {
  const result = {}
  for (const { environment, rows } of visits) {
    const meta = visits[0].environment
    for (const key of ['chrome', 'cpu', 'limited', 'trials'])
      assert.deepEqual(environment[key], meta[key])
    assert.equal(rows.length, environment.trials * 3)
  }
  for (const mode of ['normal', 'limited', 'immediate']) {
    const groups = visits.map(({ rows, environment }) => {
      const group = rows.filter((r) => r.mode === mode)
      assert.equal(group.length, environment.trials)
      assert.equal(new Set(group.map((r) => r.i)).size, group.length)
      return group
    })
    for (const kind of ['cold', 'warm']) {
      const row = (result[mode + '.' + kind] = {
        dashboard: compare(
          groups.map((g) => median(g.map((r) => r.dashboard))),
        ),
        dwell: compare(groups.map((g) => median(g.map((r) => r.firstDwell)))),
      })
      for (const field of [
        'feedbackFrame',
        'usable',
        'complete',
        'usableFrame',
        'completeFrame',
        'nextFrame',
      ]) {
        const values = groups.map((g) => g.map((r) => r[kind][field]))
        row[field] = {
          ...compare(values.map(median)),
          max: values.map((v) => Math.max(...v)),
        }
      }
      for (const key of ['js', 'rsc'])
        row[key] = groups.map(
          (g) =>
            g.filter((r) => r[kind][key].some(([start]) => start >= 0)).length,
        )
      row.postClickRsc = groups.map(
        (g) =>
          g.flatMap((r) => r[kind].rsc).filter(([start]) => start >= 0).length,
      )
      for (const key of ['shellFrame', 'genericFrame', 'pendingFrame'])
        row[key] = groups.map(
          (g) => g.filter((r) => Number.isFinite(r[kind][key])).length,
        )
      row.shellTime = groups.map((g) => {
        const times = g.map((r) => r[kind].shellFrame).filter(Number.isFinite)
        return times.length ? median(times) : null
      })
    }
  }
  return result
}
function sample(category, readValues, counts = 45) {
  const runs = builds.map((k) =>
    trials.map((i) => {
      const group = paired[[k, category, i].join('.')]
      if (counts === 45) {
        assert.equal(group.samples, 45)
        assert.equal(group.warmups, 15)
      }
      const series = readValues(group)
      assert.equal(series.length, counts)
      return series
    }),
  )
  return {
    median: compare(runs.map((x) => median(x.map(median)))),
    p95: compare(runs.map((x) => median(x.map((v) => quantile(v, 0.95))))),
    ...(category === 'measure'
      ? { perSecond: runs.map((x) => median(x.map(rate))) }
      : {}),
  }
}
for (const id of [
  'srgb',
  'prism',
  'p3',
  'dense',
  'npm',
  'http',
  'cli',
  'require',
]) {
  summary.runtime[id] = sample('measure', (g) => g.results[id].ms)
  if (!paired['before.crossings'][id]) continue
  const digest = paired['before.crossings'][id].sha256
  for (const side of builds) {
    const crossings = paired[side + '.crossings'][id]
    assert.equal(crossings.sha256, digest)
    assert.equal(crossings.toWasm.palette, 1)
    for (const i of trials)
      assert.equal(paired[side + '.measure.' + i].results[id].sha256, digest)
    if (id !== 'npm')
      assert.equal(paired[side + '.bridge'].results[id].sha256, digest)
  }
  summary.work[id] = builds.map((side) => {
    const b = paired[side + '.bridge'].results[id]
    const calls = paired[side + '.crossings'][id]
    return {
      hostCalls: Object.values(calls.toHost).reduce((a, b) => a + b, 0),
      converts: calls.toWasm.convert || 0,
      v8Bytes: median(
        trials.map(
          (i) => paired[side + '.measure.' + i].results[id].v8BytesPerOp,
        ),
      ),
      ...(b
        ? {
            call: median(b.callMs),
            outside: median(b.outsideMs),
            wire: b.wireBytes,
          }
        : {}),
    }
  })
}
summary.runtime.firstCall = sample(
  'measure',
  (g) => g.results.require.firstCallMs,
)
for (const [category, types, digest] of [
  ['selection', ['inspect', 'scale'], 'sha256'],
  ['interactions', ['hue', 'drag', 'css'], 'colorsSha256'],
]) {
  for (const key of types) {
    const expected = paired['before.' + category + '.1'][key][digest]
    assert.ok(expected)
    for (const timing of ['gridMs', 'paintMs'])
      summary.browser[key + '.' + timing] = sample(category, (g) => {
        assert.equal(g[key][digest], expected)
        assert.equal(g.chrome, before.chrome)
        assert.equal(g.rate, 4)
        return g[key][timing]
      })
  }
}
summary.browser.library = sample(
  'library',
  (g) => g.warmClickToPaintMs.samples,
  12,
)
for (const key of [
  'load',
  'open80',
  'switch',
  'reopen80',
  'return',
  'inspect12',
  'edit',
  'hue12',
  'rows12',
  'cancel',
]) {
  const steps = builds.map((k) => paired[k + '.activity'][key])
  assert.equal(steps[0].sha256, steps[1].sha256)
  if (key === 'hue12')
    for (const step of steps) assert.equal(step.wasm.palette, 12)
  if (key === 'rows12') assert.equal(steps[1].wasm.palette ?? 0, 0)
  summary.activity[key] = steps.map(({ wasm, bytes }) => ({
    palette: wasm.palette || 0,
    preferWhite: wasm.prefer_white || 0,
    bytes,
  }))
}
console.log(JSON.stringify(summary, null, 2))
