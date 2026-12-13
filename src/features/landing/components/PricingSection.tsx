import React from 'react';
import { CheckCircle2 } from 'lucide-react';
import { UNIFIED_PLANS } from '@/core/calc/plans';
import type { BillingCycle, PlanId } from '@/core/types/journal';
import { useSpecularPointer } from '../hooks/useLandingMotion';
import { PRICING_SECTION, SECTION_VISIBILITY, type BiText } from '../landingContent';

interface PricingSectionProps {
  bill: BillingCycle;
  onChangeBill: (b: BillingCycle) => void;
  isSignedIn: boolean;
  currentPlan?: PlanId;
  L: (idText: string, enText: string) => string;
  onSelectPlan: (planId: PlanId, effectiveBill: BillingCycle) => void;
}

export const PricingSection: React.FC<PricingSectionProps> = ({
  bill,
  onChangeBill,
  isSignedIn,
  currentPlan,
  L,
  onSelectPlan,
}) => {
  const { onPointerMove, onPointerLeave } = useSpecularPointer();
  if (!SECTION_VISIBILITY.pricing) return null;

  const t = (pair: BiText) => L(pair[0], pair[1]);

  return (
    <section className="rtj-lp-section" id="pricing">
      <div className="rtj-lp-container">
        <div className="rtj-lp-pricing-top" data-reveal="">
          <div style={{ maxWidth: 620 }}>
            <div className="rtj-lp-sec-pill">{t(PRICING_SECTION.tag)}</div>
            <h2 className="rtj-lp-sec-title" style={{ marginBottom: 8 }}>
              {t(PRICING_SECTION.title)}
            </h2>
            <p className="rtj-lp-sec-sub">{t(PRICING_SECTION.subtitle)}</p>
          </div>

          <div className="seg">
            <button
              type="button"
              className={bill === 'month' ? 'on' : ''}
              onClick={() => onChangeBill('month')}
            >
              {L('Bulanan', 'Monthly')}
            </button>
            <button
              type="button"
              className={bill === 'year' ? 'on' : ''}
              onClick={() => onChangeBill('year')}
            >
              {L('Tahunan', 'Yearly')} <span className="pill w">{L('HEMAT 33%', 'SAVE 33%')}</span>
            </button>
            <button
              type="button"
              className={bill === 'life' ? 'on' : ''}
              onClick={() => onChangeBill('life')}
            >
              Lifetime
            </button>
          </div>
        </div>

        <div className="rtj-lp-pricing-grid">
          {UNIFIED_PLANS.map((plan, idx) => {
            const activeBill = plan.id === 'plus' && bill === 'life' ? 'year' : bill;
            const amount = plan.id === 'free' ? 0 : plan.prices[activeBill] ?? plan.prices.month;
            const unit =
              plan.id === 'free'
                ? L('/ selamanya', '/ forever')
                : activeBill === 'month'
                  ? L('/ bulan', '/ month')
                  : activeBill === 'year'
                    ? L('/ tahun', '/ year')
                    : L('sekali bayar', 'one-time');
            const note = plan.notes?.[activeBill];

            return (
              <article
                key={plan.id}
                className={`rtj-glass-card rtj-lp-price-card ${plan.featured ? 'is-featured' : ''}`}
                data-reveal=""
                style={{ '--stagger': idx } as React.CSSProperties}
                onPointerMove={onPointerMove}
                onPointerLeave={onPointerLeave}
              >
                <div className="row sp" style={{ marginBottom: 8 }}>
                  <span className="lab">{plan.name}</span>
                  {plan.featured && (
                    <span className="pill w">{L('PALING POPULER', 'MOST POPULAR')}</span>
                  )}
                </div>

                <h3 style={{ margin: '0 0 4px', fontSize: 19, fontWeight: 600 }}>
                  {L(plan.headline[0], plan.headline[1])}
                </h3>
                <p className="sm" style={{ margin: 0, fontSize: 13 }}>
                  {L(plan.subline[0], plan.subline[1])}
                </p>

                <div className="rtj-lp-price-amount">
                  <small className="sm">Rp</small>
                  <b>{amount.toLocaleString('id-ID')}</b>
                  <span className="sm">{unit}</span>
                </div>

                {note ? (
                  <div className="gn" style={{ fontSize: 12.5, fontWeight: 600 }}>
                    {L(note[0], note[1])}
                  </div>
                ) : (
                  <div style={{ height: 18 }} />
                )}

                {plan.preLabel && (
                  <div className="lab" style={{ marginTop: 14, fontSize: 10.5 }}>
                    {L(plan.preLabel[0], plan.preLabel[1])}
                  </div>
                )}

                <ul className="rtj-lp-price-list">
                  {plan.features.map((f, fIdx) => (
                    <li key={fIdx}>
                      <CheckCircle2 size={15} />
                      <span>{L(f[0], f[1])}</span>
                    </li>
                  ))}
                </ul>

                <button
                  type="button"
                  className={plan.featured ? 'rtj-lp-btn-primary' : 'rtj-lp-btn-glass'}
                  style={{ width: '100%' }}
                  onClick={() => onSelectPlan(plan.id, activeBill)}
                >
                  {isSignedIn && currentPlan === plan.id
                    ? L('Paket Aktif · Buka Dashboard', 'Current Plan · Open Dashboard')
                    : plan.id === 'free'
                      ? isSignedIn
                        ? L('Buka Dashboard', 'Open Dashboard')
                        : L('Mulai Gratis Sekarang', 'Start Free Now')
                      : isSignedIn
                        ? L(`Upgrade ke ${plan.name}`, `Upgrade to ${plan.name}`)
                        : L(`Langganan ${plan.name}`, `Subscribe ${plan.name}`)}
                </button>
              </article>
            );
          })}
        </div>
      </div>
    </section>
  );
};
