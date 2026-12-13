import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { useConvexAuth, useMutation, useQuery } from 'convex/react';
import { useAuthActions } from '@convex-dev/auth/react';
import { useOauth, useSignInWithGoogle } from '@convex-dev/auth/methods/google/react';
import { ConvexError } from 'convex/values';
import { api } from '../../../convex/_generated/api';
import type { BillingCycle, PlanId } from '../types/journal';

export type AuthModalMode = 'login' | 'register' | 'recovery' | 'verify';

export interface AuthUser {
  id: string;
  name: string;
  username: string;
  email: string;
  emailVerified: boolean;
  requireEmailVerification: boolean;
  role: 'USER' | 'SUPER_ADMIN';
  isSuspended: boolean;
  suspendReason: string;
  provider: 'email' | 'google';
  hasPassword: boolean;
  avatarUrl: string;
}

export interface SystemAnnouncementBanner {
  id: string;
  title: string;
  message: string;
  variant: 'info' | 'promo' | 'warning';
  ctaLabel: string;
  ctaAction: 'none' | 'upgrade' | 'support' | 'url';
  ctaUrl: string;
}

export interface SystemStatusInfo {
  maintenanceMode: boolean;
  maintenanceMessage: string;
  supportOnline: boolean;
  supportHoursText: string;
  announcement: SystemAnnouncementBanner | null;
}

export interface InvoiceRecord {
  id: string;
  invoiceNumber: string;
  customerName?: string;
  customerEmail?: string;
  planId: PlanId;
  planName: string;
  bill: BillingCycle;
  method: string;
  originalAmount: number;
  discountAmount: number;
  amount: number;
  promoCode?: string;
  status: 'paid' | 'pending' | 'expired' | 'failed';
  paidAt: number;
}

export interface PaymentRecord {
  id: string;
  invoiceNumber: string;
  planId: 'plus' | 'pro';
  bill: BillingCycle;
  amount: number;
  originalAmount: number;
  discountAmount: number;
  promoCode?: string;
  method: string;
  channel?: string;
  status: 'pending' | 'paid' | 'expired' | 'failed';
  vaNumber?: string;
  bankCode?: string;
  billKey?: string;
  billerCode?: string;
  qrUrl?: string;
  qrString?: string;
  deeplinkUrl?: string;
  expiresAt?: number;
  paidAt?: number;
  createdAt: number;
}

interface AuthSessionContextValue {
  user: AuthUser | null;
  isAuthLoading: boolean;
  isAuthenticated: boolean;
  needsEmailVerification: boolean;
  oauthFlowError: string | null;
  invoices: InvoiceRecord[];
  payments: PaymentRecord[];
  activePendingPayment: PaymentRecord | null;
  founderSlotsLeft: number;
  isLifetimeActive: boolean;
  hasLiveGrant: boolean;
  currentPlan: PlanId;
  currentBill: BillingCycle;
  currentPeriodEnd: number | null;
  gatewayConfigured: boolean;
  isMidtransProduction: boolean;
  systemStatus: SystemStatusInfo;
  supportOpen: boolean;
  supportInitialTab: 'auto' | 'guide' | 'chat';
  openSupport: (tab?: 'auto' | 'guide' | 'chat') => void;
  closeSupport: () => void;
  authModal: { open: boolean; mode: AuthModalMode };
  checkoutModal: { open: boolean; planId: PlanId; bill: BillingCycle };
  openAuth: (mode?: AuthModalMode, onAfterAuth?: () => void) => void;
  closeAuth: () => void;
  setAuthMode: (mode: AuthModalMode) => void;
  completeAfterAuth: (fallback?: () => void) => void;
  openCheckout: (planId?: PlanId, bill?: BillingCycle) => void;
  closeCheckout: () => void;
  loginWithEmail: (
    email: string,
    password: string
  ) => Promise<{ ok: boolean; error?: string }>;
  registerWithEmail: (input: {
    name: string;
    username: string;
    email: string;
    password: string;
  }) => Promise<{ ok: boolean; error?: string }>;
  loginWithGoogle: () => Promise<{ ok: boolean; error?: string }>;
  changeAccountPassword: (input: {
    currentPassword: string;
    newPassword: string;
    signOutOtherSessions?: boolean;
  }) => Promise<{ ok: boolean; error?: string }>;
  logout: () => Promise<void>;
  ensureInitialized: () => Promise<void>;
}

