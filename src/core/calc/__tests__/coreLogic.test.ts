// @vitest-environment jsdom
import { beforeEach, describe, expect, it } from 'vitest';
import {
  buildRiskAlerts,
  calcAccountStats,
  calcDrawdownInfo,
  calcPlannedRR,
  calcPsychologyCorrelation,
  calcRMultiple,
  calcScoreIndex,
  canCreateMoreAccounts,
  filterTradesByPeriod,
  getAccountLimit,
  hasPlanAccess,
  todayIso,
} from '../tradingMath';
import { parseIndonesianWordsToNumber, parseVoiceTradeTranscript } from '../voiceParser';
import {
  filterDuplicateTrades,
  mapRawTradeToTrade,
  parseBrokerStatementFile,
  parseCsvTrades,
  parseHtmlStatementTrades,
} from '../csvParser';
import { getStorageUsageInfo, loadJournalData, normalizeLegacyNotes } from '../../storage/localStorageAdapter';
import {
  calcPasswordStrength,
  formatInvoiceNumber,
  validatePromoDiscount,
} from '../billingHelpers';
import { getStudioBackdrops } from '../../../features/certificate/videoStudioCanvas';
import type { AppSettings, Trade, TradingAccount } from '../../types/journal';

function makeTrade(overrides: Partial<Trade> = {}): Trade {
  return {
    id: 1,
    sym: 'XAUUSD',
    dir: 'Buy',
    date: '2026-04-01',
    entry: 2750,
    exit: 2770,
    sl: 2740,
    tp: 2770,
    pnl: 200,
    rr: 2,
    lot: 0.1,
    sess: 'London',
    emo: 'Confident',
    conf: ['Trendline'],
    strat: 'Breakout',
    note: '',
    imgs: [],
    ...overrides,
  };
}

describe('tradingMath', () => {
  it('computes account stats accurately', () => {
    const trades: Trade[] = [
      makeTrade({ id: 1, date: '2026-04-01', pnl: 300, rr: 2.5 }),
      makeTrade({ id: 2, date: '2026-04-02', pnl: -100, rr: 1 }),
      makeTrade({ id: 3, date: '2026-04-03', pnl: 200, rr: 2 }),
    ];
    const st = calcAccountStats(trades, 10000);
    expect(st.tot).toBe(400);
    expect(st.n).toBe(3);
    expect(st.w).toBe(2);
    expect(st.l).toBe(1);
    expect(st.wr).toBe(67);
    expect(st.pf).toBe('5.00');
    expect(st.bw).toBe(300);
    expect(st.bl).toBe(-100);
    expect(st.dd).toBe(100);
    expect(st.eq).toBe(10400);
  });

  it('calculates trailing vs static drawdown and risk alerts', () => {
    const trailingAcc: TradingAccount = {
      bal: 10000,
      dd: 1000,
      ddd: 500,
      type: 'Funded Account',
      ddType: 'trailing',
      target: 1000,
      t: [
        makeTrade({ id: 1, date: '2026-04-01', pnl: 600 }),
        makeTrade({ id: 2, date: '2026-04-02', pnl: -800 }),
      ],
    };
    const dd = calcDrawdownInfo(trailingAcc);
    expect(dd.ty).toBe('trailing');
    expect(dd.pk).toBe(10600);
    expect(dd.eq).toBe(9800);
    expect(dd.floor).toBe(9600);
    expect(dd.used).toBe(800);

    const staticAcc: TradingAccount = {
      ...trailingAcc,
      ddType: 'static',
      target: 500,
      t: [makeTrade({ id: 1, date: '2026-04-01', pnl: 600 })],
    };
    const alerts = buildRiskAlerts(staticAcc, 'USD', (id) => id, { dd: 1, tg: 1 });
    expect(alerts.some((a) => a[0] === 'gn')).toBe(true);
  });

  it('computes R-multiple, Score Index, Psychology correlation, and plan access', () => {
    const tWin = makeTrade({ pnl: 200, sl: 2740, entry: 2750, tp: 2770, emo: 'Calm' });
    const tLoss = makeTrade({ id: 2, pnl: -150, emo: 'FOMO' });
    expect(calcRMultiple(tWin)).toBe(2);

    const score = calcScoreIndex([tWin, tLoss], 10000);
    expect(score.ax).toHaveLength(7);
    expect(score.tot).toBeGreaterThan(0);
    expect(score.tot).toBeLessThanOrEqual(100);

    const psy = calcPsychologyCorrelation([tWin, tLoss]);
    expect(psy.discTrades).toHaveLength(1);
    expect(psy.emoTrades).toHaveLength(1);
    expect(psy.dWr).toBe(100);
    expect(psy.eWr).toBe(0);

    const freeSettings: AppSettings = {
      dir: 'Buy',
      sess: 'London',
      emo: 'Calm',
      start: 'dashboard',
      hide: 0,
      tz: 'auto',
      df: 'YMD',
      plan: 'free',
      bill: 'month',
      since: Date.now(),
      nt: { dd: 1, tg: 1, cf: 1 },
    };
    expect(hasPlanAccess(freeSettings, 'free')).toBe(true);
    expect(hasPlanAccess(freeSettings, 'plus')).toBe(false);
    expect(hasPlanAccess(freeSettings, 'pro')).toBe(false);
    expect(getAccountLimit('free')).toBe(1);
    expect(canCreateMoreAccounts('free', 1)).toBe(false);

    const plusSettings: AppSettings = {
      ...freeSettings,
      plan: 'plus',
    };
    expect(hasPlanAccess(plusSettings, 'free')).toBe(true);
    expect(hasPlanAccess(plusSettings, 'plus')).toBe(true);
    expect(hasPlanAccess(plusSettings, 'pro')).toBe(false);
    expect(getAccountLimit('plus')).toBe(3);
    expect(canCreateMoreAccounts('plus', 2)).toBe(true);
    expect(canCreateMoreAccounts('plus', 3)).toBe(false);
    expect(canCreateMoreAccounts('pro', 99)).toBe(true);
  });
});

