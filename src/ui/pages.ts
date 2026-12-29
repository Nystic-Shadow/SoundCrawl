import type { HealthPayload } from '../app.js'
import { APP_NAME, APP_VERSION, type AppConfig } from '../config.js'
import type { DetectedHost } from '../host.js'
import type { EndpointDoc } from '../openapi.js'
import { SHARED_CSS, THEME_BOOT_SCRIPT } from './styles.js'

const escapeHtml = (value: unknown): string =>
  String(value).replace(/[&<>"']/g, (ch) =>
    ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[ch] ?? ch,
  )

const BRAND_SVG = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M2 12h2"/><path d="M6 8v8"/><path d="M10 5v14"/><path d="M14 9v6"/><path d="M18 7v10"/><path d="M22 12h-2"/></svg>`
const PULSE_SVG = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M22 12h-4l-3 9L9 3l-3 9H2"/></svg>`
const DOCS_SVG = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/><line x1="16" y1="13" x2="8" y2="13"/><line x1="16" y1="17" x2="8" y2="17"/></svg>`
const REFRESH_SVG = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="23 4 23 10 17 10"/><path d="M20.49 15a9 9 0 1 1-2.12-9.36L23 10"/></svg>`
const THEME_SVG = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="4"/><path d="M12 2v2"/><path d="M12 20v2"/><path d="m4.93 4.93 1.41 1.41"/><path d="m17.66 17.66 1.41 1.41"/><path d="M2 12h2"/><path d="M20 12h2"/><path d="m6.34 17.66-1.41 1.41"/><path d="m19.07 4.93-1.41 1.41"/></svg>`
const SEARCH_SVG = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/></svg>`
const MENU_SVG = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><line x1="3" y1="6" x2="21" y2="6"/><line x1="3" y1="12" x2="21" y2="12"/><line x1="3" y1="18" x2="21" y2="18"/></svg>`

const FONT_LINKS = `<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Space+Grotesk:wght@600;700&family=Geist:wght@400;500;600&family=Geist+Mono:wght@400;500&display=swap" rel="stylesheet">`

function formatUptime(totalSeconds: number): string {
  const days = Math.floor(totalSeconds / 86_400)
  const hours = Math.floor((totalSeconds % 86_400) / 3_600)
  const mins = Math.floor((totalSeconds % 3_600) / 60)
  const secs = totalSeconds % 60
  if (days > 0) return `${days}d ${hours}h ${mins}m`
  if (hours > 0) return `${hours}h ${mins}m ${secs}s`
  if (mins > 0) return `${mins}m ${secs}s`
  return `${secs}s`
}

function formatMb(bytes: number): string {
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`
}

function hostTypeLabel(hostType: DetectedHost['hostType']): string {
  return hostType.toUpperCase()
}

function rateLimitLabel(config: AppConfig): string {
  if (config.rateLimit.perIpPoints > 0) {
    return `${config.rateLimit.perIpPoints} req / ${config.rateLimit.perIpWindowSeconds}s per IP`
  }
  if (config.rateLimit.globalPoints > 0) {
    return `${config.rateLimit.globalPoints} req / ${config.rateLimit.windowSeconds}s global`
  }
  return 'Disabled'
}

function htmlShell(title: string, body: string, script = ''): string {
  return `<!DOCTYPE html>
<html lang="en" data-theme="dark">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>${escapeHtml(title)}</title>
  <link rel="icon" href="data:,">
  ${FONT_LINKS}
  <script>${THEME_BOOT_SCRIPT}</script>
  <style>${SHARED_CSS}</style>
</head>
<body>
${body}
${script ? `<script>${script}</script>` : ''}
</body>
</html>`
}

function renderTopbar(
  active: 'health' | 'docs',
  rightSlot: string,
  showSidebarToggle = false,
): string {
  return `<header class="topbar">
  <div class="topbar-inner">
    <div class="topbar-left">
      <div style="display:flex;align-items:center;gap:8px">
        ${showSidebarToggle ? `<button id="mobile-sidebar-btn" type="button" class="btn-icon mobile-only" aria-label="Toggle endpoint sidebar">${MENU_SVG}</button>` : ''}
        <a href="/" class="brand"><span class="brand-icon">${BRAND_SVG}</span><span>${escapeHtml(APP_NAME)}</span></a>
      </div>
      <nav aria-label="Primary Navigation" class="topnav">
        <a href="/">Home</a>
        <a href="/health"${active === 'health' ? ' aria-current="page"' : ''}>Health</a>
        <a href="/docs"${active === 'docs' ? ' aria-current="page"' : ''}>Docs</a>
        <a href="${active === 'health' ? '/api/health' : '/openapi.json'}">${active === 'health' ? 'Raw JSON' : 'OpenAPI'}</a>
      </nav>
    </div>
    <div class="topbar-right">
      ${rightSlot}
      <button id="theme-toggle-btn" type="button" class="btn-icon" aria-label="Toggle theme">${THEME_SVG}</button>
    </div>
  </div>
</header>`
}

const THEME_TOGGLE_JS = `document.getElementById('theme-toggle-btn')?.addEventListener('click',function(){var next=document.documentElement.dataset.theme==='dark'?'light':'dark';document.documentElement.dataset.theme=next;try{localStorage.setItem('soundcrawl-theme',next);}catch(e){}});`

// -----------------------------------------------------------------------------
// Screen 1: Root Running Page (/)
// -----------------------------------------------------------------------------
export function renderRunningPage(health: HealthPayload, config: AppConfig): string {
  const isHealthy = health.status === 'healthy'
  const statusBadgeClass = isHealthy ? 'badge-success' : 'badge-warning'
  const statusText = isHealthy ? 'Operational' : 'Degraded'
  const authBadge = config.authEnabled ? 'PRIVATE' : 'PUBLIC'
  const authHint = config.authEnabled ? 'API key required' : 'No key required'

  const body = `<div class="running-shell">
  <header class="running-header">
    <a href="/" class="brand"><span class="brand-icon">${BRAND_SVG}</span><span>${escapeHtml(APP_NAME)}</span></a>
    <div style="display:flex;align-items:center;gap:8px">
      <span class="badge ${statusBadgeClass}" role="status"><span class="badge-dot"></span>${escapeHtml(statusText)}</span>
      <button id="theme-toggle-btn" type="button" class="btn-icon" aria-label="Toggle theme">${THEME_SVG}</button>
    </div>
  </header>

  <main class="running-hero">
    <div style="display:flex;flex-direction:column;align-items:center;gap:14px">
      <h1 class="display running-title">THIS PROXY IS RUNNING</h1>
      <p class="running-sub">
        ${escapeHtml(APP_NAME)} is online and ready to serve SoundCloud metadata, streams, waveforms, and synced lyrics.
      </p>
    </div>

    <div class="running-ctas">
      <a href="/health" class="btn btn-secondary btn-lg"><span class="text-success" style="display:inline-flex">${PULSE_SVG}</span><span>Health</span></a>
      <a href="/docs" class="btn btn-primary btn-lg">${DOCS_SVG}<span>Docs</span></a>
    </div>

    <section class="card running-meta" aria-label="Live Runtime Metadata">
      <div class="meta-cell">
        <span class="meta-label">Base URL</span>
        <div class="meta-val mono">
          <span>${escapeHtml(health.host.baseUrl)}</span>
          <span class="badge badge-secondary" title="Auto-detected host type (DOMAIN, IP, or LOCALHOST)">${escapeHtml(hostTypeLabel(health.host.hostType))}</span>
        </div>
      </div>

      <div class="meta-cell">
        <span class="meta-label">Access Mode</span>
        <div class="meta-val">
          <span class="badge ${config.authEnabled ? 'badge-warning' : 'badge-neutral'}">${authBadge}</span>
          <span class="muted">${authHint}</span>
        </div>
      </div>

      <div class="meta-cell divider">
        <span class="meta-label">Rate Limit</span>
        <span class="meta-val mono tabular">${escapeHtml(rateLimitLabel(config))}</span>
      </div>

      <div class="meta-cell divider">
        <span class="meta-label">Uptime</span>
        <span class="meta-val mono tabular">
          <span class="badge-dot ${isHealthy ? 'dot-success' : 'dot-warning'}"></span>
          <span>${escapeHtml(formatUptime(health.uptimeSeconds))}</span>
        </span>
      </div>
    </section>
  </main>

  <footer class="running-footer">
    <span class="mono tabular">${escapeHtml(APP_NAME)} v${escapeHtml(APP_VERSION)}</span>
    <div style="display:flex;gap:16px">
      <a href="/api" class="mono">/api</a>
      <a href="/openapi.json" class="mono">/openapi.json</a>
    </div>
  </footer>
</div>`

  return htmlShell(`${APP_NAME} — Proxy Running`, body, THEME_TOGGLE_JS)
}

// -----------------------------------------------------------------------------
// Screen 2: Health Status Page (/health)
// -----------------------------------------------------------------------------
export function renderHealthPage(health: HealthPayload, config: AppConfig): string {
  const isHealthy = health.status === 'healthy'
  const bannerBadge = isHealthy ? 'badge-success' : 'badge-warning'
  const bannerStatus = isHealthy ? 'Healthy' : 'Degraded'
  const bannerHeading = isHealthy ? 'All Systems Operational' : 'Running with Warnings'

  const memLimit = Math.max(health.memory.rssBytes * 1.6, 256 * 1024 * 1024)
  const pct = (val: number, max = memLimit) => `${Math.min(100, Math.max(3, Math.round((val / max) * 100)))}%`
  const checkedTime = new Date(health.timestamp).toISOString().slice(11, 19) + ' UTC'

  const queueRows = health.queues.length
    ? health.queues
        .map(
          (q) => `<tr>
  <td class="mono">${escapeHtml(q.host)}</td>
  <td class="mono tabular text-secondary">${q.active} / ${q.limit}</td>
  <td class="mono tabular muted">${q.queued}</td>
  <td class="mono tabular">${q.totalRequests.toLocaleString()}</td>
  <td class="mono tabular ${q.errors > 0 || q.rateLimits > 0 ? 'text-warning' : 'muted'}">${q.errors} / ${q.rateLimits}</td>
</tr>`,
        )
        .join('')
    : `<tr><td colspan="5" class="muted" style="text-align:center;padding:20px">No outbound upstream requests yet</td></tr>`

  const refreshBtn = `<button id="refresh-btn" type="button" class="btn btn-ghost">${REFRESH_SVG}<span>Refresh</span></button>`

  const body = `${renderTopbar('health', refreshBtn)}
<main class="container health-stack">
  <section class="card health-banner" aria-label="Overall Health Status">
    <div style="display:flex;flex-direction:column;gap:8px">
      <div class="health-banner-title">
        <span id="h-status-badge" class="badge ${bannerBadge}" role="status"><span class="badge-dot"></span><span id="h-status-text">${bannerStatus}</span></span>
        <h1 id="h-heading" class="headline">${bannerHeading}</h1>
      </div>
      <p class="mono muted tabular" style="font-size:12px">Last checked: <span id="h-checked">${escapeHtml(checkedTime)}</span></p>
    </div>
    <div class="health-stats-row">
      <div class="meta-cell">
        <span class="meta-label">Version</span>
        <span class="mono tabular" style="font-weight:500">v${escapeHtml(health.version)}</span>
      </div>
      <div class="meta-cell">
        <span class="meta-label">Uptime</span>
        <span id="h-uptime" class="mono tabular" style="font-weight:500">${escapeHtml(formatUptime(health.uptimeSeconds))}</span>
      </div>
      <div class="meta-cell">
        <span class="meta-label">Runtime</span>
        <span class="mono tabular" style="font-weight:500">Node ${escapeHtml(health.nodeVersion)}</span>
      </div>
    </div>
  </section>

  <section class="kpi-grid" aria-label="Runtime Summary KPIs">
    <article class="card kpi-card">
      <div class="kpi-head">
        <span class="meta-label">Host Detection</span>
        <span class="badge badge-secondary">${escapeHtml(hostTypeLabel(health.host.hostType))}</span>
      </div>
      <div>
        <div class="mono" style="font-size:13.5px;font-weight:500;word-break:break-all">${escapeHtml(health.host.baseUrl)}</div>
        <div class="kpi-sub">Supports DOMAIN · IP · LOCALHOST</div>
      </div>
    </article>

    <article class="card kpi-card">
      <div class="kpi-head">
        <span class="meta-label">Access Mode</span>
        <span class="badge ${config.authEnabled ? 'badge-warning' : 'badge-neutral'}">${config.authEnabled ? 'LOCKED' : 'OPEN'}</span>
      </div>
      <div>
        <div class="headline kpi-big">${config.authEnabled ? 'PRIVATE' : 'PUBLIC'}</div>
        <div class="kpi-sub">${config.authEnabled ? 'API key required on /api/*' : 'Public access enabled'}</div>
      </div>
    </article>

    <article class="card kpi-card">
      <div class="kpi-head">
        <span class="meta-label">Cache Hit Rate</span>
        <span id="h-cache-cap" class="mono muted tabular" style="font-size:12px">${health.cache.entries} / ${health.cache.maxEntries}</span>
      </div>
      <div>
        <div id="h-cache-rate" class="headline kpi-big tabular">${health.cache.hitRate}%</div>
        <div id="h-cache-detail" class="kpi-sub tabular">${health.cache.hits} hits · ${health.cache.misses} misses · ${health.cache.coalesced} coalesced</div>
      </div>
    </article>

    <article class="card kpi-card">
      <div class="kpi-head">
        <span class="meta-label">Rate Limiting</span>
        <span class="mono ${health.rateLimit.enabled ? 'text-success' : 'muted'}" style="font-size:12px">${health.rateLimit.enabled ? 'ACTIVE' : 'OFF'}</span>
      </div>
      <div>
        <div class="headline kpi-big tabular">${config.rateLimit.perIpPoints > 0 ? `${config.rateLimit.perIpPoints} / ${config.rateLimit.perIpWindowSeconds}s` : 'Unlimited'}</div>
        <div id="h-rl-detail" class="kpi-sub tabular">${config.rateLimit.globalPoints} / ${config.rateLimit.windowSeconds}s global · ${health.rateLimit.perIp.trackedClients} tracked IPs</div>
      </div>
    </article>
  </section>

  <section class="diag-grid" aria-label="Detailed Diagnostics">
    <article class="card">
      <div class="card-head">
        <div>
          <h2 class="headline">Memory Usage</h2>
          <p>Process allocation across V8 heap and native buffers</p>
        </div>
        <span class="mono muted tabular" style="font-size:12px">${formatMb(memLimit)} scale</span>
      </div>
      <div class="bars">
        <div>
          <div class="bar-row-top"><span class="mono">RSS</span><span id="h-mem-rss" class="mono muted tabular">${formatMb(health.memory.rssBytes)}</span></div>
          <div class="bar-track"><div id="h-bar-rss" class="bar-fill" style="width:${pct(health.memory.rssBytes)};background:var(--primary-solid)"></div></div>
        </div>
        <div>
          <div class="bar-row-top"><span class="mono">Heap Used</span><span id="h-mem-heap" class="mono muted tabular">${formatMb(health.memory.heapUsedBytes)}</span></div>
          <div class="bar-track"><div id="h-bar-heap" class="bar-fill" style="width:${pct(health.memory.heapUsedBytes)};background:var(--secondary)"></div></div>
        </div>
        <div>
          <div class="bar-row-top"><span class="mono">Heap Total</span><span id="h-mem-total" class="mono muted tabular">${formatMb(health.memory.heapTotalBytes)}</span></div>
          <div class="bar-track"><div id="h-bar-total" class="bar-fill" style="width:${pct(health.memory.heapTotalBytes)};background:var(--tertiary)"></div></div>
        </div>
        <div>
          <div class="bar-row-top"><span class="mono">External</span><span id="h-mem-ext" class="mono muted tabular">${formatMb(health.memory.externalBytes)}</span></div>
          <div class="bar-track"><div id="h-bar-ext" class="bar-fill" style="width:${pct(health.memory.externalBytes)};background:var(--success)"></div></div>
        </div>
      </div>
    </article>

    <article class="card" style="display:flex;flex-direction:column;justify-content:space-between">
      <div class="card-head">
        <div>
          <h2 class="headline">SoundCloud Client ID</h2>
          <p>Isolated from route LRU cache with auto-refresh cooldown</p>
        </div>
        <span id="h-cid-badge" class="badge ${health.clientId.cached ? 'badge-success' : 'badge-neutral'}">${health.clientId.cached ? 'Cached' : 'Lazy'}</span>
      </div>
      <dl class="kv-grid">
        <div class="meta-cell">
          <dt class="meta-label">Age</dt>
          <dd id="h-cid-age" class="mono tabular">${health.clientId.ageSeconds !== null ? `${Math.round(health.clientId.ageSeconds / 60)}m ago` : 'Not fetched yet'}</dd>
        </div>
        <div class="meta-cell">
          <dt class="meta-label">TTL</dt>
          <dd class="mono tabular">${Math.round(health.clientId.ttlSeconds / 60)}m</dd>
        </div>
        <div class="meta-cell">
          <dt class="meta-label">Last Refresh Status</dt>
          <dd id="h-cid-refresh" class="mono ${health.clientId.lastRefreshStatus === 'error' ? 'text-error' : health.clientId.lastRefreshStatus === 'fallback' ? 'text-warning' : 'text-success'}">${escapeHtml(health.clientId.lastRefreshStatus.toUpperCase())}</dd>
        </div>
        <div class="meta-cell">
          <dt class="meta-label">Auto-Refresh Cooldown</dt>
          <dd id="h-cid-cooldown" class="mono">${health.clientId.cooldownReady ? 'Ready' : 'Cooling down'}</dd>
        </div>
      </dl>
    </article>

    <article class="card">
      <div class="card-head">
        <div>
          <h2 class="headline">Upstream Concurrency Queues</h2>
          <p>Per-host FIFO semaphore slots, errors, and 429 counters</p>
        </div>
      </div>
      <div class="table-wrap">
        <table>
          <thead>
            <tr>
              <th>Host</th>
              <th>Active / Limit</th>
              <th>Queued</th>
              <th>Total</th>
              <th>Err / 429</th>
            </tr>
          </thead>
          <tbody id="h-queues-body">${queueRows}</tbody>
        </table>
      </div>
    </article>

    <article class="card">
      <div class="card-head">
        <div>
          <h2 class="headline">Service Configuration</h2>
          <p>Active validated runtime parameters from .env</p>
        </div>
      </div>
      <dl class="kv-list">
        <div class="kv-item"><dt class="muted">Auth Mode</dt><dd class="mono">${config.authEnabled ? 'PRIVATE (AUTH=enable)' : 'PUBLIC (AUTH=disable)'}</dd></div>
        <div class="kv-item"><dt class="muted">Trust Proxy</dt><dd class="mono ${config.trustProxy ? 'text-success' : 'muted'}">${config.trustProxy ? 'Enabled' : 'Disabled'}</dd></div>
        <div class="kv-item"><dt class="muted">Upstream Timeout</dt><dd class="mono tabular">${Math.round(config.http.timeoutMs / 1000)}s</dd></div>
        <div class="kv-item"><dt class="muted">Max Retries</dt><dd class="mono tabular">${config.http.maxRetries}</dd></div>
        <div class="kv-item"><dt class="muted">Max Concurrent / Host</dt><dd class="mono tabular">${config.http.maxConcurrentPerHost}</dd></div>
      </dl>
    </article>
  </section>
</main>`

  const healthScript = `${THEME_TOGGLE_JS}
(function(){
  var btn=document.getElementById('refresh-btn');
  function fmtUp(s){var d=Math.floor(s/86400),h=Math.floor((s%86400)/3600),m=Math.floor((s%3600)/60),sec=s%60;if(d>0)return d+'d '+h+'h '+m+'m';if(h>0)return h+'h '+m+'m '+sec+'s';if(m>0)return m+'m '+sec+'s';return sec+'s';}
  function fmtMb(b){return (b/(1024*1024)).toFixed(1)+' MB';}
  function esc(v){return String(v).replace(/[&<>"']/g,function(c){return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c];});}
  btn?.addEventListener('click',async function(){
    btn.disabled=true;
    try{
      var res=await fetch('/api/health');
      var d=await res.json();
      var ok=d.status==='healthy';
      document.getElementById('h-status-text').textContent=ok?'Healthy':'Degraded';
      document.getElementById('h-heading').textContent=ok?'All Systems Operational':'Running with Warnings';
      document.getElementById('h-status-badge').className='badge '+(ok?'badge-success':'badge-warning');
      document.getElementById('h-checked').textContent=new Date(d.timestamp).toISOString().slice(11,19)+' UTC';
      document.getElementById('h-uptime').textContent=fmtUp(d.uptimeSeconds);
      document.getElementById('h-cache-cap').textContent=d.cache.entries+' / '+d.cache.maxEntries;
      document.getElementById('h-cache-rate').textContent=d.cache.hitRate+'%';
      document.getElementById('h-cache-detail').textContent=d.cache.hits+' hits · '+d.cache.misses+' misses · '+d.cache.coalesced+' coalesced';
      document.getElementById('h-rl-detail').textContent=d.rateLimit.global.limit+' / '+d.rateLimit.global.windowSeconds+'s global · '+d.rateLimit.perIp.trackedClients+' tracked IPs';
      var lim=Math.max(d.memory.rssBytes*1.6,268435456);
      document.getElementById('h-mem-rss').textContent=fmtMb(d.memory.rssBytes);
      document.getElementById('h-mem-heap').textContent=fmtMb(d.memory.heapUsedBytes);
      document.getElementById('h-mem-total').textContent=fmtMb(d.memory.heapTotalBytes);
      document.getElementById('h-mem-ext').textContent=fmtMb(d.memory.externalBytes);
      document.getElementById('h-bar-rss').style.width=Math.min(100,Math.max(3,Math.round(d.memory.rssBytes/lim*100)))+'%';
      document.getElementById('h-bar-heap').style.width=Math.min(100,Math.max(3,Math.round(d.memory.heapUsedBytes/lim*100)))+'%';
      document.getElementById('h-bar-total').style.width=Math.min(100,Math.max(3,Math.round(d.memory.heapTotalBytes/lim*100)))+'%';
      document.getElementById('h-bar-ext').style.width=Math.min(100,Math.max(3,Math.round(d.memory.externalBytes/lim*100)))+'%';
      document.getElementById('h-cid-badge').textContent=d.clientId.cached?'Cached':'Lazy';
      document.getElementById('h-cid-badge').className='badge '+(d.clientId.cached?'badge-success':'badge-neutral');
      document.getElementById('h-cid-age').textContent=d.clientId.ageSeconds!==null?Math.round(d.clientId.ageSeconds/60)+'m ago':'Not fetched yet';
      document.getElementById('h-cid-refresh').textContent=d.clientId.lastRefreshStatus.toUpperCase();
      document.getElementById('h-cid-cooldown').textContent=d.clientId.cooldownReady?'Ready':'Cooling down';
      var tbody=document.getElementById('h-queues-body');
      tbody.innerHTML=d.queues.length?d.queues.map(function(q){return '<tr><td class="mono">'+esc(q.host)+'</td><td class="mono tabular text-secondary">'+q.active+' / '+q.limit+'</td><td class="mono tabular muted">'+q.queued+'</td><td class="mono tabular">'+q.totalRequests.toLocaleString()+'</td><td class="mono tabular '+(q.errors>0||q.rateLimits>0?'text-warning':'muted')+'">'+q.errors+' / '+q.rateLimits+'</td></tr>';}).join(''):'<tr><td colspan="5" class="muted" style="text-align:center;padding:20px">No outbound upstream requests yet</td></tr>';
    }catch(e){}
    finally{btn.disabled=false;}
  });
})();`

  return htmlShell(`${APP_NAME} — Health Status`, body, healthScript)
}

// -----------------------------------------------------------------------------
// Screen 3: Interactive API Docs Page (/docs)
// -----------------------------------------------------------------------------
const ERROR_ROWS: Array<[number, string, string]> = [
  [400, 'BAD_REQUEST', 'Missing or malformed query parameter'],
  [401, 'UNAUTHORIZED', 'Missing or invalid API key (when AUTH=enable)'],
  [403, 'FORBIDDEN', 'DRM encrypted or restricted SoundCloud stream'],
  [404, 'NOT_FOUND', 'Track, artist, playlist, or route not found'],
  [405, 'METHOD_NOT_ALLOWED', 'Only GET, HEAD, and OPTIONS are accepted'],
  [429, 'RATE_LIMITED', 'Per-IP, global, or upstream limit reached; check Retry-After'],
  [502, 'BAD_GATEWAY', 'Upstream SoundCloud or LRCLIB error'],
  [504, 'GATEWAY_TIMEOUT', 'Upstream request timed out'],
  [500, 'INTERNAL_ERROR', 'Unexpected proxy runtime failure'],
]

function slugOf(path: string): string {
  return `ep-${path.replace(/[^a-z0-9]+/gi, '-').replace(/^-|-$/g, '')}`
}

export function renderDocsPage(host: DetectedHost, config: AppConfig, endpoints: EndpointDoc[]): string {
  const groups = new Map<string, EndpointDoc[]>()
  for (const ep of endpoints) {
    const list = groups.get(ep.group) ?? []
    list.push(ep)
    groups.set(ep.group, list)
  }

  const sidebarGroups = [...groups.entries()]
    .map(
      ([groupName, items]) => `<div class="nav-group" data-nav-group>
  <span class="nav-group-title">${escapeHtml(groupName)}</span>
  ${items.map((ep) => `<a href="#${slugOf(ep.path)}" class="nav-link mono${ep.path === '/api/player' ? ' active' : ''}" data-nav-item data-find="${escapeHtml((ep.path + ' ' + ep.summary).toLowerCase())}">${escapeHtml(ep.path)}</a>`).join('')}
</div>`,
    )
    .join('')

  const endpointSections = [...groups.entries()]
    .map(
      ([groupName, items]) => `<div class="section-block" data-ep-group>
  <h3 class="ep-group-heading">${escapeHtml(groupName)}</h3>
  ${items
    .map((ep) => {
      const id = slugOf(ep.path)
      const isExpanded = ep.path === '/api/player'
      const paramsHtml = ep.params.length
        ? `<div class="params-grid">
${ep.params
  .map((p) => {
    const ctrl = p.options
      ? `<select name="${escapeHtml(p.name)}" class="input mono">${p.options.map((o) => `<option value="${escapeHtml(o)}"${o === p.default ? ' selected' : ''}>${escapeHtml(o)}</option>`).join('')}</select>`
      : `<input type="text" name="${escapeHtml(p.name)}" value="${escapeHtml(p.example ?? '')}" placeholder="${escapeHtml(p.default ? `default: ${p.default}` : p.description)}" autocomplete="off" spellcheck="false" class="input mono"${p.required ? ' required' : ''}>`
    return `<label class="param-field">
  <span class="param-label"><code class="mono">${escapeHtml(p.name)}</code>${p.required ? '<span class="param-req">required</span>' : ''}<span class="param-hint">${escapeHtml(p.description)}</span></span>
  ${ctrl}
</label>`
  })
  .join('\n')}
</div>`
        : `<p class="muted" style="font-size:13px">No query parameters required.</p>`

      const costBadgeClass = ep.cost >= 5 ? 'badge-warning' : 'badge-dim'
      return `<article id="${id}" class="ep-card" data-ep-card data-find="${escapeHtml((ep.path + ' ' + ep.summary + ' ' + ep.description).toLowerCase())}">
  <button type="button" class="ep-summary" data-ep-toggle="${id}-body" aria-expanded="${isExpanded}">
    <div class="ep-summary-left">
      <span class="badge badge-secondary">GET</span>
      <span class="mono ep-path">${escapeHtml(ep.path)}</span>
      <span class="ep-desc">${escapeHtml(ep.summary)}</span>
    </div>
    <div class="ep-summary-right">
      <span class="badge badge-dim">${escapeHtml(ep.cache)}</span>
      <span class="badge ${costBadgeClass}">Cost ${ep.cost}</span>
    </div>
  </button>
  <div id="${id}-body" class="ep-body"${isExpanded ? '' : ' hidden'}>
    <p class="ep-meta">${escapeHtml(ep.description)}${ep.aliases?.length ? ` Aliases: <code>${escapeHtml(ep.aliases.join(', '))}</code>.` : ''}<br>Returns: <code>${escapeHtml(ep.returns)}</code></p>
    <form data-ep-form data-path="${escapeHtml(ep.path)}" data-exempt="${ep.exemptFromAuth ? '1' : '0'}" style="display:flex;flex-direction:column;gap:14px">
      ${paramsHtml}
      <div class="ep-actions">
        <div class="ep-btns">
          <button type="submit" class="btn btn-primary" style="padding:8px 16px;font-size:13px">Send Request</button>
          <button type="button" class="btn btn-ghost" data-copy-url>Copy URL</button>
          <button type="button" class="btn btn-ghost" data-copy-curl>Copy cURL</button>
        </div>
        <span class="badge badge-dim tabular" data-status-pill hidden></span>
      </div>
    </form>
    <div class="ep-out-wrap" data-out-wrap hidden><pre><code data-out></code></pre></div>
  </div>
</article>`
    })
    .join('\n')}
</div>`,
    )
    .join('\n')

  const authHeaderCurl = config.authEnabled ? ' -H "Authorization: Bearer YOUR_API_KEY"' : ''
  const authHeaderJs = config.authEnabled ? `, {\n  headers: { Authorization: "Bearer YOUR_API_KEY" }\n}` : ''
  const authHeaderPy = config.authEnabled ? `, headers={"Authorization": "Bearer YOUR_API_KEY"}` : ''

  const body = `${renderTopbar('docs', '', true)}
<div class="docs-layout">
  <aside id="docs-sidebar" class="card docs-sidebar" aria-label="API Endpoints Navigation">
    <div class="search-box">
      ${SEARCH_SVG}
      <label for="endpoint-filter" class="sr-only" hidden>Filter endpoints</label>
      <input id="endpoint-filter" type="search" class="input" placeholder="Filter endpoints...">
    </div>
    <nav style="display:flex;flex-direction:column;gap:14px">
      <div class="nav-group" data-nav-group>
        <span class="nav-group-title">Start</span>
        <a href="#overview" class="nav-link" data-nav-item>Overview</a>
        <a href="#authentication" class="nav-link" data-nav-item>Authentication</a>
        <a href="#rate-limits" class="nav-link" data-nav-item>Rate Limits</a>
      </div>
      ${sidebarGroups}
      <div class="nav-group" data-nav-group>
        <span class="nav-group-title">Reference</span>
        <a href="#quick-start" class="nav-link" data-nav-item>Quick Start</a>
        <a href="#errors" class="nav-link" data-nav-item>Errors</a>
      </div>
    </nav>
  </aside>

  <main class="docs-main" data-base="${escapeHtml(host.baseUrl)}" data-auth="${config.authEnabled ? '1' : '0'}">
    <section id="overview" class="docs-hero">
      <h1 class="display">${escapeHtml(APP_NAME)} API Reference</h1>
      <p>Fast TypeScript proxy for SoundCloud track metadata, stream URL resolution, waveform peaks, and synced LRCLIB lyrics with LRU caching, request coalescing, and per-host concurrency control.</p>
      <div class="card base-bar">
        <div class="base-bar-left">
          <span class="meta-label">Base URL</span>
          <code class="mono" style="font-size:13.5px;font-weight:500;word-break:break-all">${escapeHtml(host.baseUrl)}</code>
          <span class="badge badge-secondary">${escapeHtml(hostTypeLabel(host.hostType))}</span>
        </div>
        <div class="base-bar-right">
          <span class="badge ${config.authEnabled ? 'badge-warning' : 'badge-neutral'}">${config.authEnabled ? 'PRIVATE' : 'PUBLIC'}</span>
          <button id="copy-base-btn" type="button" class="btn btn-ghost">Copy</button>
        </div>
      </div>
    </section>

    <section id="authentication" class="card section-block">
      <div style="display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:12px">
        <div>
          <h2 class="headline">Authentication</h2>
          <p class="muted" style="font-size:13px;margin-top:2px">${config.authEnabled ? 'PRIVATE mode is active. Pass your configured KEY on every /api/* request using any method below.' : 'PUBLIC mode is active — no API key required. Enable AUTH=enable and set KEY in .env to require authentication.'}</p>
        </div>
        <span class="badge ${config.authEnabled ? 'badge-warning' : 'badge-success'}">${config.authEnabled ? 'PRIVATE' : 'PUBLIC'}</span>
      </div>
      <div class="auth-grid">
        <div class="auth-opt"><span class="meta-label">Bearer Header</span><code>Authorization: Bearer &lt;KEY&gt;</code></div>
        <div class="auth-opt"><span class="meta-label">API Key Header</span><code>x-api-key: &lt;KEY&gt;</code></div>
        <div class="auth-opt"><span class="meta-label">Query Parameter</span><code>?key=&lt;KEY&gt;</code></div>
      </div>
      <div class="auth-key-row">
        <input id="api-key-input" type="password" class="input" placeholder="${config.authEnabled ? 'Paste API key for live tester...' : 'Optional API key for live tester...'}">
        <button id="toggle-key-btn" type="button" class="btn btn-ghost">Show</button>
        <button id="save-key-btn" type="button" class="btn btn-primary" style="padding:7px 14px;font-size:13px">Save</button>
        <button id="clear-key-btn" type="button" class="btn btn-ghost">Clear</button>
      </div>
    </section>

    <section id="rate-limits" class="section-block">
      <div>
        <h2 class="headline">Rate Limits</h2>
        <p class="muted" style="font-size:13.5px;margin-top:4px">
          Fixed window: <code class="mono tabular">${config.rateLimit.perIpPoints} req / ${config.rateLimit.perIpWindowSeconds}s</code> per IP and <code class="mono tabular">${config.rateLimit.globalPoints} req / ${config.rateLimit.windowSeconds}s</code> global.
          <code>/api/player</code> and <code>/api/enrich</code> cost <strong class="text-primary">5</strong>; service routes cost <strong>0</strong>; all others cost <strong>1</strong>.
        </p>
      </div>
      <div class="table-wrap">
        <table>
          <thead><tr><th>Response Header</th><th>Description</th></tr></thead>
          <tbody>
            <tr><td class="mono text-secondary">X-RateLimit-Limit</td><td class="muted">Maximum weighted request budget for the active window (tighter of IP or global)</td></tr>
            <tr><td class="mono text-secondary">X-RateLimit-Remaining</td><td class="muted">Remaining weighted budget in the current window</td></tr>
            <tr><td class="mono text-secondary">X-RateLimit-Reset</td><td class="muted">UTC epoch timestamp (seconds) when the window resets</td></tr>
            <tr><td class="mono text-secondary">X-RateLimit-Scope</td><td class="muted">Whether the active reported budget is <code>ip</code> or <code>global</code></td></tr>
            <tr><td class="mono text-secondary">Retry-After</td><td class="muted">Seconds to wait before retrying after a 429 response (forwarded for upstream 429s too)</td></tr>
          </tbody>
        </table>
      </div>
    </section>

    <section id="endpoints" class="section-block">
      <h2 class="headline">Interactive Endpoints</h2>
      ${endpointSections}
    </section>

    <section id="quick-start" class="section-block">
      <h2 class="headline">Quick Start</h2>
      <div class="tabs-card">
        <div class="tabs-bar">
          <div role="tablist" class="tabs-list" aria-label="Quick Start Languages">
            <button role="tab" type="button" class="tab-btn" aria-selected="true" data-tab="curl">cURL</button>
            <button role="tab" type="button" class="tab-btn" aria-selected="false" data-tab="js">JavaScript</button>
            <button role="tab" type="button" class="tab-btn" aria-selected="false" data-tab="python">Python</button>
            <button role="tab" type="button" class="tab-btn" aria-selected="false" data-tab="discord">discord.js</button>
          </div>
          <button id="copy-snippet-btn" type="button" class="btn btn-ghost" style="padding:4px 10px;font-size:12px">Copy</button>
        </div>
        <div class="tab-panel" data-tab-panel="curl"><pre><code>curl -s${authHeaderCurl} "${escapeHtml(host.baseUrl)}/api/player?id=2444399448"</code></pre></div>
        <div class="tab-panel" data-tab-panel="js" hidden><pre><code>const res = await fetch("${escapeHtml(host.baseUrl)}/api/player?id=2444399448"${escapeHtml(authHeaderJs)});
if (!res.ok) throw new Error((await res.json()).error);
const data = await res.json();
console.log(data.track.title, data.lyrics?.synced);</code></pre></div>
        <div class="tab-panel" data-tab-panel="python" hidden><pre><code>import requests

res = requests.get("${escapeHtml(host.baseUrl)}/api/player", params={"id": "2444399448"}${escapeHtml(authHeaderPy)}, timeout=15)
res.raise_for_status()
print(res.json()["track"]["title"])</code></pre></div>
        <div class="tab-panel" data-tab-panel="discord" hidden><pre><code>const res = await fetch(\`${escapeHtml(host.baseUrl)}/api/player?url=\${encodeURIComponent(trackUrl)}\`${escapeHtml(authHeaderJs)});
const { track, stream, lyrics } = await res.json();
// Use stream.url with @discordjs/voice + FFmpeg or embed lyrics?.plain</code></pre></div>
      </div>
    </section>

    <section id="errors" class="section-block">
      <h2 class="headline">Error Codes</h2>
      <div class="table-wrap">
        <table>
          <thead><tr><th>Status</th><th>Code</th><th>Meaning</th></tr></thead>
          <tbody>
            ${ERROR_ROWS.map(([status, code, meaning]) => `<tr><td class="mono tabular ${status >= 500 || status === 401 || status === 429 || status === 403 ? 'text-error' : 'text-warning'}">${status}</td><td class="mono">${code}</td><td class="muted">${escapeHtml(meaning)}</td></tr>`).join('')}
          </tbody>
        </table>
      </div>
    </section>
  </main>
</div>`

  const docsScript = `${THEME_TOGGLE_JS}
(function(){
  var main = document.querySelector('main[data-base]');
  var base = main.dataset.base;
  var keyInput = document.getElementById('api-key-input');
  var KEY_STORE = 'soundcrawl_api_key';

  try {
    var saved = localStorage.getItem(KEY_STORE);
    if (saved) keyInput.value = saved;
  } catch (e) {}

  function flash(btn, text) {
    var orig = btn.dataset.orig || (btn.dataset.orig = btn.textContent);
    btn.textContent = text;
    setTimeout(function(){ btn.textContent = orig; }, 1200);
  }
  function copyText(text, btn) {
    navigator.clipboard.writeText(text).then(function(){ flash(btn, 'Copied'); }, function(){ flash(btn, 'Failed'); });
  }
  function getKey() { return (keyInput.value || '').trim(); }
  function shorten(v) {
    if (Array.isArray(v)) {
      var head = v.slice(0, 6).map(shorten);
      return v.length > 6 ? head.concat(['... ' + (v.length - 6) + ' more']) : head;
    }
    if (v && typeof v === 'object') {
      var out = {};
      Object.keys(v).forEach(function(k){ out[k] = shorten(v[k]); });
      return out;
    }
    return v;
  }
  function buildPath(form) {
    var q = new URLSearchParams();
    new FormData(form).forEach(function(val, key){
      var s = String(val).trim();
      if (s) q.set(key, s);
    });
    var qs = q.toString();
    return form.dataset.path + (qs ? '?' + qs : '');
  }

  document.getElementById('mobile-sidebar-btn')?.addEventListener('click', function(){
    document.getElementById('docs-sidebar')?.classList.toggle('open');
  });
  document.getElementById('copy-base-btn')?.addEventListener('click', function(e){ copyText(base, e.currentTarget); });
  document.getElementById('toggle-key-btn')?.addEventListener('click', function(e){
    var show = keyInput.type === 'password';
    keyInput.type = show ? 'text' : 'password';
    e.currentTarget.textContent = show ? 'Hide' : 'Show';
  });
  document.getElementById('save-key-btn')?.addEventListener('click', function(e){
    try { localStorage.setItem(KEY_STORE, getKey()); } catch (err) {}
    flash(e.currentTarget, 'Saved');
  });
  document.getElementById('clear-key-btn')?.addEventListener('click', function(){
    keyInput.value = '';
    try { localStorage.removeItem(KEY_STORE); } catch (err) {}
  });

  document.getElementById('endpoint-filter')?.addEventListener('input', function(e){
    var needle = e.target.value.trim().toLowerCase();
    document.querySelectorAll('[data-nav-item]').forEach(function(a){
      var text = (a.dataset.find || a.textContent).toLowerCase();
      a.hidden = !text.includes(needle);
    });
    document.querySelectorAll('[data-nav-group]').forEach(function(g){
      g.hidden = !g.querySelector('[data-nav-item]:not([hidden])');
    });
    document.querySelectorAll('[data-ep-card]').forEach(function(c){
      c.hidden = !(c.dataset.find || '').includes(needle);
    });
    document.querySelectorAll('[data-ep-group]').forEach(function(g){
      g.hidden = !g.querySelector('[data-ep-card]:not([hidden])');
    });
  });

  document.addEventListener('click', function(e){
    var toggle = e.target.closest('[data-ep-toggle]');
    if (toggle) {
      var panel = document.getElementById(toggle.dataset.epToggle);
      if (panel) {
        var open = !panel.hidden;
        panel.hidden = open;
        toggle.setAttribute('aria-expanded', String(!open));
      }
      return;
    }
    var navLink = e.target.closest('#docs-sidebar a[href^="#ep-"]');
    if (navLink) {
      var card = document.querySelector(navLink.getAttribute('href'));
      var t = card && card.querySelector('[data-ep-toggle]');
      var p = t && document.getElementById(t.dataset.epToggle);
      if (p) { p.hidden = false; t.setAttribute('aria-expanded', 'true'); }
      return;
    }
    var copyUrlBtn = e.target.closest('[data-copy-url]');
    if (copyUrlBtn) {
      copyText(base + buildPath(copyUrlBtn.closest('form')), copyUrlBtn);
      return;
    }
    var copyCurlBtn = e.target.closest('[data-copy-curl]');
    if (copyCurlBtn) {
      var f = copyCurlBtn.closest('form');
      var key = getKey();
      var hdr = (key && f.dataset.exempt !== '1') ? ' -H "Authorization: Bearer ' + key + '"' : '';
      copyText('curl -s' + hdr + ' "' + base + buildPath(f) + '"', copyCurlBtn);
      return;
    }
    var tabBtn = e.target.closest('[data-tab]');
    if (tabBtn) {
      var target = tabBtn.dataset.tab;
      document.querySelectorAll('[data-tab]').forEach(function(b){ b.setAttribute('aria-selected', String(b === tabBtn)); });
      document.querySelectorAll('[data-tab-panel]').forEach(function(p){ p.hidden = p.dataset.tabPanel !== target; });
    }
  });

  document.getElementById('copy-snippet-btn')?.addEventListener('click', function(e){
    var activePanel = document.querySelector('[data-tab-panel]:not([hidden]) code');
    if (activePanel) copyText(activePanel.textContent, e.currentTarget);
  });

  document.addEventListener('submit', async function(e){
    var form = e.target.closest('[data-ep-form]');
    if (!form) return;
    e.preventDefault();
    var card = form.closest('[data-ep-card]');
    var pill = form.querySelector('[data-status-pill]');
    var wrap = card.querySelector('[data-out-wrap]');
    var out = card.querySelector('[data-out]');
    var submit = form.querySelector('button[type="submit"]');

    submit.disabled = true;
    pill.hidden = false;
    pill.className = 'badge badge-dim tabular';
    pill.textContent = 'Sending...';
    var headers = {};
    var key = getKey();
    if (key && form.dataset.exempt !== '1') headers['Authorization'] = 'Bearer ' + key;

    var t0 = performance.now();
    try {
      var res = await fetch(buildPath(form), { headers: headers });
      var ms = Math.round(performance.now() - t0);
      var rem = res.headers.get('x-ratelimit-remaining');
      var text = await res.text();
      try { text = JSON.stringify(shorten(JSON.parse(text)), null, 2); } catch (err) {}
      out.textContent = text;
      wrap.hidden = false;
      pill.className = 'badge tabular ' + (res.ok ? 'badge-success' : res.status === 429 || res.status === 401 ? 'badge-warning' : 'badge-error');
      pill.textContent = res.status + ' · ' + ms + ' ms' + (rem !== null ? ' · rem ' + rem : '');
    } catch (err) {
      pill.className = 'badge badge-error';
      pill.textContent = 'Network error';
    } finally {
      submit.disabled = false;
    }
  });
})();`

  return htmlShell(`${APP_NAME} — API Docs`, body, docsScript)
}
