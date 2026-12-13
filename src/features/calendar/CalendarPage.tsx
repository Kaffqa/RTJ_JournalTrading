import React, { lazy, Suspense, useEffect, useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { ExternalLink, Share2 } from 'lucide-react';
import {
  calcWeeklyPnl,
  formatMoneySigned,
  hasPlanAccess,
  sum,
  todayIso,
} from '@/core/calc/tradingMath';
import { useAppState } from '@/core/state/AppStateContext';
import { useAuthSession } from '@/core/state/AuthSessionContext';
import type { NewsImpact, Trade } from '@/core/types/journal';
import { useTranslation } from '@/shared/i18n/useTranslation';
import { SymbolBadge } from '@/shared/symbols/SymbolBadge';
import { StatCard } from '@/shared/ui/Charts';
import { GlassSelect } from '@/shared/ui/GlassSelect';
import { useToast } from '@/shared/ui/ToastContext';
import { UpgradePromptBanner } from '@/shared/ui/UpgradePromptBanner';
import { TradeDetailModal } from '@/features/journal/TradeDetailModal';

const ShareReportModal = lazy(() =>
  import('@/features/certificate/ShareReportModal').then((m) => ({ default: m.ShareReportModal }))
);

const pad = (n: number) => String(n).padStart(2, '0');

const TradingViewCalendarEmbed: React.FC<{
  theme: 'dark' | 'light';
  lang: 'id' | 'en';
  impactFilter: '0,1,2,3' | '2,3' | '3';
}> = ({ theme, lang, impactFilter }) => {
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    el.innerHTML = '';

    const widgetHost = document.createElement('div');
    widgetHost.className = 'tradingview-widget-container__widget';
    widgetHost.style.width = '100%';
    widgetHost.style.height = '460px';
    el.appendChild(widgetHost);

    const script = document.createElement('script');
    script.src = 'https://s3.tradingview.com/external-embedding/embed-widget-events.js';
    script.type = 'text/javascript';
    script.async = true;
    const tvImportance =
      impactFilter === '3' ? '1' : impactFilter === '2,3' ? '0,1' : '-1,0,1';
    script.textContent = JSON.stringify({
      colorTheme: theme === 'light' ? 'light' : 'dark',
      isTransparent: true,
      width: '100%',
      height: 460,
      locale: lang === 'id' ? 'id' : 'en',
      importanceFilter: tvImportance,
      countryFilter: 'us,eu,gb,jp,au,ca,ch,nz,cn,id',
    });
    el.appendChild(script);

    return () => {
      el.innerHTML = '';
    };
  }, [theme, lang, impactFilter]);

  return (
    <div
      ref={containerRef}
      className="tradingview-widget-container"
      style={{
        width: '100%',
        height: 460,
        borderRadius: 12,
        overflow: 'hidden',
        border: '1px solid var(--bd-1)',
        colorScheme: 'light',
        background: theme === 'light' ? 'rgba(255,255,255,0.65)' : 'rgba(9,13,22,0.55)',
      }}
    />
  );
};