describe('voiceParser', () => {
  it('parses Indonesian number words including decimals and thousands', () => {
    expect(parseIndonesianWordsToNumber('dua ribu tujuh ratus lima puluh')).toBe(2750);
    expect(parseIndonesianWordsToNumber('nol koma satu')).toBe(0.1);
    expect(parseIndonesianWordsToNumber('seratus lima puluh')).toBe(150);
    expect(parseIndonesianWordsToNumber('2750.5')).toBe(2750.5);
  });

  it('parses full Indonesian voice trade transcripts', () => {
    const parsed = parseVoiceTradeTranscript(
      'Buy emas satu lot di dua ribu tujuh ratus lima puluh tp dua ribu delapan ratus sl dua ribu tujuh ratus empat puluh profit seratus lima puluh dollar'
    );
    expect(parsed.dir).toBe('Buy');
    expect(parsed.sym).toBe('XAUUSD');
    expect(parsed.lot).toBe('1');
    expect(parsed.entry).toBe('2750');
    expect(parsed.tp).toBe('2800');
    expect(parsed.sl).toBe('2740');
    expect(parsed.pnl).toBe('150');
  });
});

describe('csvParser', () => {
  it('parses broker CSV rows and maps them to Trade objects', () => {
    const csv = [
      'Ticket,Time,Symbol,Type,Volume,Open Price,Close Price,S/L,T/P,Profit',
      '9001,2026.04.05 14:30,XAUUSD,Buy,0.50,2700.0,2710.0,2695.0,2710.0,500.00',
      '9002,2026.04.05 16:00,EURUSD,Balance,0,0,0,0,0,1000',
    ].join('\n');

    const rows = parseCsvTrades(csv);
    expect(rows).toHaveLength(1);
    expect(rows[0].ticket).toBe('9001');
    expect(rows[0].profit).toBe(500);

    const mapped = mapRawTradeToTrade(rows[0], 100);
    expect(mapped.sym).toBe('XAUUSD');
    expect(mapped.dir).toBe('Buy');
    expect(mapped.date).toBe('2026-04-05');
    expect(mapped.pnl).toBe(500);
    expect(mapped.rr).toBe(2);
    expect(mapped.src).toBe('broker');
  });
});

