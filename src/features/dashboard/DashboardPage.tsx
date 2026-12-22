import React, { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowRight, BarChart3, Check, X } from 'lucide-react';
import {
  buildRiskAlerts,
  calcAccountStats,
  calcDrawdownInfo,
  calcScoreIndex,
  filterTradesByPeriod,
  formatAmount,
  formatMoneySigned,
  formatTradeDate,
  sum,
  todayIso,
  type PeriodFilter,
} from '@/core/calc/tradingMath';
import { useAppState } from '@/core/state/AppStateContext';
import type { Trade } from '@/core/types/journal';
import { useTranslation } from '@/shared/i18n/useTranslation';
import { SymbolBadge } from '@/shared/symbols/SymbolBadge';
import {
  AvgWinLossCard,
  EquityCurveChart,
  MiniScoreRadarCard,
  RrScaleCard,
  WeeklyPulseCard,
  WinRateRingCard,
  type WeeklyDayPoint,
} from '@/shared/ui/Charts';
import { RiskAlertBanner } from '@/shared/ui/Primitives';
import { TradeDetailModal } from '@/features/journal/TradeDetailModal';

export const DashboardPage: React.FC = () => {
  const { state, activeAccount, trades } = useAppState();
  const { L, lang } = useTranslation();
  const navigate = useNavigate();
  const [period, setPeriod] = useState<PeriodFilter>('all');
  const [selectedTrade, setSelectedTrade] = useState<Trade | null>(null);
  const [onboardDismissed, setOnboardDismissed] = useState<boolean>(() => {
    try {
      return localStorage.getItem('rtj_v3_onboard_dismissed') === '1';
    } catch {
      return false;
    }
  });
  const [manualSteps, setManualSteps] = useState<Record<string, boolean>>(() => {
    try {
      return JSON.parse(localStorage.getItem('rtj_v3_onboard_manual') || '{}');
    } catch {
      return {};
    }
  });

  useEffect(() => {
    const syncOnboard = () => {
      try {
        setOnboardDismissed(localStorage.getItem('rtj_v3_onboard_dismissed') === '1');
      } catch {
        setOnboardDismissed(false);
      }
    };
    window.addEventListener('rtj-onboarding-change', syncOnboard);
    return () => window.removeEventListener('rtj-onboarding-change', syncOnboard);
  }, []);

  const toggleManualStep = (id: string) => {
    setManualSteps((prev) => {
      const next = { ...prev, [id]: !prev[id] };
      try {
        localStorage.setItem('rtj_v3_onboard_manual', JSON.stringify(next));
      } catch {
        // ignore storage quota
      }
      return next;
    });
  };

  const dismissOnboarding = () => {
    setOnboardDismissed(true);
    try {
      localStorage.setItem('rtj_v3_onboard_dismissed', '1');
    } catch {
      // ignore storage quota
    }
    window.dispatchEvent(new Event('rtj-onboarding-change'));
  };

  const periodTrades = useMemo(
    () => filterTradesByPeriod(trades, period),
    [trades, period]
  );

  const stats = useMemo(
    () => calcAccountStats(periodTrades, activeAccount.bal),
    [periodTrades, activeAccount.bal]
  );
  const fullStats = useMemo(
    () => calcAccountStats(trades, activeAccount.bal),
    [trades, activeAccount.bal]
  );
  const dd = useMemo(() => calcDrawdownInfo(activeAccount), [activeAccount]);
  const alerts = useMemo(
    () => buildRiskAlerts(activeAccount, state.cur, L, state.settings.nt),
    [activeAccount, state.cur, L, state.settings.nt]
  );

  const periodEquityOffset = useMemo(() => {
    if (period === 'all') return activeAccount.bal;
    const periodIds = new Set(periodTrades.map((t) => t.id));
    const priorPnl = sum(trades.filter((t) => !periodIds.has(t.id)).map((t) => t.pnl));
    return activeAccount.bal + priorPnl;
  }, [period, periodTrades, trades, activeAccount.bal]);

  const greeting = (() => {
    const h = new Date().getHours();
    if (h < 11) return L('Selamat pagi', 'Good morning');
    if (h < 15) return L('Selamat siang', 'Good afternoon');
    if (h < 19) return L('Selamat sore', 'Good evening');
    return L('Selamat malam', 'Good evening');
  })();
  const firstName = (state.prof.name || state.prof.user || 'Trader').trim().split(/\s+/)[0];

  const onboardingSteps = useMemo(() => {
    const hasAccountSetup =
      activeAccount.dd > 0 ||
      activeAccount.target > 0 ||
      (activeAccount.ddd || 0) > 0 ||
      activeAccount.bal !== 10000 ||
      Object.keys(state.ACC).length > 1;
    const hasStrategy =
      Object.keys(state.rules || {}).length > 0 ||
      trades.some((t) => t.strat && t.strat.toLowerCase() !== 'unassigned');
    const hasFirstTrade = fullStats.n > 0 || Boolean(activeAccount.br);
    const hasAnalyticsReady = fullStats.n >= 3;

    return [
      {
        id: 'account',
        done: Boolean(hasAccountSetup || manualSteps.account),
        title: L('Atur Balance & Batas Drawdown', 'Set Balance & Drawdown Limits'),
        desc: L(
          'Sesuaikan modal awal, target profit, atau batas rugi akun Anda.',
          'Configure starting balance, profit target, or drawdown limits.'
        ),
        cta: L('Buka Akun', 'Open Account'),
        path: '/app/account',
      },
      {
        id: 'strategy',
        done: Boolean(hasStrategy || manualSteps.strategy),
        title: L('Buat Strategi / Playbook', 'Create Strategy / Playbook'),
        desc: L(
          'Catat aturan entry agar performa tiap setup terukur di Analitik.',
          'Define setup rules so each playbook can be measured in Analytics.'
        ),
        cta: L('Buat Strategi', 'Strategies'),
        path: '/app/strategies',
      },
      {
        id: 'trade',
        done: Boolean(hasFirstTrade || manualSteps.trade),
        title: L('Catat Trade Pertama atau Sambung Broker', 'Log First Trade or Connect Broker'),
        desc: L(
          'Input manual, Voice Entry, Impor CSV/HTML, atau Auto-Sync MT5/Crypto.',
          'Log manually, use Voice Entry, Import CSV/HTML, or Auto-Sync MT5/Crypto.'
        ),
        cta: L('Tambah Trade', 'Add Trade'),
        path: '/app/add',
      },
      {
        id: 'review',
        done: Boolean(hasAnalyticsReady || manualSteps.review),
        title: L('Cek Analitik & Cetak Sertifikat', 'Review Analytics & Certificates'),
        desc: L(
          'Evaluasi win rate, emosi, dan buat sertifikat kinerja PNG atau Video.',
          'Evaluate win rate, psychology, and export PNG or Video certificates.'
        ),
        cta: L('Buka Sertifikat', 'Certificates'),
        path: '/app/certificate',
      },
    ];
  }, [activeAccount, state.ACC, state.rules, trades, fullStats.n, manualSteps, L]);

  const completedSteps = onboardingSteps.filter((s) => s.done).length;
  const showOnboarding = !onboardDismissed && completedSteps < onboardingSteps.length;

  const renderOnboardingCard = () =>
    showOnboarding ? (
      <div className="card onboard-card">
        <div className="row sp" style={{ gap: 10 }}>
          <div>
            <div className="lab" style={{ marginBottom: 2 }}>
              {L('PANDUAN MULAI CEPAT', 'QUICK START CHECKLIST')} · {completedSteps}/
              {onboardingSteps.length}
            </div>
            <b style={{ fontSize: 15 }}>
              {L('4 Langkah Siapkan Workspace Trading Anda', '4 Steps to Set Up Your Trading Workspace')}
            </b>
          </div>
          <button
            type="button"
            className="btn sec"
            style={{ padding: '5px 10px', fontSize: 11.5 }}
            onClick={dismissOnboarding}
          >
            <X size={13} /> {L('Tutup', 'Dismiss')}
          </button>
        </div>

        <div className="onboard-bar">
          <div
            className="onboard-bar-fill"
            style={{ width: `${Math.round((completedSteps / onboardingSteps.length) * 100)}%` }}
          />
        </div>

        <div className="onboard-grid">
          {onboardingSteps.map((step) => (
            <div key={step.id} className={`onboard-step ${step.done ? 'done' : ''}`}>
              <div className="row" style={{ alignItems: 'flex-start', gap: 10, minWidth: 0 }}>
                <button
                  type="button"
                  className={`onboard-check ${step.done ? 'on' : ''}`}
                  title={L('Tandai selesai', 'Toggle step completion')}
                  aria-label={step.title}
                  onClick={() => toggleManualStep(step.id)}
                >
                  <Check size={12} strokeWidth={2.6} />
                </button>
                <div style={{ minWidth: 0 }}>
                  <div
                    style={{
                      fontSize: 13,
                      fontWeight: 600,
                      textDecoration: step.done ? 'line-through' : 'none',
                      opacity: step.done ? 0.72 : 1,
                    }}
                  >
                    {step.title}
                  </div>
                  <div className="sm" style={{ fontSize: 11.5, marginTop: 2, lineHeight: 1.45 }}>
                    {step.desc}
                  </div>
                </div>
              </div>
              <button
                type="button"
                className="btn sec"
                style={{ padding: '5px 9px', fontSize: 11.5, flexShrink: 0 }}
                onClick={() => {
                  if (step.id === 'review' && !manualSteps.review) {
                    toggleManualStep('review');
                  }
                  navigate(step.path);
                }}
              >
                <span>{step.cta}</span>
                <ArrowRight size={12} />
              </button>
            </div>
          ))}
        </div>
      </div>
    ) : null;

  if (!fullStats.n) {
    return (
      <div>
        <div className="lqg">
          <small>{L('Ringkasan Akun', 'Account Overview')}</small>
          <h2>
            {greeting}, {firstName}
          </h2>
        </div>
        {renderOnboardingCard()}
        <div className="empty card">
          <div style={{ marginBottom: 10, color: 'var(--mu)' }}>
            <BarChart3 size={30} strokeWidth={1.75} />
          </div>
          <p>{L('Belum ada trade di akun ini.', 'No trades in this account yet.')}</p>
          <div className="row" style={{ justifyContent: 'center', gap: 10 }}>
            <button type="button" className="btn y" onClick={() => navigate('/app/add')}>
              + {L('Tambah Trade', 'Add Trade')}
            </button>
            <button type="button" className="btn sec" onClick={() => navigate('/app/broker')}>
              {L('Sambung Broker / Impor CSV', 'Connect Broker / Import CSV')}
            </button>
          </div>
        </div>
      </div>
    );
  }

  const scoreIndex = useMemo(
    () => calcScoreIndex(trades, activeAccount.bal),
    [trades, activeAccount.bal]
  );

  const weeklyPulse = useMemo(() => {
    const now = new Date();
    const dayOfWeek = (now.getDay() + 6) % 7; // Mon = 0 .. Sun = 6
    const monday = new Date(now.getFullYear(), now.getMonth(), now.getDate() - dayOfWeek);
    const todayKey = todayIso(now);
    const shortLabels = lang === 'en' ? ['M', 'T', 'W', 'T', 'F'] : ['S', 'S', 'R', 'K', 'J'];

    const days: WeeklyDayPoint[] = [];
    const weekTrades: Trade[] = [];
    for (let i = 0; i < 5; i++) {
      const d = new Date(monday.getFullYear(), monday.getMonth(), monday.getDate() + i);
      const key = todayIso(d);
      const dayList = trades.filter((t) => t.date === key);
      weekTrades.push(...dayList);
      days.push({
        key,
        shortLabel: shortLabels[i],
        pnl: sum(dayList.map((t) => t.pnl)),
        count: dayList.length,
        isToday: key === todayKey,
        isFuture: key > todayKey,
      });
    }

    const friday = new Date(monday.getFullYear(), monday.getMonth(), monday.getDate() + 4);
    const fmt = (dt: Date) =>
      dt.toLocaleDateString(lang === 'en' ? 'en-US' : 'id-ID', {
        month: 'short',
        day: 'numeric',
      });
    const totalPnl = sum(weekTrades.map((t) => t.pnl));
    const winCount = weekTrades.filter((t) => t.pnl > 0).length;
    const winRate = weekTrades.length ? Math.round((winCount / weekTrades.length) * 100) : 0;

    return {
      days,
      rangeLabel: `${fmt(monday)} – ${fmt(friday)}`,
      totalPnl,
      hasAnyTrades: weekTrades.length > 0,
      count: weekTrades.length,
      winRate,
    };
  }, [trades, lang]);

  const gaugeColor = (p: number) => (p >= 0.8 ? 'var(--rd)' : p >= 0.5 ? 'var(--yl)' : 'var(--gn)');
  const hidePnl = !!state.settings.hide;
  const fa = (v: number) => (hidePnl ? '••••' : formatAmount(v, state.cur));
  const fm = (v: number) => (hidePnl ? '••••' : formatMoneySigned(v, state.cur));
  const eqPctStr =
    activeAccount.bal > 0
      ? `${fullStats.tot >= 0 ? '+' : ''}${(((fullStats.eq - activeAccount.bal) / activeAccount.bal) * 100).toFixed(2)}%`
      : activeAccount.type;
  const payoffRatio =
    stats.al > 0 ? (stats.aw / stats.al).toFixed(2) : stats.aw > 0 ? '∞' : '–';
  const activeGuards = [
    activeAccount.dd > 0
      ? {
          key: 'maxdd',
          label: `Max Drawdown ${dd.ty === 'trailing' ? '(Trailing)' : '(Static)'}`,
          pct: Math.max(0, Math.min(100, dd.pct * 100)),
          color: gaugeColor(dd.pct),
          valueText: `${Math.round(dd.pct * 100)}%`,
          sub: `${fa(Math.round(dd.used))} / ${fa(activeAccount.dd)} · ${L('Sisa ', 'Left ')}${fa(Math.max(0, Math.round(dd.left)))}`,
        }
      : null,
    (activeAccount.ddd || 0) > 0
      ? {
          key: 'dailydd',
          label: 'Daily Drawdown',
          pct: Math.max(0, Math.min(100, dd.dpct * 100)),
          color: gaugeColor(dd.dpct),
          valueText: `${Math.round(dd.dpct * 100)}%`,
          sub: `${dd.dday} · ${fm(Math.round(dd.dl))} / ${L('batas ', 'limit ')}${fa(activeAccount.ddd || 0)}`,
        }
      : null,
    activeAccount.target > 0
      ? {
          key: 'target',
          label: 'Target Profit',
          pct: Math.max(0, Math.min(100, dd.tp * 100)),
          color: 'var(--gn)',
          valueText: `${Math.max(0, Math.round(dd.tp * 100))}%`,
          sub:
            dd.tp >= 1
              ? L('Target tercapai', 'Target reached')
              : `${fm(Math.round(dd.profit))} / ${fa(activeAccount.target)}`,
        }
      : null,
  ].filter((g): g is NonNullable<typeof g> => g !== null);

  return (
    <div>
      <div className="lqg">
        <small>{L('Ringkasan Akun', 'Account Overview')}</small>
        <h2>
          {greeting}, {firstName}
        </h2>
      </div>

      {renderOnboardingCard()}

      <div className="row sp dash-toolbar" style={{ marginBottom: 14, gap: 10, flexWrap: 'wrap' }}>
        <div>
          <b style={{ fontSize: 16 }}>{state.acc}</b>{' '}
          <span className="sm">
            · {activeAccount.type} · {L('Balance awal', 'Starting balance')} {fa(activeAccount.bal)}
          </span>
        </div>
        <div className="seg">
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

      {alerts.map(([tone, msg], idx) => (
        <RiskAlertBanner key={idx} tone={tone} message={msg} />
      ))}

      {/* Row 1: 3 High-Signal Visual KPI Cards */}
      <div className="grid dash-top-grid" style={{ marginBottom: 14 }}>
        <RrScaleCard
          label={L('Avg R:R', 'Avg R:R')}
          rrValue={stats.rr}
          profitFactor={stats.pf}
          infoTip={L(
            'Rata-rata rasio Risk-to-Reward beserta Profit Factor. PF di atas 1.5 menandakan edge trading sehat.',
            'Average Risk-to-Reward ratio paired with Profit Factor. A PF above 1.5 indicates a healthy trading edge.'
          )}
          hintText={L(
            'Target ideal 1.5R – 2.5R untuk konsistensi.',
            'Sweet spot is 1.5R – 2.5R for consistency.'
          )}
        />

        <WinRateRingCard
          label={L('Win Rate', 'Win Rate')}
          winRate={stats.wr}
          wins={stats.w}
          losses={stats.l}
          total={stats.n}
          subtitle={`${stats.n} ${L('trade', 'trades')}`}
        />

        <AvgWinLossCard
          label={L('Avg Win / Loss', 'Avg Win / Loss')}
          winLabel={L('Rata-rata Win', 'Avg Win')}
          lossLabel={L('Rata-rata Loss', 'Avg Loss')}
          avgWin={stats.aw}
          avgLoss={stats.al}
          winFormatted={stats.aw > 0 ? fm(Math.round(stats.aw)) : '–'}
          lossFormatted={stats.al > 0 ? fm(-Math.round(stats.al)) : '–'}
          payoffLabel="Ratio"
          payoffValue={payoffRatio}
        />
      </div>

      {/* Row 2: 3-Column Bento — Equity Curve | Weekly Pulse | Mini Score Index */}
      <div className="grid dash-bento-grid" style={{ marginBottom: 14 }}>
        <div className="card dash-bento-card">
          <div className="row sp" style={{ marginBottom: 6, gap: 8, flexWrap: 'wrap' }}>
            <div>
              <span className="lab">{L('Equity Curve & P&L', 'Equity Curve & P&L')}</span>
              <div className="row" style={{ gap: 8, marginTop: 2, flexWrap: 'wrap' }}>
                <b className="dash-eq-val num">{fa(fullStats.eq)}</b>
                <span className={`pill ${stats.tot >= 0 ? 'w' : 'l'} num`}>
                  {fm(stats.tot)}
                </span>
                <span className="pill neu num" style={{ fontSize: 10.5 }}>
                  {eqPctStr}
                </span>
              </div>
            </div>
            <button
              type="button"
              className="auth-link"
              style={{ fontSize: 12 }}
              onClick={() => navigate('/app/analytics')}
            >
              {L('Analitik Lengkap →', 'Full Analytics →')}
            </button>
          </div>
          {periodTrades.length > 0 ? (
            <EquityCurveChart
              trades={periodTrades}
              startingBalance={periodEquityOffset}
              range="all"
              cur={state.cur}
              maxDrawdownFloor={activeAccount.dd > 0 ? dd.floor : undefined}
            />
          ) : (
            <div className="sm" style={{ padding: '48px 0', textAlign: 'center' }}>
              {L('Belum ada trade pada periode yang dipilih.', 'No trades in the selected period.')}
            </div>
          )}
        </div>

        <WeeklyPulseCard
          title={L('Minggu Ini', 'This Week')}
          rangeLabel={weeklyPulse.rangeLabel}
          totalPnlFormatted={fm(Math.round(weeklyPulse.totalPnl))}
          totalPnlPositive={weeklyPulse.totalPnl >= 0}
          hasAnyTrades={weeklyPulse.hasAnyTrades}
          weekTradesCount={weeklyPulse.count}
          weekWinRate={weeklyPulse.winRate}
          days={weeklyPulse.days}
          emptyText={L('Belum ada trade minggu ini.', 'No trades logged this week yet.')}
          tradesLabel={L('Trade', 'Trades')}
          winRateLabel="Win rate"
          formatDayPnl={(p) => fm(Math.round(p))}
        />

        <MiniScoreRadarCard
          title="Score Index"
          score={scoreIndex}
          ctaLabel={L('Detail →', 'Detail →')}
          onOpenDetail={() => navigate('/app/journal')}
        />
      </div>

      {/* Row 3: Conditional Prop Firm Guard Strip (Zero Empty "- Not set" Cards) */}
      {activeGuards.length > 0 ? (
        <div className="grid dash-guard-grid" style={{ marginBottom: 14 }}>
          {activeGuards.map((g) => (
            <div key={g.key} className="card dash-guard-card">
              <div className="row sp" style={{ gap: 8, marginBottom: 6 }}>
                <span className="lab">{g.label}</span>
                <b className="num" style={{ fontSize: 14, color: g.color }}>
                  {g.valueText}
                </b>
              </div>
              <div className="dash-guard-track">
                <span
                  className="dash-guard-fill"
                  style={{ width: `${g.pct.toFixed(1)}%`, background: g.color }}
                />
              </div>
              <div className="sm num" style={{ fontSize: 11.5, marginTop: 6 }}>
                {g.sub}
              </div>
            </div>
          ))}
        </div>
      ) : (
        <div className="card dash-guard-empty" style={{ marginBottom: 14 }}>
          <span className="sm">
            {L(
              'Belum ada batas Max Drawdown, Daily Drawdown, atau Target Profit pada akun ini.',
              'No Max Drawdown, Daily Drawdown, or Profit Target configured for this account yet.'
            )}
          </span>
          <button
            type="button"
            className="auth-link"
            style={{ fontSize: 12, whiteSpace: 'nowrap' }}
            onClick={() => navigate('/app/account')}
          >
            {L('Atur Batas Risiko →', 'Set Risk Limits →')}
          </button>
        </div>
      )}

      {/* Row 4: Compact Recent Trades */}
      <div className="card">
        <div className="row sp" style={{ marginBottom: 8 }}>
          <b>{L('Trade Terakhir', 'Recent Trades')}</b>
          <button
            type="button"
            className="auth-link"
            style={{ fontSize: 12 }}
            onClick={() => navigate('/app/journal')}
          >
            {L('Semua Jurnal →', 'View Journal →')}
          </button>
        </div>
        <div className="dash-recent-list">
          {trades
            .slice(-5)
            .reverse()
            .map((t) => (
              <div
                key={t.id}
                className="dash-recent-row"
                onClick={() => setSelectedTrade(t)}
              >
                <div className="row" style={{ gap: 10, minWidth: 0 }}>
                  <SymbolBadge symbol={t.sym} />
                  <div style={{ minWidth: 0 }}>
                    <div className="row" style={{ gap: 6 }}>
                      <b style={{ fontSize: 13 }}>{t.sym}</b>
                      <span
                        className={`pill ${t.dir === 'Buy' ? 'w' : 'l'}`}
                        style={{ fontSize: 10, padding: '1px 7px' }}
                      >
                        {t.dir === 'Buy' ? 'Long' : 'Short'}
                      </span>
                    </div>
                    <div className="sm" style={{ fontSize: 11.5 }}>
                      {formatTradeDate(t.date, state.settings.df)}
                      {t.strat ? ` · ${t.strat}` : ''}
                    </div>
                  </div>
                </div>
                <b className={`num ${t.pnl >= 0 ? 'gn' : 'rd'}`} style={{ fontSize: 13.5 }}>
                  {fm(t.pnl)}
                </b>
              </div>
            ))}
        </div>
      </div>

      <TradeDetailModal trade={selectedTrade} onClose={() => setSelectedTrade(null)} />
    </div>
  );
};