const AuthSessionContext = createContext<AuthSessionContextValue | null>(null);

function mapAuthErrorCode(userError: unknown): string {
  if (!userError || typeof userError !== 'object') {
    return 'Terjadi kesalahan autentikasi. Silakan coba lagi.';
  }
  const err = userError as { error?: string; minimumLength?: number; retryAfterMs?: number };
  switch (err.error) {
    case 'NAME_REQUIRED':
      return 'Nama lengkap wajib diisi.';
    case 'INVALID_EMAIL':
      return 'Format email tidak valid.';
    case 'USERNAME_TOO_SHORT':
      return `Username minimal ${err.minimumLength || 3} karakter huruf/angka.`;
    case 'USERNAME_TAKEN':
      return 'Username sudah digunakan trader lain.';
    case 'EMAIL_TAKEN':
      return 'Email sudah terdaftar. Silakan masuk.';
    case 'PASSWORD_TOO_SHORT':
      return `Password minimal ${err.minimumLength || 8} karakter.`;
    case 'PASSWORD_TOO_LONG':
      return 'Password melebihi batas panjang maksimum.';
    case 'PASSWORD_HAS_SURROUNDING_WHITESPACE':
      return 'Password tidak boleh diawali atau diakhiri spasi.';
    case 'PASSWORD_TOO_COMMON':
      return 'Password terlalu umum. Gunakan kombinasi yang lebih unik.';
    case 'USER_NOT_FOUND':
      return 'Akun dengan email ini belum terdaftar.';
    case 'GOOGLE_ONLY_ACCOUNT':
      return 'Akun ini terdaftar melalui Google. Klik "Lanjutkan dengan Google" untuk masuk.';
    case 'INVALID_CREDENTIALS':
      return 'Email atau password salah.';
    case 'RATE_LIMITED': {
      const secs = Math.max(1, Math.ceil((err.retryAfterMs || 60000) / 1000));
      return `Terlalu banyak percobaan. Tunggu ${secs} detik lagi.`;
    }
    case 'ACCESS_DENIED':
      return 'Akses login Google dibatalkan.';
    case 'EXPIRED':
      return 'Sesi OAuth kedaluwarsa. Silakan ulangi login Google.';
    default:
      return 'Autentikasi gagal. Periksa koneksi dan konfigurasi Convex/OAuth.';
  }
}

