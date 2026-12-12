import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { OPTIONS, POST } from '@/app/api/v1/palettes/route'
import { generatePalette } from '../generate'

const ocean = { name: 'ocean', anchor: '#2563eb', supporting: ['#67e8f9'] }
const input = {
  name: 'Coast',
  scales: [ocean, { name: 'coral', anchor: '#f06449' }],
}
const url = 'https://example.org/api/v1/palettes'
function post(body: string | Uint8Array<ArrayBuffer>, headers = {}) {
  return POST(
    new Request(url, {
      method: 'POST',
      body,
      headers: { 'Content-Type': 'application/json', ...headers },
    }),
  )
}

describe('POST /api/v1/palettes', () => {
  beforeEach(() => {
    vi.stubEnv('VERCEL', undefined)
    vi.stubEnv('PALETTE_API_ENABLED', undefined)
  })
  afterEach(() => vi.unstubAllEnvs())

  it('matches the package and ignores the supplied host for previews', async () => {
    const response = await post(JSON.stringify(input), {
      'Content-Type': 'application/json; charset=utf-8',
    })
    expect(response.status).toBe(200)
    expect(response.headers.get('Cache-Control')).toBe('no-store')
    expect(response.headers.get('Access-Control-Allow-Origin')).toBe('*')
    expect(await response.json()).toEqual(generatePalette(input))
  })

  it('allows browser requests from other sites', () => {
    const response = OPTIONS()
    expect(response.status).toBe(204)
    expect(response.headers.get('Access-Control-Allow-Origin')).toBe('*')
    expect(response.headers.get('Access-Control-Allow-Methods')).toContain(
      'POST',
    )
    expect(response.headers.get('Access-Control-Allow-Headers')).toContain(
      'Content-Type',
    )
  })

  it('rejects non-JSON, malformed bodies, invalid encoding and oversize streams', async () => {
    expect((await post('{}', { 'Content-Type': 'text/plain' })).status).toBe(
      415,
    )
    expect((await post('{')).status).toBe(400)
    expect((await post(new Uint8Array([34, 255, 34]))).status).toBe(400)
    expect((await post('{}', { 'Content-Length': '8193' })).status).toBe(413)
    const bytes = new TextEncoder().encode('é'.repeat(4097))
    expect((await post(bytes)).status).toBe(413)
    expect((await post(JSON.stringify(input).padEnd(8192))).status).toBe(200)
  })

  it('accepts five scales with five keys each', async () => {
    const scales = Array.from({ length: 5 }, (_, i) => ({
      name: 'scale-' + i,
      anchor: '#111',
      supporting: ['#333', '#555', '#777', '#999'],
    }))
    const response = await post(JSON.stringify({ scales }))
    expect(response.status).toBe(200)
    expect(await response.json()).toEqual(generatePalette({ scales }))
  })

  it.each([
    [null, 'palette'],
    [{ scales: Array(6).fill(ocean) }, 'scales'],
    [
      { scales: [{ ...ocean, supporting: Array(5).fill('#fff') }] },
      'scales[0].supporting',
    ],
    [{ scales: [{ ...ocean, anchor: 'bad' }] }, 'scales[0].anchor'],
  ])('returns a field error for %j', async (invalid, field) => {
    const response = await post(JSON.stringify(invalid))
    expect(response.status).toBe(422)
    expect(response.headers.get('Access-Control-Allow-Origin')).toBe('*')
    expect(await response.json()).toEqual({
      error: { field, message: expect.any(String) },
    })
  })

  it('requires an explicit opt-in for each Vercel project', async () => {
    vi.stubEnv('VERCEL', '1')
    expect((await post(JSON.stringify(input))).status).toBe(503)
    vi.stubEnv('PALETTE_API_ENABLED', '1')
    expect((await post(JSON.stringify(input))).status).toBe(200)
  })

  it('can disable the public API while local generation still works', async () => {
    vi.stubEnv('PALETTE_API_ENABLED', '0')
    expect((await post(JSON.stringify(input))).status).toBe(503)
    expect(generatePalette(input).scales).toHaveLength(2)
  })
})
