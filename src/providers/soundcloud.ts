import { TTL_MS } from '../config.js'
import { HttpError, UpstreamError } from '../errors.js'
import type { CacheStore } from '../core/cache.js'
import type { HttpClient } from '../core/http.js'
import type { Logger } from '../logger.js'
import { buildLyricsQuery } from './titles.js'
import type { LrclibClient, LyricsResult } from './lrclib.js'

const SC_HOME = 'https://soundcloud.com'
const SC_API = 'https://api-v2.soundcloud.com'
const SCRIPT_SRC_RE = /<script[^>]+src=["']([^"']+\.js(?:\?[^"']*)?)["']/gi
const CLIENT_ID_STRICT_RE = /client_id["']?\s*[:=]\s*["']([a-zA-Z0-9]{32})["']/
const CLIENT_ID_LOOSE_RE = /client_id["']?\s*[:=]\s*["']([a-zA-Z0-9]{16,})["']/
const ALBUM_TYPES = new Set(['album', 'ep', 'single', 'compilation'])
const ID_RE = /^\d{1,20}$/

export interface ClientIdStatus {
  cached: boolean
  ageSeconds: number | null
  ttlSeconds: number
  lastRefreshStatus: 'idle' | 'ok' | 'fallback' | 'error'
  lastRefreshAt: string | null
  lastError: string | null
  cooldownReady: boolean
}

export interface MiniUser {
  id: number | string | null
  username: string | null
  name: string | null
  permalink: string | null
  avatar: string | null
  avatarHd: string | null
}

export interface SimpleTrack {
  id: number | string
  title: string | null
  artist: MiniUser | null
  permalink: string | null
  artwork: string | null
  artworkHd: string | null
  durationMs: number
  genre: string | null
  createdAt: string | null
  plays: number
  likes: number
  reposts: number
  comments: number
  streamable: boolean
}

export interface FullTrack extends SimpleTrack {
  kind: string
  description: string | null
  tags: string[]
  waveformUrl: string | null
  duration: number
  releaseDate: string | null
  labelName: string | null
  license: string | null
  downloadable: boolean
  downloadUrl: string | null
  downloads: number
  publisher: Record<string, unknown> | null
  monetization: string | null
  policy: string | null
  station: string | null
}

export interface FullUser extends MiniUser {
  kind: 'user'
  firstName: string | null
  lastName: string | null
  banner: string | null
  city: string | null
  country: string | null
  bio: string | null
  website: string | null
  websiteTitle: string | null
  plan: string | null
  createdAt: string | null
  verified: boolean
  pro: boolean
  followers: number
  following: number
  tracks: number
  playlists: number
  likes: number
  reposts: number
  comments: number
}

export interface SimplePlaylist {
  id: number | string
  title: string | null
  setType: string
  artist: MiniUser | null
  permalink: string | null
  artwork: string | null
  artworkHd: string | null
  trackCount: number
  durationMs: number
  genre: string | null
  releaseDate: string | null
  likes: number
  reposts: number
  createdAt: string | null
}

export interface FullPlaylist extends SimplePlaylist {
  description: string | null
  labelName: string | null
  tags: string[]
  tracks: Array<SimpleTrack | { id: number | string | null }>
  partial?: boolean
  errors?: Record<string, string>
}

export interface StreamTranscoding {
  preset: string | null
  quality: string | null
  protocol: string | null
  mimeType: string | null
  snipped: boolean
}

export interface StreamInfo {
  url: string
  preview: boolean
  protocol: string | null
  mimeType: string | null
  preset: string | null
  quality: string | null
  durationMs: number
  transcodings: StreamTranscoding[]
}

export interface WaveformInfo {
  trackId: number | string
  width: number
  height: number
  samples: number[]
}

export interface CommentItem {
  id: number | string
  body: string | null
  createdAt: string | null
  timestampMs: number | null
  artist: MiniUser | null
}

export interface ResolveResult {
  kind: string | null
  id: number | string | null
  track?: FullTrack
  artist?: FullUser
  playlist?: FullPlaylist
}

export interface PlayerResult {
  track: FullTrack
  artist: FullUser | null
  stream: StreamInfo | null
  waveform: WaveformInfo | null
  lyrics: LyricsResult | null
  related: SimpleTrack[]
  partial?: boolean
  errors?: Record<string, string>
}

interface RawUser {
  id?: number | string
  username?: string
  full_name?: string
  first_name?: string
  last_name?: string
  permalink_url?: string
  avatar_url?: string
  visuals?: { visuals?: Array<{ visual_url?: string }> }
  city?: string
  country?: string
  description?: string
  bio?: string
  website?: string
  website_title?: string
  plan?: string
  created_at?: string
  verified?: boolean
  badges?: { identity_verified?: boolean; pro?: boolean }
  followers_count?: number
  followings_count?: number
  track_count?: number
  playlist_count?: number
  likes_count?: number
  public_favorites_count?: number
  reposts_count?: number
  comments_count?: number
}

interface RawTranscoding {
  url: string
  preset?: string
  quality?: string
  duration?: number
  snipped?: boolean
  format?: { protocol?: string; mime_type?: string }
}

interface RawTrack {
  id: number | string
  kind?: string
  title?: string
  user?: RawUser
  description?: string
  genre?: string
  tag_list?: string
  permalink_url?: string
  artwork_url?: string
  waveform_url?: string
  duration?: number
  created_at?: string
  release_date?: string
  label_name?: string
  license?: string
  streamable?: boolean
  downloadable?: boolean
  download_url?: string
  playback_count?: number
  likes_count?: number
  reposts_count?: number
  comment_count?: number
  download_count?: number
  publisher_metadata?: Record<string, unknown> & { artist?: string }
  monetization_model?: string
  policy?: string
  station_urn?: string
  media?: { transcodings?: RawTranscoding[] }
}

interface RawPlaylist {
  id: number | string
  kind?: string
  title?: string
  set_type?: string
  user?: RawUser
  description?: string
  label_name?: string
  tag_list?: string
  permalink_url?: string
  artwork_url?: string
  track_count?: number
  duration?: number
  genre?: string
  release_date?: string
  likes_count?: number
  reposts_count?: number
  created_at?: string
  tracks?: Array<RawTrack | { id?: number | string }>
}

interface RawComment {
  id: number | string
  body?: string
  created_at?: string
  timestamp?: number
  user?: RawUser
}

interface PagedResponse<T> {
  collection?: T[]
  next_href?: string | null
}

function rewriteImageSize(url: string | null | undefined, size: string): string | null {
  if (!url) return null
  return url.replace(/-large(?=\.)/, `-${size}`)
}

function parseTags(raw: unknown): string[] {
  if (typeof raw !== 'string' || !raw.trim()) return []
  return (raw.match(/"[^"]+"|\S+/g) ?? []).map((s) => s.replace(/"/g, ''))
}

