/* =====================================================================
   DATABASE SIMBOL + LOGO SVG BAWAAN + PENCARIAN PAIR
   ===================================================================== */

export type SymbolLogoSpec =
  | { t: 'fx'; a: string; b: string; l?: string }
  | { t: 'f'; cc: string; l?: string }
  | { t: 'i'; u: string; l: string; c: [string, string]; k?: string }
  | { t: 'b'; l: string; c: [string, string]; k?: string };

export interface SymbolEntry {
  s: string;
  n: string;
  c: string;
  l: SymbolLogoSpec;
}

const U = (s: string) => 'data:image/svg+xml;utf8,' + encodeURIComponent(s);
const X = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 48 48">';
const D = (id: string, a: string, b: string, v = false) =>
  `<linearGradient id="${id}" x1="0" y1="0" x2="${v ? 0 : 1}" y2="1"><stop offset="0" stop-color="${a}"/><stop offset="1" stop-color="${b}"/></linearGradient>`;
const metal = (a: string, b: string, c: string) =>
  U(
    `${X}<defs>${D('b', a, b)}${D('g', '#ffffff', c, true)}</defs><circle cx="24" cy="24" r="24" fill="url(#b)"/><g fill="url(#g)" stroke="rgba(0,0,0,.28)" stroke-width=".8" stroke-linejoin="round"><path d="M18 13h12l3 9H15z"/><path d="M9 25h12l3 8H6z"/><path d="M27 25h12l3 8H24z"/></g></svg>`
  );
const txtSvg = (a: string, b: string, t: string, s: number) =>
  U(
    `${X}<defs>${D('b', a, b)}</defs><circle cx="24" cy="24" r="24" fill="url(#b)"/><text x="24" y="${24 + s * 0.36}" text-anchor="middle" font-family="Arial,Helvetica,sans-serif" font-weight="800" font-size="${s}" fill="#fff">${t}</text></svg>`
  );

const gold = metal('#fbd34d', '#c58a06', '#f3c13a');
const silver = metal('#e5e7eb', '#8a94a3', '#b8c0cc');
const nq = U(
  `${X}<defs>${D('b', '#27c0f5', '#0a6cc0')}</defs><circle cx="24" cy="24" r="24" fill="url(#b)"/><path d="M15 34V14l18 20V14" fill="none" stroke="#fff" stroke-width="4.6" stroke-linejoin="miter" stroke-miterlimit="10"/></svg>`
);
const sp = txtSvg('#ef4444', '#a31515', 'S&amp;P', 14);
const dj = txtSvg('#3b82f6', '#1e3a8a', 'DJ', 15);

export const BUILTIN_SYMBOL_SVG: Record<string, string> = {};
(
  [
    [['XAUUSD', 'XAUEUR', 'GC', 'MGC'], gold],
    [['XAGUSD', 'SI'], silver],
    [['NQ', 'MNQ', 'US100', 'NAS100', 'USTEC'], nq],
    [['ES', 'MES', 'US500', 'SPX500'], sp],
    [['YM', 'MYM', 'US30', 'DJ30'], dj],
  ] as [string[], string][]
).forEach(([keys, svg]) => {
  keys.forEach((k) => {
    BUILTIN_SYMBOL_SVG[k] = svg;
  });
});

export const CF: Record<string, string> = {
  USD: 'us', EUR: 'eu', GBP: 'gb', JPY: 'jp', AUD: 'au', NZD: 'nz', CAD: 'ca',
  CHF: 'ch', CNH: 'cn', SGD: 'sg', HKD: 'hk', MXN: 'mx', ZAR: 'za', TRY: 'tr',
  NOK: 'no', SEK: 'se', IDR: 'id', INR: 'in', THB: 'th', PLN: 'pl', KRW: 'kr',
};

