import React, { useMemo, useState } from 'react';
import type { CurrencyCode, Trade } from '@/core/types/journal';
import {
  formatAmount,
  formatMoneySigned,
  sum,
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
