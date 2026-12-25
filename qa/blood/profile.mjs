// Self samples only. Keep paths local and publish the counted frames.
import { Session } from 'node:inspector/promises'
import { existsSync, readFileSync } from 'node:fs'
import { basename } from 'node:path'

// Resolve the release binary's indexes with LLD's companion map. Do
// not add symbols to the artifact timed or shipped by the experiment.
function symbols() {
  const directory = existsSync('.tonal-blood-build') ? '..' : 'build'
  if (!existsSync(directory + '/tonal.map')) return []
  const wasm = new WebAssembly.Module(readFileSync(directory + '/tonal.wasm'))
  const imports = WebAssembly.Module.imports(wasm).filter(
    (x) => x.kind === 'function',
  )
  const map = readFileSync(directory + '/tonal.map', 'utf8')
    .split(/ CODE\n/)[1]
    .split(/ DATA\n/)[0]
  const functions = Array.from(map.matchAll(/:\(([^)]+)\)/g), ([, name]) =>
    name.replace(/^blood\$tonal_tonal\./, '').replace(/\$[a-f0-9]{32}$/, ''),
  )
  return [...imports.map((x) => x.name), ...functions]
}

async function collect() {
  const { workloads } = await import('./workloads.mjs')
  const runs = Object.values(workloads)
  function run(n) {
    for (let i = 0; i < n; i++)
      for (const fn of i % 2 === 0 ? runs : [...runs].reverse()) fn()
  }
  run(15)
  const session = new Session()
  session.connect()
  try {
    await session.post('Profiler.enable')
    await session.post('Profiler.setSamplingInterval', { interval: 100 })
    await session.post('Profiler.start')
    run(45)
    return (await session.post('Profiler.stop')).profile
  } finally {
    session.disconnect()
  }
}
const file = process.argv[2]
const profile = file ? JSON.parse(readFileSync(file, 'utf8')) : await collect()
const names = file ? [] : symbols()
const groups = {},
  frames = {}
let total = 0
for (const { callFrame: f, hitCount: n } of profile.nodes) {
  if (!n) continue
  const wasm = f.url.startsWith('wasm:')
  const name = wasm ? 'WASM' : basename(f.url.split('?')[0])
  const line = f.lineNumber + 1
  const group =
    name === 'color.cjs' && line >= 6 && line <= 48
      ? 'Color.js matrix multiplication'
      : name === 'color.cjs'
        ? 'Other Color.js'
        : wasm
          ? 'WASM'
          : f.functionName === 'wasm-to-js'
            ? 'WASM to Math'
            : f.functionName === '(garbage collector)'
              ? 'Garbage collection'
              : 'Other'
  const index = f.functionName.match(/^wasm-function\[(\d+)\]$/)?.[1]
  const label = [name, wasm ? '' : line, names[index] || f.functionName]
    .filter(Boolean)
    .join(' ')
  total += n
  groups[group] = (groups[group] || 0) + n
  frames[label] = (frames[label] || 0) + n
}
const ordered = (table) =>
  Object.fromEntries(Object.entries(table).sort((a, b) => b[1] - a[1]))
console.log(
  JSON.stringify(
    { total, groups: ordered(groups), frames: ordered(frames) },
    null,
    2,
  ),
)