function extractCursor(nextHref: string | null | undefined): string | null {
  if (!nextHref) return null
  try {
    return new URL(nextHref).searchParams.get('offset')
  } catch {
    return null
  }
}

function shapeMiniUser(u?: RawUser | null): MiniUser | null {
  if (!u) return null
  return {
    id: u.id ?? null,
    username: u.username ?? null,
    name: u.full_name || u.username || null,
    permalink: u.permalink_url ?? null,
    avatar: u.avatar_url ?? null,
    avatarHd: rewriteImageSize(u.avatar_url, 't500x500'),
  }
}

function shapeSimpleTrack(t: RawTrack): SimpleTrack {
  return {
    id: t.id,
    title: t.title ?? null,
    artist: shapeMiniUser(t.user),
    permalink: t.permalink_url ?? null,
    artwork: rewriteImageSize(t.artwork_url, 't500x500'),
    artworkHd: rewriteImageSize(t.artwork_url, 't1080x1080'),
    durationMs: t.duration ?? 0,
    genre: t.genre ?? null,
    createdAt: t.created_at ?? null,
    plays: t.playback_count ?? 0,
    likes: t.likes_count ?? 0,
    reposts: t.reposts_count ?? 0,
    comments: t.comment_count ?? 0,
    streamable: Boolean(t.streamable),
  }
}

function shapeFullTrack(t: RawTrack): FullTrack {
  return {
    ...shapeSimpleTrack(t),
    kind: t.kind ?? 'track',
    description: t.description ?? null,
    tags: parseTags(t.tag_list),
    waveformUrl: t.waveform_url ?? null,
    duration: Math.round((t.duration ?? 0) / 1000),
    releaseDate: t.release_date ?? null,
    labelName: t.label_name ?? null,
    license: t.license ?? null,
    downloadable: Boolean(t.downloadable),
    downloadUrl: t.downloadable ? t.download_url ?? null : null,
    downloads: t.download_count ?? 0,
    publisher: t.publisher_metadata ?? null,
    monetization: t.monetization_model ?? null,
    policy: t.policy ?? null,
    station: t.station_urn ?? null,
  }
}

