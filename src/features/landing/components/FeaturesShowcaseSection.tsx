import React from 'react';
import { getMediaBgUrl } from '@/shared/mediaUrl';
import {
  Award,
  BarChart3,
  Brain,
  CalendarDays,
  Check,
  Mic,
  Link2,
  NotebookPen,
} from 'lucide-react';
import { useSpecularPointer } from '../hooks/useLandingMotion';
import {
  BROKER_STRIP,
  FEATURES_OVERVIEW,
  SECTION_VISIBILITY,
  type BiText,
  type FeaturePreviewKind,
} from '../landingContent';

interface FeaturesShowcaseSectionProps {
  L: (idText: string, enText: string) => string;
  previewPsy: {
    dWr: number;
    dPnl: number;
    eWr: number;
    ePnl: number;
  };
  previewScoreTot: number;
}

const FEATURE_ICON: Record<FeaturePreviewKind, React.ReactNode> = {
  dashboard: <BarChart3 size={17} />,
  capture: <Mic size={17} />,
  psychology: <Brain size={17} />,
  calendar: <CalendarDays size={17} />,
  notes: <NotebookPen size={17} />,
  certificate: <Award size={17} />,
};

const MiniPreview: React.FC<{
  kind: FeaturePreviewKind;
  L: (idText: string, enText: string) => string;
  previewPsy: FeaturesShowcaseSectionProps['previewPsy'];
  previewScoreTot: number;
}> = ({ kind, L, previewPsy, previewScoreTot }) => {
  switch (kind) {
    case 'dashboard':
      return (
        <div className="rtj-lp-preview-stage">
          <div className="row sp" style={{ fontSize: 11.5 }}>
            <span className="sm">{L('Ringkasan Performa', 'Performance Summary')}</span>
            <span className="pill w">Score {previewScoreTot.toFixed(0)}/100</span>
          </div>
          <svg viewBox="0 0 260 66" style={{ width: '100%', height: 64, margin: '6px 0' }}>
            <defs>
              <linearGradient id="rtjMiniDashGrad" x1="0" x2="0" y1="0" y2="1">
                <stop offset="0%" stopColor="var(--gn)" stopOpacity="0.35" />
                <stop offset="100%" stopColor="var(--gn)" stopOpacity="0" />
              </linearGradient>
            </defs>
            <polygon
              points="4,64 4,48 38,44 72,50 108,34 146,37 184,20 220,24 256,8 256,64"
              fill="url(#rtjMiniDashGrad)"
            />
            <polyline
              fill="none"
              stroke="var(--gn)"
              strokeWidth="2.4"
              strokeLinecap="round"
              strokeLinejoin="round"
              points="4,48 38,44 72,50 108,34 146,37 184,20 220,24 256,8"
            />
          </svg>
          <div className="rtj-lp-mini-kpis" style={{ margin: 0 }}>
            <div className="rtj-lp-mini-stat">
              <span>Win Rate</span>
              <b className="gn">64%</b>
            </div>
            <div className="rtj-lp-mini-stat">
              <span>Profit Factor</span>
              <b>2.41</b>
            </div>
            <div className="rtj-lp-mini-stat">
              <span>Expectancy</span>
              <b className="gn">+$244</b>
            </div>
          </div>
        </div>
      );

    case 'capture':
      return (
        <div className="rtj-lp-preview-stage">
          <div className="row sp" style={{ fontSize: 11.5 }}>
            <span className="pill w">{L('Dikte Suara ID/EN', 'Voice ID/EN')}</span>
            <span className="sm">MT4 / MT5 CSV</span>
          </div>
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: 4,
              height: 28,
              padding: '0 4px',
            }}
            aria-hidden="true"
          >
            {[38, 68, 92, 54, 84, 96, 46, 76, 60, 88, 44, 70, 52, 82].map((h, i) => (
              <span
                key={i}
                style={{
                  flex: 1,
                  height: `${h}%`,
                  borderRadius: 99,
                  background: 'linear-gradient(180deg, var(--blue), var(--gn))',
                  opacity: 0.78,
                }}
              />
            ))}
          </div>
          <div
            style={{
              padding: '9px 11px',
              borderRadius: 11,
              background: 'var(--sf2)',
              border: '1px solid var(--lp-glass-border)',
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              fontSize: 12,
            }}
          >
            <span>
              <b>NAS100</b> · SELL · 0.50 Lot
            </span>
            <span className="pill w">Grade A</span>
          </div>
        </div>
      );

    case 'psychology':
      return (
        <div className="rtj-lp-preview-stage">
          <div className="row sp" style={{ fontSize: 11.5, marginBottom: 6 }}>
            <span className="sm">{L('Dampak Emosi ke Hasil', 'Emotion Impact Delta')}</span>
            <span className="gn" style={{ fontWeight: 600 }}>
              {L('Terukur', 'Quantified')}
            </span>
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            <div>
              <div className="row sp" style={{ fontSize: 12, marginBottom: 4 }}>
                <span>{L('Disiplin / Tenang', 'Disciplined / Calm')}</span>
                <b className="gn">
                  {previewPsy.dWr}% WR · +${previewPsy.dPnl.toLocaleString('en-US')}
                </b>
              </div>
              <div className="rtj-lp-progress-track">
                <div style={{ width: `${Math.min(100, previewPsy.dWr)}%`, height: '100%', background: 'var(--gn)', borderRadius: 99 }} />
              </div>
            </div>
            <div>
              <div className="row sp" style={{ fontSize: 12, marginBottom: 4 }}>
                <span>FOMO / Revenge</span>
                <b className="rd">
                  {previewPsy.eWr}% WR · -${Math.abs(previewPsy.ePnl).toLocaleString('en-US')}
                </b>
              </div>
              <div className="rtj-lp-progress-track">
                <div style={{ width: `${Math.max(18, previewPsy.eWr)}%`, height: '100%', background: 'var(--rd)', borderRadius: 99 }} />
              </div>
            </div>
          </div>
        </div>
      );

    case 'calendar':
      return (
        <div className="rtj-lp-preview-stage">
          <div className="row sp" style={{ fontSize: 11.5, marginBottom: 8 }}>
            <span className="sm">{L('P&L Harian & News', 'Daily P&L & News')}</span>
            <span className="pill" style={{ background: 'var(--rdb)', color: 'var(--rd)', borderColor: 'var(--rd-bd)' }}>
              CPI · High Impact
            </span>
          </div>
          <div className="rtj-mini-cal-grid">
            {['win', 'win', '', 'loss', 'win', 'win', '', 'win', 'loss', 'win', 'win', 'win', '', 'win'].map(
              (tone, idx) => (
                <div key={idx} className={`rtj-mini-cal-cell ${tone}`}>
                  {idx + 1}
                </div>
              )
            )}
          </div>
        </div>
      );

    case 'notes':
      return (
        <div className="rtj-lp-preview-stage">
          <div className="row" style={{ gap: 6, marginBottom: 8 }}>
            <span className="pill w">TP</span>
            <span className="pill" style={{ borderColor: 'var(--lp-glass-border)' }}>REVIEW</span>
            <span className="pill" style={{ borderColor: 'var(--lp-glass-border)' }}>LONDON</span>
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 7, fontSize: 12 }}>
            {[
              L('Tunggu sweep liquidity & BOS M15', 'Wait for liquidity sweep & M15 BOS'),
              L('Risiko maksimal 0.5% per eksekusi', 'Max 0.5% risk per execution'),
              L('Catat kondisi emosi sebelum entry', 'Log emotion check before entry'),
            ].map((line, i) => (
              <div
                key={i}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: 7,
                  padding: '6px 9px',
                  borderRadius: 9,
                  background: 'var(--sf2)',
                  border: '1px solid var(--lp-glass-border)',
                }}
              >
                <Check size={13} className="gn" />
                <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                  {line}
                </span>
              </div>
            ))}
          </div>
        </div>
      );

    case 'certificate':
      return (
        <div className="rtj-lp-preview-stage" style={{ padding: 0 }}>
          <img
            src={getMediaBgUrl('gambar2.webp')}
            alt="Certificate Backdrop Preview"
            loading="lazy"
            style={{ width: '100%', height: 176, objectFit: 'cover', display: 'block', filter: 'brightness(0.46)' }}
          />
          <div
            style={{
              position: 'absolute',
              inset: 0,
              padding: 14,
              display: 'flex',
              flexDirection: 'column',
              justifyContent: 'space-between',
              background: 'linear-gradient(155deg, rgba(5,12,24,0.82), rgba(5,12,24,0.22))',
              color: '#f8fafc',
            }}
          >
            <div className="row sp" style={{ fontSize: 10.5 }}>
              <span>PNG · MP4 · 22 BACKDROPS</span>
              <span className="rtj-lp-overlay-pill">Hide P&amp;L</span>
            </div>
            <div>
              <div style={{ fontSize: 11, opacity: 0.85 }}>EURUSD · GRADE A+ · +2.8R</div>
              <div className="num" style={{ fontSize: 21, fontWeight: 700, color: '#34d399' }}>
                +$680.00
              </div>
              <div className="row" style={{ gap: 6, marginTop: 6 }}>
                <span className="rtj-lp-overlay-chip">9:16</span>
                <span className="rtj-lp-overlay-chip">1:1</span>
                <span className="rtj-lp-overlay-chip">16:9</span>
              </div>
            </div>
          </div>
        </div>
      );
  }
};

