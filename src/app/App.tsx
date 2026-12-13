import React, { lazy, Suspense, useEffect, useRef } from 'react';
import { BrowserRouter, Navigate, Route, Routes, useNavigate } from 'react-router-dom';
import { ArrowLeft, Loader2, Lock, LogIn } from 'lucide-react';
import { AppStateProvider, useAppState } from '@/core/state/AppStateContext';
import { AuthSessionProvider, useAuthSession } from '@/core/state/AuthSessionContext';
import { AuthModal } from '@/features/auth/AuthModal';
import { LocalMigrationModal } from '@/features/auth/LocalMigrationModal';
import { ErrorBoundary } from '@/shared/ui/ErrorBoundary';
import { ToastProvider } from '@/shared/ui/ToastContext';
import { useTranslation } from '@/shared/i18n/useTranslation';
import { AppShell } from '@/layouts/AppShell';

const LandingPage = lazy(() =>
  import('@/features/landing/LandingPage').then((m) => ({ default: m.LandingPage }))
);
const LegalPage = lazy(() =>
  import('@/features/landing/LegalPage').then((m) => ({ default: m.LegalPage }))
);
const DashboardPage = lazy(() =>
  import('@/features/dashboard/DashboardPage').then((m) => ({ default: m.DashboardPage }))
);
const AccountPage = lazy(() =>
  import('@/features/account/AccountPage').then((m) => ({ default: m.AccountPage }))
);
const BrokerPage = lazy(() =>
  import('@/features/broker/BrokerPage').then((m) => ({ default: m.BrokerPage }))
);
const AnalyticsPage = lazy(() =>
  import('@/features/analytics/AnalyticsPage').then((m) => ({ default: m.AnalyticsPage }))
);
const PsychologyPage = lazy(() =>
  import('@/features/psychology/PsychologyPage').then((m) => ({ default: m.PsychologyPage }))
);
const JournalPage = lazy(() =>
  import('@/features/journal/JournalPage').then((m) => ({ default: m.JournalPage }))
);
const TradeFormPage = lazy(() =>
  import('@/features/trade-form/TradeFormPage').then((m) => ({ default: m.TradeFormPage }))
);
const CertificatePage = lazy(() =>
  import('@/features/certificate/CertificatePage').then((m) => ({ default: m.CertificatePage }))
);
const StrategiesPage = lazy(() =>
  import('@/features/strategies/StrategiesPage').then((m) => ({ default: m.StrategiesPage }))
);
const NotesPage = lazy(() =>
  import('@/features/notes/NotesPage').then((m) => ({ default: m.NotesPage }))
);
const CalendarPage = lazy(() =>
  import('@/features/calendar/CalendarPage').then((m) => ({ default: m.CalendarPage }))
);
const SettingsPage = lazy(() =>
  import('@/features/settings/SettingsPage').then((m) => ({ default: m.SettingsPage }))
);
const AdminLayout = lazy(() =>
  import('@/features/admin/AdminLayout').then((m) => ({ default: m.AdminLayout }))
);
const AdminOverviewTab = lazy(() =>
  import('@/features/admin/AdminOverviewTab').then((m) => ({ default: m.AdminOverviewTab }))
);
const AdminSupportTab = lazy(() =>
  import('@/features/admin/AdminSupportTab').then((m) => ({ default: m.AdminSupportTab }))
);
const AdminUsersTab = lazy(() =>
  import('@/features/admin/AdminUsersTab').then((m) => ({ default: m.AdminUsersTab }))
);
const AdminTransactionsTab = lazy(() =>
  import('@/features/admin/AdminTransactionsTab').then((m) => ({ default: m.AdminTransactionsTab }))
);
const AdminGrantsPromosTab = lazy(() =>
  import('@/features/admin/AdminGrantsPromosTab').then((m) => ({ default: m.AdminGrantsPromosTab }))
);
const AdminSystemTab = lazy(() =>
  import('@/features/admin/AdminSystemTab').then((m) => ({ default: m.AdminSystemTab }))
);
const CheckoutModal = lazy(() =>
  import('@/features/billing/CheckoutModal').then((m) => ({ default: m.CheckoutModal }))
);

