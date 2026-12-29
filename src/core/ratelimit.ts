export interface RateLimitDecision {
  allowed: boolean
  limit: number
  remaining: number
  resetEpochSec: number
  retryAfter: number
  scope: 'ip' | 'global' | 'none'
}

interface Bucket {
  used: number
  resetAt: number
}

export class FixedWindowLimiter {
  private readonly buckets = new Map<string, Bucket>()
  private readonly points: number
  private readonly windowMs: number
  private readonly maxClients: number

  constructor(points: number, windowMs: number, maxClients = 10_000) {
    this.points = points
    this.windowMs = windowMs
    this.maxClients = maxClients
  }

  private evict(now: number): void {
    for (const [key, bucket] of this.buckets) {
      if (bucket.resetAt <= now) this.buckets.delete(key)
    }
    while (this.buckets.size >= this.maxClients) {
      const oldest = this.buckets.keys().next().value
      if (oldest === undefined) break
      this.buckets.delete(oldest)
    }
  }

  peek(key: string, now = Date.now()): Bucket {
    const existing = this.buckets.get(key)
    if (existing && existing.resetAt > now) return existing
    return { used: 0, resetAt: now + this.windowMs }
  }

  take(key: string, cost: number, scope: 'ip' | 'global', now = Date.now()): RateLimitDecision {
    if (this.points <= 0) {
      return {
        allowed: true,
        limit: 0,
        remaining: 0,
        resetEpochSec: Math.ceil((now + this.windowMs) / 1000),
        retryAfter: 0,
        scope: 'none',
      }
    }

    let bucket = this.buckets.get(key)
    if (bucket && bucket.resetAt <= now) {
      this.buckets.delete(key)
      bucket = undefined
    }
    if (!bucket) {
      if (this.buckets.size >= this.maxClients) this.evict(now)
      bucket = { used: 0, resetAt: now + this.windowMs }
      this.buckets.set(key, bucket)
    }

    const resetEpochSec = Math.ceil(bucket.resetAt / 1000)
    const retryAfter = Math.max(1, Math.ceil((bucket.resetAt - now) / 1000))

    if (bucket.used + cost > this.points) {
      return {
        allowed: false,
        limit: this.points,
        remaining: Math.max(0, this.points - bucket.used),
        resetEpochSec,
        retryAfter,
        scope,
      }
    }

    bucket.used += cost
    return {
      allowed: true,
      limit: this.points,
      remaining: Math.max(0, this.points - bucket.used),
      resetEpochSec,
      retryAfter: 0,
      scope,
    }
  }

  rollback(key: string, cost: number): void {
    const bucket = this.buckets.get(key)
    if (!bucket) return
    bucket.used = Math.max(0, bucket.used - cost)
  }

  trackedCount(): number {
    return this.buckets.size
  }

  enabled(): boolean {
    return this.points > 0
  }
}

export interface DualRateLimitConfig {
  globalPoints: number
  globalWindowMs: number
  perIpPoints: number
  perIpWindowMs: number
  maxClients?: number
}

export class DualRateLimiter {
  private readonly globalLimiter: FixedWindowLimiter
  private readonly ipLimiter: FixedWindowLimiter
  private readonly cfg: DualRateLimitConfig

  constructor(cfg: DualRateLimitConfig) {
    this.cfg = cfg
    this.globalLimiter = new FixedWindowLimiter(cfg.globalPoints, cfg.globalWindowMs, 4)
    this.ipLimiter = new FixedWindowLimiter(cfg.perIpPoints, cfg.perIpWindowMs, cfg.maxClients ?? 10_000)
  }

  take(ip: string, cost: number, now = Date.now()): RateLimitDecision {
    // Check both without committing partial spend if one rejects
    const globalEnabled = this.globalLimiter.enabled()
    const ipEnabled = this.ipLimiter.enabled()

    if (!globalEnabled && !ipEnabled) {
      return {
        allowed: true,
        limit: 0,
        remaining: 0,
        resetEpochSec: Math.ceil(now / 1000),
        retryAfter: 0,
        scope: 'none',
      }
    }

    if (ipEnabled) {
      const ipRes = this.ipLimiter.take(ip, cost, 'ip', now)
      if (!ipRes.allowed) return ipRes

      if (globalEnabled) {
        const globalRes = this.globalLimiter.take('__global__', cost, 'global', now)
        if (!globalRes.allowed) {
          this.ipLimiter.rollback(ip, cost)
          return globalRes
        }
        // Return the tighter remaining budget headers so callers get accurate guidance
        return globalRes.remaining < ipRes.remaining ? globalRes : ipRes
      }
      return ipRes
    }

    return this.globalLimiter.take('__global__', cost, 'global', now)
  }

  stats() {
    return {
      enabled: this.globalLimiter.enabled() || this.ipLimiter.enabled(),
      global: {
        limit: this.cfg.globalPoints,
        windowSeconds: Math.round(this.cfg.globalWindowMs / 1000),
      },
      perIp: {
        limit: this.cfg.perIpPoints,
        windowSeconds: Math.round(this.cfg.perIpWindowMs / 1000),
        trackedClients: this.ipLimiter.trackedCount(),
      },
    }
  }
}

export function rateLimitHeaders(decision: RateLimitDecision): Record<string, string> {
  if (decision.scope === 'none' || decision.limit <= 0) return {}
  const headers: Record<string, string> = {
    'x-ratelimit-limit': String(decision.limit),
    'x-ratelimit-remaining': String(decision.remaining),
    'x-ratelimit-reset': String(decision.resetEpochSec),
    'x-ratelimit-scope': decision.scope,
  }
  if (!decision.allowed && decision.retryAfter > 0) {
    headers['retry-after'] = String(decision.retryAfter)
  }
  return headers
}