export const CalendarPage: React.FC = () => {
  const { state, trades, addNews, deleteNews, importNewsArray } = useAppState();
  const { L, months, weekdays } = useTranslation();
  const { toast } = useToast();
  const { openCheckout } = useAuthSession();
  const hasPlus = hasPlanAccess(state.settings, 'plus');

  const [searchParams] = useSearchParams();
  const today = todayIso();
  const curY = Number(today.slice(0, 4));
  const curM = Number(today.slice(5, 7)) - 1;
  const paramDate = searchParams.get('date');
  const paramValid = Boolean(paramDate && /^\d{4}-\d{2}-\d{2}$/.test(paramDate));
  const paramIsOtherMonth =
    paramValid &&
    (Number(paramDate!.slice(0, 4)) !== curY || Number(paramDate!.slice(5, 7)) - 1 !== curM);
  const initialDate = paramValid && (hasPlus || !paramIsOtherMonth) ? paramDate! : today;
  const [ym, setYm] = useState<[number, number]>([
    Number(initialDate.slice(0, 4)),
    Number(initialDate.slice(5, 7)) - 1,
  ]);
  const [selectedDate, setSelectedDate] = useState(initialDate);
  const [blockedPastNotice, setBlockedPastNotice] = useState(Boolean(!hasPlus && paramIsOtherMonth));

  useEffect(() => {
    if (paramDate && /^\d{4}-\d{2}-\d{2}$/.test(paramDate)) {
      const py = Number(paramDate.slice(0, 4));
      const pm = Number(paramDate.slice(5, 7)) - 1;
      if (!hasPlus && (py !== curY || pm !== curM)) {
        setYm([curY, curM]);
        setSelectedDate(today);
        setBlockedPastNotice(true);
        return;
      }
      setYm([py, pm]);
      setSelectedDate(paramDate);
      setBlockedPastNotice(false);
    }
  }, [paramDate, hasPlus, curY, curM, today]);
  const [impactFilter, setImpactFilter] = useState<'0,1,2,3' | '2,3' | '3'>('0,1,2,3');
  const [detailTrade, setDetailTrade] = useState<Trade | null>(null);
  const [shareOpen, setShareOpen] = useState(false);

  // Economic News Form
  const [nt, setNt] = useState('');
  const [nc, setNc] = useState('USD');
  const [ne, setNe] = useState('');
  const [ni, setNi] = useState<NewsImpact>('High');
  const [na, setNa] = useState('');
  const [nf, setNf] = useState('');
  const [np, setNp] = useState('');
  const newsFileRef = useRef<HTMLInputElement>(null);

  const [Y, M] = ym;

  const byDate = useMemo(() => {
    const map: Record<string, Trade[]> = {};
    trades.forEach((x) => {
      (map[x.date] = map[x.date] || []).push(x);
    });
    return map;
  }, [trades]);

  const calendarGrid = useMemo(() => {
    const first = new Date(Y, M, 1).getDay();
    const dim = new Date(Y, M + 1, 0).getDate();
    const cells: (
      | { kind: 'empty' }
      | { kind: 'day'; day: number; key: string; pnl: number; count: number }
      | { kind: 'week'; weekNum: number; pnl: number; days: number }
    )[] = [];

    let ws = 0;
    let wd = 0;
    let wn = 1;
    let mt = 0;
    let md = 0;
    let wins = 0;
    let col = 0;
    let maxAbsDay = 1;

    for (let i = 1; i <= dim; i++) {
      const k = `${Y}-${pad(M + 1)}-${pad(i)}`;
      const a = byDate[k];
      if (a) {
        const p = sum(a.map((x) => x.pnl));
        maxAbsDay = Math.max(maxAbsDay, Math.abs(p));
      }
    }

    const flushWeek = () => {
      cells.push({ kind: 'week', weekNum: wn, pnl: ws, days: wd });
      ws = 0;
      wd = 0;
      wn++;
      col = 0;
    };

    for (let i = 0; i < first; i++) {
      cells.push({ kind: 'empty' });
      col++;
    }
    for (let i = 1; i <= dim; i++) {
      const k = `${Y}-${pad(M + 1)}-${pad(i)}`;
      const a = byDate[k];
      const p = a ? sum(a.map((x) => x.pnl)) : 0;
      if (a) {
        ws += p;
        wd++;
        mt += p;
        md++;
        if (p > 0) wins++;
      }
      cells.push({ kind: 'day', day: i, key: k, pnl: p, count: a ? a.length : 0 });
      col++;
      if (col === 7) flushWeek();
    }
    if (col > 0) {
      while (col < 7) {
        cells.push({ kind: 'empty' });
        col++;
      }
      flushWeek();
    }

    return { cells, mt, md, wins, maxAbsDay };
  }, [Y, M, byDate]);

  const navMonth = (delta: number) => {
    if (!hasPlus) {
      toast(
        L(
          'Paket Free menampilkan kalender bulan berjalan. Upgrade ke Plus untuk riwayat semua bulan.',
          'Free plan shows the current month calendar. Upgrade to Plus for full monthly history.'
        ),
        'err'
      );
      openCheckout('plus', 'month');
      return;
    }
    setYm(([y, m]) => {
      let nm = m + delta;
      let ny = y;
      if (nm < 0) {
        nm = 11;
        ny--;
      } else if (nm > 11) {
        nm = 0;
        ny++;
      }
      return [ny, nm];
    });
  };

  const dayTrades = byDate[selectedDate] || [];
  const dayPnl = sum(dayTrades.map((x) => x.pnl));
  const dayNews = state.news[selectedDate] || [];
  const weeklyPnl = useMemo(() => calcWeeklyPnl(trades), [trades]);
  const hidePnl = !!state.settings.hide;
  const fm = (v: number) => (hidePnl ? '••••' : formatMoneySigned(v, state.cur));

  const handleAddNews = () => {
    if (!hasPlus) {
      openCheckout('plus', 'month');
      return;
    }
    if (!ne.trim()) return toast(L('Isi nama event', 'Enter event name'), 'err');
    addNews(selectedDate, {
      time: nt.trim(),
      cur: nc.trim().toUpperCase(),
      ev: ne.trim(),
      imp: ni,
      act: na.trim(),
      fc: nf.trim(),
      pv: np.trim(),
    });
    setNt('');
    setNe('');
    setNa('');
    setNf('');
    setNp('');
    toast(L('News ditambahkan', 'News added'));
  };

  return (
    <div>
      {blockedPastNotice && !hasPlus && (
        <UpgradePromptBanner
          requiredPlan="plus"
          compact
          title={L('Riwayat Kalender Bulanan (Paket Plus)', 'Historical Monthly Calendar (Plus Plan)')}
          description={L(
            'Paket Free menampilkan kalender P&L bulan berjalan. Upgrade ke Plus untuk menelusuri semua bulan lampau dan Economic News.',
            'Free plan displays the current month P&L calendar. Upgrade to Plus for historical months and Economic News.'
          )}
        />
      )}
      <div className="grid g4" style={{ marginBottom: 14 }}>
        <StatCard
          label="Monthly P&L"
          value={fm(calendarGrid.mt)}
          tone={calendarGrid.mt >= 0 ? 'gn' : 'rd'}
        />
        <StatCard label={L('Hari Trading', 'Trading Days')} value={calendarGrid.md} />
        <StatCard
          label={L('Hari Profit', 'Winning Days')}
          value={`${calendarGrid.wins} / ${calendarGrid.md}`}
        />
        <StatCard
          label={L('P&L Mingguan (terbaru)', 'Weekly P&L (latest)')}
          value={fm(weeklyPnl)}
          tone={weeklyPnl >= 0 ? 'gn' : 'rd'}
        />
      </div>

      <div className="grid g2">
        <div className="card">
          <div className="row sp" style={{ marginBottom: 12 }}>
            <button type="button" className="ib" onClick={() => navMonth(-1)}>
              ‹
            </button>
            <b>
              {months[M]} {Y}
            </b>
            <span className="row">
              <button
                type="button"
                className="shbtn"
                title={L('Bagikan / unduh sertifikat P&L Calendar', 'Share / download P&L Calendar certificate')}
                onClick={() => setShareOpen(true)}
              >
                <Share2 size={17} />
              </button>
              <button
                type="button"
                className="ib"
                onClick={() => {
                  setYm([Number(today.slice(0, 4)), Number(today.slice(5, 7)) - 1]);
                  setSelectedDate(today);
                }}
              >
                {L('Hari ini', 'Today')}
              </button>
              <button type="button" className="ib" onClick={() => navMonth(1)}>
                ›
              </button>
            </span>
          </div>

          <div className="tsc">
            {weekdays.map((w) => (
              <div key={w} className="h">
                {w}
              </div>
            ))}
            {calendarGrid.cells.map((cell, idx) => {
              if (cell.kind === 'empty') {
                return <div key={`e_${idx}`} className="td o" />;
              }
              if (cell.kind === 'week') {
                return (
                  <div key={`w_${cell.weekNum}`} className="wk">
                    <span className="lab">
                      {L('Minggu', 'Week')} {cell.weekNum}
                    </span>
                    <b className={cell.days ? (cell.pnl >= 0 ? 'gn' : 'rd') : ''}>
                      {cell.days ? fm(cell.pnl) : '–'}
                    </b>
                    <span className="sm">
                      {cell.days} {L('hari', 'days')}
                    </span>
                  </div>
                );
              }
              const nw = state.news[cell.key] || [];
              const barHeightPct = cell.count
                ? Math.max(12, Math.round((Math.abs(cell.pnl) / calendarGrid.maxAbsDay) * 100))
                : 0;
              return (
                <div
                  key={cell.key}
                  style={{ '--h': barHeightPct } as React.CSSProperties}
                  className={`td ${cell.count ? (cell.pnl >= 0 ? 'p' : 'n') : ''} ${
                    cell.key === today ? 't' : ''
                  } ${selectedDate === cell.key ? 'sel' : ''}`}
                  onClick={() => setSelectedDate(cell.key)}
                >
                  <span>
                    <span className="dn">{cell.day}</span>
                  </span>
                  {cell.count > 0 ? (
                    <div>
                      <div className={`v ${cell.pnl >= 0 ? 'gn' : 'rd'}`}>{fm(cell.pnl)}</div>
                      <div className="c">
                        {cell.count} trade{cell.count > 1 ? 's' : ''}
                      </div>
                    </div>
                  ) : (
                    <span />
                  )}
                  <span className="ni">
                    {nw.slice(0, 4).map((n, niIdx) => (
                      <i key={niIdx} className={`im ${n.imp}`} />
                    ))}
                  </span>
                </div>
              );
            })}
          </div>
        </div>

        {/* Right Column: Selected Day Trades + Economic News */}
        <div className="card">
          <b>{selectedDate}</b>
          {dayTrades.length > 0 ? (
            <>
              <p className="sm">
                Daily P&amp;L{' '}
                <b className={dayPnl >= 0 ? 'gn' : 'rd'}>{fm(dayPnl)}</b> · {dayTrades.length} trade
                · Win {dayTrades.filter((x) => x.pnl > 0).length} / Loss{' '}
                {dayTrades.filter((x) => x.pnl < 0).length}
              </p>
              {dayTrades.map((x) => (
                <div
                  key={x.id}
                  className="row sp"
                  style={{
                    padding: '10px 0',
                    borderTop: '1px solid var(--bd)',
                    cursor: 'pointer',
                  }}
                  onClick={() => setDetailTrade(x)}
                >
                  <span className="slr">
                    <SymbolBadge symbol={x.sym} />
                    <span>
                      {x.sym} {x.dir} <span className="sm">{x.strat}</span>
                    </span>
                  </span>
                  <b className={x.pnl >= 0 ? 'gn' : 'rd'}>{fm(x.pnl)}</b>
                </div>
              ))}
            </>
          ) : (
            <p className="sm">
              {L('Tidak ada trade di tanggal ini.', 'No trades on this date.')}
            </p>
          )}

          <hr style={{ border: 0, borderTop: '1px solid var(--bd)', margin: '16px 0' }} />
          <b>{L('Catatan & Impor Jadwal News', 'Economic News Log & Import')}</b>
          <div className="sm" style={{ fontSize: 11.5, marginTop: 3, lineHeight: 1.45 }}>
            {L(
              'Catat jadwal berita berdampak tinggi (NFP, CPI, FOMC) secara manual atau impor file JSON jadwal news Anda.',
              'Log high-impact news events (NFP, CPI, FOMC) manually or import your own JSON news schedule.'
            )}
          </div>
          <div style={{ marginTop: 6 }}>
            {dayNews.length ? (
              dayNews.map((n, i) => (
                <div key={i} className="nws">
                  <span>{n.time || '–'}</span>
                  <b>{n.cur}</b>
                  <i className={`im ${n.imp}`} />
                  <span>
                    {n.ev}
                    <button
                      type="button"
                      className="ib"
                      style={{ float: 'right', padding: '0 7px' }}
                      onClick={() => deleteNews(selectedDate, i)}
                    >
                      ✕
                    </button>
                  </span>
                  <small>
                    {L('Aktual', 'Actual')} {n.act || '–'} · {L('Perkiraan', 'Forecast')}{' '}
                    {n.fc || '–'} · {L('Sebelumnya', 'Previous')} {n.pv || '–'}
                  </small>
                </div>
              ))
            ) : (
              <p className="sm">
                {L('Belum ada news di tanggal ini.', 'No news on this date yet.')}
              </p>
            )}
          </div>

          <div className="grid ge" style={{ gap: 8, marginTop: 12 }}>
            <div className="f" style={{ margin: 0 }}>
              <input placeholder="Jam 19:30" value={nt} onChange={(e) => setNt(e.target.value)} />
            </div>
            <div className="f" style={{ margin: 0 }}>
              <input placeholder="USD" value={nc} onChange={(e) => setNc(e.target.value)} />
            </div>
          </div>
          <div className="f" style={{ margin: '8px 0' }}>
            <input
              placeholder="Event, mis. Non-Farm Payrolls"
              value={ne}
              onChange={(e) => setNe(e.target.value)}
            />
          </div>
          <div className="grid ge" style={{ gap: 8 }}>
            <div className="f" style={{ margin: 0 }}>
              <GlassSelect
                value={ni}
                options={['High', 'Medium', 'Low']}
                onChange={(v) => setNi(v as NewsImpact)}
              />
            </div>
            <div className="f" style={{ margin: 0 }}>
              <input placeholder="Actual" value={na} onChange={(e) => setNa(e.target.value)} />
            </div>
            <div className="f" style={{ margin: 0 }}>
              <input placeholder="Forecast" value={nf} onChange={(e) => setNf(e.target.value)} />
            </div>
            <div className="f" style={{ margin: 0 }}>
              <input placeholder="Previous" value={np} onChange={(e) => setNp(e.target.value)} />
            </div>
          </div>
          <div className="row" style={{ marginTop: 10 }}>
            <button type="button" className="btn y" onClick={handleAddNews}>
              + {hasPlus ? L('Tambah news', 'Add news') : L('Tambah news · Plus', 'Add news · Plus')}
            </button>
            <button
              type="button"
              className="btn sec"
              onClick={() => {
                if (!hasPlus) {
                  openCheckout('plus', 'month');
                  return;
                }
                newsFileRef.current?.click();
              }}
            >
              {L('Impor JSON', 'Import JSON')}
            </button>
            <input
              ref={newsFileRef}
              type="file"
              accept=".json,application/json"
              hidden
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (!f) return;
                const r = new FileReader();
                r.onload = () => {
                  try {
                    const j = JSON.parse(String(r.result));
                    if (!Array.isArray(j)) {
                      return toast(L('Format harus array JSON', 'Format must be a JSON array'), 'err');
                    }
                    const n = importNewsArray(j);
                    toast(L(`${n} news diimport`, `${n} news items imported`));
                  } catch {
                    toast(L('File JSON tidak valid', 'Invalid JSON file'), 'err');
                  }
                };
                r.readAsText(f);
                e.target.value = '';
              }}
            />
          </div>
        </div>
      </div>

      {/* TradingView Economic Calendar Widget */}
      <div className="card" style={{ marginTop: 14 }}>
        <div className="row sp" style={{ marginBottom: 12, flexWrap: 'wrap', gap: 10 }}>
          <b>{L('Kalender Ekonomi · TradingView', 'Economic Calendar · TradingView')}</b>
          <div className="row" style={{ gap: 8, flexWrap: 'wrap' }}>
            <div className="seg">
              {(
                [
                  ['0,1,2,3', L('Semua', 'All')],
                  ['2,3', L('Sedang+Tinggi', 'Medium+High')],
                  ['3', L('Tinggi', 'High')],
                ] as const
              ).map(([val, lbl]) => (
                <button
                  key={val}
                  type="button"
                  className={impactFilter === val ? 'on' : ''}
                  onClick={() => setImpactFilter(val)}
                >
                  {lbl}
                </button>
              ))}
            </div>
            <a
              className="btn sec"
              style={{ textDecoration: 'none', padding: '6px 11px', fontSize: 12 }}
              target="_blank"
              rel="noopener noreferrer"
              href="https://www.tradingview.com/economic-calendar/"
            >
              <ExternalLink size={13} /> {L('Buka TradingView', 'Open TradingView')}
            </a>
          </div>
        </div>
        <TradingViewCalendarEmbed
          theme={state.theme}
          lang={state.lang}
          impactFilter={impactFilter}
        />
      </div>

      <TradeDetailModal trade={detailTrade} onClose={() => setDetailTrade(null)} />

      <Suspense fallback={null}>
        {shareOpen && (
          <ShareReportModal
            kind="cal"
            year={Y}
            month={M}
            open={shareOpen}
            onClose={() => setShareOpen(false)}
          />
        )}
      </Suspense>
    </div>
  );
};