const LazyCheckoutHost: React.FC = () => {
  const { checkoutModal } = useAuthSession();
  if (!checkoutModal.open) return null;
  return (
    <Suspense fallback={null}>
      <CheckoutModal />
    </Suspense>
  );
};

const PageLoader: React.FC = () => (
  <div className="empty" style={{ padding: 60 }}>
    <Loader2 size={22} className="spin" style={{ marginBottom: 8 }} />
    <div>Loading...</div>
  </div>
);

const ProtectedAppRoute: React.FC = () => {
  const { isAuthLoading, isAuthenticated, user, needsEmailVerification, authModal, openAuth } =
    useAuthSession();
  const { L } = useTranslation();
  const navigate = useNavigate();
  const promptedOnce = useRef(false);

  useEffect(() => {
    if (!isAuthLoading && !isAuthenticated && !promptedOnce.current && !authModal.open) {
      promptedOnce.current = true;
      openAuth('login');
    }
    if (isAuthenticated) {
      promptedOnce.current = false;
    }
  }, [isAuthLoading, isAuthenticated, authModal.open, openAuth]);

  useEffect(() => {
    if (!isAuthLoading && isAuthenticated && user && needsEmailVerification) {
      openAuth('verify', () => navigate('/app/dashboard', { replace: true }));
      navigate('/', { replace: true });
    }
  }, [isAuthLoading, isAuthenticated, user, needsEmailVerification, openAuth, navigate]);

  if (isAuthLoading || (isAuthenticated && !user) || (isAuthenticated && needsEmailVerification)) {
    return (
      <div style={{ minHeight: '100vh', display: 'grid', placeItems: 'center', padding: 24 }}>
        <div className="card" style={{ padding: '28px 34px', textAlign: 'center', maxWidth: 380 }}>
          <Loader2 size={24} className="spin" style={{ margin: '0 auto 10px' }} />
          <div style={{ fontWeight: 600 }}>
            {L('Memverifikasi sesi cloud...', 'Verifying cloud session...')}
          </div>
        </div>
      </div>
    );
  }

  if (!isAuthenticated) {
    return (
      <div style={{ minHeight: '100vh', display: 'grid', placeItems: 'center', padding: 24 }}>
        <div className="card" style={{ maxWidth: 440, width: '100%', padding: 28, textAlign: 'center' }}>
          <div className="row" style={{ justifyContent: 'center', gap: 10, marginBottom: 14 }}>
            <div className="logo">
              <img src="/icons/RTJ.jpeg" alt="RTJ" />
            </div>
            <span className="lab">ROAD TO JOURNAL</span>
          </div>
          <h2 style={{ margin: '0 0 8px', fontSize: 21 }}>
            {L('Masuk untuk Membuka Jurnal', 'Sign In to Open Workspace')}
          </h2>
          <p className="sm" style={{ margin: '0 0 18px', lineHeight: 1.6 }}>
            {L(
              'Seluruh data akun trading, log eksekusi, dan screenshot Anda kini tersinkronisasi aman di cloud Convex.',
              'All your trading accounts, execution logs, and chart screenshots sync securely in your Convex cloud workspace.'
            )}
          </p>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 9 }}>
            <button
              type="button"
              className="btn y"
              style={{ width: '100%', padding: 11 }}
              onClick={() => openAuth('login')}
            >
              <LogIn size={16} /> {L('Masuk / Daftar Sekarang', 'Sign In / Register')}
            </button>
            <button
              type="button"
              className="btn sec"
              style={{ width: '100%', padding: 10 }}
              onClick={() => navigate('/')}
            >
              <ArrowLeft size={14} /> {L('Kembali ke Beranda', 'Back to Home')}
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <>
      <LocalMigrationModal />
      <AppShell />
    </>
  );
};

const ALLOWED_START_ROUTES = new Set([
  'dashboard',
  'account',
  'analytics',
  'journal',
  'strategies',
  'notes',
  'calendar',
]);

const StartRouteRedirect: React.FC = () => {
  const { state, isCloudLoading } = useAppState();
  if (isCloudLoading) return <PageLoader />;
  const target = ALLOWED_START_ROUTES.has(state.settings.start)
    ? state.settings.start
    : 'dashboard';
  return <Navigate to={`/app/${target}`} replace />;
};

