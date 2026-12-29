<div align="center">

<img src="./assets/hero.svg" alt="SoundCrawl — TypeScript SoundCloud & Synced Lyrics Proxy API" width="100%" />

<br /><br />

![TypeScript](https://img.shields.io/badge/TypeScript-5.9-3178C6?style=for-the-badge&logo=typescript&logoColor=white)
![Hono](https://img.shields.io/badge/Hono-4.x-FF5708?style=for-the-badge&logo=hono&logoColor=white)
![Node.js](https://img.shields.io/badge/Node.js-22%2B-339933?style=for-the-badge&logo=nodedotjs&logoColor=white)
![Zod](https://img.shields.io/badge/Zod-Validated-3068B7?style=for-the-badge&logo=zod&logoColor=white)
![OpenAPI](https://img.shields.io/badge/OpenAPI-3.1-44E2CD?style=for-the-badge&labelColor=0B0E11)
![License](https://img.shields.io/badge/License-MIT-34D399?style=for-the-badge)

<p>
  <strong>High-precision TypeScript proxy API for SoundCloud metadata, playable streams, waveform peaks, and time-synced LRCLIB lyrics.</strong>
</p>

<p>
  <a href="#quick-start">Quick Start</a> ·
  <a href="#configuration">Configuration</a> ·
  <a href="#api-endpoints">Endpoints</a> ·
  <a href="#web-interfaces">Web UI</a> ·
  <a href="#rate-limits">Rate Limits</a> ·
  <a href="#docker">Docker</a> ·
  <a href="#license">License</a>
</p>

</div>

<img src="./assets/wave-divider.svg" alt="" width="100%" />

## Why SoundCrawl?

| Feature | What You Get |
| --- | --- |
| **Pure TypeScript (`Hono` + `Zod`)** | Strict typing across config, upstream shaping, routes, and OpenAPI generation |
| **Dead-Simple `.env` Setup** | Only `PORT`, `AUTH=enable\|disable`, and `KEY` (when private) are required |
| **Public or Private Mode** | Constant-time (`timingSafeEqual`) API key check via `Bearer`, `x-api-key`, or `?key=` |
| **Auto Host Detection** | Automatically detects **`DOMAIN`**, **`IP`**, or **`LOCALHOST`** and displays it across `/`, `/health`, `/docs`, `/api`, and `/openapi.json` |
| **Dual Rate Limiting** | Separate **global** and **per-IP** windows with standard `X-RateLimit-*` and `Retry-After` headers |
| **Smart Caching & Coalescing** | `lru-cache` (500 entries) with thundering-herd request coalescing + isolated SoundCloud `client_id` manager |
| **Resilient Upstream Pipeline** | Per-host FIFO semaphore (`6` in-flight), HTTP-date & delta-seconds `Retry-After` parsing, timeout retry storm protection, and partial error reporting |
| **Built-in Web Pages** | Running status page (`/`), live diagnostics dashboard (`/health`), and interactive API explorer (`/docs`) with dark/light theme |
| **All-in-One `/api/player`** | Returns track, artist, stream, waveform, synced lyrics, and related tracks in one call (with optional `include=` toggles) |

<img src="./assets/wave-divider.svg" alt="" width="100%" />

## Architecture

<p align="center">
  <img src="./assets/architecture.svg" alt="SoundCrawl animated request pipeline diagram" width="100%" />
</p>

- **Client** calls any REST endpoint, `/docs`, `/health`, or `/openapi.json`.
- **Hono Server** resolves the detected host type (`DOMAIN` / `IP` / `LOCALHOST`), checks auth (`AUTH=enable|disable`), enforces weighted global + per-IP rate limits, and sets CORS + security headers.
- **Core Engine** serves cache hits immediately, coalesces concurrent identical misses into a single upstream request, keeps the SoundCloud `client_id` isolated from LRU eviction, and limits concurrent calls per host via FIFO queues.
- **Upstreams** fetch SoundCloud metadata/streams/waveforms and LRCLIB plain + time-synced LRC lyrics (with multi-hyphen title cleanup and scored fallback matching).

<img src="./assets/wave-divider.svg" alt="" width="100%" />

## Quick Start

Requires **Node.js 22+**.

```bash
# 1. Clone and install dependencies
git clone https://github.com/Nystic-Shadow/SoundCrawl.git
cd SoundCrawl
npm install

# 2. Configure environment
cp .env.example .env

# 3. Run in development
npm run dev
```

For production:

```bash
npm run build
npm start
```

Open `http://localhost:3000` in your browser.

<img src="./assets/wave-divider.svg" alt="" width="100%" />

## Configuration

SoundCrawl validates `.env` at startup using **Zod** and exits immediately with clear messages if any required variable is missing or invalid.

```env
PORT=3000
AUTH=disable   # enable = private API (requires KEY), disable = public API
KEY=           # required when AUTH=enable
```

| Variable | Required | Default | Purpose |
| --- | :---: | :---: | --- |
| `PORT` | Yes | — | Server listen port (`1`–`65535`) |
| `AUTH` | Yes | — | `disable` (public) or `enable` (private) |
| `KEY` | If `AUTH=enable` | — | Secret API key for `/api/*` endpoints |
| `RATE_LIMIT` | No | `120` | Global weighted points per `RATE_WINDOW_SECONDS` (`0` disables) |
| `RATE_LIMIT_PER_IP` | No | `60` | Per-IP weighted points per `RATE_WINDOW_PER_IP_SECONDS` (`0` disables) |
| `RATE_WINDOW_SECONDS` | No | `60` | Global rate-limit window duration in seconds |
| `RATE_WINDOW_PER_IP_SECONDS` | No | `RATE_WINDOW_SECONDS` | Optional separate per-IP window duration in seconds |
| `TRUST_PROXY` | No | `0` | Set to `1` behind **one** trusted reverse proxy to read forwarded host/proto/IP headers |
| `PUBLIC_URL` | No | auto-detected | Optional explicit base URL override (e.g. `https://api.example.com`) |
| `HOST` | No | `0.0.0.0` | Network interface to bind |
| `HTTP_TIMEOUT_MS` | No | `10000` | Per-attempt upstream timeout (ms) |
| `HTTP_MAX_RETRIES` | No | `2` | Retries on `429`, `5xx`, and transient network errors |
| `MAX_CONCURRENT_PER_HOST` | No | `6` | FIFO concurrency cap per upstream host |
| `LOG_LEVEL` | No | `info` | `debug`, `info`, `warn`, or `error` |

> **Vercel & reverse proxies:** When running on Vercel (`VERCEL` env set), SoundCrawl automatically reads `x-real-ip` and forwarded host/proto headers. Behind nginx/Caddy/Cloudflare, set `TRUST_PROXY=1`.

### Authentication (Private Mode)

When `AUTH=enable`, pass your `KEY` on `/api/*` requests using any of:

```bash
# 1. Bearer header (recommended)
curl -H "Authorization: Bearer YOUR_KEY" "http://localhost:3000/api/search?q=lofi"

# 2. Custom header
curl -H "x-api-key: YOUR_KEY" "http://localhost:3000/api/search?q=lofi"

# 3. Query parameter (handy for audio tags / direct links)
curl "http://localhost:3000/api/stream?id=2444399448&key=YOUR_KEY"
```

Service routes (`/`, `/health`, `/api/health`, `/docs`, `/api`, `/openapi.json`) remain accessible without a key so status monitoring and the docs UI always load.

<img src="./assets/wave-divider.svg" alt="" width="100%" />

## Web Interfaces

| Route | View | Description |
| --- | --- | --- |
| **`/`** | Status Page | Clean **`THIS PROXY IS RUNNING`** landing page with **Health** and **Docs** buttons, live host badge (`DOMAIN` / `IP` / `LOCALHOST`), auth mode, rate limit, and uptime |
| **`/health`** | Diagnostics UI | Visual dashboard (HTML in browsers, JSON for API clients) with KPI cards, memory bars, `client_id` status, per-host queue counters, config summary, and live **Refresh** |
| **`/docs`** | Interactive Docs | Searchable sidebar, live API key input, auto-detected Base URL bar, expandable endpoint testers with latency & remaining quota pills, Quick Start tabs, and error reference |
| **`/openapi.json`** | OpenAPI 3.1 | Auto-generated OpenAPI specification reflecting your live host and auth mode |

<img src="./assets/wave-divider.svg" alt="" width="100%" />

## Rate Limits

Every non-exempt endpoint emits standard headers (exposed to browsers via CORS):

| Header | Description |
| --- | --- |
| `X-RateLimit-Limit` | Active weighted budget for the tighter of the IP or global window |
| `X-RateLimit-Remaining` | Remaining weighted points in the current window |
| `X-RateLimit-Reset` | UTC Unix epoch timestamp (seconds) when the window resets |
| `X-RateLimit-Scope` | `ip` or `global` |
| `Retry-After` | Seconds to wait on `429` responses (also forwarded from upstream `429`s) |

**Route weights:** `/api/player` and `/api/enrich` cost **5** points · `/`, `/health`, `/api/health`, `/docs`, `/api`, and `/openapi.json` cost **0** · all other `/api/*` routes cost **1**.

<img src="./assets/wave-divider.svg" alt="" width="100%" />

## API Endpoints

<details open>
<summary><strong>Discover &amp; Player</strong></summary>

| Method &amp; Path | Query Parameters | Cache | Cost |
| --- | --- | --- | :---: |
| `GET /api/search` | `q`*, `type=tracks\|users\|albums\|playlists`, `limit`, `offset` | 10 min | 1 |
| `GET /api/resolve` | `url`* (any `soundcloud.com` link) | 30 min | 1 |
| `GET /api/player` *(alias: `/api/enrich`)* | `id` or `url`*, `include=artist,stream,waveform,lyrics,related` | 5 min *(1m partial)* | **5** |

</details>

<details>
<summary><strong>Tracks &amp; Media</strong></summary>

| Method &amp; Path | Query Parameters | Cache | Cost |
| --- | --- | --- | :---: |
| `GET /api/track` | `id`* | 30 min | 1 |
| `GET /api/track/comments` | `id`*, `limit`, `cursor` | 5 min | 1 |
| `GET /api/track/related` | `id`*, `limit` | 15 min | 1 |
| `GET /api/stream` | `id`* | 5 min | 1 |
| `GET /api/waveform` | `id`* | 1 day | 1 |

</details>

<details>
<summary><strong>Artists &amp; Playlists</strong></summary>

| Method &amp; Path | Query Parameters | Cache | Cost |
| --- | --- | --- | :---: |
| `GET /api/artist` | `id` or `url`* | 6 hours | 1 |
| `GET /api/artist/tracks` | `id` or `url`*, `limit`, `cursor` | 30 min | 1 |
| `GET /api/artist/top` | `id` or `url`*, `limit` | 30 min | 1 |
| `GET /api/artist/playlists` | `id` or `url`*, `limit`, `cursor` | 30 min | 1 |
| `GET /api/artist/likes` | `id` or `url`*, `limit`, `cursor` | 15 min | 1 |
| `GET /api/playlist` | `id`* | 30 min | 1 |

</details>

<details>
<summary><strong>Lyrics &amp; Service</strong></summary>

| Method &amp; Path | Query Parameters | Cache | Cost |
| --- | --- | --- | :---: |
| `GET /api/lyrics` | `track`*, `artist`*, `album`, `duration` | 1 day *(5m miss)* | 1 |
| `GET /api/lyrics/search` | `track`*, `artist`, `album` | 6 hours | 1 |
| `GET /api/health` | — | never | 0 |
| `GET /api` | — | 1 day | 0 |
| `GET /openapi.json` | — | 30 min | 0 |

</details>

### Usage Examples

```bash
# Search tracks
curl -s "http://localhost:3000/api/search?q=lofi&limit=5"

# All-in-one player payload (track + artist + stream + waveform + synced lyrics + related)
curl -s "http://localhost:3000/api/player?id=2444399448"

# Synced lyrics lookup
curl -s "http://localhost:3000/api/lyrics?track=Yellow&artist=Coldplay"
```

```ts
const res = await fetch("http://localhost:3000/api/player?id=2444399448", {
  headers: process.env.API_KEY ? { Authorization: `Bearer ${process.env.API_KEY}` } : {},
});
if (!res.ok) throw new Error((await res.json()).error);
const { track, stream, waveform, lyrics } = await res.json();
```

<img src="./assets/wave-divider.svg" alt="" width="100%" />

## Project Structure

```text
SoundCrawl/
├── assets/
│   ├── hero.svg               # Animated banner SVG
│   ├── architecture.svg       # Animated pipeline diagram SVG
│   └── wave-divider.svg       # Animated section divider SVG
├── src/
│   ├── server.ts              # Entry point, .env load & graceful shutdown
│   ├── app.ts                 # Hono routes, auth, rate limiting & headers
│   ├── config.ts              # Zod-validated .env schema & TTL/CDN constants
│   ├── host.ts                # Auto host classifier (DOMAIN / IP / LOCALHOST)
│   ├── openapi.ts             # Endpoint metadata & OpenAPI 3.1 generator
│   ├── errors.ts              # Typed HttpError & UpstreamError mapping
│   ├── logger.ts              # Structured JSON logger
│   ├── core/
│   │   ├── auth.ts            # Constant-time API key extraction & verification
│   │   ├── cache.ts           # LRU TTL cache with coalescing & metrics
│   │   ├── http.ts            # Per-host FIFO queue, retries & Retry-After parser
│   │   └── ratelimit.ts       # Dual global + per-IP fixed-window limiter
│   ├── providers/
│   │   ├── soundcloud.ts      # ClientIdManager, shaping, hydration, streams & player
│   │   ├── lrclib.ts          # Coalesced LRCLIB client with scored fallback
│   │   └── titles.ts          # Title cleaner & multi-hyphen version-tag parser
│   └── ui/
│       ├── styles.ts          # Self-contained dark/light design tokens & CSS
│       └── pages.ts           # /, /health, and /docs renderers
├── tests/                     # Offline Vitest unit & integration suites
├── .github/workflows/ci.yml   # Node 22 & 24 CI (typecheck, test, build)
├── Dockerfile                 # Multi-stage Alpine production image
├── .env.example               # Documented environment template
└── LICENSE                    # MIT License
```

<img src="./assets/wave-divider.svg" alt="" width="100%" />

## Testing & Docker

```bash
npm run typecheck   # Strict TypeScript check
npm test            # Offline Vitest suite (mocked SoundCloud & LRCLIB)
npm run build       # Compile TypeScript to dist/
```

<a id="docker"></a>

```bash
docker build -t soundcrawl .
docker run -p 3000:3000 -e PORT=3000 -e AUTH=disable soundcrawl
```

Enable private mode in Docker by passing `-e AUTH=enable -e KEY=your-secret-key`.

<img src="./assets/wave-divider.svg" alt="" width="100%" />

## Disclaimer

SoundCrawl is an unofficial proxy API and is not affiliated with, endorsed by, or connected to SoundCloud or LRCLIB. Use responsibly and in accordance with applicable terms of service.

<a id="license"></a>

## License

Licensed under the **MIT License** — see [LICENSE](./LICENSE) for the full text.

```text
MIT License — Copyright (c) 2026 Nystic Shadow
Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, subject to the following conditions above.
```

<div align="center">

<img src="./assets/wave-divider.svg" alt="" width="100%" />

<sub>Developed by <strong>Nystic Shadow</strong> · Built with TypeScript, Hono &amp; Zod · MIT Licensed</sub>

</div>
