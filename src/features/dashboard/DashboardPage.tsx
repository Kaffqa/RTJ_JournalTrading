import React, { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowRight, BarChart3, Check, X } from 'lucide-react';
import {
  buildRiskAlerts,
  calcAccountStats,
  calcDrawdownInfo,
  filterTradesByPeriod,
  formatAmount,
  formatMoneySigned,
  formatTradeDate,
  sum,
  type PeriodFilter,
} from '@/core/calc/tradingMath';
import { useAppState } from '@/core/state/AppStateContext';
import type { Trade } from '@/core/types/journal';
import { useTranslation } from '@/shared/i18n/useTranslation';
import { EquityCurveChart, GaugeCard, StatCard } from '@/shared/ui/Charts';
import { RiskAlertBanner } from '@/shared/ui/Primitives';
import { TradeDetailModal } from '@/features/journal/TradeDetailModal';

const winRateColor = (pct: number) =>
  `hsl(${Math.round(Math.max(0, Math.min(100, pct)) * 1.35)},58%,62%)`;

export const DashboardPage: React.FC = () => {
  const { state, activeAccount, trades } = useAppState();
  const { L } = useTranslation();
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

  const gaugeColor = (p: number) => (p >= 0.8 ? 'var(--rd)' : p >= 0.5 ? 'var(--yl)' : 'var(--gn)');
  const wrColor = winRateColor(stats.wr);
  const nd = L('Belum diatur', 'Not set');
  const hidePnl = !!state.settings.hide;
  const fa = (v: number) => (hidePnl ? '••••' : formatAmount(v, state.cur));
  const fm = (v: number) => (hidePnl ? '••••' : formatMoneySigned(v, state.cur));

  return (
    <div>
      <div className="lqg">
        <small>{L('Ringkasan Akun', 'Account Overview')}</small>
        <h2>
          {greeting}, {firstName}
        </h2>
      </div>

      {renderOnboardingCard()}

      <div className="row sp" style={{ marginBottom: 14 }}>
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

      {(activeAccount.dd > 0 || activeAccount.target > 0 || (activeAccount.ddd || 0) > 0) && (
        <div className="grid g3" style={{ marginBottom: 14 }}>
          <GaugeCard
            label={`Max Drawdown ${dd.ty === 'trailing' ? '(Trailing)' : '(Static)'}`}
            infoTip={L(
              'Batas maksimal penurunan equity (Drawdown Floor) sebelum akun dianggap melanggar aturan risiko. Trailing mengikuti puncak equity tertinggi.',
              'Maximum allowed equity drop (Drawdown Floor) before breaching risk limits. Trailing adjusts upward with new equity highs.'
            )}
            percent={activeAccount.dd ? dd.pct * 100 : 0}
            color={gaugeColor(dd.pct)}
            text={activeAccount.dd ? `${Math.round(dd.pct * 100)}%` : '–'}
            sub={
              activeAccount.dd
                ? `${fa(Math.round(dd.used))} / ${fa(activeAccount.dd)} · ${L('Sisa ', 'Left ')}${fa(Math.max(0, Math.round(dd.left)))}`
                : nd
            }
          />
          <GaugeCard
            label="Daily Drawdown"
            percent={activeAccount.ddd ? dd.dpct * 100 : 0}
            color={gaugeColor(dd.dpct)}
            text={activeAccount.ddd ? `${Math.round(dd.dpct * 100)}%` : '–'}
            sub={
              activeAccount.ddd
                ? `${dd.dday} · ${fm(Math.round(dd.dl))} / limit ${fa(activeAccount.ddd)}`
                : nd
            }
          />
          <GaugeCard
            label="Target Profit"
            percent={activeAccount.target ? Math.max(0, dd.tp * 100) : 0}
            color="var(--gn)"
            text={activeAccount.target ? `${Math.max(0, Math.round(dd.tp * 100))}%` : '–'}
            sub={
              activeAccount.target
                ? dd.tp >= 1
                  ? L('Target tercapai', 'Target reached')
                  : `${fm(Math.round(dd.profit))} / ${fa(activeAccount.target)}`
                : nd
            }
          />
        </div>
      )}

      <div className="grid g4">
        <StatCard
          label={L('Equity Saat Ini', 'Current Equity')}
          value={fa(fullStats.eq)}
          badge={`${activeAccount.bal > 0 ? `${fullStats.tot >= 0 ? '+' : ''}${(((fullStats.eq - activeAccount.bal) / activeAccount.bal) * 100).toFixed(2)}%` : activeAccount.type}`}
          badgeTone={fullStats.tot >= 0 ? 'gn' : 'rd'}
        />
        <StatCard
          label="Net P&L"
          value={fm(stats.tot)}
          tone={stats.tot >= 0 ? 'gn' : 'rd'}
          badge={`${stats.n} trades`}
          badgeTone={stats.tot >= 0 ? 'gn' : 'rd'}
        />
        <StatCard
          label="Profit Factor"
          infoTip={L(
            'Total profit kotor dibagi total loss kotor. Nilai di atas 1.5 menandakan sistem trading sehat dan menguntungkan.',
            'Gross profit divided by gross loss. A value above 1.5 indicates a healthy, profitable trading edge.'
          )}
          value={stats.pf}
          badge={`Win Rate ${stats.wr}%`}
          badgeTone={stats.wr >= 50 ? 'gn' : 'yl'}
        />
        <StatCard
          label={L('Avg R:R', 'Avg R:R')}
          value={stats.rr}
          badge={`${stats.w}W · ${stats.l}L`}
          badgeTone="ac"
        />
      </div>

      <div className="grid g2" style={{ marginTop: 14 }}>
        <div className="card">
          <div className="row sp" style={{ marginBottom: 8 }}>
            <b>{L('Equity Curve', 'Equity Curve')}</b>
            <button
              type="button"
              className="auth-link"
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

        <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          <GaugeCard
            label="Win Rate"
            percent={stats.wr}
            color={wrColor}
            text={`${stats.wr}%`}
            sub={`${stats.w}W · ${stats.l}L · ${stats.n} trades`}
          />
          <div className="card">
            <b>{L('Trade Terakhir', 'Recent Trades')}</b>
            <div style={{ marginTop: 6 }}>
              {trades
                .slice(-5)
                .reverse()
                .map((t) => (
                  <div
                    key={t.id}
                    className="row sp"
                    style={{
                      padding: '10px 0',
                      borderBottom: '1px solid var(--bd)',
                      cursor: 'pointer',
                    }}
                    onClick={() => setSelectedTrade(t)}
                  >
                    <span>
                      <b>{t.sym}</b>{' '}
                      <span className="sm">
                        {formatTradeDate(t.date, state.settings.df)} · {t.dir}
                      </span>
                    </span>
                    <b className={t.pnl >= 0 ? 'gn' : 'rd'}>{fm(t.pnl)}</b>
                  </div>
                ))}
            </div>
          </div>
        </div>
      </div>

      <TradeDetailModal trade={selectedTrade} onClose={() => setSelectedTrade(null)} />
    </div>
  );
};
