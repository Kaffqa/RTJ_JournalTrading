import React, { Suspense, useEffect, useRef, useState } from 'react';
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { useQuery } from 'convex/react';
import {
  ArrowLeft,
  CreditCard,
  Headset,
  LayoutDashboard,
  Loader2,
  PanelLeftClose,
  PanelLeftOpen,
  Sliders,
  SunMoon,
  Ticket,
  Users,
  Volume2,
  VolumeX,
  Wrench,
} from 'lucide-react';
import { api } from '../../../convex/_generated/api';
import { useAppState } from '@/core/state/AppStateContext';
import { useAuthSession } from '@/core/state/AuthSessionContext';
import { ErrorBoundary } from '@/shared/ui/ErrorBoundary';
import { UserAvatar } from '@/shared/ui/UserAvatar';

function playSoftPing(): void {
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext })
        .webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(880, ctx.currentTime);
    osc.frequency.exponentialRampToValueAtTime(1174.66, ctx.currentTime + 0.12);
    gain.gain.setValueAtTime(0.0001, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.08, ctx.currentTime + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + 0.24);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.25);
    setTimeout(() => void ctx.close().catch(() => {}), 350);
  } catch {
    // Ignore autoplay restrictions before user gesture
  }
}

const ADMIN_NAV = [
  { key: 'overview', path: '/admin', end: true, label: 'Overview', icon: <LayoutDashboard size={18} /> },
  { key: 'support', path: '/admin/support', end: false, label: 'Support Inbox', icon: <Headset size={18} /> },
  { key: 'users', path: '/admin/users', end: false, label: 'Pengguna', icon: <Users size={18} /> },
  { key: 'transactions', path: '/admin/transactions', end: false, label: 'Transaksi', icon: <CreditCard size={18} /> },
  { key: 'grants', path: '/admin/grants', end: false, label: 'Akses & Promo', icon: <Ticket size={18} /> },
  { key: 'system', path: '/admin/system', end: false, label: 'Sistem & Audit', icon: <Sliders size={18} /> },
];

