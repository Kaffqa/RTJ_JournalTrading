import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { Check, CheckCircle2, Keyboard, Mic, Square, Upload, X } from 'lucide-react';
import {
  buildRiskAlerts,
  calcPlannedRR,
  formatMoneySigned,
  FREE_STRATEGY_LIMIT,
  groupTradesByStrategy,
  hasPlanAccess,
  todayIso,
} from '@/core/calc/tradingMath';
import { parseVoiceTradeTranscript, type ParsedVoiceTrade } from '@/core/calc/voiceParser';
import { useAppState } from '@/core/state/AppStateContext';
import { useAuthSession } from '@/core/state/AuthSessionContext';
import type { CustomChipStore, ProTradeFields, Trade } from '@/core/types/journal';
import { useTranslation } from '@/shared/i18n/useTranslation';
import { SymbolPicker } from '@/shared/symbols/SymbolBadge';
import { launchConfetti } from '@/shared/ui/Confetti';
import { GlassSelect } from '@/shared/ui/GlassSelect';
import { Modal } from '@/shared/ui/Modal';
import { InfoTip } from '@/shared/ui/Primitives';
import { useToast } from '@/shared/ui/ToastContext';

const CHIP_DEFAULTS: Record<keyof CustomChipStore, string[]> = {
  ex: ['Target hit', 'Stop loss', 'Break even', 'Time stop', 'Manual exit'],
  pb: ['Reversal', 'Continuation', 'Retracement', 'Manipulation'],
  lq: ['Liquidity sweep', 'Equal highs', 'Equal lows', 'Session liquidity', 'Major high', 'Major low'],
  cf: ['FVG', 'Order block', 'Breaker', 'Equilibrium', 'Imbalance', 'Liquidity sweep'],
  cm: ['iFVG', 'Market structure shift', 'Retest', 'Rejection'],
  bn: ['SMT', 'CISD', 'Displacement'],
  ps: ['Patient', 'Disciplined', 'Focused', 'Calm', 'Confident', 'Rule-Following', 'Selective', 'Prepared'],
  ng: ['Fomo', 'Revenge', 'Overconfident', 'Impatient', 'Fearful', 'Greedy', 'Distracted', 'Frustrated', 'Anxious'],
};

const GRADES = ['A+', 'A', 'B', 'C', 'D', 'E'];
const GRADE_DESC: Record<string, [string, string]> = {
  'A+': ['Setup sempurna: semua rules terpenuhi, eksekusi bersih.', 'Perfect setup: every rule met, clean execution.'],
  A: ['Setup sangat bagus, hanya kekurangan minor.', 'Very good setup, only minor flaws.'],
  B: ['Setup bagus, ada beberapa konfirmasi yang kurang.', 'Good setup, a few confirmations missing.'],
  C: ['Setup cukup / rata-rata, masih bisa diterima.', 'Average setup, still acceptable.'],
  D: ['Setup lemah, melanggar sebagian rules.', 'Weak setup, broke some of your rules.'],
  E: ['Setup buruk / tidak sesuai plan, hindari di masa depan.', 'Poor setup / off plan, avoid in the future.'],
  F: ['Grade lama (F), pilih A+ sampai E.', 'Legacy grade (F), pick A+ to E.'],
};

interface FormState {
  sym: string;
  dir: 'Buy' | 'Sell';
  date: string;
  entry: string;
  exit: string;
  sl: string;
  tp: string;
  pnl: string;
  rr: string;
  lot: string;
  sess: string;
  emo: string;
  strat: string;
  notes: string;
  imgs: string[];
  f: ProTradeFields;
}

