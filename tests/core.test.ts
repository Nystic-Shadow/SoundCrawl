import { afterEach, describe, expect, it, vi } from 'vitest'
import { extractApiKey, verifyApiKey } from '../src/core/auth.js'
import { CacheStore } from '../src/core/cache.js'
import { HttpClient, parseRetryAfter } from '../src/core/http.js'
import { DualRateLimiter, rateLimitHeaders } from '../src/core/ratelimit.js'

afterEach(() => {
  vi.useRealTimers()
})

describe('auth', () => {
  it('extracts keys from Bearer header, x-api-key header, and query params', () => {
    expect(extractApiKey(new Headers({ authorization: 'Bearer abc123' }), new URL('http://x/api'))).toBe('abc123')
    expect(extractApiKey(new Headers({ 'x-api-key': 'xyz' }), new URL('http://x/api'))).toBe('xyz')
    expect(extractApiKey(new Headers(), new URL('http://x/api?key=qkey'))).toBe('qkey')
    expect(extractApiKey(new Headers(), new URL('http://x/api?api_key=akey'))).toBe('akey')
  })

  it('verifies keys securely even with mismatched lengths', () => {
    expect(verifyApiKey('secret-key', 'secret-key')).toBe(true)
    expect(verifyApiKey('secret-key', 'secret-ke')).toBe(false)
    expect(verifyApiKey('wrong', 'secret-key')).toBe(false)
    expect(verifyApiKey(null, 'secret-key')).toBe(false)
  })
})

describe('CacheStore', () => {
  it('coalesces concurrent misses and tracks hit/miss stats', async () => {
    const cache = new CacheStore(10)
    let calls = 0
    const fetcher = async () => {
      calls++
      await new Promise((r) => setTimeout(r, 20))
      return { ok: true }
    }
    const [a, b, c] = await Promise.all([
      cache.getOrFetch('k', 5000, fetcher),
      cache.getOrFetch('k', 5000, fetcher),
      cache.getOrFetch('k', 5000, fetcher),
    ])
    expect(calls).toBe(1)
    expect(a).toEqual(b)
    expect(b).toEqual(c)
    const d = await cache.getOrFetch('k', 5000, fetcher)
    expect(d).toEqual({ ok: true })
    const s = cache.stats()
    expect(s.misses).toBe(1)
    expect(s.coalesced).toBe(2)
    expect(s.hits).toBe(1)
  })

  it('evicts least-recently-used entries past max capacity', async () => {
    const cache = new CacheStore(2)
    cache.set('a', 1, 60_000)
    cache.set('b', 2, 60_000)
    cache.get('a') // touch a so b is oldest
    cache.set('c', 3, 60_000)
    expect(cache.get('b')).toBeUndefined()
    expect(cache.get('a')).toBe(1)
    expect(cache.get('c')).toBe(3)
  })
})

describe('DualRateLimiter', () => {
  it('enforces per-IP and global limits with rollback on global rejection', () => {
    vi.useFakeTimers()
    vi.setSystemTime(1_800_000_000_000)
    const limiter = new DualRateLimiter({
      globalPoints: 3,
      globalWindowMs: 60_000,
      perIpPoints: 2,
      perIpWindowMs: 60_000,
    })

    const r1 = limiter.take('1.1.1.1', 1)
    expect(r1.allowed).toBe(true)
    expect(rateLimitHeaders(r1)['x-ratelimit-remaining']).toBe('1')

    expect(limiter.take('1.1.1.1', 1).allowed).toBe(true)
    const ipDenied = limiter.take('1.1.1.1', 1)
    expect(ipDenied.allowed).toBe(false)
    expect(ipDenied.scope).toBe('ip')

    expect(limiter.take('2.2.2.2', 1).allowed).toBe(true)
    const globalDenied = limiter.take('2.2.2.2', 1)
    expect(globalDenied.allowed).toBe(false)
    expect(globalDenied.scope).toBe('global')
    expect(rateLimitHeaders(globalDenied)['retry-after']).toBe('60')

    vi.advanceTimersByTime(60_000)
    expect(limiter.take('1.1.1.1', 1).allowed).toBe(true)
  })
})

describe('HttpClient helpers', () => {
  it('parses delta-seconds and HTTP-date Retry-After headers', () => {
    const now = Date.UTC(2026, 11, 29, 12, 0, 0)
    expect(parseRetryAfter('12', now)).toBe(12)
    expect(parseRetryAfter('Wed, 29 Dec 2026 12:00:30 GMT', now)).toBe(30)
    expect(parseRetryAfter('invalid', now)).toBe(0)
    expect(parseRetryAfter(null, now)).toBe(0)
  })

  it('caps concurrency per host FIFO and frees slots on error', async () => {
    const client = new HttpClient({ timeoutMs: 2000, maxRetries: 0, maxConcurrentPerHost: 2 })
    let active = 0
    let peak = 0
    const releases: Array<() => void> = []

    const makeJob = (fail = false) =>
      client.enqueue('one.test', async () => {
        active++
        peak = Math.max(peak, active)
        await new Promise<void>((resolve) => releases.push(resolve))
        active--
        if (fail) throw new Error('boom')
        return 'ok'
      })

    const p1 = makeJob(true).catch(() => 'err')
    const p2 = makeJob(false)
    const p3 = makeJob(false)

    await new Promise((r) => setImmediate(r))
    expect(peak).toBe(2)
    releases.shift()!()
    await new Promise((r) => setImmediate(r))
    releases.shift()!()
    await new Promise((r) => setImmediate(r))
    releases.shift()!()

    expect(await Promise.all([p1, p2, p3])).toEqual(['err', 'ok', 'ok'])
    expect(peak).toBe(2)
  })
})
