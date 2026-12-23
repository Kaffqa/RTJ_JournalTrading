import React, { Suspense, useEffect, useMemo, useRef, useState } from 'react';
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import {
  AlertTriangle,
  Award,
  Ban,
  BarChart3,
  BookOpen,
  Brain,
  CalendarClock,
  CalendarDays,
  CirclePlus,
  Command,
  CreditCard,
  Layers,
  LayoutDashboard,
  Link2,
  Loader2,
  LogIn,
  LogOut,
  Menu,
  Megaphone,
  MessageCircle,
  NotebookPen,
  PanelLeftClose,
  PanelLeftOpen,
  Settings,
  SlidersHorizontal,
  SunMoon,
  Wallet,
  Wrench,
  X,
} from 'lucide-react';
import { formatMoneySigned } from '@/core/calc/tradingMath';
import { useAppState } from '@/core/state/AppStateContext';
import { useAuthSession } from '@/core/state/AuthSessionContext';
import { useTranslation } from '@/shared/i18n/useTranslation';
import { ErrorBoundary } from '@/shared/ui/ErrorBoundary';
import { GlassSelect } from '@/shared/ui/GlassSelect';
import { Modal } from '@/shared/ui/Modal';
import { useToast } from '@/shared/ui/ToastContext';
import { UserAvatar } from '@/shared/ui/UserAvatar';
import { SupportChatWidget } from '@/features/support/SupportChatWidget';
import { EmailVerificationGate } from '@/features/auth/EmailVerificationGate';

interface NavItem {
  key: string;
  path: string;
  idLabel: string;
  enLabel: string;
  group: 'core' | 'journal' | 'analysis' | 'system';
  icon: React.ReactNode;
  isAdd?: boolean;
}

const NAV_ITEMS: NavItem[] = [
  { key: 'dashboard', path: '/app/dashboard', idLabel: 'Dashboard', enLabel: 'Dashboard', group: 'core', icon: <LayoutDashboard size={18} /> },
  { key: 'journal', path: '/app/journal', idLabel: 'Jurnal', enLabel: 'Journal', group: 'journal', icon: <BookOpen size={18} /> },
  { key: 'notes', path: '/app/notes', idLabel: 'Catatan', enLabel: 'Notes', group: 'journal', icon: <NotebookPen size={18} /> },
  { key: 'calendar', path: '/app/calendar', idLabel: 'Kalender P&L', enLabel: 'P&L Calendar', group: 'journal', icon: <CalendarDays size={18} /> },
  { key: 'certificate', path: '/app/certificate', idLabel: 'Sertifikat Kinerja', enLabel: 'Certificate Studio', group: 'journal', icon: <Award size={18} /> },
  { key: 'analytics', path: '/app/analytics', idLabel: 'Analitik', enLabel: 'Analytics', group: 'analysis', icon: <BarChart3 size={18} /> },
  { key: 'psychology', path: '/app/psychology', idLabel: 'Psikologi', enLabel: 'Psychology', group: 'analysis', icon: <Brain size={18} /> },
  { key: 'strategies', path: '/app/strategies', idLabel: 'Strategi', enLabel: 'Strategies', group: 'analysis', icon: <Layers size={18} /> },
  { key: 'account', path: '/app/account', idLabel: 'Akun', enLabel: 'Account', group: 'system', icon: <Wallet size={18} /> },
  { key: 'broker', path: '/app/broker', idLabel: 'Integrasi Broker', enLabel: 'Broker Integration', group: 'system', icon: <Link2 size={18} /> },
  { key: 'settings', path: '/app/settings', idLabel: 'Pengaturan', enLabel: 'Settings', group: 'system', icon: <Settings size={18} /> },
];

const GROUP_LABELS: Record<NavItem['group'], [string, string]> = {
  core: ['Utama', 'Core'],
  journal: ['Jurnal & Riset', 'Journal & Output'],
  analysis: ['Analitik & Mindset', 'Analytics & Mindset'],
  system: ['Akun & Sistem', 'Accounts & System'],
};

