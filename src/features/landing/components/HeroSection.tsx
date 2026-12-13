import React from 'react';
import { getMediaBgUrl } from '@/shared/mediaUrl';
import { ArrowDownRight, Award, Mic } from 'lucide-react';
import { SymbolBadge } from '@/shared/symbols/SymbolBadge';
import { useSpecularPointer } from '../hooks/useLandingMotion';
import { LANDING_HERO, type BiText } from '../landingContent';

interface HeroSectionProps {
  L: (idText: string, enText: string) => string;
  isSignedIn: boolean;
  previewStats: {
    eq: number;
    tot: number;
    pf: string | number;
    wr: number;
  };
  previewDd: {
    floor: number;
    profit: number;
    tg: number;
    tp: number;
  };
  eqPoints: {
    line: string;
    area: string;
  };
  onPrimaryAction: () => void;
  onSecondaryAction: () => void;
}

export const HeroSection: React.FC<HeroSectionProps> = ({
  L,
  isSignedIn,
  previewStats,
  previewDd,
  eqPoints,
  onPrimaryAction,
  onSecondaryAction,
}) => {
  const { onPointerMove, onPointerLeave } = useSpecularPointer();
  const t = (pair: BiText) => L(pair[0], pair[1]);

  const { triptych } = LANDING_HERO;
  const targetPct = Math.min(100, Math.max(8, Math.round(previewDd.tp * 100)));

  return (
    <section className="rtj-lp-hero" id="top">
      <div className="rtj-lp-beam" aria-hidden="true" />
      <div className="rtj-lp-horizon-dome" aria-hidden="true" />

      <div className="rtj-lp-container rtj-lp-hero-inner">
        {LANDING_HERO.floatingPills.map((pill) => (
          <div key={pill.title} className={`rtj-lp-float-pill ${pill.pos}`} aria-hidden="true">
            <span className={`rtj-lp-float-dot ${pill.tone}`} />
            <div>
              <b>{pill.title}</b>
              <small>{typeof pill.meta === 'string' ? pill.meta : t(pill.meta)}</small>
            </div>
          </div>
        ))}

        <div className="rtj-lp-hero-badge">
          <span className="rtj-lp-hero-badge-pill">{t(LANDING_HERO.badgeTag)}</span>
          <span>{t(LANDING_HERO.badgeText)}</span>
        </div>

        <h1 className="rtj-lp-hero-title">
          {t(LANDING_HERO.headlineLine1)}
          <br />
          {t(LANDING_HERO.headlineLine2)}
        </h1>

        <p className="rtj-lp-hero-sub">{t(LANDING_HERO.subtitle)}</p>

        <div className="rtj-lp-hero-actions">
          <button type="button" className="rtj-lp-btn-primary" onClick={onPrimaryAction}>
            {isSignedIn ? L('Buka Dashboard', 'Open Dashboard') : t(LANDING_HERO.primaryCta)} →
          </button>
          <button type="button" className="rtj-lp-btn-glass" onClick={onSecondaryAction}>
            <ArrowDownRight size={15} /> {t(LANDING_HERO.secondaryCta)}
          </button>
        </div>

        {/* 3-Card General Feature Triptych */}
        <div className="rtj-lp-triptych">
          {/* Left Card: Voice & CSV Capture */}
          <div
            className="rtj-glass-card rtj-lp-trip-card left"
            onPointerMove={onPointerMove}
            onPointerLeave={onPointerLeave}
          >
            <div className="row sp" style={{ marginBottom: 10 }}>
              <span className="lab" style={{ fontSize: 10.5 }}>
                {t(triptych.leftCard.tag)}
              </span>
              <span className="rtj-lp-feat-icon-badge" style={{ width: 28, height: 28 }}>
                <Mic size={14} />
              </span>
            </div>
            <b style={{ fontSize: 15, display: 'block', marginBottom: 8 }}>
              {t(triptych.leftCard.title)}
            </b>
            <div
              style={{
                padding: '9px 11px',
                borderRadius: 11,
                background: 'var(--lp-glass-sub)',
                border: '1px solid var(--lp-glass-border)',
                fontSize: 11.5,
                color: 'var(--mu)',
                marginBottom: 10,
              }}
            >
              {t(triptych.leftCard.sampleTranscript)}
            </div>
            <div className="row sp" style={{ marginBottom: 10 }}>
              <div className="row" style={{ gap: 7 }}>
                <SymbolBadge symbol={triptych.leftCard.parsedSymbol} />
                <b style={{ fontSize: 13 }}>{triptych.leftCard.parsedSymbol}</b>
                <span className="pill w">{triptych.leftCard.parsedSide}</span>
              </div>
              <b className="gn">{triptych.leftCard.parsedPnl}</b>
            </div>
            <div className="rtj-lp-mini-kpis" style={{ margin: 0 }}>
              {triptych.leftCard.metrics.map((m) => (
                <div key={m.k} className="rtj-lp-mini-stat">
                  <span>{m.k}</span>
                  <b>{m.v}</b>
                </div>
              ))}
            </div>
          </div>

          {/* Center Hero Card: Dashboard Equity & Prop Firm Drawdown Guard */}
          <div
            className="rtj-glass-card rtj-lp-trip-card center"
            onPointerMove={onPointerMove}
            onPointerLeave={onPointerLeave}
          >
            <div className="row sp" style={{ marginBottom: 6 }}>
              <span className="lab" style={{ fontSize: 10.5 }}>
                {t(triptych.centerCard.badge)}
              </span>
              <span className="pill w">
                <span className="acc-dot" />
                {t(triptych.centerCard.safeBadge)}
              </span>
            </div>
            <b style={{ fontSize: 16.5, display: 'block' }}>
              {t(triptych.centerCard.title)}
            </b>

            <div className="rtj-lp-mini-kpis">
              <div className="rtj-lp-mini-stat">
                <span>{L('Ekuitas', 'Equity')}</span>
                <b>${previewStats.eq.toLocaleString('en-US')}</b>
              </div>
              <div className="rtj-lp-mini-stat">
                <span>Net P&amp;L</span>
                <b className="gn">+${previewStats.tot.toLocaleString('en-US')}</b>
              </div>
              <div className="rtj-lp-mini-stat">
                <span>Win Rate</span>
                <b className="gn">{previewStats.wr}%</b>
              </div>
            </div>

            <div className="rtj-lp-curve-box">
              <div className="row sp" style={{ fontSize: 11.5, marginBottom: 4 }}>
                <span className="sm">{L('Kurva Ekuitas Live', 'Live Equity Curve')}</span>
                <span className="sm">Floor: ${previewDd.floor.toLocaleString('en-US')}</span>
              </div>
              <svg viewBox="0 0 540 156" style={{ width: '100%', height: 'auto', display: 'block' }}>
                <defs>
                  <linearGradient id="rtjHeroEqGrad" x1="0" x2="0" y1="0" y2="1">
                    <stop offset="0%" stopColor="var(--gn)" stopOpacity="0.34" />
                    <stop offset="100%" stopColor="var(--gn)" stopOpacity="0.01" />
                  </linearGradient>
                </defs>
                <polygon points={eqPoints.area} fill="url(#rtjHeroEqGrad)" />
                <polyline
                  className="rtj-lp-eq-path"
                  fill="none"
                  stroke="var(--gn)"
                  strokeWidth="2.8"
                  strokeLinejoin="round"
                  points={eqPoints.line}
                />
              </svg>
            </div>

            <div>
              <div className="row sp" style={{ fontSize: 12, marginBottom: 6 }}>
                <span className="sm">{t(triptych.centerCard.targetLabel)}</span>
                <b className="gn">
                  +${previewDd.profit.toLocaleString('en-US')} / ${previewDd.tg.toLocaleString('en-US')} ({targetPct}%)
                </b>
              </div>
              <div className="rtj-lp-progress-track">
                <div className="rtj-lp-progress-fill" style={{ width: `${targetPct}%` }} />
              </div>
            </div>
          </div>

          {/* Right Card: 2-in-1 Certificate Studio */}
          <div
            className="rtj-glass-card rtj-lp-trip-card right"
            onPointerMove={onPointerMove}
            onPointerLeave={onPointerLeave}
          >
            <div className="row sp" style={{ marginBottom: 6 }}>
              <span className="lab" style={{ fontSize: 10.5 }}>
                {t(triptych.rightCard.tag)}
              </span>
              <span className="rtj-lp-feat-icon-badge" style={{ width: 28, height: 28 }}>
                <Award size={14} />
              </span>
            </div>
            <b style={{ fontSize: 15, display: 'block' }}>{t(triptych.rightCard.title)}</b>

            <div className="rtj-lp-cert-thumb">
              <img src={getMediaBgUrl('gambar1.webp')} alt="Certificate Studio Backdrop" loading="lazy" />
              <div className="rtj-lp-cert-thumb-overlay">
                <div className="row sp" style={{ fontSize: 10.5 }}>
                  <span>RTJ STUDIO</span>
                  <span className="rtj-lp-overlay-pill">GRADE A+</span>
                </div>
                <div>
                  <div style={{ fontSize: 10.5, opacity: 0.82 }}>{triptych.rightCard.pairLine}</div>
                  <div className="num" style={{ fontSize: 22, fontWeight: 700, color: '#34d399' }}>
                    {triptych.rightCard.pnl}
                  </div>
                  <div style={{ fontSize: 10.5, opacity: 0.85 }}>{triptych.rightCard.metaLine}</div>
                </div>
              </div>
            </div>

            <div className="sm" style={{ fontSize: 11.5 }}>
              {t(triptych.rightCard.hidePnlLabel)}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
};
