import { randomUUID } from 'node:crypto'
import { APP_NAME, APP_VERSION } from '../config.js'
import { HttpError, UpstreamError } from '../errors.js'

const SOUNDCLOUD_HOST_RE = /(^|\.)(soundcloud\.com|sndcdn\.com)$/i
const APP_USER_AGENT = `${APP_NAME}/${APP_VERSION} (https://github.com/Nystic-Shadow/SoundCrawl)`
const BROWSER_USER_AGENT =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/133.0.0.0 Safari/537.36'

export type RequestProfile = 'api' | 'document' | 'script' | 'default'

export interface HostQueueStats {
  host: string
  active: number
  queued: number
  limit: number
  totalRequests: number
  errors: number
  rateLimits: number
}

interface Lane {
  active: number
  waiting: Array<{
    task: () => Promise<unknown>
    resolve: (v: unknown) => void
    reject: (e: unknown) => void
  }>
  totalRequests: number
  errors: number
  rateLimits: number
}

export function parseRetryAfter(value: string | null, now = Date.now()): number {
  if (!value) return 0
  const trimmed = value.trim()
  if (!trimmed) return 0
  if (/^\d+(?:\.\d+)?$/.test(trimmed)) {
    const secs = Number(trimmed)
    return Number.isFinite(secs) && secs >= 0 ? secs : 0
  }
  const dateMs = Date.parse(trimmed)
  if (Number.isFinite(dateMs)) {
    return Math.max(0, (dateMs - now) / 1000)
  }
  return 0
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms))
}

export interface HttpClientOptions {
  timeoutMs: number
  maxRetries: number
  maxConcurrentPerHost: number
  maxQueuePerHost?: number
  retryBaseMs?: number
}

export class HttpClient {
  private readonly anonymousId = randomUUID()
  private readonly lanes = new Map<string, Lane>()
  private readonly timeoutMs: number
  private readonly maxRetries: number
  private readonly limitPerHost: number
  private readonly maxQueuePerHost: number
  private readonly retryBaseMs: number

  constructor(opts: HttpClientOptions) {
    this.timeoutMs = opts.timeoutMs
    this.maxRetries = opts.maxRetries
    this.limitPerHost = opts.maxConcurrentPerHost
    this.maxQueuePerHost = opts.maxQueuePerHost ?? 100
    this.retryBaseMs = opts.retryBaseMs ?? 300
  }

  private getLane(host: string): Lane {
    let lane = this.lanes.get(host)
    if (!lane) {
      lane = { active: 0, waiting: [], totalRequests: 0, errors: 0, rateLimits: 0 }
      this.lanes.set(host, lane)
    }
    return lane
  }

  private drain(host: string): void {
    const lane = this.getLane(host)
    while (lane.active < this.limitPerHost && lane.waiting.length > 0) {
      const job = lane.waiting.shift()!
      lane.active++
      Promise.resolve()
        .then(job.task)
        .then(job.resolve, job.reject)
        .finally(() => {
          lane.active--
          this.drain(host)
        })
    }
  }

  enqueue<T>(host: string, task: () => Promise<T>): Promise<T> {
    const lane = this.getLane(host)
    if (lane.waiting.length >= this.maxQueuePerHost) {
      return Promise.reject(new HttpError(503, `Upstream queue full for ${host}, try again shortly`))
    }
    return new Promise<T>((resolve, reject) => {
      lane.waiting.push({
        task: task as () => Promise<unknown>,
        resolve: resolve as (v: unknown) => void,
        reject,
      })
      this.drain(host)
    })
  }

