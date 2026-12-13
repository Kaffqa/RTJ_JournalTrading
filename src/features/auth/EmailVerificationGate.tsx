import React, { useEffect, useRef, useState } from 'react';
import { useAction, useMutation } from 'convex/react';
import {
  CheckCircle2,
  Edit3,
  Loader2,
  LogOut,
  MailCheck,
  RefreshCw,
} from 'lucide-react';
import { api } from '../../../convex/_generated/api';
import { useAuthSession } from '@/core/state/AuthSessionContext';
import { useTranslation } from '@/shared/i18n/useTranslation';
import { useToast } from '@/shared/ui/ToastContext';

function parseConvexMsg(err: unknown, fallback: string): string {
  if (err && typeof err === 'object' && 'data' in err) {
    const data = (err as { data?: { message?: string } }).data;
    if (data?.message) return data.message;
  }
  return err instanceof Error ? err.message : fallback;
}

export const EmailVerificationGate: React.FC<{
  onSignedOut: () => void;
  onVerified?: () => void;
  embedded?: boolean;
}> = ({ onSignedOut, onVerified, embedded = false }) => {
  const { user, logout, openSupport } = useAuthSession();
  const { L } = useTranslation();
  const { toast } = useToast();

  const requestOtp = useAction(api.emailOtp.requestEmailVerificationOtp);
  const verifyOtp = useMutation(api.emailOtp.verifyEmailOtp);
  const updateEmail = useMutation(api.emailOtp.updatePendingVerificationEmail);

  const [code, setCode] = useState('');
  const [cooldown, setCooldown] = useState(0);
  const [sending, setSending] = useState(false);
  const [verifying, setVerifying] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [editingEmail, setEditingEmail] = useState(false);
  const [nextEmail, setNextEmail] = useState(user?.email || '');
  const [savingEmail, setSavingEmail] = useState(false);
  const sentInitialRef = useRef(false);

  useEffect(() => {
    setNextEmail(user?.email || '');
  }, [user?.email]);

  useEffect(() => {
    if (cooldown <= 0) return;
    const id = window.setInterval(() => {
      setCooldown((c) => (c <= 1 ? 0 : c - 1));
    }, 1000);
    return () => window.clearInterval(id);
  }, [cooldown]);

  const sendCode = async (silent = false) => {
    setSending(true);
    setErrorMsg('');
    try {
      const res = await requestOtp({});
      if (res.alreadyVerified) {
        toast(L('Email Anda sudah terverifikasi.', 'Your email is already verified.'));
        onVerified?.();
        return;
      }
      if (res.retryAfterSec > 0) {
        setCooldown(res.retryAfterSec);
      }
      if (res.sent && !silent) {
        toast(L(`Kode 6 digit dikirim ke ${res.email}`, `6-digit code sent to ${res.email}`));
      }
    } catch (err) {
      const msg = parseConvexMsg(
        err,
        L('Gagal mengirim kode verifikasi.', 'Failed to send verification code.')
      );
      setErrorMsg(msg);
      if (!silent) toast(msg, 'err');
    } finally {
      setSending(false);
    }
  };

  useEffect(() => {
    if (!sentInitialRef.current && user && !user.emailVerified) {
      sentInitialRef.current = true;
      void sendCode(true);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user?.id]);

  const handleVerify = async (e: React.FormEvent) => {
    e.preventDefault();
    if (verifying) return;
    setVerifying(true);
    setErrorMsg('');
    try {
      await verifyOtp({ code });
      toast(L('Email berhasil diverifikasi! Selamat datang di RTJ.', 'Email verified! Welcome to RTJ.'));
      onVerified?.();
    } catch (err) {
      const msg = parseConvexMsg(
        err,
        L('Kode verifikasi tidak valid.', 'Invalid verification code.')
      );
      setErrorMsg(msg);
      toast(msg, 'err');
    } finally {
      setVerifying(false);
    }
  };

  const handleChangeEmail = async (e: React.FormEvent) => {
    e.preventDefault();
    if (savingEmail) return;
    setSavingEmail(true);
    setErrorMsg('');
    try {
      const res = await updateEmail({ newEmail: nextEmail });
      setEditingEmail(false);
      setCode('');
      setCooldown(0);
      toast(L(`Email diperbarui ke ${res.email}. Mengirim kode baru...`, `Email updated to ${res.email}. Sending code...`));
      await sendCode(false);
    } catch (err) {
      const msg = parseConvexMsg(
        err,
        L('Gagal mengganti alamat email.', 'Failed to update email.')
      );
      setErrorMsg(msg);
      toast(msg, 'err');
    } finally {
      setSavingEmail(false);
    }
  };

  return (
    <div
      className={embedded ? undefined : 'card'}
      style={
        embedded
          ? { textAlign: 'center', paddingTop: 4 }
          : {
              maxWidth: 460,
              margin: '42px auto',
              padding: 28,
              textAlign: 'center',
            }
      }
    >
      <div
        style={{
          width: 48,
          height: 48,
          borderRadius: 14,
          display: 'inline-flex',
          alignItems: 'center',
          justifyContent: 'center',
          marginBottom: 12,
          background: 'rgba(48, 209, 88, 0.12)',
          border: '1px solid rgba(48, 209, 88, 0.3)',
        }}
      >
        <MailCheck size={22} className="gn" />
      </div>

      <h2 style={{ margin: '0 0 8px', fontSize: 20 }}>
        {L('Verifikasi Email Anda', 'Verify Your Email')}
      </h2>
      <p className="sm" style={{ margin: '0 0 18px', lineHeight: 1.6, fontSize: 13 }}>
        {L(
          'Kami telah mengirim kode OTP 6 digit ke alamat email berikut. Cek folder Inbox atau Spam Anda.',
          'We sent a 6-digit OTP code to your email below. Check your Inbox or Spam folder.'
        )}
      </p>

      {!editingEmail ? (
        <div
          className="row sp"
          style={{
            padding: '10px 12px',
            borderRadius: 12,
            border: '1px solid var(--bd)',
            background: 'rgba(255,255,255,0.03)',
            marginBottom: 16,
            gap: 8,
          }}
        >
          <b style={{ fontSize: 13, overflow: 'hidden', textOverflow: 'ellipsis' }}>
            {user?.email}
          </b>
          <button
            type="button"
            className="btn sec"
            style={{ padding: '4px 9px', fontSize: 11.5 }}
            onClick={() => setEditingEmail(true)}
          >
            <Edit3 size={12} /> {L('Ganti Email', 'Change Email')}
          </button>
        </div>
      ) : (
        <form
          onSubmit={handleChangeEmail}
          style={{
            display: 'flex',
            flexDirection: 'column',
            gap: 8,
            marginBottom: 16,
            textAlign: 'left',
          }}
        >
          <div className="f" style={{ marginBottom: 0 }}>
            <label>{L('Alamat Email Baru', 'New Email Address')}</label>
            <input
              type="email"
              value={nextEmail}
              onChange={(e) => setNextEmail(e.target.value)}
              placeholder="nama@email.com"
              required
            />
          </div>
          <div className="row" style={{ gap: 8, justifyContent: 'flex-end' }}>
            <button
              type="button"
              className="btn sec"
              onClick={() => {
                setEditingEmail(false);
                setNextEmail(user?.email || '');
              }}
            >
              {L('Batal', 'Cancel')}
            </button>
            <button type="submit" className="btn y" disabled={savingEmail}>
              {savingEmail ? L('Menyimpan...', 'Saving...') : L('Simpan & Kirim OTP', 'Save & Send OTP')}
            </button>
          </div>
        </form>
      )}

      {errorMsg && (
        <div
          className="alr rd"
          style={{ marginBottom: 14, textAlign: 'left', fontSize: 12.5 }}
        >
          {errorMsg}
        </div>
      )}

      <form onSubmit={handleVerify} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
        <div className="f" style={{ marginBottom: 0 }}>
          <input
            inputMode="numeric"
            maxLength={6}
            value={code}
            onChange={(e) => setCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
            placeholder="000000"
            style={{
              textAlign: 'center',
              fontSize: 24,
              fontWeight: 700,
              letterSpacing: '0.32em',
              fontVariantNumeric: 'tabular-nums',
              padding: '12px 14px',
            }}
            required
          />
        </div>

        <button
          type="submit"
          className="btn y"
          style={{ width: '100%', padding: 11, justifyContent: 'center' }}
          disabled={verifying || code.length !== 6}
        >
          {verifying ? <Loader2 size={15} className="spin" /> : <CheckCircle2 size={15} />}
          <span>{L('Verifikasi & Masuk Workspace', 'Verify & Enter Workspace')}</span>
        </button>
      </form>

      <div className="row sp" style={{ marginTop: 14, gap: 8, flexWrap: 'wrap' }}>
        <button
          type="button"
          className="btn sec"
          style={{ fontSize: 12 }}
          disabled={sending || cooldown > 0}
          onClick={() => void sendCode(false)}
        >
          {sending ? <Loader2 size={13} className="spin" /> : <RefreshCw size={13} />}
          <span>
            {cooldown > 0
              ? L(`Kirim Ulang (${cooldown}d)`, `Resend (${cooldown}s)`)
              : L('Kirim Ulang Kode', 'Resend Code')}
          </span>
        </button>

        <div className="row" style={{ gap: 6 }}>
          {!embedded && (
            <button
              type="button"
              className="btn sec"
              style={{ fontSize: 12 }}
              onClick={() => openSupport('chat')}
            >
              {L('Bantuan', 'Support')}
            </button>
          )}
          <button
            type="button"
            className="btn sec"
            style={{ fontSize: 12 }}
            onClick={() => {
              onSignedOut();
              void logout();
            }}
          >
            <LogOut size={13} /> {L('Keluar', 'Sign Out')}
          </button>
        </div>
      </div>
    </div>
  );
};
