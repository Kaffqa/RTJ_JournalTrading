import React from 'react';
import {
  Activity,
  Award,
  Brain,
  CheckCircle2,
  Database,
  Gauge,
  Mic,
  TrendingDown,
} from 'lucide-react';
import { useSpecularPointer } from '../hooks/useLandingMotion';
import {
  GUARDRAILS_SECTION,
  SECTION_VISIBILITY,
  SPOTLIGHT_BANNER,
  WORKFLOW_SECTION,
  type BiText,
} from '../landingContent';

interface GuardrailsAndWorkflowSectionProps {
  L: (idText: string, enText: string) => string;
}

const GUARD_ICONS = [
  <TrendingDown size={17} key="g1" />,
  <Activity size={17} key="g2" />,
  <Database size={17} key="g3" />,
];

const WORKFLOW_ICONS = [
  <Mic size={17} key="w1" />,
  <Gauge size={17} key="w2" />,
  <Brain size={17} key="w3" />,
  <Award size={17} key="w4" />,
];

export const GuardrailsAndWorkflowSection: React.FC<GuardrailsAndWorkflowSectionProps> = ({
  L,
}) => {
  const { onPointerMove, onPointerLeave } = useSpecularPointer();
  const t = (pair: BiText) => L(pair[0], pair[1]);

  return (
    <>
      {SECTION_VISIBILITY.guardrails && (
        <section className="rtj-lp-section" id="guardrails">
          <div className="rtj-lp-container">
            <div className="rtj-lp-sec-head" data-reveal="">
              <div className="rtj-lp-sec-pill">{t(GUARDRAILS_SECTION.tag)}</div>
              <h2 className="rtj-lp-sec-title">{t(GUARDRAILS_SECTION.title)}</h2>
              <p className="rtj-lp-sec-sub">{t(GUARDRAILS_SECTION.subtitle)}</p>
            </div>

            <div className="rtj-lp-guard-grid">
              {GUARDRAILS_SECTION.cards.map((card, idx) => (
                <article
                  key={card.title[1]}
                  className="rtj-glass-card rtj-lp-guard-card"
                  data-reveal=""
                  style={{ '--stagger': idx } as React.CSSProperties}
                  onPointerMove={onPointerMove}
                  onPointerLeave={onPointerLeave}
                >
                  <div className="rtj-lp-guard-orb" aria-hidden="true" />
                  <div className="row sp">
                    <span className="rtj-lp-feat-icon-badge">{GUARD_ICONS[idx]}</span>
                    <span className="lab" style={{ fontSize: 10.5 }}>
                      {t(card.tag)}
                    </span>
                  </div>

                  <h3 style={{ margin: 0, fontSize: 19, fontWeight: 600 }}>
                    {t(card.title)}
                  </h3>

                  <div className="rtj-lp-guard-rows">
                    {card.rows.map((row) => (
                      <div key={row.k[1]}>
                        <small>{t(row.k)}</small>
                        <b>{typeof row.v === 'string' ? row.v : t(row.v)}</b>
                      </div>
                    ))}
                  </div>

                  <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                    {card.bullets.map((b, bIdx) => (
                      <div key={bIdx} className="row" style={{ gap: 8, alignItems: 'flex-start', flexWrap: 'nowrap' }}>
                        <CheckCircle2 size={15} className="gn" style={{ flex: 'none', marginTop: 2 }} />
                        <span className="sm" style={{ fontSize: 13 }}>
                          {t(b)}
                        </span>
                      </div>
                    ))}
                  </div>
                </article>
              ))}
            </div>

            {SECTION_VISIBILITY.spotlight && (
              <div
                className="rtj-glass-card rtj-lp-spotlight"
                data-reveal=""
                onPointerMove={onPointerMove}
                onPointerLeave={onPointerLeave}
              >
                <div>
                  <h3 style={{ margin: '0 0 10px', fontSize: 'clamp(20px, 2.4vw, 28px)', lineHeight: 1.2 }}>
                    {t(SPOTLIGHT_BANNER.title)}
                  </h3>
                  <p className="sm" style={{ margin: '0 0 18px', fontSize: 14.5, maxWidth: 580 }}>
                    {t(SPOTLIGHT_BANNER.subtitle)}
                  </p>
                  <div className="row" style={{ gap: 8 }}>
                    {SPOTLIGHT_BANNER.chips.map((chip) => (
                      <span key={chip} className="stg" style={{ fontSize: 12, padding: '5px 11px' }}>
                        {chip}
                      </span>
                    ))}
                  </div>
                </div>

                <div className="rtj-lp-spotlight-orb-stage" aria-hidden="true">
                  <div className="rtj-lp-tile-3d left">
                    <b className="gn" style={{ fontSize: 26, display: 'block' }}>
                      {SPOTLIGHT_BANNER.tileLeft.value}
                    </b>
                    <small className="lab" style={{ fontSize: 10 }}>
                      {t(SPOTLIGHT_BANNER.tileLeft.label)}
                    </small>
                  </div>
                  <div className="rtj-lp-tile-3d right">
                    <b style={{ fontSize: 26, display: 'block', color: 'var(--blue)' }}>
                      {SPOTLIGHT_BANNER.tileRight.value}
                    </b>
                    <small className="lab" style={{ fontSize: 10 }}>
                      {t(SPOTLIGHT_BANNER.tileRight.label)}
                    </small>
                  </div>
                </div>
              </div>
            )}
          </div>
        </section>
      )}

      {SECTION_VISIBILITY.workflow && (
        <section className="rtj-lp-section" id="workflow">
          <div className="rtj-lp-container">
            <div className="rtj-lp-sec-head" data-reveal="">
              <div className="rtj-lp-sec-pill">{t(WORKFLOW_SECTION.tag)}</div>
              <h2 className="rtj-lp-sec-title">{t(WORKFLOW_SECTION.title)}</h2>
              <p className="rtj-lp-sec-sub">{t(WORKFLOW_SECTION.subtitle)}</p>
            </div>

            <div className="rtj-lp-wf-grid">
              {WORKFLOW_SECTION.steps.map((item, idx) => (
                <article
                  key={item.step}
                  className="rtj-glass-card rtj-lp-wf-card"
                  data-reveal=""
                  style={{ '--stagger': idx } as React.CSSProperties}
                  onPointerMove={onPointerMove}
                  onPointerLeave={onPointerLeave}
                >
                  <div className="row sp">
                    <span className="rtj-lp-step-num">{item.step}</span>
                    <span className="rtj-lp-feat-icon-badge gn">{WORKFLOW_ICONS[idx]}</span>
                  </div>
                  <h3 style={{ margin: 0, fontSize: 16.5, fontWeight: 600 }}>
                    {t(item.title)}
                  </h3>
                  <p className="sm" style={{ margin: 0, fontSize: 13.5, lineHeight: 1.6 }}>
                    {t(item.desc)}
                  </p>
                </article>
              ))}
            </div>
          </div>
        </section>
      )}
    </>
  );
};