function shapeFullUser(u: RawUser): FullUser {
  const mini = shapeMiniUser(u)!
  return {
    ...mini,
    kind: 'user',
    firstName: u.first_name ?? null,
    lastName: u.last_name ?? null,
    banner: u.visuals?.visuals?.[0]?.visual_url ?? null,
    city: u.city ?? null,
    country: u.country ?? null,
    bio: u.description ?? u.bio ?? null,
    website: u.website ?? null,
    websiteTitle: u.website_title ?? null,
    plan: u.plan ?? null,
    createdAt: u.created_at ?? null,
    verified: Boolean(u.verified ?? u.badges?.identity_verified ?? false),
    pro: Boolean(u.badges?.pro ?? false),
    followers: u.followers_count ?? 0,
    following: u.followings_count ?? 0,
    tracks: u.track_count ?? 0,
    playlists: u.playlist_count ?? 0,
    likes: u.likes_count ?? u.public_favorites_count ?? 0,
    reposts: u.reposts_count ?? 0,
    comments: u.comments_count ?? 0,
  }
}

function shapeSimplePlaylist(p: RawPlaylist): SimplePlaylist {
  return {
    id: p.id,
    title: p.title ?? null,
    setType: p.set_type || 'playlist',
    artist: shapeMiniUser(p.user),
    permalink: p.permalink_url ?? null,
    artwork: rewriteImageSize(p.artwork_url, 't500x500'),
    artworkHd: rewriteImageSize(p.artwork_url, 't1080x1080'),
    trackCount: p.track_count ?? 0,
    durationMs: p.duration ?? 0,
    genre: p.genre ?? null,
    releaseDate: p.release_date ?? null,
    likes: p.likes_count ?? 0,
    reposts: p.reposts_count ?? 0,
    createdAt: p.created_at ?? null,
  }
}

function rankTranscoding(t: RawTranscoding): number {
  const protocol = t.format?.protocol
  const kind = protocol === 'progressive' ? 0 : /audio\/mp4/.test(t.format?.mime_type ?? '') ? 1 : 2
  const bitrate = Number(/(\d+)k/.exec(t.preset ?? '')?.[1] ?? 0)
  return (t.snipped ? 1000 : 0) + (/^abr/.test(t.preset ?? '') ? 100 : 0) + kind * 10 - bitrate / 100
}

function extractClientId(jsCode: string): string | null {
  const strict = jsCode.match(CLIENT_ID_STRICT_RE)
  if (strict?.[1]) return strict[1]
  const loose = jsCode.match(CLIENT_ID_LOOSE_RE)
  return loose?.[1] ?? null
}

export class ClientIdManager {
  private readonly http: HttpClient
  private readonly logger: Logger
  private value: string | null = null
  private lastGood: string | null = null
  private expiresAt = 0
  private cachedAt = 0
  private forcedRefreshAt = 0
  private inflight: Promise<string> | null = null
  private lastRefreshStatus: ClientIdStatus['lastRefreshStatus'] = 'idle'
  private lastRefreshAt: number | null = null
  private lastError: string | null = null

  constructor(http: HttpClient, logger: Logger) {
    this.http = http
    this.logger = logger
  }

  private async scrape(): Promise<string> {
    const html = await this.http.getText(SC_HOME, { profile: 'document' })
    const scripts = [...html.matchAll(SCRIPT_SRC_RE)].map((m) => m[1]!).filter(Boolean)

    // Client ID usually lives in one of the final app bundles
    for (const rawSrc of scripts.reverse()) {
      let src: string
      try {
        src = new URL(rawSrc, SC_HOME).href
      } catch {
        continue
      }
      const code = await this.http.getText(src, { profile: 'script' }).catch(() => '')
      const id = extractClientId(code)
      if (id) return id
    }
    throw new HttpError(502, 'Unable to resolve SoundCloud client_id from homepage bundles')
  }

