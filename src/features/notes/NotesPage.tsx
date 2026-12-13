import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import DOMPurify from 'dompurify';
import {
  Bold,
  CheckSquare,
  Edit3,
  FileText,
  Heading1,
  Heading2,
  ImagePlus,
  Italic,
  LayoutGrid,
  LayoutList,
  Link2,
  MessageSquare,
  Minus,
  Pin,
  PinOff,
  Plus,
  Search,
  Send,
  Tag,
  Trash2,
  Type,
  X,
} from 'lucide-react';
import { hasPlanAccess } from '@/core/calc/tradingMath';
import { useAppState } from '@/core/state/AppStateContext';
import { useAuthSession } from '@/core/state/AuthSessionContext';
import type { HybridNote } from '@/core/types/journal';
import { useTranslation } from '@/shared/i18n/useTranslation';
import { Modal } from '@/shared/ui/Modal';
import { useToast } from '@/shared/ui/ToastContext';
import { UpgradePromptBanner } from '@/shared/ui/UpgradePromptBanner';

const DEFAULT_TAGS = ['TP', 'SL', 'BE', 'REVIEW'] as const;

const tagTone = (t: string): string => {
  if (t === 'TP') return 'var(--gn)';
  if (t === 'SL') return 'var(--rd)';
  if (t === 'BE') return 'var(--blue)';
  if (t === 'REVIEW') return 'var(--yl)';
  return 'var(--mu)';
};

