import React, { useMemo, useState } from 'react';
import type { CurrencyCode, Trade } from '@/core/types/journal';
import {
  formatAmount,
  formatMoneySigned,
  sum,
  type ScoreIndexResult,
} from '@/core/calc/tradingMath';
import { SymbolBadge } from '@/shared/symbols/SymbolBadge';
import { InfoTip } from '@/shared/ui/Primitives';

export const StatCard: React.FC<{
  label: string;
  value: React.ReactNode;
  tone?: 'gn' | 'rd' | '';
  sub?: React.ReactNode;
  badge?: React.ReactNode;
  badgeTone?: 'neutral' | 'gn' | 'rd' | 'yl' | 'ac';
  infoTip?: string;
}> = ({ label, value, tone = '', sub, badge, badgeTone = 'neutral', infoTip }) => {
  const pillCls =
    badgeTone === 'gn'
      ? 'w'
      : badgeTone === 'rd'
        ? 'l'
        : badgeTone === 'yl'
          ? 'yl'
          : badgeTone === 'ac'
            ? 'ac'
            : 'neu';
  return (
    <div className="card kpi-card" style={{ padding: 16 }}>
      <div className="lab row" style={{ gap: 5 }}>
        <span>{label}</span>
        {infoTip && <InfoTip text={infoTip} label={label} />}
      </div>
      <div className={`big ${tone}`}>{value}</div>
      {badge && (
        <div style={{ marginTop: 8 }}>
          <span className={`pill ${pillCls}`}>{badge}</span>
        </div>
      )}
      {!badge && sub && (
        <div className="sm" style={{ marginTop: 6, fontSize: 12 }}>
          {sub}
        </div>
      )}
    </div>
  );
};

export const GaugeCard: React.FC<{
  label: string;
  percent: number;
  color: string;
  text: string;
  sub?: string;
  className?: string;
  infoTip?: string;
}> = ({ label, percent, color, text, sub, className = '', infoTip }) => {
  const clamped = Math.max(0, Math.min(100, Number(percent) || 0));
  const arcLen = 251.33;
  return (
    <div className={`card gcard ${className}`}>
      <div className="lab row" style={{ justifyContent: 'center', gap: 5 }}>
        <span>{label}</span>
        {infoTip && <InfoTip text={infoTip} label={label} />}
      </div>
      <svg className="gg2" viewBox="0 0 200 112">
        <path className="gtr" d="M20 100A80 80 0 0 1 180 100" />
        <path
          className="gfl"
          d="M20 100A80 80 0 0 1 180 100"
          style={{
            stroke: color,
            strokeDasharray: `${((arcLen * clamped) / 100).toFixed(1)} ${arcLen}`,
          }}
        />
        <text x="100" y="96" textAnchor="middle" className="gtx" style={{ fill: color }}>
          {text}
        </text>
      </svg>
      {sub && <div className="sm gsub">{sub}</div>}
    </div>
  );
};

const DONUT_PALETTE = [
  '#6fcf9f', '#7cc4ea', '#e8b863', '#b48be0', '#e58a87',
  '#5fc4b8', '#d8c25e', '#e08db8', '#8c97a8',
];