  async get(): Promise<string> {
    const now = Date.now()
    if (this.value && this.expiresAt > now) return this.value
    if (this.inflight) return this.inflight

    this.inflight = this.scrape()
      .then((id) => {
        const ts = Date.now()
        this.value = id
        this.lastGood = id
        this.cachedAt = ts
        this.expiresAt = ts + TTL_MS.clientId
        this.lastRefreshStatus = 'ok'
        this.lastRefreshAt = ts
        this.lastError = null
        return id
      })
      .catch((err) => {
        const ts = Date.now()
        const msg = err instanceof Error ? err.message : 'Unknown error'
        this.lastRefreshAt = ts
        this.lastError = msg
        if (this.lastGood) {
          // Keep last good id with a short fallback TTL so recovery is quick
          this.value = this.lastGood
          this.expiresAt = ts + TTL_MS.clientIdFallback
          this.lastRefreshStatus = 'fallback'
          this.logger.warn('SoundCloud client_id refresh failed; reusing last good id', { error: msg })
          return this.lastGood
        }
        this.lastRefreshStatus = 'error'
        throw err
      })
      .finally(() => {
        this.inflight = null
      })

    return this.inflight
  }

  invalidateIfCurrent(used: string): boolean {
    const now = Date.now()
    if (this.value !== used) return false
    if (now - this.forcedRefreshAt < 60_000) return false
    this.forcedRefreshAt = now
    this.expiresAt = 0
    return true
  }

  status(): ClientIdStatus {
    const now = Date.now()
    const isCached = Boolean(this.value && this.expiresAt > now)
    return {
      cached: isCached,
      ageSeconds: this.cachedAt > 0 ? Math.max(0, Math.round((now - this.cachedAt) / 1000)) : null,
      ttlSeconds: Math.round(TTL_MS.clientId / 1000),
      lastRefreshStatus: this.lastRefreshStatus,
      lastRefreshAt: this.lastRefreshAt ? new Date(this.lastRefreshAt).toISOString() : null,
      lastError: this.lastError,
      cooldownReady: now - this.forcedRefreshAt >= 60_000,
    }
  }
}

export class SoundCloudClient {
  private readonly http: HttpClient
  private readonly cache: CacheStore
  readonly clientId: ClientIdManager

  constructor(http: HttpClient, cache: CacheStore, logger: Logger) {
    this.http = http
    this.cache = cache
    this.clientId = new ClientIdManager(http, logger)
  }

  private async withClientId<T>(fn: (cid: string) => Promise<T>): Promise<T> {
    const used = await this.clientId.get()
    try {
      return await fn(used)
    } catch (err) {
      const isAuthErr = err instanceof UpstreamError && (err.status === 401 || err.status === 403)
      if (!isAuthErr) throw err
      const invalidated = this.clientId.invalidateIfCurrent(used)
      if (!invalidated) throw err
      return fn(await this.clientId.get())
    }
  }

  private async api<T>(
    path: string,
    params: Record<string, string | number> = {},
    ttlMs?: number,
  ): Promise<T> {
    const cacheKey = `sc:${path}:${JSON.stringify(params)}`
    const run = () =>
      this.withClientId((cid) => {
        const query = new URLSearchParams()
        for (const [k, v] of Object.entries(params)) query.set(k, String(v))
        query.set('client_id', cid)
        query.set('app_locale', 'en')
        return this.http.getJson<T>(`${SC_API}${path}?${query.toString()}`, { profile: 'api' })
      })
    return ttlMs ? this.cache.getOrFetch(cacheKey, ttlMs, run) : run()
  }

  private async hydratePlaylist(playlist: RawPlaylist): Promise<FullPlaylist> {
    const rawTracks = playlist.tracks ?? []
    const missingIds = rawTracks
      .filter((t): t is { id: number | string } => Boolean(t && !('title' in t && t.title) && t.id !== undefined))
      .map((t) => String(t.id))

    const hydrated = new Map<string, RawTrack>()
    const errors: Record<string, string> = {}

    for (let i = 0; i < missingIds.length; i += 50) {
      const chunk = missingIds.slice(i, i + 50)
      try {
        const list = await this.api<RawTrack[]>('/tracks', { ids: chunk.join(',') }, TTL_MS.track)
        if (Array.isArray(list)) {
          for (const item of list) hydrated.set(String(item.id), item)
        }
      } catch (err) {
        errors[`batch_${Math.floor(i / 50) + 1}`] = err instanceof Error ? err.message : 'Hydration batch failed'
      }
    }

    const base = shapeSimplePlaylist(playlist)
    const tracks = rawTracks.map((t) => {
      const idStr = t?.id !== undefined ? String(t.id) : null
      const found = idStr ? hydrated.get(idStr) : undefined
      if (found) return shapeSimpleTrack(found)
      if (t && 'title' in t && t.title) return shapeSimpleTrack(t as RawTrack)
      return { id: t?.id ?? null }
    })

    const hasErrors = Object.keys(errors).length > 0
    return {
      ...base,
      description: playlist.description ?? null,
      labelName: playlist.label_name ?? null,
      tags: parseTags(playlist.tag_list),
      tracks,
      ...(hasErrors ? { partial: true, errors } : {}),
    }
  }

