// Exact visual tokens exported from the Stitch "SoundCrawl Infrastructure" design system
export const THEME_BOOT_SCRIPT = `(function(){try{var t=localStorage.getItem('soundcrawl-theme');if(t==='light'||t==='dark'){document.documentElement.dataset.theme=t;}else{document.documentElement.dataset.theme='dark';}}catch(e){document.documentElement.dataset.theme='dark';}})();`

export const SHARED_CSS = `
:root, :root[data-theme="dark"] {
  --bg: #0B0E11;
  --surface-low: #121519;
  --surface: #181B20;
  --surface-high: #21252B;
  --surface-highest: #2C3037;
  --text: #E1E2E7;
  --text-dim: #A9ABAF;
  --border: #2C3037;
  --border-strong: #404650;
  --primary: #FFB59C;
  --primary-solid: #FF5708;
  --on-primary: #5C1900;
  --on-primary-solid: #111315;
  --secondary: #44E2CD;
  --secondary-bg: #005047;
  --secondary-text: #62FAE3;
  --tertiary: #A1C9FF;
  --success: #34D399;
  --success-bg: #064E3B;
  --success-text: #A7F3D0;
  --warning: #FBBF24;
  --warning-bg: #78350F;
  --warning-text: #FDE68A;
  --error: #FFB4AB;
  --error-bg: #93000A;
  --error-text: #FFDAD6;
  --code-bg: #0E1115;
  color-scheme: dark;
}
:root[data-theme="light"] {
  --bg: #F8F9FE;
  --surface-low: #FFFFFF;
  --surface: #F2F3F8;
  --surface-high: #ECEEF2;
  --surface-highest: #E1E2E7;
  --text: #191C1F;
  --text-dim: #44474B;
  --border: #D8DADE;
  --border-strong: #B8BCC3;
  --primary: #A63500;
  --primary-solid: #D04400;
  --on-primary: #FFFFFF;
  --on-primary-solid: #FFFFFF;
  --secondary: #006B5F;
  --secondary-bg: #62FAE3;
  --secondary-text: #005047;
  --tertiary: #005EA3;
  --success: #047857;
  --success-bg: #D1FAE5;
  --success-text: #064E3B;
  --warning: #B45309;
  --warning-bg: #FEF3C7;
  --warning-text: #78350F;
  --error: #BA1A1A;
  --error-bg: #FFDAD6;
  --error-text: #93000A;
  --code-bg: #F2F3F8;
  color-scheme: light;
}
*, *::before, *::after { box-sizing: border-box; margin: 0; padding: 0; }
html { scroll-behavior: smooth; scroll-padding-top: 84px; }
body {
  background: var(--bg);
  color: var(--text);
  font-family: "Geist", system-ui, -apple-system, "Segoe UI", Roboto, sans-serif;
  font-size: 14px;
  line-height: 1.55;
  -webkit-font-smoothing: antialiased;
  min-height: 100vh;
}
a { color: inherit; text-decoration: none; }
button, input, select { font: inherit; color: inherit; }
button { cursor: pointer; background: none; border: none; }
code, pre, .mono {
  font-family: "Geist Mono", ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
}
.tabular { font-variant-numeric: tabular-nums; }
.display {
  font-family: "Space Grotesk", "Geist", system-ui, sans-serif;
  letter-spacing: -0.025em;
  line-height: 1.1;
}
.headline {
  font-family: "Space Grotesk", "Geist", system-ui, sans-serif;
  letter-spacing: -0.015em;
  line-height: 1.25;
}
[hidden] { display: none !important; }
:focus-visible { outline: 2px solid var(--primary); outline-offset: 2px; }

/* Shared Top Navigation */
.topbar {
  position: sticky;
  top: 0;
  z-index: 30;
  border-bottom: 1px solid var(--border);
  background: var(--bg);
}
.topbar-inner {
  max-width: 1280px;
  margin: 0 auto;
  height: 64px;
  padding: 0 24px;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
}
.topbar-left { display: flex; align-items: center; gap: 28px; min-width: 0; }
.brand { display: inline-flex; align-items: center; gap: 10px; font-weight: 600; font-size: 16px; }
.brand-icon {
  width: 28px;
  height: 28px;
  border-radius: 8px;
  background: var(--surface);
  border: 1px solid var(--border);
  display: inline-flex;
  align-items: center;
  justify-content: center;
  color: var(--primary-solid);
}
.brand-icon svg { width: 16px; height: 16px; }
.topnav { display: flex; align-items: center; gap: 4px; }
.topnav a {
  padding: 7px 12px;
  border-radius: 8px;
  font-size: 14px;
  font-weight: 500;
  color: var(--text-dim);
  transition: background 120ms ease-out, color 120ms ease-out;
}
.topnav a:hover { background: var(--surface); color: var(--text); }
.topnav a[aria-current="page"] { background: var(--surface-high); color: var(--text); }
.topbar-right { display: flex; align-items: center; gap: 8px; }

/* Badges & Pills */
.badge {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 3px 10px;
  border-radius: 9999px;
  font-family: "Geist Mono", ui-monospace, monospace;
  font-size: 12px;
  font-weight: 500;
  white-space: nowrap;
  letter-spacing: 0.01em;
}
.badge-dot { width: 7px; height: 7px; border-radius: 9999px; background: currentColor; }
.badge-success { background: var(--success-bg); color: var(--success-text); }
.badge-warning { background: var(--warning-bg); color: var(--warning-text); }
.badge-error { background: var(--error-bg); color: var(--error-text); }
.badge-secondary { background: var(--secondary-bg); color: var(--secondary-text); }
.badge-neutral { background: var(--surface-high); color: var(--text); border: 1px solid var(--border); }
.badge-dim { background: var(--surface-high); color: var(--text-dim); }
.dot-success { color: var(--success); }
.dot-warning { color: var(--warning); }
.dot-error { color: var(--error); }

/* Buttons */
.btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 8px;
  padding: 10px 18px;
  border-radius: 8px;
  font-size: 14px;
  font-weight: 500;
  transition: background 120ms ease-out, border-color 120ms ease-out, opacity 120ms ease-out;
  white-space: nowrap;
}
.btn svg { width: 16px; height: 16px; flex-shrink: 0; }
.btn-primary {
  background: var(--primary);
  color: var(--on-primary);
  font-weight: 600;
}
.btn-primary:hover { opacity: 0.9; }
.btn-secondary {
  background: var(--surface-high);
  color: var(--text);
  border: 1px solid var(--border);
}
.btn-secondary:hover { background: var(--surface-highest); border-color: var(--border-strong); }
.btn-ghost {
  background: var(--surface);
  color: var(--text);
  border: 1px solid var(--border);
  padding: 7px 12px;
  font-size: 13px;
}
.btn-ghost:hover { background: var(--surface-high); }
.btn-icon {
  width: 36px;
  height: 36px;
  padding: 0;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  background: var(--surface);
  color: var(--text-dim);
  border: 1px solid var(--border);
  border-radius: 8px;
  transition: background 120ms ease-out, color 120ms ease-out;
}
.btn-icon svg { width: 17px; height: 17px; }
.btn-icon:hover { background: var(--surface-high); color: var(--text); }
.btn-lg { padding: 12px 32px; font-size: 15px; }
.btn:disabled { opacity: 0.55; cursor: not-allowed; }

/* Cards */
.card {
  background: var(--surface-low);
  border: 1px solid var(--border);
  border-radius: 12px;
  padding: 24px;
}
.muted { color: var(--text-dim); }
.text-success { color: var(--success); }
.text-warning { color: var(--warning); }
.text-error { color: var(--error); }
.text-secondary { color: var(--secondary); }
.text-primary { color: var(--primary); }

/* Root Running Page (/) */
.running-shell {
  min-height: 100vh;
  display: flex;
  flex-direction: column;
  justify-content: space-between;
  padding: 24px 32px;
}
.running-header {
  width: 100%;
  max-width: 900px;
  margin: 0 auto;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
}
.running-hero {
  width: 100%;
  max-width: 680px;
  margin: 48px auto;
  display: flex;
  flex-direction: column;
  align-items: center;
  text-align: center;
  gap: 28px;
}
.running-title {
  font-size: clamp(32px, 5.2vw, 46px);
  font-weight: 700;
  color: var(--text);
}
.running-sub {
  font-size: 15px;
  line-height: 1.6;
  color: var(--text-dim);
  max-width: 52ch;
}
.running-ctas {
  display: flex;
  flex-wrap: wrap;
  justify-content: center;
  gap: 12px;
}
.running-meta {
  width: 100%;
  text-align: left;
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 20px;
}
.meta-cell { display: flex; flex-direction: column; gap: 6px; min-width: 0; }
.meta-cell.divider { padding-top: 16px; border-top: 1px solid var(--border); }
.meta-label { font-size: 12px; font-weight: 500; color: var(--text-dim); }
.meta-val { font-size: 13px; font-weight: 500; display: flex; flex-wrap: wrap; align-items: center; gap: 8px; word-break: break-all; }
.running-footer {
  width: 100%;
  max-width: 900px;
  margin: 0 auto;
  padding-top: 16px;
  border-top: 1px solid var(--border);
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  font-size: 12px;
  color: var(--text-dim);
}
.running-footer a:hover { color: var(--text); }

/* Container for /health and /docs */
.container {
  max-width: 1280px;
  width: 100%;
  margin: 0 auto;
  padding: 32px 24px 64px;
}

/* Health Page */
.health-stack { display: flex; flex-direction: column; gap: 24px; }
.health-banner {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 20px;
}
.health-banner-title { display: flex; flex-wrap: wrap; align-items: center; gap: 12px; }
.health-banner-title h1 { font-size: 26px; font-weight: 600; }
.health-stats-row { display: flex; flex-wrap: wrap; gap: 28px; }
.kpi-grid {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 16px;
}
.kpi-card { display: flex; flex-direction: column; justify-content: space-between; gap: 14px; }
.kpi-head { display: flex; align-items: center; justify-content: space-between; gap: 8px; }
.kpi-big { font-size: 24px; font-weight: 600; line-height: 1.2; }
.kpi-sub { font-size: 12px; color: var(--text-dim); margin-top: 4px; }
.diag-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 24px;
}
.card-head { display: flex; align-items: flex-start; justify-content: space-between; gap: 12px; margin-bottom: 18px; }
.card-head h2 { font-size: 19px; font-weight: 600; }
.card-head p { font-size: 13px; color: var(--text-dim); margin-top: 2px; }
.bars { display: flex; flex-direction: column; gap: 16px; }
.bar-row-top { display: flex; justify-content: space-between; font-size: 12px; margin-bottom: 6px; }
.bar-track {
  width: 100%;
  height: 8px;
  border-radius: 9999px;
  background: var(--surface-highest);
  overflow: hidden;
}
.bar-fill { height: 100%; border-radius: 9999px; transition: width 220ms ease-out; }
.kv-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 18px;
  padding-top: 16px;
  border-top: 1px solid var(--border);
}
.kv-list { display: flex; flex-direction: column; }
.kv-item {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 10px 0;
  border-top: 1px solid var(--border);
  font-size: 13px;
}
.kv-item:first-child { border-top: none; padding-top: 0; }

/* Tables */
.table-wrap {
  width: 100%;
  overflow-x: auto;
  border: 1px solid var(--border);
  border-radius: 10px;
  background: var(--bg);
}
table { width: 100%; border-collapse: collapse; text-align: left; }
thead tr { background: var(--surface); border-bottom: 1px solid var(--border); }
th { padding: 10px 14px; font-size: 12px; font-weight: 500; color: var(--text-dim); white-space: nowrap; }
td { padding: 11px 14px; font-size: 13px; border-top: 1px solid var(--border); vertical-align: top; }
tbody tr:first-child td { border-top: none; }

/* Docs Layout */
.docs-layout {
  max-width: 1280px;
  width: 100%;
  margin: 0 auto;
  padding: 32px 24px 80px;
  display: flex;
  align-items: flex-start;
  gap: 32px;
}
.docs-sidebar {
  width: 256px;
  flex-shrink: 0;
  position: sticky;
  top: 84px;
  max-height: calc(100vh - 108px);
  overflow-y: auto;
  padding: 16px;
  display: flex;
  flex-direction: column;
  gap: 16px;
}
.search-box { position: relative; }
.search-box svg {
  position: absolute;
  left: 10px;
  top: 50%;
  transform: translateY(-50%);
  width: 14px;
  height: 14px;
  color: var(--text-dim);
  pointer-events: none;
}
.input {
  width: 100%;
  padding: 8px 12px;
  border-radius: 8px;
  background: var(--bg);
  border: 1px solid var(--border);
  color: var(--text);
  font-size: 13px;
}
.input::placeholder { color: var(--text-dim); }
.search-box .input { padding-left: 32px; }
.nav-group { display: flex; flex-direction: column; gap: 2px; }
.nav-group-title {
  font-size: 11px;
  font-weight: 600;
  text-transform: uppercase;
  letter-spacing: 0.04em;
  color: var(--text-dim);
  padding: 4px 8px;
}
.nav-link {
  display: block;
  padding: 4px 8px;
  border-radius: 6px;
  font-size: 12.5px;
  color: var(--text-dim);
  transition: background 120ms ease-out, color 120ms ease-out;
}
.nav-link:hover { background: var(--surface); color: var(--text); }
.nav-link.active { background: var(--surface); color: var(--primary); }

.docs-main { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 40px; }
.docs-hero { display: flex; flex-direction: column; gap: 16px; }
.docs-hero h1 { font-size: clamp(28px, 4vw, 40px); font-weight: 700; }
.docs-hero p { font-size: 15px; color: var(--text-dim); max-width: 62ch; }
.base-bar {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 14px 18px;
}
.base-bar-left { display: flex; flex-wrap: wrap; align-items: center; gap: 10px; min-width: 0; }
.base-bar-right { display: flex; align-items: center; gap: 8px; }

.section-block { display: flex; flex-direction: column; gap: 14px; }
.section-block h2 { font-size: 20px; font-weight: 600; }
.auth-grid {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 10px;
}
.auth-opt {
  background: var(--bg);
  border: 1px solid var(--border);
  border-radius: 8px;
  padding: 12px;
  display: flex;
  flex-direction: column;
  gap: 4px;
}
.auth-opt code { font-size: 12px; word-break: break-all; }
.auth-key-row { display: flex; flex-wrap: wrap; gap: 8px; align-items: center; }
.auth-key-row .input { flex: 1; min-width: 220px; font-family: "Geist Mono", ui-monospace, monospace; font-size: 12.5px; }

/* Endpoint cards */
.ep-group-heading {
  font-size: 13px;
  font-weight: 600;
  color: var(--text-dim);
  text-transform: uppercase;
  letter-spacing: 0.04em;
  margin-top: 8px;
}
.ep-card {
  background: var(--surface-low);
  border: 1px solid var(--border);
  border-radius: 12px;
  overflow: hidden;
}
.ep-summary {
  width: 100%;
  padding: 16px 20px;
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  text-align: left;
  transition: background 120ms ease-out;
}
.ep-summary:hover { background: var(--surface); }
.ep-summary-left { display: flex; flex-wrap: wrap; align-items: center; gap: 10px; min-width: 0; }
.ep-summary-right { display: flex; align-items: center; gap: 6px; }
.ep-path { font-size: 13.5px; font-weight: 500; }
.ep-desc { font-size: 13px; color: var(--text-dim); }
.ep-body {
  padding: 18px 20px;
  border-top: 1px solid var(--border);
  display: flex;
  flex-direction: column;
  gap: 16px;
}
.ep-meta { font-size: 12.5px; color: var(--text-dim); line-height: 1.6; }
.ep-meta code { color: var(--text); font-size: 12px; }
.params-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 12px;
}
.param-field { display: flex; flex-direction: column; gap: 5px; }
.param-label { display: flex; align-items: center; gap: 6px; font-size: 12px; }
.param-req {
  font-size: 10.5px;
  padding: 1px 6px;
  border-radius: 4px;
  background: var(--error-bg);
  color: var(--error-text);
  font-family: "Geist Mono", ui-monospace, monospace;
}
.param-hint { color: var(--text-dim); font-size: 11.5px; }
.ep-actions {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
}
.ep-btns { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; }
.ep-out-wrap {
  background: var(--code-bg);
  border: 1px solid var(--border);
  border-radius: 8px;
  padding: 14px;
  max-height: 360px;
  overflow: auto;
}
.ep-out-wrap pre { font-size: 12px; line-height: 1.55; white-space: pre; }

/* Code tabs */
.tabs-card {
  background: var(--surface-low);
  border: 1px solid var(--border);
  border-radius: 12px;
  overflow: hidden;
}
.tabs-bar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  padding: 0 12px;
  background: var(--surface);
  border-bottom: 1px solid var(--border);
  overflow-x: auto;
}
.tabs-list { display: flex; gap: 4px; }
.tab-btn {
  padding: 11px 14px;
  font-family: "Geist Mono", ui-monospace, monospace;
  font-size: 12.5px;
  color: var(--text-dim);
  border-bottom: 2px solid transparent;
  transition: color 120ms ease-out, border-color 120ms ease-out;
}
.tab-btn:hover { color: var(--text); }
.tab-btn[aria-selected="true"] { color: var(--text); border-bottom-color: var(--primary); }
.tab-panel { padding: 16px 18px; background: var(--code-bg); overflow-x: auto; }
.tab-panel pre { font-size: 12.5px; line-height: 1.6; }

/* Mobile menu button */
.mobile-only { display: none; }

@media (max-width: 1024px) {
  .kpi-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); }
  .diag-grid { grid-template-columns: 1fr; }
  .docs-layout { flex-direction: column; }
  .docs-sidebar {
    position: static;
    width: 100%;
    max-height: none;
    display: none;
  }
  .docs-sidebar.open { display: flex; }
  .mobile-only { display: inline-flex; }
}
@media (max-width: 680px) {
  .running-shell { padding: 20px 16px; }
  .running-meta, .kpi-grid, .auth-grid, .params-grid, .kv-grid { grid-template-columns: 1fr; }
  .topnav { display: none; }
  .topbar-inner { padding: 0 16px; }
  .container, .docs-layout { padding: 20px 16px 56px; }
}
`