const CN: Record<string, string> = {
  USD: 'US Dollar', EUR: 'Euro', GBP: 'British Pound', JPY: 'Japanese Yen',
  AUD: 'Australian Dollar', NZD: 'New Zealand Dollar', CAD: 'Canadian Dollar',
  CHF: 'Swiss Franc', CNH: 'Chinese Yuan', SGD: 'Singapore Dollar',
  HKD: 'Hong Kong Dollar', MXN: 'Mexican Peso', ZAR: 'South African Rand',
  TRY: 'Turkish Lira', NOK: 'Norwegian Krone', SEK: 'Swedish Krona',
  IDR: 'Indonesian Rupiah', INR: 'Indian Rupee', THB: 'Thai Baht',
  PLN: 'Polish Zloty', KRW: 'South Korean Won',
};

export const SYMBOL_DB: SymbolEntry[] = [];
export const SYMBOL_MAP: Record<string, SymbolEntry> = {};

const add = (s: string, n: string, c: string, l: SymbolLogoSpec) => {
  const e = { s, n, c, l };
  SYMBOL_DB.push(e);
  SYMBOL_MAP[s] = e;
};
const bd = (l: string, c1: string, c2: string, k = '#fff'): SymbolLogoSpec => ({
  t: 'b',
  l,
  c: [c1, c2],
  k,
});

// Forex
'EURUSD GBPUSD USDJPY USDCHF USDCAD AUDUSD NZDUSD EURGBP EURJPY EURCHF EURAUD EURCAD EURNZD GBPJPY GBPCHF GBPAUD GBPCAD GBPNZD AUDJPY AUDCAD AUDCHF AUDNZD NZDJPY NZDCAD NZDCHF CADJPY CADCHF CHFJPY USDSGD USDHKD USDMXN USDZAR USDTRY USDNOK USDSEK USDCNH USDIDR USDINR USDTHB USDPLN USDKRW'
  .split(' ')
  .forEach((s) =>
    add(s, `${CN[s.slice(0, 3)]} / ${CN[s.slice(3)]}`, 'Forex', {
      t: 'fx',
      a: s.slice(0, 3),
      b: s.slice(3),
    })
  );

// Metals
add('XAUUSD', 'Gold / US Dollar', 'Metals', bd('Au', '#fde68a', '#b8860b', '#3b2a00'));
add('XAUEUR', 'Gold / Euro', 'Metals', bd('Au', '#fde68a', '#b8860b', '#3b2a00'));
add('XAGUSD', 'Silver / US Dollar', 'Metals', bd('Ag', '#f1f5f9', '#94a3b8', '#1e293b'));
add('XPTUSD', 'Platinum / US Dollar', 'Metals', bd('Pt', '#e2e8f0', '#64748b', '#0f172a'));
add('XPDUSD', 'Palladium / US Dollar', 'Metals', bd('Pd', '#cbd5e1', '#475569', '#0f172a'));

// Commodities
(
  [
    ['USOIL', 'WTI Crude Oil', 'Oil', '#374151', '#111827'],
    ['UKOIL', 'Brent Crude Oil', 'Oil', '#374151', '#111827'],
    ['XTIUSD', 'WTI Crude Oil / US Dollar', 'Oil', '#374151', '#111827'],
    ['XBRUSD', 'Brent Oil / US Dollar', 'Oil', '#374151', '#111827'],
    ['NGAS', 'Natural Gas', 'Gas', '#60a5fa', '#1d4ed8'],
    ['COPPER', 'Copper', 'Cu', '#fb923c', '#9a3412'],
    ['WHEAT', 'Wheat', 'Wh', '#fcd34d', '#b45309'],
    ['CORN', 'Corn', 'Cn', '#facc15', '#a16207'],
    ['SOYBEAN', 'Soybean', 'Sy', '#a3e635', '#4d7c0f'],
    ['COFFEE', 'Coffee', 'Cf', '#a16207', '#451a03'],
    ['SUGAR', 'Sugar', 'Su', '#f9a8d4', '#be185d'],
    ['COCOA', 'Cocoa', 'Co', '#92400e', '#451a03'],
    ['COTTON', 'Cotton', 'Ct', '#e2e8f0', '#64748b'],
  ] as [string, string, string, string, string][]
).forEach((a) => add(a[0], a[1], 'Commodities', bd(a[2], a[3], a[4])));