  async searchTracks(query: string, limit = 20, offset = 0): Promise<SimpleTrack[]> {
    const data = await this.api<PagedResponse<RawTrack>>('/search/tracks', { q: query, limit, offset }, TTL_MS.search)
    return (data.collection ?? []).map(shapeSimpleTrack)
  }

  async searchUsers(query: string, limit = 20, offset = 0): Promise<Array<MiniUser & { followers: number; tracks: number; verified: boolean }>> {
    const data = await this.api<PagedResponse<RawUser>>('/search/users', { q: query, limit, offset }, TTL_MS.search)
    return (data.collection ?? []).map((u) => ({
      ...shapeMiniUser(u)!,
      followers: u.followers_count ?? 0,
      tracks: u.track_count ?? 0,
      verified: Boolean(u.verified ?? u.badges?.identity_verified ?? false),
    }))
  }

  async searchAlbums(query: string, limit = 20, offset = 0): Promise<SimplePlaylist[]> {
    const data = await this.api<PagedResponse<RawPlaylist>>('/search/albums', { q: query, limit, offset }, TTL_MS.search)
    return (data.collection ?? []).map(shapeSimplePlaylist)
  }

  async searchPlaylists(query: string, limit = 20, offset = 0): Promise<SimplePlaylist[]> {
    const data = await this.api<PagedResponse<RawPlaylist>>('/search/playlists', { q: query, limit, offset }, TTL_MS.search)
    return (data.collection ?? []).map(shapeSimplePlaylist)
  }

  async resolve(scUrl: string): Promise<ResolveResult> {
    const data = await this.api<RawTrack & RawUser & RawPlaylist & { kind?: string }>(
      '/resolve',
      { url: scUrl },
      TTL_MS.resolve,
    )
    const kind = data.kind ?? null
    const result: ResolveResult = { kind, id: data.id ?? null }
    if (kind === 'track') result.track = shapeFullTrack(data as RawTrack)
    if (kind === 'user') result.artist = shapeFullUser(data as RawUser)
    if (kind === 'playlist') result.playlist = await this.hydratePlaylist(data as RawPlaylist)
    return result
  }

  async resolveArtistId(ref: { id?: string | null; url?: string | null }): Promise<string> {
    if (ref.id !== undefined && ref.id !== null && ref.id !== '') {
      if (!ID_RE.test(ref.id)) throw new HttpError(400, 'id must be a numeric string (1-20 digits)')
      return ref.id
    }
    if (ref.url) {
      const found = await this.resolve(ref.url)
      if (found.kind !== 'user' || found.id === null) {
        throw new HttpError(400, 'url does not point to a SoundCloud artist')
      }
      return String(found.id)
    }
    throw new HttpError(400, 'Provide either id or url parameter')
  }

  private async getRawTrack(id: string): Promise<RawTrack> {
    return this.api<RawTrack>(`/tracks/${id}`, {}, TTL_MS.track)
  }

  async getTrack(id: string): Promise<FullTrack> {
    return shapeFullTrack(await this.getRawTrack(id))
  }

  async getTrackComments(id: string, limit = 20, offset: string | number = 0): Promise<{ comments: CommentItem[]; cursor: string | null; hasMore: boolean }> {
    const data = await this.api<PagedResponse<RawComment>>(
      `/tracks/${id}/comments`,
      { limit, offset, threaded: 1, linked_partitioning: 1 },
      TTL_MS.comments,
    )
    const cursor = extractCursor(data.next_href)
    return {
      comments: (data.collection ?? []).map((c) => ({
        id: c.id,
        body: c.body ?? null,
        createdAt: c.created_at ?? null,
        timestampMs: c.timestamp ?? null,
        artist: shapeMiniUser(c.user),
      })),
      cursor,
      hasMore: cursor !== null,
    }
  }

