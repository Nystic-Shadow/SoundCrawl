export interface LyricsQuery {
  track: string
  artist: string
  album?: string | null
  duration?: number | null
  fallback?: Omit<LyricsQuery, 'fallback'>
}

const VERSION_TAG_RE =
  /^(?:(?:\d{4}\s+)?remaster(?:ed)?(?:\s+\d{4})?(?:\s+version)?|live(?:\s+(?:version|session|(?:at|in|from)\s+.+))?|(?:radio|extended|club|original|dub|vip)\s+(?:mix|edit)|(?:[a-z0-9.&'\s]{1,30}\s+)?(?:remix|bootleg|flip|cover)|edit|vip|mashup|karaoke|unplugged|nightcore|8d(?:\s+audio)?|bass\s+boosted|(?:single|album|clean|explicit|deluxe)\s+version|acoustic(?:\s+(?:version|live))?|instrumental|acapella|mono|stereo|demo|sped\s+up|slowed(?:\s*(?:\+|&|and)?\s*reverb)?|reverb|official\s+(?:audio|video|music\s+video|lyric\s+video|visualizer))$/i

const DASH_SPLIT_RE = /\s+[-\u2013\u2014]\s+/
const FEAT_RE = /\s+(?:feat\.?|ft\.?|featuring)\s+.+$/i

export function cleanTitle(raw: string): string {
  const cleaned = String(raw)
    .replace(/\([^)]*\)|\[[^\]]*\]/g, ' ')
    .split('|')[0] ?? ''
  const stripped = cleaned
    .replace(FEAT_RE, '')
    .replace(/\s{2,}/g, ' ')
    .trim()
  return stripped || String(raw).trim()
}

function stripTrailingVersionTags(segments: string[]): string[] {
  const copy = [...segments]
  while (copy.length > 1 && VERSION_TAG_RE.test(copy[copy.length - 1] ?? '')) {
    copy.pop()
  }
  return copy
}

export function buildLyricsQuery(input: {
  title?: string | null
  publisherArtist?: string | null
  uploaderName?: string | null
  uploaderUsername?: string | null
  durationSeconds?: number | null
}): LyricsQuery {
  const rawTitle = cleanTitle(input.title ?? '')
  const publisher = input.publisherArtist?.trim() ?? ''
  const owner = publisher || input.uploaderName?.trim() || input.uploaderUsername?.trim() || ''
  const duration = input.durationSeconds ?? null

  const parts = rawTitle
    .split(DASH_SPLIT_RE)
    .map((p) => p.trim())
    .filter(Boolean)

  if (parts.length < 2) {
    return { track: rawTitle, artist: owner, duration }
  }

  // Only strip trailing version tags when 3+ segments exist (e.g. "Artist - Song - Remastered 2011")
  // so 2-segment titles like "Somebody - Live in the Dark" retain both readings for fallback.
  if (parts.length >= 3) {
    const trimmedParts = stripTrailingVersionTags(parts)
    if (trimmedParts.length < parts.length) {
      if (trimmedParts.length === 1) {
        return { track: trimmedParts[0]!, artist: owner, duration }
      }
      const left = trimmedParts[0]!
      const right = trimmedParts.slice(1).join(' - ')
      const leftIsSong: Omit<LyricsQuery, 'fallback'> = { track: left, artist: owner, duration }
      const rightIsSong: Omit<LyricsQuery, 'fallback'> = { track: right, artist: left, duration }
      if (!publisher || publisher.toLowerCase().includes(left.toLowerCase())) {
        return { ...rightIsSong, fallback: leftIsSong }
      }
      return { ...leftIsSong, fallback: rightIsSong }
    }
  }

  const left = parts[0]!
  const right = parts.slice(1).join(' - ')
  const leftIsSong: Omit<LyricsQuery, 'fallback'> = { track: left, artist: owner, duration }
  const rightIsSong: Omit<LyricsQuery, 'fallback'> = { track: right, artist: left, duration }

  if (VERSION_TAG_RE.test(right)) {
    return { ...leftIsSong, fallback: rightIsSong }
  }

  if (!publisher || publisher.toLowerCase().includes(left.toLowerCase())) {
    return { ...rightIsSong, fallback: leftIsSong }
  }

  return {
    track: parts.join(' - '),
    artist: owner,
    duration,
    fallback: leftIsSong,
  }
}

export function normalizeMatchText(value: string): string {
  return value
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
}