export const PairDonutChart: React.FC<{ trades: Trade[] }> = ({ trades }) => {
  const { items, total, pairCount } = useMemo(() => {
    const m: Record<string, number> = {};
    trades.forEach((x) => {
      m[x.sym] = (m[x.sym] || 0) + 1;
    });
    let sorted = Object.entries(m).sort((a, b) => b[1] - a[1]);
    const np = sorted.length;
    if (sorted.length > 8) {
      const rest = sorted.slice(8).reduce((t, x) => t + x[1], 0);
      sorted = [...sorted.slice(0, 8), ['Lainnya', rest]];
    }
    return { items: sorted, total: trades.length, pairCount: np };
  }, [trades]);

  if (!total) return null;
  const C = 2 * Math.PI * 44;
  let offset = 0;

  return (
    <div className="dnw">
      <svg className="dn" viewBox="0 0 120 120">
        {items.map(([sym, count], i) => {
          const len = (count / total) * C;
          const dash = Math.max(0, len - (items.length > 1 ? 1.5 : 0));
          const curOffset = -offset;
          offset += len;
          return (
            <circle
              key={sym}
              className="dseg"
              cx="60"
              cy="60"
              r="44"
              stroke={DONUT_PALETTE[i % DONUT_PALETTE.length]}
              strokeDasharray={`${dash.toFixed(2)} ${C.toFixed(2)}`}
              strokeDashoffset={curOffset.toFixed(2)}
            />
          );
        })}
        <text x="60" y="58" textAnchor="middle" className="dnb">
          {total}
        </text>
        <text x="60" y="70" textAnchor="middle" className="dns">
          trade
        </text>
        <text x="60" y="80" textAnchor="middle" className="dns">
          {pairCount} pair
        </text>
      </svg>
      <div className="dlg">
        {items.map(([sym, count], i) => (
          <div key={sym} className="dli">
            <i style={{ background: DONUT_PALETTE[i % DONUT_PALETTE.length] }} />
            <span>{sym}</span>
            <b>{count}</b>
          </div>
        ))}
      </div>
    </div>
  );
};

export const MetallicBars: React.FC<{
  data: [string, number][];
  cur: CurrencyCode;
  withSymbolLogo?: boolean;
}> = ({ data, cur, withSymbolLogo = false }) => {
  const mx = Math.max(1, ...data.map((x) => Math.abs(x[1])));
  return (
    <div>
      {data.map(([label, val], i) => (
        <div key={label} className={`mbar ${val < 0 ? 'ls' : ''}`}>
          <i
            style={{
              width: `${Math.max(8, (Math.abs(val) / mx) * 100)}%`,
              animationDelay: `${i * 90}ms`,
            }}
          />
          <span className="slr">
            {withSymbolLogo && <SymbolBadge symbol={label} />}
            <span className="mt">{label}</span>
          </span>
          <b className="pn">{formatMoneySigned(val, cur)}</b>
        </div>
      ))}
    </div>
  );
};

