import React, { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Layers } from 'lucide-react';
import {
  formatMoneySigned,
  FREE_STRATEGY_LIMIT,
  groupTradesByStrategy,
  hasPlanAccess,
} from '@/core/calc/tradingMath';
import { useAppState } from '@/core/state/AppStateContext';
import type { Trade } from '@/core/types/journal';
import { useTranslation } from '@/shared/i18n/useTranslation';
import { SymbolBadge } from '@/shared/symbols/SymbolBadge';
import { StatCard } from '@/shared/ui/Charts';
import { Modal } from '@/shared/ui/Modal';
import { UpgradePromptBanner } from '@/shared/ui/UpgradePromptBanner';
import { TradeDetailModal } from '@/features/journal/TradeDetailModal';

const getTradeImages = (x: Trade) => (x.imgs?.length ? x.imgs : x.shot ? [x.shot] : []);

function topField(trades: Trade[], key: 'dir' | 'sym' | 'sess'): string {
  const m: Record<string, number> = {};
  trades.forEach((x) => {
    const v = String(x[key] || '');
    m[v] = (m[v] || 0) + 1;
  });
  return Object.entries(m).sort((a, b) => b[1] - a[1])[0]?.[0] || '';
}

export const StrategiesPage: React.FC = () => {
  const { state, trades, setStrategyRule } = useAppState();
  const { L } = useTranslation();
  const navigate = useNavigate();

  const [activeStrat, setActiveStrat] = useState<string | null>(null);
  const [imgIndex, setImgIndex] = useState(0);
  const [lightbox, setLightbox] = useState<string | null>(null);
  const [detailTrade, setDetailTrade] = useState<Trade | null>(null);

  const groups = useMemo(() => groupTradesByStrategy(trades), [trades]);
  const selected = groups.find((g) => g.n === activeStrat) || null;
  const fm = (v: number) => formatMoneySigned(v, state.cur);
  const hasPlus = hasPlanAccess(state.settings, 'plus');
  const namedStrategyCount = useMemo(
    () => groups.filter((g) => g.n.toLowerCase() !== 'unassigned').length,
    [groups]
  );

  if (!groups.length) {
    return (
      <div className="empty card">
        <div style={{ marginBottom: 10, color: 'var(--mu)' }}>
          <Layers size={30} strokeWidth={1.75} />
        </div>
        <p>
          {L(
            'Strategi muncul otomatis dari data Journal.',
            'Strategies appear automatically from your Journal data.'
          )}
        </p>
        <button type="button" className="btn y" onClick={() => navigate('/app/add')}>
          + {L('Tambah trade pertamamu', 'Add your first trade')}
        </button>
      </div>
    );
  }

  if (selected) {
    const gallery = selected.a.flatMap((x) =>
      getTradeImages(x).map((src) => ({ src, trade: x }))
    );
    const safeIdx = Math.min(imgIndex, Math.max(0, gallery.length - 1));
    const currentImg = gallery[safeIdx];

    return (
      <div>
        <button
          type="button"
          className="ib"
          style={{ marginBottom: 14 }}
          onClick={() => {
            setActiveStrat(null);
            setImgIndex(0);
          }}
        >
          {L('← Semua strategi', '← All strategies')}
        </button>

        <div className="eb">STRATEGY</div>
        <h2 className="hx" style={{ fontSize: 'clamp(28px, 4vw, 40px)' }}>
          {selected.n}
        </h2>
        {selected.cf.length > 0 && (
          <div className="row" style={{ marginBottom: 14 }}>
            {selected.cf.map((c) => (
              <span key={c} className="tag sug">
                {c}
              </span>
            ))}
          </div>
        )}

        <div className="grid g4">
          <StatCard label={L('Trade', 'Trades')} value={selected.s.n} />
          <StatCard label="Win Rate" value={`${selected.s.wr}%`} />
          <StatCard
            label={L('P&L Bersih', 'Net P&L')}
            value={fm(selected.s.tot)}
            tone={selected.s.tot >= 0 ? 'gn' : 'rd'}
          />
          <StatCard label={L('Rata-rata RR', 'Avg RR')} value={selected.s.rr} />
        </div>

        <div className="grid g2" style={{ marginTop: 14 }}>
          <div className="card">
            {currentImg ? (
              <>
                <img
                  src={currentImg.src}
                  alt=""
                  className="hero"
                  onClick={() => setLightbox(currentImg.src)}
                />
                <div className="row sp">
                  <span className="sm">
                    {currentImg.trade.sym} · {currentImg.trade.date}
                  </span>
                  <b className={currentImg.trade.pnl >= 0 ? 'gn' : 'rd'}>
                    {fm(currentImg.trade.pnl)}
                  </b>
                </div>
                <div className="thm">
                  {gallery.map((m, i) => (
                    <img
                      key={i}
                      src={m.src}
                      alt=""
                      className={i === safeIdx ? 'on' : ''}
                      onClick={() => setImgIndex(i)}
                    />
                  ))}
                </div>
              </>
            ) : (
              <div className="empty">{L('Tanpa screenshot', 'No screenshot')}</div>
            )}
          </div>

          <div className="card">
            <div className="lab" style={{ marginBottom: 8 }}>
              {L('Penjelasan / Rules strategi', 'Explanation / Strategy rules')}
            </div>
            <textarea
              rows={6}
              style={{
                width: '100%',
                background: 'var(--sf2)',
                border: '1px solid var(--bd)',
                borderRadius: 12,
                padding: 11,
              }}
              placeholder="Tulis aturan entry, risk, dan konfirmasi…"
              value={state.rules[selected.n] || ''}
              onChange={(e) => setStrategyRule(selected.n, e.target.value)}
            />
            <div className="lab" style={{ margin: '18px 0 6px' }}>
              Trades
            </div>
            {selected.a
              .slice()
              .reverse()
              .map((x) => (
                <div
                  key={x.id}
                  className="row sp"
                  style={{
                    padding: '9px 0',
                    borderTop: '1px solid var(--bd)',
                    cursor: 'pointer',
                  }}
                  onClick={() => setDetailTrade(x)}
                >
                  <span className="slr">
                    <SymbolBadge symbol={x.sym} />
                    <span>
                      {x.sym}{' '}
                      <span className="sm">
                        {x.date.slice(5)} · {x.dir}
                      </span>
                    </span>
                  </span>
                  <b className={x.pnl >= 0 ? 'gn' : 'rd'}>{fm(x.pnl)}</b>
                </div>
              ))}
          </div>
        </div>

        <Modal open={lightbox !== null} onClose={() => setLightbox(null)} size="wide">
          {lightbox && (
            <div>
              <div className="row sp" style={{ marginBottom: 12 }}>
                <span />
                <button type="button" className="ib" onClick={() => setLightbox(null)}>
                  ✕
                </button>
              </div>
              <img src={lightbox} alt="" style={{ width: '100%', borderRadius: 12 }} />
            </div>
          )}
        </Modal>

        <TradeDetailModal trade={detailTrade} onClose={() => setDetailTrade(null)} />
      </div>
    );
  }

  return (
    <div>
      <div className="eb">STRATEGIES</div>
      <h2 className="hx">{L('Setup favoritku.', 'My favorite setups.')}</h2>
      <p className="sub">
        {L(
          'Setup trading yang sering saya pakai. Klik kartu untuk melihat chart dan penjelasannya.',
          'Trading setups I use often. Click a card to see the chart and its explanation.'
        )}
      </p>
      {!hasPlus && namedStrategyCount >= FREE_STRATEGY_LIMIT && (
        <UpgradePromptBanner
          requiredPlan="plus"
          compact
          title={L(
            `Batas Strategi Paket Free (${namedStrategyCount}/${FREE_STRATEGY_LIMIT})`,
            `Free Plan Strategy Limit (${namedStrategyCount}/${FREE_STRATEGY_LIMIT})`
          )}
          description={L(
            'Strategi yang sudah ada tetap dapat dibuka dan dipakai. Upgrade ke Plus untuk menambah strategi tanpa batas.',
            'Existing strategies remain fully accessible. Upgrade to Plus for unlimited strategies.'
          )}
        />
      )}
      <div className="sg">
        {groups.map((s) => {
          const gallery = s.a.flatMap((x) => getTradeImages(x));
          const cover = gallery[gallery.length - 1] || '';
          const dir = topField(s.a, 'dir');
          const sym = topField(s.a, 'sym');
          const sess = topField(s.a, 'sess');
          return (
            <div
              key={s.n}
              className="sc2"
              onClick={() => {
                setActiveStrat(s.n);
                setImgIndex(0);
              }}
            >
              <div className="simg">
                {cover ? (
                  <img src={cover} alt="" loading="lazy" />
                ) : (
                  <div className="no">{L('Tanpa screenshot', 'No screenshot')}</div>
                )}
              </div>
              <div className="sbd">
                <h3>
                  {s.n} · {sym}
                </h3>
                <div className="stgs">
                  <span className={`stg ${dir === 'Buy' ? 'buy' : 'sell'}`}>
                    {dir.toUpperCase()}
                  </span>
                  <span className="stg">{sess}</span>
                  {+s.s.rr > 0 && <span className="stg">+{s.s.rr}R</span>}
                </div>
                <div className="sm" style={{ marginTop: 12 }}>
                  {s.s.n} trade · WR {s.s.wr}% ·{' '}
                  <b className={s.s.tot >= 0 ? 'gn' : 'rd'}>{fm(s.s.tot)}</b>
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};
