import {
  generatePalette,
  PaletteInputError,
  type PaletteInput,
} from '@/src/engine/generate'

export const maxDuration = 5

const maxBytes = 8192
const headers = {
  'Access-Control-Allow-Origin': '*',
  'Cache-Control': 'no-store',
}

function error(status: number, message: string, field?: string) {
  return Response.json({ error: { message, field } }, { status, headers })
}

export function OPTIONS() {
  return new Response(null, {
    status: 204,
    headers: {
      ...headers,
      'Access-Control-Allow-Methods': 'POST, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type',
      'Access-Control-Max-Age': '86400',
    },
  })
}

// Check streamed bodies too. A request need not send Content-Length.
async function readBody(request: Request) {
  if (Number(request.headers.get('content-length')) > maxBytes) return null
  const reader = request.body?.getReader()
  if (!reader) return ''
  const bytes = new Uint8Array(maxBytes)
  let size = 0
  while (true) {
    const { done, value } = await reader.read()
    if (done) break
    if (size + value.length > maxBytes) {
      await reader.cancel()
      return null
    }
    bytes.set(value, size)
    size += value.length
  }
  return new TextDecoder('utf-8', { fatal: true }).decode(
    bytes.subarray(0, size),
  )
}

export async function POST(request: Request) {
  // Multiple Vercel projects deploy this repository. Only enable generation
  // on the project that has the API rate limit.
  const enabled =
    process.env.PALETTE_API_ENABLED ?? (process.env.VERCEL === '1' ? '0' : '1')
  if (enabled !== '1') {
    return error(503, 'Palette generation is temporarily unavailable.')
  }
  const mediaType = request.headers.get('content-type')?.split(';')[0]
  if (mediaType?.trim().toLowerCase() !== 'application/json') {
    return error(415, 'Send a JSON body with Content-Type application/json.')
  }

  let input: PaletteInput
  try {
    const body = await readBody(request)
    if (body === null)
      return error(413, `The request exceeds ${maxBytes} bytes.`)
    input = JSON.parse(body)
  } catch {
    return error(400, 'Send a valid UTF-8 JSON document.')
  }

  // These limits protect hosted compute. Local callers can use larger palettes.
  if (Array.isArray(input?.scales)) {
    if (input.scales.length > 5) {
      return error(422, 'Send at most five scales.', 'scales')
    }
    for (const [i, scale] of input.scales.entries()) {
      if (Array.isArray(scale?.supporting) && scale.supporting.length > 4) {
        return error(
          422,
          'Send at most four supporting keys per scale.',
          `scales[${i}].supporting`,
        )
      }
    }
  }

  try {
    return Response.json(generatePalette(input), { headers })
  } catch (e) {
    if (e instanceof PaletteInputError) return error(422, e.message, e.field)
    throw e
  }
}
