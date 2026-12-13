import type { Trade } from '../types/journal';
import { todayIso } from './tradingMath';

export interface RawBrokerTrade {
  ticket: string;
  time: string;
  symbol: string;
  type: string;
  volume: number;
  profit: number;
  entry?: number;
  exit?: number;
  sl?: number;
  tp?: number;
}

export function parseCsvTrades(csvText: string): RawBrokerTrade[] {
  const rows = csvText
    .replace(/\r/g, '')
    .split('\n')
    .filter((x) => x.trim())
    .map((l) => l.split(/[;,\t]/).map((c) => c.replace(/^"|"$/g, '').trim()));
  if (rows.length < 2) return [];

  const h = rows[0].map((x) => x.toLowerCase());
  const ix = (re: RegExp) => h.findIndex((x) => re.test(x));
  const num = (x: string) => parseFloat(String(x).replace(/\s/g, '')) || 0;
  const ct = ix(/close.*time|time.*close/);
  const c = {
    ticket: ix(/ticket|position|deal|order/),
    time: ct >= 0 ? ct : ix(/time|date/),
    sym: ix(/symbol|pair|instrument|asset/),
    type: ix(/type|side|direction/),
    vol: ix(/volume|lot|size|qty/),
    pr: ix(/^profit|pnl|p&l|realized/),
    en: ix(/open.*price|entry/),
    ex: ix(/close.*price|exit/),
    sl: ix(/^s\/l|stop/),
    tp: ix(/^t\/p|take/),
  };

  if (c.sym < 0 || c.pr < 0 || c.type < 0) return [];

  return rows
    .slice(1)
    .map((r, i) => {
      const g = (k: keyof typeof c) => (c[k] >= 0 ? r[c[k]] || '' : '');
      const tm = g('time').replace(/\./g, '-').replace(' ', 'T');
      return {
        ticket: g('ticket') || `${tm}${g('sym')}${g('pr')}${i}`,
        time: tm,
        symbol: g('sym'),
        type: g('type'),
        volume: num(g('vol')),
        profit: num(g('pr')),
        entry: num(g('en')),
        exit: num(g('ex')),
        sl: num(g('sl')),
        tp: num(g('tp')),
      };
    })
    .filter((x) => /buy|sell|long|short/i.test(x.type));
}

/**
 * Parses MetaTrader 4 / MetaTrader 5 HTML Statement / Trade History Report files.
 */
export function parseHtmlStatementTrades(htmlText: string): RawBrokerTrade[] {
  if (!htmlText || typeof DOMParser === 'undefined') return [];
  const doc = new DOMParser().parseFromString(htmlText, 'text/html');
  const rows = Array.from(doc.querySelectorAll('tr'));
  if (!rows.length) return [];

  const num = (x: string) => parseFloat(String(x || '').replace(/[\s\u00a0]/g, '').replace(',', '.')) || 0;

  interface HeaderCols {
    ticket: number;
    time: number;
    closeTime: number;
    sym: number;
    type: number;
    vol: number;
    entry: number;
    exit: number;
    sl: number;
    tp: number;
    profit: number;
    minLen: number;
  }

  let cols: HeaderCols | null = null;
  const out: RawBrokerTrade[] = [];

  for (let ri = 0; ri < rows.length; ri++) {
    const cells = Array.from(rows[ri].querySelectorAll('th, td')).map((el) =>
      (el.textContent || '').replace(/\u00a0/g, ' ').trim()
    );
    if (cells.length < 5) continue;

    const lower = cells.map((c) => c.toLowerCase());
    const hasSymHeader = lower.some((c) => /^(symbol|item|pair|instrument)$/.test(c));
    const hasProfitHeader = lower.some((c) => /^(profit|pnl|p&l)$/.test(c));
    const hasTypeHeader = lower.some((c) => /^(type|side)$/.test(c));

    if (hasSymHeader && hasProfitHeader && hasTypeHeader) {
      const findIdx = (re: RegExp, from = 0) => {
        for (let i = from; i < lower.length; i++) {
          if (re.test(lower[i])) return i;
        }
        return -1;
      };
      const firstTime = findIdx(/open.*time|^time$/);
      const explicitCloseTime = findIdx(/close.*time/);
      const secondTime = explicitCloseTime >= 0 ? explicitCloseTime : firstTime >= 0 ? findIdx(/^time$/, firstTime + 1) : -1;

      const firstPrice = findIdx(/open.*price|^price$/);
      const explicitClosePrice = findIdx(/close.*price/);
      const secondPrice = explicitClosePrice >= 0 ? explicitClosePrice : firstPrice >= 0 ? findIdx(/^price$/, firstPrice + 1) : -1;

      cols = {
        ticket: findIdx(/ticket|position|deal|order/),
        time: firstTime,
        closeTime: secondTime >= 0 ? secondTime : firstTime,
        sym: findIdx(/^(symbol|item|pair|instrument)$/),
        type: findIdx(/^(type|side)$/),
        vol: findIdx(/volume|size|lot|qty/),
        entry: firstPrice,
        exit: secondPrice,
        sl: findIdx(/^s\/l|stop/),
        tp: findIdx(/^t\/p|take/),
        profit: findIdx(/^(profit|pnl|p&l)$/),
        minLen: Math.max(findIdx(/^(symbol|item|pair|instrument)$/), findIdx(/^(profit|pnl|p&l)$/)) + 1,
      };
      continue;
    }

    if (!cols || cells.length < cols.minLen) continue;

    const typeVal = cols.type >= 0 ? cells[cols.type] || '' : '';
    const symVal = cols.sym >= 0 ? cells[cols.sym] || '' : '';
    if (!symVal || !/^(buy|sell|long|short)(\s|$)/i.test(typeVal)) continue;

    const rawTime = cols.closeTime >= 0 ? cells[cols.closeTime] || '' : cols.time >= 0 ? cells[cols.time] || '' : '';
    const tm = rawTime.replace(/\./g, '-').replace(' ', 'T');
    const profit = num(cols.profit >= 0 ? cells[cols.profit] : '0');
    const ticket = (cols.ticket >= 0 ? cells[cols.ticket] : '') || `${tm}-${symVal}-${profit}-${ri}`;

    out.push({
      ticket,
      time: tm,
      symbol: symVal.toUpperCase(),
      type: typeVal,
      volume: num(cols.vol >= 0 ? cells[cols.vol] : '0'),
      profit,
      entry: cols.entry >= 0 ? num(cells[cols.entry]) : undefined,
      exit: cols.exit >= 0 ? num(cells[cols.exit]) : undefined,
      sl: cols.sl >= 0 ? num(cells[cols.sl]) : undefined,
      tp: cols.tp >= 0 ? num(cells[cols.tp]) : undefined,
    });
  }

  return out;
}

