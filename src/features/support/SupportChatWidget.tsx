import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { useMutation, useQuery } from 'convex/react';
import {
  ArrowRight,
  BookOpen,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  Headset,
  History,
  ImagePlus,
  ListChecks,
  Loader2,
  MessageSquarePlus,
  MessageSquareText,
  Search,
  Send,
  X,
} from 'lucide-react';
import { api } from '../../../convex/_generated/api';
import type { Id } from '../../../convex/_generated/dataModel';
import { useAuthSession } from '@/core/state/AuthSessionContext';
import { compressImageToBlob, uploadBlobToConvex } from '@/core/storage/mediaUpload';
import { useTranslation } from '@/shared/i18n/useTranslation';
import { GlassSelect } from '@/shared/ui/GlassSelect';
import { useToast } from '@/shared/ui/ToastContext';
import { HELP_GUIDE_ITEMS } from './helpGuideData';

type SupportCategory = 'billing' | 'bug' | 'account' | 'general';

function formatTimeShort(ts: number): string {
  const d = new Date(ts);
  const hh = String(d.getHours()).padStart(2, '0');
  const mm = String(d.getMinutes()).padStart(2, '0');
  const day = d.toLocaleDateString('id-ID', { day: '2-digit', month: 'short' });
  return `${day}, ${hh}:${mm}`;
}