export const EquityCurveChart: React.FC<{
  trades: Trade[];
  startingBalance: number;
  range: 'week' | 'month' | 'all';
  cur: CurrencyCode;
  maxDrawdownFloor?: number;
}> = ({ trades, startingBalance, range, cur, maxDrawdownFloor }) => {
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);

  const chart = useMemo(() => {
    const all = trades
      .slice()
      .sort((a, b) => a.date.localeCompare(b.date) || a.id - b.id);
    if (!all.length) return null;

    const last = new Date(all[all.length - 1].date).getTime();
    const days = { week: 7, month: 30, all: 9999 }[range];
    const inRange = (x: Trade) => (last - new Date(x.date).getTime()) / 864e5 < days;
    const filtered = all.filter(inRange);
    let e = startingBalance + sum(all.filter((x) => !inRange(x)).map((x) => x.pnl));
    const points = [e];
    filtered.forEach((x) => {
      e += x.pnl;
      points.push(e);
    });

    const W = 800;
    const H = 260;
    const mn = Math.min(...points);
    const mx = Math.max(...points);
    const r = mx - mn || 1;
    const xy = points.map((v, i): [number, number] => [
      44 + (i / (points.length - 1 || 1)) * (W - 56),
      H - 24 - ((v - mn) / r) * (H - 60),
    ]);
    let ddFloorY: number | null = null;
    if (maxDrawdownFloor !== undefined && maxDrawdownFloor > 0) {
      const rawY = H - 24 - ((maxDrawdownFloor - mn) / r) * (H - 60);
      if (rawY >= 24 && rawY <= H - 18) ddFloorY = rawY;
    }
    return { filtered, points, xy, W, H, mn, mx, ddFloorY };
  }, [trades, startingBalance, range, maxDrawdownFloor]);

  if (!chart) return null;

  const { filtered, points, xy, W, H, mn, mx, ddFloorY } = chart;
  const lineStr = xy.map((p) => p.join(',')).join(' ');
  const activePoint = hoverIdx !== null ? xy[hoverIdx] : null;

  const handlePointer = (e: React.PointerEvent<SVGSVGElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const x = ((e.clientX - rect.left) / rect.width) * W;
    let bestIdx = 0;
    let bestDist = 1e9;
    xy.forEach((p, idx) => {
      const dist = Math.abs(p[0] - x);
      if (dist < bestDist) {
        bestDist = dist;
        bestIdx = idx;
      }
    });
    setHoverIdx(bestIdx);
  };

  let tipContent: React.ReactNode = 'Arahkan kursor atau sentuh grafik untuk melihat detail harian.';
  if (hoverIdx !== null) {
    if (hoverIdx === 0) {
      tipContent = (
        <>
          Starting balance <b>{formatAmount(points[0], cur)}</b>
        </>
      );
    } else {
      const t0 = filtered[hoverIdx - 1];
      const dayTrades = trades.filter((y) => y.date === t0.date);
      const dayPnl = sum(dayTrades.map((y) => y.pnl));
      const wr = dayTrades.length
        ? Math.round((dayTrades.filter((y) => y.pnl > 0).length / dayTrades.length) * 100)
        : 0;
      tipContent = (
        <>
          <b>{t0.date}</b> · Daily P&amp;L{' '}
          <b className={dayPnl >= 0 ? 'gn' : 'rd'}>{formatMoneySigned(dayPnl, cur)}</b> ·{' '}
          {dayTrades.length} trade · Win rate {wr}% · Equity{' '}
          <b>{formatAmount(points[hoverIdx], cur)}</b>
        </>
      );
    }
  }

  return (
    <>
      <svg
        viewBox={`0 0 ${W} ${H}`}
        style={{ width: '100%', height: 'auto', touchAction: 'none', cursor: 'crosshair' }}
        onPointerMove={handlePointer}
        onPointerDown={handlePointer}
        onPointerLeave={() => setHoverIdx(null)}
      >
        <defs>
          <linearGradient id="ggReact" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="var(--gn)" stopOpacity="0.22" />
            <stop offset="1" stopColor="var(--gn)" stopOpacity="0" />
          </linearGradient>
        </defs>
        {[0, 1, 2, 3].map((i) => (
          <line
            key={i}
            x1="44"
            x2={W - 8}
            y1={36 + (i * (H - 60)) / 3}
            y2={36 + (i * (H - 60)) / 3}
            stroke="var(--bd)"
          />
        ))}
        <text x="0" y="40" fontSize="11" fill="var(--mu)">
          {formatAmount(mx, cur)}
        </text>
        <text x="0" y={H - 20} fontSize="11" fill="var(--mu)">
          {formatAmount(mn, cur)}
        </text>
        {ddFloorY !== null && maxDrawdownFloor !== undefined && (
          <g>
            <line
              x1="44"
              x2={W - 8}
              y1={ddFloorY}
              y2={ddFloorY}
              stroke="var(--rd)"
              strokeOpacity="0.6"
              strokeWidth="1.2"
              strokeDasharray="5 4"
            />
            <text x={W - 10} y={Math.max(14, ddFloorY - 5)} textAnchor="end" fontSize="10" fill="var(--rd)">
              DD Limit {formatAmount(Math.round(maxDrawdownFloor), cur)}
            </text>
          </g>
        )}
        <polygon
          points={`${xy[0][0]},${H - 24} ${lineStr} ${xy[xy.length - 1][0]},${H - 24}`}
          fill="url(#ggReact)"
        />
        <polyline
          points={lineStr}
          fill="none"
          stroke="var(--gn)"
          strokeWidth="2.4"
          strokeLinejoin="round"
        />
        {activePoint && (
          <>
            <line
              x1={activePoint[0]}
              x2={activePoint[0]}
              y1="20"
              y2={H - 24}
              stroke="var(--mu)"
              strokeDasharray="3 3"
            />
            <circle
              cx={activePoint[0]}
              cy={activePoint[1]}
              r="5.5"
              fill="var(--gn)"
              stroke="var(--sf)"
              strokeWidth="2.5"
            />
          </>
        )}
      </svg>
      <div
        className="tip num"
        style={{
          padding: '8px 12px',
          borderRadius: 'var(--r-inner)',
          background: 'var(--sf2)',
          border: '1px solid var(--bd-1)',
        }}
      >
        {tipContent}
      </div>
    </>
  );
};

