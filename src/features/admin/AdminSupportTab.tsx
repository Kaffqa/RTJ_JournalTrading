import React, { useEffect, useRef, useState } from 'react';
import { useAction, useMutation, useQuery } from 'convex/react';
import {
  Award,
  CheckCircle2,
  Headset,
  ImagePlus,
  KeyRound,
  Loader2,
  RefreshCw,
  RotateCcw,
  Search,
  Send,
  X,
} from 'lucide-react';
import { api } from '../../../convex/_generated/api';
import type { Id } from '../../../convex/_generated/dataModel';
import { compressImageToBlob, uploadBlobToConvex } from '@/core/storage/mediaUpload';
import { GlassSelect } from '@/shared/ui/GlassSelect';
import { Modal } from '@/shared/ui/Modal';
import { useToast } from '@/shared/ui/ToastContext';
import { UserAvatar } from '@/shared/ui/UserAvatar';

type StatusFilter = 'all' | 'open' | 'waiting_user' | 'resolved';

const CATEGORY_LABEL: Record<string, string> = {
  billing: 'Pembayaran',
  bug: 'Bug / Error',
  account: 'Akun',
  general: 'Umum',
};

const QUICK_REPLIES = [
  'Halo! Terima kasih sudah menghubungi Tim RTJ. Kami sedang memeriksa kendala Anda sekarang.',
  'Pembayaran Anda sudah kami sinkronisasi dan paket aktif secara otomatis. Silakan cek di halaman Pengaturan.',
  'Boleh lampirkan screenshot error atau bukti transfer agar kami bisa segera membantu verifikasi?',
  'Kendala Anda sudah kami catat dan perbaiki. Jika masih muncul, kabari kami kembali di chat ini ya.',
];

