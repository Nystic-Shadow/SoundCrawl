import { randomUUID } from 'node:crypto'
import { getConnInfo } from '@hono/node-server/conninfo'
import { Hono, type Context } from 'hono'
import { APP_NAME, APP_VERSION, CDN_SECONDS, type AppConfig } from './config.js'
import { extractApiKey, verifyApiKey } from './core/auth.js'
import { CacheStore } from './core/cache.js'
import { HttpClient } from './core/http.js'
import { DualRateLimiter, rateLimitHeaders } from './core/ratelimit.js'
import { HttpError, describeError } from './errors.js'
import { clientIpFromRequest, detectHost, type DetectedHost } from './host.js'
import { createLogger, type Logger } from './logger.js'
import { ENDPOINTS, buildOpenApiSpec } from './openapi.js'
import { LrclibClient } from './providers/lrclib.js'
import { SoundCloudClient } from './providers/soundcloud.js'
import { renderDocsPage, renderHealthPage, renderRunningPage } from './ui/pages.js'

const ID_RE = /^\d{1,20}$/
const EXEMPT_PATHS = new Set(['/', '/docs', '/health', '/api/health', '/api', '/openapi.json'])
const HEAVY_PATHS = new Set(['/api/player', '/api/enrich'])

export interface AppDependencies {
  config: AppConfig
  logger?: Logger
  cache?: CacheStore
  http?: HttpClient
  limiter?: DualRateLimiter
  soundcloud?: SoundCloudClient
  lrclib?: LrclibClient
  startedAt?: number
}

export interface HealthPayload {
  ok: boolean
  status: 'healthy' | 'degraded'
  name: string
  version: string
  timestamp: string
  uptimeSeconds: number
  nodeVersion: string
  host: DetectedHost
  auth: {
    mode: 'public' | 'private'
    enabled: boolean
  }
  config: {
    trustProxy: boolean
    httpTimeoutMs: number
    httpMaxRetries: number
    maxConcurrentPerHost: number
  }
  cache: ReturnType<CacheStore['stats']>
  rateLimit: ReturnType<DualRateLimiter['stats']>
  clientId: ReturnType<SoundCloudClient['clientId']['status']>
  queues: ReturnType<HttpClient['stats']>
  memory: {
    rssBytes: number
    heapUsedBytes: number
    heapTotalBytes: number
    externalBytes: number
  }
}

function clampInt(raw: string | undefined, min: number, max: number, fallback: number): number {
  if (raw === undefined || raw === '') return fallback
  const n = Number(raw)
  if (!Number.isFinite(n)) return fallback
  return Math.min(max, Math.max(min, Math.trunc(n)))
}

function requiredParam(c: Context, name: string): string {
  const val = c.req.query(name)?.trim()
  if (!val) throw new HttpError(400, `Missing ${name} parameter`)
  return val
}

function requiredId(c: Context, name = 'id'): string {
  const val = requiredParam(c, name)
  if (!ID_RE.test(val)) throw new HttpError(400, `${name} must be numeric (1-20 digits)`)
  return val
}

function validateSoundCloudUrl(raw: string): string {
  let parsed: URL
  try {
    parsed = new URL(raw)
  } catch {
    throw new HttpError(400, 'url must be a valid soundcloud.com link')
  }
  if ((parsed.protocol !== 'http:' && parsed.protocol !== 'https:') || !/(^|\.)soundcloud\.com$/i.test(parsed.hostname)) {
    throw new HttpError(400, 'url must be a soundcloud.com link')
  }
  parsed.username = ''
  parsed.password = ''
  parsed.protocol = 'https:'
  return parsed.href
}

function parsePage(c: Context): string | number {
  const cursor = c.req.query('cursor')?.trim()
  if (cursor) return cursor.slice(0, 200)
  return clampInt(c.req.query('offset'), 0, 5000, 0)
}

function parseArtistRef(c: Context): { id: string | null; url: string | null } {
  const id = c.req.query('id')?.trim() || null
  const link = c.req.query('url')?.trim() || null
  return {
    id,
    url: link ? validateSoundCloudUrl(link) : null,
  }
}

