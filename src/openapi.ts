import { APP_NAME, APP_VERSION, type AppConfig } from './config.js'
import type { DetectedHost } from './host.js'

export interface EndpointParamDoc {
  name: string
  description: string
  required?: boolean
  default?: string
  options?: string[]
  example?: string
}

export interface EndpointDoc {
  path: string
  group: 'Discover' | 'Tracks' | 'Artists' | 'Playlists' | 'Lyrics' | 'Player' | 'Service'
  summary: string
  description: string
  cache: string
  cost: number
  returns: string
  params: EndpointParamDoc[]
  aliases?: string[]
  exemptFromAuth?: boolean
  exemptFromRateLimit?: boolean
}

export const ENDPOINTS: EndpointDoc[] = [
  {
    path: '/api/search',
    group: 'Discover',
    summary: 'Search SoundCloud',
    description: 'Search tracks, users, albums, or playlists with offset pagination.',
    cache: '10 min',
    cost: 1,
    returns: '{ query, type, results[] }',
    params: [
      { name: 'q', description: 'Search query text', required: true, example: 'lofi' },
      { name: 'type', description: 'Entity type', default: 'tracks', options: ['tracks', 'users', 'albums', 'playlists'], example: 'tracks' },
      { name: 'limit', description: 'Items per page (1-50)', default: '20', example: '5' },
      { name: 'offset', description: 'Result offset (0-5000)', default: '0', example: '0' },
    ],
  },
  {
    path: '/api/resolve',
    group: 'Discover',
    summary: 'Resolve SoundCloud URL',
    description: 'Turn any SoundCloud track, artist, album, or playlist URL into structured data.',
    cache: '30 min',
    cost: 1,
    returns: '{ kind, id, track | artist | playlist }',
    params: [
      { name: 'url', description: 'https://soundcloud.com/... link', required: true, example: 'https://soundcloud.com/coldplay' },
    ],
  },
  {
    path: '/api/track',
    group: 'Tracks',
    summary: 'Get track metadata',
    description: 'Full track metadata including 500px/1080px artwork, tags, stats, and policy.',
    cache: '30 min',
    cost: 1,
    returns: '{ track }',
    params: [{ name: 'id', description: 'Numeric track ID', required: true, example: '2444399448' }],
  },
  {
    path: '/api/track/comments',
    group: 'Tracks',
    summary: 'List track comments',
    description: 'Paginated track comments with author details and playback timestamps.',
    cache: '5 min',
    cost: 1,
    returns: '{ comments[], cursor, hasMore }',
    params: [
      { name: 'id', description: 'Numeric track ID', required: true, example: '2444399448' },
      { name: 'limit', description: 'Items per page (1-50)', default: '20', example: '5' },
      { name: 'cursor', description: 'Cursor from previous page' },
    ],
  },
  {
    path: '/api/track/related',
    group: 'Tracks',
    summary: 'Get related tracks',
    description: 'Similar tracks suitable for autoplay queues and radio playback.',
    cache: '15 min',
    cost: 1,
    returns: '{ tracks[] }',
    params: [
      { name: 'id', description: 'Numeric track ID', required: true, example: '2444399448' },
      { name: 'limit', description: 'Items to return (1-50)', default: '10', example: '5' },
    ],
  },
  {
    path: '/api/stream',
    group: 'Tracks',
    summary: 'Resolve playable stream',
    description: 'Returns the best signed stream URL (full over preview, progressive over HLS) plus all transcodings. Preview streams carry preview: true.',
    cache: '5 min',
    cost: 1,
    returns: '{ stream: { url, preview, protocol, mimeType, preset, quality, durationMs, transcodings[] } }',
    params: [{ name: 'id', description: 'Numeric track ID', required: true, example: '2444399448' }],
  },
  {
    path: '/api/waveform',
    group: 'Tracks',
    summary: 'Get waveform samples',
    description: 'Waveform amplitude array for rendering seek bars and visualizers.',
    cache: '1 day',
    cost: 1,
    returns: '{ trackId, width, height, samples[] }',
    params: [{ name: 'id', description: 'Numeric track ID', required: true, example: '2444399448' }],
  },
  {
    path: '/api/artist',
    group: 'Artists',
    summary: 'Get artist profile',
    description: 'Full artist profile accepting either a numeric id or SoundCloud profile url.',
    cache: '6 hours',
    cost: 1,
    returns: '{ artist }',
    params: [
      { name: 'id', description: 'Numeric artist ID (or url)', example: '36531414' },
      { name: 'url', description: 'Profile URL (or id)' },
    ],
  },
  {
    path: '/api/artist/tracks',
    group: 'Artists',
    summary: 'List artist uploads',
    description: 'Cursor-paginated artist uploads, newest first.',
    cache: '30 min',
    cost: 1,
    returns: '{ tracks[], cursor, hasMore }',
    params: [
      { name: 'id', description: 'Numeric artist ID (or url)', example: '36531414' },
      { name: 'url', description: 'Profile URL (or id)' },
      { name: 'limit', description: 'Items per page (1-50)', default: '20', example: '5' },
      { name: 'cursor', description: 'Cursor from previous page' },
    ],
  },
  {
    path: '/api/artist/top',
    group: 'Artists',
    summary: 'Get artist top tracks',
    description: 'Most popular tracks uploaded by the artist.',
    cache: '30 min',
    cost: 1,
    returns: '{ tracks[] }',
    params: [
      { name: 'id', description: 'Numeric artist ID (or url)', example: '36531414' },
      { name: 'url', description: 'Profile URL (or id)' },
      { name: 'limit', description: 'Items to return (1-50)', default: '10', example: '5' },
    ],
  },
  {
    path: '/api/artist/playlists',
    group: 'Artists',
    summary: 'List artist albums & playlists',
    description: 'Returns albums/EPs/singles separated from user playlists.',
    cache: '30 min',
    cost: 1,
    returns: '{ albums[], playlists[], cursor, hasMore }',
    params: [
      { name: 'id', description: 'Numeric artist ID (or url)', example: '36531414' },
      { name: 'url', description: 'Profile URL (or id)' },
      { name: 'limit', description: 'Items per page (1-50)', default: '20', example: '5' },
      { name: 'cursor', description: 'Cursor from previous page' },
    ],
  },
  {
    path: '/api/artist/likes',
    group: 'Artists',
    summary: 'List artist likes',
    description: 'Cursor-paginated tracks liked by the artist.',
    cache: '15 min',
    cost: 1,
    returns: '{ tracks[], cursor, hasMore }',
    params: [
      { name: 'id', description: 'Numeric artist ID (or url)', example: '36531414' },
      { name: 'url', description: 'Profile URL (or id)' },
      { name: 'limit', description: 'Items per page (1-50)', default: '20', example: '5' },
      { name: 'cursor', description: 'Cursor from previous page' },
    ],
  },
  {
    path: '/api/playlist',
    group: 'Playlists',
    summary: 'Get playlist or album',
    description: 'Full album or playlist with hydrated track entries. Reports partial/errors if any track batch fails.',
    cache: '30 min',
    cost: 1,
    returns: '{ playlist: { ..., tracks[], partial?, errors? } }',
    params: [{ name: 'id', description: 'Numeric playlist ID', required: true, example: '' }],
  },
  {
    path: '/api/lyrics',
    group: 'Lyrics',
    summary: 'Get plain & synced lyrics',
    description: 'Exact lookup on LRCLIB with duration-aware scored search fallback.',
    cache: '1 day (miss 5 min)',
    cost: 1,
    returns: '{ found, id, trackName, artistName, albumName, duration, instrumental, plain, synced }',
    params: [
      { name: 'track', description: 'Song title', required: true, example: 'Yellow' },
      { name: 'artist', description: 'Artist name', required: true, example: 'Coldplay' },
      { name: 'album', description: 'Optional album name' },
      { name: 'duration', description: 'Optional duration in seconds (1-3600)' },
    ],
  },
  {
    path: '/api/lyrics/search',
    group: 'Lyrics',
    summary: 'Search LRCLIB lyrics',
    description: 'Returns all candidate lyric matches for a song title.',
    cache: '6 hours',
    cost: 1,
    returns: '{ lyrics[] }',
    params: [
      { name: 'track', description: 'Song title', required: true, example: 'Yellow' },
      { name: 'artist', description: 'Optional artist name', example: 'Coldplay' },
      { name: 'album', description: 'Optional album name' },
    ],
  },
  {
    path: '/api/player',
    group: 'Player',
    summary: 'All-in-one player payload',
    description: 'Fetches track, artist, stream, waveform, synced lyrics, and related tracks in parallel. Toggle optional sections with include=artist,stream,waveform,lyrics,related. Failed parts return null with errors[].',
    cache: '5 min (partial 1 min)',
    cost: 5,
    aliases: ['/api/enrich'],
    returns: '{ track, artist, stream, waveform, lyrics, related[], partial?, errors? }',
    params: [
      { name: 'id', description: 'Numeric track ID (or url)', example: '2444399448' },
      { name: 'url', description: 'Track URL (or id)' },
      { name: 'include', description: 'Comma-separated parts (default all)', example: 'artist,stream,waveform,lyrics,related' },
    ],
  },
  {
    path: '/api/health',
    group: 'Service',
    summary: 'Health & runtime diagnostics',
    description: 'JSON health check with host detection, auth mode, cache hit rate, memory, SoundCloud client_id state, and per-host queue stats. /health returns HTML in browsers or JSON for API clients.',
    cache: 'never',
    cost: 0,
    returns: '{ ok, status, name, version, host, auth, uptimeSeconds, cache, rateLimit, clientId, queues, memory }',
    params: [],
    exemptFromAuth: true,
    exemptFromRateLimit: true,
  },
  {
    path: '/api',
    group: 'Service',
    summary: 'JSON endpoint index',
    description: 'Machine-readable catalog of endpoints, host metadata, auth mode, and rate limit configuration.',
    cache: '1 day',
    cost: 0,
    returns: '{ name, version, host, auth, rateLimit, endpoints[] }',
    params: [],
    exemptFromAuth: true,
    exemptFromRateLimit: true,
  },
  {
    path: '/openapi.json',
    group: 'Service',
    summary: 'OpenAPI 3.1 schema',
    description: 'Auto-generated OpenAPI 3.1 specification using the detected base URL and auth mode.',
    cache: '30 min',
    cost: 0,
    returns: 'OpenAPI 3.1 JSON document',
    params: [],
    exemptFromAuth: true,
    exemptFromRateLimit: true,
  },
]

