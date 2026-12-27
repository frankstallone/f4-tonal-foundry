// node --import tsx --test qa/blood/release.test.mjs
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import {
  cpSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs'
import { createRequire } from 'node:module'
import { join } from 'node:path'
import test from 'node:test'
import {
  bloodVersion,
  checkBloodVersion,
  readImage,
  sha256,
} from '../../scripts/blood-image.mjs'
import { coast } from './coast.mjs'

test('the compiler must match the manifest pin with or without build details', () => {
  const release = 'blood ' + bloodVersion
  checkBloodVersion(release + '\n')
  checkBloodVersion(release + ' (store vintage #e480e909)\n')
  for (const version of ['blood 0.0.22', release + '0', release + '-dev'])
    assert.throws(() => checkBloodVersion(version), /Expected Blood/)
})

test('the API actually invokes the committed Blood palette export', async (t) => {
  const require = createRequire(import.meta.url)
  const images = new WeakMap()
  const NativeModule = WebAssembly.Module
  const NativeInstance = WebAssembly.Instance
  t.after(() => {
    WebAssembly.Module = NativeModule
    WebAssembly.Instance = NativeInstance
  })
  WebAssembly.Module = new Proxy(NativeModule, {
    construct(target, args) {
      const compiled = Reflect.construct(target, args)
      images.set(compiled, sha256(args[0]))
      return compiled
    },
  })
  const calls = []
  WebAssembly.Instance = new Proxy(NativeInstance, {
    construct(target, args) {
      const instance = Reflect.construct(target, args)
      const e = instance.exports
      if (!e.palette) return instance
      return {
        exports: {
          ...e,
          palette(...values) {
            calls.push(images.get(args[0]))
            return e.palette(...values)
          },
        },
      }
    },
  })
  const { POST } = require('../../app/api/v1/palettes/route.ts')
  const response = await POST(
    new Request('http://localhost/api/v1/palettes', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(coast),
    }),
  )
  assert.equal(response.status, 200)
  assert.deepEqual(calls, [sha256(readImage())])
  assert.equal(
    sha256(await response.text()),
    '63b9f61c1639ad05c39dc1681f0bcb696b935f44d13b119c09be920ac044eb01',
  )
  assert.equal(
    Object.keys(require.cache).some((k) => k.includes('/colorjs.io/')),
    false,
  )
})

test('a stale image, source or CSS registry fails the ordinary build check', (t) => {
  mkdirSync('build', { recursive: true })
  const dir = mkdtempSync('build/image-test-')
  t.after(() => rmSync(dir, { recursive: true }))
  for (const path of [
    'blood',
    'src/engine/image.ts',
    'src/engine/css-data.ts',
    'scripts/build-blood.mjs',
    'scripts/blood-image.mjs',
    'scripts/blood-css.mjs',
  ]) {
    cpSync(path, join(dir, path), {
      recursive: true,
      filter: (path) => !path.endsWith('/.blood'),
    })
  }
  const verify = () =>
    execFileSync(process.execPath, ['scripts/build-blood.mjs', '--verify'], {
      cwd: dir,
      stdio: 'pipe',
    })
  verify()
  for (const file of [
    'blood/package.blood',
    'blood/rgb.blood',
    'src/engine/image.ts',
    'src/engine/css-data.ts',
  ]) {
    const path = join(dir, file)
    const clean = readFileSync(path, 'utf8')
    // An empty but valid WASM module should also fail the image check.
    let changed = clean + '\n'
    if (file.endsWith('image.ts'))
      changed = clean.replace(
        /binary: string = '.*'/,
        "binary: string = 'AGFzbQEAAAA='",
      )
    if (file.endsWith('package.blood'))
      changed = clean.replace(bloodVersion, '0.0.22')
    assert.notEqual(changed, clean)
    writeFileSync(path, changed)
    assert.throws(verify, /Stale or modified/)
    writeFileSync(path, clean)
  }
  verify()
})