function parseInclude(raw: string | undefined) {
  if (!raw?.trim()) return undefined
  const set = new Set(
    raw
      .toLowerCase()
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean),
  )
  return {
    artist: set.has('artist'),
    stream: set.has('stream'),
    waveform: set.has('waveform'),
    lyrics: set.has('lyrics'),
    related: set.has('related'),
  }
}

function setCacheHeaders(c: Context, cdnSeconds: number): void {
  if (cdnSeconds <= 0) {
    c.header('cache-control', 'no-store')
    return
  }
  const stale = cdnSeconds * 2
  c.header('cache-control', `public, max-age=${cdnSeconds}, s-maxage=${cdnSeconds}, stale-while-revalidate=${stale}`)
  c.header('vercel-cdn-cache-control', `public, s-maxage=${cdnSeconds}, stale-while-revalidate=${stale}`)
}

function jsonWithCache(c: Context, data: unknown, cdnSeconds: number, status = 200) {
  setCacheHeaders(c, cdnSeconds)
  return c.json(data, status as 200)
}

function getRemoteAddress(c: Context): string | undefined {
  try {
    return getConnInfo(c).remote.address
  } catch {
    return undefined
  }
}

export function createApp(deps: AppDependencies) {
  const { config } = deps
  const logger = deps.logger ?? createLogger(config.logLevel)
  const cache = deps.cache ?? new CacheStore(500)
  const http = deps.http ?? new HttpClient(config.http)
  const limiter = deps.limiter ?? new DualRateLimiter(config.rateLimit)
  const lrclib = deps.lrclib ?? new LrclibClient(http, cache)
  const soundcloud = deps.soundcloud ?? new SoundCloudClient(http, cache, logger)
  const startedAt = deps.startedAt ?? Date.now()

  const buildHealth = (host: DetectedHost): HealthPayload => {
    const clientId = soundcloud.clientId.status()
    const mem = process.memoryUsage()
    const degraded = clientId.lastRefreshStatus === 'error' || clientId.lastRefreshStatus === 'fallback'
    return {
      ok: true,
      status: degraded ? 'degraded' : 'healthy',
      name: APP_NAME,
      version: APP_VERSION,
      timestamp: new Date().toISOString(),
      uptimeSeconds: Math.max(0, Math.floor((Date.now() - startedAt) / 1000)),
      nodeVersion: process.version,
      host,
      auth: {
        mode: config.authEnabled ? 'private' : 'public',
        enabled: config.authEnabled,
      },
      config: {
        trustProxy: config.trustProxy,
        httpTimeoutMs: config.http.timeoutMs,
        httpMaxRetries: config.http.maxRetries,
        maxConcurrentPerHost: config.http.maxConcurrentPerHost,
      },
      cache: cache.stats(),
      rateLimit: limiter.stats(),
      clientId,
      queues: http.stats(),
      memory: {
        rssBytes: mem.rss,
        heapUsedBytes: mem.heapUsed,
        heapTotalBytes: mem.heapTotal,
        externalBytes: mem.external,
      },
    }
  }

  const app = new Hono()

  // Global CORS, security headers, request ID, and error handling
  app.use('*', async (c, next) => {
    const requestId = c.req.header('x-request-id')?.slice(0, 64) || randomUUID()
    const started = performance.now()
    c.header('x-request-id', requestId)
    c.header('x-content-type-options', 'nosniff')
    c.header('referrer-policy', 'no-referrer')
    c.header('access-control-allow-origin', '*')
    c.header('access-control-allow-methods', 'GET, HEAD, OPTIONS')
    c.header('access-control-allow-headers', 'content-type, authorization, x-api-key')
    c.header(
      'access-control-expose-headers',
      'X-RateLimit-Limit, X-RateLimit-Remaining, X-RateLimit-Reset, X-RateLimit-Scope, Retry-After, X-Request-Id',
    )

    if (c.req.method === 'OPTIONS') {
      return c.body(null, 204)
    }

    if (c.req.method !== 'GET' && c.req.method !== 'HEAD') {
      setCacheHeaders(c, 0)
      return c.json({ error: 'Method not allowed' }, 405)
    }

    await next()
    logger.debug('request completed', {
      requestId,
      method: c.req.method,
      path: c.req.path,
      status: c.res.status,
      ms: Math.round(performance.now() - started),
    })
  })

  // Rate limiting (global + per IP) with X-RateLimit-* response headers
  app.use('*', async (c, next) => {
    const path = c.req.path
    if (EXEMPT_PATHS.has(path)) {
      await next()
      return
    }
    const ip = clientIpFromRequest(c.req.raw.headers, getRemoteAddress(c), config)
    const cost = HEAVY_PATHS.has(path) ? 5 : 1
    const decision = limiter.take(ip, cost)
    const rlHeaders = rateLimitHeaders(decision)
    for (const [k, v] of Object.entries(rlHeaders)) {
      c.header(k, v)
    }
    if (!decision.allowed) {
      setCacheHeaders(c, 0)
      const msg =
        decision.scope === 'global'
          ? 'Global rate limit exceeded, try again later'
          : 'Rate limit exceeded for your IP, try again later'
      return c.json({ error: msg, scope: decision.scope, retryAfter: decision.retryAfter }, 429)
    }
    await next()
  })

  // API key authentication when AUTH=enable
  app.use('/api/*', async (c, next) => {
    if (EXEMPT_PATHS.has(c.req.path)) {
      await next()
      return
    }
    if (config.authEnabled) {
      const provided = extractApiKey(c.req.raw.headers, new URL(c.req.url))
      if (!verifyApiKey(provided, config.apiKey)) {
        setCacheHeaders(c, 0)
        return c.json(
          {
            error: 'Unauthorized: valid API key required',
            hint: 'Send Authorization: Bearer <KEY>, x-api-key: <KEY>, or ?key=<KEY>',
          },
          401,
        )
      }
    }
    await next()
  })

  // Global error handler
  app.onError((err, c) => {
    const info = describeError(err)
    if (info.status >= 500) {
      logger.error('unhandled request error', {
        method: c.req.method,
        path: c.req.path,
        status: info.status,
        error: err.message,
      })
    }
    setCacheHeaders(c, 0)
    if (info.retryAfter && info.retryAfter > 0) {
      c.header('retry-after', String(info.retryAfter))
    }
    return c.json(
      {
        error: info.message,
        ...(info.retryAfter ? { retryAfter: info.retryAfter } : {}),
      },
      info.status as 500,
    )
  })

  // ---------------------------------------------------------------------------
  // Web UI Pages (designed in Stitch)
  // ---------------------------------------------------------------------------
  app.get('/', (c) => {
    const host = detectHost(c.req.raw.headers, config)
    const health = buildHealth(host)
    setCacheHeaders(c, 0)
    c.header('x-frame-options', 'DENY')
    return c.html(renderRunningPage(health, config))
  })

  app.get('/health', (c) => {
    const host = detectHost(c.req.raw.headers, config)
    const health = buildHealth(host)
    const accept = c.req.header('accept') ?? ''
    const wantsJson =
      c.req.query('format') === 'json' ||
      (accept.includes('application/json') && !accept.includes('text/html')) ||
      !accept.includes('text/html')

    setCacheHeaders(c, 0)
    if (wantsJson) {
      return c.json(health, 200)
    }
    c.header('x-frame-options', 'DENY')
    return c.html(renderHealthPage(health, config))
  })

  app.get('/docs', (c) => {
    const host = detectHost(c.req.raw.headers, config)
    setCacheHeaders(c, 0)
    c.header('x-frame-options', 'DENY')
    return c.html(renderDocsPage(host, config, ENDPOINTS))
  })

  // ---------------------------------------------------------------------------
  // Service & Meta JSON Endpoints
  // ---------------------------------------------------------------------------
  app.get('/api/health', (c) => {
    const host = detectHost(c.req.raw.headers, config)
    return jsonWithCache(c, buildHealth(host), CDN_SECONDS.none)
  })

  app.get('/openapi.json', (c) => {
    const host = detectHost(c.req.raw.headers, config)
    return jsonWithCache(c, buildOpenApiSpec(host, config), CDN_SECONDS.none)
  })

  app.get('/api', (c) => {
    const host = detectHost(c.req.raw.headers, config)
    return jsonWithCache(
      c,
      {
        name: APP_NAME,
        version: APP_VERSION,
        description: 'SoundCloud metadata, stream resolution, waveform, and synced LRCLIB lyrics proxy API',
        host,
        auth: {
          mode: config.authEnabled ? 'private' : 'public',
          enabled: config.authEnabled,
        },
        rateLimit: limiter.stats(),
        docs: `${host.baseUrl}/docs`,
        health: `${host.baseUrl}/health`,
        openapi: `${host.baseUrl}/openapi.json`,
        endpoints: ENDPOINTS.map((ep) => ({
          method: 'GET',
          path: ep.path,
          group: ep.group,
          summary: ep.summary,
          cost: ep.cost,
          cache: ep.cache,
          aliases: ep.aliases ?? [],
          params: ep.params.map((p) => p.name),
        })),
      },
      CDN_SECONDS.none,
    )
  })

  // ---------------------------------------------------------------------------
  // Discover Endpoints
  // ---------------------------------------------------------------------------
  app.get('/api/search', async (c) => {
    const q = requiredParam(c, 'q')
    const type = (c.req.query('type') ?? 'tracks').toLowerCase()
    const limit = clampInt(c.req.query('limit'), 1, 50, 20)
    const offset = clampInt(c.req.query('offset'), 0, 5000, 0)

    let results: unknown
    if (type === 'tracks') results = await soundcloud.searchTracks(q, limit, offset)
    else if (type === 'users') results = await soundcloud.searchUsers(q, limit, offset)
    else if (type === 'albums') results = await soundcloud.searchAlbums(q, limit, offset)
    else if (type === 'playlists') results = await soundcloud.searchPlaylists(q, limit, offset)
    else throw new HttpError(400, 'Unknown type, use tracks, users, albums, or playlists')

    return jsonWithCache(c, { query: q, type, results }, CDN_SECONDS.short * 2)
  })

  app.get('/api/resolve', async (c) => {
    const url = validateSoundCloudUrl(requiredParam(c, 'url'))
    const data = await soundcloud.resolve(url)
    return jsonWithCache(c, data, CDN_SECONDS.medium)
  })

  // ---------------------------------------------------------------------------
  // Track Endpoints
  // ---------------------------------------------------------------------------
  app.get('/api/track', async (c) => {
    const id = requiredId(c)
    return jsonWithCache(c, { track: await soundcloud.getTrack(id) }, CDN_SECONDS.medium)
  })

  app.get('/api/track/comments', async (c) => {
    const id = requiredId(c)
    const limit = clampInt(c.req.query('limit'), 1, 50, 20)
    return jsonWithCache(c, await soundcloud.getTrackComments(id, limit, parsePage(c)), CDN_SECONDS.short)
  })

  app.get('/api/track/related', async (c) => {
    const id = requiredId(c)
    const limit = clampInt(c.req.query('limit'), 1, 50, 10)
    return jsonWithCache(c, { tracks: await soundcloud.getRelated(id, limit) }, CDN_SECONDS.short * 3)
  })

  app.get('/api/stream', async (c) => {
    const id = requiredId(c)
    return jsonWithCache(c, { stream: await soundcloud.getStream(id) }, CDN_SECONDS.short)
  })

  app.get('/api/waveform', async (c) => {
    const id = requiredId(c)
    return jsonWithCache(c, await soundcloud.getWaveform(id), CDN_SECONDS.day)
  })

  // ---------------------------------------------------------------------------
  // Artist Endpoints
  // ---------------------------------------------------------------------------
  app.get('/api/artist', async (c) => {
    const id = await soundcloud.resolveArtistId(parseArtistRef(c))
    return jsonWithCache(c, { artist: await soundcloud.getArtist(id) }, CDN_SECONDS.long)
  })

  app.get('/api/artist/tracks', async (c) => {
    const id = await soundcloud.resolveArtistId(parseArtistRef(c))
    const limit = clampInt(c.req.query('limit'), 1, 50, 20)
    return jsonWithCache(c, await soundcloud.getArtistTracks(id, limit, parsePage(c)), CDN_SECONDS.medium)
  })

  app.get('/api/artist/top', async (c) => {
    const id = await soundcloud.resolveArtistId(parseArtistRef(c))
    const limit = clampInt(c.req.query('limit'), 1, 50, 10)
    return jsonWithCache(c, { tracks: await soundcloud.getArtistTopTracks(id, limit) }, CDN_SECONDS.medium)
  })

  app.get('/api/artist/playlists', async (c) => {
    const id = await soundcloud.resolveArtistId(parseArtistRef(c))
    const limit = clampInt(c.req.query('limit'), 1, 50, 20)
    return jsonWithCache(c, await soundcloud.getArtistPlaylists(id, limit, parsePage(c)), CDN_SECONDS.medium)
  })

  app.get('/api/artist/likes', async (c) => {
    const id = await soundcloud.resolveArtistId(parseArtistRef(c))
    const limit = clampInt(c.req.query('limit'), 1, 50, 20)
    return jsonWithCache(c, await soundcloud.getArtistLikes(id, limit, parsePage(c)), CDN_SECONDS.short * 3)
  })

  // ---------------------------------------------------------------------------
  // Playlist Endpoint
  // ---------------------------------------------------------------------------
  app.get('/api/playlist', async (c) => {
    const id = requiredId(c)
    const playlist = await soundcloud.getPlaylist(id)
    const cdn = playlist.partial ? CDN_SECONDS.partial : CDN_SECONDS.medium
    return jsonWithCache(c, { playlist }, cdn)
  })

  // ---------------------------------------------------------------------------
  // Lyrics Endpoints
  // ---------------------------------------------------------------------------
  app.get('/api/lyrics', async (c) => {
    const data = await lrclib.getLyrics({
      track: requiredParam(c, 'track'),
      artist: requiredParam(c, 'artist'),
      album: c.req.query('album')?.trim() || null,
      duration: c.req.query('duration')?.trim() || null,
    })
    return jsonWithCache(c, data, data.found ? CDN_SECONDS.day : CDN_SECONDS.short)
  })

  app.get('/api/lyrics/search', async (c) => {
    const data = await lrclib.searchLyrics({
      track: requiredParam(c, 'track'),
      artist: c.req.query('artist')?.trim() || null,
      album: c.req.query('album')?.trim() || null,
    })
    return jsonWithCache(c, { lyrics: data }, CDN_SECONDS.long)
  })

  // ---------------------------------------------------------------------------
  // Unified Player Endpoint (+ /api/enrich alias)
  // ---------------------------------------------------------------------------
  const playerHandler = async (c: Context) => {
    const rawId = c.req.query('id')?.trim()
    const rawUrl = c.req.query('url')?.trim()
    const include = parseInclude(c.req.query('include'))
    const data = rawId
      ? await soundcloud.player({ id: requiredId(c), include }, lrclib)
      : await soundcloud.player({ url: validateSoundCloudUrl(requiredParam(c, 'url')), include }, lrclib)
    void rawUrl
    return jsonWithCache(c, data, data.partial ? CDN_SECONDS.partial : CDN_SECONDS.short)
  }
  app.get('/api/player', playerHandler)
  app.get('/api/enrich', playerHandler)

  // Clean 404 JSON fallback
  app.notFound((c) => {
    setCacheHeaders(c, 0)
    return c.json({ error: 'Route not found' }, 404)
  })

  return { app, cache, http, limiter, soundcloud, lrclib, logger }
}
