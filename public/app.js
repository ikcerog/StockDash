const fmtMoney = (n) =>
  n === null || n === undefined || Number.isNaN(n)
    ? "—"
    : n.toLocaleString(undefined, { style: "currency", currency: "USD" });

const fmtPercent = (n) => (n === null || n === undefined ? "—" : `${n >= 0 ? "+" : ""}${n.toFixed(2)}%`);

const fmtAxisDate = (value) =>
  new Date(value).toLocaleDateString(undefined, { month: "short", day: "numeric" });

const uniqueTicks = (values) => [...new Set(values.map((v) => v.toFixed(6)))].map(parseFloat);

// Catmull-Rom-to-Bezier spline through every point (tension 1/6, the
// standard uniform factor) so chart lines read as smooth curves instead of
// straight day-to-day segments, without pulling in a charting library.
function smoothPath(points) {
  if (points.length < 2) return "";
  if (points.length === 2) {
    return `M${points[0].x.toFixed(2)},${points[0].y.toFixed(2)} L${points[1].x.toFixed(2)},${points[1].y.toFixed(2)}`;
  }
  let d = `M${points[0].x.toFixed(2)},${points[0].y.toFixed(2)}`;
  for (let i = 0; i < points.length - 1; i++) {
    const p0 = points[i === 0 ? 0 : i - 1];
    const p1 = points[i];
    const p2 = points[i + 1];
    const p3 = points[i + 2] || p2;
    const cp1x = p1.x + (p2.x - p0.x) / 6;
    const cp1y = p1.y + (p2.y - p0.y) / 6;
    const cp2x = p2.x - (p3.x - p1.x) / 6;
    const cp2y = p2.y - (p3.y - p1.y) / 6;
    d += ` C${cp1x.toFixed(2)},${cp1y.toFixed(2)} ${cp2x.toFixed(2)},${cp2y.toFixed(2)} ${p2.x.toFixed(2)},${p2.y.toFixed(2)}`;
  }
  return d;
}

const APP_VERSION = "1.18.0";
// Kept in sync with DEFAULT_PERCENT_THRESHOLDS + DEFAULT_ALERT_SYMBOLS in
// src/lib/alerts.ts (also exposed at GET /api/alerts/defaults, which we
// fetch below to overwrite these if the server changes them). Rendering
// the waiting list wants the values available synchronously on first
// paint, so we seed with the current values here.
let DEFAULT_PERCENT_THRESHOLDS = [6.5, 10];
let DEFAULT_ALERT_SYMBOLS = new Set(["RKT"]);
const CHANGELOG = [
  {
    version: "1.18.0",
    date: "2026-12-03",
    notes: [
      "Add-stock dialog now hints at Yahoo's ^ prefix for indexes (e.g. ^VIX, ^GSPC, ^DJI, ^IXIC) — these were always supported end-to-end, just undiscoverable from the UI.",
    ],
  },
  {
    version: "1.17.0",
    date: "2026-09-10",
    notes: [
      'New "Standing alerts" panel between One-time alerts and Notifications — an at-a-glance per-symbol summary of every threshold currently configured to email you (price high/low, ±% list, automatic defaults, pending one-times), independent of whether one has already fired today. Answers "am I signed up for X%?" without waiting for the next trading day.',
      'Notifications panel now has a "Hide sent" toggle in its header to collapse the sent history and just show what\'s still waiting. Preference persists per browser.',
    ],
  },
  {
    version: "1.16.1",
    date: "2026-07-14",
    notes: [
      "Scoped the new automatic ±6.5% / ±10% day-move alerts to RKT only (not every tracked stock, which was a scope error in 1.16.0). Custom % thresholds you set on any row are unchanged and still fire as before.",
    ],
  },
  {
    version: "1.16.0",
    date: "2026-07-14",
    notes: [
      "New automatic ±6.5% and ±10% day-move alerts on RKT for every user tracking it — no configuration needed, no login required to receive them. Custom % thresholds set on a row are added on top.",
      'New "One-time alerts" panel below the watchlist: set a target price + direction (above/below) and get a single email when it crosses, without it re-arming at the next trading day like the resettable thresholds do.',
    ],
  },
  {
    version: "1.15.0",
    date: "2026-07-10",
    notes: [
      'Typography refresh: Castoro Titling now sets the site header and panel section titles as a serif accent, with Arial handling the rest of the UI for a clean juxtaposition.',
    ],
  },
  {
    version: "1.14.0",
    date: "2026-07-10",
    notes: [
      'Recent alerts panel renamed to "Notifications" and now also lists alerts you\'ve configured that haven\'t triggered yet (tagged "Waiting"), alongside already-sent ones (tagged "Sent"), with a count badge in the header.',
    ],
  },
  {
    version: "1.13.0",
    date: "2026-07-10",
    notes: [
      "Fixed the topics ticker (and mortgage news card) defaulting to a single outlet whenever Google News failed to load — sources are now fetched concurrently and interleaved so no one outlet dominates. Also added HousingWire as a third topics source.",
    ],
  },
  {
    version: "1.12.0",
    date: "2026-07-10",
    notes: [
      "Polymarket ticker now favors housing/real estate/mortgage/Fed/economy markets (rate decisions, inflation, jobs reports, recession, etc.) instead of just top volume across all categories, backfilling with general top-volume markets if too few on-topic ones are trending.",
    ],
  },
  {
    version: "1.11.0",
    date: "2026-07-10",
    notes: [
      "News ticker: outlet name now always shows (was missing for non-Google fallback sources), card height is now fixed so rotating headlines doesn't resize the layout, and added manual prev/next controls.",
      "New: two continuously-scrolling ticker rows below the summary cards — trending housing/fintech/AI/Detroit headlines, and trending Polymarket prediction markets. Each can be paused or hidden independently.",
    ],
  },
  {
    version: "1.10.5",
    date: "2026-07-10",
    notes: [
      "Patch notes and FAQ modals now close via an X in the top-right corner instead of a button below the content.",
      "News ticker headlines are now capped at 7 days old across all sources (previously only Google News was date-limited).",
    ],
  },
  {
    version: "1.10.4",
    date: "2026-07-10",
    notes: [
      "News ticker is now more resilient to Google News rate-limiting: falls back to HousingWire/CNBC if Google's feed is unavailable, and to the last successful fetch (marked \"cached\") if every live source fails.",
    ],
  },
  {
    version: "1.10.3",
    date: "2026-07-10",
    notes: [
      "Deploy pipeline check #2: production branch is now set to main in Workers Builds. If you see this version number, pushes to main are deploying and promoting to production correctly again.",
    ],
  },
  {
    version: "1.10.1",
    date: "2026-07-10",
    notes: [
      "News ticker now shows the full headline (wrapped, not truncated) plus outlet and timestamp, instead of a single ellipsized line.",
    ],
  },
  {
    version: "1.10.0",
    date: "2026-07-10",
    notes: [
      "Chart now has a Price / % change toggle, available for any number of symbols (previously price-only for one symbol, % change-only for multiple).",
      "Chart lines are now smoothed (Catmull-Rom spline) instead of straight day-to-day segments.",
      "Added a fuller grid backdrop: a shaded plot background plus vertical gridlines at each date tick, alongside the existing horizontal gridlines.",
    ],
  },
  {
    version: "1.9.1",
    date: "2026-07-10",
    notes: [
      "Fixed the news ticker sometimes not appearing on first load (auto-retries once, and a manual Retry link on failure).",
    ],
  },
  {
    version: "1.9.0",
    date: "2026-07-10",
    notes: [
      "Replaced the Portfolio value summary card with RKT's live price and day change.",
      "Replaced the Day change summary card with a rotating ticker of recent mortgage-industry headlines.",
    ],
  },
  {
    version: "1.8.0",
    date: "2026-07-09",
    notes: [
      "% day-change alerts now accept a comma-separated list of thresholds (e.g. 1, 3, 5, 10), each firing its own email when crossed.",
      "Chart now shows axis labels/gridlines and a hover dot with a guide line on the hovered point.",
    ],
  },
  {
    version: "1.6.0",
    date: "2026-07-09",
    notes: [
      "Fixed the theme toggle's sun/moon icons not showing.",
      "Added a Compact view (fewer columns, tighter rows; symbol names move to a hover tooltip).",
      "New favicon.",
      "Added a (?) button with a What is this? / FAQ modal.",
    ],
  },
  {
    version: "1.5.0",
    date: "2026-07-09",
    notes: [
      "Email alerts now go through Brevo (free tier) with a verified sender, so any signed-in user can receive them — not just the account owner.",
      "Falls back to the previous Resend setup automatically if Brevo isn't configured.",
    ],
  },
  {
    version: "1.4.1",
    date: "2026-07-09",
    notes: [
      "Fixed the Columns dropdown staying open / not hiding.",
      "Chart pane now supports overlaying multiple symbols, normalized as % change so different price levels compare cleanly.",
    ],
  },
  {
    version: "1.4.0",
    date: "2026-07-09",
    notes: [
      "Show/hide watchlist columns, remembered per browser.",
      "Manual light/dark theme toggle.",
      "Optional price chart pane alongside the watchlist.",
      "Version chip with these patch notes.",
    ],
  },
  {
    version: "1.3.0",
    date: "2026-07-08",
    notes: [
      "Sign in with Cloudflare Access; each user gets their own watchlist and alerts.",
      "New users are seeded with a baseline set of tracked stocks.",
    ],
  },
  {
    version: "1.2.0",
    date: "2026-07-08",
    notes: ["Resend email alerts, plus a Send test email button."],
  },
  {
    version: "1.1.0",
    date: "2026-07-08",
    notes: ["Added a Rates panel: 10Y Treasury and 15Y/30Y mortgage rates from FRED."],
  },
  {
    version: "1.0.0",
    date: "2026-07-08",
    notes: ["Initial watchlist tracker with price alerts."],
  },
];

