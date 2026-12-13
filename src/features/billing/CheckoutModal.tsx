import React, { useEffect, useMemo, useState } from 'react';
import { useAction, useQuery } from 'convex/react';
import { ConvexError } from 'convex/values';
import QRCode from 'qrcode';
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  CreditCard,
  Download,
  ExternalLink,
  Loader2,
  QrCode,
  RefreshCw,
  Award,
  Smartphone,
  Tag,
  X,
} from 'lucide-react';
import { api } from '../../../convex/_generated/api';
import { UNIFIED_PLANS } from '@/core/calc/plans';
import { useAuthSession, type PaymentRecord } from '@/core/state/AuthSessionContext';
import type { BillingCycle } from '@/core/types/journal';
import { useTranslation } from '@/shared/i18n/useTranslation';
import { Modal } from '@/shared/ui/Modal';
import { useToast } from '@/shared/ui/ToastContext';

type PayMethod =
  | 'qris'
  | 'va_bca'
  | 'va_mandiri'
  | 'va_bni'
  | 'va_bri'
  | 'va_permata'
  | 'gopay';

const METHODS: {
  id: PayMethod;
  label: [string, string];
  sub: [string, string];
  featured?: boolean;
  icon: React.ReactNode;
}[] = [
  {
    id: 'qris',
    label: ['QRIS (Instan)', 'QRIS (Instant)'],
    sub: [
      'Scan instan semua e-wallet & m-banking (OVO, DANA, GoPay, BCA, dll.)',
      'Instant scan from all e-wallets & mobile banking apps',
    ],
    featured: true,
    icon: <QrCode size={17} />,
  },
  {
    id: 'gopay',
    label: ['GoPay', 'GoPay'],
    sub: ['QR atau aplikasi GoPay', 'QR or GoPay app'],
    icon: <Smartphone size={16} />,
  },
  {
    id: 'va_bca',
    label: ['BCA VA', 'BCA VA'],
    sub: ['m-BCA & myBCA', 'm-BCA & myBCA'],
    icon: <CreditCard size={16} />,
  },
  {
    id: 'va_mandiri',
    label: ['Mandiri Bill', 'Mandiri Bill'],
    sub: ["Livin' by Mandiri", "Livin' by Mandiri"],
    icon: <CreditCard size={16} />,
  },
  {
    id: 'va_bni',
    label: ['BNI VA', 'BNI VA'],
    sub: ['Wondr & ATM BNI', 'BNI Mobile & ATM'],
    icon: <CreditCard size={16} />,
  },
  {
    id: 'va_bri',
    label: ['BRI VA', 'BRI VA'],
    sub: ['BRImo & ATM BRI', 'BRImo & ATM BRI'],
    icon: <CreditCard size={16} />,
  },
  {
    id: 'va_permata',
    label: ['Permata VA', 'Permata VA'],
    sub: ['Transfer antarbank', 'Interbank transfer'],
    icon: <CreditCard size={16} />,
  },
];

function extractErrorMsg(err: unknown, fallback: string): string {
  if (err instanceof ConvexError) {
    const data = err.data as { message?: string } | string | null;
    if (typeof data === 'string' && data) return data;
    if (data && typeof data === 'object' && typeof data.message === 'string' && data.message) {
      return data.message;
    }
  }
  if (err instanceof Error && err.message) return err.message;
  return fallback;
}