const ProtectedAdminRoute: React.FC = () => {
  const { isAuthLoading, isAuthenticated, user, openAuth } = useAuthSession();
  const navigate = useNavigate();

  if (isAuthLoading || (isAuthenticated && !user)) {
    return <PageLoader />;
  }

  if (!isAuthenticated) {
    return (
      <div style={{ minHeight: '100vh', display: 'grid', placeItems: 'center', padding: 24 }}>
        <div className="card" style={{ maxWidth: 420, width: '100%', padding: 28, textAlign: 'center' }}>
          <Lock size={26} style={{ margin: '0 auto 10px' }} />
          <h2 style={{ margin: '0 0 8px', fontSize: 20 }}>Masuk sebagai Super Admin</h2>
          <p className="sm" style={{ margin: '0 0 18px', lineHeight: 1.55 }}>
            Halaman ini khusus untuk administrator Road To Journal.
          </p>
          <button
            type="button"
            className="btn y"
            style={{ width: '100%', padding: 11 }}
            onClick={() => openAuth('login')}
          >
            Masuk Sekarang
          </button>
        </div>
      </div>
    );
  }

  if (user?.role !== 'SUPER_ADMIN') {
    return (
      <div style={{ minHeight: '100vh', display: 'grid', placeItems: 'center', padding: 24 }}>
        <div className="card" style={{ maxWidth: 440, width: '100%', padding: 28, textAlign: 'center' }}>
          <h2 style={{ margin: '0 0 8px', fontSize: 20 }}>Akses Ditolak (403)</h2>
          <p className="sm" style={{ margin: '0 0 18px', lineHeight: 1.55 }}>
            Akun Anda tidak memiliki izin Super Admin untuk mengakses konsol ini.
          </p>
          <button
            type="button"
            className="btn sec"
            style={{ width: '100%', padding: 10 }}
            onClick={() => navigate('/app/dashboard', { replace: true })}
          >
            <ArrowLeft size={14} /> Kembali ke Dashboard
          </button>
        </div>
      </div>
    );
  }

  return <AdminLayout />;
};

export const App: React.FC = () => {
  return (
    <ToastProvider>
      <AppStateProvider>
        <AuthSessionProvider>
          <BrowserRouter>
            <ErrorBoundary>
              <Suspense fallback={<PageLoader />}>
                <Routes>
                  <Route path="/" element={<LandingPage />} />
                  <Route path="/privacy" element={<LegalPage doc="privacy" />} />
                  <Route path="/terms" element={<LegalPage doc="terms" />} />
                  <Route path="/refund" element={<LegalPage doc="refund" />} />
                  <Route path="/app" element={<ProtectedAppRoute />}>
                    <Route index element={<StartRouteRedirect />} />
                    <Route path="dashboard" element={<DashboardPage />} />
                    <Route path="account" element={<AccountPage />} />
                    <Route path="broker" element={<BrokerPage />} />
                    <Route path="analytics" element={<AnalyticsPage />} />
                    <Route path="psychology" element={<PsychologyPage />} />
                    <Route path="journal" element={<JournalPage />} />
                    <Route path="add" element={<TradeFormPage />} />
                    <Route path="certificate" element={<CertificatePage />} />
                    <Route path="strategies" element={<StrategiesPage />} />
                    <Route path="notes" element={<NotesPage />} />
                    <Route path="calendar" element={<CalendarPage />} />
                    <Route path="settings" element={<SettingsPage />} />
                  </Route>
                  <Route path="/admin" element={<ProtectedAdminRoute />}>
                    <Route index element={<AdminOverviewTab />} />
                    <Route path="support" element={<AdminSupportTab />} />
                    <Route path="users" element={<AdminUsersTab />} />
                    <Route path="transactions" element={<AdminTransactionsTab />} />
                    <Route path="grants" element={<AdminGrantsPromosTab />} />
                    <Route path="system" element={<AdminSystemTab />} />
                  </Route>
                  <Route path="*" element={<Navigate to="/" replace />} />
                </Routes>
              </Suspense>
            </ErrorBoundary>
            <AuthModal />
            <LazyCheckoutHost />
          </BrowserRouter>
        </AuthSessionProvider>
      </AppStateProvider>
    </ToastProvider>
  );
};