const LS_KEYS = {
  theme: "stockdash:theme",
  columns: "stockdash:columns",
  compactView: "stockdash:compactView",
  chartVisible: "stockdash:chartVisible",
  chartSymbols: "stockdash:chartSymbols",
  chartRange: "stockdash:chartRange",
  chartMode: "stockdash:chartMode",
};

const CHART_COLORS = ["#2563eb", "#f59e0b", "#10b981", "#ef4444", "#8b5cf6", "#0ea5e9", "#ec4899", "#84cc16"];

function lsGet(key) {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

function lsSet(key, value) {
  try {
    localStorage.setItem(key, value);
  } catch {
    // localStorage unavailable (private mode, quota) — prefs just won't persist
  }
}

function readJSON(key, fallback) {
  const raw = lsGet(key);
  if (raw === null) return fallback;
  try {
    return JSON.parse(raw);
  } catch {
    return fallback;
  }
}

const COLUMNS = [
  { key: "price", label: "Price" },
  { key: "change", label: "Day change" },
  { key: "shares", label: "Shares" },
  { key: "value", label: "Value" },
  { key: "high", label: "High alert" },
  { key: "low", label: "Low alert" },
  { key: "pct", label: "% change alert" },
];

const columnPrefs = {
  ...Object.fromEntries(COLUMNS.map((c) => [c.key, true])),
  ...readJSON(LS_KEYS.columns, {}),
};

// Compact view shows only these columns, overriding individual prefs, so
// everything fits without horizontal scrolling on most screens.
const COMPACT_COLUMNS = new Set(["price", "change", "value"]);
let compactView = lsGet(LS_KEYS.compactView) === "true";

function escapeAttr(str) {
  return String(str)
    .replace(/&/g, "&amp;")
    .replace(/"/g, "&quot;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
}

let chartVisible = lsGet(LS_KEYS.chartVisible) === "true";
let chartSymbols = readJSON(LS_KEYS.chartSymbols, null);
if (chartSymbols === null) {
  // Migrate from the old single-symbol preference.
  const legacy = lsGet("stockdash:chartSymbol");
  chartSymbols = legacy ? [legacy] : [];
}
let chartRange = lsGet(LS_KEYS.chartRange) || "6mo";
let chartMode = lsGet(LS_KEYS.chartMode) === "percent" ? "percent" : "price";
let chartSeries = [];

function colorForSymbol(symbol) {
  const idx = chartSymbols.indexOf(symbol);
  return CHART_COLORS[(idx < 0 ? 0 : idx) % CHART_COLORS.length];
}

const dialog = document.getElementById("stock-dialog");
const form = document.getElementById("stock-form");
const dialogTitle = document.getElementById("dialog-title");

let rows = [];

async function api(path, options) {
  const res = await fetch(path, {
    headers: { "Content-Type": "application/json" },
    ...options,
  });
  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    throw new Error(body.error || `Request failed: ${res.status}`);
  }
  return res.status === 204 ? null : res.json();
}

function thresholdCell(value, suffix = "") {
  if (value === null || value === undefined) return `<span class="threshold-unset">—</span>`;
  return `<span class="threshold-set">${value}${suffix}</span>`;
}

// percent_change_threshold is a comma-separated list, e.g. "1,3,5,10".
function percentThresholdCell(value) {
  if (value === null || value === undefined || value === "") return `<span class="threshold-unset">—</span>`;
  const parts = String(value)
    .split(",")
    .map((s) => `${s.trim()}%`)
    .join(", ");
  return `<span class="threshold-set">${parts}</span>`;
}

// Card DOM is built once and updated in place on refresh, so the
// independently-driven news ticker (see below) never gets clobbered by a
// summary re-render.
function renderSummary() {
  const container = document.getElementById("summary-cards");
  if (!container.dataset.built) {
    container.innerHTML = `
      <div class="stat-card">
        <div class="label">Tracked stocks</div>
        <div class="value" id="stat-tracked">—</div>
      </div>
      <div class="stat-card">
        <div class="label">RKT price</div>
        <div class="value" id="stat-rkt">—</div>
      </div>
      <div class="stat-card news-card">
        <div class="news-card-header">
          <div class="label">Mortgage news</div>
          <div class="news-nav">
            <button type="button" class="btn btn-ghost icon-btn news-nav-btn" id="news-prev-btn" aria-label="Previous headline">‹</button>
            <button type="button" class="btn btn-ghost icon-btn news-nav-btn" id="news-next-btn" aria-label="Next headline">›</button>
          </div>
        </div>
        <div class="news-ticker" id="news-ticker"><span class="muted">Loading…</span></div>
      </div>
    `;
    container.dataset.built = "true";
    document.getElementById("news-prev-btn").addEventListener("click", () => navigateNews(-1));
    document.getElementById("news-next-btn").addEventListener("click", () => navigateNews(1));
    // loadNews() may have already resolved (and no-opped, since this
    // skeleton didn't exist yet) before this ran; if so, show its result
    // now instead of waiting on the next rotation tick or 15-min refresh.
    // If it hasn't resolved yet, leave the "Loading…" placeholder alone —
    // loadNews() will render into #news-ticker itself once it settles.
    if (newsItems.length > 0) renderNewsTicker();
  }

  document.getElementById("stat-tracked").textContent = rows.length;

  const rkt = rows.find((r) => r.symbol === "RKT");
  const rktQuote = rkt?.quote;
  const rktEl = document.getElementById("stat-rkt");
  rktEl.textContent = rktQuote ? `${fmtMoney(rktQuote.price)} (${fmtPercent(rktQuote.changePercent)})` : "—";
  rktEl.className = `value${rktQuote ? (rktQuote.changePercent >= 0 ? " up" : " down") : ""}`;
}

// --- Mortgage news ticker ---

let newsItems = [];
let newsIndex = 0;
let newsStale = false;

async function loadNews(isRetry = false) {
  try {
    const data = await api("/api/news");
    newsItems = data.items ?? [];
    newsStale = Boolean(data.stale);
    newsIndex = 0;
    renderNewsTicker();
  } catch (err) {
    if (!isRetry) {
      // A page-load-time fetch can lose a race with Access session setup;
      // one delayed retry covers that without waiting on the 15-min refresh.
      setTimeout(() => loadNews(true), 3000);
      return;
    }
    newsItems = [];
    renderNewsTicker(err.message);
  }
}

// Google News RSS doesn't include a byline/reporter field (Google
// aggregates from many publishers and rarely surfaces author data in the
// feed extract), so only outlet and timestamp are shown alongside the
// headline.
function fmtNewsTime(pubDate) {
  if (!pubDate) return null;
  const d = new Date(pubDate);
  if (Number.isNaN(d.getTime())) return null;
  return d.toLocaleString(undefined, { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });
}

function renderNewsTicker(errorMessage) {
  const el = document.getElementById("news-ticker");
  if (!el) return; // summary cards not built yet
  if (newsItems.length === 0) {
    el.innerHTML = errorMessage
      ? `<span class="muted">News unavailable. <a href="#" id="news-retry-link">Retry</a></span>`
      : `<span class="muted">No news available.</span>`;
    document.getElementById("news-retry-link")?.addEventListener("click", (e) => {
      e.preventDefault();
      loadNews();
    });
    return;
  }
  const item = newsItems[newsIndex % newsItems.length];
  const time = fmtNewsTime(item.pubDate);
  el.innerHTML = `
    <a class="news-headline" href="${escapeAttr(item.link)}" target="_blank" rel="noopener noreferrer">${escapeAttr(item.title)}</a>
    <div class="news-meta">
      ${item.source ? `<span class="news-outlet">${escapeAttr(item.source)}</span>` : ""}
      ${item.source && time ? `<span class="news-sep">·</span>` : ""}
      ${time ? `<time class="news-time">${time}</time>` : ""}
      ${newsStale ? `<span class="news-sep">·</span><span class="news-stale" title="Live feed unavailable; showing the last successful fetch">cached</span>` : ""}
    </div>
  `;
}

let newsRotateTimer = null;

function scheduleNewsRotate() {
  if (newsRotateTimer) clearInterval(newsRotateTimer);
  newsRotateTimer = setInterval(() => {
    if (newsItems.length === 0) return;
    newsIndex = (newsIndex + 1) % newsItems.length;
    renderNewsTicker();
  }, 9000);
}
scheduleNewsRotate();

// Manual prev/next also resets the auto-rotate timer, so clicking doesn't
// immediately get followed by an auto-advance a moment later.
function navigateNews(direction) {
  if (newsItems.length === 0) return;
  newsIndex = (newsIndex + direction + newsItems.length) % newsItems.length;
  renderNewsTicker();
  scheduleNewsRotate();
}

// --- Horizontal trending tickers ---
// Continuous CSS marquee scroll, no next/prev (per the mortgage news card
// above, which does have manual nav). Each can be paused or hidden
// independently, with the choice remembered per browser.

const HTICKERS = [
  { key: "topics", endpoint: "/api/trending/topics" },
  { key: "markets", endpoint: "/api/trending/markets" },
];

const htickerPrefKey = (key, prop) => `stockdash:hticker:${key}:${prop}`;

function updateHtickerButtons(el) {
  const paused = el.classList.contains("paused");
  const hidden = el.classList.contains("hidden");
  const pauseBtn = el.querySelector(".hticker-pause-btn");
  const hideBtn = el.querySelector(".hticker-hide-btn");
  pauseBtn.textContent = paused ? "▶" : "⏸";
  pauseBtn.setAttribute("aria-label", paused ? "Resume" : "Pause");
  hideBtn.textContent = hidden ? "👁" : "✕";
  hideBtn.setAttribute("aria-label", hidden ? "Show" : "Hide");
}

function renderHtickerItems(key, items) {
  const track = document.getElementById(`hticker-${key}-track`);
  if (!track) return;
  if (items.length === 0) {
    track.innerHTML = `<span class="hticker-item muted">Nothing trending right now.</span>`;
    return;
  }
  const html = items
    .map(
      (item) => `
        <a class="hticker-item" href="${escapeAttr(item.link)}" target="_blank" rel="noopener noreferrer">${escapeAttr(item.title)}${
          item.source ? `<span class="hticker-item-source"> · ${escapeAttr(item.source)}</span>` : ""
        }</a>
      `,
    )
    .join("");
  // Duplicated so the marquee animation (translateX -50%, in CSS) loops
  // back into identical content instead of a visible jump.
  track.innerHTML = html + html;
}

async function loadHticker(key, endpoint) {
  try {
    const data = await api(endpoint);
    renderHtickerItems(key, data.items ?? []);
  } catch {
    renderHtickerItems(key, []);
  }
}

function initHticker(key, endpoint) {
  const el = document.getElementById(`hticker-${key}`);
  if (!el) return;

  el.classList.toggle("hidden", lsGet(htickerPrefKey(key, "hidden")) === "true");
  el.classList.toggle("paused", lsGet(htickerPrefKey(key, "paused")) === "true");
  updateHtickerButtons(el);

  el.querySelector(".hticker-pause-btn").addEventListener("click", () => {
    el.classList.toggle("paused");
    lsSet(htickerPrefKey(key, "paused"), String(el.classList.contains("paused")));
    updateHtickerButtons(el);
  });
  el.querySelector(".hticker-hide-btn").addEventListener("click", () => {
    el.classList.toggle("hidden");
    lsSet(htickerPrefKey(key, "hidden"), String(el.classList.contains("hidden")));
    updateHtickerButtons(el);
  });

  loadHticker(key, endpoint);
}

HTICKERS.forEach(({ key, endpoint }) => initHticker(key, endpoint));
setInterval(() => HTICKERS.forEach(({ key, endpoint }) => loadHticker(key, endpoint)), 15 * 60_000);

function renderTable() {
  const body = document.getElementById("watchlist-body");
  if (rows.length === 0) {
    body.innerHTML = `<tr><td colspan="9" class="muted">No stocks tracked yet. Click "Add stock" to get started.</td></tr>`;
    return;
  }

  body.innerHTML = rows
    .map((r) => {
      const q = r.quote;
      const changeClass = q && q.changePercent >= 0 ? "up" : "down";
      const titleAttr = r.label ? ` title="${escapeAttr(r.label)}"` : "";
      return `
        <tr data-id="${r.id}">
          <td class="symbol-cell"${titleAttr}>${r.symbol}${!compactView && r.label ? `<span class="name">${r.label}</span>` : ""}</td>
          <td data-col="price">${q ? fmtMoney(q.price) : "—"}</td>
          <td data-col="change" class="${q ? changeClass : ""}">${q ? fmtPercent(q.changePercent) : "—"}</td>
          <td data-col="shares">${r.shares ?? "—"}</td>
          <td data-col="value">${fmtMoney(r.market_value)}</td>
          <td data-col="high">${thresholdCell(r.price_high, " " + (q?.currency ?? "USD"))}</td>
          <td data-col="low">${thresholdCell(r.price_low, " " + (q?.currency ?? "USD"))}</td>
          <td data-col="pct">${percentThresholdCell(r.percent_change_threshold)}</td>
          <td class="row-actions">
            <button class="btn btn-ghost edit-btn">Edit</button>
            <button class="btn btn-ghost btn-danger delete-btn">Delete</button>
          </td>
        </tr>
      `;
    })
    .join("");

  body.querySelectorAll(".edit-btn").forEach((btn) => {
    btn.addEventListener("click", (e) => {
      const id = Number(e.target.closest("tr").dataset.id);
      openDialog(rows.find((r) => r.id === id));
    });
  });

  body.querySelectorAll(".delete-btn").forEach((btn) => {
    btn.addEventListener("click", async (e) => {
      const id = Number(e.target.closest("tr").dataset.id);
      const row = rows.find((r) => r.id === id);
      if (!confirm(`Remove ${row.symbol} from your watchlist?`)) return;
      await api(`/api/watchlist/${id}`, { method: "DELETE" });
      await loadWatchlist();
    });
  });

  body.querySelectorAll(".symbol-cell").forEach((cell) => {
    cell.addEventListener("click", () => {
      if (!chartVisible) return;
      const id = Number(cell.closest("tr").dataset.id);
      const row = rows.find((r) => r.id === id);
      if (!row) return;
      toggleChartSymbol(row.symbol);
    });
  });

  applyColumnVisibility();
}

function applyColumnVisibility() {
  COLUMNS.forEach(({ key }) => {
    const visible = compactView ? COMPACT_COLUMNS.has(key) : columnPrefs[key] !== false;
    document.querySelectorAll(`#watchlist-table [data-col="${key}"]`).forEach((el) => {
      el.style.display = visible ? "" : "none";
    });
  });
}

function applyCompactView() {
  document.getElementById("watchlist-table").classList.toggle("compact-view", compactView);
  document.getElementById("compact-toggle-btn").textContent = compactView ? "Full view" : "Compact view";
  document.getElementById("columns-btn").disabled = compactView;
  if (compactView) document.getElementById("columns-menu").hidden = true;
  applyColumnVisibility();
}

document.getElementById("compact-toggle-btn").addEventListener("click", () => {
  compactView = !compactView;
  lsSet(LS_KEYS.compactView, String(compactView));
  applyCompactView();
  renderTable();
});

function renderColumnsMenu() {
  const menu = document.getElementById("columns-menu");
  menu.innerHTML = COLUMNS.map(
    ({ key, label }) => `
      <label>
        <input type="checkbox" data-col-key="${key}" ${columnPrefs[key] !== false ? "checked" : ""} />
        ${label}
      </label>
    `,
  ).join("");
  menu.querySelectorAll("input[type=checkbox]").forEach((input) => {
    input.addEventListener("change", () => {
      columnPrefs[input.dataset.colKey] = input.checked;
      lsSet(LS_KEYS.columns, JSON.stringify(columnPrefs));
      applyColumnVisibility();
    });
  });
}

// Builds the "waiting" notifications list: one entry per configured
// threshold (price_high/price_low/each percent_change value) that hasn't
// fired yet, or fired previously but has since reset (alert_state.active
// is only 1 while a fired alert's condition still holds). Includes the
// DEFAULT_PERCENT_THRESHOLDS every watchlist entry is implicitly evaluated
// against on the server, tagged so the UI can visually distinguish
// automatic defaults from thresholds the user set.
function computeWaitingAlerts(watchlistRows, states) {
  const stateByKey = new Map(states.map((s) => [`${s.watchlist_id}:${s.alert_type}:${s.threshold_key}`, s]));
  const isWaiting = (watchlistId, alertType, thresholdKey) =>
    stateByKey.get(`${watchlistId}:${alertType}:${thresholdKey}`)?.active !== 1;

  const waiting = [];
  for (const row of watchlistRows) {
    if (row.price_high !== null && isWaiting(row.id, "price_high", "")) {
      waiting.push({ symbol: row.symbol, label: `alert when price rises to $${Number(row.price_high).toFixed(2)}` });
    }
    if (row.price_low !== null && isWaiting(row.id, "price_low", "")) {
      waiting.push({ symbol: row.symbol, label: `alert when price falls to $${Number(row.price_low).toFixed(2)}` });
    }
    const userThresholds = row.percent_change_threshold
      ? row.percent_change_threshold.split(",").map((s) => Number(s.trim())).filter(Number.isFinite)
      : [];
    // Merge user thresholds + defaults so both show as waiting entries.
    // Dedupe: if a user configured e.g. 6.5, it's their entry, not a default.
    const userSet = new Set(userThresholds);
    for (const n of userThresholds) {
      if (isWaiting(row.id, "percent_change", String(n))) {
        waiting.push({ symbol: row.symbol, label: `alert on day move past ±${n}%` });
      }
    }
    if (DEFAULT_ALERT_SYMBOLS.has(row.symbol)) {
      for (const n of DEFAULT_PERCENT_THRESHOLDS) {
        if (userSet.has(n)) continue;
        if (isWaiting(row.id, "percent_change", String(n))) {
          waiting.push({
            symbol: row.symbol,
            label: `default alert on day move past ±${n}%`,
            isDefault: true,
          });
        }
      }
    }
  }
  waiting.sort((a, b) => a.symbol.localeCompare(b.symbol) || a.label.localeCompare(b.label));
  return waiting;
}

async function loadDefaultThresholds() {
  try {
    const data = await api("/api/alerts/defaults");
    if (Array.isArray(data?.percent_change)) {
      DEFAULT_PERCENT_THRESHOLDS = data.percent_change;
    }
    if (Array.isArray(data?.symbols)) {
      DEFAULT_ALERT_SYMBOLS = new Set(data.symbols);
    }
  } catch {
    // Falls back to the hardcoded seed; harmless if the server refuses.
  }
}

// Per-symbol summary of everything currently configured to email the user:
// price high/low, %-change thresholds (both user-set and the automatic
// DEFAULT_PERCENT_THRESHOLDS applied to DEFAULT_ALERT_SYMBOLS), and pending
// one-time alerts. Independent of alert_state (waiting vs already-fired-today),
// so the answer to "what am I signed up for?" is always visible even when a
// threshold has already fired for the day and is holding.
async function renderStandingAlerts() {
  const list = document.getElementById("standing-alerts");
  if (!list) return;
  let oneTime = [];
  try {
    oneTime = await api("/api/alerts/one-time");
  } catch {
    // Non-fatal — we'll render whatever we have from the watchlist rows.
  }
  const pendingOneTime = oneTime.filter((a) => a.triggered_at === null);

  const bySymbol = new Map();
  const ensure = (symbol) => {
    if (!bySymbol.has(symbol)) bySymbol.set(symbol, []);
    return bySymbol.get(symbol);
  };
  for (const row of rows) {
    const chips = ensure(row.symbol);
    if (row.price_high !== null) {
      chips.push({ text: `≥ $${Number(row.price_high).toFixed(2)}`, kind: "user" });
    }
    if (row.price_low !== null) {
      chips.push({ text: `≤ $${Number(row.price_low).toFixed(2)}`, kind: "user" });
    }
    const userThresholds = row.percent_change_threshold
      ? row.percent_change_threshold.split(",").map((s) => Number(s.trim())).filter(Number.isFinite)
      : [];
    const userSet = new Set(userThresholds);
    for (const n of userThresholds) chips.push({ text: `±${n}%`, kind: "user" });
    if (DEFAULT_ALERT_SYMBOLS.has(row.symbol)) {
      for (const n of DEFAULT_PERCENT_THRESHOLDS) {
        if (userSet.has(n)) continue;
        chips.push({ text: `±${n}% default`, kind: "default" });
      }
    }
  }
  for (const a of pendingOneTime) {
    ensure(a.symbol).push({
      text: `one-time ${a.direction === "above" ? "≥" : "≤"} $${Number(a.price).toFixed(2)}`,
      kind: "one-time",
    });
  }

  const symbolsWithChips = [...bySymbol.entries()]
    .filter(([, chips]) => chips.length > 0)
    .sort(([a], [b]) => a.localeCompare(b));

  if (symbolsWithChips.length === 0) {
    list.innerHTML = `<li class="muted">No standing alerts set. Edit a watchlist row to set price / % thresholds, or use "New one-time alert" above.</li>`;
    return;
  }

  list.innerHTML = symbolsWithChips
    .map(
      ([symbol, chips]) => `
        <li class="standing-alerts-row">
          <strong class="standing-alerts-symbol">${symbol}</strong>
          <span class="standing-alerts-chips">
            ${chips.map((c) => `<span class="standing-chip standing-chip-${c.kind}">${c.text}</span>`).join("")}
          </span>
        </li>
      `,
    )
    .join("");
}

async function renderAlertLog() {
  const list = document.getElementById("alert-log");
  const badge = document.getElementById("notif-waiting-badge");
  const [sent, states, oneTime] = await Promise.all([
    api("/api/alerts?limit=20"),
    api("/api/alerts/state"),
    api("/api/alerts/one-time"),
  ]);
  const waiting = computeWaitingAlerts(rows, states);

  // Pending one-time alerts count as waiting too, and triggered ones join
  // the sent feed so recent one-time fires don't get invisible.
  const pendingOneTime = oneTime.filter((a) => a.triggered_at === null);
  const triggeredOneTime = oneTime.filter((a) => a.triggered_at !== null);

  const totalWaiting = waiting.length + pendingOneTime.length;
  badge.hidden = totalWaiting === 0;
  badge.textContent = totalWaiting === 1 ? "1 waiting" : `${totalWaiting} waiting`;

  if (totalWaiting === 0 && sent.length === 0 && triggeredOneTime.length === 0) {
    list.innerHTML = `<li class="muted">No notifications configured yet.</li>`;
    return;
  }

  const waitingHtml = waiting.map(
    (w) => `
      <li class="notif-waiting">
        <span class="notif-badge ${w.isDefault ? "notif-badge-default" : "notif-badge-waiting"}">${w.isDefault ? "Default" : "Waiting"}</span>
        ${w.symbol} — ${w.label}
      </li>
    `,
  );
  const oneTimeWaitingHtml = pendingOneTime.map(
    (a) => `
      <li class="notif-waiting">
        <span class="notif-badge notif-badge-waiting">One-time</span>
        ${a.symbol} — alert when price is ${a.direction === "above" ? "at or above" : "at or below"} $${Number(a.price).toFixed(2)}${a.note ? ` — <span class="muted">${escapeAttr(a.note)}</span>` : ""}
      </li>
    `,
  );
  const oneTimeTriggeredHtml = triggeredOneTime.map(
    (a) => `
      <li>
        <span class="notif-badge notif-badge-triggered">Triggered</span>
        ${a.symbol} — one-time ${a.direction} $${Number(a.price).toFixed(2)} fired${a.note ? ` (${escapeAttr(a.note)})` : ""}
        <span class="alert-time">${new Date(a.triggered_at.replace(" ", "T") + "Z").toLocaleString()}</span>
      </li>
    `,
  );
  const sentHtml = sent.map(
    (e) => `
      <li>
        <span class="notif-badge notif-badge-sent">Sent</span>
        ${e.message}
        <span class="alert-time">${new Date(e.sent_at.replace(" ", "T") + "Z").toLocaleString()}</span>
      </li>
    `,
  );
  list.innerHTML = waitingHtml.concat(oneTimeWaitingHtml, sentHtml, oneTimeTriggeredHtml).join("");
}

async function renderOneTimeList() {
  const list = document.getElementById("one-time-list");
  try {
    const entries = await api("/api/alerts/one-time");
    if (entries.length === 0) {
      list.innerHTML = `<li class="muted">No one-time alerts yet. Click "New one-time alert" to add one.</li>`;
      return;
    }
    list.innerHTML = entries
      .map(
        (a) => `
          <li data-id="${a.id}" class="one-time-row">
            <span class="notif-badge ${a.triggered_at ? "notif-badge-triggered" : "notif-badge-waiting"}">${a.triggered_at ? "Triggered" : "Waiting"}</span>
            <strong>${a.symbol}</strong>
            <span>${a.direction === "above" ? "≥" : "≤"} $${Number(a.price).toFixed(2)}</span>
            ${a.triggered_at ? `<span class="alert-time">fired ${new Date(a.triggered_at.replace(" ", "T") + "Z").toLocaleString()}</span>` : ""}
            <button class="btn btn-ghost btn-danger one-time-delete-btn" aria-label="Delete alert">Delete</button>
            ${a.note ? `<span class="one-time-note">${escapeAttr(a.note)}</span>` : ""}
          </li>
        `,
      )
      .join("");
    list.querySelectorAll(".one-time-delete-btn").forEach((btn) => {
      btn.addEventListener("click", async (e) => {
        const id = Number(e.target.closest("li").dataset.id);
        if (!confirm("Delete this one-time alert?")) return;
        await api(`/api/alerts/one-time/${id}`, { method: "DELETE" });
        await Promise.all([renderOneTimeList(), renderAlertLog(), renderStandingAlerts()]);
      });
    });
  } catch (err) {
    list.innerHTML = `<li class="muted">Couldn't load one-time alerts: ${escapeAttr(err.message)}</li>`;
  }
}

async function renderRates() {
  const container = document.getElementById("rates-cards");
  try {
    const rates = await api("/api/rates");
    if (rates.length === 0) {
      container.innerHTML = `<span class="muted">No rate data available.</span>`;
      return;
    }
    container.innerHTML = rates
      .map((r) => {
        const change = r.previous !== null ? r.value - r.previous : null;
        const changeClass = change !== null && change < 0 ? "down" : "up";
        return `
          <div class="stat-card">
            <div class="label">${r.label}</div>
            <div class="value">${r.value.toFixed(2)}%</div>
            <div class="rate-meta">
              ${
                change !== null
                  ? `<span class="${changeClass}">${change >= 0 ? "+" : ""}${change.toFixed(2)}</span>`
                  : ""
              }
              <span class="muted">as of ${new Date(r.date + "T00:00:00").toLocaleDateString()}</span>
            </div>
          </div>
        `;
      })
      .join("");
  } catch (err) {
    container.innerHTML = `<span class="muted">Rates unavailable: ${err.message}</span>`;
  }
}

async function loadWatchlist() {
  rows = await api("/api/quotes");
  renderSummary();
  renderTable();
  populateChartSymbolsMenu();
  if (chartVisible) loadChart();
  document.getElementById("last-updated").textContent = `Updated ${new Date().toLocaleTimeString()}`;
}

async function refreshAll() {
  // renderAlertLog reads the `rows` global that loadWatchlist populates, so it
  // must go after, not run concurrently with it.
  await loadWatchlist();
  await Promise.all([renderAlertLog(), renderOneTimeList(), renderRates(), renderStandingAlerts()]);
}

function openDialog(row) {
  form.reset();
  form.elements.id.value = row?.id ?? "";
  dialogTitle.textContent = row ? `Edit ${row.symbol}` : "Add stock";
  form.elements.symbol.disabled = Boolean(row);
  if (row) {
    form.elements.symbol.value = row.symbol;
    form.elements.label.value = row.label ?? "";
    form.elements.shares.value = row.shares ?? "";
    form.elements.price_high.value = row.price_high ?? "";
    form.elements.price_low.value = row.price_low ?? "";
    form.elements.percent_change_threshold.value = row.percent_change_threshold
      ? row.percent_change_threshold.split(",").join(", ")
      : "";
  }
  dialog.showModal();
}

document.getElementById("add-stock-btn").addEventListener("click", () => openDialog(null));
document.getElementById("cancel-btn").addEventListener("click", () => dialog.close());
document.getElementById("refresh-btn").addEventListener("click", () => refreshAll());

// --- Theme ---

function systemPrefersDark() {
  return window.matchMedia && window.matchMedia("(prefers-color-scheme: dark)").matches;
}

function effectiveTheme() {
  const stored = lsGet(LS_KEYS.theme);
  if (stored === "light" || stored === "dark") return stored;
  return systemPrefersDark() ? "dark" : "light";
}

function applyTheme() {
  const stored = lsGet(LS_KEYS.theme);
  if (stored === "light" || stored === "dark") {
    document.documentElement.setAttribute("data-theme", stored);
  } else {
    document.documentElement.removeAttribute("data-theme");
  }
  const dark = effectiveTheme() === "dark";
  // Inline styles beat any stylesheet rule, so this can't be re-broken by a
  // future CSS rule that sets display: on these elements (as [hidden] was).
  document.getElementById("theme-icon-sun").style.display = dark ? "block" : "none";
  document.getElementById("theme-icon-moon").style.display = dark ? "none" : "block";
}

document.getElementById("theme-toggle").addEventListener("click", () => {
  const next = effectiveTheme() === "dark" ? "light" : "dark";
  lsSet(LS_KEYS.theme, next);
  applyTheme();
});

applyTheme();

// --- Columns dropdown ---

renderColumnsMenu();
document.getElementById("columns-btn").addEventListener("click", (e) => {
  e.stopPropagation();
  const menu = document.getElementById("columns-menu");
  menu.hidden = !menu.hidden;
});
document.addEventListener("click", (e) => {
  const dropdown = document.getElementById("columns-dropdown");
  const menu = document.getElementById("columns-menu");
  if (!menu.hidden && !dropdown.contains(e.target)) menu.hidden = true;
});

applyCompactView();

// --- Version chip / patch notes ---

document.getElementById("version-chip").textContent = `v${APP_VERSION}`;

function renderPatchNotes() {
  const body = document.getElementById("patchnotes-body");
  body.innerHTML = CHANGELOG.map(
    (entry) => `
      <div class="entry">
        <h3>v${entry.version}<span class="entry-date">${entry.date}</span></h3>
        <ul>${entry.notes.map((n) => `<li>${n}</li>`).join("")}</ul>
      </div>
    `,
  ).join("");
}

const patchnotesDialog = document.getElementById("patchnotes-dialog");
document.getElementById("version-chip").addEventListener("click", () => {
  renderPatchNotes();
  patchnotesDialog.showModal();
});
document.getElementById("patchnotes-close-btn").addEventListener("click", () => patchnotesDialog.close());

const faqDialog = document.getElementById("faq-dialog");
document.getElementById("faq-btn").addEventListener("click", () => faqDialog.showModal());
document.getElementById("faq-close-btn").addEventListener("click", () => faqDialog.close());

// --- Chart pane ---

function applyChartVisibility() {
  const workspace = document.getElementById("workspace");
  const panel = document.getElementById("chart-panel");
  workspace.classList.toggle("chart-visible", chartVisible);
  panel.hidden = !chartVisible;
  document.body.classList.toggle("chart-open", chartVisible);
  document.getElementById("watchlist-table").classList.toggle("chart-mode", chartVisible);
  document.getElementById("chart-toggle-btn").textContent = chartVisible ? "Hide chart" : "Show chart";
}

document.getElementById("chart-toggle-btn").addEventListener("click", () => {
  chartVisible = !chartVisible;
  lsSet(LS_KEYS.chartVisible, String(chartVisible));
  applyChartVisibility();
  if (chartVisible) {
    populateChartSymbolsMenu();
    loadChart();
  }
});

function toggleChartSymbol(symbol) {
  const idx = chartSymbols.indexOf(symbol);
  if (idx === -1) {
    chartSymbols.push(symbol);
  } else {
    chartSymbols.splice(idx, 1);
  }
  lsSet(LS_KEYS.chartSymbols, JSON.stringify(chartSymbols));
  populateChartSymbolsMenu();
  loadChart();
}

function populateChartSymbolsMenu() {
  // Drop symbols that are no longer tracked (deleted from the watchlist).
  const tracked = new Set(rows.map((r) => r.symbol));
  chartSymbols = chartSymbols.filter((s) => tracked.has(s));

  const menu = document.getElementById("chart-symbols-menu");
  if (rows.length === 0) {
    menu.innerHTML = `<span class="chart-symbols-menu-empty muted">No symbols tracked yet.</span>`;
    return;
  }
  menu.innerHTML = rows
    .map(
      (r) => `
        <label>
          <input type="checkbox" data-symbol="${r.symbol}" ${chartSymbols.includes(r.symbol) ? "checked" : ""} />
          <span class="legend-dot" style="background:${colorForSymbol(r.symbol)}"></span>
          ${r.symbol}
        </label>
      `,
    )
    .join("");
  menu.querySelectorAll("input[type=checkbox]").forEach((input) => {
    input.addEventListener("change", () => {
      toggleChartSymbol(input.dataset.symbol);
    });
  });
}

document.getElementById("chart-symbols-btn").addEventListener("click", (e) => {
  e.stopPropagation();
  const menu = document.getElementById("chart-symbols-menu");
  menu.hidden = !menu.hidden;
});
document.addEventListener("click", (e) => {
  const dropdown = document.getElementById("chart-symbols-dropdown");
  const menu = document.getElementById("chart-symbols-menu");
  if (!menu.hidden && !dropdown.contains(e.target)) menu.hidden = true;
});

document.getElementById("chart-range-select").value = chartRange;
document.getElementById("chart-range-select").addEventListener("change", (e) => {
  chartRange = e.target.value;
  lsSet(LS_KEYS.chartRange, chartRange);
  loadChart();
});

function applyChartModeButtons() {
  document.querySelectorAll(".chart-mode-btn").forEach((btn) => {
    btn.classList.toggle("active", btn.dataset.mode === chartMode);
  });
}

document.querySelectorAll(".chart-mode-btn").forEach((btn) => {
  btn.addEventListener("click", () => {
    if (btn.dataset.mode === chartMode) return;
    chartMode = btn.dataset.mode;
    lsSet(LS_KEYS.chartMode, chartMode);
    applyChartModeButtons();
    renderChartBody();
  });
});
applyChartModeButtons();

function renderChartLegend(series) {
  const legend = document.getElementById("chart-legend");
  legend.innerHTML = series
    .map(
      (s) => `
        <span class="legend-item" data-symbol="${s.symbol}">
          <span class="legend-dot" style="background:${s.color}"></span>${s.symbol}
        </span>
      `,
    )
    .join("");
  legend.querySelectorAll(".legend-item").forEach((el) => {
    el.addEventListener("click", () => toggleChartSymbol(el.dataset.symbol));
  });
}

async function loadChart() {
  if (!chartVisible || chartSymbols.length === 0) {
    chartSeries = [];
    renderChartBody("Pick one or more symbols to view their chart.");
    return;
  }

  try {
    const results = await Promise.all(
      chartSymbols.map(async (symbol) => {
        const data = await api(`/api/history/${encodeURIComponent(symbol)}?range=${chartRange}`);
        return { symbol, points: data.points ?? [] };
      }),
    );
    chartSeries = results
      .filter((s) => s.points.length >= 2)
      .map((s) => ({ ...s, color: colorForSymbol(s.symbol) }));
    renderChartBody(chartSeries.length === 0 ? "No chart data available for the selected symbol(s)." : null);
  } catch (err) {
    chartSeries = [];
    renderChartBody(`Chart unavailable: ${err.message}`);
  }
}

// Renders (or re-renders, e.g. on a price/% mode toggle) from whatever is
// currently in chartSeries, without refetching from the API.
function renderChartBody(emptyMessage) {
  const svg = document.getElementById("chart-svg");
  const empty = document.getElementById("chart-empty");
  const footer = document.getElementById("chart-footer");
  const legend = document.getElementById("chart-legend");

  if (emptyMessage) {
    svg.innerHTML = "";
    hideTooltip();
    legend.innerHTML = "";
    footer.textContent = "";
    empty.hidden = false;
    empty.textContent = emptyMessage;
    return;
  }

  empty.hidden = true;
  renderChartLegend(chartSeries);
  drawChart(svg, chartSeries, chartMode);

  if (chartMode === "percent") {
    footer.innerHTML = `<span>% change over the selected range, normalized to each symbol's starting price</span>`;
  } else if (chartSeries.length === 1) {
    const points = chartSeries[0].points;
    const first = points[0];
    const last = points[points.length - 1];
    const change = last.close - first.close;
    const changePct = first.close ? (change / first.close) * 100 : null;
    footer.innerHTML = `
      <span>${first.date} — ${last.date}</span>
      <span class="${change >= 0 ? "up" : "down"}">${fmtMoney(last.close)} (${fmtPercent(changePct)})</span>
    `;
  } else {
    footer.innerHTML = `<span>Price over the selected range</span>`;
  }
}

// Draws either raw price or normalized %-change for one or more symbols,
// sharing one axis/grid/hover implementation between both modes and symbol
// counts. mode: "price" | "percent".
function drawChart(svg, series, mode) {
  const width = 600;
  const height = 260;
  const padding = { top: 16, right: 16, bottom: 30, left: mode === "percent" ? 50 : 58 };
  const plotWidth = width - padding.left - padding.right;
  const plotHeight = height - padding.top - padding.bottom;

  const allTimes = series.flatMap((s) => s.points.map((p) => new Date(p.date).getTime()));
  const minTime = Math.min(...allTimes);
  const maxTime = Math.max(...allTimes);
  const timeRange = maxTime - minTime || 1;

  const normalized = series.map((s) => {
    const first = s.points[0].close;
    return {
      ...s,
      values: s.points.map((p) => ({
        t: new Date(p.date).getTime(),
        v: mode === "percent" ? (first ? ((p.close - first) / first) * 100 : 0) : p.close,
        date: p.date,
        close: p.close,
      })),
    };
  });

  const allValues = normalized.flatMap((s) => s.values.map((v) => v.v));
  if (mode === "percent") allValues.push(0);
  const minV = Math.min(...allValues);
  const maxV = Math.max(...allValues);
  const vRange = maxV - minV || 1;

  const x = (t) => padding.left + ((t - minTime) / timeRange) * plotWidth;
  const y = (v) => padding.top + (1 - (v - minV) / vRange) * plotHeight;
  const fmtValue = (v) => (mode === "percent" ? `${v >= 0 ? "+" : ""}${v.toFixed(2)}%` : fmtMoney(v));
  const fmtAxisValue = (v) => (mode === "percent" ? `${v.toFixed(1)}%` : fmtMoney(v));

  const plotBg = `<rect class="chart-plot-bg" x="${padding.left}" y="${padding.top}" width="${plotWidth.toFixed(2)}" height="${plotHeight.toFixed(2)}"></rect>`;

  const yTickValues = mode === "percent" ? [minV, 0, maxV] : [minV, minV + vRange / 2, maxV];
  const yGrid = uniqueTicks(yTickValues)
    .map(
      (v) => `
        <line class="chart-grid-line" x1="${padding.left}" y1="${y(v).toFixed(2)}" x2="${width - padding.right}" y2="${y(v).toFixed(2)}"></line>
        <text class="chart-axis-label" x="${padding.left - 6}" y="${y(v).toFixed(2)}" text-anchor="end" dominant-baseline="middle">${fmtAxisValue(v)}</text>
      `,
    )
    .join("");

  const longestSeries = normalized.reduce((a, b) => (a.values.length >= b.values.length ? a : b));
  const xTickCount = Math.min(5, longestSeries.values.length);
  const xTickTimes = Array.from({ length: xTickCount }, (_, i) => minTime + (i / (xTickCount - 1)) * timeRange);
  const xGrid = xTickTimes
    .map((t) => `<line class="chart-grid-line-v" x1="${x(t).toFixed(2)}" y1="${padding.top}" x2="${x(t).toFixed(2)}" y2="${height - padding.bottom}"></line>`)
    .join("");
  const xLabels = xTickTimes
    .map((t, i) => {
      const anchor = i === 0 ? "start" : i === xTickTimes.length - 1 ? "end" : "middle";
      return `<text class="chart-axis-label" x="${x(t).toFixed(2)}" y="${height - 8}" text-anchor="${anchor}">${fmtAxisDate(t)}</text>`;
    })
    .join("");

  const zeroLine =
    mode === "percent"
      ? `<line x1="${padding.left}" y1="${y(0).toFixed(2)}" x2="${width - padding.right}" y2="${y(0).toFixed(2)}" class="chart-zero-line"></line>`
      : "";

  const lines = normalized
    .map((s) => {
      const d = smoothPath(s.values.map((v) => ({ x: x(v.t), y: y(v.v) })));
      return `<path class="chart-line" style="stroke:${s.color}" d="${d}"></path>`;
    })
    .join("");

  // Area fill only reads well for a single price-mode line; with multiple
  // series (or normalized % values crossing zero) it just muddies things.
  let areaPath = "";
  if (mode === "price" && normalized.length === 1) {
    const pts = normalized[0].values.map((v) => ({ x: x(v.t), y: y(v.v) }));
    const baseline = (height - padding.bottom).toFixed(2);
    const d = `${smoothPath(pts)} L${pts[pts.length - 1].x.toFixed(2)},${baseline} L${pts[0].x.toFixed(2)},${baseline} Z`;
    areaPath = `<path class="chart-area" style="fill:${normalized[0].color}" d="${d}"></path>`;
  }

  const dots = normalized
    .map((s) => `<circle class="chart-dot" data-symbol="${s.symbol}" r="4" style="fill:${s.color}" hidden></circle>`)
    .join("");

  svg.setAttribute("viewBox", `0 0 ${width} ${height}`);
  svg.innerHTML = `
    ${plotBg}
    ${xGrid}
    ${yGrid}
    ${zeroLine}
    ${areaPath}
    ${lines}
    ${xLabels}
    <line class="chart-hover-line" x1="0" y1="${padding.top}" x2="0" y2="${height - padding.bottom}" hidden></line>
    ${dots}
  `;

  const hoverLine = svg.querySelector(".chart-hover-line");
  const dotEls = new Map([...svg.querySelectorAll(".chart-dot")].map((el) => [el.dataset.symbol, el]));

  svg.onmousemove = (e) => {
    const rect = svg.getBoundingClientRect();
    const relX = ((e.clientX - rect.left) / rect.width) * width;
    const t = minTime + ((relX - padding.left) / plotWidth) * timeRange;
    const cx = Math.max(padding.left, Math.min(width - padding.right, relX));

    let singleY = padding.top;
    const lines = normalized.map((s) => {
      let nearest = s.values[0];
      let bestDiff = Infinity;
      for (const v of s.values) {
        const diff = Math.abs(v.t - t);
        if (diff < bestDiff) {
          bestDiff = diff;
          nearest = v;
        }
      }
      const dot = dotEls.get(s.symbol);
      if (dot) {
        dot.setAttribute("cx", x(nearest.t).toFixed(2));
        dot.setAttribute("cy", y(nearest.v).toFixed(2));
        dot.hidden = false;
      }
      if (normalized.length === 1) singleY = y(nearest.v);
      return normalized.length > 1 ? `${s.symbol}: ${fmtValue(nearest.v)}` : `${nearest.date}: ${fmtValue(nearest.v)}`;
    });
    hoverLine.setAttribute("x1", cx.toFixed(2));
    hoverLine.setAttribute("x2", cx.toFixed(2));
    hoverLine.hidden = false;
    showTooltip(svg, lines.join("\n"), cx, singleY);
  };
  svg.onmouseleave = () => {
    hoverLine.hidden = true;
    dotEls.forEach((dot) => (dot.hidden = true));
    hideTooltip();
  };
}

let tooltipEl = null;

function showTooltip(svg, text, cx, cy) {
  const container = svg.parentElement;
  if (!tooltipEl) {
    tooltipEl = document.createElement("div");
    tooltipEl.className = "chart-tooltip";
    container.appendChild(tooltipEl);
  }
  const rect = svg.getBoundingClientRect();
  const scaleX = rect.width / 600;
  const scaleY = rect.height / 260;
  tooltipEl.style.left = `${cx * scaleX}px`;
  tooltipEl.style.top = `${cy * scaleY}px`;
  tooltipEl.hidden = false;
  tooltipEl.style.whiteSpace = "pre-line";
  tooltipEl.textContent = text;
}

function hideTooltip() {
  if (tooltipEl) tooltipEl.hidden = true;
}

applyChartVisibility();

document.getElementById("test-email-btn").addEventListener("click", async (e) => {
  const btn = e.target;
  btn.disabled = true;
  btn.textContent = "Sending…";
  try {
    const result = await api("/api/alerts/test", { method: "POST" });
    btn.textContent = `Sent to ${result.to}`;
  } catch (err) {
    btn.textContent = "Send test email";
    alert(`Test email failed: ${err.message}`);
  } finally {
    btn.disabled = false;
    setTimeout(() => (btn.textContent = "Send test email"), 5000);
  }
});

form.addEventListener("submit", async (e) => {
  e.preventDefault();
  const data = Object.fromEntries(new FormData(form).entries());
  const id = data.id;
  delete data.id;
  ["shares", "price_high", "price_low", "percent_change_threshold"].forEach((key) => {
    if (data[key] === "") delete data[key];
  });

  try {
    if (id) {
      await api(`/api/watchlist/${id}`, { method: "PATCH", body: JSON.stringify(data) });
    } else {
      await api("/api/watchlist", { method: "POST", body: JSON.stringify(data) });
    }
    dialog.close();
    await loadWatchlist();
  } catch (err) {
    alert(err.message);
  }
});

api("/api/me")
  .then((me) => {
    document.getElementById("user-email").textContent = me.email;
  })
  .catch(() => {});

// --- One-time alert dialog ---

const oneTimeDialog = document.getElementById("one-time-dialog");
const oneTimeForm = document.getElementById("one-time-form");

document.getElementById("add-one-time-btn").addEventListener("click", () => {
  oneTimeForm.reset();
  // Prefill Symbol with the current chart symbol if we have one, otherwise
  // the first watched symbol — a small nudge toward the common case of
  // setting an alert on a stock you're already tracking.
  const preferred = chartSymbols[0] || rows[0]?.symbol;
  if (preferred) oneTimeForm.elements.symbol.value = preferred;
  oneTimeDialog.showModal();
});
document.getElementById("one-time-cancel-btn").addEventListener("click", () => oneTimeDialog.close());

oneTimeForm.addEventListener("submit", async (e) => {
  e.preventDefault();
  const data = Object.fromEntries(new FormData(oneTimeForm).entries());
  const body = {
    symbol: data.symbol,
    direction: data.direction,
    price: Number(data.price),
    note: data.note || null,
  };
  try {
    await api("/api/alerts/one-time", { method: "POST", body: JSON.stringify(body) });
    oneTimeDialog.close();
    await Promise.all([renderOneTimeList(), renderAlertLog(), renderStandingAlerts()]);
  } catch (err) {
    alert(err.message);
  }
});

// Server-side list can drift from the hardcoded seed if the constant is
// updated without shipping a matching app.js; fetch once so the waiting
// list stays truthful after that.
loadDefaultThresholds().then(() =>
  Promise.all([renderAlertLog(), renderStandingAlerts()]).catch(() => {}),
);

// Hide-sent toggle on the Notifications panel: persisted per-browser so
// the collapsed state survives reloads without needing a server round-trip.
// CSS (.alert-log.hide-sent li:has(.notif-badge-sent) { display:none }) does
// the hiding — this only manages the class + button pressed state.
const HIDE_SENT_KEY = "notif-hide-sent";
const hideSentBtn = document.getElementById("hide-sent-toggle");
const alertLogEl = document.getElementById("alert-log");
function applyHideSent(on) {
  alertLogEl.classList.toggle("hide-sent", on);
  hideSentBtn.setAttribute("aria-pressed", String(on));
  hideSentBtn.textContent = on ? "Show sent" : "Hide sent";
}
try {
  applyHideSent(localStorage.getItem(HIDE_SENT_KEY) === "1");
} catch {
  applyHideSent(false);
}
hideSentBtn.addEventListener("click", () => {
  const next = hideSentBtn.getAttribute("aria-pressed") !== "true";
  applyHideSent(next);
  try {
    localStorage.setItem(HIDE_SENT_KEY, next ? "1" : "0");
  } catch {
    // Ignore — private-window / storage-disabled browsers still get the
    // toggle for the current session, just without persistence.
  }
});

refreshAll();
setInterval(refreshAll, 60_000);

loadNews();
setInterval(loadNews, 15 * 60_000);
