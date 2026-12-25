// Validate the run and derive the numbers in the comparison. Pass a
// collect.mjs results.ndjson to analyze a local rerun.
import { readFileSync } from 'node:fs'
import assert from 'node:assert/strict'
const read = (path) =>
  Object.fromEntries(
    readFileSync(path, 'utf8')
      .trim()
      .split('\n')
      .map((line) => {
        const { name, data } = JSON.parse(line)
        return [name, data]
      }),
  )
const saved = (name) =>
  new URL('./results/' + name + '.ndjson', import.meta.url)
const data = read(process.argv[2] || saved('mac-mini'))
const before = process.argv[2] ? null : read(saved('before'))
const checks = process.argv[2] ? null : read(saved('checks'))
const trials = [1, 2, 3]
const engines = ['srgb', 'prism', 'p3', 'dense']
const both = (fn) => ({ reference: fn('reference'), blood: fn('blood') })
function quantile(values, p) {
  assert.ok(values.every(Number.isFinite))
  return [...values].sort((a, b) => a - b)[Math.ceil(values.length * p) - 1]
}
const median = (values) => quantile(values, 0.5)
const p95 = (values) => quantile(values, 0.95)
const rate = (values) => (1000 * values.length) / values.reduce((a, b) => a + b)
const rounds = (name, fn) => trials.map((n) => fn(data[name + '.' + n], n))
function check(row) {
  assert.equal(row.warmups, 15)
  assert.equal(row.samples ?? row.sampleCount, 45)
}
const { bridge, sizes, environment } = data
check(bridge)
if (before) {
  assert.equal(before.environment.revision, environment.reference)
  assert.equal(before.environment.lock, environment.lock)
  assert.equal(before.environment.node, environment.node)
  assert.equal(checks.environment.revision, environment.revision)
  assert.equal(checks.environment.wasm, sizes.wasm.sha256)
  for (const version of ['v20.9.0', 'v26.13.1']) {
    const parity = checks['parity.' + version]
    assert.deepEqual(parity.failures, {})
    assert.equal(
      Object.values(parity.checks).reduce((n, x) => n + x, 0),
      parity.total,
    )
  }
  assert.deepEqual(checks['contracts.' + environment.node], data.contracts)
  assert.deepEqual(checks.rollback.contracts, data.contracts)
  assert.deepEqual(checks.rollback.preview, checks.preview)
  assert.equal(checks.preview.swatches, 100)
  assert.deepEqual(checks.rollback.browser.chromium, data.browsers.chromium)
  assert.deepEqual(checks.nextDev.chromium, data.browsers.chromium)
  assert.ok(checks.blocked.blood.blocked && checks.blocked.blood.diagnostic)
  assert.equal(checks.blocked.reference.library, checks.blocked.blood.library)
  const repeat = read(saved('repeat'))
  for (const key of ['sizes', 'crossings', 'contracts', 'browsers'])
    assert.deepEqual(repeat[key], data[key])
  for (const version of ['reference', 'blood']) {
    assert.equal(
      repeat[version + '.build.1'].pack.integrity,
      data[version + '.build.1'].pack.integrity,
    )
    assert.deepEqual(
      repeat[version + '.browser'].captures,
      data[version + '.browser'].captures,
    )
  }
}
const paired = trials.map((i) => data['paired.' + i])
for (const trial of paired) check(trial)
for (const i of trials) {
  assert.equal(data['blood.build.' + i].imageSha256, sizes.wasm.sha256)
  for (const version of ['reference', 'blood']) {
    const measured = data[version + '.measure.' + i]
    const edits = data[version + '.interactions.' + i]
    const pack = data[version + '.build.' + i].pack
    assert.equal(pack.integrity, data[version + '.build.1'].pack.integrity)
    if (before && version === 'reference')
      assert.equal(pack.integrity, before.pack.integrity)
    check(measured)
    check(edits)
    for (const [k, v] of Object.entries(measured.results)) {
      assert.equal(v.ms.length, 45)
      if (!v.sha256) continue
      assert.equal(v.sha256, data['reference.measure.1'].results[k].sha256)
      if (before) assert.equal(v.sha256, before.measure.results[k].sha256)
      if (engines.includes(k)) assert.equal(bridge.results[k].sha256, v.sha256)
      assert.equal(data.crossings[k].sha256, v.sha256)
    }
    for (const key of ['hue', 'css', 'drag']) {
      assert.equal(edits[key].gridMs.length, 45)
      assert.equal(edits[key].paintMs.length, 45)
      assert.equal(
        edits[key].colorsSha256,
        data['reference.interactions.1'][key].colorsSha256,
      )
      if (before?.interactions[key])
        assert.equal(
          edits[key].colorsSha256,
          before.interactions[key].colorsSha256,
        )
    }
  }
}
for (const v of Object.values(data.browsers)) assert.equal(v.failures, 0)
assert.deepEqual(
  data['reference.browser'].captures,
  data['blood.browser'].captures,
)
if (before)
  assert.deepEqual(before.browser.captures, data['blood.browser'].captures)