  async getRelated(id: string, limit = 10): Promise<SimpleTrack[]> {
    const data = await this.api<PagedResponse<RawTrack>>(
      `/tracks/${id}/related`,
      { limit, linked_partitioning: 1 },
      TTL_MS.related,
    )
    return (data.collection ?? []).map(shapeSimpleTrack)
  }

  async getArtist(id: string): Promise<FullUser> {
    const data = await this.api<RawUser>(`/users/${id}`, {}, TTL_MS.artist)
    return shapeFullUser(data)
  }

  async getArtistTracks(id: string, limit = 20, offset: string | number = 0): Promise<{ tracks: SimpleTrack[]; cursor: string | null; hasMore: boolean }> {
    const data = await this.api<PagedResponse<RawTrack>>(
      `/users/${id}/tracks`,
      { limit, offset, linked_partitioning: 1 },
      TTL_MS.artistLists,
    )
    const cursor = extractCursor(data.next_href)
    return {
      tracks: (data.collection ?? []).map(shapeSimpleTrack),
      cursor,
      hasMore: cursor !== null,
    }
  }

  async getArtistTopTracks(id: string, limit = 10): Promise<SimpleTrack[]> {
    const data = await this.api<PagedResponse<RawTrack>>(
      `/users/${id}/toptracks`,
      { limit, linked_partitioning: 1 },
      TTL_MS.artistLists,
    )
    return (data.collection ?? []).map(shapeSimpleTrack)
  }

  async getArtistPlaylists(id: string, limit = 20, offset: string | number = 0): Promise<{ albums: SimplePlaylist[]; playlists: SimplePlaylist[]; cursor: string | null; hasMore: boolean }> {
    const data = await this.api<PagedResponse<RawPlaylist>>(
      `/users/${id}/playlists`,
      { limit, offset, linked_partitioning: 1 },
      TTL_MS.artistLists,
    )
    const items = (data.collection ?? []).map(shapeSimplePlaylist)
    const cursor = extractCursor(data.next_href)
    return {
      albums: items.filter((p) => ALBUM_TYPES.has(p.setType)),
      playlists: items.filter((p) => !ALBUM_TYPES.has(p.setType)),
      cursor,
      hasMore: cursor !== null,
    }
  }

  async getArtistLikes(id: string, limit = 20, offset: string | number = 0): Promise<{ tracks: SimpleTrack[]; cursor: string | null; hasMore: boolean }> {
    const data = await this.api<PagedResponse<{ track?: RawTrack }>>(
      `/users/${id}/likes`,
      { limit, offset, linked_partitioning: 1 },
      TTL_MS.artistLists,
    )
    const cursor = extractCursor(data.next_href)
    const tracks = (data.collection ?? [])
      .map((item) => item?.track)
      .filter((t): t is RawTrack => Boolean(t))
      .map(shapeSimpleTrack)
    return { tracks, cursor, hasMore: cursor !== null }
  }

  async getPlaylist(id: string): Promise<FullPlaylist> {
    const data = await this.api<RawPlaylist>(`/playlists/${id}`, {}, TTL_MS.playlist)
    return this.hydratePlaylist(data)
  }

  async getWaveform(id: string): Promise<WaveformInfo> {
    return this.cache.getOrFetch(`sc:waveform:${id}`, TTL_MS.waveform, async () => {
      const track = await this.getRawTrack(id)
      if (!track.waveform_url) throw new HttpError(404, 'Track has no waveform')
      const jsonUrl = track.waveform_url.replace(/\.png(?=$|\?)/i, '.json')
      const data = await this.http.getJson<{ width?: number; height?: number; samples?: number[] }>(jsonUrl, {
        profile: 'api',
      })
      return {
        trackId: track.id,
        width: data.width ?? 0,
        height: data.height ?? 0,
        samples: Array.isArray(data.samples) ? data.samples : [],
      }
    })
  }

