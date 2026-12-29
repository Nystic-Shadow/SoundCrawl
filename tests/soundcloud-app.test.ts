import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { createApp } from '../src/app.js'
import { parseConfig } from '../src/config.js'
import { HttpClient } from '../src/core/http.js'
import { createFakeSoundCloud, installFakeFetch, jsonResponse, type FakeSoundCloudState } from './helpers.js'

const state: FakeSoundCloudState = {
  homeOk: true,
  clientId: 'a'.repeat(32),
  acceptedClientId: 'a'.repeat(32),
}

const tracks: Record<string, unknown> = {
  '500': {
    id: 500,
    title: 'Full Over Preview',
    user: { id: 1, username: 'artist1', avatar_url: 'https://i1.sndcdn.com/avatars-large-user-large.jpg' },
    artwork_url: 'https://i1.sndcdn.com/artworks-x-large.jpg',
    waveform_url: 'https://wave.sndcdn.com/500_m.png',
    duration: 180000,
    media: {
      transcodings: [
        { url: 'https://api-v2.soundcloud.com/media/preview', snipped: true, preset: 'mp3_0_0', format: { protocol: 'progressive', mime_type: 'audio/mpeg' } },
        { url: 'https://api-v2.soundcloud.com/media/full?foo=1', snipped: false, preset: 'mp3_1_0', format: { protocol: 'hls', mime_type: 'audio/mpeg' } },
      ],
    },
  },
  '501': {
    id: 501,
    title: 'DRM Only',
    user: { id: 1, username: 'artist1' },
    duration: 120000,
    media: {
      transcodings: [
        { url: 'https://api-v2.soundcloud.com/media/drm', format: { protocol: 'cbc-encrypted-hls', mime_type: 'audio/mpeg' } },
      ],
    },
  },
  '502': {
    id: 502,
    title: 'Rate Limited',
    user: { id: 1, username: 'artist1' },
    duration: 100000,
  },
}

let net: ReturnType<typeof installFakeFetch>

beforeAll(() => {
  const sc = createFakeSoundCloud(state, (url) => {
    if (url.pathname === '/search/tracks') return jsonResponse({ collection: [] })
    if (url.pathname === '/tracks/502') return jsonResponse({ error: 'rate limited' }, 429, { 'retry-after': '17' })
    if (url.pathname === '/tracks') return jsonResponse({ error: 'boom' }, 500)
    if (url.pathname === '/playlists/900') {
      return jsonResponse({ id: 900, title: 'My Mix', user: { id: 1 }, tracks: [{ id: 500 }, { id: 999 }] })
    }
    if (url.pathname === '/media/full') {
      // Verify ?foo=1 query param was preserved safely alongside client_id
      if (url.searchParams.get('foo') !== '1') return jsonResponse({ error: 'bad url' }, 400)
      return jsonResponse({ url: 'https://cdn.example/full.m3u8' })
    }
    if (url.pathname === '/users/1') return jsonResponse({ id: 1, username: 'artist1', full_name: 'Artist One' })
    if (url.pathname === '/tracks/500/related') return jsonResponse({ collection: [] })
    const m = url.pathname.match(/^\/tracks\/(\d+)$/)
    if (m?.[1] && tracks[m[1]]) return jsonResponse(tracks[m[1]])
    return jsonResponse({ error: 'not found' }, 404)
  })

  net = installFakeFetch((url) => {
    if (url.hostname === 'wave.sndcdn.com') {
      return jsonResponse({ width: 100, height: 100, samples: [10, 20, 30] })
    }
    if (url.hostname === 'lrclib.net') {
      if (url.pathname === '/api/search') return jsonResponse([])
      return jsonResponse({ error: 'not found' }, 404)
    }
    return sc(url)
  })
})

afterAll(() => {
  net.restore()
})