/* =====================================================================
   DASHBOARD BENTO WIDGETS (4-Tier Monochrome Liquid Glass)
   ===================================================================== */

export const RrScaleCard: React.FC<{
  label: string;
  rrValue: string;
  profitFactor: string;
  infoTip?: string;
  hintText: string;
}> = ({ label, rrValue, profitFactor, infoTip, hintText }) => {
  const numericRr = parseFloat(rrValue);
  const clamped = Number.isFinite(numericRr) ? Math.max(0, Math.min(3, numericRr)) : 0;
  const pct = (clamped / 3) * 100;
  const tone = !Number.isFinite(numericRr)
    ? 'var(--mu)'
    : numericRr >= 1.5
      ? 'var(--gn)'
      : numericRr >= 1
        ? 'var(--tx)'
        : 'var(--rd)';

  return (
    <div className="card dash-kpi">
      <div className="row sp" style={{ gap: 8 }}>
        <div className="lab row" style={{ gap: 5 }}>
          <span>{label}</span>
          {infoTip && <InfoTip text={infoTip} label={label} />}
        </div>
        <span className="pill neu dash-pf-pill">
          PF <b className="num">{profitFactor}</b>
        </span>
      </div>

      <div className="dash-kpi-val num" style={{ color: Number.isFinite(numericRr) && numericRr > 0 ? 'var(--tx)' : 'var(--mu)' }}>
        {Number.isFinite(numericRr) ? `${numericRr.toFixed(2)}R` : rrValue}
      </div>

      <div className="rr-track-wrap" aria-hidden="true">
        <div className="rr-track">
          <div
            className="rr-track-fill"
            style={{ width: `${pct.toFixed(1)}%`, background: tone }}
          />
          <span
            className="rr-track-dot"
            style={{ left: `${pct.toFixed(1)}%`, borderColor: tone }}
          />
        </div>
        <div className="rr-ticks num">
          <span>0</span>
          <span>1R</span>
          <span>2R</span>
          <span>3R</span>
        </div>
      </div>

      <div className="sm dash-kpi-foot">{hintText}</div>
    </div>
  );
};