  async getStream(id: string): Promise<StreamInfo> {
    return this.cache.getOrFetch(`sc:stream:${id}`, TTL_MS.stream, async () => {
      const track = await this.getRawTrack(id)
      const transcodings = track.media?.transcodings ?? []
      const open = transcodings
        .filter((t) => t.format?.protocol === 'progressive' || t.format?.protocol === 'hls')
        .sort((a, b) => rankTranscoding(a) - rankTranscoding(b))

      let lastNonNotFoundErr: unknown = null
      for (const chosen of open) {
        try {
          const link = await this.withClientId((cid) => {
            const target = new URL(chosen.url)
            target.searchParams.set('client_id', cid)
            return this.http.getJson<{ url?: string }>(target.href, { profile: 'api' })
          })
          if (!link.url) continue
          return {
            url: link.url,
            preview: Boolean(chosen.snipped),
            protocol: chosen.format?.protocol ?? null,
            mimeType: chosen.format?.mime_type ?? null,
            preset: chosen.preset ?? null,
            quality: chosen.quality ?? null,
            durationMs: chosen.duration ?? track.duration ?? 0,
            transcodings: transcodings.map((t) => ({
              preset: t.preset ?? null,
              quality: t.quality ?? null,
              protocol: t.format?.protocol ?? null,
              mimeType: t.format?.mime_type ?? null,
              snipped: Boolean(t.snipped),
            })),
          }
        } catch (err) {
          if (err instanceof UpstreamError && (err.status === 404 || err.status === 403)) {
            lastNonNotFoundErr = err
            continue
          }
          throw err
        }
      }

      const encrypted = transcodings.some((t) => /encrypted/.test(t.format?.protocol ?? ''))
      if (encrypted) {
        throw new HttpError(403, 'Track streams are DRM encrypted and cannot be played')
      }
      if (lastNonNotFoundErr instanceof UpstreamError && lastNonNotFoundErr.status === 403) {
        throw new HttpError(403, 'Track stream access was denied by SoundCloud')
      }
      throw new HttpError(404, 'Track has no playable stream')
    })
  }

  async player(
    input: { id?: string | null; url?: string | null; include?: { artist?: boolean; stream?: boolean; waveform?: boolean; lyrics?: boolean; related?: boolean } },
    lrclib: LrclibClient,
  ): Promise<PlayerResult> {
    let trackId = input.id ?? null
    if (!trackId && input.url) {
      const found = await this.resolve(input.url)
      if (found.kind !== 'track' || found.id === null) {
        throw new HttpError(400, 'url does not point to a SoundCloud track')
      }
      trackId = String(found.id)
    }
    if (!trackId) throw new HttpError(400, 'Provide either id or url parameter')

    const inc = {
      artist: input.include?.artist ?? true,
      stream: input.include?.stream ?? true,
      waveform: input.include?.waveform ?? true,
      lyrics: input.include?.lyrics ?? true,
      related: input.include?.related ?? true,
    }

    const track = await this.getTrack(trackId)
    const lyricsQuery = buildLyricsQuery({
      title: track.title,
      publisherArtist: typeof track.publisher?.artist === 'string' ? track.publisher.artist : null,
      uploaderName: track.artist?.name ?? null,
      uploaderUsername: track.artist?.username ?? null,
      durationSeconds: track.duration,
    })

    const [artistRes, streamRes, waveformRes, lyricsRes, relatedRes] = await Promise.allSettled([
      inc.artist && track.artist?.id ? this.getArtist(String(track.artist.id)) : Promise.resolve(null),
      inc.stream ? this.getStream(trackId) : Promise.resolve(null),
      inc.waveform ? this.getWaveform(trackId) : Promise.resolve(null),
      inc.lyrics ? lrclib.findLyrics(lyricsQuery) : Promise.resolve(null),
      inc.related ? this.getRelated(trackId, 10) : Promise.resolve([] as SimpleTrack[]),
    ])

    const errors: Record<string, string> = {}
    const record = (name: string, settled: PromiseSettledResult<unknown>) => {
      if (settled.status === 'rejected') {
        errors[name] = settled.reason instanceof HttpError ? settled.reason.message : 'unavailable'
      }
    }

    record('artist', artistRes)
    record('stream', streamRes)
    record('waveform', waveformRes)
    record('lyrics', lyricsRes)
    record('related', relatedRes)

    return {
      ...(Object.keys(errors).length > 0 ? { partial: true, errors } : {}),
      track,
      artist: artistRes.status === 'fulfilled' ? artistRes.value : null,
      stream: streamRes.status === 'fulfilled' ? streamRes.value : null,
      waveform: waveformRes.status === 'fulfilled' ? waveformRes.value : null,
      lyrics: lyricsRes.status === 'fulfilled' ? lyricsRes.value : null,
      related: relatedRes.status === 'fulfilled' ? relatedRes.value : [],
    }
  }
}
