import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { CacheStore } from '../src/core/cache.js'
import { HttpClient } from '../src/core/http.js'
import { LrclibClient } from '../src/providers/lrclib.js'
import { buildLyricsQuery, cleanTitle } from '../src/providers/titles.js'
import { installFakeFetch, jsonResponse } from './helpers.js'

describe('buildLyricsQuery', () => {
  const cases: Array<[string, string | null, string, string, string]> = [
    ['Yellow - Remastered 2011', 'Coldplay', 'Coldplay', 'Yellow', 'Coldplay'],
    ['Yellow - Live in Buenos Aires', null, 'Coldplay', 'Yellow', 'Coldplay'],
    ['Yellow - Slowed + Reverb', null, 'Coldplay', 'Yellow', 'Coldplay'],
    ['Coldplay - Yellow (Official Video)', null, 'SomeReuploader', 'Yellow', 'Coldplay'],
    ['Coldplay - Yellow - Remastered 2011', 'Coldplay', 'Coldplay', 'Yellow', 'Coldplay'],
    ['Yellow - Kygo Remix', null, 'Coldplay', 'Yellow', 'Coldplay'],
    ['Wings - Live and Let Die', null, 'SomeReuploader', 'Live and Let Die', 'Wings'],
    ['Fix You feat. Someone [Live]', 'Coldplay', 'Coldplay', 'Fix You', 'Coldplay'],
  ]

  for (const [title, publisherArtist, uploaderName, expectedTrack, expectedArtist] of cases) {
    it(`parses "${title}" -> "${expectedTrack}" by "${expectedArtist}"`, () => {
      const q = buildLyricsQuery({ title, publisherArtist, uploaderName, durationSeconds: 210 })
      expect(q.track).toBe(expectedTrack)
      expect(q.artist).toBe(expectedArtist)
    })
  }

  it('cleans bracket tags and pipe suffixes', () => {
    expect(cleanTitle('My Song (Official Audio) [HQ] | Channel')).toBe('My Song')
  })
})

describe('LrclibClient', () => {
  const songs = new Set(['Yellow|Coldplay', 'Live in the Dark|Somebody'])
  let down = false
  let net: ReturnType<typeof installFakeFetch>
  let client: LrclibClient

  beforeAll(() => {
    net = installFakeFetch((url) => {
      if (url.hostname !== 'lrclib.net') return undefined
      if (down) return jsonResponse({ error: 'down' }, 503)
      if (url.pathname === '/api/search') return jsonResponse([])
      const t = url.searchParams.get('track_name')
      const a = url.searchParams.get('artist_name')
      if (!songs.has(`${t}|${a}`)) return jsonResponse({ error: 'not found' }, 404)
      return jsonResponse({ id: 7, trackName: t, artistName: a, plainLyrics: 'la la', syncedLyrics: '[00:01.00] la la' })
    })
    client = new LrclibClient(
      new HttpClient({ timeoutMs: 3000, maxRetries: 0, maxConcurrentPerHost: 6 }),
      new CacheStore(50),
    )
  })

  afterAll(() => {
    net.restore()
  })

  it('coalesces concurrent getLyrics requests', async () => {
    net.calls.length = 0
    const [a, b] = await Promise.all([
      client.getLyrics({ track: 'Yellow', artist: 'Coldplay' }),
      client.getLyrics({ track: 'Yellow', artist: 'Coldplay' }),
    ])
    expect(a.found).toBe(true)
    expect(b.synced).toContain('la la')
    expect(net.calls.length).toBe(1)
  })

  it('falls back to alternative title reading on 404 miss', async () => {
    const res = await client.findLyrics(
      buildLyricsQuery({ title: 'Somebody - Live in the Dark', uploaderName: 'reuploader', durationSeconds: 200 }),
    )
    expect(res.found).toBe(true)
    expect(res.trackName).toBe('Live in the Dark')
  })

  it('does not cache or swallow 503 outages', async () => {
    down = true
    await expect(client.getLyrics({ track: 'OutageSong', artist: 'X' })).rejects.toThrow()
    down = false
  })
})
