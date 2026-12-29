import { existsSync } from 'node:fs'
import { resolve } from 'node:path'
import { z } from 'zod'

// Load .env automatically on Node 22+ without needing dotenv
export function loadEnvFile(filePath = resolve(process.cwd(), '.env')): void {
  if (!existsSync(filePath)) return
  if (typeof process.loadEnvFile === 'function') {
    process.loadEnvFile(filePath)
  }
}

const boolFlag = z
  .enum(['enable', 'disable', 'enabled', 'disabled', 'true', 'false', '1', '0'])
  .transform((v) => v === 'enable' || v === 'enabled' || v === 'true' || v === '1')

const intInRange = (min: number, max: number, fallback?: number) =>
  z.preprocess(
    (val) => {
      if (val === undefined || val === '') return fallback
      const n = Number(val)
      return Number.isFinite(n) ? Math.trunc(n) : val
    },
    z.number().int().min(min).max(max),
  )

const envSchema = z
  .object({
    PORT: intInRange(1, 65535),
    HOST: z.string().trim().min(1).default('0.0.0.0'),
    AUTH: z.preprocess(
      (v) => (typeof v === 'string' ? v.trim().toLowerCase() : v),
      z.enum(['enable', 'disable']),
    ),
    KEY: z.preprocess(
      (v) => (typeof v === 'string' ? v.trim() : ''),
      z.string(),
    ),
    RATE_LIMIT: intInRange(0, 100_000, 120),
    RATE_LIMIT_PER_IP: intInRange(0, 100_000, 60),
    RATE_WINDOW_SECONDS: intInRange(1, 86_400, 60),
    RATE_WINDOW_PER_IP_SECONDS: z.preprocess(
      (v) => (v === undefined || v === '' ? undefined : Math.trunc(Number(v))),
      z.number().int().min(1).max(86_400).optional(),
    ),
    TRUST_PROXY: z.preprocess(
      (v) => (v === undefined || v === '' ? '0' : String(v).trim().toLowerCase()),
      boolFlag,
    ),
    PUBLIC_URL: z.preprocess(
      (v) => {
        if (typeof v !== 'string') return undefined
        const trimmed = v.trim().replace(/\/+$/, '')
        return trimmed === '' ? undefined : trimmed
      },
      z
        .string()
        .url()
        .refine((u) => u.startsWith('http://') || u.startsWith('https://'), {
          message: 'PUBLIC_URL must use http:// or https://',
        })
        .optional(),
    ),
    HTTP_TIMEOUT_MS: intInRange(1_000, 60_000, 10_000),
    HTTP_MAX_RETRIES: intInRange(0, 5, 2),
    MAX_CONCURRENT_PER_HOST: intInRange(1, 50, 6),
    LOG_LEVEL: z.preprocess(
      (v) => (typeof v === 'string' && v.trim() ? v.trim().toLowerCase() : 'info'),
      z.enum(['debug', 'info', 'warn', 'error']),
    ),
    VERCEL: z.string().optional(),
  })
  .superRefine((cfg, ctx) => {
    if (cfg.AUTH === 'enable' && cfg.KEY.length === 0) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['KEY'],
        message: 'KEY is required in .env when AUTH=enable',
      })
    }
  })

export interface AppConfig {
  port: number
  host: string
  authEnabled: boolean
  apiKey: string
  rateLimit: {
    globalPoints: number
    globalWindowMs: number
    perIpPoints: number
    perIpWindowMs: number
    windowSeconds: number
    perIpWindowSeconds: number
  }
  trustProxy: boolean
  isVercel: boolean
  publicUrl?: string
  http: {
    timeoutMs: number
    maxRetries: number
    maxConcurrentPerHost: number
  }
  logLevel: 'debug' | 'info' | 'warn' | 'error'
}

export function parseConfig(rawEnv: Record<string, string | undefined> = process.env): AppConfig {
  const result = envSchema.safeParse(rawEnv)
  if (!result.success) {
    const details = result.error.issues
      .map((i) => `  - ${i.path.join('.') || 'env'}: ${i.message}`)
      .join('\n')
    throw new Error(`Invalid .env configuration:\n${details}\n\nCopy .env.example to .env and fill in PORT, AUTH (enable|disable), and KEY (when AUTH=enable).`)
  }
  const d = result.data
  const perIpWindowSeconds = d.RATE_WINDOW_PER_IP_SECONDS ?? d.RATE_WINDOW_SECONDS
  return {
    port: d.PORT,
    host: d.HOST,
    authEnabled: d.AUTH === 'enable',
    apiKey: d.KEY,
    rateLimit: {
      globalPoints: d.RATE_LIMIT,
      globalWindowMs: d.RATE_WINDOW_SECONDS * 1000,
      perIpPoints: d.RATE_LIMIT_PER_IP,
      perIpWindowMs: perIpWindowSeconds * 1000,
      windowSeconds: d.RATE_WINDOW_SECONDS,
      perIpWindowSeconds,
    },
    trustProxy: d.TRUST_PROXY,
    isVercel: Boolean(d.VERCEL),
    publicUrl: d.PUBLIC_URL,
    http: {
      timeoutMs: d.HTTP_TIMEOUT_MS,
      maxRetries: d.HTTP_MAX_RETRIES,
      maxConcurrentPerHost: d.MAX_CONCURRENT_PER_HOST,
    },
    logLevel: d.LOG_LEVEL,
  }
}

export const TTL_MS = {
  clientId: 3_600_000,
  clientIdFallback: 120_000,
  search: 600_000,
  track: 1_800_000,
  comments: 300_000,
  related: 900_000,
  artist: 21_600_000,
  artistLists: 1_800_000,
  playlist: 1_800_000,
  resolve: 1_800_000,
  stream: 600_000,
  waveform: 86_400_000,
  lyrics: 86_400_000,
  lyricsMiss: 600_000,
  lyricsSearch: 3_600_000,
} as const

export const CDN_SECONDS = {
  none: 0,
  partial: 60,
  short: 300,
  medium: 1800,
  long: 21600,
  day: 86400,
} as const

export const APP_VERSION = '1.0.0'
export const APP_NAME = 'SoundCrawl'