function escapeHtmlAttr(raw: string): string {
  return raw
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function htmlToPlainText(html: string): string {
  const safeHtml = DOMPurify.sanitize(html);
  const div = document.createElement('div');
  div.innerHTML = safeHtml.replace(/<br\s*\/?>|<\/(p|div|h1|h2|li)>/gi, ' $&');
  return (div.textContent || '').replace(/[\s\u200b]+/g, ' ').trim();
}

export const NotesPage: React.FC = () => {
  const {
    state,
    saveNote,
    deleteNote,
    togglePinNote,
    addNoteComment,
    deleteNoteComment,
    addCustomNoteTag,
    uploadImage,
    discardUploadedImage,
  } = useAppState();
  const { L, lang } = useTranslation();
  const { toast } = useToast();
  const { openCheckout } = useAuthSession();
  const hasPlus = hasPlanAccess(state.settings, 'plus');

  const [query, setQuery] = useState('');
  const sessionUploadedImgsRef = useRef<Set<string>>(new Set());
  const discardImageRef = useRef(discardUploadedImage);
  discardImageRef.current = discardUploadedImage;

  useEffect(() => {
    return () => {
      sessionUploadedImgsRef.current.forEach((url) => {
        discardImageRef.current(url);
      });
      sessionUploadedImgsRef.current.clear();
    };
  }, []);
  const [filterTags, setFilterTags] = useState<string[]>([]);
  const [sortBy, setSortBy] = useState<'active' | 'date'>('active');
  const [viewAs, setViewAs] = useState<'list' | 'gallery'>('list');
  const [tagMatch, setTagMatch] = useState<'some' | 'all'>('some');

  const [composer, setComposer] = useState<{
    id?: number;
    title: string;
    bodyHtml: string;
    tags: string[];
    imgs: string[];
  } | null>(null);
  const [linkInputOpen, setLinkInputOpen] = useState(false);
  const [linkUrl, setLinkUrl] = useState('https://');
  const [newTagText, setNewTagText] = useState('');
  const [openNoteId, setOpenNoteId] = useState<number | null>(null);
  const [confirmDelId, setConfirmDelId] = useState<number | null>(null);
  const [replyText, setReplyText] = useState('');
  const [lightbox, setLightbox] = useState<string | null>(null);
  const [searchParams, setSearchParams] = useSearchParams();

  const editorRef = useRef<HTMLDivElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const sym = searchParams.get('draftSym');
    if (!sym) return;
    const dir = searchParams.get('draftDir') || 'Buy';
    const pnl = Number(searchParams.get('draftPnl') || 0);
    const date = searchParams.get('draftDate') || '';
    const strat = searchParams.get('draftStrat') || '';
    const outcomeTag = pnl > 0 ? 'TP' : pnl < 0 ? 'SL' : 'BE';
    const preHtml = DOMPurify.sanitize(
      `<p><b>Review ${sym} (${dir}) · ${date}</b></p><p>Strategi: ${strat || '-'} · P&amp;L: ${pnl >= 0 ? '+' : ''}${pnl}</p><div class="td"><input type="checkbox" contenteditable="false"/><span>Eksekusi sesuai rule playbook?</span></div><div class="td"><input type="checkbox" contenteditable="false"/><span>Pelajaran utama dicatat</span></div>`
    );
    setComposer({
      title: `Review ${sym} ${dir} (${date})`,
      bodyHtml: preHtml,
      tags: [outcomeTag, 'REVIEW'],
      imgs: [],
    });
    setOpenNoteId(null);
    window.setTimeout(() => {
      if (editorRef.current) editorRef.current.innerHTML = preHtml;
    }, 30);
    setSearchParams({}, { replace: true });
  }, [searchParams, setSearchParams]);

  const allTags = useMemo(
    () => [...DEFAULT_TAGS, ...state.customNoteTags],
    [state.customNoteTags]
  );

  const filteredNotes = useMemo(() => {
    const q = query.trim().toLowerCase();
    let arr = state.notes.slice();
    if (q) {
      arr = arr.filter((n) =>
        `${n.title} ${n.body} ${n.tags.join(' ')}`.toLowerCase().includes(q)
      );
    }
    if (filterTags.length) {
      arr = arr.filter((n) =>
        tagMatch === 'all'
          ? filterTags.every((t) => n.tags.includes(t))
          : filterTags.some((t) => n.tags.includes(t))
      );
    }
    const sortField = sortBy === 'date' ? 'ts' : 'up';
    return arr.sort((a, b) => b.pin - a.pin || b[sortField] - a[sortField]);
  }, [state.notes, query, filterTags, tagMatch, sortBy]);

  const pinnedCount = useMemo(() => state.notes.filter((n) => n.pin).length, [state.notes]);
  const openedNote = state.notes.find((n) => n.id === openNoteId) || null;

  const agoText = (ts: number) => {
    const m = Math.round((Date.now() - ts) / 6e4);
    if (m < 1) return L('baru saja', 'just now');
    if (m < 60) return `${m}${L(' mnt lalu', 'm ago')}`;
    if (m < 1440) return `${Math.round(m / 60)}${L(' jam lalu', 'h ago')}`;
    return `${Math.round(m / 1440)}${L(' hari lalu', 'd ago')}`;
  };

  const openComposer = (initial?: HybridNote | string) => {
    if (typeof initial === 'object' && initial !== null) {
      setComposer({
        id: initial.id,
        title: initial.title,
        bodyHtml:
          initial.bodyHtml ||
          (initial.body ? `<p>${initial.body.replace(/\n/g, '<br/>')}</p>` : ''),
        tags: [...initial.tags],
        imgs: [...initial.imgs],
      });
      setOpenNoteId(null);
    } else {
      setComposer({
        title: typeof initial === 'string' ? initial : '',
        bodyHtml: '',
        tags: [],
        imgs: [],
      });
    }
    setLinkInputOpen(false);
    window.setTimeout(() => {
      if (editorRef.current) {
        editorRef.current.innerHTML =
          typeof initial === 'object' && initial !== null
            ? DOMPurify.sanitize(
                initial.bodyHtml ||
                  (initial.body ? `<p>${initial.body.replace(/\n/g, '<br/>')}</p>` : '')
              )
            : '';
      }
    }, 20);
  };

  const execFmt = (cmd: 'p' | 'h1' | 'h2' | 'b' | 'i' | 'ul' | 'hr' | 'td') => {
    const el = editorRef.current;
    if (!el) return;
    el.focus();
    if (cmd === 'b') document.execCommand('bold');
    else if (cmd === 'i') document.execCommand('italic');
    else if (cmd === 'ul') document.execCommand('insertUnorderedList');
    else if (cmd === 'hr') document.execCommand('insertHorizontalRule');
    else if (cmd === 'p') document.execCommand('formatBlock', false, 'p');
    else if (cmd === 'h1' || cmd === 'h2') {
      const cur = String(document.queryCommandValue('formatBlock')).toLowerCase();
      document.execCommand('formatBlock', false, cur === cmd ? 'p' : cmd);
    } else if (cmd === 'td') {
      const html = `<div class="td"><input type="checkbox" contenteditable="false"/><span>To-do item</span></div><p><br/></p>`;
      document.execCommand('insertHTML', false, html);
    }
  };

  const insertLinkUrl = () => {
    let url = linkUrl.trim();
    if (!url || url === 'https://') return;
    if (!/^[a-z][a-z0-9+.-]*:/i.test(url)) url = `https://${url}`;
    if (!/^(https?:|mailto:)/i.test(url)) {
      toast(L('Link tidak valid', 'Invalid link'), 'err');
      return;
    }
    const el = editorRef.current;
    if (!el) return;
    el.focus();
    const sel = window.getSelection()?.toString().trim();
    if (sel) {
      document.execCommand('createLink', false, url);
    } else {
      const safeUrl = escapeHtmlAttr(url);
      document.execCommand(
        'insertHTML',
        false,
        `<a href="${safeUrl}" target="_blank" rel="noopener noreferrer">${safeUrl}</a>&nbsp;`
      );
    }
    setLinkUrl('https://');
    setLinkInputOpen(false);
  };

  const handleSaveComposer = () => {
    if (!composer) return;
    const rawHtml = editorRef.current ? editorRef.current.innerHTML : composer.bodyHtml;
    const cleanHtml = DOMPurify.sanitize(rawHtml);
    const plain = htmlToPlainText(cleanHtml);
    let title = composer.title.trim();
    if (!title && !plain && !composer.imgs.length) {
      return toast(L('Isi judul atau catatan dulu', 'Write a title or note first'), 'err');
    }
    if (!title) title = plain.slice(0, 60) || L('Catatan gambar', 'Image note');

    sessionUploadedImgsRef.current.clear();
    saveNote({
      id: composer.id,
      title,
      body: plain,
      bodyHtml: cleanHtml,
      tags: composer.tags,
      imgs: composer.imgs,
    });
    setComposer(null);
    setQuery('');
    toast(composer.id ? L('Catatan diperbarui', 'Note updated') : L('Catatan ditambahkan', 'Note added'));
  };

  const toggleFilterTag = (t: string) => {
    setFilterTags((prev) => (prev.includes(t) ? prev.filter((x) => x !== t) : [...prev, t]));
  };

  const renderTagPill = (t: string, onClick?: () => void, active = false) => (
    <button
      key={t}
      type={onClick ? 'button' : 'button'}
      className={`ntc-v2 ${active ? 'on' : ''}`}
      style={{ '--tc': tagTone(t) } as React.CSSProperties}
      onClick={onClick}
    >
      <i className="ntc-dot" />
      <span>{t}</span>
    </button>
  );

  return (
    <div className="notes-wrap">
      {/* Editorial Top Bar */}
      <div className="notes-head">
        <div>
          <h2 className="notes-h2">
            {L('Catatan & Playbook Trading', 'Trading Notes & Playbooks')}
          </h2>
          <div className="sm">
            {state.notes.length} {L('catatan', 'notes')}
            {pinnedCount > 0 ? ` · ${pinnedCount} ${L('disematkan', 'pinned')}` : ''}
          </div>
        </div>
        <div className="row" style={{ gap: 8 }}>
          <div className="seg">
            <button
              type="button"
              className={sortBy === 'active' ? 'on' : ''}
              onClick={() => setSortBy('active')}
            >
              {L('Terbaru', 'Recent')}
            </button>
            <button
              type="button"
              className={sortBy === 'date' ? 'on' : ''}
              onClick={() => setSortBy('date')}
            >
              {L('Dibuat', 'Created')}
            </button>
          </div>
          <div className="seg">
            <button
              type="button"
              className={viewAs === 'list' ? 'on' : ''}
              onClick={() => setViewAs('list')}
              title="List view"
            >
              <LayoutList size={15} />
            </button>
            <button
              type="button"
              className={viewAs === 'gallery' ? 'on' : ''}
              onClick={() => setViewAs('gallery')}
              title="Grid view"
            >
              <LayoutGrid size={15} />
            </button>
          </div>
          <button type="button" className="btn y" onClick={() => openComposer('')}>
            <Plus size={16} /> {L('Catatan Baru', 'New Note')}
          </button>
        </div>
      </div>

      {/* Search & Tag Filter Strip */}
      <div className="card notes-controls">
        <div className="nbar-v2">
          <Search size={17} style={{ color: 'var(--mu)', flex: 'none' }} />
          <input
            value={query}
            placeholder={L('Cari judul, strategi, tag, atau tekan Enter untuk buat baru…', 'Search title, strategy, tags, or press Enter to create…')}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !composer && query.trim()) openComposer(query.trim());
            }}
          />
          {query && (
            <button type="button" className="ib" onClick={() => setQuery('')} aria-label="Clear">
              <X size={14} />
            </button>
          )}
        </div>

        <div className="nflt" style={{ marginBottom: 0 }}>
          {allTags.map((t) => renderTagPill(t, () => toggleFilterTag(t), filterTags.includes(t)))}
          {filterTags.length > 1 && (
            <button
              type="button"
              className="chip"
              style={{ minHeight: 30, padding: '3px 10px', fontSize: 12 }}
              onClick={() => setTagMatch((m) => (m === 'some' ? 'all' : 'some'))}
            >
              {tagMatch === 'all' ? L('Cocok: Semua', 'Match: All') : L('Cocok: Sebagian', 'Match: Any')}
            </button>
          )}
          {filterTags.length > 0 && (
            <button
              type="button"
              className="chip"
              style={{ minHeight: 30, padding: '3px 10px', fontSize: 12 }}
              onClick={() => setFilterTags([])}
            >
              {L('Reset tag', 'Reset tags')} ×
            </button>
          )}
        </div>
      </div>

      {/* Rich Composer Card */}
      {composer && (
        <div className="card ncomp-v2">
          <div className="row sp" style={{ marginBottom: 10 }}>
            <span className="lab gn">
              {composer.id ? L('Edit Catatan', 'Edit Note') : L('Catatan Baru', 'New Note')}
            </span>
            <button type="button" className="ib" onClick={() => setComposer(null)} aria-label="Close composer">
              <X size={15} />
            </button>
          </div>

          <input
            className="nti-v2"
            maxLength={140}
            placeholder={L('Judul catatan atau evaluasi setup…', 'Note title or setup review…')}
            value={composer.title}
            onChange={(e) => setComposer((p) => (p ? { ...p, title: e.target.value } : p))}
          />

          <div className="ntool-v2">
            <button type="button" title="Paragraph" onMouseDown={(e) => e.preventDefault()} onClick={() => execFmt('p')}>
              <Type size={15} />
            </button>
            <button type="button" title="Heading 1" onMouseDown={(e) => e.preventDefault()} onClick={() => execFmt('h1')}>
              <Heading1 size={15} />
            </button>
            <button type="button" title="Heading 2" onMouseDown={(e) => e.preventDefault()} onClick={() => execFmt('h2')}>
              <Heading2 size={15} />
            </button>
            <i />
            <button type="button" title="Bold" onMouseDown={(e) => e.preventDefault()} onClick={() => execFmt('b')}>
              <Bold size={15} />
            </button>
            <button type="button" title="Italic" onMouseDown={(e) => e.preventDefault()} onClick={() => execFmt('i')}>
              <Italic size={15} />
            </button>
            <i />
            <button type="button" title="Bullet List" onMouseDown={(e) => e.preventDefault()} onClick={() => execFmt('ul')}>
              <LayoutList size={15} />
            </button>
            <button type="button" title="Checklist To-do" onMouseDown={(e) => e.preventDefault()} onClick={() => execFmt('td')}>
              <CheckSquare size={15} />
            </button>
            <button type="button" title="Divider" onMouseDown={(e) => e.preventDefault()} onClick={() => execFmt('hr')}>
              <Minus size={15} />
            </button>
            <i />
            <button
              type="button"
              title="Insert Link"
              className={linkInputOpen ? 'on' : ''}
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => setLinkInputOpen((v) => !v)}
            >
              <Link2 size={15} />
            </button>
          </div>

          {linkInputOpen && (
            <div className="row" style={{ gap: 8, marginBottom: 10 }}>
              <input
                value={linkUrl}
                onChange={(e) => setLinkUrl(e.target.value)}
                placeholder="https://tradingview.com/..."
                style={{ flex: 1, padding: '8px 10px' }}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    insertLinkUrl();
                  }
                }}
              />
              <button type="button" className="btn sec" style={{ padding: '8px 12px', fontSize: 12 }} onClick={insertLinkUrl}>
                {L('Sisipkan', 'Insert')}
              </button>
            </div>
          )}

          <div
            ref={editorRef}
            className="nx nx-v2"
            contentEditable
            suppressContentEditableWarning
            data-ph={L(
              'Tulis analisis, checklist trading, pelajaran psikologi, atau tempel gambar (Ctrl+V)…',
              'Write analysis, trading checklist, psychology lessons, or paste chart screenshots (Ctrl+V)…'
            )}
            onPaste={(e) => {
              const files = Array.from(e.clipboardData?.files || []).filter((f) =>
                f.type.startsWith('image/')
              );
              if (files.length) {
                e.preventDefault();
                if (!hasPlus) {
                  toast(
                    L(
                      'Lampiran gambar pada Hybrid Notes tersedia di paket Plus & Pro.',
                      'Image attachments in Hybrid Notes require Plus or Pro plan.'
                    ),
                    'err'
                  );
                  openCheckout('plus', 'month');
                  return;
                }
                files.forEach((f) => {
                  void uploadImage(f, { maxDim: 1100, quality: 0.78 })
                    .then((url) => {
                      sessionUploadedImgsRef.current.add(url);
                      setComposer((p) => (p ? { ...p, imgs: [...p.imgs, url] } : p));
                    })
                    .catch((err) =>
                      toast(err instanceof Error ? err.message : 'Upload gagal', 'err')
                    );
                });
              }
            }}
          />

          {composer.imgs.length > 0 && (
            <div className="thm" style={{ marginTop: 10 }}>
              {composer.imgs.map((s, i) => (
                <div key={i}>
                  <img src={s} alt="" />
                  <button
                    type="button"
                    className="ib"
                    onClick={() => {
                      if (sessionUploadedImgsRef.current.has(s)) {
                        sessionUploadedImgsRef.current.delete(s);
                        discardUploadedImage(s);
                      }
                      setComposer((p) =>
                        p ? { ...p, imgs: p.imgs.filter((_, idx) => idx !== i) } : p
                      );
                    }}
                  >
                    <X size={13} />
                  </button>
                </div>
              ))}
            </div>
          )}

          <div className="ntags" style={{ marginTop: 14 }}>
            <Tag size={14} style={{ color: 'var(--mu)' }} />
            {allTags.map((t) =>
              renderTagPill(
                t,
                () => {
                  const alreadyOn = composer.tags.includes(t);
                  if (!alreadyOn && !hasPlus) {
                    toast(
                      L(
                        'Tag pada Hybrid Notes tersedia di paket Plus & Pro.',
                        'Tags in Hybrid Notes require Plus or Pro plan.'
                      ),
                      'err'
                    );
                    openCheckout('plus', 'month');
                    return;
                  }
                  setComposer((p) =>
                    p
                      ? {
                          ...p,
                          tags: p.tags.includes(t)
                            ? p.tags.filter((x) => x !== t)
                            : [...p.tags, t],
                        }
                      : p
                  );
                },
                composer.tags.includes(t)
              )
            )}
            <input
              className="ntn"
              placeholder={
                hasPlus
                  ? `+ ${L('tag baru', 'new tag')}`
                  : L('Tag (Plus)', 'Tags (Plus)')
              }
              value={newTagText}
              onChange={(e) => setNewTagText(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  if (!hasPlus) {
                    openCheckout('plus', 'month');
                    return;
                  }
                  const v = newTagText.trim().slice(0, 20);
                  if (!v) return;
                  addCustomNoteTag(v);
                  setComposer((p) =>
                    p && !p.tags.includes(v) ? { ...p, tags: [...p.tags, v] } : p
                  );
                  setNewTagText('');
                }
              }}
            />
          </div>

          {!hasPlus && (
            <div style={{ marginTop: 10 }}>
              <UpgradePromptBanner
                requiredPlan="plus"
                compact
                title={L('Mode Catatan Teks (Paket Free)', 'Text Notes Mode (Free Plan)')}
                description={L(
                  'Catatan teks & to-do checklist tetap gratis. Upgrade ke Plus untuk melampirkan gambar dan menambahkan tag.',
                  'Text notes & to-do checklists are free. Upgrade to Plus for image attachments and tags.'
                )}
              />
            </div>
          )}

          <div className="row sp" style={{ marginTop: 14, paddingTop: 12, borderTop: '1px solid var(--bd)' }}>
            <button
              type="button"
              className="btn sec"
              style={{ padding: '8px 14px', fontSize: 13 }}
              onClick={() => {
                if (!hasPlus) {
                  toast(
                    L(
                      'Lampiran gambar pada Hybrid Notes tersedia di paket Plus & Pro.',
                      'Image attachments in Hybrid Notes require Plus or Pro plan.'
                    ),
                    'err'
                  );
                  openCheckout('plus', 'month');
                  return;
                }
                fileRef.current?.click();
              }}
            >
              <ImagePlus size={15} />{' '}
              {hasPlus
                ? L('Lampirkan Gambar', 'Attach Image')
                : L('Lampirkan Gambar · Plus', 'Attach Image · Plus')}
            </button>
            <input
              ref={fileRef}
              type="file"
              accept="image/*"
              multiple
              hidden
              onChange={(e) => {
                const fl = e.target.files;
                if (fl) {
                  Array.from(fl).forEach((f) => {
                    void uploadImage(f, { maxDim: 1100, quality: 0.78 })
                      .then((url) => {
                        sessionUploadedImgsRef.current.add(url);
                        setComposer((p) => (p ? { ...p, imgs: [...p.imgs, url] } : p));
                      })
                      .catch((err) =>
                        toast(err instanceof Error ? err.message : 'Upload gagal', 'err')
                      );
                  });
                }
                e.target.value = '';
              }}
            />
            <div className="row" style={{ gap: 8 }}>
              <button
                type="button"
                className="btn sec"
                style={{ padding: '8px 14px', fontSize: 13 }}
                onClick={() => {
                  sessionUploadedImgsRef.current.forEach((url) => {
                    discardUploadedImage(url);
                  });
                  sessionUploadedImgsRef.current.clear();
                  setComposer(null);
                }}
              >
                {L('Batal', 'Cancel')}
              </button>
              <button type="button" className="btn y" onClick={handleSaveComposer}>
                <Send size={14} /> {composer.id ? L('Simpan Perubahan', 'Save Note') : L('Publikasikan', 'Save Note')}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Notes Feed */}
      {!filteredNotes.length ? (
        <div className="empty card">
          <FileText size={32} style={{ color: 'var(--mu)', marginBottom: 8 }} />
          <p style={{ margin: '0 0 14px' }}>
            {L(
              'Belum ada catatan trading yang cocok. Mulai dokumentasikan setup dan refleksi Anda.',
              'No matching trading notes yet. Start documenting your setups and reflections.'
            )}
          </p>
          <button type="button" className="btn y" onClick={() => openComposer('')}>
            <Plus size={16} /> {L('Buat Catatan Pertama', 'Create First Note')}
          </button>
        </div>
      ) : viewAs === 'gallery' ? (
        <div className="ngal-v2">
          {filteredNotes.map((n) => {
            const leadTone = n.tags[0] ? tagTone(n.tags[0]) : 'var(--gn)';
            return (
              <div
                key={n.id}
                className="card ngc-v2"
                style={{ '--accent': leadTone } as React.CSSProperties}
                onClick={() => {
                  setConfirmDelId(null);
                  setOpenNoteId(n.id);
                }}
              >
                {n.imgs[0] ? (
                  <img className="ngi" src={n.imgs[0]} alt="" loading="lazy" />
                ) : (
                  <div className="ngi-hero">
                    <span className="ngi-icon">
                      <FileText size={18} />
                    </span>
                    <p className="sm" style={{ margin: 0, lineHeight: 1.5 }}>
                      {(n.body || n.title || '').slice(0, 95)}
                    </p>
                  </div>
                )}
                <div className="ngb">
                  <div className="ntags">
                    {!!n.pin && (
                      <span className="ntg-pin">
                        <Pin size={11} />
                      </span>
                    )}
                    {n.tags.map((t) => (
                      <span
                        key={t}
                        className="ntg-v2"
                        style={{ '--tc': tagTone(t) } as React.CSSProperties}
                      >
                        <i />
                        {t}
                      </span>
                    ))}
                  </div>
                  <div className="ntt-v2">{n.title || L('Tanpa judul', 'Untitled')}</div>
                  <div className="nmt-v2">
                    <span>
                      <MessageSquare size={12} /> {n.cm.length}
                    </span>
                    <span>{agoText(n.ts)}</span>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        <div className="nlist-v2">
          {filteredNotes.map((n) => {
            const leadTone = n.tags[0] ? tagTone(n.tags[0]) : 'var(--mu)';
            return (
              <div
                key={n.id}
                className="card npost-v2"
                style={{ '--accent': leadTone } as React.CSSProperties}
                onClick={() => {
                  setConfirmDelId(null);
                  setOpenNoteId(n.id);
                }}
              >
                <div className="nmain">
                  <div className="row sp" style={{ marginBottom: 6 }}>
                    <div className="ntags" style={{ margin: 0 }}>
                      {!!n.pin && (
                        <span className="ntg-pin">
                          <Pin size={11} /> {L('Disematkan', 'Pinned')}
                        </span>
                      )}
                      {n.tags.map((t) => (
                        <span
                          key={t}
                          className="ntg-v2"
                          style={{ '--tc': tagTone(t) } as React.CSSProperties}
                        >
                          <i />
                          {t}
                        </span>
                      ))}
                    </div>
                    <span className="sm" style={{ fontSize: 12 }}>
                      {agoText(n.ts)}
                      {n.up > n.ts + 1000 ? ` · ${L('diperbarui', 'edited')}` : ''}
                    </span>
                  </div>
                  <div className="ntt-v2">{n.title || L('Tanpa judul', 'Untitled')}</div>
                  {n.body && <div className="nbd">{n.body.slice(0, 220)}</div>}
                  <div className="nmt-v2" style={{ marginTop: 10 }}>
                    <span>
                      <MessageSquare size={12} /> {n.cm.length} {L('balasan', 'replies')}
                    </span>
                    {n.imgs.length > 0 && (
                      <span>
                        <ImagePlus size={12} /> {n.imgs.length} {L('gambar', 'images')}
                      </span>
                    )}
                  </div>
                </div>
                {n.imgs[0] && <img className="nth" src={n.imgs[0]} alt="" loading="lazy" />}
              </div>
            );
          })}
        </div>
      )}

      {/* Note Detail Modal */}
      <Modal
        open={openedNote !== null && !lightbox}
        onClose={() => {
          setConfirmDelId(null);
          setOpenNoteId(null);
        }}
        size="wide"
      >
        {openedNote && (
          <div>
            <div className="row sp" style={{ marginBottom: 10, flexWrap: 'nowrap' }}>
              <div className="ntags" style={{ margin: 0 }}>
                {!!openedNote.pin && (
                  <span className="ntg-pin">
                    <Pin size={11} /> {L('Disematkan', 'Pinned')}
                  </span>
                )}
                {openedNote.tags.map((t) => (
                  <span
                    key={t}
                    className="ntg-v2"
                    style={{ '--tc': tagTone(t) } as React.CSSProperties}
                  >
                    <i />
                    {t}
                  </span>
                ))}
              </div>
              <button
                type="button"
                className="ib"
                onClick={() => {
                  setConfirmDelId(null);
                  setOpenNoteId(null);
                }}
              >
                <X size={16} />
              </button>
            </div>

            <h2 className="notes-modal-h2">{openedNote.title}</h2>
            <div className="sm" style={{ marginBottom: 14 }}>
              {new Date(openedNote.ts).toLocaleString(lang === 'en' ? 'en-US' : 'id-ID')}
            </div>

            {openedNote.bodyHtml ? (
              <div
                className="nx"
                style={{ minHeight: 'auto', paddingBottom: 12 }}
                dangerouslySetInnerHTML={{ __html: DOMPurify.sanitize(openedNote.bodyHtml) }}
                onChange={(e) => {
                  const target = e.target as HTMLInputElement;
                  if (target.type === 'checkbox') {
                    if (target.checked) target.setAttribute('checked', '');
                    else target.removeAttribute('checked');
                    target.parentElement?.classList.toggle('dn', target.checked);
                    const container = e.currentTarget;
                    saveNote({ id: openedNote.id, bodyHtml: container.innerHTML });
                  }
                }}
              />
            ) : openedNote.body ? (
              <div className="ndb">{openedNote.body}</div>
            ) : null}

            {openedNote.imgs.length > 0 && (
              <div className="ndi">
                {openedNote.imgs.map((src, i) => (
                  <img key={i} src={src} alt="" onClick={() => setLightbox(src)} />
                ))}
              </div>
            )}

            <div className="row sp" style={{ margin: '16px 0', padding: '12px 0', borderTop: '1px solid var(--bd)', borderBottom: '1px solid var(--bd)' }}>
              <div className="row" style={{ gap: 8 }}>
                <button
                  type="button"
                  className="btn sec"
                  style={{ padding: '7px 14px', fontSize: 13 }}
                  onClick={() => openComposer(openedNote)}
                >
                  <Edit3 size={14} /> Edit
                </button>
                <button
                  type="button"
                  className="btn sec"
                  style={{ padding: '7px 14px', fontSize: 13 }}
                  onClick={() => togglePinNote(openedNote.id)}
                >
                  {openedNote.pin ? <PinOff size={14} /> : <Pin size={14} />}
                  {openedNote.pin ? L('Lepas Sematan', 'Unpin') : L('Sematkan', 'Pin')}
                </button>
              </div>
              {confirmDelId === openedNote.id ? (
                <div className="row" style={{ gap: 6 }}>
                  <button
                    type="button"
                    className="btn dg"
                    style={{ padding: '7px 12px', fontSize: 12.5 }}
                    onClick={() => {
                      deleteNote(openedNote.id);
                      setConfirmDelId(null);
                      setOpenNoteId(null);
                      toast(L('Catatan dihapus', 'Note deleted'));
                    }}
                  >
                    {L('Ya, Hapus', 'Confirm Delete')}
                  </button>
                  <button
                    type="button"
                    className="btn sec"
                    style={{ padding: '7px 10px', fontSize: 12.5 }}
                    onClick={() => setConfirmDelId(null)}
                  >
                    {L('Batal', 'Cancel')}
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  className="btn sec"
                  style={{ padding: '7px 12px', fontSize: 13, color: 'var(--rd)' }}
                  onClick={() => setConfirmDelId(openedNote.id)}
                >
                  <Trash2 size={14} /> {L('Hapus', 'Delete')}
                </button>
              )}
            </div>

            <div className="lab" style={{ marginBottom: 8 }}>
              {L('Balasan & Evaluasi', 'Replies & Follow-ups')} · {openedNote.cm.length}
            </div>
            {openedNote.cm.map((c, idx) => (
              <div key={idx} className="ncm">
                <div>{c.t}</div>
                <div className="row sp" style={{ marginTop: 4 }}>
                  <span className="sm" style={{ fontSize: 11.5 }}>{agoText(c.ts)}</span>
                  <button
                    type="button"
                    className="ib"
                    onClick={() => deleteNoteComment(openedNote.id, idx)}
                  >
                    <X size={13} />
                  </button>
                </div>
              </div>
            ))}
            <div className="row" style={{ flexWrap: 'nowrap', marginTop: 10 }}>
              <input
                className="ntn"
                style={{ flex: 1, width: 'auto', borderRadius: 12, padding: '9px 12px', borderStyle: 'solid' }}
                placeholder={L('Tulis catatan lanjutan atau balasan…', 'Write follow-up reply…')}
                value={replyText}
                onChange={(e) => setReplyText(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && replyText.trim()) {
                    addNoteComment(openedNote.id, replyText.trim());
                    setReplyText('');
                  }
                }}
              />
              <button
                type="button"
                className="btn y"
                style={{ padding: '9px 14px' }}
                onClick={() => {
                  if (!replyText.trim()) return;
                  addNoteComment(openedNote.id, replyText.trim());
                  setReplyText('');
                }}
              >
                <Send size={14} /> {L('Kirim', 'Send')}
              </button>
            </div>
          </div>
        )}
      </Modal>

      <Modal open={lightbox !== null} onClose={() => setLightbox(null)} size="wide">
        {lightbox && (
          <div>
            <div className="row sp" style={{ marginBottom: 10 }}>
              <span />
              <button type="button" className="ib" onClick={() => setLightbox(null)}>
                <X size={16} />
              </button>
            </div>
            <img src={lightbox} alt="" style={{ width: '100%', borderRadius: 12 }} />
          </div>
        )}
      </Modal>
    </div>
  );
};