export const FeaturesShowcaseSection: React.FC<FeaturesShowcaseSectionProps> = ({
  L,
  previewPsy,
  previewScoreTot,
}) => {
  const { onPointerMove, onPointerLeave } = useSpecularPointer();
  const t = (pair: BiText) => L(pair[0], pair[1]);

  return (
    <>
      {SECTION_VISIBILITY.brokerStrip && (
        <div className="rtj-lp-trust-band">
          <div className="rtj-lp-container">
            <div className="rtj-lp-trust-label">{t(BROKER_STRIP.label)}</div>
            <div className="rtj-lp-trust-logos">
              {BROKER_STRIP.items.map((broker, idx) => (
                <div
                  key={broker}
                  className="rtj-lp-trust-item"
                  data-reveal=""
                  style={{ '--stagger': idx } as React.CSSProperties}
                >
                  <Link2 size={13} style={{ color: 'var(--mu)' }} />
                  <span>{broker}</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {SECTION_VISIBILITY.featuresOverview && (
        <section className="rtj-lp-section" id="features">
          <div className="rtj-lp-container">
            <div className="rtj-lp-sec-head" data-reveal="">
              <div className="rtj-lp-sec-pill">{t(FEATURES_OVERVIEW.tag)}</div>
              <h2 className="rtj-lp-sec-title">{t(FEATURES_OVERVIEW.title)}</h2>
              <p className="rtj-lp-sec-sub">{t(FEATURES_OVERVIEW.subtitle)}</p>
            </div>

            <div className="rtj-lp-feat-grid">
              {FEATURES_OVERVIEW.items.map((item, idx) => (
                <article
                  key={item.id}
                  className="rtj-glass-card rtj-lp-feat-card"
                  data-reveal=""
                  style={{ '--stagger': idx % 3 } as React.CSSProperties}
                  onPointerMove={onPointerMove}
                  onPointerLeave={onPointerLeave}
                >
                  <MiniPreview
                    kind={item.id}
                    L={L}
                    previewPsy={previewPsy}
                    previewScoreTot={previewScoreTot}
                  />
                  <div className="rtj-lp-feat-meta">
                    <div className="row" style={{ gap: 10, marginBottom: 8 }}>
                      <span className={`rtj-lp-feat-icon-badge ${item.accent}`}>
                        {FEATURE_ICON[item.id]}
                      </span>
                      <span className="lab" style={{ fontSize: 10.5 }}>
                        {t(item.pill)}
                      </span>
                    </div>
                    <h3>{t(item.title)}</h3>
                    <p>{t(item.desc)}</p>
                  </div>
                </article>
              ))}
            </div>
          </div>
        </section>
      )}
    </>
  );
};
