import React, { useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAppState } from '@/core/state/AppStateContext';
import { useAuthSession } from '@/core/state/AuthSessionContext';
import type { BillingCycle, PlanId } from '@/core/types/journal';
import { useTranslation } from '@/shared/i18n/useTranslation';
import { FaqAndFooterSection } from './components/FaqAndFooterSection';
import { FeaturesShowcaseSection } from './components/FeaturesShowcaseSection';
import { GuardrailsAndWorkflowSection } from './components/GuardrailsAndWorkflowSection';
import { HeroSection } from './components/HeroSection';
import { LandingNavbar } from './components/LandingNavbar';
import { PricingSection } from './components/PricingSection';
import { useLandingReveal } from './hooks/useLandingMotion';
import { SECTION_VISIBILITY } from './landingContent';
import './landing.css';

// Static showcase preview series solely for the marketing Hero & Showcase widgets
const SHOWCASE_EQUITY_SERIES = [
  50000, 50645, 50890, 50580, 51310, 51760, 51490, 52120, 52680, 52340, 52910, 53460,
];

export const LandingPage: React.FC = () => {
  const navigate = useNavigate();
  const rootRef = useRef<HTMLDivElement | null>(null);
  const { state, setTheme, updatePreferences } = useAppState();
  const { user, needsEmailVerification, openAuth, openCheckout } = useAuthSession();
  const { L } = useTranslation();

  const [bill, setBill] = useState<BillingCycle>('month');
  useLandingReveal(rootRef);

  const showcaseStats = useMemo(
    () => ({ eq: 53460, tot: 3460, pf: '3.08', wr: 64 }),
    []
  );
  const showcaseDd = useMemo(
    () => ({ floor: 47500, profit: 3460, tg: 4000, tp: 3460 / 4000 }),
    []
  );
  const showcasePsy = useMemo(
    () => ({ dWr: 78, dPnl: 4120, eWr: 28, ePnl: -660 }),
    []
  );

  const eqPoints = useMemo(() => {
    const min = Math.min(...SHOWCASE_EQUITY_SERIES);
    const max = Math.max(...SHOWCASE_EQUITY_SERIES);
    const span = max - min || 1;
    const W = 540;
    const H = 156;
    const pad = 12;
    const pts = SHOWCASE_EQUITY_SERIES.map((v, i) => {
      const x = pad + (i / Math.max(1, SHOWCASE_EQUITY_SERIES.length - 1)) * (W - pad * 2);
      const y = H - pad - ((v - min) / span) * (H - pad * 2);
      return `${x.toFixed(1)},${y.toFixed(1)}`;
    });
    const lastX = pad + (W - pad * 2);
    const area = `${pad},${H} ${pts.join(' ')} ${lastX},${H}`;
    return { line: pts.join(' '), area };
  }, []);

  const openDashboard = () => {
    if (user) {
      if (needsEmailVerification) {
        openAuth('verify', () => navigate('/app/dashboard', { replace: true }));
      } else {
        navigate('/app/dashboard');
      }
    } else {
      openAuth('register', () => navigate('/app/dashboard', { replace: true }));
    }
  };

  const scrollToFeatures = () => {
    document.getElementById('features')?.scrollIntoView({ behavior: 'smooth' });
  };

  const toggleLang = () => updatePreferences({ lang: state.lang === 'id' ? 'en' : 'id' });
  const toggleTheme = () => setTheme(state.theme === 'dark' ? 'light' : 'dark');

  const handleSelectPlan = (planId: PlanId, effectiveBill: BillingCycle) => {
    if (!user) {
      openAuth('register', () => {
        if (planId === 'free') {
          navigate('/app/dashboard', { replace: true });
        } else {
          openCheckout(planId, effectiveBill);
        }
      });
    } else if (needsEmailVerification) {
      openAuth('verify', () => {
        if (planId === 'free') {
          navigate('/app/dashboard', { replace: true });
        } else {
          openCheckout(planId, effectiveBill);
        }
      });
    } else if (planId === 'free') {
      navigate('/app/dashboard');
    } else {
      openCheckout(planId, effectiveBill);
    }
  };

  return (
    <div ref={rootRef} className="rtj-lp-root">
      <div className="rtj-lp-backdrop" aria-hidden="true" />

      <LandingNavbar
        lang={state.lang}
        theme={state.theme}
        user={user}
        L={L}
        onToggleLang={toggleLang}
        onToggleTheme={toggleTheme}
        onOpenAuth={(mode) => openAuth(mode, () => navigate('/app/dashboard', { replace: true }))}
        onOpenDashboard={openDashboard}
      />

      {SECTION_VISIBILITY.hero && (
        <HeroSection
          L={L}
          isSignedIn={Boolean(user)}
          previewStats={showcaseStats}
          previewDd={showcaseDd}
          eqPoints={eqPoints}
          onPrimaryAction={openDashboard}
          onSecondaryAction={scrollToFeatures}
        />
      )}

      <FeaturesShowcaseSection
        L={L}
        previewPsy={showcasePsy}
        previewScoreTot={86}
      />

      <GuardrailsAndWorkflowSection L={L} />

      <PricingSection
        bill={bill}
        onChangeBill={setBill}
        isSignedIn={Boolean(user)}
        currentPlan={state.settings.plan}
        L={L}
        onSelectPlan={handleSelectPlan}
      />

      <FaqAndFooterSection
        lang={state.lang}
        theme={state.theme}
        isSignedIn={Boolean(user)}
        L={L}
        onPrimaryCta={openDashboard}
        onToggleLang={toggleLang}
        onToggleTheme={toggleTheme}
      />
    </div>
  );
};
