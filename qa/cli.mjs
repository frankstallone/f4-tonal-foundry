// Run from the repository root after npm ci with node --test qa/cli.mjs.
import assert from 'node:assert/strict'
import { execFileSync, spawnSync } from 'node:child_process'
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { after, before, test } from 'node:test'

const cwd = mkdtempSync(join(tmpdir(), 'tonal-foundry-cli-'))
const load = createRequire(join(cwd, 'package.json'))
const { version } = createRequire(import.meta.url)(
  '../packages/tonal-foundry/package.json',
)
const coast = {
  name: 'Coast 🌊',
  scales: [
    { name: 'ocean', anchor: '#2563eb', supporting: ['#67e8f9'] },
    { name: 'coral', anchor: '#f06449' },
  ],
}

after(() => rmSync(cwd, { recursive: true, force: true }))
before(() => {
  execFileSync('npm', [
    'pack',
    './packages/tonal-foundry',
    '--pack-destination',
    cwd,
    '--silent',
  ])
  writeFileSync(join(cwd, 'package.json'), '{"private":true}')
  execFileSync(
    'npm',
    [
      'install',
      '--no-audit',
      '--no-fund',
      '--ignore-scripts',
      '--prefer-offline',
      `./tonal-foundry-${version}.tgz`,
    ],
    { cwd },
  )
})

function run(args, input = '', status = 0) {
  const result = spawnSync('npx', ['--offline', 'tonal-foundry', ...args], {
    cwd,
    input,
    encoding: 'utf8',
    timeout: 10000,
  })
  assert.ifError(result.error)
  assert.equal(result.status, status, result.stderr)
  if (status === 0) {
    assert.equal(result.stderr, '')
    return result.stdout
  }
  assert.equal(result.stdout, '')
  return JSON.parse(result.stderr).error
}

test('npx resolves the installed executable and reports the package version', () => {
  assert.equal(run(['--version']).trim(), version)
  assert.match(run(['--help']), /Usage: tonal-foundry/)
})

test('file and piped input return exactly the library palette', () => {
  const expected = load('tonal-foundry').generatePalette(coast)
  const input = JSON.stringify(coast)
  writeFileSync(join(cwd, 'brand colors.json'), input)
  assert.deepEqual(JSON.parse(run(['brand colors.json'])), expected)
  assert.deepEqual(JSON.parse(run([], input)), expected)
  assert.deepEqual(JSON.parse(run(['-'], input)), expected)
})

test('invalid palettes preserve the engine field and message on stderr', () => {
  const invalid = { scales: [{ name: 'ocean', anchor: 'bad' }] }
  const error = run([], JSON.stringify(invalid), 1)
  assert.equal(error.field, 'scales[0].anchor')
  assert.match(error.message, /opaque/)
})

test('input and usage errors leave stdout empty', () => {
  assert.match(run(['missing.json'], '', 1).message, /missing.json/)
  assert.match(run([], '{', 1).message, /JSON/)
  assert.match(run(['--unknown'], '', 1).message, /Unknown option/)
  assert.match(run(['a', 'b'], '', 1).message, /one input/)
})