function fmtDateTime(ts: number): string {
  return new Date(ts).toLocaleString('id-ID', {
    day: '2-digit',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export const AdminSupportTab: React.FC = () => {
  const { toast } = useToast();
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');
  const [proOnly, setProOnly] = useState(false);
  const [search, setSearch] = useState('');
  const [selectedId, setSelectedId] = useState<Id<'supportThreads'> | null>(null);
  const [replyDraft, setReplyDraft] = useState('');
  const [sending, setSending] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [pendingImg, setPendingImg] = useState<{
    storageId: Id<'_storage'>;
    url: string;
  } | null>(null);
  const [lightboxUrl, setLightboxUrl] = useState<string | null>(null);
  const [syncingInv, setSyncingInv] = useState<string | null>(null);

  // Quick Grant modal directly from Support context pane
  const [grantOpen, setGrantOpen] = useState(false);
  const [grantPlan, setGrantPlan] = useState<'plus' | 'pro'>('plus');
  const [grantDuration, setGrantDuration] = useState<'7d' | '14d' | '30d' | '90d' | 'lifetime'>('30d');
  const [grantReason, setGrantReason] = useState('');
  const [grantBusy, setGrantBusy] = useState(false);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const endRef = useRef<HTMLDivElement>(null);

  const threads = useQuery(api.support.adminListThreads, {
    status: statusFilter,
    proOnly,
    search: search.trim() || undefined,
  });

  const detail = useQuery(
    api.support.adminGetThreadDetail,
    selectedId ? { threadId: selectedId } : 'skip'
  );

  const markRead = useMutation(api.support.adminMarkThreadRead);
  const replyThread = useMutation(api.support.adminReplyThread);
  const updateStatus = useMutation(api.support.adminUpdateThreadStatus);
  const generateUploadUrl = useMutation(api.files.generateUploadUrl);
  const finalizeUpload = useMutation(api.files.finalizeUpload);
  const syncPayment = useAction(api.admin.adminSyncPaymentStatus);
  const grantFreeAccess = useMutation(api.admin.grantFreeAccess);

  useEffect(() => {
    if (!selectedId && threads && threads.length > 0) {
      setSelectedId(threads[0].id);
    }
  }, [threads, selectedId]);

  useEffect(() => {
    if (detail?.thread && detail.thread.unreadByAdmin > 0) {
      void markRead({ threadId: detail.thread.id }).catch(() => {});
    }
  }, [detail?.thread, markRead]);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [detail?.messages?.length, selectedId]);

  const handleUploadImg = async (file: File | undefined) => {
    if (!file) return;
    setUploading(true);
    try {
      const blob = await compressImageToBlob(file, {
        maxDim: 1280,
        quality: 0.8,
        mimeType: 'image/jpeg',
      });
      const res = await uploadBlobToConvex(
        blob,
        () => generateUploadUrl(),
        (a) => finalizeUpload(a)
      );
      setPendingImg({ storageId: res.storageId, url: res.url });
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Gagal unggah gambar.', 'err');
    } finally {
      setUploading(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleSendReply = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!selectedId || sending || uploading) return;
    const body = replyDraft.trim();
    if (!body && !pendingImg) return;
    setSending(true);
    try {
      await replyThread({
        threadId: selectedId,
        body,
        attachmentStorageId: pendingImg?.storageId,
      });
      setReplyDraft('');
      setPendingImg(null);
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Gagal mengirim balasan.', 'err');
    } finally {
      setSending(false);
    }
  };

  const handleStatusChange = async (next: 'open' | 'resolved') => {
    if (!selectedId) return;
    try {
      await updateStatus({ threadId: selectedId, status: next });
      toast(next === 'resolved' ? 'Percakapan ditandai selesai.' : 'Percakapan dibuka kembali.');
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Gagal mengubah status.', 'err');
    }
  };

  const handleSyncInvoice = async (invoiceNumber: string) => {
    setSyncingInv(invoiceNumber);
    try {
      const res = await syncPayment({ invoiceNumber });
      toast(`Status ${invoiceNumber}: ${res.midtransStatus} (${res.status})`);
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Gagal sync Midtrans.', 'err');
    } finally {
      setSyncingInv(null);
    }
  };

  const handleQuickGrant = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!detail?.user || grantBusy) return;
    setGrantBusy(true);
    try {
      await grantFreeAccess({
        targetUserId: detail.user.id,
        planId: grantPlan,
        durationType: grantDuration,
        reason: grantReason.trim() || 'Diberikan melalui Support Inbox',
      });
      toast(`Akses gratis ${grantPlan.toUpperCase()} berhasil diaktifkan.`);
      setGrantOpen(false);
      setGrantReason('');
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Gagal memberi akses gratis.', 'err');
    } finally {
      setGrantBusy(false);
    }
  };

  return (
    <>
      <div className="admin-split">
        {/* LEFT PANE: THREAD LIST */}
        <section className="card admin-pane-list">
          <div style={{ padding: 12, borderBottom: '1px solid var(--bd-1)' }}>
            <div className="row" style={{ gap: 6, marginBottom: 8 }}>
              <div style={{ position: 'relative', flex: 1 }}>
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
                  placeholder="Cari nama, email, pesan..."
                  style={{ paddingLeft: 35, width: '100%' }}
                />
              </div>
              <button
                type="button"
                className={`btn ${proOnly ? 'y' : 'sec'}`}
                style={{ padding: '7px 10px', fontSize: 11.5 }}
                title="Filter khusus user Pro"
                onClick={() => setProOnly((v) => !v)}
              >
                <Award size={13} /> Pro
              </button>
            </div>

            <div className="seg" style={{ width: '100%' }}>
              {(
                [
                  { id: 'all', label: 'Semua' },
                  { id: 'open', label: 'Open' },
                  { id: 'waiting_user', label: 'Dibalas' },
                  { id: 'resolved', label: 'Selesai' },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  className={statusFilter === tab.id ? 'on' : ''}
                  style={{ flex: 1, fontSize: 11.5, padding: '5px 6px' }}
                  onClick={() => setStatusFilter(tab.id)}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </div>

          <div className="admin-thread-scroll">
            {!threads ? (
              <div className="empty" style={{ padding: 32 }}>
                <Loader2 size={18} className="spin" />
              </div>
            ) : threads.length === 0 ? (
              <div className="empty" style={{ padding: 32 }}>
                <Headset size={20} style={{ opacity: 0.5, marginBottom: 6 }} />
                <div className="sm">Belum ada percakapan pada filter ini.</div>
              </div>
            ) : (
              threads.map((t) => (
                <button
                  key={t.id}
                  type="button"
                  className={`admin-thread-item ${selectedId === t.id ? 'on' : ''}`}
                  onClick={() => setSelectedId(t.id)}
                >
                  <div className="row sp" style={{ gap: 6, marginBottom: 4 }}>
                    <div className="row" style={{ gap: 6, minWidth: 0 }}>
                      <b
                        style={{
                          fontSize: 12.5,
                          overflow: 'hidden',
                          textOverflow: 'ellipsis',
                          whiteSpace: 'nowrap',
                        }}
                      >
                        {t.userName}
                      </b>
                      {t.userPlan === 'pro' && (
                        <span className="pill w" style={{ fontSize: 9.5, padding: '1px 6px' }}>
                          PRO PRIORITAS
                        </span>
                      )}
                      {t.userPlan === 'plus' && (
                        <span className="pill" style={{ fontSize: 9.5, padding: '1px 6px' }}>
                          PLUS
                        </span>
                      )}
                    </div>
                    {t.unreadByAdmin > 0 && (
                      <span className="pill l" style={{ fontSize: 10, padding: '1px 6px' }}>
                        {t.unreadByAdmin}
                      </span>
                    )}
                  </div>
                  <div
                    className="sm"
                    style={{
                      fontSize: 11.5,
                      overflow: 'hidden',
                      textOverflow: 'ellipsis',
                      whiteSpace: 'nowrap',
                      textAlign: 'left',
                    }}
                  >
                    {t.lastMessagePreview}
                  </div>
                  <div className="row sp" style={{ marginTop: 6, fontSize: 10.5, opacity: 0.72 }}>
                    <span>
                      {CATEGORY_LABEL[t.category] || t.category} ·{' '}
                      {t.status === 'resolved'
                        ? 'Selesai'
                        : t.status === 'waiting_user'
                          ? 'Menunggu User'
                          : 'Perlu Balasan'}
                    </span>
                    <span>{fmtDateTime(t.lastMessageAt)}</span>
                  </div>
                </button>
              ))
            )}
          </div>
        </section>

        {/* CENTER PANE: LIVE CONVERSATION */}
        <section className="card admin-pane-chat">
          {!selectedId || !detail ? (
            <div className="empty" style={{ padding: 60 }}>
              <Headset size={26} style={{ opacity: 0.45, marginBottom: 8 }} />
              <div className="sm">Pilih percakapan di sebelah kiri untuk membalas user.</div>
            </div>
          ) : (
            <>
              <div className="row sp" style={{ padding: '12px 16px', borderBottom: '1px solid var(--bd-1)', gap: 10 }}>
                <div style={{ minWidth: 0 }}>
                  <div className="row" style={{ gap: 8 }}>
                    <b style={{ fontSize: 14 }}>{detail.user.name}</b>
                    <span className="pill" style={{ fontSize: 10.5 }}>
                      {CATEGORY_LABEL[detail.thread.category] || detail.thread.category}
                    </span>
                    <span
                      className={`pill ${
                        detail.thread.status === 'resolved'
                          ? 'w'
                          : detail.thread.status === 'open'
                            ? 'l'
                            : ''
                      }`}
                      style={{ fontSize: 10.5 }}
                    >
                      {detail.thread.status === 'resolved'
                        ? 'Selesai'
                        : detail.thread.status === 'waiting_user'
                          ? 'Menunggu User'
                          : 'Perlu Balasan'}
                    </span>
                  </div>
                  <div className="sm" style={{ fontSize: 11.5, marginTop: 2 }}>
                    {detail.user.email}
                    {detail.thread.lastContextPath
                      ? ` · Dari halaman ${detail.thread.lastContextPath}`
                      : ''}
                  </div>
                </div>

                <div className="row" style={{ gap: 6 }}>
                  {detail.thread.status !== 'resolved' ? (
                    <button
                      type="button"
                      className="btn sec"
                      style={{ padding: '6px 11px', fontSize: 12 }}
                      onClick={() => void handleStatusChange('resolved')}
                    >
                      <CheckCircle2 size={14} /> Tandai Selesai
                    </button>
                  ) : (
                    <button
                      type="button"
                      className="btn sec"
                      style={{ padding: '6px 11px', fontSize: 12 }}
                      onClick={() => void handleStatusChange('open')}
                    >
                      <RotateCcw size={14} /> Buka Kembali
                    </button>
                  )}
                </div>
              </div>

              <div className="admin-chat-messages">
                {detail.messages.map((m) => (
                  <div
                    key={m.id}
                    className={`support-msg ${m.senderRole === 'ADMIN' ? 'me' : 'adm'}`}
                  >
                    <div className="support-msg-meta">
                      <span>
                        {m.senderRole === 'ADMIN' ? 'Tim Admin RTJ' : detail.user.name}
                      </span>
                      <span>{fmtDateTime(m.createdAt)}</span>
                    </div>
                    {m.attachmentUrl && (
                      <button
                        type="button"
                        className="support-img-btn"
                        onClick={() => setLightboxUrl(m.attachmentUrl)}
                      >
                        <img src={m.attachmentUrl} alt="Lampiran" />
                      </button>
                    )}
                    {m.body && <div className="support-msg-text">{m.body}</div>}
                  </div>
                ))}
                <div ref={endRef} />
              </div>

              <div style={{ padding: '8px 14px', borderTop: '1px solid var(--bd-1)' }}>
                <div className="row" style={{ gap: 6, flexWrap: 'wrap', marginBottom: 8 }}>
                  {QUICK_REPLIES.map((qr, i) => (
                    <button
                      key={i}
                      type="button"
                      className="pill"
                      style={{ cursor: 'pointer', fontSize: 11, padding: '3px 9px' }}
                      onClick={() => setReplyDraft(qr)}
                    >
                      Balasan Cepat #{i + 1}
                    </button>
                  ))}
                </div>

                {pendingImg && (
                  <div className="support-attach-preview" style={{ marginBottom: 8, borderRadius: 10 }}>
                    <img src={pendingImg.url} alt="Lampiran admin" />
                    <span className="sm" style={{ fontSize: 11.5, flex: 1 }}>
                      Lampiran siap dikirim
                    </span>
                    <button type="button" className="ib" onClick={() => setPendingImg(null)}>
                      <X size={14} />
                    </button>
                  </div>
                )}

                <form className="row" style={{ gap: 8 }} onSubmit={handleSendReply}>
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="image/*"
                    style={{ display: 'none' }}
                    onChange={(e) => void handleUploadImg(e.target.files?.[0])}
                  />
                  <button
                    type="button"
                    className="ib"
                    disabled={uploading || sending}
                    title="Lampirkan gambar"
                    onClick={() => fileInputRef.current?.click()}
                  >
                    {uploading ? <Loader2 size={16} className="spin" /> : <ImagePlus size={16} />}
                  </button>
                  <input
                    value={replyDraft}
                    onChange={(e) => setReplyDraft(e.target.value)}
                    placeholder="Tulis balasan ke user..."
                    style={{ flex: 1 }}
                    disabled={sending}
                  />
                  <button
                    type="submit"
                    className="btn y"
                    disabled={sending || uploading || (!replyDraft.trim() && !pendingImg)}
                  >
                    {sending ? <Loader2 size={14} className="spin" /> : <Send size={14} />}
                    <span>Kirim</span>
                  </button>
                </form>
              </div>
            </>
          )}
        </section>

        {/* RIGHT PANE: USER & BILLING CONTEXT */}
        <section className="card admin-pane-ctx">
          {!detail ? (
            <div className="empty" style={{ padding: 32 }}>
              <div className="sm">Konteks akun user akan tampil di sini.</div>
            </div>
          ) : (
            <div style={{ padding: 14, display: 'flex', flexDirection: 'column', gap: 14 }}>
              <div className="row" style={{ gap: 10 }}>
                <div className="sb-av" style={{ width: 38, height: 38 }}>
                  <UserAvatar src={detail.user.avatarUrl} name={detail.user.name} />
                </div>
                <div style={{ minWidth: 0 }}>
                  <b style={{ fontSize: 13.5, display: 'block' }}>{detail.user.name}</b>
                  <span className="sm" style={{ fontSize: 11.5 }}>{detail.user.email}</span>
                </div>
              </div>

              <div className="row" style={{ gap: 6, flexWrap: 'wrap' }}>
                <span className={`pill ${detail.user.plan !== 'free' ? 'w' : ''}`}>
                  {detail.user.isLifetimeActive
                    ? 'PRO LIFETIME'
                    : detail.user.plan.toUpperCase()}
                </span>
                <span className="pill">{detail.user.accountCount} akun</span>
                <span className="pill">{detail.user.tradeCount} trade</span>
                {detail.user.isSuspended && <span className="pill l">SUSPENDED</span>}
              </div>

              <button
                type="button"
                className="btn sec"
                style={{ width: '100%', justifyContent: 'center', fontSize: 12 }}
                onClick={() => setGrantOpen(true)}
              >
                <KeyRound size={14} /> Beri Akses Gratis (Grant)
              </button>

              {detail.activeGrants.length > 0 && (
                <div>
                  <div className="lab" style={{ marginBottom: 6 }}>GRANT AKTIF</div>
                  {detail.activeGrants.map((g) => (
                    <div
                      key={g.id}
                      style={{
                        padding: '8px 10px',
                        borderRadius: 10,
                        border: '1px solid var(--bd-1)',
                        fontSize: 12,
                        marginBottom: 6,
                      }}
                    >
                      <b className="gn">{g.planId.toUpperCase()} ({g.durationType})</b>
                      <div className="sm" style={{ fontSize: 11 }}>{g.reason}</div>
                    </div>
                  ))}
                </div>
              )}

              <div>
                <div className="lab" style={{ marginBottom: 6 }}>TRANSAKSI TERAKHIR</div>
                {detail.recentPayments.length === 0 ? (
                  <div className="sm" style={{ fontSize: 12 }}>Belum ada transaksi.</div>
                ) : (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                    {detail.recentPayments.map((p) => (
                      <div
                        key={p.id}
                        style={{
                          padding: '9px 10px',
                          borderRadius: 10,
                          border: '1px solid var(--bd-1)',
                          fontSize: 12,
                        }}
                      >
                        <div className="row sp" style={{ gap: 6 }}>
                          <b style={{ fontSize: 11.5 }}>{p.invoiceNumber}</b>
                          <span
                            className={`pill ${
                              p.status === 'paid' ? 'w' : p.status === 'pending' ? '' : 'l'
                            }`}
                            style={{ fontSize: 10 }}
                          >
                            {p.status.toUpperCase()}
                          </span>
                        </div>
                        <div className="sm" style={{ fontSize: 11, marginTop: 3, fontVariantNumeric: 'tabular-nums' }}>
                          {p.planId.toUpperCase()} ({p.bill}) · Rp{p.amount.toLocaleString('id-ID')} · {p.method}
                        </div>
                        {p.status === 'pending' && (
                          <button
                            type="button"
                            className="btn sec"
                            style={{ marginTop: 6, padding: '4px 8px', fontSize: 11, width: '100%', justifyContent: 'center' }}
                            disabled={syncingInv === p.invoiceNumber}
                            onClick={() => void handleSyncInvoice(p.invoiceNumber)}
                          >
                            {syncingInv === p.invoiceNumber ? (
                              <Loader2 size={12} className="spin" />
                            ) : (
                              <RefreshCw size={12} />
                            )}
                            <span>Sync Status Midtrans</span>
                          </button>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}
        </section>
      </div>

      <Modal
        open={grantOpen}
        onClose={() => setGrantOpen(false)}
        title={`Beri Akses Gratis — ${detail?.user.name || ''}`}
      >
        <form onSubmit={handleQuickGrant} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <div className="f" style={{ marginBottom: 0 }}>
            <label>Paket</label>
            <GlassSelect
              value={grantPlan}
              options={[
                { value: 'plus', label: 'RTJ Plus' },
                { value: 'pro', label: 'RTJ Pro' },
              ]}
              onChange={(v) => setGrantPlan(v as 'plus' | 'pro')}
            />
          </div>
          <div className="f" style={{ marginBottom: 0 }}>
            <label>Durasi</label>
            <GlassSelect
              value={grantDuration}
              options={[
                { value: '7d', label: '7 Hari' },
                { value: '14d', label: '14 Hari' },
                { value: '30d', label: '30 Hari' },
                { value: '90d', label: '90 Hari' },
                { value: 'lifetime', label: 'Lifetime' },
              ]}
              onChange={(v) =>
                setGrantDuration(v as '7d' | '14d' | '30d' | '90d' | 'lifetime')
              }
            />
          </div>
          <div className="f" style={{ marginBottom: 0 }}>
            <label>Alasan (Tercatat di Audit Log)</label>
            <input
              value={grantReason}
              onChange={(e) => setGrantReason(e.target.value)}
              placeholder="Kompensasi kendala / bantuan migrasi..."
              required
            />
          </div>
          <div className="row" style={{ justifyContent: 'flex-end', gap: 8, marginTop: 6 }}>
            <button type="button" className="btn sec" onClick={() => setGrantOpen(false)}>
              Batal
            </button>
            <button type="submit" className="btn y" disabled={grantBusy}>
              {grantBusy ? 'Memproses...' : 'Aktifkan Grant'}
            </button>
          </div>
        </form>
      </Modal>

      {lightboxUrl && (
        <div
          className="support-lightbox"
          onClick={() => setLightboxUrl(null)}
          role="dialog"
          aria-label="Preview Lampiran"
        >
          <img src={lightboxUrl} alt="Lampiran penuh" onClick={(e) => e.stopPropagation()} />
          <button
            type="button"
            className="ib support-lightbox-close"
            onClick={() => setLightboxUrl(null)}
          >
            <X size={18} />
          </button>
        </div>
      )}
    </>
  );
};