describe('app routes, auth, errors, and SoundCloud fixes', () => {
  it('enforces AUTH=enable with Bearer / x-api-key / ?key while keeping /, /health, /docs, /openapi.json open', async () => {
    const config = parseConfig({ PORT: '3000', AUTH: 'enable', KEY: 'topsecret', RATE_LIMIT: '0', RATE_LIMIT_PER_IP: '0' })
    const { app } = createApp({ config, http: new HttpClient({ timeoutMs: 2000, maxRetries: 0, maxConcurrentPerHost: 6 }) })

    expect((await app.request('http://hello.com/', { headers: { host: 'hello.com' } })).status).toBe(200)
    expect((await app.request('http://hello.com/health', { headers: { accept: 'text/html', host: 'hello.com' } })).status).toBe(200)
    expect((await app.request('http://hello.com/docs', { headers: { host: 'hello.com' } })).status).toBe(200)
    expect((await app.request('http://hello.com/openapi.json', { headers: { host: 'hello.com' } })).status).toBe(200)

    const denied = await app.request('http://hello.com/api/search?q=lofi')
    expect(denied.status).toBe(401)

    expect((await app.request('http://hello.com/api/search?q=lofi', { headers: { authorization: 'Bearer topsecret' } })).status).toBe(200)
    expect((await app.request('http://hello.com/api/search?q=lofi', { headers: { 'x-api-key': 'topsecret' } })).status).toBe(200)
    expect((await app.request('http://hello.com/api/search?q=lofi&key=topsecret')).status).toBe(200)
  })

  it('serves THIS PROXY IS RUNNING with Health & Docs buttons on / and auto-detected host badges', async () => {
    const config = parseConfig({ PORT: '3000', AUTH: 'disable', RATE_LIMIT: '120', RATE_LIMIT_PER_IP: '60', TRUST_PROXY: '1' })
    const { app } = createApp({ config })

    const res = await app.request('http://hello.com/', {
      headers: { host: 'hello.com', 'x-forwarded-proto': 'https' },
    })
    const html = await res.text()
    expect(html).toContain('THIS PROXY IS RUNNING')
    expect(html).toContain('href="/health"')
    expect(html).toContain('href="/docs"')
    expect(html).toContain('https://hello.com')
    expect(html).toContain('DOMAIN')

    const localHtml = await (await app.request('http://localhost:3000/', { headers: { host: 'localhost:3000' } })).text()
    expect(localHtml).toContain('LOCALHOST')

    const ipHtml = await (await app.request('http://203.0.113.10:3000/', { headers: { host: '203.0.113.10:3000' } })).text()
    expect(ipHtml).toContain('IP')
  })

  it('handles protocol-relative script scraping, preserves transcoding query params, and fixes avatar large rewrite', async () => {
    const config = parseConfig({ PORT: '3000', AUTH: 'disable', RATE_LIMIT: '0', RATE_LIMIT_PER_IP: '0' })
    const { app } = createApp({ config, http: new HttpClient({ timeoutMs: 2000, maxRetries: 0, maxConcurrentPerHost: 6 }) })

    const trackBody = await (await app.request('http://localhost:3000/api/track?id=500')).json()
    expect(trackBody.track.artwork).toBe('https://i1.sndcdn.com/artworks-x-t500x500.jpg')
    expect(trackBody.track.artworkHd).toBe('https://i1.sndcdn.com/artworks-x-t1080x1080.jpg')
    expect(trackBody.track.artist.avatarHd).toBe('https://i1.sndcdn.com/avatars-large-user-t500x500.jpg')

    const streamBody = await (await app.request('http://localhost:3000/api/stream?id=500')).json()
    expect(streamBody.stream.preview).toBe(false)
    expect(streamBody.stream.url).toBe('https://cdn.example/full.m3u8')
  })

  it('returns 403 for DRM tracks, forwards Retry-After on upstream 429, and marks partial playlists', async () => {
    const config = parseConfig({ PORT: '3000', AUTH: 'disable', RATE_LIMIT: '0', RATE_LIMIT_PER_IP: '0' })
    const { app } = createApp({ config, http: new HttpClient({ timeoutMs: 2000, maxRetries: 0, maxConcurrentPerHost: 6 }) })

    expect((await app.request('http://localhost:3000/api/stream?id=501')).status).toBe(403)

    const limited = await app.request('http://localhost:3000/api/track?id=502')
    expect(limited.status).toBe(429)
    expect(limited.headers.get('retry-after')).toBe('17')

    const plRes = await app.request('http://localhost:3000/api/playlist?id=900')
    expect(plRes.status).toBe(200)
    const plBody = await plRes.json()
    expect(plBody.playlist.partial).toBe(true)
    expect(plBody.playlist.errors.batch_1).toBeTruthy()
  })

  it('supports /api/player with partial errors, include toggles, and .png->.json waveform conversion', async () => {
    const config = parseConfig({ PORT: '3000', AUTH: 'disable', RATE_LIMIT: '0', RATE_LIMIT_PER_IP: '0' })
    const { app } = createApp({ config, http: new HttpClient({ timeoutMs: 2000, maxRetries: 0, maxConcurrentPerHost: 6 }) })

    const res = await app.request('http://localhost:3000/api/player?id=500&include=artist,stream,waveform,lyrics,related')
    expect(res.status).toBe(200)
    const body = await res.json()
    expect(body.track.id).toBe(500)
    expect(body.stream.url).toBe('https://cdn.example/full.m3u8')
    expect(body.waveform.samples).toEqual([10, 20, 30])
    expect(body.lyrics.found).toBe(false)
  })
})
