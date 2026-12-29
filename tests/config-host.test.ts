import { describe, expect, it } from 'vitest'
import { parseConfig } from '../src/config.js'
import { classifyHost, clientIpFromRequest, detectHost } from '../src/host.js'

describe('parseConfig', () => {
  it('parses valid public config', () => {
    const cfg = parseConfig({ PORT: '4000', AUTH: 'disable' })
    expect(cfg.port).toBe(4000)
    expect(cfg.authEnabled).toBe(false)
    expect(cfg.apiKey).toBe('')
    expect(cfg.rateLimit.perIpPoints).toBe(60)
    expect(cfg.rateLimit.globalPoints).toBe(120)
  })

  it('requires PORT and AUTH', () => {
    expect(() => parseConfig({})).toThrow(/PORT/)
    expect(() => parseConfig({ PORT: '3000' })).toThrow(/AUTH/)
  })

  it('requires KEY when AUTH=enable', () => {
    expect(() => parseConfig({ PORT: '3000', AUTH: 'enable' })).toThrow(/KEY/)
    const cfg = parseConfig({ PORT: '3000', AUTH: 'enable', KEY: 'my-secret-key' })
    expect(cfg.authEnabled).toBe(true)
    expect(cfg.apiKey).toBe('my-secret-key')
  })

  it('supports separate RATE_LIMIT_PER_IP and RATE_WINDOW_PER_IP_SECONDS', () => {
    const cfg = parseConfig({
      PORT: '3000',
      AUTH: 'disable',
      RATE_LIMIT: '300',
      RATE_LIMIT_PER_IP: '25',
      RATE_WINDOW_SECONDS: '120',
      RATE_WINDOW_PER_IP_SECONDS: '30',
    })
    expect(cfg.rateLimit.globalPoints).toBe(300)
    expect(cfg.rateLimit.windowSeconds).toBe(120)
    expect(cfg.rateLimit.perIpPoints).toBe(25)
    expect(cfg.rateLimit.perIpWindowSeconds).toBe(30)
  })
})

describe('host detection', () => {
  it('classifies localhost, IPv4, IPv6, and domain hosts', () => {
    expect(classifyHost('localhost')).toBe('localhost')
    expect(classifyHost('127.0.0.1')).toBe('localhost')
    expect(classifyHost('[::1]')).toBe('localhost')
    expect(classifyHost('203.0.113.10')).toBe('ip')
    expect(classifyHost('2001:db8::1')).toBe('ip')
    expect(classifyHost('hello.com')).toBe('domain')
    expect(classifyHost('api.hello.com')).toBe('domain')
  })

  it('detects real domain, IP, and localhost from request headers', () => {
    const baseCfg = { trustProxy: false, isVercel: false, port: 3000 }

    const local = detectHost(new Headers({ host: 'localhost:3000' }), baseCfg)
    expect(local.hostType).toBe('localhost')
    expect(local.baseUrl).toBe('http://localhost:3000')

    const ip = detectHost(new Headers({ host: '203.0.113.10:8080' }), baseCfg)
    expect(ip.hostType).toBe('ip')
    expect(ip.baseUrl).toBe('http://203.0.113.10:8080')

    const domain = detectHost(
      new Headers({ host: 'hello.com', 'x-forwarded-proto': 'https' }),
      { ...baseCfg, trustProxy: true },
    )
    expect(domain.hostType).toBe('domain')
    expect(domain.baseUrl).toBe('https://hello.com')
  })

  it('ignores spoofed forwarded host when TRUST_PROXY is false and rejects unsafe hosts', () => {
    const baseCfg = { trustProxy: false, isVercel: false, port: 3000 }
    const spoof = detectHost(new Headers({ host: 'evil.com"><script>', 'x-forwarded-host': 'fake.com' }), baseCfg)
    expect(spoof.baseUrl).toBe('http://localhost:3000')
    expect(spoof.source).toBe('fallback')
  })

  it('honors PUBLIC_URL override', () => {
    const cfg = { publicUrl: 'https://api.example.org', trustProxy: false, isVercel: false, port: 3000 }
    const d = detectHost(new Headers({ host: 'localhost:3000' }), cfg)
    expect(d.baseUrl).toBe('https://api.example.org')
    expect(d.hostType).toBe('domain')
    expect(d.source).toBe('public_url')
  })

  it('extracts client IP safely behind proxy and on Vercel', () => {
    expect(
      clientIpFromRequest(new Headers({ 'x-forwarded-for': '1.1.1.1, 9.9.9.9' }), '10.0.0.1', {
        trustProxy: true,
        isVercel: false,
      }),
    ).toBe('9.9.9.9')
    expect(
      clientIpFromRequest(new Headers({ 'x-forwarded-for': '1.1.1.1' }), '10.0.0.1', {
        trustProxy: false,
        isVercel: false,
      }),
    ).toBe('10.0.0.1')
    expect(
      clientIpFromRequest(new Headers({ 'x-real-ip': '2.2.2.2', 'x-forwarded-for': '5.5.5.5' }), '10.0.0.1', {
        trustProxy: false,
        isVercel: true,
      }),
    ).toBe('2.2.2.2')
  })
})
