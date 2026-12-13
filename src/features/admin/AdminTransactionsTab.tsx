import React, { useMemo, useState } from 'react';
import { useAction, useMutation, useQuery } from 'convex/react';
import { CheckCircle2, Loader2, RefreshCw, Search } from 'lucide-react';
import { api } from '../../../convex/_generated/api';
import { GlassSelect } from '@/shared/ui/GlassSelect';
import { Modal } from '@/shared/ui/Modal';
import { useToast } from '@/shared/ui/ToastContext';

export const AdminTransactionsTab: React.FC = () => {
  const { toast } = useToast();
  const payments = useQuery(api.admin.listPayments, {});
  const syncPayment = useAction(api.admin.adminSyncPaymentStatus);
  const markPaid = useMutation(api.admin.adminMarkPaymentPaid);

  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [methodFilter, setMethodFilter] = useState('all');
  const [syncingInv, setSyncingInv] = useState<string | null>(null);

  const [overrideTarget, setOverrideTarget] = useState<{
    invoiceNumber: string;
    amount: number;
    userEmail: string;
  } | null>(null);
  const [overrideReason, setOverrideReason] = useState('');
  const [overrideBusy, setOverrideBusy] = useState(false);

  const filtered = useMemo(() => {
    if (!payments) return [];
    const q = search.trim().toLowerCase();
    return payments.filter((p) => {
      if (statusFilter !== 'all' && p.status !== statusFilter) return false;
      if (methodFilter !== 'all' && p.method !== methodFilter) return false;
      if (!q) return true;
      return (
        p.invoiceNumber.toLowerCase().includes(q) ||
        p.userEmail.toLowerCase().includes(q) ||
        p.userName.toLowerCase().includes(q) ||
        p.promoCode.toLowerCase().includes(q)
      );
    });
  }, [payments, search, statusFilter, methodFilter]);

  const handleSync = async (invoiceNumber: string) => {
    setSyncingInv(invoiceNumber);
    try {
      const res = await syncPayment({ invoiceNumber });
      toast(`Sync ${invoiceNumber}: Midtrans "${res.midtransStatus}" → ${res.status}`);
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Gagal memeriksa status Midtrans.', 'err');
    } finally {
      setSyncingInv(null);
    }
  };

  const handleOverride = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!overrideTarget || overrideBusy) return;
    setOverrideBusy(true);
    try {
      const res = await markPaid({
        invoiceNumber: overrideTarget.invoiceNumber,
        reason: overrideReason.trim(),
      });
      toast(`Aktivasi manual ${overrideTarget.invoiceNumber}: ${res.status}`);
      setOverrideTarget(null);
      setOverrideReason('');
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Gagal aktivasi manual.', 'err');
    } finally {
      setOverrideBusy(false);
    }
  };

  if (!payments) {
    return (
      <div className="empty" style={{ padding: 60 }}>
        <Loader2 size={22} className="spin" />
      </div>
    );
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
      <div className="card" style={{ padding: 14 }}>
        <div className="row" style={{ gap: 10, flexWrap: 'wrap' }}>
          <div style={{ position: 'relative', flex: '1 1 240px' }}>
            <Search
              size={14}
              style={{
                position: 'absolute',
                left: 12,
                top: '50%',
                transform: 'translateY(-50%)',
                opacity: 0.55,
                pointerEvents: 'none',
              }}
            />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Cari nomor invoice, email user, atau kode promo..."
              style={{ paddingLeft: 36, width: '100%' }}
            />
          </div>
          <div style={{ minWidth: 150 }}>
            <GlassSelect
              value={statusFilter}
              options={[
                { value: 'all', label: 'Semua Status' },
                { value: 'paid', label: 'Paid (Lunas)' },
                { value: 'pending', label: 'Pending' },
                { value: 'expired', label: 'Expired' },
                { value: 'failed', label: 'Failed' },
              ]}
              onChange={setStatusFilter}
            />
          </div>
          <div style={{ minWidth: 165 }}>
            <GlassSelect
              value={methodFilter}
              options={[
                { value: 'all', label: 'Semua Metode' },
                { value: 'qris', label: 'QRIS' },
                { value: 'va_bca', label: 'BCA VA' },
                { value: 'va_mandiri', label: 'Mandiri Bill' },
                { value: 'va_bni', label: 'BNI VA' },
                { value: 'va_bri', label: 'BRI VA' },
                { value: 'va_permata', label: 'Permata VA' },
                { value: 'gopay', label: 'GoPay' },
              ]}
              onChange={setMethodFilter}
            />
          </div>
        </div>
      </div>

      <div className="card" style={{ padding: 0, overflow: 'hidden' }}>
        <div className="tw">
          <table>
            <thead>
              <tr>
                <th>INVOICE</th>
                <th>PENGGUNA</th>
                <th>PAKET & METODE</th>
                <th>NOMINAL</th>
                <th>STATUS</th>
                <th>WAKTU</th>
                <th style={{ textAlign: 'right' }}>AKSI</th>
              </tr>
            </thead>
            <tbody>
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={7} style={{ textAlign: 'center', padding: 32 }}>
                    <span className="sm">Belum ada transaksi sesuai filter.</span>
                  </td>
                </tr>
              ) : (
                filtered.map((p) => (
                  <tr key={p.id}>
                    <td>
                      <b style={{ fontSize: 12.5, fontVariantNumeric: 'tabular-nums' }}>
                        {p.invoiceNumber}
                      </b>
                      {p.promoCode && (
                        <div className="sm" style={{ fontSize: 11 }}>
                          Promo: {p.promoCode}
                        </div>
                      )}
                    </td>
                    <td>
                      <b style={{ fontSize: 12.5 }}>{p.userName}</b>
                      <div className="sm" style={{ fontSize: 11.5 }}>{p.userEmail}</div>
                    </td>
                    <td style={{ fontSize: 12.5 }}>
                      <b>
                        {p.planId.toUpperCase()} ({p.bill})
                      </b>
                      <div className="sm" style={{ fontSize: 11 }}>{p.method}</div>
                    </td>
                    <td style={{ fontVariantNumeric: 'tabular-nums' }}>
                      <b className={p.status === 'paid' ? 'gn' : ''}>
                        Rp{p.amount.toLocaleString('id-ID')}
                      </b>
                      {p.discountAmount > 0 && (
                        <div className="sm" style={{ fontSize: 11 }}>
                          Diskon Rp{p.discountAmount.toLocaleString('id-ID')}
                        </div>
                      )}
                    </td>
                    <td>
                      <span
                        className={`pill ${
                          p.status === 'paid' ? 'w' : p.status === 'pending' ? '' : 'l'
                        }`}
                      >
                        {p.status.toUpperCase()}
                      </span>
                    </td>
                    <td className="sm" style={{ fontSize: 11.5, fontVariantNumeric: 'tabular-nums' }}>
                      {new Date(p.paidAt || p.createdAt).toLocaleString('id-ID', {
                        day: '2-digit',
                        month: 'short',
                        hour: '2-digit',
                        minute: '2-digit',
                      })}
                    </td>
                    <td>
                      <div className="row" style={{ justifyContent: 'flex-end', gap: 6 }}>
                        {p.status !== 'paid' && (
                          <>
                            <button
                              type="button"
                              className="btn sec"
                              style={{ padding: '5px 9px', fontSize: 11.5 }}
                              disabled={syncingInv === p.invoiceNumber}
                              onClick={() => void handleSync(p.invoiceNumber)}
                            >
                              {syncingInv === p.invoiceNumber ? (
                                <Loader2 size={12} className="spin" />
                              ) : (
                                <RefreshCw size={12} />
                              )}
                              <span>Sync</span>
                            </button>
                            <button
                              type="button"
                              className="btn sec"
                              style={{ padding: '5px 9px', fontSize: 11.5 }}
                              onClick={() =>
                                setOverrideTarget({
                                  invoiceNumber: p.invoiceNumber,
                                  amount: p.amount,
                                  userEmail: p.userEmail,
                                })
                              }
                            >
                              <CheckCircle2 size={12} /> Manual Paid
                            </button>
                          </>
                        )}
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      <Modal
        open={Boolean(overrideTarget)}
        onClose={() => setOverrideTarget(null)}
        title={`Aktivasi Manual Darurat — ${overrideTarget?.invoiceNumber || ''}`}
      >
        <form onSubmit={handleOverride} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <p className="sm" style={{ margin: 0, lineHeight: 1.55 }}>
            Gunakan opsi ini hanya jika Anda sudah memverifikasi dana masuk (Rp
            {overrideTarget?.amount.toLocaleString('id-ID')}) untuk{' '}
            <b>{overrideTarget?.userEmail}</b> namun webhook Midtrans gagal. Aksi ini dicatat
            permanen di Audit Log Admin.
          </p>
          <div className="f" style={{ marginBottom: 0 }}>
            <label>Alasan / Nomor Bukti Transfer (Wajib)</label>
            <input
              value={overrideReason}
              onChange={(e) => setOverrideReason(e.target.value)}
              placeholder="Misal: Sudah cek mutasi Midtrans settlement ref #..."
              required
              minLength={5}
            />
          </div>
          <div className="row" style={{ justifyContent: 'flex-end', gap: 8 }}>
            <button type="button" className="btn sec" onClick={() => setOverrideTarget(null)}>
              Batal
            </button>
            <button type="submit" className="btn y" disabled={overrideBusy}>
              {overrideBusy ? 'Mengaktifkan...' : 'Konfirmasi Lunas & Aktifkan Paket'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
