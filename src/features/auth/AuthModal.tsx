import React, { useEffect, useMemo, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { useAction, useMutation } from 'convex/react';
import { Eye, EyeOff, KeyRound, Loader2, LogIn, UserPlus, X } from 'lucide-react';
import { api } from '../../../convex/_generated/api';
import { calcPasswordStrength } from '@/core/calc/billingHelpers';
import { useAuthSession } from '@/core/state/AuthSessionContext';
import { useTranslation } from '@/shared/i18n/useTranslation';
import { Modal } from '@/shared/ui/Modal';
import { useToast } from '@/shared/ui/ToastContext';
import { EmailVerificationGate } from './EmailVerificationGate';

const GoogleIcon = () => (
  <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true">
    <path
      fill="#EA4335"
      d="M12 5c1.6 0 3 .6 4.1 1.7l3.1-3.1C17.3 1.8 14.8 1 12 1 7.5 1 3.7 3.6 1.9 7.3l3.7 2.9C6.5 7.3 9 5 12 5z"
    />
    <path
      fill="#4285F4"
      d="M23.5 12.3c0-.8-.1-1.7-.2-2.3H12v4.5h6.5c-.3 1.5-1.1 2.8-2.4 3.7l3.7 2.9c2.2-2 3.7-5 3.7-8.8z"
    />
    <path
      fill="#FBBC05"
      d="M5.6 14.8c-.2-.7-.4-1.5-.4-2.8s.2-2.1.4-2.8L1.9 6.3C.7 8.7 0 10.3 0 12s.7 3.3 1.9 5.7l3.7-2.9z"
    />
    <path
      fill="#34A853"
      d="M12 23c3.2 0 6-1.1 8-3l-3.7-2.9c-1.1.7-2.5 1.2-4.3 1.2-3 0-5.5-2.3-6.4-5.2L1.9 16C3.7 19.7 7.5 23 12 23z"
    />
  </svg>
);

export const AuthModal: React.FC = () => {
  const {
    user,
    isAuthenticated,
    needsEmailVerification,
    authModal,
    oauthFlowError,
    closeAuth,
    setAuthMode,
    completeAfterAuth,
    loginWithEmail,
    registerWithEmail,
    loginWithGoogle,
  } = useAuthSession();
  const { L } = useTranslation();
  const { toast } = useToast();
  const navigate = useNavigate();
  const location = useLocation();

  const [name, setName] = useState('');
  const [username, setUsername] = useState('');
  const [usernameEdited, setUsernameEdited] = useState(false);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPw, setConfirmPw] = useState('');
  const [showPw, setShowPw] = useState(false);
  const [showConfirmPw, setShowConfirmPw] = useState(false);
  const [legalPreview, setLegalPreview] = useState<'terms' | 'privacy' | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [awaitingPostAuth, setAwaitingPostAuth] = useState<'login' | 'register' | null>(null);
  const [googleLoading, setGoogleLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  // 2-step OTP Password Reset state
  const requestResetOtp = useAction(api.emailOtp.requestPasswordResetOtp);
  const completeResetOtp = useMutation(api.emailOtp.completePasswordResetWithOtp);
  const [resetStep, setResetStep] = useState<'email' | 'code'>('email');
  const [resetEmail, setResetEmail] = useState('');
  const [resetCode, setResetCode] = useState('');
  const [resetNewPw, setResetNewPw] = useState('');
  const [resetConfirmPw, setResetConfirmPw] = useState('');
  const [resetBusy, setResetBusy] = useState(false);
  const [resetInfo, setResetInfo] = useState('');

  useEffect(() => {
    if (!authModal.open) {
      setErrorMsg('');
      setLegalPreview(null);
      setSubmitting(false);
      setAwaitingPostAuth(null);
      setGoogleLoading(false);
      return;
    }
    setErrorMsg('');
  }, [authModal.open, authModal.mode]);

  useEffect(() => {
    if (!awaitingPostAuth || !isAuthenticated || !user) return;
    const kind = awaitingPostAuth;
    setAwaitingPostAuth(null);
    setSubmitting(false);

    if (needsEmailVerification) {
      setAuthMode('verify');
      if (location.pathname.startsWith('/app')) {
        navigate('/', { replace: true });
      }
      toast(
        kind === 'register'
          ? L(
              'Akun dibuat! Masukkan kode OTP 6 digit yang dikirim ke email Anda.',
              'Account created! Enter the 6-digit OTP code sent to your email.'
            )
          : L(
              'Silakan selesaikan verifikasi email Anda terlebih dahulu.',
              'Please complete email verification first.'
            )
      );
      return;
    }

    toast(
      kind === 'register'
        ? L('Akun dibuat! Selamat datang di Road to Journal.', 'Account created! Welcome to Road to Journal.')
        : L('Berhasil masuk ke Road to Journal!', 'Signed in to Road to Journal!')
    );
    completeAfterAuth(() => {
      if (!location.pathname.startsWith('/app') && !location.pathname.startsWith('/admin')) {
        navigate('/app/dashboard', { replace: true });
      }
    });
  }, [
    awaitingPostAuth,
    isAuthenticated,
    user,
    needsEmailVerification,
    setAuthMode,
    completeAfterAuth,
    navigate,
    location.pathname,
    toast,
    L,
  ]);

  useEffect(() => {
    if (
      authModal.open &&
      authModal.mode === 'verify' &&
      isAuthenticated &&
      user &&
      !needsEmailVerification
    ) {
      completeAfterAuth(() => {
        if (!location.pathname.startsWith('/app') && !location.pathname.startsWith('/admin')) {
          navigate('/app/dashboard', { replace: true });
        }
      });
    }
  }, [
    authModal.open,
    authModal.mode,
    isAuthenticated,
    user,
    needsEmailVerification,
    completeAfterAuth,
    navigate,
    location.pathname,
  ]);

  const pwStrength = useMemo(() => calcPasswordStrength(password), [password]);

  const handleNameChange = (val: string) => {
    setName(val);
    if (!usernameEdited) {
      const slug = val
        .trim()
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '_')
        .replace(/^_+|_+$/g, '')
        .slice(0, 20);
      setUsername(slug);
    }
  };

  const handleLoginSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting || awaitingPostAuth) return;
    setErrorMsg('');
    setSubmitting(true);
    const res = await loginWithEmail(email, password);
    if (!res.ok) {
      setSubmitting(false);
      setErrorMsg(res.error || L('Gagal masuk.', 'Sign in failed.'));
      return;
    }
    setAwaitingPostAuth('login');
  };

  const handleRegisterSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting || awaitingPostAuth) return;
    setErrorMsg('');
    if (password !== confirmPw) {
      setErrorMsg(L('Konfirmasi password tidak cocok.', 'Password confirmation does not match.'));
      return;
    }
    setSubmitting(true);
    const res = await registerWithEmail({ name, username, email, password });
    if (!res.ok) {
      setSubmitting(false);
      setErrorMsg(res.error || L('Pendaftaran gagal.', 'Registration failed.'));
      return;
    }
    setAwaitingPostAuth('register');
  };

  const handleGoogleContinue = async () => {
    if (googleLoading || submitting) return;
    setErrorMsg('');
    setGoogleLoading(true);
    const res = await loginWithGoogle();
    if (!res.ok) {
      setGoogleLoading(false);
      setErrorMsg(res.error || L('Login Google gagal.', 'Google sign-in failed.'));
    }
  };

  const activeError = errorMsg || oauthFlowError || '';

  const modeHeading =
    authModal.mode === 'login'
      ? L('Selamat Datang Kembali', 'Welcome Back')
      : authModal.mode === 'register'
        ? L('Buat Akun Gratis', 'Create Free Account')
        : L('Pulihkan Akses Akun', 'Recover Account Access');

  const modeSub =
    authModal.mode === 'login'
      ? L('Masuk ke ruang kerja jurnal & analitik Anda', 'Sign in to your journal & analytics workspace')
      : authModal.mode === 'register'
        ? L('Sinkronisasi real-time lintas perangkat dengan cloud Convex', 'Real-time cloud sync across your devices')
        : L('Reset password dengan kode OTP 6 digit ke email terdaftar Anda', 'Reset your password with a 6-digit OTP sent to your email');

  return (
    <Modal open={authModal.open} onClose={closeAuth} size="auth">
      <div className="auth-modal">
        {authModal.mode === 'verify' ? (
          <>
            <div className="row" style={{ justifyContent: 'flex-end', marginBottom: -4 }}>
              <button
                type="button"
                className="ib"
                style={{ flexShrink: 0 }}
                onClick={closeAuth}
                aria-label="Close"
              >
                <X size={16} />
              </button>
            </div>
            <EmailVerificationGate
              embedded
              onVerified={() =>
                completeAfterAuth(() => navigate('/app/dashboard', { replace: true }))
              }
              onSignedOut={closeAuth}
            />
          </>
        ) : (
          <>
            <div className="row sp" style={{ marginBottom: 14, alignItems: 'flex-start', flexWrap: 'nowrap', gap: 10 }}>
              <div className="row" style={{ gap: 11, minWidth: 0 }}>
                <div className="logo">
                  <img src="/icons/RTJ.jpeg" alt="RTJ" />
                </div>
                <div>
                  <div className="lab" style={{ fontSize: 10 }}>ROAD TO JOURNAL</div>
                  <h2 className="auth-title">{modeHeading}</h2>
                </div>
              </div>
              <button type="button" className="ib" style={{ flexShrink: 0 }} onClick={closeAuth} aria-label="Close">
                <X size={16} />
              </button>
            </div>
            <p className="sm" style={{ margin: '0 0 14px', fontSize: 13 }}>
              {modeSub}
            </p>

        {legalPreview ? (
          <div>
            <div className="row sp" style={{ marginBottom: 10 }}>
              <b>
                {legalPreview === 'terms'
                  ? L('Syarat & Ketentuan', 'Terms of Service')
                  : L('Kebijakan Privasi', 'Privacy Policy')}
              </b>
              <button
                type="button"
                className="btn sec"
                style={{ padding: '5px 12px', fontSize: 12 }}
                onClick={() => setLegalPreview(null)}
              >
                ← {L('Kembali', 'Back')}
              </button>
            </div>
            <div className="sm" style={{ background: 'var(--sf2)', padding: 14, borderRadius: 14, lineHeight: 1.65 }}>
              {legalPreview === 'terms'
                ? L(
                    'Road to Journal adalah perangkat lunak pencatatan & analitik trading pribadi. Paket Free tersedia gratis selamanya, dengan opsi upgrade ke Plus atau Pro kapan saja.',
                    'Road to Journal is personal trading journaling & analytics software. The Free plan is free forever, with optional upgrades to Plus or Pro anytime.'
                  )
                : L(
                    'Data jurnal, catatan strategi, dan screenshot Anda disimpan terisolasi per akun di database cloud Convex serta dapat diekspor ke JSON/CSV kapan saja.',
                    'Your journal trades, strategy playbooks, and screenshots are stored isolated per account in Convex cloud with full JSON/CSV export anytime.'
                  )}
            </div>
          </div>
        ) : (
          <>
            {(authModal.mode === 'login' || authModal.mode === 'register') && (
              <div className="seg auth-tabs">
                <button
                  type="button"
                  className={authModal.mode === 'login' ? 'on' : ''}
                  onClick={() => setAuthMode('login')}
                >
                  {L('Masuk', 'Sign In')}
                </button>
                <button
                  type="button"
                  className={authModal.mode === 'register' ? 'on' : ''}
                  onClick={() => setAuthMode('register')}
                >
                  {L('Daftar', 'Register')}
                </button>
              </div>
            )}

            {activeError && (
              <div className="alr rd" style={{ marginBottom: 12, fontSize: 12.5, padding: '9px 12px' }}>
                {activeError}
              </div>
            )}

            {(authModal.mode === 'login' || authModal.mode === 'register') && (
              <>
                <button
                  type="button"
                  className="auth-google-btn"
                  disabled={googleLoading || submitting}
                  onClick={handleGoogleContinue}
                >
                  {googleLoading ? <Loader2 size={16} className="spin" /> : <GoogleIcon />}
                  <span>
                    {googleLoading
                      ? L('Menghubungkan ke Google...', 'Connecting to Google...')
                      : L('Lanjutkan dengan Google', 'Continue with Google')}
                  </span>
                </button>

                <div className="auth-divider">
                  <hr />
                  <span>{L('atau dengan email', 'or with email')}</span>
                  <hr />
                </div>

                {authModal.mode === 'login' ? (
                  <form onSubmit={handleLoginSubmit} className="auth-form">
                    <div className="f">
                      <label>Email</label>
                      <input
                        type="email"
                        required
                        autoComplete="email"
                        placeholder="nama@email.com"
                        value={email}
                        disabled={submitting}
                        onChange={(e) => setEmail(e.target.value)}
                      />
                    </div>
                    <div className="f">
                      <div className="row sp" style={{ marginBottom: 5 }}>
                        <label style={{ margin: 0 }}>Password</label>
                        <button
                          type="button"
                          className="auth-link"
                          onClick={() => setAuthMode('recovery')}
                        >
                          {L('Lupa password?', 'Forgot password?')}
                        </button>
                      </div>
                      <div className="pw-wrap">
                        <input
                          type={showPw ? 'text' : 'password'}
                          required
                          autoComplete="current-password"
                          placeholder={L('Minimal 8 karakter', 'Minimum 8 characters')}
                          value={password}
                          disabled={submitting}
                          onChange={(e) => setPassword(e.target.value)}
                        />
                        <button
                          type="button"
                          className="pw-eye"
                          aria-label={showPw ? 'Hide password' : 'Show password'}
                          onClick={() => setShowPw((v) => !v)}
                        >
                          {showPw ? <EyeOff size={15} /> : <Eye size={15} />}
                        </button>
                      </div>
                    </div>
                    <button
                      type="submit"
                      className="btn y"
                      style={{ width: '100%', padding: 11, marginTop: 4 }}
                      disabled={submitting || googleLoading}
                    >
                      {submitting ? <Loader2 size={16} className="spin" /> : <LogIn size={16} />}
                      {submitting ? L('Memverifikasi...', 'Signing in...') : L('Masuk ke Dashboard', 'Sign In to Dashboard')}
                    </button>
                  </form>
                ) : (
                  <form onSubmit={handleRegisterSubmit} className="auth-form compact">
                    <div className="auth-grid2">
                      <div className="f">
                        <label>{L('Nama Lengkap', 'Full Name')}</label>
                        <input
                          type="text"
                          required
                          autoComplete="name"
                          placeholder="Rian Pratama"
                          value={name}
                          disabled={submitting}
                          onChange={(e) => handleNameChange(e.target.value)}
                        />
                      </div>
                      <div className="f">
                        <label>Username</label>
                        <input
                          type="text"
                          required
                          autoComplete="username"
                          placeholder="rian_fx"
                          value={username}
                          disabled={submitting}
                          onChange={(e) => {
                            setUsernameEdited(true);
                            setUsername(e.target.value.toLowerCase().replace(/[^a-z0-9_]/g, ''));
                          }}
                        />
                      </div>
                    </div>

                    <div className="f">
                      <label>Email</label>
                      <input
                        type="email"
                        required
                        autoComplete="email"
                        placeholder="nama@email.com"
                        value={email}
                        disabled={submitting}
                        onChange={(e) => setEmail(e.target.value)}
                      />
                    </div>

                    <div className="auth-grid2">
                      <div className="f">
                        <label>Password</label>
                        <div className="pw-wrap">
                          <input
                            type={showPw ? 'text' : 'password'}
                            required
                            autoComplete="new-password"
                            placeholder={L('Min. 8 karakter', 'Min. 8 chars')}
                            value={password}
                            disabled={submitting}
                            onChange={(e) => setPassword(e.target.value)}
                          />
                          <button
                            type="button"
                            className="pw-eye"
                            aria-label={showPw ? 'Hide password' : 'Show password'}
                            onClick={() => setShowPw((v) => !v)}
                          >
                            {showPw ? <EyeOff size={15} /> : <Eye size={15} />}
                          </button>
                        </div>
                      </div>
                      <div className="f">
                        <label>{L('Konfirmasi', 'Confirm')}</label>
                        <div className="pw-wrap">
                          <input
                            type={showConfirmPw ? 'text' : 'password'}
                            required
                            autoComplete="new-password"
                            placeholder={L('Ulangi password', 'Repeat')}
                            value={confirmPw}
                            disabled={submitting}
                            onChange={(e) => setConfirmPw(e.target.value)}
                          />
                          <button
                            type="button"
                            className="pw-eye"
                            aria-label={showConfirmPw ? 'Hide confirm password' : 'Show confirm password'}
                            onClick={() => setShowConfirmPw((v) => !v)}
                          >
                            {showConfirmPw ? <EyeOff size={15} /> : <Eye size={15} />}
                          </button>
                        </div>
                      </div>
                    </div>

                    {(password || (confirmPw && confirmPw !== password)) && (
                      <div className="row sp" style={{ marginBottom: 10, marginTop: -4 }}>
                        {password ? (
                          <div className="pw-meter" style={{ flex: 1, marginTop: 0 }}>
                            <div className="pw-bars">
                              {[1, 2, 3, 4].map((lvl) => (
                                <span
                                  key={lvl}
                                  style={{
                                    background:
                                      pwStrength.score >= lvl ? pwStrength.color : 'var(--sf2)',
                                  }}
                                />
                              ))}
                            </div>
                            <span style={{ color: pwStrength.color, fontSize: 11, fontWeight: 600 }}>
                              {L(pwStrength.labelId, pwStrength.labelEn)}
                            </span>
                          </div>
                        ) : (
                          <span />
                        )}
                        {confirmPw && confirmPw !== password && (
                          <span className="rd" style={{ fontSize: 11 }}>
                            {L('Belum cocok', 'Mismatch')}
                          </span>
                        )}
                      </div>
                    )}

                    <button
                      type="submit"
                      className="btn y"
                      style={{ width: '100%', padding: 11 }}
                      disabled={submitting || googleLoading}
                    >
                      {submitting ? <Loader2 size={16} className="spin" /> : <UserPlus size={16} />}
                      {submitting
                        ? L('Membuat Akun...', 'Creating Account...')
                        : L('Daftar Akun Gratis', 'Create Free Account')}
                    </button>

                    <p className="sm" style={{ textAlign: 'center', fontSize: 11.5, margin: '10px 0 0', lineHeight: 1.45 }}>
                      {L('Dengan mendaftar, Anda menyetujui ', 'By registering, you agree to ')}
                      <button
                        type="button"
                        className="auth-link"
                        onClick={() => setLegalPreview('terms')}
                      >
                        {L('Syarat', 'Terms')}
                      </button>{' '}
                      &amp;{' '}
                      <button
                        type="button"
                        className="auth-link"
                        onClick={() => setLegalPreview('privacy')}
                      >
                        {L('Privasi', 'Privacy')}
                      </button>
                      .
                    </p>
                  </form>
                )}
              </>
            )}

            {authModal.mode === 'recovery' && (
              <div className="auth-form">
                {resetInfo && (
                  <div className="alr" style={{ marginBottom: 12, fontSize: 12.5, padding: '9px 12px' }}>
                    {resetInfo}
                  </div>
                )}

                {resetStep === 'email' ? (
                  <form
                    onSubmit={async (e) => {
                      e.preventDefault();
                      if (resetBusy) return;
                      setResetBusy(true);
                      setErrorMsg('');
                      setResetInfo('');
                      try {
                        const res = await requestResetOtp({ email: resetEmail });
                        if (!res.ok && res.retryAfterSec > 0) {
                          setErrorMsg(
                            L(
                              `Tunggu ${res.retryAfterSec} detik sebelum meminta kode baru.`,
                              `Wait ${res.retryAfterSec}s before requesting a new code.`
                            )
                          );
                        } else {
                          setResetStep('code');
                          setResetInfo(
                            L(
                              `Jika ${resetEmail} terdaftar, kode OTP 6 digit telah dikirim ke kotak masuk Anda (berlaku 15 menit).`,
                              `If ${resetEmail} is registered, a 6-digit OTP code has been sent (valid 15 minutes).`
                            )
                          );
                        }
                      } catch (err) {
                        const msg =
                          err && typeof err === 'object' && 'data' in err
                            ? ((err as { data?: { message?: string } }).data?.message ||
                              L('Gagal mengirim kode reset.', 'Failed to send reset code.'))
                            : err instanceof Error
                              ? err.message
                              : L('Gagal mengirim kode reset.', 'Failed to send reset code.');
                        setErrorMsg(msg);
                      } finally {
                        setResetBusy(false);
                      }
                    }}
                  >
                    <div className="f">
                      <label>{L('Alamat Email Akun', 'Account Email')}</label>
                      <input
                        type="email"
                        required
                        placeholder="nama@email.com"
                        value={resetEmail}
                        disabled={resetBusy}
                        onChange={(e) => setResetEmail(e.target.value)}
                      />
                    </div>
                    <button
                      type="submit"
                      className="btn y"
                      style={{ width: '100%', padding: 11 }}
                      disabled={resetBusy || !resetEmail.trim()}
                    >
                      {resetBusy ? <Loader2 size={15} className="spin" /> : <KeyRound size={15} />}
                      {resetBusy
                        ? L('Mengirim Kode...', 'Sending Code...')
                        : L('Kirim Kode OTP 6 Digit', 'Send 6-Digit OTP Code')}
                    </button>
                  </form>
                ) : (
                  <form
                    onSubmit={async (e) => {
                      e.preventDefault();
                      if (resetBusy) return;
                      setErrorMsg('');
                      if (resetNewPw.length < 8) {
                        setErrorMsg(L('Password baru minimal 8 karakter.', 'New password must be at least 8 characters.'));
                        return;
                      }
                      if (resetNewPw !== resetConfirmPw) {
                        setErrorMsg(L('Konfirmasi password tidak cocok.', 'Password confirmation does not match.'));
                        return;
                      }
                      setResetBusy(true);
                      try {
                        await completeResetOtp({
                          email: resetEmail,
                          code: resetCode,
                          newPassword: resetNewPw,
                        });
                        toast(
                          L(
                            'Password berhasil diatur ulang! Silakan masuk dengan password baru.',
                            'Password reset successful! Sign in with your new password.'
                          )
                        );
                        setEmail(resetEmail);
                        setPassword('');
                        setResetStep('email');
                        setResetCode('');
                        setResetNewPw('');
                        setResetConfirmPw('');
                        setResetInfo('');
                        setAuthMode('login');
                      } catch (err) {
                        const msg =
                          err && typeof err === 'object' && 'data' in err
                            ? ((err as { data?: { message?: string } }).data?.message ||
                              L('Gagal reset password.', 'Failed to reset password.'))
                            : err instanceof Error
                              ? err.message
                              : L('Gagal reset password.', 'Failed to reset password.');
                        setErrorMsg(msg);
                      } finally {
                        setResetBusy(false);
                      }
                    }}
                  >
                    <div className="f">
                      <label>{L('Kode OTP 6 Digit (dari Email)', '6-Digit OTP Code (from Email)')}</label>
                      <input
                        inputMode="numeric"
                        maxLength={6}
                        required
                        placeholder="000000"
                        value={resetCode}
                        onChange={(e) => setResetCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                        style={{
                          textAlign: 'center',
                          fontSize: 20,
                          fontWeight: 700,
                          letterSpacing: '0.28em',
                          fontVariantNumeric: 'tabular-nums',
                        }}
                      />
                    </div>
                    <div className="f">
                      <label>{L('Password Baru', 'New Password')}</label>
                      <input
                        type="password"
                        required
                        minLength={8}
                        placeholder={L('Minimal 8 karakter', 'Minimum 8 characters')}
                        value={resetNewPw}
                        onChange={(e) => setResetNewPw(e.target.value)}
                      />
                    </div>
                    <div className="f">
                      <label>{L('Ulangi Password Baru', 'Confirm New Password')}</label>
                      <input
                        type="password"
                        required
                        minLength={8}
                        placeholder={L('Ketik ulang password baru', 'Repeat new password')}
                        value={resetConfirmPw}
                        onChange={(e) => setResetConfirmPw(e.target.value)}
                      />
                    </div>
                    <div className="row" style={{ gap: 8 }}>
                      <button
                        type="button"
                        className="btn sec"
                        onClick={() => {
                          setResetStep('email');
                          setResetCode('');
                          setErrorMsg('');
                        }}
                      >
                        {L('Ubah Email', 'Change Email')}
                      </button>
                      <button
                        type="submit"
                        className="btn y"
                        style={{ flex: 1, padding: 11 }}
                        disabled={resetBusy || resetCode.length !== 6}
                      >
                        {resetBusy ? <Loader2 size={15} className="spin" /> : <KeyRound size={15} />}
                        {resetBusy ? L('Menyimpan...', 'Saving...') : L('Simpan Password Baru', 'Save New Password')}
                      </button>
                    </div>
                  </form>
                )}

                <div className="auth-divider" style={{ margin: '14px 0' }}>
                  <hr />
                  <span>{L('atau masuk cepat', 'or quick sign in')}</span>
                  <hr />
                </div>

                <button
                  type="button"
                  className="auth-google-btn"
                  disabled={googleLoading}
                  onClick={handleGoogleContinue}
                >
                  {googleLoading ? <Loader2 size={16} className="spin" /> : <GoogleIcon />}
                  <span>
                    {googleLoading
                      ? L('Menghubungkan ke Google...', 'Connecting to Google...')
                      : L('Masuk dengan Google Sign-In', 'Sign In with Google')}
                  </span>
                </button>

                <div style={{ textAlign: 'center', marginTop: 14 }}>
                  <button
                    type="button"
                    className="auth-link"
                    onClick={() => {
                      setResetStep('email');
                      setResetInfo('');
                      setErrorMsg('');
                      setAuthMode('login');
                    }}
                  >
                    ← {L('Kembali ke Masuk', 'Back to Sign In')}
                  </button>
                </div>
              </div>
            )}
          </>
        )}
          </>
        )}
      </div>
    </Modal>
  );
};