const ROUTE_PREFETCHERS: Record<string, () => Promise<unknown>> = {
  dashboard: () => import('@/features/dashboard/DashboardPage'),
  journal: () => import('@/features/journal/JournalPage'),
  notes: () => import('@/features/notes/NotesPage'),
  calendar: () => import('@/features/calendar/CalendarPage'),
  certificate: () => import('@/features/certificate/CertificatePage'),
  analytics: () => import('@/features/analytics/AnalyticsPage'),
  psychology: () => import('@/features/psychology/PsychologyPage'),
  strategies: () => import('@/features/strategies/StrategiesPage'),
  account: () => import('@/features/account/AccountPage'),
  broker: () => import('@/features/broker/BrokerPage'),
  settings: () => import('@/features/settings/SettingsPage'),
};

const prefetchedRoutes = new Set<string>();
function prefetchRoute(key: string) {
  if (prefetchedRoutes.has(key)) return;
  const loader = ROUTE_PREFETCHERS[key];
  if (!loader) return;
  prefetchedRoutes.add(key);
  void loader().catch(() => {
    prefetchedRoutes.delete(key);
  });
}

export const AppShell: React.FC = () => {
  const {
    state,
    activeAccount,
    trades,
    setActiveAccount,
    setTheme,
    storageQuotaError,
  } = useAppState();
  const {
    user,
    openAuth,
    openCheckout,
    openSupport,
    systemStatus,
    isLifetimeActive,
    hasLiveGrant,
    currentPlan,
    currentBill,
    currentPeriodEnd,
    logout,
  } = useAuthSession();
  const { L } = useTranslation();
  const { toast } = useToast();
  const navigate = useNavigate();
  const location = useLocation();
  const [mini, setMini] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [cmdOpen, setCmdOpen] = useState(false);
  const [cmdQuery, setCmdQuery] = useState('');
  const [dismissedAnnouncementId, setDismissedAnnouncementId] = useState<string | null>(null);
  const [dismissedRenewalKey, setDismissedRenewalKey] = useState<string | null>(() => {
    try {
      return sessionStorage.getItem('rtj_hide_renewal_banner');
    } catch {
      return null;
    }
  });
  const cmdInputRef = useRef<HTMLInputElement>(null);
  const viewRef = useRef<HTMLDivElement>(null);

  const isTrialActive = Boolean(state.settings.isTrialActive);
  const trialDaysLeft = useMemo(() => {
    if (!isTrialActive || !state.settings.trialEndsAt) return 0;
    const rem = state.settings.trialEndsAt - Date.now();
    if (rem <= 0) return 0;
    return Math.max(1, Math.ceil(rem / (24 * 60 * 60 * 1000)));
  }, [isTrialActive, state.settings.trialEndsAt]);

  const renewalBannerInfo = useMemo(() => {
    if (
      !user ||
      user.role === 'SUPER_ADMIN' ||
      currentPlan === 'free' ||
      isLifetimeActive ||
      hasLiveGrant ||
      !currentPeriodEnd
    ) {
      return null;
    }
    const remainingMs = currentPeriodEnd - Date.now();
    const thresholdDays = isTrialActive ? 5 : 7;
    const thresholdMs = thresholdDays * 24 * 60 * 60 * 1000;
    if (remainingMs < 0 || remainingMs > thresholdMs) return null;
    const key = `${isTrialActive ? 'trial' : 'paid'}:${currentPeriodEnd}`;
    if (dismissedRenewalKey === key) return null;
    const daysLeft = Math.max(1, Math.ceil(remainingMs / (24 * 60 * 60 * 1000)));
    return {
      key,
      isTrial: isTrialActive,
      daysLeft,
      planLabel: isTrialActive ? 'Pro Trial' : currentPlan === 'pro' ? 'Pro' : 'Plus',
      planId: currentPlan as 'plus' | 'pro',
      bill: (currentBill === 'year' ? 'year' : 'month') as 'month' | 'year',
      expiryDateStr: new Date(currentPeriodEnd).toLocaleDateString('id-ID', {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
      }),
    };
  }, [user, currentPlan, currentBill, isLifetimeActive, hasLiveGrant, currentPeriodEnd, dismissedRenewalKey]);

  useEffect(() => {
    setMobileOpen(false);
    viewRef.current?.scrollTo({ top: 0, left: 0, behavior: 'auto' });
    window.scrollTo({ top: 0, left: 0, behavior: 'auto' });
  }, [location.pathname]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      ['dashboard', 'journal', 'calendar', 'analytics', 'notes', 'settings'].forEach(
        prefetchRoute
      );
    }, 1200);
    return () => window.clearTimeout(timer);
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setCmdOpen((v) => !v);
        return;
      }
      if (e.key === 'Escape') {
        setMobileOpen(false);
        setCmdOpen(false);
      }
    };
    const onResize = () => {
      if (window.innerWidth > 820) setMobileOpen(false);
    };
    window.addEventListener('keydown', onKey);
    window.addEventListener('resize', onResize);
    return () => {
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('resize', onResize);
    };
  }, []);

  useEffect(() => {
    if (cmdOpen) {
      setCmdQuery('');
      window.setTimeout(() => cmdInputRef.current?.focus(), 40);
    }
  }, [cmdOpen]);

  const currentNav =
    location.pathname.startsWith('/app/add')
      ? { idLabel: 'Tambah Trade', enLabel: 'Add Trade' }
      : NAV_ITEMS.find((n) => location.pathname.startsWith(n.path)) || NAV_ITEMS[0];
  const accountNames = Object.keys(state.ACC);
  const groupedNav = useMemo(() => {
    const groups: NavItem['group'][] = ['core', 'journal', 'analysis', 'system'];
    return groups.map((g) => ({
      group: g,
      label: GROUP_LABELS[g],
      items: NAV_ITEMS.filter((i) => i.group === g),
    }));
  }, []);

  const cmdMatches = useMemo(() => {
    const q = cmdQuery.toLowerCase().trim();
    const pages = NAV_ITEMS.filter(
      (n) =>
        !q ||
        n.idLabel.toLowerCase().includes(q) ||
        n.enLabel.toLowerCase().includes(q) ||
        n.path.toLowerCase().includes(q)
    );
    const matchedAccounts = accountNames.filter((a) => !q || a.toLowerCase().includes(q));
    const recentTrades = trades
      .slice(-8)
      .reverse()
      .filter(
        (t) =>
          !q ||
          `${t.sym} ${t.dir} ${t.strat} ${t.date}`.toLowerCase().includes(q)
      )
      .slice(0, 4);
    return { pages, matchedAccounts, recentTrades };
  }, [cmdQuery, accountNames, trades]);

  return (
    <>
      <div id="app">
        <aside className={`app-sb ${mini ? 'mini' : ''} ${mobileOpen ? 'open' : ''}`}>
          <div className="sb-top-row">
            <button
              type="button"
              className="brand"
              onClick={() => navigate('/')}
              title={L('Kembali ke Landing Page', 'Back to Landing Page')}
            >
              <div className="logo">
                <img src="/icons/RTJ.jpeg" alt="RTJ" />
              </div>
              <span>ROAD TO JOURNAL</span>
            </button>

            <button
              type="button"
              id="col"
              className="ib sb-col-btn"
              onClick={() => setMini((v) => !v)}
              title={mini ? L('Perluas Sidebar', 'Expand Sidebar') : L('Ciutkan Sidebar', 'Collapse Sidebar')}
              aria-label={mini ? L('Perluas Sidebar', 'Expand Sidebar') : L('Ciutkan Sidebar', 'Collapse Sidebar')}
            >
              {mini ? <PanelLeftOpen size={15} /> : <PanelLeftClose size={15} />}
            </button>

            <button
              type="button"
              className="ib sb-mobile-close"
              onClick={() => setMobileOpen(false)}
              title={L('Tutup menu', 'Close menu')}
              aria-label={L('Tutup menu', 'Close menu')}
            >
              <X size={16} />
            </button>
          </div>

          <div className="acc">
            <div className="lab" style={{ marginBottom: 4, fontSize: 10 }}>
              {L('Akun', 'Account')}
            </div>
            <GlassSelect
              id="accSel"
              value={state.acc}
              options={accountNames}
              onChange={(val) => {
                setActiveAccount(val);
                toast(`${L('Akun', 'Account')}: ${val}`);
              }}
            />
          </div>

          <nav className="nav">
            {groupedNav.map((grp, gIdx) => (
              <div
                key={grp.group}
                className="nav-group"
                style={{ marginTop: gIdx === 0 ? 0 : 4 }}
              >
                <div className="nav-group-lbl">{L(grp.label[0], grp.label[1])}</div>
                {grp.items.map((item) => (
                  <NavLink
                    key={item.key}
                    to={item.path}
                    style={{ textDecoration: 'none' }}
                    title={mini ? L(item.idLabel, item.enLabel) : undefined}
                    onMouseEnter={() => prefetchRoute(item.key)}
                    onFocus={() => prefetchRoute(item.key)}
                  >
                    {({ isActive }) => (
                      <button
                        type="button"
                        aria-label={L(item.idLabel, item.enLabel)}
                        className={`${item.isAdd ? 'add ' : ''}${isActive ? 'on' : ''}`.trim()}
                      >
                        {item.icon}
                        <span className="lb">{L(item.idLabel, item.enLabel)}</span>
                      </button>
                    )}
                  </NavLink>
                ))}
              </div>
            ))}
          </nav>

          <div className="sb-bottom">
            {user?.role === 'SUPER_ADMIN' && (
              <button
                type="button"
                className="btn sec"
                style={{
                  width: '100%',
                  justifyContent: 'center',
                  marginBottom: 8,
                  padding: '8px 10px',
                  fontSize: 12,
                }}
                onClick={() => navigate('/admin')}
              >
                <SlidersHorizontal size={15} />
                {!mini && <span>{L('Panel Admin', 'Admin Console')}</span>}
              </button>
            )}
            <div className="sb-user-card" style={{ flexDirection: 'column', alignItems: 'stretch', gap: 5 }}>
              <div className="row sp" style={{ gap: 6, flexWrap: 'nowrap', fontSize: 11 }}>
                <span className="row" style={{ gap: 6, color: 'var(--tx)', fontWeight: 600 }}>
                  <span className="acc-dot" />
                  {activeAccount.br ? activeAccount.br.name : L('Sinkronisasi Cloud', 'Cloud Sync')}
                </span>
                <span style={{ color: 'var(--mu2)' }}>
                  {activeAccount.br?.log?.[0]
                    ? new Date(activeAccount.br.log[0].t).toLocaleTimeString(state.lang === 'en' ? 'en-US' : 'id-ID', { hour: '2-digit', minute: '2-digit' })
                    : L('Aktif', 'Live')}
                </span>
              </div>
              <div style={{ height: 1, background: 'var(--bd-1)' }} />
              <div className="row" style={{ gap: 8, flexWrap: 'nowrap' }}>
                <div className="sb-av">
                  <UserAvatar
                    src={user?.avatarUrl || state.prof.av}
                    name={user?.name || state.prof.name || 'T'}
                  />
                </div>
                <div style={{ minWidth: 0, flex: 1 }}>
                  <div className="row sp" style={{ gap: 4 }}>
                    <b style={{ fontSize: 12, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                      {user ? user.name : L('Belum Masuk', 'Signed Out')}
                    </b>
                    {state.settings.plan === 'free' ? (
                      <button
                        type="button"
                        className="pill"
                        style={{
                          fontSize: 9.5,
                          padding: '1px 7px',
                          cursor: 'pointer',
                          border: '1px solid var(--bd-2)',
                          background: 'var(--glass-2)',
                          color: 'var(--tx)',
                        }}
                        title={L('Upgrade ke Plus / Pro', 'Upgrade to Plus / Pro')}
                        onClick={() => openCheckout('plus', 'month')}
                      >
                        FREE
                      </button>
                    ) : isTrialActive ? (
                      <button
                        type="button"
                        className="pill w"
                        style={{
                          fontSize: 9.5,
                          padding: '1px 7px',
                          cursor: 'pointer',
                        }}
                        title={L(
                          `Pro Trial aktif (${trialDaysLeft} hari tersisa) — klik untuk upgrade`,
                          `Pro Trial active (${trialDaysLeft} day(s) left) — click to upgrade`
                        )}
                        onClick={() => openCheckout('pro', 'month')}
                      >
                        {L(`TRIAL · ${trialDaysLeft}H`, `TRIAL · ${trialDaysLeft}D`)}
                      </button>
                    ) : (
                      <span className="pill w" style={{ fontSize: 9.5, padding: '1px 6px' }}>
                        {state.settings.isLifetimeActive
                          ? 'PRO ∞'
                          : state.settings.plan.toUpperCase()}
                      </span>
                    )}
                  </div>
                  <div className="sm" style={{ fontSize: 11, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                    {user ? user.email : L('Belum masuk akun', 'Not signed in')}
                  </div>
                </div>
                {user ? (
                  <button
                    type="button"
                    className="ib"
                    title={L('Keluar', 'Sign Out')}
                    onClick={() => {
                      navigate('/', { replace: true });
                      void logout().then(() => {
                        toast(L('Anda telah keluar', 'Signed out'));
                      });
                    }}
                  >
                    <LogOut size={14} />
                  </button>
                ) : (
                  <button
                    type="button"
                    className="ib"
                    title={L('Masuk / Daftar', 'Sign In / Register')}
                    onClick={() => openAuth('login')}
                  >
                    <LogIn size={14} />
                  </button>
                )}
              </div>
            </div>
          </div>
        </aside>

        <div className="sb-backdrop" onClick={() => setMobileOpen(false)} />

        <main className="app-main">
          <header className="app-header">
            <h1>{L(currentNav.idLabel, currentNav.enLabel)}</h1>
            <div className="hdr-acc-wrap hdr-acc-pill">
              <span className="acc-dot" />
              <GlassSelect
                value={state.acc}
                options={accountNames}
                align="right"
                onChange={(val) => {
                  setActiveAccount(val);
                  toast(`${L('Akun', 'Account')}: ${val}`);
                }}
              />
            </div>
            <button
              type="button"
              className="cmd-trigger"
              onClick={() => setCmdOpen(true)}
              title={L('Cari cepat (Ctrl+K)', 'Quick search (Ctrl+K)')}
            >
              <Command size={14} />
              <span className="hl">{L('Cari cepat…', 'Quick jump…')}</span>
              <kbd>Ctrl+K</kbd>
            </button>
            <button
              type="button"
              className="btn y app-hdr-add-btn"
              onClick={() => navigate('/app/add')}
              title={L('Tambah Trade', 'Add Trade')}
            >
              <span>+</span> <span className="hl">{L('Tambah Trade', 'Add Trade')}</span>
            </button>
            <button
              type="button"
              className="ib app-hdr-support-btn"
              title={L('Bantuan & Support', 'Help & Support')}
              aria-label={L('Bantuan & Support', 'Help & Support')}
              onClick={() => openSupport('auto')}
            >
              <MessageCircle size={16} />
            </button>
            <button
              type="button"
              className="ib"
              title={L('Ganti tema', 'Toggle theme')}
              aria-label={L('Ganti tema', 'Toggle theme')}
              onClick={() => setTheme(state.theme === 'dark' ? 'light' : 'dark')}
            >
              <SunMoon size={16} />
            </button>
          </header>

          <div id="view" ref={viewRef}>
            {systemStatus.announcement &&
              systemStatus.announcement.id !== dismissedAnnouncementId && (
                <div
                  className={`sys-banner ${systemStatus.announcement.variant}`}
                  role="status"
                >
                  <div className="row" style={{ gap: 10, minWidth: 0, flex: 1 }}>
                    <Megaphone size={16} style={{ flexShrink: 0 }} />
                    <div style={{ minWidth: 0 }}>
                      <b style={{ fontSize: 13 }}>{systemStatus.announcement.title}</b>
                      <span className="sm" style={{ fontSize: 12.5, marginLeft: 8 }}>
                        {systemStatus.announcement.message}
                      </span>
                    </div>
                  </div>
                  <div className="row" style={{ gap: 6, flexShrink: 0 }}>
                    {systemStatus.announcement.ctaAction !== 'none' &&
                      systemStatus.announcement.ctaLabel && (
                        <button
                          type="button"
                          className="btn sec"
                          style={{ padding: '5px 10px', fontSize: 12 }}
                          onClick={() => {
                            const act = systemStatus.announcement?.ctaAction;
                            if (act === 'upgrade') {
                              openCheckout('plus', 'month');
                            } else if (act === 'support') {
                              openSupport();
                            } else if (act === 'url' && systemStatus.announcement?.ctaUrl) {
                              window.open(
                                systemStatus.announcement.ctaUrl,
                                '_blank',
                                'noopener,noreferrer'
                              );
                            }
                          }}
                        >
                          {systemStatus.announcement.ctaLabel}
                        </button>
                      )}
                    {systemStatus.announcement.variant !== 'warning' && (
                      <button
                        type="button"
                        className="ib"
                        aria-label={L('Tutup pengumuman', 'Dismiss announcement')}
                        onClick={() =>
                          setDismissedAnnouncementId(systemStatus.announcement?.id || null)
                        }
                      >
                        <X size={14} />
                      </button>
                    )}
                  </div>
                </div>
              )}

            {renewalBannerInfo && (
              <div
                className="alr row sp"
                style={{
                  gap: 12,
                  flexWrap: 'wrap',
                  marginBottom: 14,
                  borderColor: 'rgba(245,158,11,.35)',
                  background: 'rgba(245,158,11,.08)',
                }}
              >
                <div className="row" style={{ gap: 10, minWidth: 0, flex: '1 1 260px' }}>
                  <CalendarClock size={16} style={{ color: '#F59E0B', flexShrink: 0 }} />
                  <div style={{ fontSize: 13, lineHeight: 1.45 }}>
                    <b>
                      {renewalBannerInfo.isTrial
                        ? L(
                            `Masa Pro Trial berakhir dalam ${renewalBannerInfo.daysLeft} hari (${renewalBannerInfo.expiryDateStr})`,
                            `Your Pro Trial ends in ${renewalBannerInfo.daysLeft} day(s) (${renewalBannerInfo.expiryDateStr})`
                          )
                        : L(
                            `Paket ${renewalBannerInfo.planLabel} berakhir dalam ${renewalBannerInfo.daysLeft} hari (${renewalBannerInfo.expiryDateStr})`,
                            `Your ${renewalBannerInfo.planLabel} plan expires in ${renewalBannerInfo.daysLeft} day(s) (${renewalBannerInfo.expiryDateStr})`
                          )}
                    </b>
                    <span className="sm" style={{ marginLeft: 8 }}>
                      {renewalBannerInfo.isTrial
                        ? L(
                            'Tanpa auto-debit · upgrade ke Pro sekarang dan sisa hari trial ikut ditambahkan, atau otomatis kembali ke Free.',
                            'No auto-debit · upgrade to Pro now to keep remaining trial days, or automatically switch to Free.'
                          )
                        : L(
                            'Tanpa auto-debit · perpanjang sekarang dan sisa hari otomatis ditambahkan.',
                            'No auto-debit · renew now and remaining days stack automatically.'
                          )}
                    </span>
                  </div>
                </div>
                <div className="row" style={{ gap: 6, flexShrink: 0 }}>
                  <button
                    type="button"
                    className="btn y"
                    style={{ padding: '6px 12px', fontSize: 12 }}
                    onClick={() => openCheckout(renewalBannerInfo.planId, renewalBannerInfo.bill)}
                  >
                    {renewalBannerInfo.isTrial
                      ? L('Upgrade Sekarang', 'Upgrade Now')
                      : L('Perpanjang Sekarang', 'Renew Now')}
                  </button>
                  <button
                    type="button"
                    className="ib"
                    aria-label={L('Tutup pengingat', 'Dismiss reminder')}
                    onClick={() => {
                      setDismissedRenewalKey(renewalBannerInfo.key);
                      try {
                        sessionStorage.setItem('rtj_hide_renewal_banner', renewalBannerInfo.key);
                      } catch {
                        // ignore storage restrictions
                      }
                    }}
                  >
                    <X size={14} />
                  </button>
                </div>
              </div>
            )}

            {storageQuotaError && (
              <div className="alr rd row" style={{ gap: 8 }}>
                <AlertTriangle size={16} />
                <span>
                  {L(
                    'Penyimpanan lokal browser penuh (kuota ~5 MB terlampaui). Ekspor backup JSON atau kurangi gambar screenshot di Settings → Data agar perubahan terbaru tetap tersimpan.',
                    'Browser local storage quota is full (~5 MB). Export a JSON backup or remove large screenshots in Settings → Data so your latest edits stay saved.'
                  )}
                </span>
              </div>
            )}
            {user?.isSuspended ? (
              <div className="card" style={{ maxWidth: 520, margin: '48px auto', padding: 28, textAlign: 'center' }}>
                <Ban size={26} className="rd" style={{ margin: '0 auto 12px' }} />
                <h2 style={{ margin: '0 0 8px', fontSize: 20 }}>
                  {L('Akun Ditangguhkan', 'Account Suspended')}
                </h2>
                <p className="sm" style={{ margin: '0 0 18px', lineHeight: 1.6 }}>
                  {user.suspendReason ||
                    L(
                      'Akun Anda sedang ditangguhkan oleh administrator. Hubungi tim bantuan jika Anda merasa ini kekeliruan.',
                      'Your account is currently suspended by an administrator. Contact support if you believe this is a mistake.'
                    )}
                </p>
                <div className="row" style={{ justifyContent: 'center', gap: 10 }}>
                  <button type="button" className="btn y" onClick={() => openSupport('chat')}>
                    {L('Hubungi Tim Support', 'Contact Support Team')}
                  </button>
                  <button
                    type="button"
                    className="btn sec"
                    onClick={() => {
                      navigate('/', { replace: true });
                      void logout();
                    }}
                  >
                    {L('Keluar', 'Sign Out')}
                  </button>
                </div>
              </div>
            ) : user?.requireEmailVerification &&
              !user.emailVerified &&
              user.role !== 'SUPER_ADMIN' ? (
              <EmailVerificationGate onSignedOut={() => navigate('/')} />
            ) : systemStatus.maintenanceMode && user?.role !== 'SUPER_ADMIN' ? (
              <div className="card" style={{ maxWidth: 520, margin: '48px auto', padding: 28, textAlign: 'center' }}>
                <Wrench size={28} style={{ margin: '0 auto 12px', opacity: 0.85 }} />
                <h2 style={{ margin: '0 0 8px', fontSize: 20 }}>
                  {L('Mode Pemeliharaan Aktif', 'Scheduled Maintenance')}
                </h2>
                <p className="sm" style={{ margin: '0 0 18px', lineHeight: 1.6 }}>
                  {systemStatus.maintenanceMessage}
                </p>
                <div className="row" style={{ justifyContent: 'center', gap: 10 }}>
                  <button type="button" className="btn sec" onClick={() => openSupport('chat')}>
                    {L('Chat Tim Support', 'Chat Support')}
                  </button>
                </div>
              </div>
            ) : (
              <ErrorBoundary resetKey={location.pathname}>
                <Suspense
                  fallback={
                    <div className="empty" style={{ padding: 60 }}>
                      <Loader2 size={22} className="spin" style={{ marginBottom: 8 }} />
                      <div>Loading...</div>
                    </div>
                  }
                >
                  <Outlet />
                </Suspense>
              </ErrorBoundary>
            )}
          </div>
        </main>
      </div>

      <SupportChatWidget />

      {/* Mobile Bottom Dock Navigation */}
      <nav className="mobile-dock" aria-label="Mobile Navigation">
        <NavLink to="/app/dashboard" className={({ isActive }) => (isActive ? 'on' : '')}>
          <LayoutDashboard size={18} />
          <span>Home</span>
        </NavLink>
        <NavLink to="/app/journal" className={({ isActive }) => (isActive ? 'on' : '')}>
          <BookOpen size={18} />
          <span>{L('Jurnal', 'Journal')}</span>
        </NavLink>
        <NavLink to="/app/add" className={({ isActive }) => `dock-add ${isActive ? 'on' : ''}`}>
          <CirclePlus size={20} />
          <span>Trade</span>
        </NavLink>
        <NavLink to="/app/notes" className={({ isActive }) => (isActive ? 'on' : '')}>
          <NotebookPen size={18} />
          <span>{L('Catatan', 'Notes')}</span>
        </NavLink>
        <button
          type="button"
          className={mobileOpen ? 'on' : ''}
          aria-expanded={mobileOpen}
          onClick={() => setMobileOpen((v) => !v)}
        >
          <Menu size={18} />
          <span>Menu</span>
        </button>
      </nav>

      {/* Command Palette (Ctrl+K / Cmd+K) */}
      <Modal open={cmdOpen} onClose={() => setCmdOpen(false)}>
        <div className="row sp" style={{ marginBottom: 10 }}>
          <b>{L('Navigasi Cepat', 'Quick Command')}</b>
          <button type="button" className="ib" onClick={() => setCmdOpen(false)}>
            <X size={15} />
          </button>
        </div>
        <input
          ref={cmdInputRef}
          value={cmdQuery}
          onChange={(e) => setCmdQuery(e.target.value)}
          placeholder={L('Cari halaman, akun, atau pair…', 'Search pages, accounts, or pairs…')}
          style={{ width: '100%', marginBottom: 12 }}
        />
        <div className="cmd-list">
          {cmdMatches.pages.length > 0 && (
            <>
              <div className="lab" style={{ margin: '4px 0 6px' }}>
                {L('Halaman', 'Pages')}
              </div>
              {cmdMatches.pages.map((p) => (
                <button
                  key={p.key}
                  type="button"
                  className="cmd-item"
                  onClick={() => {
                    navigate(p.path);
                    setCmdOpen(false);
                  }}
                >
                  <span className="row" style={{ gap: 10 }}>
                    {p.icon}
                    <span>{L(p.idLabel, p.enLabel)}</span>
                  </span>
                  <span className="sm">{p.path}</span>
                </button>
              ))}
            </>
          )}

          {cmdMatches.matchedAccounts.length > 0 && (
            <>
              <div className="lab" style={{ margin: '12px 0 6px' }}>
                {L('Pindah Akun', 'Switch Account')}
              </div>
              {cmdMatches.matchedAccounts.map((accName) => (
                <button
                  key={accName}
                  type="button"
                  className="cmd-item"
                  onClick={() => {
                    setActiveAccount(accName);
                    setCmdOpen(false);
                    toast(`${L('Akun', 'Account')}: ${accName}`);
                  }}
                >
                  <span className="row" style={{ gap: 10 }}>
                    <Wallet size={16} />
                    <span>{accName}</span>
                  </span>
                  <span className="sm">{accName === state.acc ? L('Aktif', 'Active') : ''}</span>
                </button>
              ))}
            </>
          )}

          {cmdMatches.recentTrades.length > 0 && (
            <>
              <div className="lab" style={{ margin: '12px 0 6px' }}>
                {L('Trade Terbaru', 'Recent Trades')}
              </div>
              {cmdMatches.recentTrades.map((t) => (
                <button
                  key={t.id}
                  type="button"
                  className="cmd-item"
                  onClick={() => {
                    navigate('/app/journal');
                    setCmdOpen(false);
                  }}
                >
                  <span>
                    {t.sym} · {t.dir} · {t.date}
                  </span>
                  <b className={t.pnl >= 0 ? 'gn' : 'rd'}>
                    {formatMoneySigned(t.pnl, state.cur)}
                  </b>
                </button>
              ))}
            </>
          )}

          <div className="lab" style={{ margin: '12px 0 6px' }}>
            {L('Aksi Cepat', 'Quick Actions')}
          </div>
          <button
            type="button"
            className="cmd-item"
            onClick={() => {
              setCmdOpen(false);
              if (user) {
                navigate('/', { replace: true });
                void logout();
                toast(L('Anda telah keluar', 'Signed out'));
              } else {
                openAuth('login');
              }
            }}
          >
            <span className="row" style={{ gap: 8 }}>
              {user ? <LogOut size={14} /> : <LogIn size={14} />}
              {user
                ? `${L('Keluar Akun', 'Sign Out')} (${user.email})`
                : L('Masuk / Daftar Akun', 'Sign In / Register')}
            </span>
            <span className="sm">Auth</span>
          </button>
          <button
            type="button"
            className="cmd-item"
            onClick={() => {
              setCmdOpen(false);
              openCheckout('plus', state.settings.bill);
            }}
          >
            <span className="row" style={{ gap: 8 }}>
              <CreditCard size={14} />
              {L('Checkout Upgrade Paket (Plus / Pro)', 'Checkout Plan Upgrade (Plus / Pro)')}
            </span>
            <span className="sm">Billing</span>
          </button>
          <button
            type="button"
            className="cmd-item"
            onClick={() => {
              setTheme(state.theme === 'dark' ? 'light' : 'dark');
              setCmdOpen(false);
            }}
          >
            <span className="row" style={{ gap: 8 }}>
              <SunMoon size={14} />
              {L('Ganti Tema Light / Dark', 'Toggle Light / Dark Theme')}
            </span>
            <span className="sm">{state.theme}</span>
          </button>
        </div>
      </Modal>
    </>
  );
};
