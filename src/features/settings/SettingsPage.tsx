import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useMutation } from 'convex/react';
import { api } from '../../../convex/_generated/api';
import {
  AlertTriangle,
  BarChart3,
  Bell,
  CheckCircle2,
  CreditCard,
  Database,
  Eye,
  EyeOff,
  KeyRound,
  Printer,
  Settings as SettingsIcon,
  User,
  X,
} from 'lucide-react';
import { UNIFIED_PLANS } from '@/core/calc/plans';
import { CURRENCY_SYMBOL, formatDateTimeInTz } from '@/core/calc/tradingMath';
import { getStorageUsageInfo } from '@/core/storage/localStorageAdapter';
import { useAppState } from '@/core/state/AppStateContext';
import { useAuthSession } from '@/core/state/AuthSessionContext';
import type { BillingCycle, CurrencyCode, PlanId } from '@/core/types/journal';
import { useTranslation } from '@/shared/i18n/useTranslation';
import { CountryPicker, FlagImg } from '@/shared/ui/CountryPicker';
import { GlassSelect } from '@/shared/ui/GlassSelect';
import { Modal } from '@/shared/ui/Modal';
import { useToast } from '@/shared/ui/ToastContext';
import { UserAvatar } from '@/shared/ui/UserAvatar';

type SettingsTabId = 'general' | 'account' | 'notif' | 'trading' | 'data' | 'plan';

const TIMEZONES = [
  ['Asia/Jakarta', 'WIB (Asia/Jakarta)'],
  ['Asia/Makassar', 'WITA (Asia/Makassar)'],
  ['Asia/Jayapura', 'WIT (Asia/Jayapura)'],
  ['UTC', 'UTC'],
  ['Europe/London', 'London'],
  ['America/New_York', 'New York'],
];

const DATE_FORMATS = ['DD/MM/YYYY', 'MM/DD/YYYY', 'YYYY-MM-DD'];

