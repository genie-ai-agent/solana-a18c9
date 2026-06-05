// Render timeline
(function renderTimeline() {
  const list = document.getElementById('timelineList');
  if (!list || !window.SOLANA_TIMELINE) return;
  const html = window.SOLANA_TIMELINE.map(item => `
    <article class="tl-item">
      <span class="tl-year">${item.year}</span>
      <div class="tl-body">
        <h3>${item.title}</h3>
        <p>${item.body}</p>
      </div>
    </article>
  `).join('');
  list.innerHTML = html;
})();

// Live price from CoinGecko, with localStorage cache (30s)
const CACHE_KEY = 'sol_price_cache_v1';
const CACHE_TTL_MS = 30 * 1000;
const API = 'https://api.coingecko.com/api/v3/coins/solana?localization=false&tickers=false&market_data=true&community_data=false&developer_data=false&sparkline=false';

function fmtUSD(n, opts = {}) {
  if (n == null || isNaN(n)) return '—';
  const { compact = false, frac = 2 } = opts;
  if (compact) {
    return new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', notation: 'compact', maximumFractionDigits: 2 }).format(n);
  }
  return new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', minimumFractionDigits: frac, maximumFractionDigits: frac }).format(n);
}
function fmtNum(n) {
  if (n == null || isNaN(n)) return '—';
  return new Intl.NumberFormat('en-US', { notation: 'compact', maximumFractionDigits: 2 }).format(n);
}
function fmtPct(n) {
  if (n == null || isNaN(n)) return '—';
  const sign = n >= 0 ? '+' : '';
  return `${sign}${n.toFixed(2)}%`;
}
function relTime(ts) {
  const s = Math.max(0, Math.floor((Date.now() - ts) / 1000));
  if (s < 60) return `updated ${s}s ago`;
  const m = Math.floor(s / 60);
  if (m < 60) return `updated ${m}m ago`;
  return `updated ${Math.floor(m / 60)}h ago`;
}

function render(data) {
  const md = data.market_data || {};
  const price = md.current_price?.usd;
  const ch24 = md.price_change_percentage_24h;
  const mcap = md.market_cap?.usd;
  const vol = md.total_volume?.usd;
  const ath = md.ath?.usd;
  const supply = md.circulating_supply;

  document.getElementById('priceMain').textContent = price != null ? fmtUSD(price) : '—';
  const deltaEl = document.getElementById('priceDelta');
  deltaEl.textContent = `24h ${fmtPct(ch24)}`;
  deltaEl.classList.remove('up', 'down');
  if (ch24 != null) deltaEl.classList.add(ch24 >= 0 ? 'up' : 'down');

  document.getElementById('statMcap').textContent = fmtUSD(mcap, { compact: true });
  document.getElementById('statVol').textContent = fmtUSD(vol, { compact: true });
  document.getElementById('statAth').textContent = fmtUSD(ath);
  document.getElementById('statSupply').textContent = supply != null ? `${fmtNum(supply)} SOL` : '—';
}

async function fetchPrice() {
  const updatedEl = document.getElementById('priceUpdated');
  // serve cache first if fresh
  try {
    const raw = localStorage.getItem(CACHE_KEY);
    if (raw) {
      const cached = JSON.parse(raw);
      if (Date.now() - cached.ts < CACHE_TTL_MS) {
        render(cached.data);
        updatedEl.textContent = relTime(cached.ts);
        return;
      }
    }
  } catch (e) {}

  try {
    const res = await fetch(API);
    if (!res.ok) throw new Error('http ' + res.status);
    const data = await res.json();
    render(data);
    const ts = Date.now();
    try { localStorage.setItem(CACHE_KEY, JSON.stringify({ ts, data })); } catch (e) {}
    updatedEl.textContent = relTime(ts);
  } catch (err) {
    // fallback to last cache, even if stale
    try {
      const raw = localStorage.getItem(CACHE_KEY);
      if (raw) {
        const cached = JSON.parse(raw);
        render(cached.data);
        updatedEl.textContent = `cached, ${relTime(cached.ts)}`;
        return;
      }
    } catch (e) {}
    updatedEl.textContent = 'data unavailable, retrying…';
  }
}

fetchPrice();
setInterval(fetchPrice, 30 * 1000);
// keep "updated Xs ago" ticking
setInterval(() => {
  try {
    const raw = localStorage.getItem(CACHE_KEY);
    if (!raw) return;
    const { ts } = JSON.parse(raw);
    const el = document.getElementById('priceUpdated');
    if (el && !el.textContent.startsWith('data')) el.textContent = relTime(ts);
  } catch (e) {}
}, 5000);
