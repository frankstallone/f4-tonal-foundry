// Read the exact same embedded image that Next and the CommonJS package use.
// Keeping it in a TS string lets synchronous callers work without a WASM
// fetch, a public URL, an async initializer or a bundler-specific loader.
import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'

export const sha256 = (data) => createHash('sha256').update(data).digest('hex')
export const imageFile = new URL('../src/engine/image.ts', import.meta.url)
const manifest = new URL('../blood/package.blood', import.meta.url)
export const bloodVersion = readFileSync(manifest, 'utf8').match(
  /^\s*toolchain:\s*"(\d+\.\d+\.\d+)"\s*$/m,
)?.[1]
if (!bloodVersion)
  throw new Error('Missing toolchain pin in blood/package.blood')

export function checkBloodVersion(output) {
  // Release builds may include a store vintage or commit after the version.
  const [name, version] = output.trim().split(/\s+/)
  if (name !== 'blood' || version !== bloodVersion)
    throw new Error('Expected Blood ' + bloodVersion + ', got ' + output)
}

export function readImage() {
  const text = readFileSync(imageFile, 'utf8')
  const data = text.match(/^const binary: string = '([a-zA-Z0-9+/=]+)'$/m)
  if (!data) throw new Error('Missing Blood image. Run npm run blood:build.')
  return Buffer.from(data[1], 'base64')
}