export const SettingsPage: React.FC = () => {
  const {
    state,
    updatePreferences,
    updateSettings,
    resetSettings,
    resetAccountTrades,
    importJsonBundle,
    wipeAllData,
    uploadImage,
    discardUploadedImage,
  } = useAppState();
  const { L } = useTranslation();
  const { toast } = useToast();
  const navigate = useNavigate();
  const {
    user,
    invoices,
    payments,
    activePendingPayment,
    isLifetimeActive,
    openCheckout,
    changeAccountPassword,
    logout,
  } = useAuthSession();

  const deleteAccountMutation = useMutation(api.users.deleteMyAccountPermanently);
  const [tab, setTab] = useState<SettingsTabId>('general');
  const [confirmAction, setConfirmAction] = useState<'resetAcc' | 'wipeAll' | 'deleteAccount' | null>(null);
  const [deleteConfirmText, setDeleteConfirmText] = useState('');
  const [deletingAccount, setDeletingAccount] = useState(false);
  const [billingCycle, setBillingCycle] = useState<BillingCycle>(state.settings.bill || 'month');
  const [receiptRow, setReceiptRow] = useState<{
    id: string;
    invoiceNumber: string;
    planId: 'plus' | 'pro';
    planName: string;
    bill: BillingCycle;
    originalAmount: number;
    discountAmount: number;
    amount: number;
    promoCode?: string;
    method: string;
    dateMs: number;
    status: 'paid' | 'pending' | 'expired' | 'failed';
    expiresAt?: number;
    customerName: string;
    customerEmail: string;
  } | null>(null);

  const billingRows = useMemo(() => {
    const invByNo = new Map(invoices.map((inv) => [inv.invoiceNumber, inv]));
    const seen = new Set<string>();
    const rows = payments.map((p) => {
      seen.add(p.invoiceNumber);
      const inv = invByNo.get(p.invoiceNumber);
      return {
        id: p.id,
        invoiceNumber: p.invoiceNumber,
        planId: p.planId,
        planName: p.planId === 'pro' ? 'Pro' : 'Plus',
        bill: p.bill,
        originalAmount: p.originalAmount,
        discountAmount: p.discountAmount,
        amount: p.amount,
        promoCode: p.promoCode,
        method: p.channel || p.method,
        dateMs: p.paidAt || p.createdAt,
        status: p.status,
        expiresAt: p.expiresAt,
        customerName: inv?.customerName || user?.name || user?.username || 'Trader RTJ',
        customerEmail: inv?.customerEmail || user?.email || '',
      };
    });
    for (const inv of invoices) {
      if (seen.has(inv.invoiceNumber)) continue;
      rows.push({
        id: inv.id,
        invoiceNumber: inv.invoiceNumber,
        planId: inv.planId === 'pro' ? 'pro' : 'plus',
        planName: inv.planName,
        bill: inv.bill,
        originalAmount: inv.originalAmount,
        discountAmount: inv.discountAmount,
        amount: inv.amount,
        promoCode: inv.promoCode,
        method: inv.method,
        dateMs: inv.paidAt,
        status: inv.status,
        expiresAt: undefined,
        customerName: inv.customerName || user?.name || user?.username || 'Trader RTJ',
        customerEmail: inv.customerEmail || user?.email || '',
      });
    }
    return rows.sort((a, b) => b.dateMs - a.dateMs);
  }, [payments, invoices, user]);

  const handlePrintReceipt = () => {
    document.body.classList.add('printing-receipt');
    const cleanup = () => {
      document.body.classList.remove('printing-receipt');
      window.removeEventListener('afterprint', cleanup);
    };
    window.addEventListener('afterprint', cleanup);
    window.print();
    window.setTimeout(cleanup, 1500);
  };
  const [isSavingPrefs, setIsSavingPrefs] = useState(false);

  // Password management modal state
  const [pwModalOpen, setPwModalOpen] = useState(false);
  const [pwCurrent, setPwCurrent] = useState('');
  const [pwNext, setPwNext] = useState('');
  const [pwConfirm, setPwConfirm] = useState('');
  const [pwSignOutOthers, setPwSignOutOthers] = useState(true);
  const [pwShowCurrent, setPwShowCurrent] = useState(false);
  const [pwShowNext, setPwShowNext] = useState(false);
  const [pwError, setPwError] = useState('');
  const [pwBusy, setPwBusy] = useState(false);

  const sessionAvatarUrlsRef = useRef<Set<string>>(new Set());
  const discardImageRef = useRef(discardUploadedImage);
  discardImageRef.current = discardUploadedImage;

  useEffect(() => {
    setBillingCycle(state.settings.bill || 'month');
  }, [state.settings.bill]);

  useEffect(() => {
    return () => {
      sessionAvatarUrlsRef.current.forEach((url) => {
        discardImageRef.current(url);
      });
      sessionAvatarUrlsRef.current.clear();
    };
  }, []);

  // Draft preferences for tabs with sticky Save Bar (general, account)
  const [draft, setDraft] = useState({
    cur: state.cur,
    theme: state.theme,
    lang: state.lang,
    country: state.country,
    name: state.prof.name || '',
    user: state.prof.user || '',
    email: state.prof.email || '',
    av: state.prof.av || '',
    tz: state.settings.tz,
    df: state.settings.df,
  });

  useEffect(() => {
    setDraft({
      cur: state.cur,
      theme: state.theme,
      lang: state.lang,
      country: state.country,
      name: state.prof.name || '',
      user: state.prof.user || '',
      email: state.prof.email || '',
      av: state.prof.av || '',
      tz: state.settings.tz,
      df: state.settings.df,
    });
  }, [state.cur, state.theme, state.lang, state.country, state.prof, state.settings.tz, state.settings.df]);

  const isDirty =
    draft.cur !== state.cur ||
    draft.theme !== state.theme ||
    draft.lang !== state.lang ||
    draft.country !== state.country ||
    draft.name !== (state.prof.name || '') ||
    draft.user !== (state.prof.user || '') ||
    draft.email !== (state.prof.email || '') ||
    draft.av !== (state.prof.av || '') ||
    draft.tz !== state.settings.tz ||
    draft.df !== state.settings.df;

  const avFileRef = useRef<HTMLInputElement>(null);
  const jsonFileRef = useRef<HTMLInputElement>(null);

  const tabs: {
    id: SettingsTabId;
    title: [string, string];
    desc: [string, string];
    icon: React.ReactNode;
    hasSaveBar: boolean;
  }[] = [
    {
      id: 'general',
      title: ['Umum', 'General'],
      desc: ['Bahasa, tema, mata uang, zona waktu.', 'Language, theme, currency, timezone.'],
      icon: <SettingsIcon size={18} />,
      hasSaveBar: true,
    },
    {
      id: 'account',
      title: ['Akun', 'Account'],
      desc: ['Detail profil dan paketmu.', 'Your profile and plan details.'],
      icon: <User size={18} />,
      hasSaveBar: true,
    },
    {
      id: 'notif',
      title: ['Notifikasi', 'Notifications'],
      desc: ['Pilih peringatan yang ingin kamu terima.', 'Choose which alerts you get.'],
      icon: <Bell size={18} />,
      hasSaveBar: false,
    },
    {
      id: 'trading',
      title: ['Trading', 'Trading'],
      desc: ['Default untuk trade baru dan tampilan awal.', 'Defaults for new trades and start view.'],
      icon: <BarChart3 size={18} />,
      hasSaveBar: false,
    },
    {
      id: 'data',
      title: ['Data', 'Data'],
      desc: ['Ekspor, impor, dan reset data.', 'Export, import, and reset your data.'],
      icon: <Database size={18} />,
      hasSaveBar: false,
    },
    {
      id: 'plan',
      title: ['Paket', 'Plans'],
      desc: ['Bandingkan paket dan upgrade kapan saja.', 'Compare plans and upgrade anytime.'],
      icon: <CreditCard size={18} />,
      hasSaveBar: false,
    },
  ];

  const currentTab = tabs.find((t) => t.id === tab) || tabs[0];
  const periodEndLabel = state.settings.currentPeriodEnd
    ? formatDateTimeInTz(state.settings.currentPeriodEnd, state.settings.tz, state.lang, false)
    : null;
  const planName =
    ({ free: 'Free', plus: 'Plus', pro: 'Pro' }[state.settings.plan] || 'Free') +
    (isLifetimeActive
      ? ' · Lifetime'
      : state.settings.plan !== 'free' && periodEndLabel
        ? ` · ${L('s/d', 'until')} ${periodEndLabel}`
        : '');

  const handleSavePrefs = async () => {
    const cleanName = draft.name.trim();
    const cleanUser = draft.user.trim().toLowerCase();
    if (!cleanName) {
      toast(L('Nama lengkap tidak boleh kosong', 'Full name cannot be empty'), 'err');
      return;
    }
    if (cleanUser.length < 3 || !/^[a-z0-9_]+$/.test(cleanUser)) {
      toast(
        L(
          'Username minimal 3 karakter dan hanya boleh huruf, angka, atau underscore (_)',
          'Username must be at least 3 characters (letters, numbers, or underscore only)'
        ),
        'err'
      );
      return;
    }

    setIsSavingPrefs(true);
    const ok = await updatePreferences({
      cur: draft.cur,
      theme: draft.theme,
      lang: draft.lang,
      country: draft.country,
      prof: {
        name: cleanName,
        user: cleanUser,
        email: draft.email.trim(),
        av: draft.av,
      },
      tz: draft.tz,
      df: draft.df,
    });
    setIsSavingPrefs(false);
    if (!ok) return;

    sessionAvatarUrlsRef.current.delete(draft.av);
    sessionAvatarUrlsRef.current.forEach((unusedUrl) => {
      discardUploadedImage(unusedUrl);
    });
    sessionAvatarUrlsRef.current.clear();
    toast(L('Pengaturan disimpan', 'Settings saved'));
  };

  const openPasswordModal = () => {
    setPwCurrent('');
    setPwNext('');
    setPwConfirm('');
    setPwSignOutOthers(true);
    setPwShowCurrent(false);
    setPwShowNext(false);
    setPwError('');
    setPwModalOpen(true);
  };

  const handleSubmitPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setPwError('');

    if (user?.hasPassword && !pwCurrent) {
      setPwError(L('Masukkan password saat ini.', 'Enter your current password.'));
      return;
    }
    if (pwNext.length < 8) {
      setPwError(L('Password baru minimal 8 karakter.', 'New password must be at least 8 characters.'));
      return;
    }
    if (pwNext !== pwConfirm) {
      setPwError(L('Konfirmasi password baru tidak cocok.', 'New password confirmation does not match.'));
      return;
    }

    setPwBusy(true);
    const res = await changeAccountPassword({
      currentPassword: user?.hasPassword ? pwCurrent : '',
      newPassword: pwNext,
      signOutOtherSessions: pwSignOutOthers,
    });
    setPwBusy(false);

    if (!res.ok) {
      setPwError(res.error || L('Gagal memperbarui password.', 'Failed to update password.'));
      return;
    }

    setPwModalOpen(false);
    toast(
      user?.hasPassword
        ? L('Password akun berhasil diperbarui', 'Account password updated')
        : L('Password berhasil disetel. Kini Anda bisa masuk lewat email maupun Google.', 'Password set. You can now sign in with email or Google.')
    );
  };

  const exportJson = (all: boolean) => {
    const payload = all
      ? {
          acc: state.ACC,
          notes: state.notes,
          news: state.news,
          rules: state.rules,
          psy: state.psy,
        }
      : { name: state.acc, data: state.ACC[state.acc] };
    const blob = new Blob([JSON.stringify(payload)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = all ? 'rtj-all.json' : `rtj-${state.acc.replace(/\W+/g, '_')}.json`;
    a.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    toast(L('File diexport', 'File exported'));
  };

  const handleAvatarUpload = (file: File | undefined) => {
    if (!file || !file.type.startsWith('image/')) {
      return toast(L('File harus berupa gambar', 'File must be an image'), 'err');
    }
    void uploadImage(file, { maxDim: 256, quality: 0.82 })
      .then((url) => {
        sessionAvatarUrlsRef.current.add(url);
        setDraft((p) => {
          if (p.av && p.av !== url && sessionAvatarUrlsRef.current.has(p.av)) {
            sessionAvatarUrlsRef.current.delete(p.av);
            discardUploadedImage(p.av);
          }
          return { ...p, av: url };
        });
      })
      .catch((err) =>
        toast(err instanceof Error ? err.message : L('Upload gagal', 'Upload failed'), 'err')
      );
  };

  const renderRow = (title: string, desc: string, control: React.ReactNode) => (
    <div className="str">
      <div className="stx">
        <b>{title}</b>
        {desc && <div className="sm">{desc}</div>}
      </div>
      <div className="stctl">{control}</div>
    </div>
  );

  const initials = (draft.name || draft.user || 'T').trim().charAt(0).toUpperCase();

  return (
    <div className="stw">
      <nav className="stn card">
        {tabs.map((t) => (
          <button
            key={t.id}
            type="button"
            className={tab === t.id ? 'on' : ''}
            onClick={() => setTab(t.id)}
          >
            {t.icon}
            <span>{L(t.title[0], t.title[1])}</span>
          </button>
        ))}
      </nav>

      <div>
        <div className="row sp" style={{ marginBottom: 14, flexWrap: 'wrap', gap: 10 }}>
          <div>
            <h2 className="sth">{L(currentTab.title[0], currentTab.title[1])}</h2>
            <p className="sm" style={{ margin: 0 }}>
              {L(currentTab.desc[0], currentTab.desc[1])}
            </p>
          </div>
          {tab === 'plan' && (
            <div className="seg">
              {(
                [
                  ['month', L('Bulanan', 'Monthly')],
                  ['year', L('Tahunan', 'Yearly')],
                  ['life', 'Lifetime'],
                ] as const
              ).map(([b, lbl]) => (
                <button
                  key={b}
                  type="button"
                  className={billingCycle === b ? 'on' : ''}
                  onClick={() => setBillingCycle(b as BillingCycle)}
                >
                  {lbl}
                </button>
              ))}
            </div>
          )}
        </div>

        {tab === 'general' && (
          <div className="card stgrp">
            {renderRow(
              L('Bahasa', 'Language'),
              L('Bahasa untuk menu dan kontrol', 'Language for menus and controls'),
              <div className="seg">
                {(
                  [
                    ['id', 'Indonesia', 'ID'],
                    ['en', 'English', 'GB'],
                  ] as const
                ).map(([code, lbl, flg]) => (
                  <button
                    key={code}
                    type="button"
                    className={draft.lang === code ? 'on' : ''}
                    onClick={() => setDraft((p) => ({ ...p, lang: code }))}
                  >
                    <FlagImg code={flg} />
                    {lbl}
                  </button>
                ))}
              </div>
            )}
            {renderRow(
              L('Tema', 'Theme'),
              L('Terang atau gelap', 'Light or dark'),
              <div className="seg">
                {(
                  [
                    ['light', L('Terang', 'Light')],
                    ['dark', L('Gelap', 'Dark')],
                  ] as const
                ).map(([code, lbl]) => (
                  <button
                    key={code}
                    type="button"
                    className={draft.theme === code ? 'on' : ''}
                    onClick={() => setDraft((p) => ({ ...p, theme: code }))}
                  >
                    {lbl}
                  </button>
                ))}
              </div>
            )}
            {renderRow(
              L('Mata Uang', 'Currency'),
              L('Simbol untuk semua nominal', 'Symbol used for all amounts'),
              <GlassSelect
                value={draft.cur}
                options={Object.keys(CURRENCY_SYMBOL)}
                onChange={(val) => setDraft((p) => ({ ...p, cur: val as CurrencyCode }))}
              />
            )}
            {renderRow(
              L('Negara', 'Country'),
              '',
              <CountryPicker
                value={draft.country}
                lang={draft.lang}
                onChange={(country) => setDraft((p) => ({ ...p, country }))}
              />
            )}
            {renderRow(
              L('Zona Waktu', 'Timezone'),
              '',
              <GlassSelect
                searchable
                searchPlaceholder={L('Cari zona waktu…', 'Search timezone…')}
                value={draft.tz}
                options={TIMEZONES.map(([v, l]) => ({ value: v, label: l }))}
                onChange={(val) => setDraft((p) => ({ ...p, tz: val }))}
              />
            )}
            {renderRow(
              L('Format Tanggal', 'Date Format'),
              '',
              <GlassSelect
                value={draft.df}
                options={DATE_FORMATS}
                onChange={(val) => setDraft((p) => ({ ...p, df: val }))}
              />
            )}
          </div>
        )}

        {tab === 'account' && (
          <div className="card stgrp">
            {renderRow(
              L('Foto Profil', 'Profile Picture'),
              L('Dipakai di profil kamu', 'Shown on your profile'),
              <div className="row" style={{ flexWrap: 'nowrap' }}>
                <span className="sta">
                  <UserAvatar src={draft.av} name={draft.name || draft.user || initials} />
                </span>
                <button
                  type="button"
                  className="btn sec"
                  onClick={() => avFileRef.current?.click()}
                >
                  {L('Ganti', 'Change')}
                </button>
                {draft.av && (
                  <button
                    type="button"
                    className="ib"
                    onClick={() => {
                      if (sessionAvatarUrlsRef.current.has(draft.av)) {
                        sessionAvatarUrlsRef.current.delete(draft.av);
                        discardUploadedImage(draft.av);
                      }
                      setDraft((p) => ({ ...p, av: '' }));
                    }}
                  >
                    ✕
                  </button>
                )}
                <input
                  ref={avFileRef}
                  type="file"
                  accept="image/*"
                  hidden
                  onChange={(e) => {
                    handleAvatarUpload(e.target.files?.[0]);
                    e.target.value = '';
                  }}
                />
              </div>
            )}
            {renderRow(
              L('Nama Lengkap', 'Full Name'),
              L('Nama yang tampil di akunmu', 'The name shown on your account'),
              <input
                className="sti"
                value={draft.name}
                placeholder={L('Nama lengkap', 'Full name')}
                onChange={(e) => setDraft((p) => ({ ...p, name: e.target.value }))}
              />
            )}
            {renderRow(
              'Username',
              L('Handle unik, tampil di sertifikat', 'Your unique handle, shown on certificates'),
              <input
                className="sti"
                value={draft.user}
                placeholder="Username"
                onChange={(e) => setDraft((p) => ({ ...p, user: e.target.value }))}
              />
            )}
            {renderRow(
              'Email',
              L('Terhubung ke autentikasi akun Convex', 'Linked to your Convex authentication identity'),
              <input
                className="sti"
                type="email"
                value={draft.email}
                readOnly
                disabled
                style={{ opacity: 0.72 }}
                placeholder="nama@email.com"
              />
            )}
            {renderRow(
              L('Keamanan Password', 'Password Security'),
              user?.hasPassword
                ? L('Perbarui password login email Anda.', 'Update your email login password.')
                : L(
                    'Akun terdaftar via Google. Setel password agar bisa masuk dengan email.',
                    'Signed up via Google. Set a password to enable email sign-in.'
                  ),
              <button type="button" className="btn sec" onClick={openPasswordModal}>
                <KeyRound size={14} />{' '}
                {user?.hasPassword
                  ? L('Ubah Password', 'Change Password')
                  : L('Setel Password', 'Set Password')}
              </button>
            )}
            {renderRow(
              L('Paket', 'Plan'),
              L('Paket untuk akunmu saat ini', 'Your current plan'),
              <div className="row">
                <b>{planName}</b>
                <button type="button" className="btn sec" onClick={() => setTab('plan')}>
                  {L('Lihat paket', 'View plans')}
                </button>
              </div>
            )}
            {renderRow(
              L('Akun Trading', 'Trading Accounts'),
              L('Kelola akun dan tautan broker', 'Manage accounts and broker links'),
              <button
                type="button"
                className="btn sec"
                onClick={() => navigate('/app/account')}
              >
                {L('Buka menu Account', 'Open Account menu')}
              </button>
            )}
          </div>
        )}

        {tab === 'notif' && (
          <div className="card stgrp">
            {renderRow(
              L('Peringatan drawdown', 'Drawdown alerts'),
              L(
                'Banner dan notifikasi saat drawdown terpakai 50%, 80%, atau breach.',
                'Banner and notification when drawdown is 50%, 80% used, or breached.'
              ),
              <button
                type="button"
                className={`tgl ${state.settings.nt.dd ? 'on' : ''}`}
                onClick={() =>
                  updateSettings({
                    nt: { ...state.settings.nt, dd: state.settings.nt.dd ? 0 : 1 },
                  })
                }
              />
            )}
            {renderRow(
              L('Peringatan target profit', 'Profit target alerts'),
              L(
                'Banner dan notifikasi saat target 50%, 90%, atau tercapai.',
                'Banner and notification at 50%, 90% or when target is reached.'
              ),
              <button
                type="button"
                className={`tgl ${state.settings.nt.tg ? 'on' : ''}`}
                onClick={() =>
                  updateSettings({
                    nt: { ...state.settings.nt, tg: state.settings.nt.tg ? 0 : 1 },
                  })
                }
              />
            )}
            {renderRow(
              L('Konfeti', 'Confetti'),
              L(
                'Animasi perayaan saat trade profit atau target tercapai.',
                'Celebration animation on winning trades or reaching target.'
              ),
              <button
                type="button"
                className={`tgl ${state.settings.nt.cf ? 'on' : ''}`}
                onClick={() =>
                  updateSettings({
                    nt: { ...state.settings.nt, cf: state.settings.nt.cf ? 0 : 1 },
                  })
                }
              />
            )}
          </div>
        )}

        {tab === 'trading' && (
          <div className="card stgrp">
            {renderRow(
              L('Halaman awal', 'Start page'),
              L('Halaman yang dibuka saat aplikasi dimulai', 'The page opened when app starts'),
              <GlassSelect
                value={state.settings.start}
                options={[
                  { value: 'dashboard', label: 'Dashboard' },
                  { value: 'account', label: 'Account' },
                  { value: 'analytics', label: 'Analytics' },
                  { value: 'journal', label: 'Journal' },
                  { value: 'strategies', label: 'Strategies' },
                  { value: 'notes', label: 'Notes' },
                  { value: 'calendar', label: 'P&L Calendar' },
                ]}
                onChange={(val) => updateSettings({ start: val })}
              />
            )}
            {renderRow(
              L('Arah default', 'Default direction'),
              L('Terisi otomatis di Add Trade', 'Pre-filled in Add Trade'),
              <div className="seg">
                {(['Buy', 'Sell'] as const).map((d) => (
                  <button
                    key={d}
                    type="button"
                    className={state.settings.dir === d ? 'on' : ''}
                    onClick={() => updateSettings({ dir: d })}
                  >
                    {d}
                  </button>
                ))}
              </div>
            )}
            {renderRow(
              L('Sesi default', 'Default session'),
              '',
              <div className="seg">
                {['Asia', 'London', 'New York'].map((s) => (
                  <button
                    key={s}
                    type="button"
                    className={state.settings.sess === s ? 'on' : ''}
                    onClick={() => updateSettings({ sess: s })}
                  >
                    {s}
                  </button>
                ))}
              </div>
            )}
            {renderRow(
              L('Emosi default', 'Default emotion'),
              '',
              <GlassSelect
                value={state.settings.emo}
                options={[
                  'Disciplined',
                  'Calm',
                  'Confident',
                  'Greedy',
                  'Fearful',
                  'Revenge Trading',
                  'Gambling',
                  'Other',
                ]}
                onChange={(val) => updateSettings({ emo: val })}
              />
            )}
            {renderRow(
              L('Sembunyikan P&L di Journal', 'Hide P&L in Journal'),
              L('Nominal diburamkan saat Journal dibuka (privasi).', 'Amounts are blurred when Journal opens.'),
              <button
                type="button"
                className={`tgl ${state.settings.hide ? 'on' : ''}`}
                onClick={() => updateSettings({ hide: state.settings.hide ? 0 : 1 })}
              />
            )}
          </div>
        )}

        {tab === 'data' && (
          <div className="card stgrp">
            {renderRow(
              L('Ekspor akun ini', 'Export this account'),
              state.acc,
              <button type="button" className="btn sec" onClick={() => exportJson(false)}>
                JSON
              </button>
            )}
            {renderRow(
              L('Ekspor semua', 'Export everything'),
              L('Semua akun, catatan, dan rules strategi', 'All accounts, notes and strategy rules'),
              <button type="button" className="btn sec" onClick={() => exportJson(true)}>
                JSON
              </button>
            )}
            {renderRow(
              L('Impor data', 'Import data'),
              L('Dari file JSON hasil ekspor (kompatibel rtj_v3)', 'From exported JSON file (rtj_v3 compatible)'),
              <>
                <button
                  type="button"
                  className="btn sec"
                  onClick={() => jsonFileRef.current?.click()}
                >
                  {L('Impor JSON', 'Import JSON')}
                </button>
                <input
                  ref={jsonFileRef}
                  type="file"
                  accept=".json,application/json"
                  hidden
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (!f) return;
                    const r = new FileReader();
                    r.onload = () => {
                      try {
                        const j = JSON.parse(String(r.result));
                        if (importJsonBundle(j)) {
                          toast(L('Import berhasil', 'Import successful'));
                        } else {
                          toast(L('Format tidak dikenali', 'Unrecognized format'), 'err');
                        }
                      } catch {
                        toast(L('File JSON tidak valid', 'Invalid JSON file'), 'err');
                      }
                    };
                    r.readAsText(f);
                    e.target.value = '';
                  }}
                />
              </>
            )}
            {renderRow(
              L('Cache & Penyimpanan Cloud', 'Cache & Cloud Storage'),
              L(
                'Akun, trade, catatan, dan gambar sudah tersinkron real-time ke Convex Cloud. Bar ini memantau sisa cache browser lokal.',
                'Accounts, trades, notes, and images are synced in real time to Convex Cloud. This meter tracks remaining local browser cache.'
              ),
              (() => {
                const u = getStorageUsageInfo();
                return (
                  <div className="stg-usage">
                    <div className="row sp" style={{ fontSize: 13 }}>
                      <b className={u.warn ? 'rd' : ''}>
                        {u.usedKB} KB / {u.limitKB.toLocaleString('en-US')} KB
                      </b>
                      <span className="sm">{u.pct}%</span>
                    </div>
                    <div className="stg-bar">
                      <i
                        style={{
                          width: `${Math.max(2, u.pct)}%`,
                          background: u.pct >= 85 ? 'var(--rd)' : u.warn ? 'var(--yl)' : 'var(--gn)',
                        }}
                      />
                    </div>
                    {u.warn && (
                      <div className="rd sm" style={{ fontSize: 11.5, marginTop: 4 }}>
                        {L(
                          'Cache browser lokal hampir penuh — bersihkan cache atau ekspor backup JSON.',
                          'Local browser cache is nearly full — clear cache or export a JSON backup.'
                        )}
                      </div>
                    )}
                  </div>
                );
              })()
            )}
            {renderRow(
              L('Atur ulang pengaturan', 'Reset settings'),
              L('Mengembalikan default, data trade aman.', 'Restores defaults, trade data stays safe.'),
              <button
                type="button"
                className="btn sec"
                onClick={() => {
                  resetSettings();
                  toast(L('Pengaturan direset', 'Settings reset'));
                }}
              >
                {L('Atur ulang', 'Reset')}
              </button>
            )}
            {renderRow(
              `Reset ${state.acc}`,
              L('Hanya menghapus trade akun ini.', 'Only deletes trades of this account.'),
              <button
                type="button"
                className="btn dg"
                onClick={() => setConfirmAction('resetAcc')}
              >
                Reset
              </button>
            )}
            {renderRow(
              L('Hapus semua data', 'Delete all data'),
              L(
                'Semua akun, trade, catatan, dan rules dihapus permanen.',
                'All accounts, trades, notes and rules are deleted permanently.'
              ),
              <button
                type="button"
                className="btn dg"
                onClick={() => setConfirmAction('wipeAll')}
              >
                {L('Hapus semua', 'Delete all')}
              </button>
            )}
            {renderRow(
              L('Hapus Akun Permanen', 'Delete Account Permanently'),
              user?.role === 'SUPER_ADMIN'
                ? L(
                    'Akun Super Admin dilindungi dan tidak dapat dihapus secara mandiri.',
                    'Super Admin accounts are protected and cannot be self-deleted.'
                  )
                : L(
                    'Menghapus akun login, seluruh trade, catatan, foto, dan koneksi broker secara permanen.',
                    'Permanently deletes your login account, all trades, notes, images, and broker connections.'
                  ),
              <button
                type="button"
                className="btn dg"
                disabled={user?.role === 'SUPER_ADMIN'}
                onClick={() => {
                  setDeleteConfirmText('');
                  setConfirmAction('deleteAccount');
                }}
              >
                {L('Hapus Akun', 'Delete Account')}
              </button>
            )}
          </div>
        )}

        {tab === 'plan' && (
          <div>
            {activePendingPayment && (
              <div className="alr row sp" style={{ gap: 10, marginBottom: 14 }}>
                <span style={{ fontSize: 13 }}>
                  {L(
                    `Ada tagihan tertunda (${activePendingPayment.invoiceNumber}) sebesar Rp${activePendingPayment.amount.toLocaleString('id-ID')}.`,
                    `You have a pending payment (${activePendingPayment.invoiceNumber}) of Rp${activePendingPayment.amount.toLocaleString('id-ID')}.`
                  )}
                </span>
                <button
                  type="button"
                  className="btn y"
                  style={{ padding: '6px 12px', fontSize: 12 }}
                  onClick={() => openCheckout(activePendingPayment.planId, activePendingPayment.bill)}
                >
                  {L('Lanjutkan Bayar', 'Resume Payment')}
                </button>
              </div>
            )}
            {state.settings.isTrialActive && (state.settings.trialEndsAt ?? 0) > 0 && (() => {
              const endsAt = state.settings.trialEndsAt ?? 0;
              const daysLeft = Math.max(1, Math.ceil((endsAt - Date.now()) / 86_400_000));
              return (
                <div className="alr gn row sp" style={{ gap: 10, flexWrap: 'wrap', marginBottom: 14 }}>
                  <div className="row" style={{ gap: 8 }}>
                    <CheckCircle2 size={15} />
                    <span>
                      {L(
                        `Pro Trial 14 Hari aktif hingga ${new Date(endsAt).toLocaleDateString('id-ID', { day: '2-digit', month: 'short', year: 'numeric' })} (${daysLeft} hari tersisa). Upgrade ke Pro sekarang dan sisa hari trial otomatis ditambahkan.`,
                        `14-Day Pro Trial active until ${new Date(endsAt).toLocaleDateString('en-US', { day: '2-digit', month: 'short', year: 'numeric' })} (${daysLeft} day(s) left). Upgrade to Pro early and remaining trial days stack automatically.`
                      )}
                    </span>
                  </div>
                </div>
              );
            })()}
            {isLifetimeActive && (
              <div className="alr gn row" style={{ gap: 8, marginBottom: 14 }}>
                <CheckCircle2 size={15} />
                <span>
                  {L(
                    'Paket Pro Lifetime aktif permanen di akun Anda.',
                    'Pro Lifetime plan is permanently active on your account.'
                  )}
                </span>
              </div>
            )}
            <div className="stp">
              {UNIFIED_PLANS.map((p) => {
                const bl =
                  p.id === 'plus' && billingCycle === 'life'
                    ? 'year'
                    : billingCycle;
                const price = p.id === 'free' ? 0 : p.prices[bl] ?? p.prices.month;
                const isTrialProCard = Boolean(state.settings.isTrialActive) && p.id === 'pro';
                const curPlan = state.settings.plan === p.id && !state.settings.isTrialActive;
                const unit =
                  p.id === 'free'
                    ? L('/ selamanya', '/ forever')
                    : bl === 'month'
                      ? L('/ bulan', '/ month')
                      : bl === 'year'
                        ? L('/ tahun', '/ year')
                        : L('sekali bayar', 'one-time');
                const note = p.notes?.[bl];
                return (
                  <div
                    key={p.id}
                    className={`card stpc ${curPlan || isTrialProCard ? 'cur' : ''} ${p.id === 'plus' ? 'hl' : ''}`}
                  >
                    <div className="row sp">
                      <b>{p.name}</b>
                      {isTrialProCard ? (
                        <span className="pill w">{L('Trial Aktif', 'Trial Active')}</span>
                      ) : curPlan ? (
                        <span className="pill w">{L('Aktif', 'Active')}</span>
                      ) : null}
                    </div>
                    <h3 className="stph">{L(p.headline[0], p.headline[1])}</h3>
                    <p className="sm" style={{ margin: '0 0 14px' }}>
                      {L(p.subline[0], p.subline[1])}
                    </p>
                    <button
                      type="button"
                      className={`btn ${curPlan || p.id === 'free' || isLifetimeActive ? 'sec' : 'y'}`}
                      disabled={curPlan || p.id === 'free' || isLifetimeActive}
                      onClick={() => {
                        if (p.id !== 'free' && !isLifetimeActive) {
                          openCheckout(p.id as PlanId, bl);
                        }
                      }}
                    >
                      {isLifetimeActive && p.id === 'pro'
                        ? L('Lifetime aktif', 'Lifetime active')
                        : curPlan
                          ? L('Paket aktif', 'Current plan')
                          : p.id === 'free'
                            ? L('Paket dasar', 'Base plan')
                            : `${L('Upgrade ke ', 'Upgrade to ')}${p.name}`}
                    </button>
                    <div className="stpp">
                      <small>Rp</small>
                      <b>{price.toLocaleString('id-ID')}</b>
                      <span className="sm"> {unit}</span>
                    </div>
                    {note && (
                      <div className="gn sm" style={{ fontWeight: 600 }}>
                        {L(note[0], note[1])}
                      </div>
                    )}
                    {p.preLabel ? (
                      <div className="lab" style={{ margin: '14px 0 4px' }}>
                        {L(p.preLabel[0], p.preLabel[1])}
                      </div>
                    ) : (
                      <div style={{ height: 14 }} />
                    )}
                    <ul className="stf">
                      {p.features.map((f, i) => (
                        <li key={i}>{L(f[0], f[1])}</li>
                      ))}
                    </ul>
                    <p className="sm" style={{ margin: 'auto 0 0', fontSize: 12, paddingTop: 14 }}>
                      {L(p.footnote[0], p.footnote[1])}
                    </p>
                  </div>
                );
              })}
            </div>

            <div className="card" style={{ marginTop: 18 }}>
              <div className="row sp" style={{ marginBottom: 12 }}>
                <div>
                  <b style={{ fontSize: 16 }}>
                    {L('Riwayat Pembayaran & Invoice', 'Billing History & Invoices')}
                  </b>
                  <div className="sm">
                    {L(
                      'Catatan transaksi upgrade paket Anda',
                      'Record of your plan upgrade transactions'
                    )}
                  </div>
                </div>
                <span className="sm">
                  {billingRows.length} {L('transaksi', 'transactions')}
                </span>
              </div>
              {billingRows.length === 0 ? (
                <div className="sm" style={{ padding: '14px 0' }}>
                  {L(
                    'Belum ada riwayat pembayaran. Klik "Upgrade ke Plus/Pro" di atas untuk berlangganan via Midtrans.',
                    'No payment history yet. Click "Upgrade to Plus/Pro" above to subscribe via Midtrans.'
                  )}
                </div>
              ) : (
                <div className="sc">
                  <table className="inv-table">
                    <thead>
                      <tr>
                        <th>Invoice</th>
                        <th>{L('Paket', 'Plan')}</th>
                        <th>{L('Metode', 'Method')}</th>
                        <th>{L('Nominal', 'Amount')}</th>
                        <th>{L('Tanggal', 'Date')}</th>
                        <th>Status</th>
                        <th style={{ textAlign: 'right' }}>{L('Aksi', 'Action')}</th>
                      </tr>
                    </thead>
                    <tbody>
                      {billingRows.map((row) => {
                        const isPendingResumable =
                          row.status === 'pending' &&
                          (!row.expiresAt || row.expiresAt > Date.now());
                        return (
                          <tr key={row.id}>
                            <td><b>{row.invoiceNumber}</b></td>
                            <td>
                              {row.planName} ({row.bill})
                              {row.promoCode && (
                                <span className="pill w" style={{ marginLeft: 6 }}>
                                  {row.promoCode}
                                </span>
                              )}
                            </td>
                            <td>{row.method.toUpperCase()}</td>
                            <td><b>Rp{row.amount.toLocaleString('id-ID')}</b></td>
                            <td>{formatDateTimeInTz(row.dateMs, state.settings.tz, state.lang, false)}</td>
                            <td>
                              <span
                                className={`pill ${
                                  row.status === 'paid'
                                    ? 'w'
                                    : row.status === 'pending'
                                      ? ''
                                      : 'l'
                                }`}
                              >
                                {row.status === 'paid'
                                  ? L('LUNAS', 'PAID')
                                  : row.status === 'pending'
                                    ? L('MENUNGGU', 'PENDING')
                                    : row.status === 'expired'
                                      ? L('KADALUARSA', 'EXPIRED')
                                      : L('GAGAL', 'FAILED')}
                              </span>
                            </td>
                            <td style={{ textAlign: 'right' }}>
                              {row.status === 'paid' ? (
                                <button
                                  type="button"
                                  className="btn sec"
                                  style={{ padding: '5px 10px', fontSize: 12 }}
                                  onClick={() => setReceiptRow(row)}
                                >
                                  <Printer size={13} /> {L('Kwitansi', 'Receipt')}
                                </button>
                              ) : isPendingResumable ? (
                                <button
                                  type="button"
                                  className="btn y"
                                  style={{ padding: '5px 10px', fontSize: 12 }}
                                  onClick={() => openCheckout(row.planId, row.bill)}
                                >
                                  {L('Lanjutkan', 'Resume')}
                                </button>
                              ) : (
                                <span className="sm">—</span>
                              )}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>
        )}

        {currentTab.hasSaveBar && (
          <div className="svb card">
            <span className="sm">
              {isDirty
                ? L('● Ada perubahan yang belum disimpan', '● You have unsaved changes')
                : L('✓ Semua perubahan tersimpan', '✓ All changes saved')}
            </span>
            <span className="row">
              <button
                type="button"
                className="btn sec"
                disabled={!isDirty}
                onClick={() => {
                  sessionAvatarUrlsRef.current.forEach((url) => {
                    discardUploadedImage(url);
                  });
                  sessionAvatarUrlsRef.current.clear();
                  setDraft({
                    cur: state.cur,
                    theme: state.theme,
                    lang: state.lang,
                    country: state.country,
                    name: state.prof.name || '',
                    user: state.prof.user || '',
                    email: state.prof.email || '',
                    av: state.prof.av || '',
                    tz: state.settings.tz,
                    df: state.settings.df,
                  });
                }}
              >
                {L('Batalkan', 'Discard')}
              </button>
              <button
                type="button"
                className="btn y"
                disabled={isSavingPrefs}
                onClick={() => void handleSavePrefs()}
              >
                {isSavingPrefs
                  ? L('Menyimpan...', 'Saving...')
                  : L('Simpan Pengaturan', 'Save Settings')}
              </button>
            </span>
          </div>
        )}
      </div>

      <Modal open={confirmAction !== null} onClose={() => setConfirmAction(null)}>
        {confirmAction === 'resetAcc' ? (
          <div>
            <b style={{ fontSize: 17 }}>Reset data {state.acc}?</b>
            <p className="sm">
              {L(
                'Hanya trade akun ini yang dihapus. Akun lain aman.',
                "Only this account's trades are deleted. Other accounts are safe."
              )}
            </p>
            <div className="row">
              <button
                type="button"
                className="btn dg"
                onClick={() => {
                  resetAccountTrades(state.acc);
                  setConfirmAction(null);
                  toast(L('Data akun direset', 'Account data reset'));
                }}
              >
                {L('Ya, reset', 'Yes, reset')}
              </button>
              <button type="button" className="btn sec" onClick={() => setConfirmAction(null)}>
                {L('Batal', 'Cancel')}
              </button>
            </div>
          </div>
        ) : confirmAction === 'wipeAll' ? (
          <div>
            <div className="row" style={{ gap: 8 }}>
              <AlertTriangle size={18} className="rd" />
              <b style={{ fontSize: 17 }}>{L('Hapus SEMUA data?', 'Delete ALL data?')}</b>
            </div>
            <p className="sm" style={{ margin: '10px 0 16px' }}>
              {L(
                'Semua akun, trade, catatan, dan rules strategi dihapus permanen dan tidak bisa dikembalikan.',
                'All accounts, trades, notes and strategy rules are deleted permanently.'
              )}
            </p>
            <div className="row">
              <button
                type="button"
                className="btn sec"
                onClick={() => setConfirmAction(null)}
              >
                {L('Batal', 'Cancel')}
              </button>
              <button
                type="button"
                className="btn dg"
                onClick={() => {
                  wipeAllData();
                  setConfirmAction(null);
                  toast(L('Semua data dihapus', 'All data deleted'));
                }}
              >
                {L('Ya, hapus semua', 'Yes, delete all')}
              </button>
            </div>
          </div>
        ) : confirmAction === 'deleteAccount' ? (
          <div>
            <div className="row" style={{ gap: 8 }}>
              <AlertTriangle size={18} className="rd" />
              <b style={{ fontSize: 17 }}>{L('Hapus Akun Permanen?', 'Delete Account Permanently?')}</b>
            </div>
            <p className="sm" style={{ margin: '10px 0 12px', lineHeight: 1.55 }}>
              {L(
                'Seluruh data pribadi, akun trading, trade, catatan, foto, dan koneksi broker akan dihapus permanen dan tidak bisa dikembalikan. Ketik HAPUS untuk melanjutkan:',
                'All personal data, trading accounts, trades, notes, images, and broker connections will be permanently deleted. Type HAPUS to confirm:'
              )}
            </p>
            <div className="f" style={{ marginBottom: 14 }}>
              <input
                value={deleteConfirmText}
                onChange={(e) => setDeleteConfirmText(e.target.value)}
                placeholder="HAPUS"
                disabled={deletingAccount}
              />
            </div>
            <div className="row" style={{ gap: 8 }}>
              <button
                type="button"
                className="btn sec"
                disabled={deletingAccount}
                onClick={() => setConfirmAction(null)}
              >
                {L('Batal', 'Cancel')}
              </button>
              <button
                type="button"
                className="btn dg"
                disabled={deletingAccount || deleteConfirmText.trim().toUpperCase() !== 'HAPUS'}
                onClick={async () => {
                  setDeletingAccount(true);
                  try {
                    await deleteAccountMutation({ confirmText: deleteConfirmText });
                    setConfirmAction(null);
                    navigate('/', { replace: true });
                    void logout();
                    toast(L('Akun Anda telah dihapus permanen.', 'Your account has been permanently deleted.'));
                  } catch (err) {
                    const msg =
                      err && typeof err === 'object' && 'data' in err
                        ? ((err as { data?: { message?: string } }).data?.message ||
                          L('Gagal menghapus akun.', 'Failed to delete account.'))
                        : err instanceof Error
                          ? err.message
                          : L('Gagal menghapus akun.', 'Failed to delete account.');
                    toast(msg, 'err');
                  } finally {
                    setDeletingAccount(false);
                  }
                }}
              >
                {deletingAccount
                  ? L('Menghapus...', 'Deleting...')
                  : L('Ya, Hapus Akun Permanen', 'Yes, Delete Permanently')}
              </button>
            </div>
          </div>
        ) : null}
      </Modal>

      <Modal open={pwModalOpen} onClose={() => !pwBusy && setPwModalOpen(false)}>
        <form onSubmit={(e) => void handleSubmitPassword(e)}>
          <div className="row sp" style={{ marginBottom: 12 }}>
            <div className="row" style={{ gap: 8 }}>
              <KeyRound size={17} />
              <b style={{ fontSize: 17 }}>
                {user?.hasPassword
                  ? L('Ubah Password Akun', 'Change Account Password')
                  : L('Setel Password Akun', 'Set Account Password')}
              </b>
            </div>
            <button
              type="button"
              className="ib"
              disabled={pwBusy}
              onClick={() => setPwModalOpen(false)}
              aria-label={L('Tutup', 'Close')}
            >
              <X size={15} />
            </button>
          </div>
          <p className="sm" style={{ margin: '0 0 14px' }}>
            {user?.hasPassword
              ? L(
                  'Masukkan password saat ini dan pilih password baru minimal 8 karakter.',
                  'Enter your current password and choose a new password of at least 8 characters.'
                )
              : L(
                  'Tambahkan password login email untuk akun Google ini agar Anda bisa masuk lewat kedua metode.',
                  'Add an email sign-in password to this Google account so you can log in with either method.'
                )}
          </p>

          {user?.hasPassword && (
            <div className="f">
              <label>{L('Password Saat Ini', 'Current Password')}</label>
              <div style={{ position: 'relative' }}>
                <input
                  type={pwShowCurrent ? 'text' : 'password'}
                  value={pwCurrent}
                  onChange={(e) => setPwCurrent(e.target.value)}
                  placeholder="••••••••"
                  autoComplete="current-password"
                  style={{ width: '100%', paddingRight: 38 }}
                />
                <button
                  type="button"
                  className="ib"
                  style={{ position: 'absolute', right: 6, top: '50%', transform: 'translateY(-50%)' }}
                  onClick={() => setPwShowCurrent((v) => !v)}
                  aria-label={L('Tampilkan password', 'Show password')}
                >
                  {pwShowCurrent ? <EyeOff size={15} /> : <Eye size={15} />}
                </button>
              </div>
            </div>
          )}

          <div className="f">
            <label>{L('Password Baru', 'New Password')}</label>
            <div style={{ position: 'relative' }}>
              <input
                type={pwShowNext ? 'text' : 'password'}
                value={pwNext}
                onChange={(e) => setPwNext(e.target.value)}
                placeholder={L('Minimal 8 karakter', 'Minimum 8 characters')}
                autoComplete="new-password"
                style={{ width: '100%', paddingRight: 38 }}
              />
              <button
                type="button"
                className="ib"
                style={{ position: 'absolute', right: 6, top: '50%', transform: 'translateY(-50%)' }}
                onClick={() => setPwShowNext((v) => !v)}
                aria-label={L('Tampilkan password', 'Show password')}
              >
                {pwShowNext ? <EyeOff size={15} /> : <Eye size={15} />}
              </button>
            </div>
          </div>

          <div className="f">
            <label>{L('Konfirmasi Password Baru', 'Confirm New Password')}</label>
            <input
              type={pwShowNext ? 'text' : 'password'}
              value={pwConfirm}
              onChange={(e) => setPwConfirm(e.target.value)}
              placeholder={L('Ulangi password baru', 'Repeat new password')}
              autoComplete="new-password"
            />
          </div>

          <label
            className="row"
            style={{ gap: 10, cursor: 'pointer', margin: '8px 0 14px', fontSize: 13 }}
          >
            <input
              type="checkbox"
              checked={pwSignOutOthers}
              onChange={(e) => setPwSignOutOthers(e.target.checked)}
              style={{ width: 16, height: 16, accentColor: 'var(--tx)' }}
            />
            <span>{L('Keluar dari sesi perangkat lain', 'Sign out of other sessions')}</span>
          </label>

          {pwError && (
            <div className="alr rd" style={{ marginBottom: 12, fontSize: 13 }}>
              {pwError}
            </div>
          )}

          <div className="row">
            <button type="submit" className="btn y" style={{ flex: 1 }} disabled={pwBusy}>
              {pwBusy
                ? L('Menyimpan...', 'Saving...')
                : user?.hasPassword
                  ? L('Perbarui Password', 'Update Password')
                  : L('Simpan Password', 'Save Password')}
            </button>
            <button
              type="button"
              className="btn sec"
              disabled={pwBusy}
              onClick={() => setPwModalOpen(false)}
            >
              {L('Batal', 'Cancel')}
            </button>
          </div>
        </form>
      </Modal>

      <Modal open={receiptRow !== null} onClose={() => setReceiptRow(null)}>
        {receiptRow && (
          <div>
            <div className="mh receipt-no-print">
              <div>
                <b style={{ fontSize: 17 }}>
                  {L('Pratinjau Kwitansi Resmi', 'Official Receipt Preview')}
                </b>
                <div className="sm">{receiptRow.invoiceNumber}</div>
              </div>
              <button
                type="button"
                className="ib"
                aria-label={L('Tutup', 'Close')}
                onClick={() => setReceiptRow(null)}
              >
                <X size={16} />
              </button>
            </div>

            <div className="receipt-print-sheet">
              <div className="receipt-head">
                <div>
                  <div className="receipt-brand">ROAD TO JOURNAL</div>
                  <div className="receipt-sub">
                    {L('KWITANSI PEMBAYARAN RESMI', 'OFFICIAL PAYMENT RECEIPT')}
                  </div>
                </div>
                <span className="receipt-paid-stamp">{L('LUNAS', 'PAID')}</span>
              </div>

              <div className="receipt-meta">
                <div>
                  <div className="receipt-k">{L('Nomor Invoice', 'Invoice Number')}</div>
                  <div className="receipt-v mono">{receiptRow.invoiceNumber}</div>
                </div>
                <div>
                  <div className="receipt-k">{L('Tanggal Pembayaran', 'Payment Date')}</div>
                  <div className="receipt-v">
                    {formatDateTimeInTz(receiptRow.dateMs, state.settings.tz, state.lang, true)}
                  </div>
                </div>
                <div>
                  <div className="receipt-k">{L('Pelanggan', 'Customer')}</div>
                  <div className="receipt-v">{receiptRow.customerName}</div>
                  {receiptRow.customerEmail && (
                    <div className="receipt-muted">{receiptRow.customerEmail}</div>
                  )}
                </div>
                <div>
                  <div className="receipt-k">{L('Metode Pembayaran', 'Payment Method')}</div>
                  <div className="receipt-v">{receiptRow.method.toUpperCase()}</div>
                </div>
              </div>

              <div className="receipt-items">
                <div className="receipt-item-row">
                  <span>
                    Road To Journal {receiptRow.planName} (
                    {receiptRow.bill === 'life'
                      ? 'Lifetime'
                      : receiptRow.bill === 'year'
                        ? L('Tahunan', 'Yearly')
                        : L('Bulanan', 'Monthly')}
                    )
                  </span>
                  <b>Rp{receiptRow.originalAmount.toLocaleString('id-ID')}</b>
                </div>
                {receiptRow.discountAmount > 0 && (
                  <div className="receipt-item-row receipt-disc">
                    <span>
                      {L('Diskon Promo', 'Promo Discount')}
                      {receiptRow.promoCode ? ` (${receiptRow.promoCode})` : ''}
                    </span>
                    <b>-Rp{receiptRow.discountAmount.toLocaleString('id-ID')}</b>
                  </div>
                )}
                <div className="receipt-total-row">
                  <span>{L('Total Dibayar', 'Total Paid')}</span>
                  <b>Rp{receiptRow.amount.toLocaleString('id-ID')}</b>
                </div>
              </div>

              <div className="receipt-foot">
                {L(
                  'Transaksi prabayar tanpa perpanjangan otomatis (non-auto-debit). Dokumen ini diterbitkan secara elektronik oleh Road To Journal dan sah tanpa tanda tangan basah. Bantuan: support.roadtojournal@gmail.com.',
                  'Prepaid transaction without auto-renewal (non-auto-debit). Electronically issued by Road To Journal and valid without signature. Support: support.roadtojournal@gmail.com.'
                )}
              </div>
            </div>

            <div className="row receipt-no-print" style={{ marginTop: 14, gap: 10 }}>
              <button
                type="button"
                className="btn y"
                style={{ flex: 1 }}
                onClick={handlePrintReceipt}
              >
                <Printer size={15} /> {L('Cetak / Simpan PDF', 'Print / Save PDF')}
              </button>
              <button
                type="button"
                className="btn sec"
                onClick={() => setReceiptRow(null)}
              >
                {L('Tutup', 'Close')}
              </button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
};