// Indices
const NQ = bd('NQ', '#38bdf8', '#1d6fe0');
const SP = bd('S&P', '#ef4444', '#b91c1c');
const DJ = bd('DJ', '#3b82f6', '#1e3a8a');
const fg = (cc: string): SymbolLogoSpec => ({ t: 'f', cc });
(
  [
    ['US100', 'Nasdaq 100', NQ],
    ['NAS100', 'Nasdaq 100', NQ],
    ['USTEC', 'Nasdaq 100 (Tech)', NQ],
    ['US500', 'S&P 500', SP],
    ['SPX500', 'S&P 500', SP],
    ['US30', 'Dow Jones 30', DJ],
    ['DJ30', 'Dow Jones 30', DJ],
    ['US2000', 'Russell 2000', bd('R2K', '#a855f7', '#6b21a8')],
    ['VIX', 'Volatility Index', bd('VIX', '#f59e0b', '#92400e')],
    ['GER40', 'DAX 40 Germany', fg('de')],
    ['DE40', 'DAX 40 Germany', fg('de')],
    ['UK100', 'FTSE 100 UK', fg('gb')],
    ['FRA40', 'CAC 40 France', fg('fr')],
    ['EU50', 'Euro Stoxx 50', fg('eu')],
    ['JP225', 'Nikkei 225 Japan', fg('jp')],
    ['HK50', 'Hang Seng Hong Kong', fg('hk')],
    ['AUS200', 'ASX 200 Australia', fg('au')],
    ['CHINA50', 'China A50', fg('cn')],
    ['ES35', 'IBEX 35 Spain', fg('es')],
    ['SWI20', 'SMI 20 Switzerland', fg('ch')],
  ] as [string, string, SymbolLogoSpec][]
).forEach((a) => add(a[0], a[1], 'Indices', a[2]));

// Futures
(
  [
    ['NQ', 'Nasdaq 100 Futures', NQ],
    ['MNQ', 'Micro Nasdaq 100 Futures', NQ],
    ['ES', 'S&P 500 Futures', SP],
    ['MES', 'Micro S&P 500 Futures', SP],
    ['YM', 'Dow Futures', DJ],
    ['MYM', 'Micro Dow Futures', DJ],
    ['RTY', 'Russell 2000 Futures', bd('R2K', '#a855f7', '#6b21a8')],
    ['M2K', 'Micro Russell 2000 Futures', bd('R2K', '#a855f7', '#6b21a8')],
    ['GC', 'Gold Futures', bd('Au', '#fde68a', '#b8860b', '#3b2a00')],
    ['MGC', 'Micro Gold Futures', bd('Au', '#fde68a', '#b8860b', '#3b2a00')],
    ['SI', 'Silver Futures', bd('Ag', '#f1f5f9', '#94a3b8', '#1e293b')],
    ['CL', 'Crude Oil Futures', bd('Oil', '#374151', '#111827')],
    ['MCL', 'Micro Crude Oil Futures', bd('Oil', '#374151', '#111827')],
    ['NG', 'Natural Gas Futures', bd('Gas', '#60a5fa', '#1d4ed8')],
    ['ZB', '30Y T-Bond Futures', bd('ZB', '#64748b', '#1e293b')],
    ['ZN', '10Y T-Note Futures', bd('ZN', '#64748b', '#1e293b')],
    ['6E', 'Euro FX Futures', fg('eu')],
    ['6B', 'British Pound Futures', fg('gb')],
    ['6J', 'Japanese Yen Futures', fg('jp')],
    ['6A', 'Australian Dollar Futures', fg('au')],
  ] as [string, string, SymbolLogoSpec][]
).forEach((a) => add(a[0], a[1], 'Futures', a[2]));