describe('localStorageAdapter', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it('normalizes legacy notes and sanitizes rich HTML', () => {
    const normalized = normalizeLegacyNotes([
      {
        id: 7,
        title: 'London Review',
        body: 'Good discipline',
        bodyHtml: '<p>Checklist<script>alert(1)</script></p>',
        tags: ['TP', 'REVIEW'],
        pin: 1,
        cm: [{ t: 'Keep going', ts: 1000 }],
      },
    ]);
    expect(normalized).toHaveLength(1);
    expect(normalized[0].bodyHtml).toContain('<p>Checklist</p>');
    expect(normalized[0].bodyHtml).not.toContain('<script>');
    expect(normalized[0].pin).toBe(1);
  });

  it('loads default journal data and preserves legacy rtj_v3 keys', () => {
    const fresh = loadJournalData();
    expect(fresh.acc).toBe('My Account');
    expect(fresh.cur).toBe('USD');

    localStorage.setItem(
      'rtj_v3',
      JSON.stringify({
        acc: 'Prop 50K',
        cur: 'IDR',
        ACC: {
          'Prop 50K': {
            bal: 50000,
            dd: 8,
            type: 'Funded Account',
            ddType: 'trailing',
            target: 4000,
            t: [],
          },
        },
        notes: [],
        news: {},
        rules: {},
        psy: [],
      })
    );
    const loaded = loadJournalData();
    expect(loaded.acc).toBe('Prop 50K');
    expect(loaded.cur).toBe('IDR');
    expect(loaded.ACC['Prop 50K'].bal).toBe(50000);
  });
});

describe('Phase 1.5 UX helpers', () => {
  it('computes Planned R:R accurately and ignores incomplete/zero inputs', () => {
    expect(calcPlannedRR(2700, 2690, 2725)).toBe(2.5);
    expect(calcPlannedRR('1,0850', '1,0870', '1,0800')).toBe(2.5);
    expect(calcPlannedRR(2700, 2700, 2720)).toBeNull();
    expect(calcPlannedRR('', 2690, 2725)).toBeNull();
  });

  it('filters trades by 7d, 30d, and all periods accurately', () => {
    const daysAgo = (days: number) => {
      const d = new Date();
      d.setDate(d.getDate() - days);
      return todayIso(d);
    };
    const tradesFixture: Trade[] = [
      makeTrade({ id: 1, date: daysAgo(25), pnl: 300 }),
      makeTrade({ id: 2, date: daysAgo(15), pnl: -120, sym: 'EURUSD', dir: 'Sell' }),
      makeTrade({ id: 3, date: daysAgo(4), pnl: 450 }),
      makeTrade({ id: 4, date: daysAgo(1), pnl: 200 }),
      makeTrade({ id: 5, date: todayIso(), pnl: 640 }),
    ];

    const all = filterTradesByPeriod(tradesFixture, 'all');
    const last7 = filterTradesByPeriod(tradesFixture, '7d');
    const last30 = filterTradesByPeriod(tradesFixture, '30d');
    expect(all).toHaveLength(5);
    expect(last30).toHaveLength(5);
    expect(last7).toHaveLength(3);
    expect(last7.some((t) => t.date === todayIso())).toBe(true);
  });
});