export function buildOpenApiSpec(host: DetectedHost, config: AppConfig) {
  const paths: Record<string, unknown> = {}

  for (const ep of ENDPOINTS) {
    if (ep.path === '/openapi.json') continue
    paths[ep.path] = {
      get: {
        tags: [ep.group],
        summary: ep.summary,
        description: `${ep.description}\n\nEdge cache: ${ep.cache}. Rate limit cost: ${ep.cost}.`,
        security: config.authEnabled && !ep.exemptFromAuth
          ? [{ BearerAuth: [] }, { ApiKeyHeader: [] }, { ApiKeyQuery: [] }]
          : [],
        parameters: ep.params.map((p) => ({
          name: p.name,
          in: 'query',
          required: Boolean(p.required),
          description: p.description,
          schema: p.options
            ? { type: 'string', enum: p.options, ...(p.default ? { default: p.default } : {}) }
            : { type: 'string', ...(p.default ? { default: p.default } : {}) },
          ...(p.example ? { example: p.example } : {}),
        })),
        responses: {
          '200': { description: ep.returns },
          '400': { description: 'Invalid or missing parameter' },
          ...(config.authEnabled && !ep.exemptFromAuth ? { '401': { description: 'Missing or invalid API key' } } : {}),
          '403': { description: 'DRM encrypted or forbidden stream' },
          '404': { description: 'Resource not found' },
          '429': { description: 'Rate limit exceeded (see Retry-After and X-RateLimit-* headers)' },
          '502': { description: 'Upstream request failed' },
          '504': { description: 'Upstream timed out' },
        },
      },
    }
  }

  return {
    openapi: '3.1.0',
    info: {
      title: `${APP_NAME} API`,
      version: APP_VERSION,
      description: 'TypeScript SoundCloud metadata, stream resolution, waveform, and synced LRCLIB lyrics proxy API.',
    },
    servers: [{ url: host.baseUrl, description: `Auto-detected (${host.hostType})` }],
    components: {
      securitySchemes: {
        BearerAuth: { type: 'http', scheme: 'bearer', description: 'Pass Authorization: Bearer <KEY>' },
        ApiKeyHeader: { type: 'apiKey', in: 'header', name: 'x-api-key', description: 'Pass x-api-key: <KEY>' },
        ApiKeyQuery: { type: 'apiKey', in: 'query', name: 'key', description: 'Pass ?key=<KEY>' },
      },
    },
    paths,
  }
}