export const SupportChatWidget: React.FC = () => {
  const { isAuthenticated, supportOpen, supportInitialTab, openSupport, closeSupport } =
    useAuthSession();
  const { L } = useTranslation();
  const { toast } = useToast();
  const location = useLocation();
  const navigate = useNavigate();

  const [activeTab, setActiveTab] = useState<'guide' | 'chat'>('guide');
  const [guideQuery, setGuideQuery] = useState('');
  const [openGuideId, setOpenGuideId] = useState<string | null>('start');
  const [onboardWasDismissed, setOnboardWasDismissed] = useState(false);

  const [viewingThreadId, setViewingThreadId] = useState<Id<'supportThreads'> | undefined>(
    undefined
  );
  const [composeFresh, setComposeFresh] = useState(false);
  const [showHistory, setShowHistory] = useState(false);
  const [category, setCategory] = useState<SupportCategory>('general');
  const [draft, setDraft] = useState('');
  const [sending, setSending] = useState(false);
  const [uploadingImg, setUploadingImg] = useState(false);
  const [pendingImage, setPendingImage] = useState<{
    storageId: Id<'_storage'>;
    previewUrl: string;
  } | null>(null);
  const [lightboxUrl, setLightboxUrl] = useState<string | null>(null);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const messagesEndRef = useRef<HTMLDivElement>(null);

  // Lightweight subscription when widget is closed (1 document read)
  const summary = useQuery(
    api.support.getMySupportSummary,
    isAuthenticated ? {} : 'skip'
  );

  // Full message stream only subscribed while panel is open
  const conversation = useQuery(
    api.support.getMySupportConversation,
    isAuthenticated && supportOpen
      ? viewingThreadId
        ? { threadId: viewingThreadId }
        : {}
      : 'skip'
  );

  const sendUserMessage = useMutation(api.support.sendUserMessage);
  const markUserThreadRead = useMutation(api.support.markUserThreadRead);
  const generateUploadUrl = useMutation(api.files.generateUploadUrl);
  const finalizeUpload = useMutation(api.files.finalizeUpload);

  const unreadCount = summary?.unreadByUser ?? 0;
  const currentThread = conversation?.currentThread ?? null;
  const isViewingResolved = Boolean(currentThread && currentThread.status === 'resolved');
  const showFreshComposer = composeFresh || (!currentThread && Boolean(conversation));

  useEffect(() => {
    if (!supportOpen) return;
    try {
      setOnboardWasDismissed(localStorage.getItem('rtj_v3_onboard_dismissed') === '1');
    } catch {
      setOnboardWasDismissed(false);
    }
    if (supportInitialTab === 'chat') {
      setActiveTab('chat');
    } else if (supportInitialTab === 'guide') {
      setActiveTab('guide');
    } else {
      setActiveTab(unreadCount > 0 ? 'chat' : 'guide');
    }
  }, [supportOpen, supportInitialTab, unreadCount]);

  const filteredGuides = useMemo(() => {
    const q = guideQuery.trim().toLowerCase();
    if (!q) return HELP_GUIDE_ITEMS;
    return HELP_GUIDE_ITEMS.filter(
      (g) =>
        g.keywords.toLowerCase().includes(q) ||
        g.titleId.toLowerCase().includes(q) ||
        g.titleEn.toLowerCase().includes(q) ||
        g.stepsId.some((s) => s.toLowerCase().includes(q)) ||
        g.stepsEn.some((s) => s.toLowerCase().includes(q))
    );
  }, [guideQuery]);

  const restoreOnboardingChecklist = () => {
    try {
      localStorage.removeItem('rtj_v3_onboard_dismissed');
    } catch {
      // ignore storage errors
    }
    setOnboardWasDismissed(false);
    window.dispatchEvent(new Event('rtj-onboarding-change'));
    toast(L('Checklist mulai cepat ditampilkan kembali di Dashboard.', 'Quick Start Checklist restored on Dashboard.'));
    closeSupport();
    navigate('/app/dashboard');
  };

  useEffect(() => {
    if (!supportOpen || !isAuthenticated || activeTab !== 'chat') return;
    if (unreadCount > 0) {
      void markUserThreadRead(
        viewingThreadId ? { threadId: viewingThreadId } : {}
      ).catch(() => {});
    }
  }, [supportOpen, isAuthenticated, activeTab, unreadCount, viewingThreadId, markUserThreadRead]);

  useEffect(() => {
    if (!supportOpen) return;
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [supportOpen, conversation?.messages?.length, showFreshComposer]);

  useEffect(() => {
    if (currentThread && !composeFresh) {
      setCategory(currentThread.category);
    }
  }, [currentThread, composeFresh]);

  if (!isAuthenticated) return null;

  const categoryOptions: { value: SupportCategory; label: string }[] = [
    { value: 'billing', label: L('Pembayaran & Paket', 'Billing & Plans') },
    { value: 'bug', label: L('Bug / Error', 'Bug / Error') },
    { value: 'account', label: L('Akun & Login', 'Account & Login') },
    { value: 'general', label: L('Pertanyaan Umum', 'General Question') },
  ];

  const handleSelectImage = async (file: File | undefined) => {
    if (!file) return;
    setUploadingImg(true);
    try {
      const blob = await compressImageToBlob(file, {
        maxDim: 1280,
        quality: 0.78,
        mimeType: 'image/jpeg',
      });
      const uploaded = await uploadBlobToConvex(
        blob,
        () => generateUploadUrl(),
        (args) => finalizeUpload(args)
      );
      setPendingImage({
        storageId: uploaded.storageId,
        previewUrl: uploaded.url,
      });
    } catch (err) {
      toast(
        err instanceof Error
          ? err.message
          : L('Gagal mengunggah screenshot.', 'Failed to upload screenshot.'),
        'err'
      );
    } finally {
      setUploadingImg(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleSend = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (sending || uploadingImg) return;
    const clean = draft.trim();
    if (!clean && !pendingImage) return;

    setSending(true);
    try {
      const res = await sendUserMessage({
        body: clean,
        category,
        contextPath: location.pathname,
        attachmentStorageId: pendingImage?.storageId,
        startFresh: composeFresh || isViewingResolved,
      });
      setDraft('');
      setPendingImage(null);
      setComposeFresh(false);
      setViewingThreadId(res.threadId);
      setShowHistory(false);
    } catch (err) {
      toast(
        err instanceof Error
          ? err.message
          : L('Gagal mengirim pesan ke tim support.', 'Failed to send support message.'),
        'err'
      );
    } finally {
      setSending(false);
    }
  };

  const supportOnline =
    conversation?.supportOnline ?? summary?.supportOnline ?? true;
  const supportHours =
    conversation?.supportHoursText ??
    summary?.supportHoursText ??
    'Senin - Minggu · 09:00 - 21:00 WIB';

  return (
    <>
      {!supportOpen && (
        <button
          type="button"
          className="support-fab"
          onClick={() => openSupport('auto')}
          aria-label={L('Buka Panduan & Bantuan Tim RTJ', 'Open Guide & RTJ Team Support')}
          title={L('Panduan Cepat & Live Chat Admin', 'Quick Guide & Live Admin Chat')}
        >
          <MessageSquareText size={20} />
          <span className="support-fab-lbl">{L('Bantuan', 'Support')}</span>
          {unreadCount > 0 && (
            <span className="support-fab-badge">
              {unreadCount > 99 ? '99+' : unreadCount}
            </span>
          )}
        </button>
      )}

      {supportOpen && (
        <div
          className="support-panel"
          role="dialog"
          aria-label={L('Bantuan Tim RTJ', 'RTJ Support Chat')}
        >
          <div className="support-hdr">
            <div className="row" style={{ gap: 10, minWidth: 0 }}>
              <div className="support-hdr-ico">
                <Headset size={17} />
              </div>
              <div style={{ minWidth: 0 }}>
                <div className="row" style={{ gap: 6 }}>
                  <b style={{ fontSize: 13.5 }}>
                    {L('Bantuan Tim RTJ', 'RTJ Support Team')}
                  </b>
                  <span
                    className={`support-dot ${supportOnline ? 'on' : 'off'}`}
                    title={supportOnline ? 'Online' : 'Offline'}
                  />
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
                  {supportOnline
                    ? L('Tim Admin aktif membalas', 'Admin team online')
                    : supportHours}
                </div>
              </div>
            </div>

            <div className="row" style={{ gap: 4 }}>
              {activeTab === 'chat' && (conversation?.threads?.length || 0) > 1 && (
                <button
                  type="button"
                  className={`ib ${showHistory ? 'on' : ''}`}
                  title={L('Riwayat Percakapan', 'Conversation History')}
                  onClick={() => setShowHistory((v) => !v)}
                >
                  <History size={15} />
                </button>
              )}
              {activeTab === 'chat' && isViewingResolved && !composeFresh && (
                <button
                  type="button"
                  className="ib"
                  title={L('Mulai Topik Baru', 'Start New Topic')}
                  onClick={() => {
                    setComposeFresh(true);
                    setShowHistory(false);
                  }}
                >
                  <MessageSquarePlus size={15} />
                </button>
              )}
              <button
                type="button"
                className="ib"
                aria-label={L('Tutup bantuan', 'Close support')}
                onClick={closeSupport}
              >
                <X size={16} />
              </button>
            </div>
          </div>

          <div
            style={{
              padding: '8px 12px',
              borderBottom: '1px solid var(--bd-1)',
            }}
          >
            <div className="seg" style={{ display: 'flex', width: '100%' }}>
              <button
                type="button"
                className={activeTab === 'guide' ? 'on' : ''}
                style={{ flex: 1, justifyContent: 'center', fontSize: 12 }}
                onClick={() => setActiveTab('guide')}
              >
                <BookOpen size={13} />
                <span>{L('Panduan Cepat', 'Quick Guide')}</span>
              </button>
              <button
                type="button"
                className={activeTab === 'chat' ? 'on' : ''}
                style={{ flex: 1, justifyContent: 'center', fontSize: 12 }}
                onClick={() => setActiveTab('chat')}
              >
                <MessageSquareText size={13} />
                <span>{L('Chat Admin', 'Admin Chat')}</span>
                {unreadCount > 0 && (
                  <span className="pill w" style={{ fontSize: 10, padding: '0 6px' }}>
                    {unreadCount}
                  </span>
                )}
              </button>
            </div>
          </div>

          {activeTab === 'guide' ? (
            <div
              className="support-body"
              style={{ display: 'flex', flexDirection: 'column', gap: 10, padding: 12 }}
            >
              <div style={{ position: 'relative' }}>
                <Search
                  size={14}
                  style={{
                    position: 'absolute',
                    left: 11,
                    top: '50%',
                    transform: 'translateY(-50%)',
                    opacity: 0.55,
                    pointerEvents: 'none',
                  }}
                />
                <input
                  value={guideQuery}
                  onChange={(e) => setGuideQuery(e.target.value)}
                  placeholder={L('Cari panduan (MT5, API, Voice, CSV...)', 'Search guides (MT5, API, Voice, CSV...)')}
                  style={{ width: '100%', paddingLeft: 32, fontSize: 12.5 }}
                />
              </div>

              <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                {filteredGuides.length === 0 ? (
                  <div className="sm" style={{ textAlign: 'center', padding: '18px 8px', fontSize: 12 }}>
                    {L(
                      'Topik tidak ditemukan. Coba kata kunci lain atau langsung Chat Admin di bawah.',
                      'No matching topic. Try another keyword or start Admin Chat below.'
                    )}
                  </div>
                ) : (
                  filteredGuides.map((g) => {
                    const isOpen = openGuideId === g.id || Boolean(guideQuery.trim());
                    return (
                      <div key={g.id} className="guide-acc">
                        <button
                          type="button"
                          className="guide-acc-btn"
                          onClick={() => setOpenGuideId(isOpen && !guideQuery.trim() ? null : g.id)}
                        >
                          <span>{L(g.titleId, g.titleEn)}</span>
                          {isOpen ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
                        </button>
                        {isOpen && (
                          <div className="guide-acc-body">
                            <ol>
                              {(L('id', 'en') === 'id' ? g.stepsId : g.stepsEn).map((step, i) => (
                                <li key={i}>{step}</li>
                              ))}
                            </ol>
                            {g.route && (
                              <div style={{ marginTop: 8 }}>
                                <button
                                  type="button"
                                  className="btn sec"
                                  style={{ padding: '4px 10px', fontSize: 11.5 }}
                                  onClick={() => {
                                    closeSupport();
                                    navigate(g.route!);
                                  }}
                                >
                                  <span>{L(g.routeLabelId || 'Buka Halaman', g.routeLabelEn || 'Open Page')}</span>
                                  <ArrowRight size={12} />
                                </button>
                              </div>
                            )}
                          </div>
                        )}
                      </div>
                    );
                  })
                )}
              </div>

              {onboardWasDismissed && (
                <button
                  type="button"
                  className="btn sec"
                  style={{ width: '100%', justifyContent: 'center', fontSize: 12 }}
                  onClick={restoreOnboardingChecklist}
                >
                  <ListChecks size={14} />
                  <span>{L('Munculkan Checklist Awal di Dashboard', 'Restore Dashboard Quick Start Checklist')}</span>
                </button>
              )}

              <button
                type="button"
                className="btn y"
                style={{ width: '100%', justifyContent: 'center', fontSize: 12.5, marginTop: 2 }}
                onClick={() => setActiveTab('chat')}
              >
                <Headset size={14} />
                <span>{L('Masih butuh bantuan? Chat Admin', 'Still need help? Chat Admin')}</span>
                <ArrowRight size={13} />
              </button>
            </div>
          ) : (
            <>
          {showHistory && conversation?.threads && (
            <div className="support-history">
              <div className="row sp" style={{ marginBottom: 8 }}>
                <span className="lab">{L('RIWAYAT PERCAKAPAN', 'CONVERSATION HISTORY')}</span>
                <button
                  type="button"
                  className="btn sec"
                  style={{ padding: '4px 9px', fontSize: 11.5 }}
                  onClick={() => {
                    setComposeFresh(true);
                    setShowHistory(false);
                  }}
                >
                  <MessageSquarePlus size={13} /> {L('Topik Baru', 'New Topic')}
                </button>
              </div>
              <div className="support-history-list">
                {conversation.threads.map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    className={`support-history-item ${currentThread?.id === t.id && !composeFresh ? 'on' : ''}`}
                    onClick={() => {
                      setViewingThreadId(t.id);
                      setComposeFresh(false);
                      setShowHistory(false);
                    }}
                  >
                    <div className="row sp" style={{ gap: 6 }}>
                      <b style={{ fontSize: 12, textAlign: 'left' }}>{t.subject}</b>
                      <span className={`pill ${t.status === 'resolved' ? 'w' : ''}`} style={{ fontSize: 10 }}>
                        {t.status === 'resolved'
                          ? L('Selesai', 'Resolved')
                          : t.status === 'waiting_user'
                            ? L('Dibalas', 'Replied')
                            : L('Aktif', 'Open')}
                      </span>
                    </div>
                    <div className="sm" style={{ fontSize: 11, textAlign: 'left', marginTop: 3 }}>
                      {t.lastMessagePreview}
                    </div>
                  </button>
                ))}
              </div>
            </div>
          )}

          <div className="support-cat-bar">
            <span className="sm" style={{ fontSize: 11.5, whiteSpace: 'nowrap' }}>
              {L('Kategori', 'Category')}
            </span>
            <div style={{ flex: 1, minWidth: 0 }}>
              <GlassSelect
                value={category}
                options={categoryOptions}
                onChange={(val) => setCategory(val as SupportCategory)}
              />
            </div>
          </div>

          <div className="support-body">
            {!conversation ? (
              <div className="empty" style={{ padding: 36 }}>
                <Loader2 size={18} className="spin" />
              </div>
            ) : showFreshComposer || conversation.messages.length === 0 ? (
              <div className="support-empty">
                <div className="support-empty-ico">
                  <Headset size={22} />
                </div>
                <b style={{ fontSize: 14 }}>
                  {L('Chat Langsung ke Tim Admin RTJ', 'Direct Chat with RTJ Admin Team')}
                </b>
                <p className="sm" style={{ fontSize: 12, margin: '6px 0 0', lineHeight: 1.5 }}>
                  {L(
                    'Sampaikan kendala pembayaran, bug, akun, atau pertanyaan Anda di sini. Anda juga bisa melampirkan screenshot.',
                    'Report billing issues, bugs, account problems, or questions directly here. You can also attach screenshots.'
                  )}
                </p>
                <div className="row" style={{ gap: 6, marginTop: 10, fontSize: 11, opacity: 0.72 }}>
                  <Clock size={12} />
                  <span>{supportHours}</span>
                </div>
              </div>
            ) : (
              <>
                {isViewingResolved && (
                  <div className="support-resolved-note">
                    <CheckCircle2 size={14} />
                    <span>
                      {L(
                        'Percakapan ini telah ditandai selesai. Kirim pesan baru di bawah untuk membuka topik baru.',
                        'This conversation is marked resolved. Send a message below to start a new topic.'
                      )}
                    </span>
                  </div>
                )}
                {conversation.messages.map((m) => (
                  <div
                    key={m.id}
                    className={`support-msg ${m.senderRole === 'USER' ? 'me' : 'adm'}`}
                  >
                    <div className="support-msg-meta">
                      <span>
                        {m.senderRole === 'USER'
                          ? L('Anda', 'You')
                          : L('Tim Admin RTJ', 'RTJ Admin')}
                      </span>
                      <span>{formatTimeShort(m.createdAt)}</span>
                    </div>
                    {m.attachmentUrl && (
                      <button
                        type="button"
                        className="support-img-btn"
                        onClick={() => setLightboxUrl(m.attachmentUrl)}
                      >
                        <img src={m.attachmentUrl} alt="Lampiran support" />
                      </button>
                    )}
                    {m.body && <div className="support-msg-text">{m.body}</div>}
                  </div>
                ))}
                <div ref={messagesEndRef} />
              </>
            )}
          </div>

          {pendingImage && (
            <div className="support-attach-preview">
              <img src={pendingImage.previewUrl} alt="Preview" />
              <span className="sm" style={{ fontSize: 11.5, flex: 1 }}>
                {L('Screenshot siap dikirim', 'Screenshot ready to send')}
              </span>
              <button
                type="button"
                className="ib"
                onClick={() => setPendingImage(null)}
                aria-label={L('Hapus lampiran', 'Remove attachment')}
              >
                <X size={14} />
              </button>
            </div>
          )}

          <form className="support-foot" onSubmit={handleSend}>
            <input
              ref={fileInputRef}
              type="file"
              accept="image/*"
              style={{ display: 'none' }}
              onChange={(e) => void handleSelectImage(e.target.files?.[0])}
            />
            <button
              type="button"
              className="ib"
              disabled={uploadingImg || sending}
              title={L('Lampirkan screenshot', 'Attach screenshot')}
              onClick={() => fileInputRef.current?.click()}
            >
              {uploadingImg ? (
                <Loader2 size={16} className="spin" />
              ) : (
                <ImagePlus size={16} />
              )}
            </button>
            <textarea
              rows={1}
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.shiftKey) {
                  e.preventDefault();
                  void handleSend();
                }
              }}
              placeholder={
                isViewingResolved
                  ? L('Tulis topik baru ke admin...', 'Write a new topic to admin...')
                  : L('Tulis keluhan atau pertanyaan...', 'Type your issue or question...')
              }
              disabled={sending}
            />
            <button
              type="submit"
              className="btn y"
              style={{ padding: '8px 12px' }}
              disabled={sending || uploadingImg || (!draft.trim() && !pendingImage)}
              aria-label={L('Kirim pesan', 'Send message')}
            >
              {sending ? <Loader2 size={15} className="spin" /> : <Send size={15} />}
            </button>
          </form>
            </>
          )}
        </div>
      )}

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