export function parseBrokerStatementFile(
  content: string,
  filename = ''
): { format: 'html' | 'csv'; trades: RawBrokerTrade[] } {
  const looksHtml =
    /\.html?$/i.test(filename) ||
    /^\s*</.test(content) ||
    /<table[\s>]/i.test(content);
  if (looksHtml) {
    return { format: 'html', trades: parseHtmlStatementTrades(content) };
  }
  return { format: 'csv', trades: parseCsvTrades(content) };
}

export function filterDuplicateTrades(
  incoming: Trade[],
  existing: Trade[]
): { unique: Trade[]; skippedCount: number } {
  const seenTickets = new Set<string>();
  const seenFingerprints = new Set<string>();

  const fingerprint = (t: Trade) =>
    `${t.date}|${t.sym.toUpperCase()}|${t.dir}|${Number(t.pnl).toFixed(2)}|${Number(t.lot).toFixed(2)}`;

  for (const t of existing) {
    if (t.bid && t.bid.trim()) seenTickets.add(t.bid.trim().toLowerCase());
    seenFingerprints.add(fingerprint(t));
  }

  const unique: Trade[] = [];
  let skippedCount = 0;

  for (const t of incoming) {
    const bidKey = t.bid?.trim().toLowerCase();
    const fp = fingerprint(t);
    if ((bidKey && seenTickets.has(bidKey)) || (!bidKey && seenFingerprints.has(fp))) {
      skippedCount++;
      continue;
    }
    if (bidKey) seenTickets.add(bidKey);
    seenFingerprints.add(fp);
    unique.push(t);
  }

  return { unique, skippedCount };
}

export function mapRawTradeToTrade(r: RawBrokerTrade, idSeed = Date.now()): Trade {
  const buy = /buy|long/i.test(r.type);
  const e = +(r.entry || 0);
  const x = +(r.exit || 0);
  const sl = +(r.sl || 0);
  const tp = +(r.tp || 0);
  const risk = Math.abs(e - sl);
  const rr = risk && tp ? +(Math.abs(tp - e) / risk).toFixed(1) : 0;
  const t = String(r.time || '');
  const d = t.slice(0, 10);
  const h = +t.slice(11, 13) || 12;

  return {
    id: idSeed + Math.floor(Math.random() * 1e6),
    bid: String(r.ticket),
    src: 'broker',
    sym: String(r.symbol || '').toUpperCase(),
    dir: buy ? 'Buy' : 'Sell',
    date: /^\d{4}-\d\d-\d\d$/.test(d) ? d : todayIso(),
    entry: e || '–',
    exit: x || '–',
    sl: sl || '–',
    tp: tp || '–',
    pnl: +r.profit || 0,
    rr,
    lot: +r.volume || 0,
    sess: h < 7 ? 'Asia' : h < 12 ? 'London' : 'New York',
    emo: 'Disciplined',
    conf: [],
    strat: 'Unassigned',
    note: '',
    imgs: [],
    shot: null,
    f: {},
  };
}
