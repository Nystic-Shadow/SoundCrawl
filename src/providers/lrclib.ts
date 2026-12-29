import { TTL_MS } from '../config.js'
import { UpstreamError } from '../errors.js'
import type { CacheStore } from '../core/cache.js'
import type { HttpClient } from '../core/http.js'
import { normalizeMatchText, type LyricsQuery } from './titles.js'

const LRCLIB_BASE = 'https://lrclib.net/api'

interface RawLrclibItem {
  id?: number
  trackName?: string
  artistName?: string
  albumName?: string
  duration?: number
  instrumental?: boolean
  plainLyrics?: string | null
  syncedLyrics?: string | null
}

export interface LyricsResult {
  found: boolean
  id: number | null
  trackName: string | null
  artistName: string | null
  albumName: string | null
  duration: number | null
  instrumental: boolean
  plain: string | null
  synced: string | null
}

const MISS: LyricsResult = {
  found: false,
  id: null,
  trackName: null,
  artistName: null,
  albumName: null,
  duration: null,
  instrumental: false,
  plain: null,
  synced: null,
}

function scoreCandidate(
  item: RawLrclibItem,
  track: string,
  artist: string,
  seconds: number,
): number {
  let score = 0
  const targetTrack = normalizeMatchText(track)
  const targetArtist = normalizeMatchText(artist)
  const candTrack = normalizeMatchText(item.trackName ?? '')
  const candArtist = normalizeMatchText(item.artistName ?? '')

  if (candTrack === targetTrack) score += 10
  else if (candTrack.includes(targetTrack) || targetTrack.includes(candTrack)) score += 4

  if (targetArtist) {
    if (candArtist === targetArtist) score += 8
    else if (candArtist.includes(targetArtist) || targetArtist.includes(candArtist)) score += 3
  }

  if (item.syncedLyrics) score += 5
  else if (item.plainLyrics) score += 2

  if (seconds > 0 && typeof item.duration === 'number') {
    const diff = Math.abs(item.duration - seconds)
    if (diff <= 1) score += 6
    else if (diff <= 3) score += 4
  }

  return score
}

function sanitizeSeconds(raw: number | string | null | undefined): number {
  const n = Number(raw)
  return Number.isFinite(n) && n >= 1 && n <= 3600 ? Math.round(n) : 0
}

export class LrclibClient {
  private readonly http: HttpClient
  private readonly cache: CacheStore

  constructor(http: HttpClient, cache: CacheStore) {
    this.http = http
    this.cache = cache
  }

  async searchLyrics(query: {
    track: string
    artist?: string | null
    album?: string | null
  }): Promise<RawLrclibItem[]> {
    const params = new URLSearchParams()
    if (query.track) params.set('track_name', query.track)
    if (query.artist) params.set('artist_name', query.artist)
    if (query.album) params.set('album_name', query.album)

    return this.cache.getOrFetch(
      `lrclib:search:${params.toString()}`,
      TTL_MS.lyricsSearch,
      () => this.http.getJson<RawLrclibItem[]>(`${LRCLIB_BASE}/search?${params.toString()}`),
    )
  }

  private async lookup(
    params: URLSearchParams,
    track: string,
    artist: string,
    seconds: number,
  ): Promise<RawLrclibItem | null> {
    try {
      return await this.http.getJson<RawLrclibItem>(`${LRCLIB_BASE}/get?${params.toString()}`)
    } catch (err) {
      if (!(err instanceof UpstreamError) || err.status !== 404) throw err
    }

    let candidates: RawLrclibItem[]
    try {
      candidates = await this.searchLyrics({ track, artist })
    } catch (err) {
      if (err instanceof UpstreamError && err.status === 404) return null
      throw err
    }
    const eligible = candidates.filter((item) => {
      if (!seconds) return true
      return typeof item.duration === 'number' && Math.abs(item.duration - seconds) <= 3
    })
    if (eligible.length === 0) return null

    eligible.sort(
      (a, b) => scoreCandidate(b, track, artist, seconds) - scoreCandidate(a, track, artist, seconds),
    )
    const best = eligible[0]!
    // Avoid returning completely unrelated fuzzy results when no duration was given
    if (!seconds && scoreCandidate(best, track, artist, 0) < 6) return null
    return best
  }

  async getLyrics(query: {
    track: string
    artist: string
    album?: string | null
    duration?: number | string | null
  }): Promise<LyricsResult> {
    const params = new URLSearchParams({
      track_name: query.track,
      artist_name: query.artist,
    })
    const seconds = sanitizeSeconds(query.duration)
    if (query.album) params.set('album_name', query.album)
    if (seconds > 0) params.set('duration', String(seconds))

    const cacheKey = `lrclib:get:${params.toString()}`
    return this.cache.getOrFetch<LyricsResult>(
      cacheKey,
      (res) => (res.found ? TTL_MS.lyrics : TTL_MS.lyricsMiss),
      async () => {
        const data = await this.lookup(params, query.track, query.artist, seconds)
        if (!data) return { ...MISS }
        return {
          found: true,
          id: data.id ?? null,
          trackName: data.trackName ?? null,
          artistName: data.artistName ?? null,
          albumName: data.albumName ?? null,
          duration: data.duration ?? null,
          instrumental: Boolean(data.instrumental),
          plain: data.plainLyrics ?? null,
          synced: data.syncedLyrics ?? null,
        }
      },
    )
  }

  async findLyrics(query: LyricsQuery): Promise<LyricsResult> {
    const { fallback, ...primary } = query
    const first = await this.getLyrics(primary)
    if (first.found || !fallback) return first
    const second = await this.getLyrics(fallback)
    return second.found ? second : first
  }
}