export const WinRateRingCard: React.FC<{
  label: string;
  winRate: number;
  wins: number;
  losses: number;
  total: number;
  subtitle: string;
}> = ({ label, winRate, wins, losses, total, subtitle }) => {
  const clamped = Math.max(0, Math.min(100, Number(winRate) || 0));
  const tickCount = 36;
  const activeTicks = total > 0 ? Math.round((clamped / 100) * tickCount) : 0;
  const ringColor = total === 0
    ? 'var(--mu)'
    : clamped >= 55
      ? 'var(--gn)'
      : clamped >= 45
        ? 'var(--yl)'
        : 'var(--rd)';
  const totalWL = wins + losses;
  const winBarPct = totalWL > 0 ? (wins / totalWL) * 100 : 0;
  const lossBarPct = totalWL > 0 ? (losses / totalWL) * 100 : 0;

  return (
    <div className="card dash-kpi dash-wr-card">
      <div className="wr-ring-wrap">
        <svg className="wr-ring" viewBox="0 0 112 112" aria-label={`${label} ${clamped}%`}>
          {Array.from({ length: tickCount }).map((_, i) => {
            const angleDeg = (i / tickCount) * 360 - 90;
            const isActive = i < activeTicks;
            return (
              <line
                key={i}
                x1="56"
                y1="9"
                x2="56"
                y2="19"
                stroke={isActive ? ringColor : 'var(--bd-2)'}
                strokeWidth={isActive ? '2.6' : '2'}
                strokeLinecap="round"
                opacity={isActive ? 0.96 : 0.45}
                transform={`rotate(${angleDeg} 56 56)`}
              />
            );
          })}
          <text x="56" y="57" textAnchor="middle" className="wr-ring-val num">
            {total > 0 ? `${Math.round(clamped)}%` : '–'}
          </text>
          <text x="56" y="71" textAnchor="middle" className="wr-ring-lbl">
            {label}
          </text>
        </svg>
      </div>

      <div className="wr-meta">
        <div className="row sp" style={{ gap: 6 }}>
          <span className="lab">Wins / Losses</span>
          <span className="pill neu num" style={{ fontSize: 10.5, padding: '2px 8px' }}>
            {subtitle}
          </span>
        </div>

        <div className="wl-split-bar" aria-hidden="true">
          <span
            className="wl-split-win"
            style={{ width: `${winBarPct.toFixed(1)}%` }}
          />
          <span
            className="wl-split-loss"
            style={{ width: `${lossBarPct.toFixed(1)}%` }}
          />
        </div>

        <div className="row sp num" style={{ fontSize: 12.5 }}>
          <span>
            <b className="gn">{wins}W</b>
            <span className="sm"> · {totalWL > 0 ? `${Math.round(winBarPct)}%` : '0%'}</span>
          </span>
          <span>
            <b className="rd">{losses}L</b>
            <span className="sm"> · {totalWL > 0 ? `${Math.round(lossBarPct)}%` : '0%'}</span>
          </span>
        </div>
      </div>
    </div>
  );
};

export const AvgWinLossCard: React.FC<{
  label: string;
  winLabel: string;
  lossLabel: string;
  avgWin: number;
  avgLoss: number;
  winFormatted: string;
  lossFormatted: string;
  payoffLabel: string;
  payoffValue: string;
}> = ({
  label,
  winLabel,
  lossLabel,
  avgWin,
  avgLoss,
  winFormatted,
  lossFormatted,
  payoffLabel,
  payoffValue,
}) => {
  const maxVal = Math.max(1, Math.abs(avgWin), Math.abs(avgLoss));
  const winPct = avgWin > 0 ? Math.max(6, (Math.abs(avgWin) / maxVal) * 100) : 0;
  const lossPct = avgLoss > 0 ? Math.max(6, (Math.abs(avgLoss) / maxVal) * 100) : 0;

  return (
    <div className="card dash-kpi">
      <div className="row sp" style={{ gap: 8 }}>
        <span className="lab">{label}</span>
        <span className="pill neu dash-pf-pill">
          {payoffLabel} <b className="num">{payoffValue}</b>
        </span>
      </div>

      <div className="awl-rows">
        <div className="awl-row">
          <div className="row sp" style={{ fontSize: 12.5 }}>
            <span className="sm">{winLabel}</span>
            <b className="gn num">{winFormatted}</b>
          </div>
          <div className="awl-track">
            <span className="awl-fill win" style={{ width: `${winPct.toFixed(1)}%` }} />
          </div>
        </div>

        <div className="awl-row">
          <div className="row sp" style={{ fontSize: 12.5 }}>
            <span className="sm">{lossLabel}</span>
            <b className="rd num">{lossFormatted}</b>
          </div>
          <div className="awl-track">
            <span className="awl-fill loss" style={{ width: `${lossPct.toFixed(1)}%` }} />
          </div>
        </div>
      </div>
    </div>
  );
};

