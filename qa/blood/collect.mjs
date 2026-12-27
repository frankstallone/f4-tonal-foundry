// Repeat the Mac comparison using clean git archives, one process at a
// time. Requires the pinned toolchain and a populated npm cache. See README.
import assert from 'node:assert/strict'
import { spawn, spawnSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import {
  appendFileSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
} from 'node:fs'
import { cpus, homedir, release, tmpdir, totalmem } from 'node:os'
import { join, resolve } from 'node:path'
import { once } from 'node:events'
import { checkBloodVersion } from '../../scripts/blood-image.mjs'

const reference = '310e83bed0737abfb5b5230095927f7d34eab071'
const node = process.execPath
const compiler = process.env.BLOOD || join(homedir(), '.blood/bin/blood')
const sdk = process.env.BLOOD_WASI_SDK || resolve('build/wasi-sdk-29')
const linker = join(sdk, 'bin/wasm-ld')
const scratch = mkdtempSync(join(tmpdir(), 'tonal-comparison-'))
const env = {
  ...process.env,
  HUSKY: '0',
  NEXT_TELEMETRY_DISABLED: '1',
  BLOOD: compiler,
  BLOOD_TOOLCHAIN: 'local',
  // Reset only the workspace store between trials, as with the old .blood/.
  BLOOD_DB: join(scratch, 'blood-store'),
  BLOOD_WASI_SDK: sdk,
}
const digest = (data) => createHash('sha256').update(data).digest('hex')
const sha = (file) => digest(readFileSync(file))
const ref = join(scratch, 'reference')
const project = join(scratch, 'experiment')
const source = join(project, 'blood')
const qa = (file) => join(project, 'qa', file + '.mjs')
const children = new Set()
mkdirSync('build', { recursive: true })
const dir = mkdtempSync(resolve('build/results-'))
const log = join(dir, 'results.ndjson')
console.log('Saving results to', log)
function record(name, data) {
  appendFileSync(log, JSON.stringify({ name, data }) + '\n')
  console.log(name)
}
function run(cwd, args, extra = {}) {
  const proc = spawnSync(args[0], args.slice(1), {
    env,
    cwd,
    encoding: 'utf8',
    maxBuffer: 64 * 1024 * 1024,
    ...extra,
  })
  if (proc.error) throw proc.error
  if (proc.status !== 0)
    throw new Error(
      [args.join(' '), proc.status, proc.stdout, proc.stderr].join('\n'),
    )
  return proc
}
function command(cwd, ...args) {
  return run(cwd, args).stdout.trim()
}
function json(cwd, ...args) {
  return JSON.parse(command(cwd, node, ...args))
}
function cold(cwd, ...args) {
  const { stdout, stderr } = run(cwd, ['/usr/bin/time', '-l', ...args])
  const [, wall, user, sys] = stderr.match(
    /([\d.]+) real\s+([\d.]+) user\s+([\d.]+) sys/,
  )
  const maxRSS = Number(stderr.match(/(\d+)\s+maximum resident set size/)[1])
  return {
    stdout,
    stats: {
      wallSeconds: +wall,
      userSeconds: +user,
      systemSeconds: +sys,
      maxRssBytes: maxRSS,
    },
  }
}
function checkout(cwd, revision) {
  mkdirSync(cwd)
  const input = run('.', ['git', 'archive', revision], {
    encoding: 'buffer',
  }).stdout
  run(cwd, ['tar', '-xf', '-'], { input })
  run(cwd, ['npm', 'ci', '--offline', '--no-fund', '--no-audit'])
}
function clear(cwd, ...paths) {
  for (const file of paths) {
    const path = join(cwd, file)
    assert.ok(path.startsWith(scratch + '/'))
    if (existsSync(path)) rmSync(path, { recursive: true })
  }
}
function build(name, cwd) {
  const entry = {}
  if (cwd === project) {
    clear(scratch, 'blood-store')
    clear(project, 'build/tonal.wasm', 'build/tonal.map')
    const { stats, stdout } = cold(project, 'npm', 'run', 'blood:check')
    entry.stage = stats
    entry.compileMs = Number(
      stdout.match(/Blood build and link \(ms\) ([\d.]+)/)[1],
    )
    entry.imageSha256 = sha(join(project, 'build/tonal.wasm'))
  }
  clear(
    cwd,
    '.next',
    'next-env.d.ts',
    'tsconfig.tsbuildinfo',
    'packages/tonal-foundry/dist',
  )
  entry.next = cold(cwd, 'npm', 'run', 'build').stats
  const { stats, stdout } = cold(
    cwd,
    'npm',
    'pack',
    './packages/tonal-foundry',
    '--pack-destination',
    scratch,
    '--json',
  )
  const [{ size, unpackedSize, integrity }] = JSON.parse(stdout)
  entry.pack = { ...stats, size, unpackedSize, integrity }
  record(name, entry)
}
async function serve(cwd) {
  const started = performance.now()
  const child = spawn(
    node,
    [
      'node_modules/next/dist/bin/next',
      'start',
      '--hostname',
      '127.0.0.1',
      '--port',
      '0',
    ],
    { cwd, env, stdio: ['ignore', 'pipe', 'inherit'] },
  )
  children.add(child)
  child.once('exit', () => children.delete(child))
  return new Promise((resolve, reject) => {
    const timer = setTimeout(
      () => reject(new Error('Next.js startup timeout')),
      30000,
    )
    let text = ''
    child.on('error', reject)
    child.once('exit', (code) => {
      clearTimeout(timer)
      reject(new Error('Next exited with ' + code))
    })
    child.stdout.on('data', (chunk) => {
      text += chunk
      if (text.includes('Ready in')) {
        clearTimeout(timer)
        resolve({
          origin: text.match(/http:\/\/127\.0\.0\.1:\d+/)[0],
          ms: performance.now() - started,
        })
      }
    })
  })
}
function browser(cwd, origin, name) {
  const capture = join(dir, name)
  const lines = command(
    cwd,
    node,
    qa('performance/browser'),
    origin,
    capture,
  ).split('\n')
  const result = { version: lines[0], captures: {} }
  for (const line of lines.slice(1)) {
    const [route, raw] = line.split(/ (.*)/)
    result[route] = JSON.parse(raw)
  }
  for (const view of ['editor', 'dashboard'])
    result.captures[view] = sha(join(capture, view + '.png'))
  return result
}

try {
  const revision = command('.', 'git', 'rev-parse', 'HEAD')
  const blood = command('.', compiler, '--version')
  checkBloodVersion(blood)
  const linkerVersion = command('.', linker, '--version')
  const lock = sha('package-lock.json')
  record('environment', {
    date: new Date().toISOString(),
    reference,
    revision,
    lock,
    node: process.version,
    npm: command('.', 'npm', '--version'),
    blood,
    linkerVersion,
    wasmClang: command('.', join(sdk, 'bin/clang'), '--version').split('\n')[0],
    clang: command('.', 'clang', '--version').split('\n')[0],
    os: release(),
    macOS: command('.', 'sw_vers', '-productVersion'),
    arch: process.arch,
    cpu: cpus()[0].model,
    cores: cpus().length,
    ram: totalmem(),
  })
  for (const [cwd, commit] of [
    [ref, reference],
    [project, revision],
  ]) {
    checkout(cwd, commit)
    assert.equal(sha(join(cwd, 'package-lock.json')), lock)
  }
  const pair = [
    ['reference', ref],
    ['blood', project],
  ]
  for (let i = 1; i <= 3; i++) {
    for (const [name, cwd] of i % 2 ? pair : [...pair].reverse())
      build(name + '.build.' + i, cwd)
    const raw = command(
      project,
      node,
      '--import',
      'tsx',
      qa('performance/engine'),
      ref,
    )
    assert.ok(
      raw.startsWith(
        'Output parity passed for 160 scales and 5 Prism palette configurations.',
      ),
    )
    record('paired.' + i, JSON.parse(raw.slice(raw.indexOf('{'))))
  }
  run(source, [
    compiler,
    'build',
    'tonal',
    '--release',
    '--opt',
    '3',
    '--emit',
    'staticlib',
    '--emit-header',
    '../build/tonal.h',
    '-o',
    '../build/libtonal.a',
  ])
  run(project, [
    'clang',
    '-std=c17',
    '-O3',
    '-Wall',
    '-Wextra',
    '-Werror',
    '-I',
    'build',
    'qa/blood/native.c',
    'build/libtonal.a',
    '-lm',
    '-o',
    'build/tonal-native',
  ])
  record('sizes', json(project, qa('blood/sizes'), ref))
  record('crossings', json(project, '--import', 'tsx', qa('blood/crossings')))
  for (const [name, cwd] of pair)
    record(name + '.profile', json(cwd, '--import', 'tsx', qa('blood/profile')))
  record(
    'bridge',
    json(project, '--import', 'tsx', qa('blood/bridge'), 'build/tonal-native'),
  )
  const servers = {}
  for (const [name, cwd] of pair) {
    const { origin, ms } = await serve(cwd)
    servers[name] = origin
    record(name + '.startupMs', ms)
  }
  for (let i = 1; i <= 3; i++) {
    for (const [name, cwd] of i % 2 ? pair : [...pair].reverse()) {
      const origin = servers[name]
      record(
        name + '.measure.' + i,
        json(
          cwd,
          '--expose-gc',
          '--import',
          'tsx',
          qa('blood/measure'),
          origin,
        ),
      )
      record(
        name + '.interactions.' + i,
        json(cwd, qa('blood/interactions'), origin),
      )
    }
  }
  for (const [name, cwd] of pair) {
    const origin = servers[name]
    record(name + '.browser', browser(cwd, origin, name))
    record(name + '.library', json(cwd, qa('performance/library'), origin))
  }
  // Public parity and browser probes run after all timed work.
  record(
    'contracts',
    json(project, qa('blood/contracts'), ref, servers.reference, servers.blood),
  )
  record(
    'browsers',
    json(project, qa('blood/browsers'), ref, servers.reference, servers.blood),
  )
} finally {
  await Promise.all(
    [...children].map((child) => {
      const stopped = once(child, 'exit')
      child.kill('SIGTERM')
      return stopped
    }),
  )
  rmSync(scratch, { recursive: true })
}