export const AdminLayout: React.FC = () => {
  const { state, setTheme } = useAppState();
  const { user, isMidtransProduction, gatewayConfigured, systemStatus } = useAuthSession();
  const navigate = useNavigate();
  const location = useLocation();
  const [mini, setMini] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [muted, setMuted] = useState(false);

  const unreadStats = useQuery(api.support.adminGetUnreadSupportCount, {});
  const unreadMessages = unreadStats?.unreadMessages ?? 0;
  const prevUnreadRef = useRef<number | null>(null);

  useEffect(() => {
    setMobileOpen(false);
  }, [location.pathname]);

  useEffect(() => {
    const prev = prevUnreadRef.current;
    if (prev !== null && unreadMessages > prev && !muted) {
      playSoftPing();
    }
    prevUnreadRef.current = unreadMessages;
  }, [unreadMessages, muted]);

  useEffect(() => {
    const prevTitle = document.title;
    document.title =
      unreadMessages > 0
        ? `(${unreadMessages}) Admin — Road To Journal`
        : 'Admin — Road To Journal';
    return () => {
      document.title = prevTitle;
    };
  }, [unreadMessages]);

  const currentNav =
    ADMIN_NAV.find((n) =>
      n.end ? location.pathname === n.path : location.pathname.startsWith(n.path)
    ) || ADMIN_NAV[0];

  return (
    <>
      <button
        className={`mbtn ${mobileOpen ? 'on' : ''}`}
        type="button"
        aria-label="Menu Admin"
        aria-expanded={mobileOpen}
        onClick={() => setMobileOpen((v) => !v)}
      >
        <span />
        <span />
        <span />
      </button>

      <div id="app">
        <aside className={`app-sb ${mini ? 'mini' : ''} ${mobileOpen ? 'open' : ''}`}>
          <div className="sb-top-row">
            <button
              type="button"
              className="brand"
              onClick={() => navigate('/admin')}
              title="RTJ Super Admin Console"
            >
              <div className="logo">
                <img src="/icons/RTJ.jpeg" alt="RTJ" />
              </div>
              <span>RTJ ADMIN</span>
            </button>

            <button
              type="button"
              id="col"
              className="ib sb-col-btn"
              onClick={() => setMini((v) => !v)}
              title={mini ? 'Perluas Sidebar' : 'Ciutkan Sidebar'}
              aria-label={mini ? 'Perluas Sidebar' : 'Ciutkan Sidebar'}
            >
              {mini ? <PanelLeftOpen size={15} /> : <PanelLeftClose size={15} />}
            </button>
          </div>

          <nav className="nav">
            <div className="nav-group-lbl">OPERASIONAL</div>
            {ADMIN_NAV.map((item) => (
              <NavLink
                key={item.key}
                to={item.path}
                end={item.end}
                style={{ textDecoration: 'none' }}
              >
                {({ isActive }) => (
                  <button
                    type="button"
                    style={{ width: '100%' }}
                    className={isActive ? 'on' : ''}
                  >
                    {item.icon}
                    <span className="lb" style={{ flex: 1, textAlign: 'left' }}>
                      {item.label}
                    </span>
                    {!mini && item.key === 'support' && unreadMessages > 0 && (
                      <span className="pill l" style={{ fontSize: 10, padding: '1px 7px' }}>
                        {unreadMessages > 99 ? '99+' : unreadMessages}
                      </span>
                    )}
                  </button>
                )}
              </NavLink>
            ))}
          </nav>

          <div className="sb-bottom">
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
              onClick={() => navigate('/app/dashboard')}
            >
              <ArrowLeft size={14} />
              {!mini && <span>Kembali ke Aplikasi</span>}
            </button>

            <div className="sb-user-card" style={{ gap: 8 }}>
              <div className="sb-av">
                <UserAvatar src={user?.avatarUrl || ''} name={user?.name || 'A'} />
              </div>
              <div style={{ minWidth: 0, flex: 1 }}>
                <div className="row sp" style={{ gap: 4 }}>
                  <b
                    style={{
                      fontSize: 12,
                      overflow: 'hidden',
                      textOverflow: 'ellipsis',
                      whiteSpace: 'nowrap',
                    }}
                  >
                    {user?.name || 'Admin'}
                  </b>
                  <span className="pill w" style={{ fontSize: 9.5, padding: '1px 6px' }}>
                    ADMIN
                  </span>
                </div>
                <div
                  className="sm"
                  style={{
                    fontSize: 11,
                    overflow: 'hidden',
                    textOverflow: 'ellipsis',
                    whiteSpace: 'nowrap',
                  }}
                >
                  {user?.email || ''}
                </div>
              </div>
            </div>
          </div>
        </aside>

        <div className="sb-backdrop" onClick={() => setMobileOpen(false)} />

        <main className="app-main">
          <header className="app-header">
            <div className="row" style={{ gap: 8, flex: 1, minWidth: 0 }}>
              <Sliders size={18} className="gn" />
              <h1 style={{ margin: 0 }}>{currentNav.label}</h1>
            </div>

            <div className="row" style={{ gap: 8 }}>
              {systemStatus.maintenanceMode && (
                <span className="pill l" style={{ gap: 5 }}>
                  <Wrench size={12} /> Maintenance Aktif
                </span>
              )}
              <span
                className={`pill admin-hide-sm ${gatewayConfigured ? (isMidtransProduction ? 'w' : '') : 'l'}`}
                style={{ fontSize: 11 }}
              >
                {gatewayConfigured
                  ? isMidtransProduction
                    ? 'Midtrans Production'
                    : 'Midtrans Sandbox'
                  : 'Midtrans Key Belum Diatur'}
              </span>
              <button
                type="button"
                className="ib"
                title={muted ? 'Aktifkan suara notifikasi chat' : 'Bisukan suara notifikasi chat'}
                onClick={() => setMuted((v) => !v)}
              >
                {muted ? <VolumeX size={16} /> : <Volume2 size={16} />}
              </button>
              <button
                type="button"
                className="ib"
                title="Ganti tema"
                onClick={() => setTheme(state.theme === 'dark' ? 'light' : 'dark')}
              >
                <SunMoon size={16} />
              </button>
            </div>
          </header>

          <div id="view">
            <ErrorBoundary resetKey={location.pathname}>
              <Suspense
                fallback={
                  <div className="empty" style={{ padding: 60 }}>
                    <Loader2 size={22} className="spin" style={{ marginBottom: 8 }} />
                    <div>Memuat modul admin...</div>
                  </div>
                }
              >
                <Outlet />
              </Suspense>
            </ErrorBoundary>
          </div>
        </main>
      </div>
    </>
  );
};
