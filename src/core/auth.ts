import { createHash, timingSafeEqual } from 'node:crypto'

function sha256(value: string): Buffer {
  return createHash('sha256').update(value, 'utf8').digest()
}

export function extractApiKey(headers: Headers, queryUrl: URL): string | null {
  const authHeader = headers.get('authorization')
  if (authHeader) {
    const match = authHeader.match(/^Bearer\s+(.+)$/i)
    if (match?.[1]) return match[1].trim()
  }
  const headerKey = headers.get('x-api-key')
  if (headerKey?.trim()) return headerKey.trim()

  const queryKey = queryUrl.searchParams.get('key') ?? queryUrl.searchParams.get('api_key')
  if (queryKey?.trim()) return queryKey.trim()

  return null
}

export function verifyApiKey(provided: string | null, expected: string): boolean {
  if (!provided || !expected) return false
  // Hashing both inputs guarantees fixed 32-byte buffers for timingSafeEqual
  return timingSafeEqual(sha256(provided), sha256(expected))
}
