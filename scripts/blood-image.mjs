// Read the exact same embedded image that Next and the CommonJS package use.
// Keeping it in a TS string lets synchronous callers work without a WASM
// fetch, a public URL, an async initializer or a bundler-specific loader.
import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'

export const sha256 = (data) => createHash('sha256').update(data).digest('hex')
export const imageFile = new URL('../src/engine/image.ts', import.meta.url)

export function readImage() {
  const text = readFileSync(imageFile, 'utf8')
  const data = text.match(/^const binary: string = '([a-zA-Z0-9+/=]+)'$/m)
  if (!data) throw new Error('Missing Blood image. Run npm run blood:build.')
  return Buffer.from(data[1], 'base64')
}