export interface WeeklyDayPoint {
  key: string;
  shortLabel: string;
  pnl: number;
  count: number;
  isToday: boolean;
  isFuture: boolean;
}

export const WeeklyPulseCard: React.FC<{
  title: string;
  rangeLabel: string;
  totalPnlFormatted: string;
  totalPnlPositive: boolean;
  hasAnyTrades: boolean;
  weekTradesCount: number;
  weekWinRate: number;
  days: WeeklyDayPoint[];
  emptyText: string;
  tradesLabel: string;
  winRateLabel: string;
  formatDayPnl: (pnl: number) => string;
}> = ({
  title,
  rangeLabel,
  totalPnlFormatted,
  totalPnlPositive,
  hasAnyTrades,
  weekTradesCount,
  weekWinRate,
  days,
  emptyText,
  tradesLabel,
  winRateLabel,
  formatDayPnl,
}) => {
  const maxAbs = Math.max(1, ...days.map((d) => Math.abs(d.pnl)));

  return (
    <div className="card dash-bento-card">
      <div className="row sp" style={{ gap: 8 }}>
        <b style={{ fontSize: 14 }}>{title}</b>
        <span className="sm" style={{ fontSize: 11.5 }}>{rangeLabel}</span>
      </div>

      <div
        className={`dash-wk-total num ${hasAnyTrades ? (totalPnlPositive ? 'gn' : 'rd') : ''}`}
      >
        {hasAnyTrades ? totalPnlFormatted : '–'}
      </div>

      <div className="row" style={{ gap: 6, flexWrap: 'wrap', marginBottom: 14 }}>
        <span className="pill neu num" style={{ fontSize: 11, padding: '3px 9px' }}>
          {tradesLabel} <b>{hasAnyTrades ? weekTradesCount : '–'}</b>
        </span>
        <span className="pill neu num" style={{ fontSize: 11, padding: '3px 9px' }}>
          {winRateLabel} <b>{hasAnyTrades ? `${weekWinRate}%` : '–'}</b>
        </span>
      </div>

      <div className="wk-strips">
        {days.map((d) => {
          const fillPct = d.count > 0 ? Math.max(14, Math.round((Math.abs(d.pnl) / maxAbs) * 100)) : 0;
          const fillTone = d.pnl >= 0 ? 'win' : 'loss';
          return (
            <div
              key={d.key}
              className={`wk-col ${d.isToday ? 'today' : ''}`}
              title={`${d.key}: ${d.count > 0 ? `${formatDayPnl(d.pnl)} (${d.count} trade)` : 'No trades'}`}
            >
              <div className={`wk-slot ${d.isFuture ? 'future' : ''}`}>
                {d.count > 0 && (
                  <div
                    className={`wk-fill ${fillTone}`}
                    style={{ height: `${fillPct}%` }}
                  />
                )}
              </div>
              <span className={`wk-day ${d.isToday ? 'today' : ''}`}>
                {d.shortLabel}
              </span>
              {d.isToday && <span className="wk-today-dot" aria-hidden="true" />}
            </div>
          );
        })}
      </div>

      {!hasAnyTrades && (
        <div className="sm" style={{ fontSize: 11.5, marginTop: 10 }}>
          {emptyText}
        </div>
      )}
    </div>
  );
};

