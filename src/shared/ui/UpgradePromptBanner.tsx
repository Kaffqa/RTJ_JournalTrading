import React from 'react';
import { ArrowUpRight, Lock } from 'lucide-react';
import { useAuthSession } from '@/core/state/AuthSessionContext';
import type { BillingCycle, PlanId } from '@/core/types/journal';
import { useTranslation } from '@/shared/i18n/useTranslation';

interface UpgradePromptBannerProps {
  requiredPlan: Exclude<PlanId, 'free'>;
  title?: string;
  description: string;
  bill?: BillingCycle;
  compact?: boolean;
}

export const UpgradePromptBanner: React.FC<UpgradePromptBannerProps> = ({
  requiredPlan,
  title,
  description,
  bill = 'month',
  compact = false,
}) => {
  const { openCheckout } = useAuthSession();
  const { L } = useTranslation();

  const planLabel = requiredPlan === 'pro' ? 'Pro' : 'Plus';
  const heading =
    title ||
    (requiredPlan === 'pro'
      ? L('Fitur Paket Pro', 'Pro Plan Feature')
      : L('Fitur Paket Plus', 'Plus Plan Feature'));

  return (
    <div
      className="card"
      style={{
        display: 'flex',
        flexWrap: 'wrap',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: 12,
        padding: compact ? '12px 14px' : '16px 18px',
        marginBottom: compact ? 10 : 14,
      }}
    >
      <div className="row" style={{ gap: 12, alignItems: 'flex-start', flex: '1 1 240px' }}>
        <div
          style={{
            width: compact ? 32 : 36,
            height: compact ? 32 : 36,
            borderRadius: 10,
            background: 'var(--glass-2)',
            border: '1px solid var(--bd-2)',
            display: 'inline-flex',
            alignItems: 'center',
            justifyContent: 'center',
            flexShrink: 0,
            color: 'var(--tx)',
          }}
        >
          <Lock size={compact ? 15 : 17} strokeWidth={1.8} />
        </div>
        <div style={{ minWidth: 0 }}>
          <div className="row" style={{ gap: 8, marginBottom: 2 }}>
            <b style={{ fontSize: compact ? 13.5 : 14.5 }}>{heading}</b>
            <span className="pill w" style={{ fontSize: 10, padding: '2px 7px' }}>
              {planLabel.toUpperCase()}
            </span>
          </div>
          <div className="sm" style={{ fontSize: compact ? 12 : 13, lineHeight: 1.45 }}>
            {description}
          </div>
        </div>
      </div>

      <button
        type="button"
        className="btn y"
        style={{ padding: compact ? '7px 13px' : '9px 16px', fontSize: compact ? 12.5 : 13.5 }}
        onClick={() => openCheckout(requiredPlan, bill)}
      >
        <ArrowUpRight size={14} /> {L(`Upgrade ke ${planLabel}`, `Upgrade to ${planLabel}`)}
      </button>
    </div>
  );
};
