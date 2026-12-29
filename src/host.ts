import { isIP } from 'node:net'
import type { AppConfig } from './config.js'

export type HostType = 'localhost' | 'ip' | 'domain'

export interface DetectedHost {
  baseUrl: string
  hostname: string
  port: string | null
  protocol: 'http' | 'https'
  hostType: HostType
  source: 'public_url' | 'forwarded' | 'host_header' | 'fallback'
}

const SAFE_HOSTNAME_RE = /^(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?)*|\[[0-9a-f:]+\])$/i
const HOST_PORT_RE = /^(\[[0-9a-f:]+\]|[^:\s/]+)(?::(\d{1,5}))?$/i

export function classifyHost(hostname: string): HostType {
  const bare = hostname.replace(/^\[|\]$/g, '').toLowerCase()
  if (
    bare === 'localhost' ||
    bare.endsWith('.localhost') ||
    bare === '127.0.0.1' ||
    bare === '::1' ||
    bare === '0.0.0.0' ||
    bare.startsWith('127.')
  ) {
    return 'localhost'
  }
  if (isIP(bare) !== 0) {
    return 'ip'
  }
  return 'domain'
}

function parseHostHeader(raw: string | undefined): { hostname: string; port: string | null } | null {
  if (!raw) return null
  const first = raw.split(',')[0]?.trim()
  if (!first) return null
  const match = first.match(HOST_PORT_RE)
  if (!match) return null
  const hostname = match[1]
  const port = match[2] ?? null
  if (!hostname || !SAFE_HOSTNAME_RE.test(hostname)) return null
  if (port !== null) {
    const portNum = Number(port)
    if (!Number.isInteger(portNum) || portNum < 1 || portNum > 65535) return null
  }
  return { hostname, port }
}

function normalizeProto(raw: string | undefined, hostType: HostType): 'http' | 'https' {
  const first = raw?.split(',')[0]?.trim().toLowerCase()
  if (first === 'https') return 'https'
  if (first === 'http') return 'http'
  return hostType === 'domain' ? 'https' : 'http'
}

export function detectHost(
  headers: Headers,
  config: Pick<AppConfig, 'publicUrl' | 'trustProxy' | 'isVercel' | 'port'>,
): DetectedHost {
  if (config.publicUrl) {
    const u = new URL(config.publicUrl)
    const hostname = u.hostname
    const port = u.port || null
    const protocol: 'http' | 'https' = u.protocol === 'https:' ? 'https' : 'http'
    return {
      baseUrl: config.publicUrl,
      hostname,
      port,
      protocol,
      hostType: classifyHost(hostname),
      source: 'public_url',
    }
  }

  const trustHeaders = config.trustProxy || config.isVercel
  const forwardedHost = trustHeaders ? parseHostHeader(headers.get('x-forwarded-host') ?? undefined) : null
  const hostHeader = parseHostHeader(headers.get('host') ?? undefined)
  const chosen = forwardedHost ?? hostHeader

  if (!chosen) {
    const hostname = 'localhost'
    const port = String(config.port)
    return {
      baseUrl: `http://localhost:${port}`,
      hostname,
      port,
      protocol: 'http',
      hostType: 'localhost',
      source: 'fallback',
    }
  }

  const hostType = classifyHost(chosen.hostname)
  const rawProto = trustHeaders ? headers.get('x-forwarded-proto') ?? undefined : undefined
  // Respect explicit https behind proxy; default real domains to https only when proxy header confirms it or no local port is set
  const protocol: 'http' | 'https' = rawProto
    ? normalizeProto(rawProto, hostType)
    : hostType === 'domain' && !chosen.port
      ? 'https'
      : 'http'

  const omitPort =
    chosen.port === null ||
    (protocol === 'http' && chosen.port === '80') ||
    (protocol === 'https' && chosen.port === '443')
  const authority = omitPort ? chosen.hostname : `${chosen.hostname}:${chosen.port}`

  return {
    baseUrl: `${protocol}://${authority}`,
    hostname: chosen.hostname,
    port: chosen.port,
    protocol,
    hostType,
    source: forwardedHost ? 'forwarded' : 'host_header',
  }
}

export function clientIpFromRequest(
  headers: Headers,
  remoteAddress: string | undefined,
  config: Pick<AppConfig, 'trustProxy' | 'isVercel'>,
): string {
  let forwarded = ''
  if (config.isVercel) {
    forwarded = headers.get('x-real-ip') ?? ''
  } else if (config.trustProxy) {
    // Only trust the last address appended by the reverse proxy
    const parts = (headers.get('x-forwarded-for') ?? '').split(',')
    forwarded = parts[parts.length - 1] ?? ''
  }
  const clean = forwarded.trim().slice(0, 64)
  return clean || remoteAddress || 'unknown'
}
