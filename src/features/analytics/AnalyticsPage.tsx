import React, { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { BarChart3 } from 'lucide-react';
import {
  calcAccountStats,
  filterTradesByPeriod,
  formatMoneySigned,
  groupPnlByField,
  hasPlanAccess,
  type PeriodFilter,
} from '@/core/calc/tradingMath';
import { useAppState } from '@/core/state/AppStateContext';
import { useTranslation } from '@/shared/i18n/useTranslation';
import {
  GaugeCard,
  MetallicBars,
  PairDonutChart,
  StatCard,
} from '@/shared/ui/Charts';
import { UpgradePromptBanner } from '@/shared/ui/UpgradePromptBanner';

export const AnalyticsPage: React.FC = () => {
  const { state, activeAccount, trades } = useAppState();
  const { L } = useTranslation();
  const navigate = useNavigate();
  const [period, setPeriod] = useState<PeriodFilter>('all');
  const [sectionTab, setSectionTab] = useState<'overview' | 'sessions' | 'mindset'>('overview');
  const hasPlus = hasPlanAccess(state.settings, 'plus');

  useEffect(() => {
    try {
      const raw = localStorage.getItem('rtj_v3_onboard_manual');
      const parsed = raw ? (JSON.parse(raw) as Record<string, boolean>) : {};
      if (!parsed.review) {
        localStorage.setItem('rtj_v3_onboard_manual', JSON.stringify({ ...parsed, review: true }));
        window.dispatchEvent(new Event('rtj-onboarding-change'));
      }
    } catch {
      // ignore storage restrictions
    }
  }, []);

  const periodTrades = useMemo(
    () => filterTradesByPeriod(trades, period),
    [trades, period]
  );

  const stats = useMemo(
    () => calcAccountStats(periodTrades, activeAccount.bal),
    [periodTrades, activeAccount.bal]
  );

  const bySession = useMemo(() => groupPnlByField(periodTrades, 'sess'), [periodTrades]);
  const bySymbol = useMemo(() => groupPnlByField(periodTrades, 'sym'), [periodTrades]);
  const byConf = useMemo(() => groupPnlByField(periodTrades, 'conf', true), [periodTrades]);
  const byEmo = useMemo(() => groupPnlByField(periodTrades, 'emo'), [periodTrades]);

  if (!trades.length) {
    return (
      <div className="empty card">
        <div style={{ marginBottom: 10, color: 'var(--mu)' }}>
          <BarChart3 size={30} strokeWidth={1.75} />
        </div>
        <p>{L('Analytics muncul setelah ada trade.', 'Analytics will appear once you add trades.')}</p>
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

  const expectancy = Math.round((stats.wr / 100) * stats.aw + ((100 - stats.wr) / 100) * stats.al);
  const fm = (v: number) => formatMoneySigned(v, state.cur);
  const wrColor = `hsl(${Math.round(Math.max(0, Math.min(100, stats.wr)) * 1.35)},58%,62%)`;

  return (
    <div>
      <div className="row sp an-controls" style={{ marginBottom: 14 }}>
        <div className="seg an-tabs">
          {(
            [
              ['overview', L('Ringkasan', 'Overview')],
              ['sessions', L('Sesi & Pair', 'Time & Pairs')],
              ['mindset', L('Konfluensi & Mindset', 'Setup & Mindset')],
            ] as const
          ).map(([k, lbl]) => (
            <button
              key={k}
              type="button"
              className={sectionTab === k ? 'on' : ''}
              onClick={() => setSectionTab(k)}
            >
              {lbl}
            </button>
          ))}
        </div>
        <div className="row an-period-row" style={{ gap: 8 }}>
          <span className="sm an-count">
            {periodTrades.length} / {trades.length} {L('trade', 'trades')}
          </span>
          <div className="seg an-period-seg">
            {(
              [
                ['7d', L('7H', '7D')],
                ['30d', L('30H', '30D')],
                ['month', L('Bulan Ini', 'This Month')],
                ['all', L('Semua', 'All')],
              ] as const
            ).map(([k, lbl]) => (
              <button
                key={k}
                type="button"
                className={period === k ? 'on' : ''}
                onClick={() => setPeriod(k)}
              >
                {lbl}
              </button>
            ))}
          </div>
        </div>
      </div>

      <div className="grid g4">
        <StatCard
          label={L('Total Trade', 'Total Trades')}
          value={stats.n}
          badge={`Win Rate ${stats.wr}%`}
          badgeTone={stats.wr >= 50 ? 'gn' : 'yl'}
        />
        <StatCard
          label="Expectancy"
          value={fm(expectancy)}
          tone={expectancy >= 0 ? 'gn' : 'rd'}
          badge={`Profit Factor ${stats.pf}`}
          badgeTone={expectancy >= 0 ? 'gn' : 'rd'}
        />
        <StatCard
          label="Avg Win / Avg Loss"
          value={fm(stats.aw)}
          tone="gn"
          badge={`Loss ${fm(stats.al)}`}
          badgeTone="rd"
        />
        <StatCard
          label={L('Sesi Terbaik', 'Best Session')}
          value={bySession[0]?.[0] || '–'}
          badge={`${L('Terburuk', 'Worst')}: ${bySession[bySession.length - 1]?.[0] || '–'}`}
          badgeTone="neutral"
        />
      </div>

      {sectionTab === 'overview' && (
        <div className="grid ge" style={{ marginTop: 14 }}>
          <GaugeCard
            label="Win Rate"
            percent={stats.wr}
            color={wrColor}
            text={`${stats.wr}%`}
            sub={`${stats.w}W · ${stats.l}L · ${stats.n} trades`}
          />
          <div className="card">
            <b>{L('Distribusi Pair', 'Pair Distribution')}</b>
            <div style={{ marginTop: 12 }}>
              {hasPlus ? (
                <PairDonutChart trades={periodTrades} />
              ) : (
                <UpgradePromptBanner
                  requiredPlan="plus"
                  compact
                  title={L('Distribusi Pair (Paket Plus)', 'Pair Distribution (Plus Plan)')}
                  description={L(
                    'Upgrade ke Plus untuk melihat visualisasi distribusi pair, konfluensi, dan emosi lengkap.',
                    'Upgrade to Plus to unlock pair distribution, confluence, and emotion breakdowns.'
                  )}
                />
              )}
            </div>
          </div>
        </div>
      )}

      {sectionTab === 'sessions' && (
        <div className="grid ge" style={{ marginTop: 14 }}>
          <div className="card">
            <b>{L('Performa per Sesi', 'Performance by Session')}</b>
            <MetallicBars data={bySession} cur={state.cur} />
          </div>
          <div className="card">
            <b>{L('Performa per Simbol', 'Performance by Symbol')}</b>
            <MetallicBars data={bySymbol} cur={state.cur} withSymbolLogo />
          </div>
        </div>
      )}

      {sectionTab === 'mindset' && (
        <div style={{ marginTop: 14 }}>
          {!hasPlus ? (
            <UpgradePromptBanner
              requiredPlan="plus"
              title={L('Analitik Konfluensi & Emosi', 'Confluence & Emotion Analytics')}
              description={L(
                'Paket Free mencakup analitik per sesi dan per simbol. Upgrade ke Plus untuk evaluasi performa per konfluensi dan emosi.',
                'Free includes session & symbol analytics. Upgrade to Plus for confluence and emotion performance analytics.'
              )}
            />
          ) : (
            <div className="grid ge">
              <div className="card">
                <b>{L('Performa per Konfluensi', 'Performance by Confluence')}</b>
                {byConf.length ? (
                  <MetallicBars data={byConf} cur={state.cur} />
                ) : (
                  <p className="sm">{L('Belum ada tag konfluensi.', 'No confluence tags yet.')}</p>
                )}
              </div>
              <div className="card">
                <b>{L('Performa per Emosi', 'Performance by Emotion')}</b>
                <MetallicBars data={byEmo} cur={state.cur} />
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