  private buildHeaders(hostname: string, profile: RequestProfile, extra: Record<string, string>): Record<string, string> {
    if (!SOUNDCLOUD_HOST_RE.test(hostname)) {
      return { 'user-agent': APP_USER_AGENT, accept: 'application/json', ...extra }
    }

    const common: Record<string, string> = {
      'user-agent': BROWSER_USER_AGENT,
      'accept-language': 'en-US,en;q=0.9',
      'sec-ch-ua': '"Not(A:Brand";v="99", "Google Chrome";v="133", "Chromium";v="133"',
      'sec-ch-ua-mobile': '?0',
      'sec-ch-ua-platform': '"Windows"',
    }

    if (profile === 'document') {
      return {
        ...common,
        accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
        'sec-fetch-dest': 'document',
        'sec-fetch-mode': 'navigate',
        'sec-fetch-site': 'none',
        cookie: `sc_anonymous_id=${this.anonymousId}`,
        ...extra,
      }
    }

    if (profile === 'script') {
      return {
        ...common,
        accept: '*/*',
        referer: 'https://soundcloud.com/',
        'sec-fetch-dest': 'script',
        'sec-fetch-mode': 'no-cors',
        'sec-fetch-site': 'cross-site',
        ...extra,
      }
    }

    return {
      ...common,
      accept: 'application/json, text/javascript, */*; q=0.01',
      referer: 'https://soundcloud.com/',
      origin: 'https://soundcloud.com',
      cookie: `sc_anonymous_id=${this.anonymousId}`,
      'sec-fetch-dest': 'empty',
      'sec-fetch-mode': 'cors',
      'sec-fetch-site': 'same-site',
      ...extra,
    }
  }

  private async attempt(parsedUrl: URL, profile: RequestProfile, extra: Record<string, string>): Promise<string> {
    const host = parsedUrl.hostname
    const lane = this.getLane(host)
    lane.totalRequests++

    const headers = this.buildHeaders(host, profile, extra)
    let res: Response
    try {
      res = await fetch(parsedUrl.href, {
        headers,
        redirect: 'follow',
        signal: AbortSignal.timeout(this.timeoutMs),
      })
    } catch (err) {
      lane.errors++
      const isTimeout = err instanceof Error && (err.name === 'TimeoutError' || err.name === 'AbortError')
      const isNet = err instanceof Error && err.name === 'TypeError'
      throw new UpstreamError(
        err instanceof Error ? err.message : 'Network error',
        {
          // Avoid retrying slow timeouts repeatedly (prevents 3x10s hangs)
          retryable: isNet && !isTimeout,
          host,
          cause: err,
        },
      )
    }

    if (!res.ok) {
      lane.errors++
      if (res.status === 429) lane.rateLimits++
      const retryAfter = parseRetryAfter(res.headers.get('retry-after'))
      await res.body?.cancel().catch(() => {})
      throw new UpstreamError(`Request failed with status ${res.status}`, {
        status: res.status,
        retryable: res.status === 429 || res.status >= 500,
        retryAfter,
        host,
      })
    }

    return res.text()
  }

  async getText(
    target: string,
    opts: { headers?: Record<string, string>; profile?: RequestProfile } = {},
  ): Promise<string> {
    const parsedUrl = new URL(target)
    const profile = opts.profile ?? 'default'
    const extra = opts.headers ?? {}
    const totalAttempts = this.maxRetries + 1
    let lastError: unknown

    for (let i = 0; i < totalAttempts; i++) {
      try {
        return await this.enqueue(parsedUrl.hostname, () => this.attempt(parsedUrl, profile, extra))
      } catch (err) {
        lastError = err
        const retryable = err instanceof UpstreamError && err.retryable
        if (!retryable || i === totalAttempts - 1) break
        const backoff = this.retryBaseMs * 2 ** i + Math.floor(Math.random() * 150)
        const waitMs = Math.min(5_000, Math.max(backoff, err.retryAfter * 1000))
        await sleep(waitMs)
      }
    }

    throw lastError
  }

  async getJson<T = unknown>(
    target: string,
    opts: { headers?: Record<string, string>; profile?: RequestProfile } = {},
  ): Promise<T> {
    const text = await this.getText(target, opts)
    try {
      return JSON.parse(text) as T
    } catch (err) {
      const host = new URL(target).hostname
      this.getLane(host).errors++
      throw new UpstreamError('Invalid JSON received from upstream', { host, cause: err })
    }
  }

  stats(): HostQueueStats[] {
    const rows: HostQueueStats[] = []
    for (const [host, lane] of this.lanes) {
      rows.push({
        host,
        active: lane.active,
        queued: lane.waiting.length,
        limit: this.limitPerHost,
        totalRequests: lane.totalRequests,
        errors: lane.errors,
        rateLimits: lane.rateLimits,
      })
    }
    return rows.sort((a, b) => b.totalRequests - a.totalRequests)
  }
}