export const AuthSessionProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { isLoading: isAuthLoading, isAuthenticated } = useConvexAuth();
  const { setSession, signOut } = useAuthActions();
  const { signIn: startGoogleOAuth } = useSignInWithGoogle(api.auth);
  const { flowError } = useOauth();

  const viewerBundle = useQuery(api.users.getViewerBundle, isAuthenticated ? {} : 'skip');
  const billingOverview = useQuery(api.billing.getBillingOverview, isAuthenticated ? {} : 'skip');
  const signInEmailMutation = useMutation(api.auth.signInWithEmailPassword);
  const signUpEmailMutation = useMutation(api.auth.signUpWithEmailPassword);
  const changePasswordMutation = useMutation(api.auth.changePassword);
  const ensureWorkspaceMutation = useMutation(api.users.ensureWorkspaceInitialized);

  const [authModal, setAuthModal] = useState<{ open: boolean; mode: AuthModalMode }>({
    open: false,
    mode: 'login',
  });
  const [checkoutModal, setCheckoutModal] = useState<{
    open: boolean;
    planId: PlanId;
    bill: BillingCycle;
  }>({
    open: false,
    planId: 'plus',
    bill: 'month',
  });
  const [supportOpen, setSupportOpen] = useState(false);
  const [supportInitialTab, setSupportInitialTab] = useState<'auto' | 'guide' | 'chat'>('auto');

  const openSupport = useCallback((tab: 'auto' | 'guide' | 'chat' = 'chat') => {
    setSupportInitialTab(tab);
    setSupportOpen(true);
  }, []);
  const closeSupport = useCallback(() => setSupportOpen(false), []);

  const afterAuthRef = useRef<(() => void) | null>(null);
  const initCalledRef = useRef<string | null>(null);

  const user = useMemo<AuthUser | null>(() => {
    if (!isAuthenticated || !viewerBundle?.user) return null;
    const u = viewerBundle.user;
    return {
      id: String(u.id),
      name: u.name || u.email?.split('@')[0] || 'Trader',
      username: u.username || 'trader',
      email: u.email || '',
      emailVerified: Boolean(u.emailVerified),
      requireEmailVerification: Boolean(u.requireEmailVerification),
      role: u.role,
      isSuspended: Boolean(u.isSuspended),
      suspendReason: u.suspendReason || '',
      provider: u.provider,
      hasPassword: u.hasPassword,
      avatarUrl: u.avatarUrl || '',
    };
  }, [isAuthenticated, viewerBundle]);

  const needsEmailVerification = Boolean(
    user &&
      user.requireEmailVerification &&
      !user.emailVerified &&
      user.role !== 'SUPER_ADMIN'
  );

  const systemStatus = useMemo<SystemStatusInfo>(() => {
    const sys = viewerBundle?.system;
    return {
      maintenanceMode: Boolean(sys?.maintenanceMode),
      maintenanceMessage:
        sys?.maintenanceMessage ||
        'Sistem sedang dalam pemeliharaan terjadwal. Silakan kembali beberapa saat lagi.',
      supportOnline: sys?.supportOnline ?? true,
      supportHoursText: sys?.supportHoursText || 'Senin - Minggu · 09:00 - 21:00 WIB',
      announcement: sys?.announcement
        ? {
            id: String(sys.announcement.id),
            title: sys.announcement.title,
            message: sys.announcement.message,
            variant: sys.announcement.variant,
            ctaLabel: sys.announcement.ctaLabel,
            ctaAction: sys.announcement.ctaAction,
            ctaUrl: sys.announcement.ctaUrl,
          }
        : null,
    };
  }, [viewerBundle]);

  const oauthFlowError = useMemo(() => {
    if (!flowError) return null;
    return mapAuthErrorCode(flowError);
  }, [flowError]);

  useEffect(() => {
    if (isAuthenticated && user && initCalledRef.current !== user.id) {
      initCalledRef.current = user.id;
      void ensureWorkspaceMutation().catch(() => {
        initCalledRef.current = null;
      });
    }
    if (!isAuthenticated) {
      initCalledRef.current = null;
    }
  }, [isAuthenticated, user, ensureWorkspaceMutation]);

  const openAuth = useCallback((mode: AuthModalMode = 'login', onAfterAuth?: () => void) => {
    afterAuthRef.current = onAfterAuth || null;
    setAuthModal({ open: true, mode });
  }, []);

  const closeAuth = useCallback(() => {
    afterAuthRef.current = null;
    setAuthModal((prev) => ({ ...prev, open: false }));
  }, []);

  const setAuthMode = useCallback((mode: AuthModalMode) => {
    setAuthModal((prev) => ({ ...prev, mode }));
  }, []);

  const openCheckout = useCallback(
    (planId: PlanId = 'plus', bill?: BillingCycle) => {
      const serverBill = viewerBundle?.settings.bill;
      setCheckoutModal({
        open: true,
        planId: planId === 'free' ? 'plus' : planId,
        bill: bill || (serverBill as BillingCycle) || 'month',
      });
    },
    [viewerBundle?.settings.bill]
  );

  const closeCheckout = useCallback(() => {
    setCheckoutModal((prev) => ({ ...prev, open: false }));
  }, []);

  const completeAfterAuth = useCallback((fallback?: () => void) => {
    const cb = afterAuthRef.current;
    afterAuthRef.current = null;
    setAuthModal((prev) => ({ ...prev, open: false }));
    if (cb) {
      window.setTimeout(cb, 40);
    } else if (fallback) {
      window.setTimeout(fallback, 40);
    }
  }, []);

  const loginWithEmail = useCallback(
    async (email: string, password: string): Promise<{ ok: boolean; error?: string }> => {
      try {
        const res = await signInEmailMutation({ email, password });
        if (res.status !== 'complete' || !res.tokens) {
          return {
            ok: false,
            error: mapAuthErrorCode(res.status === 'error' ? res.userError : undefined),
          };
        }
        await setSession(res.tokens);
        return { ok: true };
      } catch (err) {
        if (err instanceof ConvexError) {
          return { ok: false, error: mapAuthErrorCode(err.data) };
        }
        return { ok: false, error: 'Gagal menghubungi server autentikasi.' };
      }
    },
    [signInEmailMutation, setSession]
  );

  const registerWithEmail = useCallback(
    async (input: {
      name: string;
      username: string;
      email: string;
      password: string;
    }): Promise<{ ok: boolean; error?: string }> => {
      try {
        const res = await signUpEmailMutation(input);
        if (res.status !== 'complete' || !res.tokens) {
          return {
            ok: false,
            error: mapAuthErrorCode(res.status === 'error' ? res.userError : undefined),
          };
        }
        await setSession(res.tokens);
        return { ok: true };
      } catch (err) {
        if (err instanceof ConvexError) {
          return { ok: false, error: mapAuthErrorCode(err.data) };
        }
        return { ok: false, error: 'Gagal mendaftarkan akun di server.' };
      }
    },
    [signUpEmailMutation, setSession]
  );

  const loginWithGoogle = useCallback(async (): Promise<{ ok: boolean; error?: string }> => {
    try {
      const redirectTo = `${window.location.origin}/app`;
      const res = await startGoogleOAuth({ redirectTo });
      if (res.status === 'error') {
        return { ok: false, error: mapAuthErrorCode(res.userError) };
      }
      return { ok: true };
    } catch {
      return { ok: false, error: 'Gagal memulai autentikasi Google.' };
    }
  }, [startGoogleOAuth]);

  const changeAccountPassword = useCallback(
    async (input: {
      currentPassword: string;
      newPassword: string;
      signOutOtherSessions?: boolean;
    }): Promise<{ ok: boolean; error?: string }> => {
      try {
        const res = await changePasswordMutation(input);
        if (!res.success) {
          return {
            ok: false,
            error: mapAuthErrorCode(res.userError),
          };
        }
        return { ok: true };
      } catch (err) {
        if (err instanceof ConvexError) {
          return { ok: false, error: mapAuthErrorCode(err.data) };
        }
        return { ok: false, error: 'Gagal memperbarui password akun.' };
      }
    },
    [changePasswordMutation]
  );

  const logout = useCallback(async () => {
    afterAuthRef.current = null;
    setAuthModal((prev) => ({ ...prev, open: false }));
    await signOut();
  }, [signOut]);

  const ensureInitialized = useCallback(async () => {
    if (isAuthenticated) {
      await ensureWorkspaceMutation();
    }
  }, [isAuthenticated, ensureWorkspaceMutation]);

  const invoices: InvoiceRecord[] = billingOverview?.invoices ?? [];
  const payments: PaymentRecord[] = billingOverview?.payments ?? [];
  const activePendingPayment: PaymentRecord | null = billingOverview?.activePendingPayment ?? null;
  const founderSlotsLeft = billingOverview?.founderSlotsLeft ?? 100;
  const isLifetimeActive = billingOverview?.isLifetimeActive ?? false;
  const hasLiveGrant = billingOverview?.hasLiveGrant ?? false;
  const currentPlan: PlanId = billingOverview?.currentPlan ?? 'free';
  const currentBill: BillingCycle = billingOverview?.currentBill ?? 'month';
  const currentPeriodEnd: number | null = billingOverview?.currentPeriodEnd ?? null;
  const gatewayConfigured = billingOverview?.gatewayConfigured ?? false;
  const isMidtransProduction = billingOverview?.isProduction ?? false;

  return (
    <AuthSessionContext.Provider
      value={{
        user,
        isAuthLoading,
        isAuthenticated,
        needsEmailVerification,
        oauthFlowError,
        invoices,
        payments,
        activePendingPayment,
        founderSlotsLeft,
        isLifetimeActive,
        hasLiveGrant,
        currentPlan,
        currentBill,
        currentPeriodEnd,
        gatewayConfigured,
        isMidtransProduction,
        systemStatus,
        supportOpen,
        supportInitialTab,
        openSupport,
        closeSupport,
        authModal,
        checkoutModal,
        openAuth,
        closeAuth,
        setAuthMode,
        completeAfterAuth,
        openCheckout,
        closeCheckout,
        loginWithEmail,
        registerWithEmail,
        loginWithGoogle,
        changeAccountPassword,
        logout,
        ensureInitialized,
      }}
    >
      {children}
    </AuthSessionContext.Provider>
  );
};

export function useAuthSession(): AuthSessionContextValue {
  const ctx = useContext(AuthSessionContext);
  if (!ctx) throw new Error('useAuthSession must be used inside AuthSessionProvider');
  return ctx;
}