// Crypto
const addCoin = (t: string, n: string, c: string) => {
  const spSpec: SymbolLogoSpec = {
    t: 'i',
    u: `https://cdn.jsdelivr.net/gh/spothq/cryptocurrency-icons@master/128/color/${t.toLowerCase()}.png`,
    l: t.slice(0, 3),
    c: [c, c],
  };
  add(`${t}USDT`, `${n} / Tether`, 'Crypto', spSpec);
  add(`${t}USD`, `${n} / US Dollar`, 'Crypto', spSpec);
};
(
  [
    ['BTC', 'Bitcoin', '#f7931a'], ['ETH', 'Ethereum', '#627eea'], ['BNB', 'BNB', '#f3ba2f'],
    ['SOL', 'Solana', '#9945ff'], ['XRP', 'XRP', '#23292f'], ['ADA', 'Cardano', '#0033ad'],
    ['DOGE', 'Dogecoin', '#c2a633'], ['AVAX', 'Avalanche', '#e84142'], ['DOT', 'Polkadot', '#e6007a'],
    ['POL', 'Polygon', '#8247e5'], ['LINK', 'Chainlink', '#2a5ada'], ['LTC', 'Litecoin', '#345d9d'],
    ['TRX', 'Tron', '#ff060a'], ['SHIB', 'Shiba Inu', '#f00500'], ['TON', 'Toncoin', '#0098ea'],
    ['ATOM', 'Cosmos', '#2e3148'], ['UNI', 'Uniswap', '#ff007a'], ['XLM', 'Stellar', '#14b6e7'],
    ['NEAR', 'NEAR Protocol', '#111'], ['APT', 'Aptos', '#111'], ['ARB', 'Arbitrum', '#28a0f0'],
    ['OP', 'Optimism', '#ff0420'], ['SUI', 'Sui', '#4da2ff'], ['PEPE', 'Pepe', '#4c9a2a'],
    ['INJ', 'Injective', '#00b2ff'], ['FIL', 'Filecoin', '#0090ff'], ['ETC', 'Ethereum Classic', '#328332'],
    ['BCH', 'Bitcoin Cash', '#8dc351'], ['AAVE', 'Aave', '#b6509e'], ['HBAR', 'Hedera', '#222'],
    ['ICP', 'Internet Computer', '#29abe2'], ['RUNE', 'THORChain', '#33ff99'], ['WLD', 'Worldcoin', '#111'],
    ['TIA', 'Celestia', '#7b2bf9'], ['SEI', 'Sei', '#9b1c1c'], ['FET', 'Fetch.ai', '#1d2951'],
  ] as [string, string, string][]
).forEach((a) => addCoin(a[0], a[1], a[2]));

// Stocks & ETFs
(
  [
    ['AAPL', 'Apple', 'apple.com'], ['MSFT', 'Microsoft', 'microsoft.com'],
    ['GOOGL', 'Alphabet (Google)', 'google.com'], ['AMZN', 'Amazon', 'amazon.com'],
    ['NVDA', 'NVIDIA', 'nvidia.com'], ['META', 'Meta Platforms', 'meta.com'],
    ['TSLA', 'Tesla', 'tesla.com'], ['NFLX', 'Netflix', 'netflix.com'],
    ['AMD', 'AMD', 'amd.com'], ['INTC', 'Intel', 'intel.com'],
    ['ORCL', 'Oracle', 'oracle.com'], ['ADBE', 'Adobe', 'adobe.com'],
    ['CRM', 'Salesforce', 'salesforce.com'], ['PYPL', 'PayPal', 'paypal.com'],
    ['UBER', 'Uber', 'uber.com'], ['DIS', 'Walt Disney', 'disney.com'],
    ['BA', 'Boeing', 'boeing.com'], ['JPM', 'JPMorgan Chase', 'jpmorganchase.com'],
    ['V', 'Visa', 'visa.com'], ['MA', 'Mastercard', 'mastercard.com'],
    ['WMT', 'Walmart', 'walmart.com'], ['KO', 'Coca-Cola', 'coca-cola.com'],
    ['PEP', 'PepsiCo', 'pepsico.com'], ['MCD', "McDonald's", 'mcdonalds.com'],
    ['NKE', 'Nike', 'nike.com'], ['XOM', 'Exxon Mobil', 'exxonmobil.com'],
    ['CVX', 'Chevron', 'chevron.com'], ['PFE', 'Pfizer', 'pfizer.com'],
    ['JNJ', 'Johnson & Johnson', 'jnj.com'], ['COIN', 'Coinbase', 'coinbase.com'],
    ['PLTR', 'Palantir', 'palantir.com'], ['SHOP', 'Shopify', 'shopify.com'],
    ['BABA', 'Alibaba', 'alibaba.com'], ['TSM', 'TSMC', 'tsmc.com'],
    ['SMCI', 'Super Micro Computer', 'supermicro.com'], ['MSTR', 'MicroStrategy', 'strategy.com'],
    ['BBCA', 'Bank Central Asia', 'bca.co.id'], ['BBRI', 'Bank Rakyat Indonesia', 'bri.co.id'],
    ['TLKM', 'Telkom Indonesia', 'telkom.co.id'], ['GOTO', 'GoTo Gojek Tokopedia', 'gotocompany.com'],
  ] as [string, string, string][]
).forEach((a) =>
  add(a[0], a[1], 'Stocks', {
    t: 'i',
    u: `https://www.google.com/s2/favicons?domain=${a[2]}&sz=128`,
    l: a[0].slice(0, 2),
    c: ['#fff', '#e5e7eb'],
    k: '#111',
  })
);