function formatCountdown(expiresAt: number | undefined, nowMs: number): string {
  if (!expiresAt) return '';
  const diff = Math.max(0, Math.floor((expiresAt - nowMs) / 1000));
  if (diff <= 0) return '00:00';
  const hrs = Math.floor(diff / 3600);
  const mins = Math.floor((diff % 3600) / 60);
  const secs = diff % 60;
  if (hrs > 0) {
    return `${String(hrs).padStart(2, '0')}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  }
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export const CheckoutModal: React.FC = () => {
  const {
    checkoutModal,
    closeCheckout,
    invoices,
    payments,
    activePendingPayment,
    founderSlotsLeft,
    isLifetimeActive,
    currentPlan,
    currentPeriodEnd,
    gatewayConfigured,
    isMidtransProduction,
  } = useAuthSession();
  const { L } = useTranslation();
  const { toast } = useToast();

  const createMidtransPayment = useAction(api.billing.createMidtransPayment);
  const cancelPendingPayment = useAction(api.billing.cancelPendingMidtransPayment);
  const syncTransactionStatus = useAction(api.billing.syncMidtransTransactionStatus);

  const [planId, setPlanId] = useState<'plus' | 'pro'>('plus');
  const [bill, setBill] = useState<BillingCycle>('month');
  const [method, setMethod] = useState<PayMethod>('qris');
  const [promoInput, setPromoInput] = useState('');
  const [appliedPromo, setAppliedPromo] = useState('');
  const [promoChecked, setPromoChecked] = useState(false);
  const [trackedInvoice, setTrackedInvoice] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [canceling, setCanceling] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [qrDataUrl, setQrDataUrl] = useState<string>('');
  const [nowMs, setNowMs] = useState<number>(() => Date.now());

  useEffect(() => {
    if (checkoutModal.open) {
      const requested = checkoutModal.planId === 'pro' ? 'pro' : 'plus';
      setPlanId(currentPlan === 'pro' && !isLifetimeActive ? 'pro' : requested);
      setBill(checkoutModal.bill);
      setErrorMsg('');
      setPromoChecked(false);
      setAppliedPromo('');
      setPromoInput('');
      setTrackedInvoice(activePendingPayment?.invoiceNumber ?? null);
    }
  }, [checkoutModal.open, checkoutModal.planId, checkoutModal.bill, currentPlan, isLifetimeActive]);

  const isProActive = currentPlan === 'pro' && !isLifetimeActive;
  const plusUpgradeBonusDays = useMemo(() => {
    if (
      currentPlan !== 'plus' ||
      planId !== 'pro' ||
      bill === 'life' ||
      !currentPeriodEnd ||
      currentPeriodEnd <= Date.now()
    ) {
      return 0;
    }
    const remainingMs = currentPeriodEnd - Date.now();
    const bonusMs = Math.floor(remainingMs * (24999 / 49999));
    return Math.max(1, Math.round(bonusMs / (24 * 60 * 60 * 1000)));
  }, [currentPlan, planId, bill, currentPeriodEnd]);

  // Live countdown ticker while modal is open with a pending payment
  useEffect(() => {
    if (!checkoutModal.open || !activePendingPayment) return;
    setNowMs(Date.now());
    const id = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, [checkoutModal.open, activePendingPayment]);

  const effectiveBill: BillingCycle = planId === 'plus' && bill === 'life' ? 'year' : bill;
  const selectedPlan = useMemo(
    () => UNIFIED_PLANS.find((p) => p.id === planId) || UNIFIED_PLANS[1],
    [planId]
  );
  const originalAmount = selectedPlan.prices[effectiveBill] ?? selectedPlan.prices.month ?? 0;

  const promoPreview = useQuery(
    api.billing.previewPromo,
    checkoutModal.open && appliedPromo
      ? { rawCode: appliedPromo, planId, bill: effectiveBill }
      : 'skip'
  );

  const discountAmount = promoPreview?.valid ? promoPreview.discountAmount : 0;
  const finalAmount = promoPreview?.valid ? promoPreview.finalAmount : originalAmount;

  // Locate current tracked payment (either paid, pending, or expired)
  const trackedPayment: PaymentRecord | null = useMemo(() => {
    if (trackedInvoice) {
      const match = payments.find((p) => p.invoiceNumber === trackedInvoice);
      if (match) return match;
    }
    return activePendingPayment;
  }, [trackedInvoice, payments, activePendingPayment]);

  const paidInvoice = useMemo(() => {
    if (!trackedInvoice) return null;
    return invoices.find((inv) => inv.invoiceNumber === trackedInvoice) || null;
  }, [trackedInvoice, invoices]);

  const currentStep: 'lifetime' | 'order' | 'pay' | 'done' = useMemo(() => {
    if (trackedPayment?.status === 'paid' || paidInvoice) return 'done';
    if (isLifetimeActive) return 'lifetime';
    if (trackedPayment && trackedPayment.status === 'pending') return 'pay';
    return 'order';
  }, [trackedPayment, paidInvoice, isLifetimeActive]);

  // Render local sharp QRIS data URL from Midtrans qrString
  useEffect(() => {
    let active = true;
    const rawQr = trackedPayment?.qrString;
    if (!rawQr) {
      setQrDataUrl('');
      return;
    }
    void QRCode.toDataURL(rawQr, {
      width: 280,
      margin: 2,
      color: { dark: '#0B1020', light: '#FFFFFF' },
    })
      .then((url) => {
        if (active) setQrDataUrl(url);
      })
      .catch(() => {
        if (active) setQrDataUrl('');
      });
    return () => {
      active = false;
    };
  }, [trackedPayment?.qrString]);

  const handleApplyPromo = () => {
    const clean = promoInput.trim().toUpperCase();
    setAppliedPromo(clean);
    setPromoChecked(Boolean(clean));
  };

  const handleApplyFounder = () => {
    setPromoInput('FOUNDER699');
    setAppliedPromo('FOUNDER699');
    setPromoChecked(true);
  };

  const handleCreateCharge = async () => {
    if (busy || !gatewayConfigured) return;
    setErrorMsg('');
    setBusy(true);
    try {
      const res = await createMidtransPayment({
        planId,
        bill: effectiveBill,
        method,
        promoCode: promoPreview?.valid ? promoPreview.code : undefined,
      });
      setTrackedInvoice(res.invoiceNumber);
      if (res.reused) {
        toast(L('Menampilkan tagihan aktif Anda.', 'Showing your active pending invoice.'));
      }
    } catch (err) {
      const msg = extractErrorMsg(
        err,
        L('Gagal membuat tagihan Midtrans.', 'Failed to create Midtrans payment.')
      );
      setErrorMsg(msg);
      toast(msg, 'err');
    } finally {
      setBusy(false);
    }
  };

  const handleCancelAndChange = async () => {
    if (!trackedPayment || canceling) return;
    setCanceling(true);
    setErrorMsg('');
    try {
      await cancelPendingPayment({ invoiceNumber: trackedPayment.invoiceNumber });
      setTrackedInvoice(null);
      toast(
        L(
          'Tagihan lama dibatalkan. Silakan pilih metode pembayaran baru.',
          'Previous invoice canceled. Choose a new payment method.'
        )
      );
    } catch (err) {
      toast(
        extractErrorMsg(err, L('Gagal membatalkan tagihan.', 'Failed to cancel invoice.')),
        'err'
      );
    } finally {
      setCanceling(false);
    }
  };

  const handleSyncStatus = async () => {
    if (!trackedPayment || syncing) return;
    setSyncing(true);
    try {
      const res = await syncTransactionStatus({ invoiceNumber: trackedPayment.invoiceNumber });
      if (res.status === 'paid') {
        toast(
          L(
            'Pembayaran terkonfirmasi! Paket Anda langsung aktif.',
            'Payment confirmed! Your plan is now active.'
          )
        );
      } else if (res.status === 'expired' || res.status === 'failed') {
        toast(L('Tagihan telah kedaluwarsa atau gagal.', 'Payment expired or failed.'), 'err');
        setTrackedInvoice(null);
      } else {
        toast(
          L(
            'Pembayaran masih menunggu konfirmasi dari bank/e-wallet.',
            'Payment is still awaiting confirmation from bank/e-wallet.'
          )
        );
      }
    } catch (err) {
      toast(
        extractErrorMsg(err, L('Gagal memeriksa status pembayaran.', 'Failed to check status.')),
        'err'
      );
    } finally {
      setSyncing(false);
    }
  };

  const handleDownloadQris = () => {
    const src = qrDataUrl || trackedPayment?.qrUrl;
    if (!src) return;
    const a = document.createElement('a');
    a.href = src;
    a.download = `${trackedPayment?.invoiceNumber || 'rtj-qris'}.png`;
    a.target = '_blank';
    a.rel = 'noopener noreferrer';
    a.click();
    toast(L('Gambar QRIS diunduh', 'QRIS image downloaded'));
  };

  const copyValue = (val: string, label: string) => {
    void navigator.clipboard?.writeText(val);
    toast(`${label} ${L('disalin', 'copied')}`);
  };

  const showFounderChip =
    planId === 'pro' &&
    effectiveBill === 'life' &&
    founderSlotsLeft > 0 &&
    appliedPromo !== 'FOUNDER699';

  const countdown = formatCountdown(trackedPayment?.expiresAt, nowMs);
  const qrImageSrc = qrDataUrl || trackedPayment?.qrUrl || '';

  return (
    <Modal open={checkoutModal.open} onClose={closeCheckout} size="wide">
      <div className="row sp" style={{ marginBottom: 14 }}>
        <div>
          <b style={{ fontSize: 18 }}>
            {currentStep === 'lifetime' && L('Pro Lifetime Aktif', 'Pro Lifetime Active')}
            {currentStep === 'order' && L('Upgrade Paket Langganan', 'Subscription Upgrade')}
            {currentStep === 'pay' && L('Selesaikan Pembayaran', 'Complete Payment')}
            {currentStep === 'done' && L('Pembayaran Terkonfirmasi', 'Payment Confirmed')}
          </b>
          <div className="sm">
            {isMidtransProduction
              ? L(
                  'Pembayaran real-time aman diproses oleh Midtrans.',
                  'Secure real-time payment processed by Midtrans.'
                )
              : L(
                  'Midtrans Sandbox Aktif — uji transfer VA/QRIS gratis lewat Midtrans Simulator.',
                  'Midtrans Sandbox Active — test VA/QRIS freely with Midtrans Simulator.'
                )}
          </div>
        </div>
        <button type="button" className="ib" onClick={closeCheckout} aria-label="Close">
          <X size={16} />
        </button>
      </div>

      {currentStep === 'lifetime' && (
        <div className="card" style={{ textAlign: 'center', padding: '24px 18px' }}>
          <CheckCircle2 size={34} className="gn" style={{ marginBottom: 8 }} />
          <h3 style={{ margin: '0 0 6px' }}>
            {L('Anda sudah memiliki akses Pro Lifetime', 'You already have Pro Lifetime access')}
          </h3>
          <p className="sm" style={{ margin: '0 0 16px' }}>
            {L(
              'Seluruh fitur Plus & Pro aktif permanen di akun Anda tanpa perlu pembayaran ulang.',
              'All Plus & Pro features are permanently active on your account with no renewal needed.'
            )}
          </p>
          <button type="button" className="btn y" onClick={closeCheckout}>
            {L('Kembali ke Aplikasi', 'Back to App')}
          </button>
        </div>
      )}

      {currentStep === 'order' && (
        <div className="chk-grid">
          <div className="chk-col">
            {!gatewayConfigured && (
              <div className="alr rd" style={{ marginBottom: 12, fontSize: 12.5 }}>
                <div className="row" style={{ gap: 8, alignItems: 'flex-start' }}>
                  <AlertTriangle size={15} style={{ flexShrink: 0, marginTop: 2 }} />
                  <span>
                    {L(
                      'Payment Gateway Midtrans belum dikonfigurasi pada server Convex. Setel MIDTRANS_SERVER_KEY terlebih dahulu sesuai panduan setup.',
                      'Midtrans Payment Gateway is not configured on Convex server yet. Set MIDTRANS_SERVER_KEY first.'
                    )}
                  </span>
                </div>
              </div>
            )}

            <div className="f">
              <label>{L('Pilih Paket', 'Choose Plan')}</label>
              <div className="seg" style={{ width: '100%' }}>
                {(['plus', 'pro'] as const).map((p) => {
                  const lockedDowngrade = p === 'plus' && isProActive;
                  return (
                    <button
                      key={p}
                      type="button"
                      disabled={lockedDowngrade}
                      style={{
                        flex: 1,
                        justifyContent: 'center',
                        opacity: lockedDowngrade ? 0.45 : 1,
                        cursor: lockedDowngrade ? 'not-allowed' : 'pointer',
                      }}
                      className={planId === p ? 'on' : ''}
                      onClick={() => !lockedDowngrade && setPlanId(p)}
                    >
                      {p === 'plus' ? 'Plus' : 'Pro'}
                    </button>
                  );
                })}
              </div>
              {isProActive && (
                <div className="sm" style={{ marginTop: 6 }}>
                  {L(
                    'Paket Pro Anda sedang aktif. Anda dapat memperpanjang Pro (sisa hari otomatis ditambahkan) atau beralih ke Plus setelah masa Pro berakhir.',
                    'Your Pro plan is currently active. You can extend Pro (remaining days stack automatically) or switch to Plus after Pro expires.'
                  )}
                </div>
              )}
              {plusUpgradeBonusDays > 0 && (
                <div className="sm gn" style={{ marginTop: 6 }}>
                  {L(
                    `Sisa masa aktif Plus Anda otomatis dikonversi menjadi +${plusUpgradeBonusDays} hari bonus Pro (tidak hangus).`,
                    `Your remaining Plus days automatically convert into +${plusUpgradeBonusDays} bonus Pro day(s).`
                  )}
                </div>
              )}
            </div>

            <div className="f">
              <label>{L('Siklus Langganan', 'Billing Cycle')}</label>
              <div className="seg" style={{ width: '100%' }}>
                <button
                  type="button"
                  style={{ flex: 1, justifyContent: 'center' }}
                  className={effectiveBill === 'month' ? 'on' : ''}
                  onClick={() => setBill('month')}
                >
                  {L('Bulanan', 'Monthly')}
                </button>
                <button
                  type="button"
                  style={{ flex: 1, justifyContent: 'center' }}
                  className={effectiveBill === 'year' ? 'on' : ''}
                  onClick={() => setBill('year')}
                >
                  {L('Tahunan', 'Yearly')}
                </button>
                {planId === 'pro' && (
                  <button
                    type="button"
                    style={{ flex: 1, justifyContent: 'center' }}
                    className={effectiveBill === 'life' ? 'on' : ''}
                    onClick={() => setBill('life')}
                  >
                    Lifetime
                  </button>
                )}
              </div>
            </div>

            {showFounderChip && (
              <div
                className="card"
                style={{
                  padding: '10px 12px',
                  marginBottom: 12,
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: 10,
                }}
              >
                <div style={{ fontSize: 12.5 }}>
                  <b className="gn">
                    <Award size={13} style={{ verticalAlign: -2 }} />{' '}
                    {L('Harga Founder Rp699.000', 'Founder Price Rp699,000')}
                  </b>
                  <div className="sm" style={{ fontSize: 11.5 }}>
                    {L(
                      `Sisa ${founderSlotsLeft}/100 slot pembeli pertama`,
                      `${founderSlotsLeft}/100 early buyer slots left`
                    )}
                  </div>
                </div>
                <button
                  type="button"
                  className="btn y"
                  style={{ padding: '6px 11px', fontSize: 12 }}
                  onClick={handleApplyFounder}
                >
                  {L('Terapkan', 'Apply')}
                </button>
              </div>
            )}

            <div className="f">
              <label>{L('Kode Promo', 'Promo Code')}</label>
              <div className="row" style={{ gap: 8 }}>
                <input
                  value={promoInput}
                  onChange={(e) => setPromoInput(e.target.value.toUpperCase())}
                  placeholder={L('Masukkan kode promo (opsional)', 'Enter promo code (optional)')}
                  style={{ flex: 1 }}
                />
                <button type="button" className="btn sec" onClick={handleApplyPromo}>
                  <Tag size={14} /> {L('Pakai', 'Apply')}
                </button>
              </div>
              {promoChecked && promoPreview && (
                <div
                  className={`sm ${promoPreview.valid ? 'gn' : 'rd'}`}
                  style={{ marginTop: 6, fontSize: 12 }}
                >
                  {promoPreview.valid
                    ? L(
                        `Promo ${promoPreview.code} aktif! Hemat Rp${promoPreview.discountAmount.toLocaleString('id-ID')}.`,
                        `Promo ${promoPreview.code} applied! Save Rp${promoPreview.discountAmount.toLocaleString('id-ID')}.`
                      )
                    : promoPreview.reason}
                </div>
              )}
            </div>

            <div className="f" style={{ marginBottom: 0 }}>
              <label>{L('Metode Pembayaran', 'Payment Method')}</label>
              <div className="chk-methods">
                {METHODS.map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    className={`chk-m ${m.featured ? 'featured' : ''} ${method === m.id ? 'on' : ''}`.trim()}
                    onClick={() => setMethod(m.id)}
                  >
                    <span className="chk-mi">{m.icon}</span>
                    <span>
                      <b>{L(m.label[0], m.label[1])}</b>
                      <small className="sm">{L(m.sub[0], m.sub[1])}</small>
                    </span>
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div className="chk-summary card">
            <div className="lab">{L('RINGKASAN PESANAN', 'ORDER SUMMARY')}</div>
            <h3 style={{ margin: '6px 0 4px', fontSize: 20 }}>
              RTJ {selectedPlan.name}{' '}
              <span className="sm" style={{ fontSize: 13 }}>
                ({effectiveBill === 'month' ? L('Bulanan', 'Monthly') : effectiveBill === 'year' ? L('Tahunan', 'Yearly') : 'Lifetime'})
              </span>
            </h3>
            <p className="sm" style={{ margin: '0 0 14px', fontSize: 12.5 }}>
              {L(selectedPlan.subline[0], selectedPlan.subline[1])}
            </p>

            <div className="chk-line">
              <span className="sm">{L('Harga normal', 'Regular price')}</span>
              <b>Rp{originalAmount.toLocaleString('id-ID')}</b>
            </div>
            {discountAmount > 0 && (
              <div className="chk-line gn">
                <span>
                  {L('Diskon', 'Discount')} ({promoPreview?.code})
                </span>
                <b>-Rp{discountAmount.toLocaleString('id-ID')}</b>
              </div>
            )}
            <div className="chk-line total">
              <b>{L('Total bayar', 'Total due')}</b>
              <b>Rp{finalAmount.toLocaleString('id-ID')}</b>
            </div>

            {errorMsg && (
              <div className="alr rd" style={{ margin: '10px 0 0', fontSize: 12.5 }}>
                {errorMsg}
              </div>
            )}

            <button
              type="button"
              className="btn y"
              style={{ width: '100%', padding: 12, marginTop: 14 }}
              disabled={busy || !gatewayConfigured}
              onClick={() => void handleCreateCharge()}
            >
              {busy ? (
                <>
                  <Loader2 size={15} className="spin" /> {L('Membuat tagihan...', 'Creating invoice...')}
                </>
              ) : (
                L('Buat Tagihan Pembayaran', 'Generate Payment Details')
              )}
            </button>
            <div className="chk-trust">
              <div>
                <Check size={13} className="gn" />
                <span>
                  {L(
                    'Aktivasi otomatis begitu pembayaran terverifikasi Midtrans',
                    'Instant activation upon Midtrans verification'
                  )}
                </span>
              </div>
              <div>
                <Check size={13} className="gn" />
                <span>
                  {L(
                    'Prabayar tanpa perpanjangan otomatis (non-auto-debit)',
                    'Prepaid — no automatic recurring charges'
                  )}
                </span>
              </div>
              <div>
                <Check size={13} className="gn" />
                <span>
                  {L(
                    'Kwitansi resmi dikirim ke email & dapat dicetak PDF',
                    'Official receipt emailed & printable as PDF'
                  )}
                </span>
              </div>
            </div>
          </div>
        </div>
      )}

      {currentStep === 'pay' && trackedPayment && (
        <div className="chk-pay">
          <div className="card" style={{ textAlign: 'center', padding: 20 }}>
            <div className="row sp" style={{ marginBottom: 10, fontSize: 12.5 }}>
              <span className="lab">{trackedPayment.invoiceNumber}</span>
              {countdown && (
                <span className="row sm" style={{ gap: 5 }}>
                  <Clock size={13} /> {L('Batas bayar:', 'Expires in:')} <b>{countdown}</b>
                </span>
              )}
            </div>

            <div style={{ fontSize: 28, fontWeight: 700, margin: '4px 0 14px', fontVariantNumeric: 'tabular-nums' }}>
              Rp{trackedPayment.amount.toLocaleString('id-ID')}
            </div>

            {(trackedPayment.method === 'qris' || trackedPayment.method === 'gopay') && (
              <div style={{ margin: '0 auto 14px' }}>
                {qrImageSrc ? (
                  <div
                    style={{
                      display: 'inline-block',
                      padding: 14,
                      background: '#FFFFFF',
                      borderRadius: 16,
                      border: '1px solid var(--bd-2)',
                    }}
                  >
                    <img
                      src={qrImageSrc}
                      alt="QRIS Payment Code"
                      style={{ width: 220, height: 220, display: 'block' }}
                    />
                    <div
                      style={{
                        color: '#0B1020',
                        fontSize: 11,
                        fontWeight: 700,
                        letterSpacing: '0.06em',
                        marginTop: 8,
                      }}
                    >
                      ROAD TO JOURNAL · {trackedPayment.method === 'gopay' ? 'GOPAY' : 'QRIS'}
                    </div>
                  </div>
                ) : (
                  <p className="sm">{L('Memuat kode QR...', 'Loading QR code...')}</p>
                )}

                <div className="row" style={{ justifyContent: 'center', gap: 8, marginTop: 12 }}>
                  {qrImageSrc && (
                    <button type="button" className="btn sec" onClick={handleDownloadQris}>
                      <Download size={14} /> {L('Unduh QRIS PNG', 'Download QRIS PNG')}
                    </button>
                  )}
                  {trackedPayment.qrUrl && (
                    <button
                      type="button"
                      className="btn sec"
                      onClick={() => copyValue(trackedPayment.qrUrl!, 'URL QRIS')}
                    >
                      <Copy size={14} /> {L('Salin URL QRIS', 'Copy QRIS URL')}
                    </button>
                  )}
                  {trackedPayment.deeplinkUrl && (
                    <a
                      href={trackedPayment.deeplinkUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="btn y"
                    >
                      <ExternalLink size={14} /> {L('Buka Aplikasi GoPay', 'Open GoPay App')}
                    </a>
                  )}
                </div>
              </div>
            )}

            {trackedPayment.vaNumber && (
              <div className="chk-va" style={{ marginBottom: 14 }}>
                <div className="sm">
                  {(trackedPayment.bankCode || trackedPayment.method.replace('va_', '')).toUpperCase()} Virtual Account
                </div>
                <b style={{ fontSize: 20, letterSpacing: '0.05em', fontVariantNumeric: 'tabular-nums' }}>
                  {trackedPayment.vaNumber}
                </b>
                <button
                  type="button"
                  className="btn sec"
                  style={{ marginTop: 8, padding: '6px 12px', fontSize: 12 }}
                  onClick={() => copyValue(trackedPayment.vaNumber!, 'Nomor VA')}
                >
                  <Copy size={13} /> {L('Salin Nomor VA', 'Copy VA Number')}
                </button>
              </div>
            )}

            {trackedPayment.billKey && (
              <div className="chk-va" style={{ marginBottom: 14 }}>
                <div className="sm">Mandiri Bill Payment</div>
                <div className="row" style={{ justifyContent: 'center', gap: 16, marginTop: 6 }}>
                  <div>
                    <div className="sm" style={{ fontSize: 11 }}>{L('Kode Perusahaan', 'Biller Code')}</div>
                    <b style={{ fontSize: 18, fontVariantNumeric: 'tabular-nums' }}>
                      {trackedPayment.billerCode || '70012'}
                    </b>
                  </div>
                  <div>
                    <div className="sm" style={{ fontSize: 11 }}>{L('Kode Bayar (Bill Key)', 'Bill Key')}</div>
                    <b style={{ fontSize: 18, fontVariantNumeric: 'tabular-nums' }}>
                      {trackedPayment.billKey}
                    </b>
                  </div>
                </div>
                <button
                  type="button"
                  className="btn sec"
                  style={{ marginTop: 10, padding: '6px 12px', fontSize: 12 }}
                  onClick={() => copyValue(trackedPayment.billKey!, 'Bill Key')}
                >
                  <Copy size={13} /> {L('Salin Bill Key', 'Copy Bill Key')}
                </button>
              </div>
            )}

            <p className="sm" style={{ margin: '0 auto 14px', maxWidth: 460, fontSize: 12.5 }}>
              {L(
                'Status akan berubah otomatis setelah Midtrans mengirim konfirmasi pembayaran. Anda juga dapat menekan tombol Cek Status di bawah.',
                'Status updates automatically once Midtrans confirms payment, or click Check Status below.'
              )}
            </p>

            <div className="row" style={{ justifyContent: 'center', gap: 10 }}>
              <button
                type="button"
                className="btn y"
                disabled={syncing}
                onClick={() => void handleSyncStatus()}
              >
                <RefreshCw size={15} className={syncing ? 'spin' : ''} />{' '}
                {syncing ? L('Memeriksa...', 'Checking...') : L('Cek Status Pembayaran', 'Check Payment Status')}
              </button>
              <button
                type="button"
                className="btn sec"
                disabled={canceling}
                onClick={() => void handleCancelAndChange()}
              >
                {canceling
                  ? L('Membatalkan...', 'Canceling...')
                  : L('Ganti Metode / Batalkan Tagihan', 'Change Method / Cancel')}
              </button>
            </div>
          </div>
        </div>
      )}

      {currentStep === 'done' && (
        <div className="card" style={{ textAlign: 'center', padding: 24 }}>
          <CheckCircle2 size={44} className="gn" style={{ marginBottom: 8 }} />
          <h3 style={{ margin: '0 0 6px' }}>
            {L('Paket Anda Sudah Aktif!', 'Your Plan Is Now Active!')}
          </h3>
          <p className="sm" style={{ margin: '0 0 16px' }}>
            Invoice <b>{paidInvoice?.invoiceNumber || trackedPayment?.invoiceNumber}</b> ·{' '}
            Rp{(paidInvoice?.amount ?? trackedPayment?.amount ?? 0).toLocaleString('id-ID')} · PAID
          </p>
          <button
            type="button"
            className="btn y"
            onClick={() => {
              setTrackedInvoice(null);
              closeCheckout();
            }}
          >
            {L('Mulai Pakai Fitur Sekarang', 'Start Using Features Now')}
          </button>
        </div>
      )}
    </Modal>
  );
};
