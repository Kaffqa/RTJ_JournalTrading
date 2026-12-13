import React, { lazy, Suspense, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { BookOpen, Share2 } from 'lucide-react';
import {
  calcScoreIndex,
  formatMoneySigned2,
  formatTradeDate,
  sum,
} from '@/core/calc/tradingMath';
import { useAppState } from '@/core/state/AppStateContext';
import type { Trade } from '@/core/types/journal';
import { useTranslation } from '@/shared/i18n/useTranslation';
import { SymbolBadge } from '@/shared/symbols/SymbolBadge';
import { GlassSelect } from '@/shared/ui/GlassSelect';
import { InfoTip } from '@/shared/ui/Primitives';
import { useToast } from '@/shared/ui/ToastContext';
import { TradeDetailModal } from './TradeDetailModal';

const ShareReportModal = lazy(() =>
  import('@/features/certificate/ShareReportModal').then((m) => ({ default: m.ShareReportModal }))
);

const GRADE_SCORE: Record<string, number> = {
  'A+': 92,
  A: 84,
  B: 70,
  C: 40,
  D: 30,
  E: 20,
  F: 20,
};

const gradeLabel = (s: number) =>
  s >= 90 ? 'Elite' : s >= 75 ? 'Solid' : s >= 55 ? 'Okay' : 'Sloppy';

export const JournalPage: React.FC = () => {
  const { state, activeAccount, trades, updateSettings, deleteTrade } = useAppState();
  const { L, lang } = useTranslation();
  const { toast } = useToast();
  const navigate = useNavigate();

  const [query, setQuery] = useState('');
  const [resFilter, setResFilter] = useState<'all' | 'w' | 'l'>('all');
  const [sessFilter, setSessFilter] = useState('all');
  const [groupMode, setGroupMode] = useState<'trades' | 'daily' | 'weekly' | 'table'>('trades');
  const [sortCfg, setSortCfg] = useState<['date' | 'sym' | 'pnl' | 'rr', 1 | -1]>(['date', -1]);
  const [pageIdx, setPageIdx] = useState(0);
  const [selectedTrade, setSelectedTrade] = useState<Trade | null>(null);
  const [shareOpen, setShareOpen] = useState(false);

  const hidePnl = !!state.settings.hide;

  const score = useMemo(
    () => calcScoreIndex(trades, activeAccount.bal),
    [trades, activeAccount.bal]
  );

  const filtered = useMemo(() => {
    const q = query.toLowerCase();
    const arr = trades.filter(
      (x) =>
        (x.sym + x.sess + x.dir + (x.strat || '')).toLowerCase().includes(q) &&
        (resFilter === 'all' || (resFilter === 'w') === x.pnl > 0) &&
        (sessFilter === 'all' || x.sess === sessFilter)
    );
    const [k, dir] = sortCfg;
    return arr.slice().sort((a, b) => {
      if (a[k] === b[k]) return (b.id - a.id);
      return (a[k] > b[k] ? 1 : -1) * dir;
    });
  }, [trades, query, resFilter, sessFilter, sortCfg]);

  const exportCsv = () => {
    if (!trades.length) return toast(L('Belum ada data trade untuk diekspor.', 'No trade data to export.'), 'err');
    const rows = [
      ['date', 'symbol', 'direction', 'pnl', 'rr', 'lot', 'session', 'strategy'],
      ...trades.map((x) => [x.date, x.sym, x.dir, x.pnl, x.rr, x.lot, x.sess, x.strat]),
    ];
    const csv = rows
      .map((l) => l.map((v) => `"${String(v ?? '').replace(/"/g, '""')}"`).join(','))
      .join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `journal-${state.acc.replace(/\W+/g, '_')}.csv`;
    a.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    toast(L('File CSV berhasil diunduh!', 'CSV file downloaded!'));
  };

  // Grouping for cards (must stay above any early return per React Rules of Hooks)
  const groupedDays = useMemo(() => {
    const map: Record<string, Trade[]> = {};
    if (groupMode === 'trades' || groupMode === 'daily') {
      filtered.forEach((x) => {
        (map[x.date] = map[x.date] || []).push(x);
      });
    } else if (groupMode === 'weekly') {
      filtered.forEach((x) => {
        const d = new Date(`${x.date}T00:00:00`);
        d.setDate(d.getDate() - ((d.getDay() + 6) % 7));
        const wkKey = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
        (map[wkKey] = map[wkKey] || []).push(x);
      });
    }
    return Object.keys(map)
      .sort()
      .reverse()
      .map((k) => ({ key: k, list: map[k] }));
  }, [filtered, groupMode]);

  if (!trades.length) {
    return (
      <div className="empty card">
        <div style={{ marginBottom: 10, color: 'var(--mu)' }}>
          <BookOpen size={30} strokeWidth={1.75} />
        </div>
        <p>{L('Belum ada trade di akun ini.', 'No trades in this account yet.')}</p>
        <div className="row" style={{ justifyContent: 'center', gap: 10 }}>
          <button type="button" className="btn y" onClick={() => navigate('/app/add')}>
            + {L('Tambah trade pertamamu', 'Add your first trade')}
          </button>
          <button type="button" className="btn sec" onClick={() => navigate('/app/broker')}>
            {L('Impor CSV / HTML', 'Import CSV / HTML')}
          </button>
        </div>
      </div>
    );
  }

  // Radar SVG
  const cx = 260;
  const cy = 170;
  const R = 120;
  const N = score.ax.length;
  const ang = (i: number) => -Math.PI / 2 + (i * 2 * Math.PI) / N;
  const pt = (i: number, r: number): [number, number] => [
    cx + r * Math.cos(ang(i)),
    cy + r * Math.sin(ang(i)),
  ];
  const polyPoints = (r: number) =>
    score.ax.map((_, i) => pt(i, r).map((v) => v.toFixed(1)).join(',')).join(' ');
  const dataPts = score.ax.map((a, i) => pt(i, (R * a[1]) / 100));

  const formatDateLabel = (s: string, opts: Intl.DateTimeFormatOptions) =>
    new Date(`${s}T00:00:00`).toLocaleDateString(lang === 'en' ? 'en-US' : 'id-ID', opts);

  const pageSize = 8;
  const totalPages = Math.max(1, Math.ceil(filtered.length / pageSize));
  const safePage = Math.min(pageIdx, totalPages - 1);

  return (
    <div className={hidePnl ? 'hp' : ''}>
      <div className="row sp" style={{ marginBottom: 18 }}>
        <div>
          <b style={{ fontSize: 20 }}>Trade Journal</b>
          <div className="sm">{trades.length} trades logged</div>
        </div>
        <div className="seg">
          {(
            [
              ['trades', 'Trades'],
              ['daily', 'Daily'],
              ['weekly', 'Weekly'],
              ['table', 'Table'],
            ] as const
          ).map(([k, lbl]) => (
            <button
              key={k}
              type="button"
              className={groupMode === k ? 'on' : ''}
              onClick={() => setGroupMode(k)}
            >
              {lbl}
            </button>
          ))}
        </div>
      </div>

      {/* Score Index Radar Card */}
      <div className="card sxc">
        <div className="row sp">
          <span className="lab row" style={{ gap: 5 }}>
            <span>Score Index</span>
            <InfoTip
              label="Score Index"
              text={L(
                'Skor performa 0–100 gabungan dari Win Rate, Profit Factor, konsistensi R:R, manajemen drawdown, dan disiplin eksekusi.',
                'Composite 0–100 performance score combining Win Rate, Profit Factor, R:R consistency, drawdown control, and execution discipline.'
              )}
            />
          </span>
          <span className="row">
            <button
              type="button"
              className="shbtn"
              title={L('Bagikan / unduh sertifikat Score Index', 'Share / download Score Index certificate')}
              onClick={() => setShareOpen(true)}
            >
              <Share2 size={17} />
            </button>
            <button
              type="button"
              className="ib"
              onClick={() => updateSettings({ hide: hidePnl ? 0 : 1 })}
            >
              {hidePnl ? 'Show' : 'Hide'} P&amp;L
            </button>
          </span>
        </div>
        <div className="sxr">
          <span className={`big ${score.tot >= 60 ? 'gn' : ''}`}>{score.tot.toFixed(2)}</span>
          <span className="sm">/ 100</span>
        </div>
        <svg className="sxsvg" viewBox="0 0 520 340">
          {[0.25, 0.5, 0.75, 1].map((k) => (
            <polygon
              key={k}
              points={polyPoints(R * k)}
              fill="none"
              stroke="var(--bd)"
              strokeWidth={k === 1 ? 1.2 : 0.7}
              opacity={k === 1 ? 1 : 0.6}
            />
          ))}
          {score.ax.map((a, i) => {
            const p = pt(i, R);
            return (
              <line
                key={a[0]}
                x1={cx}
                y1={cy}
                x2={p[0].toFixed(1)}
                y2={p[1].toFixed(1)}
                stroke="var(--bd)"
                strokeWidth="0.8"
              />
            );
          })}
          <polygon
            className="sxpoly"
            points={dataPts.map((p) => p.map((v) => v.toFixed(1)).join(',')).join(' ')}
          />
          {dataPts.map((p, i) => (
            <circle
              key={score.ax[i][0]}
              className="sxdot"
              cx={p[0].toFixed(1)}
              cy={p[1].toFixed(1)}
              r="4.5"
            >
              <title>
                {score.ax[i][0]}: {score.ax[i][1].toFixed(0)}/100 ({score.ax[i][2]})
              </title>
            </circle>
          ))}
          {score.ax.map((a, i) => {
            const p = pt(i, R + 18);
            const c = Math.cos(ang(i));
            const s = Math.sin(ang(i));
            return (
              <text
                key={a[0]}
                x={p[0].toFixed(1)}
                y={(p[1] + (s < -0.5 ? -2 : s > 0.5 ? 12 : 4)).toFixed(1)}
                textAnchor={c > 0.3 ? 'start' : c < -0.3 ? 'end' : 'middle'}
              >
                {a[0]}
              </text>
            );
          })}
        </svg>
        <div className="sxl">
          {score.ax.map((a) => (
            <div key={a[0]}>
              <span>{a[0]}</span>
              <b>{a[2]}</b>
            </div>
          ))}
        </div>
      </div>

      {/* Filter Toolbar */}
      <div className="row tb jtb" style={{ margin: '14px 0' }}>
        <div className="seg">
          {(
            [
              ['all', L('Semua', 'All')],
              ['w', 'Profit'],
              ['l', 'Loss'],
            ] as const
          ).map(([v, lbl]) => (
            <button
              key={v}
              type="button"
              className={resFilter === v ? 'on' : ''}
              onClick={() => {
                setResFilter(v);
                setPageIdx(0);
              }}
            >
              {lbl}
            </button>
          ))}
        </div>
        <GlassSelect
          style={{ width: 'auto', minWidth: 150 }}
          value={sessFilter}
          options={[
            'all',
            'Asia',
            'London',
            'New York',
            'NY AM',
            'NY PM',
            'No session',
            'Outside Session',
          ].map((o) => ({
            value: o,
            label: o === 'all' ? L('Semua sesi', 'All sessions') : o,
          }))}
          onChange={(val) => {
            setSessFilter(val);
            setPageIdx(0);
          }}
        />
        <span style={{ flex: 1 }} />
        <button type="button" className="btn sec" onClick={exportCsv}>
          CSV
        </button>
        <input
          style={{ width: 220 }}
          placeholder={L('Cari simbol, strategi…', 'Search symbol, setup…')}
          value={query}
          onChange={(e) => {
            setQuery(e.target.value);
            setPageIdx(0);
          }}
        />
      </div>

      {/* Content */}
      {!filtered.length ? (
        <div className="empty card">{L('Tidak ada trade yang cocok.', 'No matching trades.')}</div>
      ) : groupMode === 'table' ? (
        <div className="card sc" style={{ padding: '6px 12px' }}>
          <table>
            <thead>
              <tr>
                {(
                  [
                    ['Date', 'date'],
                    ['Symbol', 'sym'],
                  ] as const
                ).map(([lbl, key]) => (
                  <th
                    key={key}
                    onClick={() =>
                      setSortCfg([key, sortCfg[0] === key ? (sortCfg[1] === 1 ? -1 : 1) : -1])
                    }
                  >
                    {lbl}
                    {sortCfg[0] === key ? (sortCfg[1] > 0 ? ' ↑' : ' ↓') : ''}
                  </th>
                ))}
                <th>Dir</th>
                <th
                  onClick={() =>
                    setSortCfg(['pnl', sortCfg[0] === 'pnl' ? (sortCfg[1] === 1 ? -1 : 1) : -1])
                  }
                >
                  P&amp;L{sortCfg[0] === 'pnl' ? (sortCfg[1] > 0 ? ' ↑' : ' ↓') : ''}
                </th>
                <th
                  onClick={() =>
                    setSortCfg(['rr', sortCfg[0] === 'rr' ? (sortCfg[1] === 1 ? -1 : 1) : -1])
                  }
                >
                  RR{sortCfg[0] === 'rr' ? (sortCfg[1] > 0 ? ' ↑' : ' ↓') : ''}
                </th>
                <th>Lot</th>
                <th>Session</th>
                <th>Strategy</th>
                <th>Shot</th>
                <th>Result</th>
                <th>Action</th>
              </tr>
            </thead>
            <tbody>
              {filtered.slice(safePage * pageSize, safePage * pageSize + pageSize).map((x) => (
                <tr key={x.id} onClick={() => setSelectedTrade(x)}>
                  <td>{formatTradeDate(x.date, state.settings.df)}</td>
                  <td>
                    <span className="slr">
                      <SymbolBadge symbol={x.sym} />
                      <b>{x.sym}</b>
                      {x.src === 'broker' && (
                        <span className="pill w" style={{ fontSize: 10 }}>
                          Auto
                        </span>
                      )}
                    </span>
                  </td>
                  <td>
                    <span className={`pill ${x.dir === 'Buy' ? 'w' : 'l'}`}>
                      {x.dir === 'Buy' ? 'Long' : 'Short'}
                    </span>
                  </td>
                  <td className={`pn ${x.pnl >= 0 ? 'gn' : 'rd'}`}>
                    <b>{formatMoneySigned2(x.pnl, state.cur)}</b>
                  </td>
                  <td>{x.rr}</td>
                  <td>{x.lot}</td>
                  <td>{x.sess}</td>
                  <td>
                    <span className="pill neu">{x.strat || '–'}</span>
                  </td>
                  <td>
                    {x.shot || x.imgs?.[0] ? (
                      <img
                        src={x.shot || x.imgs[0]}
                        alt=""
                        style={{ height: 26, borderRadius: 5, display: 'block' }}
                      />
                    ) : (
                      '–'
                    )}
                  </td>
                  <td>
                    <span className={`pill ${x.pnl > 0 ? 'w' : 'l'}`}>
                      {x.pnl > 0 ? 'Win' : 'Loss'}
                    </span>
                  </td>
                  <td>
                    <button
                      type="button"
                      className="ib"
                      onClick={(e) => {
                        e.stopPropagation();
                        deleteTrade(x.id);
                        toast(L('Trade dihapus', 'Trade deleted'));
                      }}
                    >
                      {L('Hapus', 'Delete')}
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          <div className="row sp" style={{ padding: '12px 4px' }}>
            <span className="sm">
              {filtered.length} trade · {L('halaman', 'page')} {safePage + 1}/{totalPages}
            </span>
            <span className="row">
              <button
                type="button"
                className="ib"
                disabled={safePage === 0}
                onClick={() => setPageIdx(Math.max(0, safePage - 1))}
              >
                ‹ Prev
              </button>
              <button
                type="button"
                className="ib"
                disabled={safePage + 1 >= totalPages}
                onClick={() => setPageIdx(Math.min(totalPages - 1, safePage + 1))}
              >
                Next ›
              </button>
            </span>
          </div>
        </div>
      ) : groupMode === 'trades' ? (
        <div className="jw">
          {groupedDays.map((g) => (
            <div key={g.key}>
              <div className="jh">
                <span>
                  {formatDateLabel(g.key, {
                    weekday: 'long',
                    year: 'numeric',
                    month: 'long',
                    day: 'numeric',
                  })}
                </span>
                <small>{g.list.length} trade</small>
                <hr />
              </div>
              {g.list.map((x) => {
                const gr = x.f?.gr;
                const sc = gr ? GRADE_SCORE[gr] : undefined;
                const et = (x.f?.et || '').slice(0, 5);
                return (
                  <div
                    key={x.id}
                    className={`jr ${x.pnl < 0 ? 'ls' : ''}`}
                    onClick={() => setSelectedTrade(x)}
                  >
                    <span className={`gb ${gr === 'C' || gr === 'D' ? 'c' : gr === 'E' || gr === 'F' ? 'f' : ''}`}>
                      {gr || '–'}
                    </span>
                    <span className="slr js">
                      <SymbolBadge symbol={x.sym} />
                      <b>{x.sym}</b>
                    </span>
                    <span className={`dp ${x.dir === 'Buy' ? 'lg' : 'sh'}`}>
                      {x.dir === 'Buy' ? 'LONG' : 'SHORT'}
                    </span>
                    <span className="ses">◷ {x.sess}</span>
                    <span className="stt">{x.strat && x.strat !== 'Unassigned' ? x.strat : '—'}</span>
                    <span className="scr">
                      {sc ? (
                        <>
                          <span className="sbr">
                            <i style={{ width: `${sc}%` }} />
                          </span>
                          <b>
                            {sc} · {gradeLabel(sc)}
                          </b>
                        </>
                      ) : null}
                    </span>
                    <b className={`pn ${x.pnl >= 0 ? 'gn' : 'rd'}`}>
                      {formatMoneySigned2(x.pnl, state.cur)}
                    </b>
                    <span className="rrt">
                      {x.rr ? `${x.pnl < 0 ? '-' : '+'}${Math.abs(x.rr)}R` : ''}
                    </span>
                    <span className="tm">{et}</span>
                    <span className="dtx">
                      {formatDateLabel(x.date, { month: 'short', day: 'numeric', year: 'numeric' })}
                    </span>
                    <button
                      type="button"
                      className="ib"
                      onClick={(e) => {
                        e.stopPropagation();
                        setSelectedTrade(x);
                      }}
                    >
                      ›
                    </button>
                  </div>
                );
              })}
            </div>
          ))}
        </div>
      ) : (
        <div className="jw">
          {groupedDays.map((g) => {
            const p = sum(g.list.map((x) => x.pnl));
            const w = g.list.filter((x) => x.pnl > 0).length;
            return (
              <div key={g.key} className="jr jd">
                <b>
                  {groupMode === 'weekly'
                    ? `${L('Minggu', 'Week')} ${formatDateLabel(g.key, { month: 'short', day: 'numeric' })}`
                    : formatDateLabel(g.key, {
                        weekday: 'short',
                        month: 'short',
                        day: 'numeric',
                        year: 'numeric',
                      })}
                </b>
                <span className="sm">
                  {g.list.length} trade · WR {Math.round((w / g.list.length) * 100)}%
                </span>
                <b className={`pn ${p >= 0 ? 'gn' : 'rd'}`}>
                  {formatMoneySigned2(p, state.cur)}
                </b>
              </div>
            );
          })}
        </div>
      )}

      <TradeDetailModal trade={selectedTrade} onClose={() => setSelectedTrade(null)} />

      <Suspense fallback={null}>
        {shareOpen && (
          <ShareReportModal kind="score" open={shareOpen} onClose={() => setShareOpen(false)} />
        )}
      </Suspense>
    </div>
  );
};