export const MiniScoreRadarCard: React.FC<{
  title: string;
  score: ScoreIndexResult;
  ctaLabel: string;
  onOpenDetail: () => void;
}> = ({ title, score, ctaLabel, onOpenDetail }) => {
  const cx = 130;
  const cy = 96;
  const R = 64;
  const N = score.ax.length;
  const ang = (i: number) => -Math.PI / 2 + (i * 2 * Math.PI) / N;
  const pt = (i: number, r: number): [number, number] => [
    cx + r * Math.cos(ang(i)),
    cy + r * Math.sin(ang(i)),
  ];
  const polyPoints = (r: number) =>
    score.ax.map((_, i) => pt(i, r).map((v) => v.toFixed(1)).join(',')).join(' ');
  const dataPts = score.ax.map((a, i) => pt(i, (R * a[1]) / 100));
  const keyAxes = score.ax.filter((a) => ['WR', 'RR', 'SL usage'].includes(a[0]));
  const accentColor = score.tot >= 60 ? 'var(--gn)' : score.tot >= 40 ? 'var(--yl)' : 'var(--rd)';

  return (
    <div className="card dash-bento-card dash-score-card">
      <div className="row sp" style={{ gap: 8 }}>
        <b style={{ fontSize: 14 }}>{title}</b>
        <button type="button" className="auth-link" style={{ fontSize: 12 }} onClick={onOpenDetail}>
          {ctaLabel}
        </button>
      </div>

      <div className="row" style={{ alignItems: 'baseline', gap: 6, marginTop: 4 }}>
        <span className="dash-score-big num" style={{ color: accentColor }}>
          {score.tot.toFixed(1)}
        </span>
        <span className="sm num">/ 100</span>
      </div>

      <svg className="dash-mini-radar" viewBox="0 0 260 192" aria-label={`${title} ${score.tot.toFixed(1)}`}>
        {[0.33, 0.66, 1].map((k) => (
          <polygon
            key={k}
            points={polyPoints(R * k)}
            fill="none"
            stroke="var(--bd-2)"
            strokeWidth={k === 1 ? 1.1 : 0.7}
            opacity={k === 1 ? 0.9 : 0.45}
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
              stroke="var(--bd-2)"
              strokeWidth="0.7"
              opacity="0.55"
            />
          );
        })}
        <polygon
          points={dataPts.map((p) => p.map((v) => v.toFixed(1)).join(',')).join(' ')}
          fill={accentColor}
          fillOpacity="0.16"
          stroke={accentColor}
          strokeWidth="1.8"
          strokeLinejoin="round"
        />
        {dataPts.map((p, i) => (
          <circle
            key={score.ax[i][0]}
            cx={p[0].toFixed(1)}
            cy={p[1].toFixed(1)}
            r="3"
            fill={accentColor}
            stroke="var(--sf)"
            strokeWidth="1.4"
          >
            <title>
              {score.ax[i][0]}: {score.ax[i][1].toFixed(0)}/100 ({score.ax[i][2]})
            </title>
          </circle>
        ))}
        {score.ax.map((a, i) => {
          const p = pt(i, R + 14);
          const c = Math.cos(ang(i));
          const s = Math.sin(ang(i));
          const shortLbl =
            a[0] === 'Consistency'
              ? 'Cons.'
              : a[0] === 'Calmar Ratio'
                ? 'Calmar'
                : a[0] === 'Daily Return'
                  ? 'Daily'
                  : a[0] === 'SL usage'
                    ? 'SL'
                    : a[0];
          return (
            <text
              key={a[0]}
              x={p[0].toFixed(1)}
              y={(p[1] + (s < -0.5 ? -2 : s > 0.5 ? 9 : 3)).toFixed(1)}
              textAnchor={c > 0.3 ? 'start' : c < -0.3 ? 'end' : 'middle'}
              className="dash-mini-radar-lbl"
            >
              {shortLbl}
            </text>
          );
        })}
      </svg>

      <div className="dash-score-chips">
        {keyAxes.map((ax) => (
          <span key={ax[0]} className="pill neu num" style={{ fontSize: 10.5, padding: '3px 8px' }}>
            {ax[0] === 'SL usage' ? 'SL' : ax[0]} <b>{ax[2]}</b>
          </span>
        ))}
      </div>
    </div>
  );
};
