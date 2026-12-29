import { LRUCache } from 'lru-cache'

export interface CacheStats {
  entries: number
  maxEntries: number
  pending: number
  hits: number
  misses: number
  coalesced: number
  hitRate: number
}

export class CacheStore {
  private readonly store: LRUCache<string, Record<string, unknown>>
  private readonly pending = new Map<string, Promise<unknown>>()
  private readonly maxEntries: number
  private hits = 0
  private misses = 0
  private coalesced = 0

  constructor(maxEntries = 500) {
    this.maxEntries = maxEntries
    // Wrap values in a box so boolean/null/empty results cache cleanly without undefined ambiguity
    this.store = new LRUCache<string, Record<string, unknown>>({
      max: maxEntries,
      ttlAutopurge: false,
    })
  }

  get<T>(key: string): T | undefined {
    const entry = this.store.get(key)
    if (!entry) return undefined
    this.hits++
    return entry.v as T
  }

  set<T>(key: string, value: T, ttlMs: number): T {
    this.store.set(key, { v: value }, { ttl: ttlMs })
    return value
  }

  delete(key: string): void {
    this.store.delete(key)
  }

  clear(): void {
    this.store.clear()
    this.pending.clear()
    this.hits = 0
    this.misses = 0
    this.coalesced = 0
  }

  async getOrFetch<T>(
    key: string,
    ttlOrFn: number | ((value: T) => number),
    fetcher: () => Promise<T>,
  ): Promise<T> {
    const hit = this.get<T>(key)
    if (hit !== undefined) return hit

    const inflight = this.pending.get(key) as Promise<T> | undefined
    if (inflight) {
      this.coalesced++
      return inflight
    }

    this.misses++
    const promise = Promise.resolve()
      .then(fetcher)
      .then((value) => {
        const ttl = typeof ttlOrFn === 'function' ? ttlOrFn(value) : ttlOrFn
        if (ttl > 0) this.set(key, value, ttl)
        return value
      })
      .finally(() => {
        this.pending.delete(key)
      })

    this.pending.set(key, promise)
    return promise
  }

  stats(): CacheStats {
    const totalLookups = this.hits + this.misses + this.coalesced
    const hitRate = totalLookups > 0 ? Number((((this.hits + this.coalesced) / totalLookups) * 100).toFixed(1)) : 0
    return {
      entries: this.store.size,
      maxEntries: this.maxEntries,
      pending: this.pending.size,
      hits: this.hits,
      misses: this.misses,
      coalesced: this.coalesced,
      hitRate,
    }
  }
}