(
  [
    ['SPY', 'SPDR S&P 500 ETF', '#ef4444'],
    ['QQQ', 'Invesco QQQ (Nasdaq 100)', '#38bdf8'],
    ['IWM', 'iShares Russell 2000', '#a855f7'],
    ['DIA', 'SPDR Dow Jones ETF', '#3b82f6'],
    ['GLD', 'SPDR Gold Shares', '#d4a017'],
    ['TLT', 'iShares 20+Y Treasury', '#64748b'],
  ] as [string, string, string][]
).forEach((a) => add(a[0], a[1], 'ETF', bd(a[0].slice(0, 3), a[2], '#111')));

const hc = (s: string) => {
  let h = 0;
  for (const c of s) h = (h * 31 + c.charCodeAt(0)) % 360;
  return `hsl(${h},55%,42%)`;
};

export const symbolBase = (s: string) => String(s || '').toUpperCase().split(/[^A-Z0-9]/)[0];

export function inferSymbolLogo(s: string): SymbolLogoSpec {
  const b = symbolBase(s);
  if (SYMBOL_MAP[b]) return SYMBOL_MAP[b].l;
  if (/^[A-Z]{6}$/.test(b) && CF[b.slice(0, 3)] && CF[b.slice(3)]) {
    return { t: 'fx', a: b.slice(0, 3), b: b.slice(3) };
  }
  const q = b.match(/^([A-Z0-9]{2,10}?)(USDT|USDC|BUSD|USD)$/);
  if (q) {
    return {
      t: 'i',
      u: `https://cdn.jsdelivr.net/gh/spothq/cryptocurrency-icons@master/128/color/${q[1].toLowerCase()}.png`,
      l: q[1].slice(0, 3),
      c: [hc(q[1]), '#111'],
    };
  }
  return { t: 'b', l: (b || '?').slice(0, 3), c: [hc(b || '?'), '#111'], k: '#fff' };
}

export const POPULAR_SYMBOLS = 'XAUUSD EURUSD GBPUSD USDJPY BTCUSDT ETHUSDT US100 US30 NQ ES AAPL TSLA'.split(' ');

export function searchSymbols(query: string): SymbolEntry[] {
  const q = (query || '').trim().toUpperCase();
  if (!q) return POPULAR_SYMBOLS.map((s) => SYMBOL_MAP[s]).filter(Boolean);
  const starts: SymbolEntry[] = [];
  const contains: SymbolEntry[] = [];
  for (const e of SYMBOL_DB) {
    if (e.s.startsWith(q)) starts.push(e);
    else if (
      e.s.includes(q) ||
      e.n.toUpperCase().includes(q) ||
      e.c.toUpperCase().includes(q)
    ) {
      contains.push(e);
    }
  }
  return starts.concat(contains).slice(0, 40);
}

export const symFlagUrl = (c: string, w = 40) => `https://flagcdn.com/w${w}/${c}.png`;
