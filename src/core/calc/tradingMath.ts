import type {
  AppSettings,
  CurrencyCode,
  PlanId,
  Trade,
  TradingAccount,
} from '../types/journal';

export const CURRENCY_SYMBOL: Record<CurrencyCode, string> = {
  USD: '$',
  IDR: 'Rp',
  EUR: '€',
  JPY: '¥',
  GBP: '£',
};

export const todayIso = (d = new Date()): string =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

export const sum = (arr: number[]): number => arr.reduce((a, b) => a + b, 0);

export const formatMoneySigned = (v: number, cur: CurrencyCode): string =>
  `${v < 0 ? '-' : '+'}${CURRENCY_SYMBOL[cur]}${Math.abs(v).toLocaleString('en-US')}`;

export const formatMoneySigned2 = (v: number, cur: CurrencyCode): string =>
  `${v < 0 ? '-' : '+'}${CURRENCY_SYMBOL[cur]}${Math.abs(v).toLocaleString('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;

export const formatAmount = (v: number, cur: CurrencyCode): string =>
  `${CURRENCY_SYMBOL[cur]}${v.toLocaleString('en-US')}`;

export const formatTradeDate = (isoDate: string, df?: string): string => {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec((isoDate || '').trim());
  if (!m) return isoDate || '–';
  const [, y, mo, d] = m;
  if (df === 'DD/MM/YYYY') return `${d}/${mo}/${y}`;
  if (df === 'MM/DD/YYYY') return `${mo}/${d}/${y}`;
  return `${y}-${mo}-${d}`;
};

export const formatDateTimeInTz = (
  ms: number,
  tz?: string,
  lang: 'id' | 'en' = 'id',
  includeTime = false
): string => {
  const locale = lang === 'en' ? 'en-US' : 'id-ID';
  const opts: Intl.DateTimeFormatOptions = includeTime
    ? { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' }
    : { day: '2-digit', month: 'short', year: 'numeric' };
  try {
    return new Intl.DateTimeFormat(locale, {
      ...opts,
      ...(tz ? { timeZone: tz } : {}),
    }).format(new Date(ms));
  } catch {
    return new Intl.DateTimeFormat(locale, opts).format(new Date(ms));
  }
};

export interface AccountStats {
  tot: number;
  wr: number;
  n: number;
  w: number;
  l: number;
  bw: number;
  bl: number;
  pf: string;
  rr: string;
  dd: number;
  eq: number;
  aw: number;
  al: number;
}

export function calcAccountStats(trades: Trade[], startingBalance: number): AccountStats {
  const w = trades.filter((x) => x.pnl > 0);
  const l = trades.filter((x) => x.pnl < 0);
  const tot = sum(trades.map((x) => x.pnl));
  let eq = startingBalance;
  let pk = eq;
  let dd = 0;

  trades
    .slice()
    .sort((a, b) => a.date.localeCompare(b.date) || a.id - b.id)
    .forEach((x) => {
      eq += x.pnl;
      pk = Math.max(pk, eq);
      dd = Math.max(dd, pk - eq);
    });

  return {
    tot,
    wr: trades.length ? Math.round((w.length / trades.length) * 100) : 0,
    n: trades.length,
    w: w.length,
    l: l.length,
    bw: trades.length ? Math.max(0, ...trades.map((x) => x.pnl)) : 0,
    bl: trades.length ? Math.min(0, ...trades.map((x) => x.pnl)) : 0,
    pf: l.length
      ? (sum(w.map((x) => x.pnl)) / Math.abs(sum(l.map((x) => x.pnl)))).toFixed(2)
      : '–',
    rr: trades.length
      ? (sum(trades.map((x) => Math.abs(x.rr))) / trades.length).toFixed(1)
      : '0',
    dd,
    eq: startingBalance + tot,
    aw: w.length ? Math.round(sum(w.map((x) => x.pnl)) / w.length) : 0,
    al: l.length ? Math.round(sum(l.map((x) => x.pnl)) / l.length) : 0,
  };
}

export const getLatestTradeDate = (trades: Trade[]): string =>
  trades.map((x) => x.date).sort().pop() || todayIso();

export const calcWeeklyPnl = (trades: Trade[]): number => {
  const latest = getLatestTradeDate(trades);
  return sum(
    trades
      .filter((x) => (new Date(latest).getTime() - new Date(x.date).getTime()) / 864e5 < 7)
      .map((x) => x.pnl)
  );
};

export const calcMonthlyPnl = (trades: Trade[]): number => {
  const latest = getLatestTradeDate(trades);
  return sum(trades.filter((x) => x.date.slice(0, 7) === latest.slice(0, 7)).map((x) => x.pnl));
};

export interface DrawdownInfo {
  A: TradingAccount;
  ty: 'static' | 'trailing';
  tg: number;
  eq: number;
  pk: number;
  floor: number;
  left: number;
  used: number;
  pct: number;
  profit: number;
  tp: number;
  dday: string;
  dl: number;
  dd2: number;
  dused: number;
  dpct: number;
}

export function calcDrawdownInfo(account: TradingAccount): DrawdownInfo {
  const ty = account.ddType || 'static';
  const tg = account.target || 0;
  const sorted = account.t
    .slice()
    .sort((a, b) => a.date.localeCompare(b.date) || a.id - b.id);
  let eq = account.bal;
  let pk = eq;
  sorted.forEach((x) => {
    eq += x.pnl;
    pk = Math.max(pk, eq);
  });

  const floor = ty === 'trailing' ? Math.min(pk - account.dd, account.bal) : account.bal - account.dd;
  const left = eq - floor;
  const used = Math.max(0, account.dd - left);
  const pct = account.dd ? used / account.dd : 0;
  const profit = eq - account.bal;
  const tp = tg ? profit / tg : 0;

  const dday = getLatestTradeDate(account.t);
  const dl = sum(account.t.filter((x) => x.date === dday).map((x) => x.pnl));
  const dd2 = account.ddd || 0;
  const dused = Math.max(0, -dl);
  const dpct = dd2 ? dused / dd2 : 0;

  return {
    A: account,
    ty,
    tg,
    eq,
    pk,
    floor,
    left,
    used,
    pct,
    profit,
    tp,
    dday,
    dl,
    dd2,
    dused,
    dpct,
  };
}

export type AlertBanner = ['rd' | 'yl' | 'gn', string];

export function buildRiskAlerts(
  account: TradingAccount,
  cur: CurrencyCode,
  L: (id: string, en: string) => string,
  notif: { dd: number; tg: number } = { dd: 1, tg: 1 }
): AlertBanner[] {
  const d = calcDrawdownInfo(account);
  const out: AlertBanner[] = [];
  const fa = (v: number) => formatAmount(v, cur);

  if (notif.dd) {
    if (d.A.dd && d.pct > 0) {
      if (d.left <= 0) {
        out.push([
          'rd',
          L(
            `Max drawdown terlampaui (${fa(Math.round(d.floor))}). Hentikan eksekusi dan evaluasi posisi.`,
            `Max drawdown breached (${fa(Math.round(d.floor))}). Halt execution and review exposure.`
          ),
        ]);
      } else if (d.pct >= 0.8) {
        out.push([
          'rd',
          L(
            `Mendekati batas max drawdown: sisa ${fa(Math.round(d.left))} (${Math.round((1 - d.pct) * 100)}%). Turunkan risiko per trade.`,
            `Approaching max drawdown limit: ${fa(Math.round(d.left))} remaining (${Math.round((1 - d.pct) * 100)}%). Reduce risk per trade.`
          ),
        ]);
      } else if (d.pct >= 0.5) {
        out.push([
          'yl',
          L(
            `Penggunaan max drawdown ${Math.round(d.pct * 100)}%. Batasi eksposur dan pilih setup A+.`,
            `Max drawdown ${Math.round(d.pct * 100)}% used. Tighten exposure and prioritize A+ setups.`
          ),
        ]);
      }
    }

    if (d.dd2 && d.dpct > 0) {
      if (d.dpct >= 1) {
        out.push([
          'rd',
          L(
            `Batas daily drawdown (${fa(d.dd2)}) tercapai. Hentikan transaksi hingga sesi berikutnya.`,
            `Daily drawdown limit (${fa(d.dd2)}) reached. Pause trading until next session.`
          ),
        ]);
      } else if (d.dpct >= 0.8) {
        out.push([
          'rd',
          L(
            `Daily drawdown terpakai ${Math.round(d.dpct * 100)}%. Kurangi ukuran posisi.`,
            `Daily drawdown ${Math.round(d.dpct * 100)}% used. Scale down position size.`
          ),
        ]);
      }
    }
  }

  if (notif.tg && d.tg && d.profit > 0) {
    if (d.tp >= 1) {
      out.push([
        'gn',
        L(
          `Target profit tercapai (${fa(d.tg)}). Pertimbangkan mengunci hasil ekuitas.`,
          `Profit target reached (${fa(d.tg)}). Consider locking in realized gains.`
        ),
      ]);
    } else if (d.tp >= 0.9) {
      out.push([
        'gn',
        L(
          `Sisa ${fa(Math.round(d.tg - d.profit))} menuju target profit.`,
          `${fa(Math.round(d.tg - d.profit))} remaining to profit target.`
        ),
      ]);
    } else if (d.tp >= 0.5) {
      out.push([
        'gn',
        L(
          `Progres target profit ${Math.round(d.tp * 100)}% tercapai.`,
          `${Math.round(d.tp * 100)}% of profit target achieved.`
        ),
      ]);
    }
  }

  return out;
}

export function calcAccountStatus(account: TradingAccount): {
  eq: number;
  pnl: number;
  st: 'ACTIVE' | 'BREACH' | 'PASSED' | 'ERROR';
  sd: string;
} {
  const t = account.t.slice().sort((x, y) => x.date.localeCompare(y.date));
  const pnl = sum(t.map((x) => x.pnl));
  let eq = account.bal;
  let pk = eq;
  t.forEach((x) => {
    eq += x.pnl;
    pk = Math.max(pk, eq);
  });
  const fl = account.ddType === 'trailing' ? Math.min(pk - account.dd, account.bal) : account.bal - account.dd;
  const st =
    account.br && account.br.err
      ? 'ERROR'
      : account.dd && eq <= fl
        ? 'BREACH'
        : account.target && pnl >= account.target
          ? 'PASSED'
          : 'ACTIVE';
  let sd = '–';
  if (t.length) {
    const d = new Date(`${t[0].date}T00:00:00`);
    sd = Number.isNaN(d.getTime())
      ? t[0].date
      : d.toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric' });
  }
  return { eq, pnl, st, sd };
}

export function calcRMultiple(x: Trade): number {
  const e = parseFloat(String(x.entry));
  const o = parseFloat(String(x.exit));
  const s = parseFloat(String(x.sl));
  const buy = x.dir === 'Buy';
  if ([e, o, s].every(Number.isFinite)) {
    const risk = buy ? e - s : s - e;
    if (risk > 0) {
      const r = buy ? (o - e) / risk : (e - o) / risk;
      if (Number.isFinite(r) && Math.abs(r) < 1000) return r;
    }
  }
  return x.pnl > 0 ? +x.rr || 0 : x.pnl < 0 ? -1 : 0;
}

export interface ScoreIndexResult {
  ax: [string, number, string][];
  tot: number;
}

export function calcScoreIndex(trades: Trade[], startingBalance: number): ScoreIndexResult {
  const bal = startingBalance || 1;
  const n = trades.length;
  const cp = (v: number) => Math.max(0, Math.min(100, Number.isFinite(v) ? v : 0));
  const s = calcAccountStats(trades, bal);

  const days: Record<string, number> = {};
  trades.forEach((x) => {
    days[x.date] = (days[x.date] || 0) + x.pnl;
  });
  const dv = Object.values(days);
  const dn = dv.length || 1;
  const winDays = (dv.filter((v) => v > 0).length / dn) * 100;
  const ret = (s.tot / bal) * 100;
  const ddp = (s.dd / bal) * 100;
  const calmar = s.dd > 0 ? ret / ddp : ret > 0 ? 3 : 0;
  const wr = n ? (trades.filter((x) => x.pnl > 0).length / n) * 100 : 0;
  const rrs = trades.filter((x) => x.pnl > 0 && +x.rr).map((x) => Math.abs(+x.rr));
  const avgRR = rrs.length ? sum(rrs) / rrs.length : 0;
  const slN = trades.filter((x) => {
    const v = parseFloat(String(x.sl));
    return !Number.isNaN(v) && v !== 0;
  }).length;
  const dr = ((sum(dv) / dn) / bal) * 100;

  const ax: [string, number, string][] = [
    ['Consistency', cp(winDays), `${winDays.toFixed(0)}% hari profit`],
    ['Calmar Ratio', cp((calmar / 3) * 100), calmar.toFixed(2)],
    ['Trades', cp((n / 50) * 100), `${n} / 50`],
    ['SL usage', cp(n ? (slN / n) * 100 : 0), `${slN} / ${n} trade`],
    ['WR', cp(wr), `${wr.toFixed(0)}%`],
    ['RR', cp((avgRR / 3) * 100), `${avgRR.toFixed(2)}R`],
    ['Daily Return', cp((dr / 0.5) * 100), `${dr >= 0 ? '+' : ''}${dr.toFixed(2)}%/hari`],
  ];

  return {
    ax,
    tot: sum(ax.map((a) => a[1])) / ax.length,
  };
}

export interface StrategyGroup {
  n: string;
  a: Trade[];
  s: AccountStats;
  cf: string[];
}

export function groupTradesByStrategy(trades: Trade[]): StrategyGroup[] {
  const m: Record<string, Trade[]> = {};
  trades.forEach((x) => {
    const k = x.strat || 'Unassigned';
    (m[k] = m[k] || []).push(x);
  });

  return Object.entries(m)
    .map(([n, a]) => {
      const cf: Record<string, number> = {};
      a.forEach((x) => x.conf.forEach((c) => (cf[c] = (cf[c] || 0) + 1)));
      return {
        n,
        a,
        s: calcAccountStats(a, 10000),
        cf: Object.entries(cf)
          .sort((p, q) => q[1] - p[1])
          .slice(0, 3)
          .map((z) => z[0]),
      };
    })
    .sort((p, q) => q.s.tot - p.s.tot);
}

export function groupPnlByField(trades: Trade[], key: 'sess' | 'sym' | 'emo' | 'conf', multi = false): [string, number][] {
  const m: Record<string, number> = {};
  trades.forEach((x) => {
    const vals = multi ? (x[key] as string[]) : [String(x[key] || 'Unassigned')];
    vals.forEach((g) => {
      if (!g) return;
      m[g] = (m[g] || 0) + x.pnl;
    });
  });
  return Object.entries(m).sort((a, b) => b[1] - a[1]);
}

export function calcPsychologyCorrelation(trades: Trade[]) {
  const discTrades = trades.filter((x) => {
    const e = (x.emo || '').toLowerCase();
    return e.includes('disciplined') || e.includes('calm') || e.includes('patient') || e.includes('focused');
  });
  const emoTrades = trades.filter((x) => !discTrades.includes(x));
  const dWr = discTrades.length
    ? Math.round((discTrades.filter((x) => x.pnl > 0).length / discTrades.length) * 100)
    : 0;
  const eWr = emoTrades.length
    ? Math.round((emoTrades.filter((x) => x.pnl > 0).length / emoTrades.length) * 100)
    : 0;
  const dPnl = sum(discTrades.map((x) => x.pnl));
  const ePnl = sum(emoTrades.map((x) => x.pnl));

  return { discTrades, emoTrades, dWr, eWr, dPnl, ePnl };
}

export const TRIAL_DAYS = 14;
export const FREE_ACCOUNT_LIMIT = 1;
export const PLUS_ACCOUNT_LIMIT = 3;
export const FREE_STRATEGY_LIMIT = 5;
const PLAN_RANK: Record<PlanId, number> = { free: 0, plus: 1, pro: 2 };

export const calcTrialDaysLeft = (trialEndsAtMs: number): number => {
  if (!trialEndsAtMs || trialEndsAtMs <= Date.now()) return 0;
  return Math.max(1, Math.ceil((trialEndsAtMs - Date.now()) / (24 * 60 * 60 * 1000)));
};

export const hasPlanAccess = (settings: AppSettings, minPlan: PlanId): boolean =>
  (PLAN_RANK[settings.plan] || 0) >= (PLAN_RANK[minPlan] || 0);

export const getAccountLimit = (plan: PlanId): number => {
  if (plan === 'pro') return Number.POSITIVE_INFINITY;
  if (plan === 'plus') return PLUS_ACCOUNT_LIMIT;
  return FREE_ACCOUNT_LIMIT;
};

export const canCreateMoreAccounts = (plan: PlanId, currentAccountCount: number): boolean =>
  currentAccountCount < getAccountLimit(plan);

export type PeriodFilter = '7d' | '30d' | 'month' | 'all';

export function filterTradesByPeriod(trades: Trade[], period: PeriodFilter): Trade[] {
  if (period === 'all') return trades;
  const now = new Date();
  const todayStr = todayIso(now);
  if (period === 'month') {
    const ym = todayStr.slice(0, 7);
    return trades.filter((t) => t.date.slice(0, 7) === ym);
  }
  const days = period === '7d' ? 7 : 30;
  const cutoff = new Date(now);
  cutoff.setDate(cutoff.getDate() - (days - 1));
  const cutoffStr = todayIso(cutoff);
  return trades.filter((t) => t.date >= cutoffStr);
}

export function calcPlannedRR(
  entry: number | string,
  sl: number | string,
  tp: number | string
): number | null {
  const parse = (v: number | string) => {
    const s = String(v ?? '').trim().replace(',', '.');
    if (!s) return NaN;
    return parseFloat(s);
  };
  const e = parse(entry);
  const s = parse(sl);
  const t = parse(tp);
  if (!Number.isFinite(e) || !Number.isFinite(s) || !Number.isFinite(t)) return null;
  const risk = Math.abs(e - s);
  const reward = Math.abs(t - e);
  if (risk <= 0 || reward <= 0) return null;
  return +(reward / risk).toFixed(2);
}