describe('Phase 1 Optimization: HTML Statement, Deduplication & Media Adapter', () => {
  it('parses MT4/MT5 HTML statement tables and skips non-trade Balance rows', () => {
    const mt4Html = `
      <html><body>
        <table>
          <tr>
            <th>Ticket</th><th>Open Time</th><th>Type</th><th>Size</th><th>Item</th>
            <th>Price</th><th>S/L</th><th>T/P</th><th>Close Time</th><th>Price</th><th>Profit</th>
          </tr>
          <tr>
            <td>1001</td><td>2026.05.01 09:00</td><td>balance</td><td></td><td>Deposit</td>
            <td></td><td></td><td></td><td></td><td></td><td>10000.00</td>
          </tr>
          <tr>
            <td>1002</td><td>2026.05.02 10:15</td><td>buy</td><td>0.50</td><td>xauusd</td>
            <td>2710.0</td><td>2700.0</td><td>2730.0</td><td>2026.05.02 14:20</td><td>2730.0</td><td>1000.00</td>
          </tr>
          <tr>
            <td>1003</td><td>2026.05.03 13:00</td><td>sell</td><td>1.00</td><td>EURUSD</td>
            <td>1.0900</td><td>1.0920</td><td>1.0860</td><td>2026.05.03 15:10</td><td>1.0920</td><td>-200.00</td>
          </tr>
        </table>
      </body></html>
    `;

    const parsed = parseHtmlStatementTrades(mt4Html);
    expect(parsed).toHaveLength(2);
    expect(parsed[0].ticket).toBe('1002');
    expect(parsed[0].symbol).toBe('XAUUSD');
    expect(parsed[0].entry).toBe(2710);
    expect(parsed[0].exit).toBe(2730);
    expect(parsed[0].profit).toBe(1000);
    expect(parsed[1].type).toBe('sell');
    expect(parsed[1].profit).toBe(-200);

    const autoDetected = parseBrokerStatementFile(mt4Html, 'DetailedStatement.htm');
    expect(autoDetected.format).toBe('html');
    expect(autoDetected.trades).toHaveLength(2);
  });

  it('deduplicates repeated ticket IDs on re-import in O(N)', () => {
    const existing = [makeTrade({ id: 1, bid: 'TK-900', sym: 'XAUUSD', pnl: 300 })];
    const incoming = [
      makeTrade({ id: 2, bid: 'TK-900', sym: 'XAUUSD', pnl: 300 }),
      makeTrade({ id: 3, bid: 'TK-901', sym: 'EURUSD', pnl: 150 }),
      makeTrade({ id: 4, bid: 'TK-901', sym: 'EURUSD', pnl: 150 }),
    ];

    const res = filterDuplicateTrades(incoming, existing);
    expect(res.unique).toHaveLength(1);
    expect(res.unique[0].bid).toBe('TK-901');
    expect(res.skippedCount).toBe(2);
  });

  it('provides WebP poster URLs in getStudioBackdrops and valid storage quota metrics', () => {
    const catalog = getStudioBackdrops();
    expect(catalog.images).toHaveLength(4);
    expect(catalog.videos).toHaveLength(22);
    expect(catalog.images[0].u).toMatch(/\.webp$/);
    expect(catalog.videos[0].thumb).toMatch(/\/posters\/video1\.webp$/);

    const usage = getStorageUsageInfo();
    expect(usage.limitKB).toBe(5000);
    expect(usage.pct).toBeGreaterThanOrEqual(0);
  });
});

describe('Auth & Billing Helpers', () => {
  it('evaluates password strength accurately', () => {
    expect(calcPasswordStrength('').score).toBe(0);
    expect(calcPasswordStrength('abc').score).toBe(1);
    expect(calcPasswordStrength('Trader123!').score).toBe(4);
  });

  it('validates promo codes and generates formatted invoice numbers', () => {
    const ok = validatePromoDiscount('rtjhemat20', 50000, 'plus', 'month');
    expect(ok.valid).toBe(true);
    expect(ok.discountAmount).toBe(10000);
    expect(ok.finalAmount).toBe(40000);

    const fixed = validatePromoDiscount('PROPFIRM50K', 399000, 'pro', 'year');
    expect(fixed.valid).toBe(true);
    expect(fixed.discountAmount).toBe(50000);

    const bad = validatePromoDiscount('NOPE', 50000, 'plus', 'month');
    expect(bad.valid).toBe(false);

    expect(formatInvoiceNumber()).toMatch(/^RTJ-INV-\d{6}-\d{4}$/);
  });
});