export const TradeFormPage: React.FC = () => {
  const {
    state,
    activeAccount,
    trades,
    addOrUpdateTrade,
    deleteTrade,
    addCustomChip,
    uploadImage,
    discardUploadedImage,
  } = useAppState();
  const { L } = useTranslation();
  const { toast } = useToast();
  const { openCheckout } = useAuthSession();
  const navigate = useNavigate();
  const hasPlus = hasPlanAccess(state.settings, 'plus');
  const hasPro = hasPlanAccess(state.settings, 'pro');
  const [searchParams] = useSearchParams();
  const editIdParam = searchParams.get('edit');
  const editId = editIdParam ? Number(editIdParam) : null;

  const [mode, setMode] = useState<'basic' | 'pro'>('basic');
  const [picTab, setPicTab] = useState<'up' | 'link'>('up');
  const [picUrl, setPicUrl] = useState('');
  const [basicTagInput, setBasicTagInput] = useState('');
  const [basicTags, setBasicTags] = useState<string[]>([]);
  const [customInputs, setCustomInputs] = useState<Record<string, string>>({});
  const [isRecording, setIsRecording] = useState(false);
  const [liveTranscript, setLiveTranscript] = useState('');
  const [voicePreview, setVoicePreview] = useState<ParsedVoiceTrade | null>(null);
  const [voiceFallbackOpen, setVoiceFallbackOpen] = useState(false);
  const [voiceFallbackText, setVoiceFallbackText] = useState(
    'Buy emas satu lot di dua ribu tujuh ratus lima puluh tp dua ribu delapan ratus sl dua ribu tujuh ratus empat puluh profit seratus lima puluh dollar'
  );
  const [symError, setSymError] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const symInputRef = useRef<HTMLInputElement>(null);
  const recognitionRef = useRef<SpeechRecognition | null>(null);
  const initializedTargetRef = useRef<string | null>(null);
  const sessionUploadedImgsRef = useRef<Set<string>>(new Set());
  const discardImageRef = useRef(discardUploadedImage);
  discardImageRef.current = discardUploadedImage;

  const emptyForm = useCallback(
    (): FormState => ({
      sym: '',
      dir: state.settings.dir,
      date: todayIso(),
      entry: '',
      exit: '',
      sl: '',
      tp: '',
      pnl: '',
      rr: '',
      lot: '',
      sess: state.settings.sess,
      emo: state.settings.emo,
      strat: '',
      notes: '',
      imgs: [],
      f: {},
    }),
    [state.settings.dir, state.settings.sess, state.settings.emo]
  );

  const [form, setForm] = useState<FormState>(emptyForm);

  const plannedRr = useMemo(
    () => calcPlannedRR(form.entry, form.sl, form.tp),
    [form.entry, form.sl, form.tp]
  );

  useEffect(() => {
    const target = editId ? trades.find((t) => t.id === editId) : undefined;
    const targetKey = editId ? `edit:${editId}:${target ? 'found' : 'missing'}` : 'new';
    if (initializedTargetRef.current === targetKey) return;
    initializedTargetRef.current = targetKey;

    if (target) {
      const imgs = target.imgs?.length ? target.imgs : target.shot ? [target.shot] : [];
      setForm({
        sym: target.sym,
        dir: target.dir,
        date: target.date,
        entry: target.entry === '–' ? '' : String(target.entry),
        exit: target.exit === '–' ? '' : String(target.exit),
        sl: target.sl === '–' ? '' : String(target.sl),
        tp: target.tp === '–' ? '' : String(target.tp),
        pnl: String(target.pnl),
        rr: String(target.rr),
        lot: String(target.lot),
        sess: target.sess,
        emo: target.emo,
        strat: target.strat === 'Unassigned' ? '' : target.strat,
        notes: target.note || '',
        imgs: [...imgs],
        f: target.f || {},
      });
      setBasicTags([...(target.conf || [])]);
      return;
    }

    setForm(emptyForm());
    setBasicTags([]);
  }, [editId, trades, emptyForm]);

  useEffect(() => {
    return () => {
      sessionUploadedImgsRef.current.forEach((url) => {
        discardImageRef.current(url);
      });
      sessionUploadedImgsRef.current.clear();
    };
  }, []);

  // Clipboard paste screenshot listener
  useEffect(() => {
    const onPaste = (e: ClipboardEvent) => {
      const item = Array.from(e.clipboardData?.items || []).find((i) => i.type.startsWith('image/'));
      if (!item) return;
      const f = item.getAsFile();
      if (!f) return;
      void uploadImage(f, { maxDim: 1100, quality: 0.78 })
        .then((url) => {
          sessionUploadedImgsRef.current.add(url);
          setForm((prev) => ({ ...prev, imgs: [...prev.imgs, url] }));
        })
        .catch((err) => toast(err instanceof Error ? err.message : 'Upload gagal', 'err'));
    };
    document.addEventListener('paste', onPaste);
    return () => document.removeEventListener('paste', onPaste);
  }, [uploadImage, toast]);

  const strategiesList = useMemo(() => groupTradesByStrategy(trades).map((g) => g.n), [trades]);

  const chipOptions = (k: keyof CustomChipStore) => [
    ...CHIP_DEFAULTS[k],
    ...(state.customChips[k] || []),
  ];

  const toggleProSingle = (key: keyof ProTradeFields, val: string) => {
    setForm((prev) => ({
      ...prev,
      f: { ...prev.f, [key]: prev.f[key] === val ? '' : val },
    }));
  };

  const toggleProMulti = (key: keyof ProTradeFields, val: string) => {
    setForm((prev) => {
      const cur = (prev.f[key] as string[]) || [];
      const next = cur.includes(val) ? cur.filter((x) => x !== val) : [...cur, val];
      return { ...prev, f: { ...prev.f, [key]: next } };
    });
  };

  const handleAddCustomChip = (fieldKey: keyof ProTradeFields, storeKey: keyof CustomChipStore, multi: boolean) => {
    const val = (customInputs[fieldKey] || '').trim();
    if (!val) return;
    addCustomChip(storeKey, val);
    if (multi) {
      setForm((prev) => {
        const cur = (prev.f[fieldKey] as string[]) || [];
        return cur.includes(val) ? prev : { ...prev, f: { ...prev.f, [fieldKey]: [...cur, val] } };
      });
    } else {
      setForm((prev) => ({ ...prev, f: { ...prev.f, [fieldKey]: val } }));
    }
    setCustomInputs((prev) => ({ ...prev, [fieldKey]: '' }));
  };

  const handleFiles = (fileList: FileList | null) => {
    if (!fileList) return;
    Array.from(fileList).forEach((f) => {
      void uploadImage(f, { maxDim: 1100, quality: 0.78 })
        .then((url) => {
          sessionUploadedImgsRef.current.add(url);
          setForm((prev) => ({ ...prev, imgs: [...prev.imgs, url] }));
        })
        .catch((err) => toast(err instanceof Error ? err.message : 'Upload gagal', 'err'));
    });
  };

  const handleVoiceToggle = () => {
    if (!hasPro) {
      toast(L('Voice Trade Entry tersedia di paket Pro.', 'Voice Trade Entry requires Pro plan.'), 'err');
      openCheckout('pro', 'month');
      return;
    }
    const SpeechRec =
      (window as unknown as { SpeechRecognition?: typeof SpeechRecognition; webkitSpeechRecognition?: typeof SpeechRecognition })
        .SpeechRecognition ||
      (window as unknown as { webkitSpeechRecognition?: typeof SpeechRecognition }).webkitSpeechRecognition;

    if (!SpeechRec) {
      setVoiceFallbackOpen(true);
      return;
    }

    if (isRecording && recognitionRef.current) {
      recognitionRef.current.stop();
      return;
    }

    const rec = new SpeechRec();
    rec.continuous = false;
    rec.lang = state.lang === 'en' ? 'en-US' : 'id-ID';
    rec.interimResults = true;
    rec.onstart = () => {
      setIsRecording(true);
      setLiveTranscript('');
      toast(L('Mendengarkan… Ucapkan detail trade Anda.', 'Listening… Speak your trade details.'));
    };
    rec.onresult = (ev: SpeechRecognitionEvent) => {
      let interim = '';
      let finalText = '';
      for (let i = ev.resultIndex; i < ev.results.length; i++) {
        const chunk = ev.results[i][0]?.transcript || '';
        if (ev.results[i].isFinal) finalText += chunk;
        else interim += chunk;
      }
      if (interim) setLiveTranscript(interim.trim());
      if (finalText.trim()) {
        const clean = finalText.trim();
        setLiveTranscript('');
        toast(`${L('Terdengar', 'Heard')}: "${clean}"`);
        setVoicePreview(parseVoiceTradeTranscript(clean));
      }
    };
    rec.onerror = (ev: SpeechRecognitionErrorEvent) => {
      setIsRecording(false);
      setLiveTranscript('');
      const code = ev.error || '';
      if (code === 'not-allowed' || code === 'service-not-allowed' || code === 'audio-capture') {
        toast(
          L(
            'Izin mikrofon tidak aktif. Dialihkan ke mode Ketik Cepat.',
            'Microphone access unavailable. Switched to Quick Dictation.'
          ),
          'err'
        );
        setVoiceFallbackOpen(true);
        return;
      }
      if (code === 'no-speech') {
        toast(
          L(
            'Tidak ada suara terdengar. Coba ucapkan lebih jelas atau gunakan Ketik Cepat.',
            'No speech detected. Try speaking clearly or use Quick Dictation.'
          ),
          'err'
        );
        return;
      }
      toast(
        L(
          `Rekaman suara gagal (${code || 'error'}). Gunakan Ketik Cepat sebagai alternatif.`,
          `Voice capture error (${code || 'error'}). Use Quick Dictation instead.`
        ),
        'err'
      );
      setVoiceFallbackOpen(true);
    };
    rec.onend = () => {
      setIsRecording(false);
      setLiveTranscript('');
    };
    recognitionRef.current = rec;
    try {
      rec.start();
    } catch {
      setIsRecording(false);
      setVoiceFallbackOpen(true);
    }
  };

  useEffect(() => {
    return () => {
      try {
        recognitionRef.current?.abort();
      } catch {
        // ignore cleanup errors
      }
    };
  }, []);

  const applyVoicePreview = (p: ParsedVoiceTrade, autoSave = false) => {
    const nextForm: FormState = {
      ...form,
      dir: p.dir,
      sym: p.sym,
      lot: p.lot || form.lot,
      entry: p.entry || form.entry,
      exit: p.exit || form.exit,
      sl: p.sl || form.sl,
      tp: p.tp || form.tp,
      pnl: p.pnl || form.pnl,
      rr: p.rr || form.rr,
      notes: p.notes || form.notes,
    };
    setForm(nextForm);
    setVoicePreview(null);
    if (autoSave) {
      submitTrade(nextForm, 'voice');
    } else {
      toast(
        L(
          'Form terisi dari suara! Periksa lalu Simpan.',
          'Form filled from voice! Review then Save.'
        )
      );
    }
  };

  const submitTrade = (customForm?: FormState, srcOverride?: Trade['src']) => {
    const f = customForm || form;
    if (!f.sym.trim()) {
      setSymError(true);
      symInputRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      symInputRef.current?.focus();
      return toast(L('Isi Symbol terlebih dahulu', 'Please enter a Symbol first'), 'err');
    }
    setSymError(false);
    const num = (v: string) => {
      const x = parseFloat(String(v || '').replace(',', '.'));
      return Number.isNaN(x) ? 0 : x;
    };

    const isPro = mode === 'pro' && hasPlus;
    const stratClean = f.strat.trim();
    if (!hasPlus && stratClean && stratClean.toLowerCase() !== 'unassigned') {
      const distinct = new Set<string>();
      Object.values(state.ACC).forEach((acc) => {
        (acc.t || []).forEach((tr) => {
          const k = (tr.strat || '').trim().toLowerCase();
          if (k && k !== 'unassigned') distinct.add(k);
        });
      });
      Object.keys(state.rules || {}).forEach((r) => {
        const k = r.trim().toLowerCase();
        if (k && k !== 'unassigned') distinct.add(k);
      });
      if (!distinct.has(stratClean.toLowerCase()) && distinct.size >= FREE_STRATEGY_LIMIT) {
        toast(
          L(
            'Paket Free dibatasi maksimal 5 strategi. Pilih strategi yang sudah ada atau upgrade ke Plus.',
            'Free plan is limited to 5 strategies. Reuse an existing strategy or upgrade to Plus.'
          ),
          'err'
        );
        openCheckout('plus', 'month');
        return;
      }
    }
    const proConfs = [...(f.f.cf || []), ...(f.f.cm || []), ...(f.f.bn || [])];
    const conf = isPro && proConfs.length ? proConfs : basicTags;
    const emo = isPro ? f.f.ng?.[0] || f.f.ps?.[0] || 'Disciplined' : f.emo;

    const payload: Omit<Trade, 'id'> = {
      sym: f.sym.toUpperCase().trim(),
      dir: f.dir,
      date: f.date || todayIso(),
      entry: f.entry || '–',
      exit: f.exit || '–',
      sl: f.sl || '–',
      tp: f.tp || '–',
      pnl: num(f.pnl),
      rr: num(f.rr),
      lot: num(f.lot),
      sess: f.sess,
      emo,
      conf,
      strat: f.strat.trim() || 'Unassigned',
      note: f.notes || '',
      imgs: [...f.imgs],
      shot: f.imgs[0] || null,
      src: srcOverride || 'manual',
      f: { ...f.f },
    };

    sessionUploadedImgsRef.current.clear();
    addOrUpdateTrade(payload, editId);
    toast(editId ? L('Trade diperbarui', 'Trade updated') : L('Trade ditambahkan', 'Trade added'));

    if (payload.pnl > 0 && state.settings.nt.cf) {
      launchConfetti(0.5);
    }

    const alerts = buildRiskAlerts(
      { ...activeAccount, t: [...activeAccount.t, { id: 0, ...payload }] },
      state.cur,
      L,
      state.settings.nt
    );
    if (alerts.length) {
      window.setTimeout(() => toast(alerts[0][1].replace(/^\S+\s/, '')), 1200);
    }

    navigate('/app/journal');
  };

  const renderGradeUI = () => {
    const g = form.f.gr;
    const list = g === 'F' ? [...GRADES, 'F'] : GRADES;
    return (
      <div className="f">
        <label>{L('Performa Trade (Setup Grade)', 'Trade Performance (Setup Grade)')}</label>
        <div className="gsel" role="group">
          {list.map((v) => (
            <button
              key={v}
              type="button"
              data-g={v}
              className={g === v ? 'on' : ''}
              onClick={() => toggleProSingle('gr', v)}
            >
              {v}
            </button>
          ))}
        </div>
        <div className="tip">
          {g && GRADE_DESC[g] ? (
            <>
              <b>{g}</b> · {L(GRADE_DESC[g][0], GRADE_DESC[g][1])}
            </>
          ) : (
            L(
              'Pilih grade setup: A+ (terbaik) sampai E (terburuk).',
              'Pick a setup grade: A+ (best) to E (worst).'
            )
          )}
        </div>
      </div>
    );
  };

  const renderPictures = () => (
    <div className="f">
      <label>Pictures</label>
      <div className="seg" style={{ marginBottom: 10 }}>
        <button type="button" className={picTab === 'up' ? 'on' : ''} onClick={() => setPicTab('up')}>
          Upload
        </button>
        <button type="button" className={picTab === 'link' ? 'on' : ''} onClick={() => setPicTab('link')}>
          Paste a link
        </button>
      </div>
      {picTab === 'link' ? (
        <div className="row">
          <input
            value={picUrl}
            onChange={(e) => setPicUrl(e.target.value)}
            placeholder="https://…"
            style={{ flex: 1 }}
          />
          <button
            type="button"
            className="btn"
            onClick={() => {
              if (!/^https?:\/\//.test(picUrl.trim())) {
                return toast(
                  L(
                    'Isi link gambar yang valid (https://…)',
                    'Enter a valid image link (https://...)'
                  ),
                  'err'
                );
              }
              setForm((prev) => ({ ...prev, imgs: [...prev.imgs, picUrl.trim()] }));
              setPicUrl('');
              setPicTab('up');
            }}
          >
            Add
          </button>
        </div>
      ) : (
        <div
          className="drop"
          onDragOver={(e) => {
            e.preventDefault();
            e.currentTarget.classList.add('ov');
          }}
          onDragLeave={(e) => e.currentTarget.classList.remove('ov')}
          onDrop={(e) => {
            e.preventDefault();
            e.currentTarget.classList.remove('ov');
            handleFiles(e.dataTransfer.files);
          }}
          onClick={() => fileInputRef.current?.click()}
        >
          <Upload size={24} style={{ marginBottom: 6 }} />
          <div>Drop screenshots, or <b>choose files</b> · Ctrl/Cmd+V</div>
          <input
            ref={fileInputRef}
            type="file"
            accept="image/*"
            multiple
            hidden
            onChange={(e) => {
              handleFiles(e.target.files);
              e.target.value = '';
            }}
          />
        </div>
      )}
      {form.imgs.length > 0 && (
        <div className="thm">
          {form.imgs.map((src, i) => (
            <div key={i}>
              <img src={src} alt="" />
              <button
                type="button"
                className="ib"
                onClick={() => {
                  if (sessionUploadedImgsRef.current.has(src)) {
                    sessionUploadedImgsRef.current.delete(src);
                    discardUploadedImage(src);
                  }
                  setForm((prev) => ({ ...prev, imgs: prev.imgs.filter((_, idx) => idx !== i) }));
                }}
              >
                ✕
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );

  const renderProChips = (
    fieldKey: keyof ProTradeFields,
    storeKey: keyof CustomChipStore,
    multi: boolean,
    placeholder: string
  ) => {
    const opts = chipOptions(storeKey);
    const val = form.f[fieldKey];
    return (
      <>
        <div className="chips">
          {opts.map((v) => {
            const on = multi ? Array.isArray(val) && val.includes(v) : val === v;
            return (
              <button
                key={v}
                type="button"
                className={`chip ${on ? 'on' : ''}`}
                onClick={() => (multi ? toggleProMulti(fieldKey, v) : toggleProSingle(fieldKey, v))}
              >
                {v}
              </button>
            );
          })}
        </div>
        <div className="adr">
          <input
            value={customInputs[fieldKey] || ''}
            onChange={(e) => setCustomInputs((prev) => ({ ...prev, [fieldKey]: e.target.value }))}
            placeholder={placeholder}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                handleAddCustomChip(fieldKey, storeKey, multi);
              }
            }}
          />
          <button
            type="button"
            className="ib"
            onClick={() => handleAddCustomChip(fieldKey, storeKey, multi)}
          >
            Add
          </button>
        </div>
      </>
    );
  };

  return (
    <div>
      <div className="row sp" style={{ marginBottom: 14 }}>
        <div className="seg">
          <button type="button" className={mode === 'basic' ? 'on' : ''} onClick={() => setMode('basic')}>
            Basic Mode
          </button>
          <button
            type="button"
            className={mode === 'pro' ? 'on' : ''}
            onClick={() => {
              if (!hasPlus) {
                toast(L('Pro Mode tersedia di paket Plus & Pro.', 'Pro Mode requires Plus or Pro plan.'), 'err');
                openCheckout('plus', 'month');
                return;
              }
              setMode('pro');
            }}
          >
            Pro Mode {!hasPlus && '· Plus'}
          </button>
        </div>
        <div className="row">
          <button
            type="button"
            className="btn sec"
            style={{ padding: '8px 12px', fontSize: 12.5 }}
            onClick={() => {
              if (!hasPro) {
                toast(L('Voice Trade Entry tersedia di paket Pro.', 'Voice Trade Entry requires Pro plan.'), 'err');
                openCheckout('pro', 'month');
                return;
              }
              setVoicePreview(
                parseVoiceTradeTranscript(
                  'Buy emas 0.5 lot di 2680 tp 2705 sl 2670 profit 450 dollar'
                )
              );
            }}
          >
            {L('Coba Contoh Suara', 'Try Voice Sample')}
          </button>
          <button
            type="button"
            className="btn sec"
            style={{ padding: '8px 12px', fontSize: 12.5 }}
            onClick={() => {
              if (!hasPro) {
                toast(L('Voice Trade Entry tersedia di paket Pro.', 'Voice Trade Entry requires Pro plan.'), 'err');
                openCheckout('pro', 'month');
                return;
              }
              setVoiceFallbackOpen(true);
            }}
          >
            <Keyboard size={14} />
            <span>{L('Ketik Cepat', 'Quick Dictate')}</span>
          </button>
          <button
            type="button"
            className={`voice-entry-btn ${isRecording ? 'recording' : ''}`}
            onClick={handleVoiceToggle}
          >
            {isRecording ? <Square size={14} /> : <Mic size={15} />}
            <span>
              {isRecording
                ? L('Mendengarkan… Klik berhenti', 'Listening… Click stop')
                : hasPro
                  ? L('Voice Entry (Bicara)', 'Voice Entry (Speak)')
                  : L('Voice Entry · Pro', 'Voice Entry · Pro')}
            </span>
          </button>
          <span className="sm">
            {editId ? `${L('Edit trade', 'Editing trade')} #${editId} · ` : ''}
            {L('Akun', 'Account')}: {state.acc}
          </span>
        </div>
      </div>

      <div className="sm" style={{ marginBottom: 12, fontSize: 12, lineHeight: 1.5 }}>
        {mode === 'basic'
          ? L(
              'Basic Mode: pencatatan cepat untuk data inti (pair, entry/exit, P&L, lot, catatan). Gunakan Pro Mode untuk tag konfluensi SMC/ICT & grade setup.',
              'Basic Mode: fast logging for core fields (pair, entry/exit, P&L, lot, notes). Switch to Pro Mode for SMC/ICT confluences and setup grades.'
            )
          : L(
              'Pro Mode: catat playbook, konfluensi (FVG, OB, Liquidity), psikologi, dan Grade setup A+ sampai E untuk analitik mendalam.',
              'Pro Mode: log playbook, confluences (FVG, OB, Liquidity), psychology, and setup Grade A+ to E for deeper analytics.'
            )}
      </div>

      {isRecording && (
        <div
          className="alr gn row sp"
          style={{ marginBottom: 12, fontSize: 12.5, padding: '9px 12px' }}
        >
          <span className="row" style={{ gap: 8 }}>
            <Mic size={14} />
            <span>
              {liveTranscript
                ? `"${liveTranscript}"`
                : L(
                    'Contoh: "Buy emas 0.1 lot di 2750 stop loss 2740 tp 2780 profit 150 dollar"',
                    'Example: "Buy gold 0.1 lot at 2750 stop loss 2740 tp 2780 profit 150 dollar"'
                  )}
            </span>
          </span>
        </div>
      )}

      {mode === 'basic' ? (
        <div className="card trade-form-card">
          <div className="grid ge">
            <div>
              <SymbolPicker
                value={form.sym}
                hasError={symError}
                inputRef={symInputRef}
                onChange={(sym) => {
                  if (sym.trim()) setSymError(false);
                  setForm((p) => ({ ...p, sym }));
                }}
                notFoundText={L(
                  'Tidak ada di daftar. Simbol yang kamu ketik tetap dipakai.',
                  'Not in the list. The symbol you typed will still be used.'
                )}
              />
              {symError && (
                <div className="rd sm" style={{ marginTop: -8, marginBottom: 10 }}>
                  {L('Symbol wajib diisi sebelum menyimpan.', 'Symbol is required before saving.')}
                </div>
              )}
              <div className="f">
                <label>Buy / Sell</label>
                <div className="chips">
                  {(['Buy', 'Sell'] as const).map((d) => (
                    <button
                      key={d}
                      type="button"
                      className={`chip ${form.dir === d ? 'on' : ''}`}
                      onClick={() => setForm((p) => ({ ...p, dir: d }))}
                    >
                      {d}
                    </button>
                  ))}
                </div>
              </div>
              <div className="f">
                <label>Date (YYYY-MM-DD)</label>
                <input
                  value={form.date}
                  onChange={(e) => setForm((p) => ({ ...p, date: e.target.value }))}
                />
              </div>
              <div className="grid ge">
                <div className="f">
                  <label>Entry Price</label>
                  <input
                    inputMode="decimal"
                    placeholder="0.00"
                    value={form.entry}
                    onChange={(e) => setForm((p) => ({ ...p, entry: e.target.value }))}
                  />
                </div>
                <div className="f">
                  <label>Exit Price</label>
                  <input
                    inputMode="decimal"
                    placeholder="0.00"
                    value={form.exit}
                    onChange={(e) => setForm((p) => ({ ...p, exit: e.target.value }))}
                  />
                </div>
                <div className="f">
                  <label>Stop Loss</label>
                  <input
                    inputMode="decimal"
                    placeholder="0.00"
                    value={form.sl}
                    onChange={(e) => setForm((p) => ({ ...p, sl: e.target.value }))}
                  />
                </div>
                <div className="f">
                  <label>Take Profit</label>
                  <input
                    inputMode="decimal"
                    placeholder="0.00"
                    value={form.tp}
                    onChange={(e) => setForm((p) => ({ ...p, tp: e.target.value }))}
                  />
                </div>
              </div>
            </div>

            <div>
              <div className="f">
                <label>P&amp;L</label>
                <input
                  inputMode="decimal"
                  placeholder="mis. 1515 atau -200"
                  value={form.pnl}
                  onChange={(e) => setForm((p) => ({ ...p, pnl: e.target.value }))}
                />
              </div>
              <div className="f">
                <label className="row" style={{ gap: 5 }}>
                  <span>Risk Reward (RR)</span>
                  <InfoTip
                    label="Planned R:R"
                    text={L(
                      'Rasio potensi profit dibanding risiko (SL). Jika Entry, SL, dan TP diisi, estimasi Planned R:R otomatis dihitung.',
                      'Reward-to-risk ratio relative to Stop Loss. Filling Entry, SL, and TP automatically calculates Planned R:R.'
                    )}
                  />
                </label>
                <input
                  inputMode="decimal"
                  placeholder="mis. 2.4"
                  value={form.rr}
                  onChange={(e) => setForm((p) => ({ ...p, rr: e.target.value }))}
                />
                {plannedRr !== null && (
                  <div className="rr-helper">
                    <span>
                      {L('Estimasi Planned R:R:', 'Estimated Planned R:R:')} <b>1 : {plannedRr}R</b>
                    </span>
                    <button
                      type="button"
                      onClick={() => setForm((p) => ({ ...p, rr: String(plannedRr) }))}
                    >
                      {L('Terapkan', 'Apply')}
                    </button>
                  </div>
                )}
              </div>
              <div className="f">
                <label>Lot Size</label>
                <input
                  inputMode="decimal"
                  placeholder="0.50"
                  value={form.lot}
                  onChange={(e) => setForm((p) => ({ ...p, lot: e.target.value }))}
                />
              </div>
              <div className="f">
                <label>Strategy (otomatis masuk ke menu Strategies)</label>
                <input
                  list="rtj_strat_list"
                  placeholder="mis. London Sweep + FVG"
                  value={form.strat}
                  onChange={(e) => setForm((p) => ({ ...p, strat: e.target.value }))}
                />
                <datalist id="rtj_strat_list">
                  {strategiesList.map((s) => (
                    <option key={s} value={s} />
                  ))}
                </datalist>
              </div>
            </div>
          </div>

          <div className="f">
            <label>Trading Session</label>
            <div className="chips">
              {['Asia', 'London', 'New York', 'Outside Session'].map((s) => (
                <button
                  key={s}
                  type="button"
                  className={`chip ${form.sess === s ? 'on' : ''}`}
                  onClick={() => setForm((p) => ({ ...p, sess: s }))}
                >
                  {s}
                </button>
              ))}
            </div>
          </div>

          <div className="f">
            <label>Emotion</label>
            <div className="chips">
              {[
                'Disciplined',
                'Calm',
                'Confident',
                'Greedy',
                'Fearful',
                'Revenge Trading',
                'Gambling',
                'Other',
              ].map((em) => (
                <button
                  key={em}
                  type="button"
                  className={`chip ${form.emo === em ? 'on' : ''}`}
                  onClick={() => setForm((p) => ({ ...p, emo: em }))}
                >
                  {em}
                </button>
              ))}
            </div>
          </div>

          <div className="f">
            <label>Confluence (ketik lalu Enter)</label>
            <input
              placeholder="mis. FVG, SMT, Order Block"
              value={basicTagInput}
              onChange={(e) => setBasicTagInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  const v = basicTagInput.trim();
                  if (v && !basicTags.includes(v)) setBasicTags((prev) => [...prev, v]);
                  setBasicTagInput('');
                }
              }}
            />
            {basicTags.length > 0 && (
              <div className="tags">
                {basicTags.map((t, idx) => (
                  <span key={t} className="tag">
                    {t}
                    <b onClick={() => setBasicTags((prev) => prev.filter((_, i) => i !== idx))}>✕</b>
                  </span>
                ))}
              </div>
            )}
            <div className="tags">
              {['FVG', 'IFVG', 'SMT', 'Liquidity Sweep', 'CISD', 'Order Block', 'BOS', 'CHOCH'].map(
                (sug) => (
                  <span
                    key={sug}
                    className="tag sug"
                    onClick={() => {
                      if (!basicTags.includes(sug)) setBasicTags((prev) => [...prev, sug]);
                    }}
                  >
                    + {sug}
                  </span>
                )
              )}
            </div>
          </div>

          {renderGradeUI()}
          {renderPictures()}

          <div className="f">
            <label>Notes</label>
            <textarea
              rows={3}
              value={form.notes}
              onChange={(e) => setForm((p) => ({ ...p, notes: e.target.value }))}
            />
          </div>

          <div className="row">
            <button type="button" className="btn y" onClick={() => submitTrade()}>
              {editId ? L('Perbarui Trade', 'Update Trade') : L('Simpan Trade', 'Save Trade')}
            </button>
            {editId && (
              <button
                type="button"
                className="btn dg"
                onClick={() => {
                  deleteTrade(editId);
                  navigate('/app/journal');
                }}
              >
                {L('Hapus', 'Delete')}
              </button>
            )}
            <button type="button" className="btn sec" onClick={() => navigate('/app/journal')}>
              {L('Batal', 'Cancel')}
            </button>
          </div>
        </div>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          {/* Pro Mode: Trade Info */}
          <div className="card trade-form-card">
            <div className="sct">Trade Info</div>
            <SymbolPicker
              value={form.sym}
              hasError={symError}
              inputRef={symInputRef}
              onChange={(sym) => {
                if (sym.trim()) setSymError(false);
                setForm((p) => ({ ...p, sym }));
              }}
            />
            <div className="f">
              <label>Strategy (otomatis masuk ke menu Strategies)</label>
              <input
                list="rtj_strat_list"
                placeholder="mis. London Sweep + FVG"
                value={form.strat}
                onChange={(e) => setForm((p) => ({ ...p, strat: e.target.value }))}
              />
              <datalist id="rtj_strat_list">
                {strategiesList.map((s) => (
                  <option key={s} value={s} />
                ))}
              </datalist>
            </div>
            <div className="f">
              <label>Date (YYYY-MM-DD)</label>
              <input value={form.date} onChange={(e) => setForm((p) => ({ ...p, date: e.target.value }))} />
            </div>
            <div className="grid ge">
              <div className="f">
                <label>Asset Class</label>
                <GlassSelect
                  value={form.f.ac || 'Futures'}
                  options={['Futures', 'Forex', 'Indices', 'Stocks', 'Crypto', 'Commodities']}
                  onChange={(val) => setForm((p) => ({ ...p, f: { ...p.f, ac: val } }))}
                />
              </div>
              <div className="f">
                <label>Trade Type</label>
                <GlassSelect
                  value={form.f.tt || 'Scalp'}
                  options={['Scalp', 'Day Trade', 'Swing']}
                  onChange={(val) => setForm((p) => ({ ...p, f: { ...p.f, tt: val } }))}
                />
              </div>
            </div>
            <div className="f">
              <label>Direction</label>
              <div className="seg" style={{ display: 'flex' }}>
                {(
                  [
                    ['Buy', '↑ Long'],
                    ['Sell', '↓ Short'],
                  ] as const
                ).map(([val, lbl]) => (
                  <button
                    key={val}
                    type="button"
                    style={{ flex: 1, justifyContent: 'center' }}
                    className={form.dir === val ? 'on' : ''}
                    onClick={() => setForm((p) => ({ ...p, dir: val }))}
                  >
                    {lbl}
                  </button>
                ))}
              </div>
            </div>
            <div className="f">
              <label>Session</label>
              <div className="chips">
                {['Asia', 'London', 'NY AM', 'NY PM', 'No session'].map((s) => (
                  <button
                    key={s}
                    type="button"
                    className={`chip ${form.sess === s ? 'on' : ''}`}
                    onClick={() => setForm((p) => ({ ...p, sess: s }))}
                  >
                    {s}
                  </button>
                ))}
              </div>
            </div>
            <div className="f">
              <label>Followed my plan</label>
              <div className="chips">
                {['Yes', 'No'].map((v) => (
                  <button
                    key={v}
                    type="button"
                    className={`chip ${form.f.plan === v ? 'on' : ''}`}
                    onClick={() => toggleProSingle('plan', v)}
                  >
                    {v}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Pro Mode: Execution */}
          <div className="card">
            <div className="sct">Execution</div>
            <div className="grid ge">
              <div className="f"><label>Entry Price</label><input inputMode="decimal" value={form.entry} onChange={(e) => setForm((p) => ({ ...p, entry: e.target.value }))} /></div>
              <div className="f"><label>Exit Price</label><input inputMode="decimal" value={form.exit} onChange={(e) => setForm((p) => ({ ...p, exit: e.target.value }))} /></div>
              <div className="f"><label>P&amp;L</label><input inputMode="decimal" value={form.pnl} onChange={(e) => setForm((p) => ({ ...p, pnl: e.target.value }))} /></div>
              <div className="f"><label>Size / Qty</label><input inputMode="decimal" value={form.lot} onChange={(e) => setForm((p) => ({ ...p, lot: e.target.value }))} /></div>
              <div className="f">
                <label>Planned R:R</label>
                <input inputMode="decimal" value={form.f.prr || ''} onChange={(e) => setForm((p) => ({ ...p, f: { ...p.f, prr: e.target.value } }))} />
                {plannedRr !== null && (
                  <div className="rr-helper">
                    <span>
                      {L('Auto:', 'Auto:')} <b>{plannedRr}R</b>
                    </span>
                    <button
                      type="button"
                      onClick={() =>
                        setForm((p) => ({ ...p, f: { ...p.f, prr: String(plannedRr) } }))
                      }
                    >
                      {L('Isi Planned', 'Fill Planned')}
                    </button>
                  </div>
                )}
              </div>
              <div className="f"><label>Realized R:R</label><input inputMode="decimal" value={form.rr} onChange={(e) => setForm((p) => ({ ...p, rr: e.target.value }))} /></div>
              <div className="f"><label>Entry Time</label><input placeholder="HH:MM:SS" value={form.f.et || ''} onChange={(e) => setForm((p) => ({ ...p, f: { ...p.f, et: e.target.value } }))} /></div>
              <div className="f"><label>Exit / Close Time</label><input placeholder="HH:MM:SS" value={form.f.xt || ''} onChange={(e) => setForm((p) => ({ ...p, f: { ...p.f, xt: e.target.value } }))} /></div>
              <div className="f"><label>Stop Loss</label><input inputMode="decimal" value={form.sl} onChange={(e) => setForm((p) => ({ ...p, sl: e.target.value }))} /></div>
              <div className="f"><label>Target</label><input inputMode="decimal" value={form.tp} onChange={(e) => setForm((p) => ({ ...p, tp: e.target.value }))} /></div>
            </div>

            <div className="grid ge">
              {(['par', 'add'] as const).map((k) => (
                <div key={k} className="f">
                  <label>{k === 'par' ? 'Partials' : 'Add-ons'}</label>
                  {(form.f[k] || []).map((v, i) => (
                    <div key={i} className="adr">
                      <input
                        value={v}
                        placeholder="price / size"
                        onChange={(e) =>
                          setForm((p) => {
                            const arr = [...(p.f[k] || [])];
                            arr[i] = e.target.value;
                            return { ...p, f: { ...p.f, [k]: arr } };
                          })
                        }
                      />
                      <button
                        type="button"
                        className="ib"
                        onClick={() =>
                          setForm((p) => ({
                            ...p,
                            f: { ...p.f, [k]: (p.f[k] || []).filter((_, idx) => idx !== i) },
                          }))
                        }
                      >
                        ✕
                      </button>
                    </div>
                  ))}
                  <button
                    type="button"
                    className="chip add"
                    style={{ marginTop: 8 }}
                    onClick={() =>
                      setForm((p) => ({
                        ...p,
                        f: { ...p.f, [k]: [...(p.f[k] || []), ''] },
                      }))
                    }
                  >
                    + {k === 'par' ? 'Add partial' : 'Add add-on'}
                  </button>
                </div>
              ))}
            </div>

            <div className="grid ge">
              <div className="f"><label>MAE (max adverse, optional)</label><input inputMode="decimal" placeholder="Against you, in $" value={form.f.mae || ''} onChange={(e) => setForm((p) => ({ ...p, f: { ...p.f, mae: e.target.value } }))} /></div>
              <div className="f"><label>MFE (max favorable, optional)</label><input inputMode="decimal" placeholder="In your favour, in $" value={form.f.mfe || ''} onChange={(e) => setForm((p) => ({ ...p, f: { ...p.f, mfe: e.target.value } }))} /></div>
            </div>

            <div className="f">
              <label>Exit Reason</label>
              {renderProChips('xr', 'ex', false, 'Add your own exit reason…')}
            </div>
          </div>

          <div className="card">
            <div className="sct">Playbook <span className="adv">ADVANCED</span></div>
            {renderProChips('pb', 'pb', false, 'Add your own playbook…')}
          </div>

          <div className="card">
            <div className="sct">Liquidity Target <span className="adv">ADVANCED</span></div>
            <p className="sm" style={{ margin: '0 0 10px' }}>
              What were you targeting? The magnet this trade was built to reach.
            </p>
            {renderProChips('lq', 'lq', true, 'Add a target…')}
          </div>

          <div className="card">
            <div className="sct">Breakdown <span className="adv">ADVANCED</span></div>
            {(
              [
                ['Confluences', 'cf', '#b48be0'],
                ['Confirmations', 'cm', '#7cc4ea'],
                ['Bonus', 'bn', '#e8b863'],
              ] as const
            ).map(([label, key, col]) => (
              <div key={key}>
                <div className="bh" style={{ color: col }}>
                  {label.toUpperCase()}
                </div>
                {renderProChips(key, key, true, '+ Add')}
              </div>
            ))}
          </div>

          <div className="card">
            <div className="sct">Post-loss Entry <span className="adv">ADVANCED</span></div>
            <div className="f">
              <label>Post-loss entry (revenge trade?)</label>
              <GlassSelect
                value={form.f.pl || 'No revenge trade'}
                options={['No revenge trade', 'Revenge trade', 'Re-entry (planned)']}
                onChange={(val) => setForm((p) => ({ ...p, f: { ...p.f, pl: val } }))}
              />
            </div>
          </div>

          <div className="card">
            <div className="sct">Emotions &amp; Psychology <span className="adv">ADVANCED</span></div>
            <div className="bh">POSITIVE, WHAT KEPT YOU DISCIPLINED?</div>
            {renderProChips('ps', 'ps', true, 'Add your own…')}
            <div className="bh" style={{ marginTop: 18 }}>NEGATIVE, WHAT HURT THIS TRADE?</div>
            {renderProChips('ng', 'ng', true, 'Add your own…')}
          </div>

          <div className="card">
            <div className="sct">Performance</div>
            {renderGradeUI()}
          </div>

          <div className="card">
            <div className="sct">Pictures</div>
            {renderPictures()}
          </div>

          <div className="card">
            <div className="sct">Notes</div>
            <textarea
              rows={5}
              style={{ width: '100%', background: 'var(--sf2)', border: '1px solid var(--bd)', borderRadius: 12, padding: 11 }}
              placeholder="Explain your trade, entry, and insights..."
              value={form.notes}
              onChange={(e) => setForm((p) => ({ ...p, notes: e.target.value }))}
            />
          </div>

          <div className="row">
            <button type="button" className="btn y" style={{ flex: 1 }} onClick={() => submitTrade()}>
              {editId ? L('Perbarui Trade', 'Update Trade') : L('Simpan Trade', 'Save Trade')}
            </button>
            {editId && (
              <button
                type="button"
                className="btn dg"
                onClick={() => {
                  deleteTrade(editId);
                  navigate('/app/journal');
                }}
              >
                {L('Hapus', 'Delete')}
              </button>
            )}
            <button type="button" className="btn sec" onClick={() => navigate('/app/journal')}>
              {L('Batal', 'Cancel')}
            </button>
          </div>
        </div>
      )}

      {/* Manual Voice Transcript Fallback Modal */}
      <Modal open={voiceFallbackOpen} onClose={() => setVoiceFallbackOpen(false)}>
        <div>
          <div className="row sp" style={{ marginBottom: 10 }}>
            <span className="row" style={{ gap: 8 }}>
              <Mic size={16} />
              <b style={{ fontSize: 17 }}>
                {L('Input Transkrip Suara Manual', 'Manual Voice Transcript')}
              </b>
            </span>
            <button type="button" className="ib" onClick={() => setVoiceFallbackOpen(false)}>
              <X size={15} />
            </button>
          </div>
          <p className="sm" style={{ margin: '0 0 12px' }}>
            {L(
              'Browser ini belum mendukung mikrofon Web Speech langsung. Ketik kalimat dikte trade Anda untuk diproses otomatis:',
              'This browser does not support Web Speech microphone directly. Type your trade dictation to parse it automatically:'
            )}
          </p>
          <textarea
            rows={4}
            style={{
              width: '100%',
              background: 'var(--sf2)',
              border: '1px solid var(--bd)',
              borderRadius: 12,
              padding: 11,
              marginBottom: 12,
            }}
            value={voiceFallbackText}
            onChange={(e) => setVoiceFallbackText(e.target.value)}
          />
          <div className="row">
            <button
              type="button"
              className="btn y"
              style={{ flex: 1 }}
              onClick={() => {
                if (!voiceFallbackText.trim()) return;
                setVoiceFallbackOpen(false);
                setVoicePreview(parseVoiceTradeTranscript(voiceFallbackText.trim()));
              }}
            >
              {L('Proses Transkrip', 'Parse Transcript')}
            </button>
            <button type="button" className="btn sec" onClick={() => setVoiceFallbackOpen(false)}>
              {L('Batal', 'Cancel')}
            </button>
          </div>
        </div>
      </Modal>

      {/* Voice Preview Modal */}
      <Modal open={voicePreview !== null} onClose={() => setVoicePreview(null)}>
        {voicePreview && (
          <div>
            <div className="row sp" style={{ marginBottom: 12 }}>
              <span className="row" style={{ gap: 8 }}>
                <Mic size={17} className="gn" />
                <b style={{ fontSize: 17 }}>
                  {L('Voice Trade Berhasil Dikenali', 'Voice Trade Recognized')}
                </b>
              </span>
              <button type="button" className="ib" onClick={() => setVoicePreview(null)}>
                <X size={15} />
              </button>
            </div>
            <div style={{ padding: 14, background: 'var(--sf2)', borderRadius: 14, marginBottom: 14 }}>
              <div className="row sp" style={{ marginBottom: 10 }}>
                <span className={`pill ${voicePreview.dir === 'Buy' ? 'w' : 'l'}`}>
                  {voicePreview.dir.toUpperCase()}
                </span>
                <b style={{ fontSize: 17 }}>{voicePreview.sym}</b>
                <span className="sm">
                  Lot: <b>{voicePreview.lot || '0.1'}</b>
                </span>
              </div>
              <div className="grid ge" style={{ fontSize: 13, gap: 8 }}>
                <div>Entry: <b>{voicePreview.entry || '–'}</b></div>
                <div>Take Profit: <b className="gn">{voicePreview.tp || '–'}</b></div>
                <div>Stop Loss: <b className="rd">{voicePreview.sl || '–'}</b></div>
                {voicePreview.pnl && (
                  <div>
                    P&amp;L:{' '}
                    <b className={Number(voicePreview.pnl) >= 0 ? 'gn' : 'rd'}>
                      {formatMoneySigned(Number(voicePreview.pnl), state.cur)}
                    </b>
                  </div>
                )}
              </div>
              <p className="sm" style={{ marginTop: 10 }}>
                "{voicePreview.raw}"
              </p>
            </div>
            <div className="row" style={{ gap: 8 }}>
              <button
                type="button"
                className="btn y"
                style={{ flex: 1 }}
                onClick={() => applyVoicePreview(voicePreview, false)}
              >
                <Check size={14} /> Terapkan ke Form
              </button>
              <button
                type="button"
                className="btn sec"
                style={{ flex: 1 }}
                onClick={() => applyVoicePreview(voicePreview, true)}
              >
                <CheckCircle2 size={14} /> Simpan Langsung
              </button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
};