function compare(stats) {
  const { reference: a, blood: b } = both(stats)
  return {
    reference: a,
    blood: b,
    medianRatio: a.median / b.median,
    p95Ratio: a.p95 / b.p95,
  }
}
const rows = {}
function sampled(path, select) {
  return compare((v) => {
    const samples = rounds(v + '.' + path, select)
    return {
      median: median(samples.map(median)),
      p95: median(samples.map(p95)),
    }
  })
}
for (const [i, key] of engines.entries()) {
  const row = (rows[key] = compare((version) => {
    const baseline = version === 'reference'
    const raw = paired.map((p) => p.results[i + (baseline ? 0 : 4)])
    assert.ok(
      raw.every(
        (r) =>
          r.version === (baseline ? 'baseline' : 'current') &&
          r.name === paired[0].results[i].name,
      ),
    )
    return {
      median: median(raw.map((r) => r.medianMs)),
      p95: median(raw.map((r) => r.p95Ms)),
    }
  }))
  if (before)
    row.initial = ['medianMs', 'p95Ms'].map((metric) =>
      median(trials.map((n) => before['engine.' + n].results[i][metric])),
    )
}
for (const key of ['npm', 'http', 'cli', 'require'])
  rows[key] = sampled('measure', (r) => r.results[key].ms)
rows.firstCall = sampled('measure', (r) => r.results.require.firstCallMs)
for (const key of [...engines, 'npm', 'http', 'cli']) {
  rows[key].opsPerSecond = both((v) =>
    median(rounds(v + '.measure', (m) => rate(m.results[key].ms))),
  )
  if (key !== 'http' && key !== 'cli')
    rows[key].v8BytesPerOp = both((v) =>
      median(rounds(v + '.measure', (m) => m.results[key].v8BytesPerOp)),
    )
}
for (const edit of ['hue', 'drag', 'css']) {
  for (const metric of ['gridMs', 'paintMs'])
    rows[edit + '.' + metric] = sampled('interactions', (r) => r[edit][metric])
}
const building = both((v) => {
  const values = (fn) => median(rounds(v + '.build', fn))
  const { size, unpackedSize } = data[v + '.build.1'].pack
  return {
    compileMs: values((b) => b.compileMs || 0),
    stageSeconds: values((b) => b.stage?.wallSeconds || 0),
    nextSeconds: values((b) => b.next.wallSeconds),
    totalSeconds: values(
      (b) => b.next.wallSeconds + (b.stage?.wallSeconds || 0),
    ),
    packSeconds: values((b) => b.pack.wallSeconds),
    size,
    unpackedSize,
    maxRssBytes: values((b) => b.next.maxRssBytes),
  }
})
const browser = both((v) => ({
  dashboard: data[v + '.browser']['/dashboard'].median,
  editor: data[v + '.browser']['/palettes/1/edit'].median,
  library: { ...data[v + '.library'].warmClickToPaintMs, samples: undefined },
  coldRssKiB: median(
    rounds(v + '.measure', (m) => median(m.results.require.rssKiB)),
  ),
  serverStartMs: data[v + '.startupMs'],
  firstRequestMs: data[v + '.measure.1'].results.http.firstMs,
}))
if (checks) {
  for (const name of ['reference', 'blood']) {
    const library = [
      data[name + '.library'],
      ...[2, 3, 4, 5].map((i) => checks[name + '.library.' + i]),
    ]
    assert.ok(
      library.every(
        (x) => x.records === 80 && x.warmClickToPaintMs.samples.length === 12,
      ),
    )
    browser[name].libraryFiveTrials = {
      first: median(library.map((x) => x.firstSelectionMs)),
      median: median(library.map((x) => x.warmClickToPaintMs.median)),
      p95: median(library.map((x) => x.warmClickToPaintMs.p95)),
    }
  }
}
const series = (entries) =>
  Object.fromEntries(
    Object.entries(entries)
      .filter(([, x]) => Array.isArray(x))
      .map(([k, x]) => [k, [median(x), p95(x)]]),
  )
const boundary = { init: series(bridge.initialization), bytes: bridge.bytes }
const native = { slots: 0, differences: 0, maxAbsoluteDifference: 0 }
if (checks) native.libmDifferences = 0
for (const key of engines) {
  const { kernelMs, ...replay } = bridge.native[key]
  assert.equal(kernelMs.length, 45)
  native.slots += replay.slots
  native.differences += Object.values(replay.differences).reduce(
    (sum, n) => sum + n,
    0,
  )
  native.maxAbsoluteDifference = Math.max(
    native.maxAbsoluteDifference,
    replay.maxAbsoluteDifference,
  )
  if (checks) {
    const { libm, ...control } = checks.nativeControl[key]
    assert.deepEqual(control, replay)
    native.libmDifferences += libm.differences
  }
}
native.maxAbsoluteDifference = native.maxAbsoluteDifference.toExponential(4)
for (const k of engines)
  boundary[k] = {
    wireBytes: bridge.results[k].wireBytes,
    ...series(bridge.results[k]),
  }
console.log(
  JSON.stringify(
    { environment, rows, building, browser, sizes, boundary, native },
    (k, v) => (typeof v === 'number' ? +v.toFixed(5) : v),
    2,
  ),
)
