import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { Award, BarChart3, Film, Volume2, VolumeX } from 'lucide-react';
import { formatMoneySigned, hasPlanAccess, todayIso } from '@/core/calc/tradingMath';
import { useAppState } from '@/core/state/AppStateContext';
import { useAuthSession } from '@/core/state/AuthSessionContext';
import type { Trade } from '@/core/types/journal';
import { useTranslation } from '@/shared/i18n/useTranslation';
import { GlassSelect } from '@/shared/ui/GlassSelect';
import { useToast } from '@/shared/ui/ToastContext';
import {
  buildCert2Data,
  CERT2_SIZES,
  DEFAULT_CERT2_OPTS,
  getStudioBackdrops,
  ldImg,
  loadPairIcon,
  needsCors,
  paintCert2,
  type BgItem,
  type Cert2Options,
  type LoadedMedia,
  type LoadedPairIcon,
} from './videoStudioCanvas';
import { ShareReportContent } from './ShareReportModal';

export const CertificatePage: React.FC = () => {
  const { state, activeAccount, trades } = useAppState();
  const { L } = useTranslation();
  const { toast } = useToast();
  const { openCheckout } = useAuthSession();
  const navigate = useNavigate();
  const hasPlus = hasPlanAccess(state.settings, 'plus');
  const hasPro = hasPlanAccess(state.settings, 'pro');
  const [searchParams] = useSearchParams();

  const initialTradeId = Number(searchParams.get('tradeId'));
  const [selectedTradeId, setSelectedTradeId] = useState<number>(() => {
    if (initialTradeId && trades.some((t) => t.id === initialTradeId)) return initialTradeId;
    return trades.length ? trades[trades.length - 1].id : 0;
  });

  const [studioMode, setStudioMode] = useState<'video' | 'share'>('video');
  const [shareKind, setShareKind] = useState<'score' | 'cal'>('score');

  const selectedTrade: Trade | null =
    trades.find((t) => t.id === selectedTradeId) || (trades.length ? trades[trades.length - 1] : null);

  // =========================================================================
  // CERT2 VIDEO & IMAGE STUDIO STATE
  // =========================================================================
  const [opts, setOpts] = useState<Cert2Options>(() => {
    try {
      const saved = JSON.parse(localStorage.getItem('rtj_v3_cert2_def') || 'null');
      return saved ? { ...DEFAULT_CERT2_OPTS, ...saved, cap: '' } : DEFAULT_CERT2_OPTS;
    } catch {
      return DEFAULT_CERT2_OPTS;
    }
  });
  const [panelTab, setPanelTab] = useState<'bg' | 'adj' | 'fmt' | 'txt'>('bg');
  const [bgSource, setBgSource] = useState<'img' | 'vid' | 'yours'>('img');
  const [yours, setYours] = useState<BgItem[]>([]);
  const [mute, setMute] = useState(true);
  const [statusMsg, setStatusMsg] = useState('');
  const [isRecording, setIsRecording] = useState(false);

  const shCvRef = useRef<HTMLCanvasElement>(null);
  const medRef = useRef<LoadedMedia | null>(null);
  const exportVideoRef = useRef<HTMLVideoElement | null>(null);
  const muteRef = useRef(mute);
  const logoRef = useRef<HTMLImageElement | null>(null);
  const iconRef = useRef<LoadedPairIcon | null>(null);
  const geoRef = useRef<{ dw: number; dh: number; W: number; Hp: number } | null>(null);
  const dragRef = useRef<{ x: number; y: number; px: number; py: number } | null>(null);
  const shFileRef = useRef<HTMLInputElement>(null);
  const linkInputRef = useRef<HTMLInputElement>(null);

  const studioCatalog = useMemo(() => getStudioBackdrops(), []);
  const allBgs = useMemo(() => [...studioCatalog.all, ...yours], [studioCatalog, yours]);
  const cert2Dims = useMemo(() => {
    const found = CERT2_SIZES.find((s) => s[0] === opts.size) || CERT2_SIZES[0];
    return { w: found[3], h: found[4], descId: found[5], descEn: found[6] };
  }, [opts.size]);

  const paintPreview = useCallback(
    (ap = 99) => {
      if (!selectedTrade || !shCvRef.current) return;
      const data = buildCert2Data(selectedTrade, activeAccount, state.cur, state.prof, opts);
      const scale = 720 / Math.max(cert2Dims.w, cert2Dims.h);
      paintCert2(
        shCvRef.current,
        Math.round(cert2Dims.w * scale),
        Math.round(cert2Dims.h * scale),
        {
          opts,
          data,
          med: medRef.current,
          logo: logoRef.current,
          icon: iconRef.current,
          ap,
          onGeo: (g) => {
            geoRef.current = g;
          },
        }
      );
    },
    [selectedTrade, activeAccount, state.cur, state.prof, opts, cert2Dims]
  );

  // Load logo + pair icon
  useEffect(() => {
    if (!selectedTrade) return;
    let alive = true;
    (async () => {
      try {
        await Promise.all(
          [400, 500, 600, 700].map((w) => document.fonts.load(`${w} 20px Inter`))
        );
      } catch {
        // ignore
      }
      if (!logoRef.current) logoRef.current = await ldImg('/icons/RTJ.jpeg');
      iconRef.current = await loadPairIcon(selectedTrade.sym);
      if (alive) paintPreview();
    })();
    return () => {
      alive = false;
    };
  }, [selectedTrade, paintPreview]);

  const stopVideoEl = useCallback((el: HTMLVideoElement | null | undefined) => {
    if (!el) return;
    try {
      el.pause();
      el.muted = true;
      el.removeAttribute('src');
      el.load();
    } catch {
      // Ignore media teardown errors
    }
  }, []);

  // Sync mute toggle without restarting the video from 0s
  useEffect(() => {
    muteRef.current = mute;
    if (medRef.current?.t === 'vid') {
      medRef.current.el.muted = mute;
    }
  }, [mute]);

  // Always silence & release all video elements on unmount (route change)
  useEffect(() => {
    try {
      const raw = localStorage.getItem('rtj_v3_onboard_manual');
      const parsed = raw ? (JSON.parse(raw) as Record<string, boolean>) : {};
      if (!parsed.review) {
        localStorage.setItem('rtj_v3_onboard_manual', JSON.stringify({ ...parsed, review: true }));
        window.dispatchEvent(new Event('rtj-onboarding-change'));
      }
    } catch {
      // ignore storage restrictions
    }
    return () => {
      if (medRef.current?.t === 'vid') {
        stopVideoEl(medRef.current.el);
      }
      medRef.current = null;
      stopVideoEl(exportVideoRef.current);
      exportVideoRef.current = null;
    };
  }, [stopVideoEl]);

  // Load selected background (image or video)
  useEffect(() => {
    if (medRef.current?.t === 'vid') {
      stopVideoEl(medRef.current.el);
    }
    medRef.current = null;
    if (studioMode !== 'video') return;
    if (!opts.bg || opts.look !== 'horizon') {
      paintPreview();
      return;
    }
    const item = allBgs.find((x) => x.id === opts.bg);
    if (!item) {
      paintPreview();
      return;
    }

    let cancelled = false;
    let createdVideo: HTMLVideoElement | null = null;
    const useCors = needsCors(item.u);
    if (item.t === 'img') {
      const im = new Image();
      if (useCors) im.crossOrigin = 'anonymous';
      im.onload = () => {
        if (cancelled) return;
        medRef.current = { t: 'img', el: im };
        paintPreview();
      };
      im.src = item.u;
    } else {
      const v = document.createElement('video');
      createdVideo = v;
      if (useCors) v.crossOrigin = 'anonymous';
      v.muted = muteRef.current;
      v.loop = true;
      v.playsInline = true;
      v.autoplay = true;
      v.preload = 'auto';
      v.onloadeddata = () => {
        if (cancelled) {
          stopVideoEl(v);
          return;
        }
        medRef.current = { t: 'vid', el: v, src: item.u, cors: useCors };
        v.play().catch(() => {});
        paintPreview();
      };
      v.src = item.u;
    }

    return () => {
      cancelled = true;
      if (createdVideo) {
        stopVideoEl(createdVideo);
      }
      if (medRef.current?.t === 'vid') {
        stopVideoEl(medRef.current.el);
        medRef.current = null;
      }
    };
  }, [studioMode, opts.bg, opts.look, allBgs, paintPreview, stopVideoEl]);

  // Animation loop when video background or horizon preview is active
  useEffect(() => {
    if (studioMode !== 'video' || !selectedTrade) return;
    let raf = 0;
    const t0 = performance.now();
    const tick = () => {
      const ap = ((performance.now() - t0) / 1000) % 5.5;
      const m = medRef.current;
      if (!isRecording && (ap < 2.4 || (m?.t === 'vid' && !m.el.paused && m.el.readyState >= 2))) {
        paintPreview(ap);
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [studioMode, selectedTrade, isRecording, paintPreview]);

  const exportCert2Png = async () => {
    if (!selectedTrade) return;
    if (!hasPlus) {
      const usingCustomBg = Boolean(opts.bg && opts.bg.startsWith('y'));
      const usingVideoBg = Boolean(opts.bg && opts.bg.startsWith('v'));
      if (usingVideoBg) {
        toast(
          L('Ekspor latar video tersedia di paket Pro.', 'Video backdrop export requires Pro plan.'),
          'err'
        );
        openCheckout('pro', 'month');
        return;
      }
      if (opts.size !== 'land' || opts.q === 2 || usingCustomBg) {
        toast(
          L(
            'Ukuran non-Lanskap, kualitas 2× HD, dan background sendiri tersedia di paket Plus.',
            'Non-Landscape ratios, 2× HD quality, and custom backgrounds require Plus plan.'
          ),
          'err'
        );
        openCheckout('plus', 'month');
        return;
      }
    }
    toast(L('Menyiapkan sertifikat…', 'Preparing certificate…'));
    const data = buildCert2Data(selectedTrade, activeAccount, state.cur, state.prof, opts);
    const c = document.createElement('canvas');
    paintCert2(c, cert2Dims.w * opts.q, cert2Dims.h * opts.q, {
      opts,
      data,
      med: medRef.current,
      logo: logoRef.current,
      icon: iconRef.current,
      ap: 99,
    });
    const blob = await new Promise<Blob | null>((ok) => {
      try {
        c.toBlob((b) => ok(b), 'image/png');
      } catch {
        ok(null);
      }
    });
    if (!blob) {
      return toast(
        L('Gagal mengekspor gambar (kemungkinan diblokir CORS).', 'Export failed (CORS blocked).'),
        'err'
      );
    }
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `RTJ-certificate-${selectedTrade.sym}-${selectedTrade.date}.png`;
    a.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 2000);
    toast(L('Sertifikat diunduh', 'Certificate downloaded'));
  };

  const exportCert2Video = async () => {
    if (!selectedTrade) return;
    if (!hasPro) {
      toast(
        L(
          'Unduh Sertifikat Video MP4/WebM (22 latar animasi + suara) tersedia di paket Pro.',
          'Video Certificate export (22 animated backdrops + audio) requires Pro plan.'
        ),
        'err'
      );
      openCheckout('pro', 'month');
      return;
    }
    const m = medRef.current;
    if (opts.look !== 'horizon' || !m || m.t !== 'vid') {
      return toast(L('Pilih background video dulu (Look: Horizon)', 'Pick a video background first'), 'err');
    }
    if (!window.MediaRecorder || !HTMLCanvasElement.prototype.captureStream) {
      return toast(L('Browser ini tidak mendukung rekam video.', 'Browser cannot record video.'), 'err');
    }
    if (isRecording) return;

    setIsRecording(true);
    const data = buildCert2Data(selectedTrade, activeAccount, state.cur, state.prof, opts);
    const s = Math.min(1, 1920 / Math.max(cert2Dims.w, cert2Dims.h));
    const W = Math.round(cert2Dims.w * s) & ~1;
    const Hp = Math.round(cert2Dims.h * s) & ~1;
    const v = document.createElement('video');
    exportVideoRef.current = v;
    if (m.cors) v.crossOrigin = 'anonymous';
    v.playsInline = true;
    v.preload = 'auto';
    v.loop = false;
    v.muted = !opts.snd;
    v.src = m.src;

    let ac: AudioContext | null = null;
    try {
      setStatusMsg(L('Menyiapkan video…', 'Preparing video…'));
      await new Promise<void>((ok, er) => {
        v.onloadeddata = () => ok();
        v.onerror = () => er(new Error('load'));
        v.load();
      });

      const cv = document.createElement('canvas');
      const fc = document.createElement('canvas');
      cv.width = W;
      cv.height = Hp;
      const cx = cv.getContext('2d', { alpha: false });
      if (!cx) throw new Error('no ctx');

      const stream = cv.captureStream(60);
      if (opts.snd) {
        try {
          const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
          ac = new AudioCtx();
          await ac.resume();
          const sr = ac.createMediaElementSource(v);
          const ds = ac.createMediaStreamDestination();
          sr.connect(ds);
          ds.stream.getAudioTracks().forEach((tr) => stream.addTrack(tr));
        } catch {
          // audio optional
        }
      }

      const mt =
        [
          'video/mp4;codecs=avc1.640028,mp4a.40.2',
          'video/mp4;codecs=avc1.42E01E,mp4a.40.2',
          'video/webm;codecs=vp9,opus',
          'video/webm;codecs=vp8,opus',
          'video/webm',
        ].find((x) => MediaRecorder.isTypeSupported(x)) || '';

      const rec = new MediaRecorder(
        stream,
        mt ? { mimeType: mt, videoBitsPerSecond: 20e6 } : { videoBitsPerSecond: 20e6 }
      );
      const chunks: Blob[] = [];
      rec.ondataavailable = (e) => {
        if (e.data && e.data.size) chunks.push(e.data);
      };
      const stopped = new Promise<void>((ok) => {
        rec.onstop = () => ok();
      });

      let fgDone = false;
      const drawFrame = () => {
        const ap = v.currentTime;
        paintCert2(cv, W, Hp, {
          opts,
          data,
          med: { t: 'vid', el: v, src: m.src, cors: m.cors },
          logo: logoRef.current,
          icon: iconRef.current,
          ap,
          layer: 'bg',
          fastBlur: true,
        });
        if (ap < 2.8) {
          paintCert2(fc, W, Hp, {
            opts,
            data,
            med: null,
            logo: logoRef.current,
            icon: iconRef.current,
            ap,
            layer: 'fg',
          });
        } else if (!fgDone) {
          paintCert2(fc, W, Hp, {
            opts,
            data,
            med: null,
            logo: logoRef.current,
            icon: iconRef.current,
            ap: 99,
            layer: 'fg',
          });
          fgDone = true;
        }
        cx.drawImage(fc, 0, 0);
      };

      v.currentTime = 0;
      drawFrame();
      rec.start();
      await v.play().catch(async () => {
        v.muted = true;
        await v.play();
      });

      const dur = Number.isFinite(v.duration) && v.duration > 0 ? v.duration : 0;
      await new Promise<void>((ok) => {
        let fin = false;
        let lt = 0;
        const end = () => {
          if (!fin) {
            fin = true;
            ok();
          }
        };
        v.onended = end;
        v.onerror = end;
        const loop = () => {
          if (fin) return;
          drawFrame();
          const now = performance.now();
          if (now - lt > 400) {
            lt = now;
            setStatusMsg(
              `${L('Merekam video… ', 'Recording video… ')}${
                dur ? `${Math.min(99, Math.round((v.currentTime / dur) * 100))}%` : `${Math.round(v.currentTime)}s`
              }`
            );
          }
          if (v.ended) return end();
          requestAnimationFrame(loop);
        };
        requestAnimationFrame(loop);
      });

      v.pause();
      rec.stop();
      await stopped;
      const ext = /mp4/.test(rec.mimeType || mt) ? 'mp4' : 'webm';
      const blob = new Blob(chunks, { type: rec.mimeType || mt || 'video/webm' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `RTJ-certificate-${selectedTrade.sym}-${selectedTrade.date}.${ext}`;
      a.click();
      window.setTimeout(() => URL.revokeObjectURL(url), 2000);
      toast(L('Video diunduh', 'Video downloaded'));
    } catch {
      toast(L('Gagal membuat video.', 'Failed to create video.'), 'err');
    } finally {
      setIsRecording(false);
      setStatusMsg('');
      stopVideoEl(v);
      if (exportVideoRef.current === v) {
        exportVideoRef.current = null;
      }
      ac?.close().catch(() => {});
    }
  };

  if (!trades.length) {
    return (
      <div className="empty card">
        <div style={{ marginBottom: 10 }}>
          <Award size={36} className="gn" />
        </div>
        <h3>{L('Sertifikat Kinerja Trading', 'Performance Certificate Studio')}</h3>
        <p className="sm">
          {L(
            'Belum ada transaksi. Tambahkan trade terlebih dahulu untuk mencetak sertifikat.',
            'No trades recorded yet. Add your first trade to generate certificates.'
          )}
        </p>
        <button type="button" className="btn y" onClick={() => navigate('/app/add')}>
          + {L('Catat Trade Pertama', 'Add First Trade')}
        </button>
      </div>
    );
  }

  const isVideoBg = opts.look === 'horizon' && medRef.current?.t === 'vid';
  const todayStr = todayIso();

  return (
    <div>
      <div className="row sp" style={{ marginBottom: 14 }}>
        <div>
          <b style={{ fontSize: 18 }}>{L('Certificate Studio', 'Performance Certificate Studio')}</b>
          <div className="sm">
            {L(
              'Studio Kartu Video/PNG serta Share Score Index & Kalender.',
              'Animated Card/Video Studio plus Score Index & Calendar Share.'
            )}
          </div>
        </div>
        <div className="seg">
          <button
            type="button"
            className={studioMode === 'video' ? 'on' : ''}
            onClick={() => setStudioMode('video')}
          >
            <Film size={15} /> Card &amp; Video Studio
          </button>
          <button
            type="button"
            className={studioMode === 'share' ? 'on' : ''}
            onClick={() => setStudioMode('share')}
          >
            <BarChart3 size={15} /> Score &amp; Calendar
          </button>
        </div>
      </div>

      {/* Trade Selector (for video mode) */}
      {studioMode === 'video' && (
        <div className="card" style={{ marginBottom: 14, padding: '12px 16px' }}>
          <div className="row sp">
            <b>{L('Pilih Trade:', 'Select Trade:')}</b>
            <GlassSelect
              style={{ width: 'auto', minWidth: 260, maxWidth: '100%' }}
              align="right"
              searchable={trades.length > 6}
              searchPlaceholder={L('Cari trade…', 'Search trade…')}
              value={String(selectedTrade?.id || '')}
              options={trades
                .slice()
                .reverse()
                .map((x) => ({
                  value: String(x.id),
                  label: `${x.date} · ${x.sym} ${x.dir} (${formatMoneySigned(x.pnl, state.cur)})`,
                }))}
              onChange={(v) => setSelectedTradeId(Number(v))}
            />
          </div>
        </div>
      )}

      {studioMode === 'video' && selectedTrade && (
        <div className="grid ge">
          <div className="card">
            <div className="sh-pv" style={{ marginTop: 0 }}>
              <canvas
                ref={shCvRef}
                className={`shcv ${opts.look === 'horizon' && medRef.current ? 'drag' : ''}`}
                onPointerDown={(e) => {
                  if (opts.look !== 'horizon' || !medRef.current) return;
                  dragRef.current = { x: e.clientX, y: e.clientY, px: opts.px, py: opts.py };
                  e.currentTarget.setPointerCapture(e.pointerId);
                }}
                onPointerMove={(e) => {
                  if (!dragRef.current || !geoRef.current) return;
                  const rect = e.currentTarget.getBoundingClientRect();
                  const q = e.currentTarget.width / rect.width;
                  const g = geoRef.current;
                  const rx = (g.dw - g.W) / 2;
                  const ry = (g.dh - g.Hp) / 2;
                  const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));
                  setOpts((prev) => ({
                    ...prev,
                    px: rx > 1 ? clamp(dragRef.current!.px + ((e.clientX - dragRef.current!.x) * q) / rx, -1, 1) : prev.px,
                    py: ry > 1 ? clamp(dragRef.current!.py + ((e.clientY - dragRef.current!.y) * q) / ry, -1, 1) : prev.py,
                  }));
                }}
                onPointerUp={() => {
                  dragRef.current = null;
                }}
              />
              {isVideoBg && (
                <button
                  type="button"
                  className="sh-snd"
                  onClick={() => setMute((m) => !m)}
                  aria-label={mute ? 'Unmute' : 'Mute'}
                >
                  {mute ? <VolumeX size={16} /> : <Volume2 size={16} />}
                </button>
              )}
            </div>
            <div className="sm" style={{ minHeight: 18, textAlign: 'center', marginBottom: 8, fontSize: 11.5 }}>
              {statusMsg ||
                L(
                  'Geser gambar langsung di kanvas untuk mengatur posisi · Mode Video mendukung ekspor MP4/WebM bersuara.',
                  'Drag directly on the canvas to reposition the backdrop · Video mode supports MP4/WebM export with audio.'
                )}
            </div>
            <div className="sh-two">
              <button type="button" className="btn y" onClick={exportCert2Png}>
                {L('Unduh PNG', 'Download PNG')}
              </button>
              <button
                type="button"
                className="btn y"
                disabled={!isVideoBg || isRecording}
                onClick={exportCert2Video}
              >
                {isRecording
                  ? L('Merekam…', 'Recording…')
                  : hasPro
                    ? L('Unduh Video', 'Download Video')
                    : L('Unduh Video · Pro', 'Download Video · Pro')}
              </button>
            </div>
            <div className="sh-act">
              <button type="button" className="btn sec" onClick={() => window.print()}>
                {L('Cetak', 'Print')}
              </button>
              <button
                type="button"
                className="btn sec"
                onClick={() => {
                  localStorage.setItem('rtj_v3_cert2_def', JSON.stringify({ ...opts, cap: '' }));
                  toast(L('Disimpan sebagai default', 'Saved as default'));
                }}
              >
                {L('Simpan Default', 'Save Default')}
              </button>
            </div>
          </div>

          <div className="card">
            <div className="row" style={{ justifyContent: 'center', marginBottom: 12 }}>
              <span className="sm">Look</span>
              <div className="seg">
                <button
                  type="button"
                  className={opts.look === 'origin' ? 'on' : ''}
                  onClick={() => setOpts((p) => ({ ...p, look: 'origin' }))}
                >
                  Origin
                </button>
                <button
                  type="button"
                  className={opts.look === 'horizon' ? 'on' : ''}
                  onClick={() => setOpts((p) => ({ ...p, look: 'horizon' }))}
                >
                  Horizon
                </button>
              </div>
            </div>

            <div className="sh-tabs">
              {(
                [
                  ['bg', 'Background'],
                  ['adj', L('Penyesuaian', 'Adjust')],
                  ['fmt', 'Format'],
                  ['txt', L('Teks', 'Text')],
                ] as const
              ).map(([k, lbl]) => (
                <button
                  key={k}
                  type="button"
                  className={panelTab === k ? 'on' : ''}
                  onClick={() => setPanelTab(k)}
                >
                  {lbl}
                </button>
              ))}
            </div>

            {panelTab === 'bg' && (
              <div>
                {opts.look !== 'horizon' ? (
                  <p className="sm">
                    {L(
                      'Look “Origin” tidak memakai background. Pilih “Horizon” untuk gambar atau video.',
                      'Look “Origin” has no background. Choose “Horizon” for images or videos.'
                    )}
                  </p>
                ) : (
                  <>
                    <div className="seg" style={{ display: 'flex', marginBottom: 10 }}>
                      {(
                        [
                          ['img', L('Gambar (4)', 'Images (4)')],
                          ['vid', 'Video (22)'],
                          ['yours', 'Yours'],
                        ] as const
                      ).map(([k, lbl]) => (
                        <button
                          key={k}
                          type="button"
                          style={{ flex: 1, justifyContent: 'center' }}
                          className={bgSource === k ? 'on' : ''}
                          onClick={() => setBgSource(k)}
                        >
                          {lbl}
                        </button>
                      ))}
                    </div>

                    {bgSource === 'yours' && (
                      <div style={{ marginBottom: 10 }}>
                        <div className="row" style={{ marginBottom: 8 }}>
                          <input
                            ref={linkInputRef}
                            placeholder="https://… (link gambar / video)"
                            style={{ flex: 1 }}
                          />
                          <button
                            type="button"
                            className="btn y"
                            onClick={() => {
                              const v = linkInputRef.current?.value.trim() || '';
                              if (!/^https?:\/\//i.test(v)) return toast('Link tidak valid', 'err');
                              const isVid = /\.(mp4|webm|mov)(\?|#|$)/i.test(v);
                              if (isVid && !hasPro) {
                                toast(L('Background video sendiri tersedia di paket Pro.', 'Custom video backgrounds require Pro plan.'), 'err');
                                openCheckout('pro', 'month');
                                return;
                              }
                              if (!isVid && !hasPlus) {
                                toast(L('Background gambar sendiri tersedia di paket Plus.', 'Custom image backgrounds require Plus plan.'), 'err');
                                openCheckout('plus', 'month');
                                return;
                              }
                              const it: BgItem = {
                                id: `y${Date.now()}`,
                                t: isVid ? 'vid' : 'img',
                                u: v,
                                n: v.slice(0, 24),
                              };
                              setYours((p) => [it, ...p]);
                              setOpts((p) => ({ ...p, bg: it.id, look: 'horizon' }));
                            }}
                          >
                            + Add
                          </button>
                        </div>
                        <button
                          type="button"
                          className="btn sec"
                          style={{ width: '100%' }}
                          onClick={() => {
                            if (!hasPlus) {
                              toast(
                                L(
                                  'Unggah background sendiri tersedia di paket Plus (gambar) & Pro (video).',
                                  'Custom backgrounds require Plus (images) or Pro (videos).'
                                ),
                                'err'
                              );
                              openCheckout('plus', 'month');
                              return;
                            }
                            shFileRef.current?.click();
                          }}
                        >
                          {L('Unggah gambar / video', 'Upload image / video')}
                        </button>
                        <input
                          ref={shFileRef}
                          type="file"
                          accept="image/*,video/*"
                          hidden
                          onChange={(e) => {
                            const f = e.target.files?.[0];
                            if (!f) return;
                            const isVid = f.type.startsWith('video/');
                            if (isVid && !hasPro) {
                              toast(L('Unggah video sendiri tersedia di paket Pro.', 'Custom video uploads require Pro plan.'), 'err');
                              openCheckout('pro', 'month');
                              e.target.value = '';
                              return;
                            }
                            const url = URL.createObjectURL(f);
                            const it: BgItem = {
                              id: `y${Date.now()}`,
                              t: isVid ? 'vid' : 'img',
                              u: url,
                              n: f.name.slice(0, 22),
                              tmp: true,
                            };
                            setYours((p) => [it, ...p]);
                            setOpts((p) => ({ ...p, bg: it.id, look: 'horizon' }));
                            e.target.value = '';
                          }}
                        />
                      </div>
                    )}

                    <div className="sh-grid">
                      {(bgSource === 'img'
                        ? studioCatalog.images
                        : bgSource === 'vid'
                          ? studioCatalog.videos
                          : yours
                      ).map((it) => (
                        <button
                          key={it.id}
                          type="button"
                          className={`sh-it ${opts.bg === it.id ? 'on' : ''}`}
                          onClick={() => setOpts((p) => ({ ...p, bg: it.id, look: 'horizon' }))}
                        >
                          {it.t === 'vid' && !it.thumb ? (
                            <video className="sh-th" muted preload="none" src={it.u} />
                          ) : (
                            <img className="sh-th" loading="lazy" src={it.thumb || it.u} alt={it.n} />
                          )}
                          {it.t === 'vid' && <span className="sh-play">▶</span>}
                          <span className="sh-nm">{it.n}</span>
                          {opts.bg === it.id && <span className="sh-ck">✓</span>}
                        </button>
                      ))}
                    </div>
                  </>
                )}
              </div>
            )}

            {panelTab === 'adj' && (
              <div>
                {(
                  [
                    ['dim', L('Redupkan', 'Dim'), 0, 90, '%'],
                    ['blur', 'Blur', 0, 20, 'px'],
                    ['zoom', 'Zoom', 100, 250, '%'],
                  ] as const
                ).map(([k, lbl, min, max, unit]) => (
                  <div key={k} className="sh-sl">
                    <div className="row sp">
                      <span className="sm">{lbl}</span>
                      <b>
                        {opts[k]}
                        {unit}
                      </b>
                    </div>
                    <input
                      type="range"
                      min={min}
                      max={max}
                      value={opts[k]}
                      onChange={(e) => setOpts((p) => ({ ...p, [k]: Number(e.target.value) }))}
                    />
                  </div>
                ))}
                <div className="row sp" style={{ margin: '6px 0 12px' }}>
                  <span className="sm">
                    {L('Geser pratinjau untuk memindahkan background.', 'Drag preview to pan background.')}
                  </span>
                  <button
                    type="button"
                    className="ib"
                    onClick={() => setOpts((p) => ({ ...p, px: 0, py: 0 }))}
                  >
                    {L('Tengah', 'Center')}
                  </button>
                </div>
                <div className="sh-r">
                  <span className="lab">{L('Suara video', 'Video sound')}</span>
                  <div className="seg" style={{ width: '100%' }}>
                    <button
                      type="button"
                      style={{ flex: 1, justifyContent: 'center' }}
                      className={opts.snd === 1 ? 'on' : ''}
                      onClick={() => setOpts((p) => ({ ...p, snd: 1 }))}
                    >
                      {L('Ikut diunduh', 'Include')}
                    </button>
                    <button
                      type="button"
                      style={{ flex: 1, justifyContent: 'center' }}
                      className={opts.snd === 0 ? 'on' : ''}
                      onClick={() => setOpts((p) => ({ ...p, snd: 0 }))}
                    >
                      Mute
                    </button>
                  </div>
                </div>
              </div>
            )}

            {panelTab === 'fmt' && (
              <div>
                <div className="sh-r">
                  <span className="lab">{L('Tampilkan', 'Show')}</span>
                  <div className="seg" style={{ width: '100%' }}>
                    {(
                      [
                        ['usd', state.cur],
                        ['pct', '%'],
                        ['r', 'R'],
                      ] as const
                    ).map(([k, lbl]) => (
                      <button
                        key={k}
                        type="button"
                        style={{ flex: 1, justifyContent: 'center' }}
                        className={opts.show === k ? 'on' : ''}
                        onClick={() => setOpts((p) => ({ ...p, show: k }))}
                      >
                        {lbl}
                      </button>
                    ))}
                  </div>
                </div>
                <div className="sh-r">
                  <span className="lab">{L('Gaya', 'Style')}</span>
                  <div className="seg" style={{ width: '100%' }}>
                    {(
                      [
                        ['line', 'Line'],
                        ['none', 'No chart'],
                        ['pl', 'P&L only'],
                      ] as const
                    ).map(([k, lbl]) => (
                      <button
                        key={k}
                        type="button"
                        style={{ flex: 1, justifyContent: 'center' }}
                        className={opts.style === k ? 'on' : ''}
                        onClick={() => setOpts((p) => ({ ...p, style: k }))}
                      >
                        {lbl}
                      </button>
                    ))}
                  </div>
                </div>
                <div className="sh-r">
                  <span className="lab">{L('Statistik', 'Stats')}</span>
                  <div className="seg" style={{ width: '100%' }}>
                    {(
                      [
                        ['div', L('Pemisah', 'Divider')],
                        ['box', L('Berkotak', 'Boxed')],
                        ['plain', L('Polos', 'Plain')],
                      ] as const
                    ).map(([k, lbl]) => (
                      <button
                        key={k}
                        type="button"
                        style={{ flex: 1, justifyContent: 'center' }}
                        className={opts.stats === k ? 'on' : ''}
                        onClick={() => setOpts((p) => ({ ...p, stats: k }))}
                      >
                        {lbl}
                      </button>
                    ))}
                  </div>
                </div>
                <div className="sh-r">
                  <span className="lab">{L('Ukuran', 'Size')}</span>
                  <div>
                    <div className="sh-sz">
                      {CERT2_SIZES.map((s) => {
                        const q = 22 / Math.max(s[3], s[4]);
                        return (
                          <button
                            key={s[0]}
                            type="button"
                            className={opts.size === s[0] ? 'on' : ''}
                            onClick={() => setOpts((p) => ({ ...p, size: s[0] }))}
                          >
                            <span
                              className="sh-ic"
                              style={{ width: Math.round(s[3] * q), height: Math.round(s[4] * q) }}
                            />
                            {L(s[1], s[2])}
                          </button>
                        );
                      })}
                    </div>
                    <div className="sm" style={{ fontSize: 12, marginTop: 6 }}>
                      {L(cert2Dims.descId, cert2Dims.descEn)} · {cert2Dims.w}×{cert2Dims.h}px
                    </div>
                  </div>
                </div>
                <div className="sh-r">
                  <span className="lab">{L('Kualitas PNG', 'PNG Quality')}</span>
                  <div className="seg" style={{ width: '100%' }}>
                    <button
                      type="button"
                      style={{ flex: 1, justifyContent: 'center' }}
                      className={opts.q === 1 ? 'on' : ''}
                      onClick={() => setOpts((p) => ({ ...p, q: 1 }))}
                    >
                      {L('Standar 1×', 'Standard 1×')}
                    </button>
                    <button
                      type="button"
                      style={{ flex: 1, justifyContent: 'center' }}
                      className={opts.q === 2 ? 'on' : ''}
                      onClick={() => {
                        if (!hasPlus) {
                          toast(L('Kualitas Tinggi 2× HD tersedia di paket Plus.', 'High 2× HD quality requires Plus plan.'), 'err');
                          openCheckout('plus', 'month');
                          return;
                        }
                        setOpts((p) => ({ ...p, q: 2 }));
                      }}
                    >
                      {hasPlus ? L('Tinggi 2× HD', 'High 2× HD') : L('Tinggi 2× · Plus', 'High 2× · Plus')}
                    </button>
                  </div>
                </div>
              </div>
            )}

            {panelTab === 'txt' && (
              <div>
                <div className="f">
                  <label>Caption (max 120)</label>
                  <textarea
                    rows={3}
                    maxLength={120}
                    value={opts.cap}
                    placeholder={L('Tulis sesuatu tentang trade ini', 'Say something about this trade')}
                    onChange={(e) => setOpts((p) => ({ ...p, cap: e.target.value }))}
                  />
                </div>
                <div className="row sp">
                  <button
                    type="button"
                    className="ib"
                    onClick={() => setOpts((p) => ({ ...p, cap: '' }))}
                  >
                    {L('Hapus', 'Clear')}
                  </button>
                  <span className="sm">{opts.cap.length}/120</span>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {studioMode === 'share' && (
        <div className="card" style={{ maxWidth: 720, margin: '0 auto' }}>
          <div className="row sp" style={{ marginBottom: 12 }}>
            <b>{L('Bagikan Laporan Performa', 'Share Performance Report')}</b>
            <div className="seg">
              <button
                type="button"
                className={shareKind === 'score' ? 'on' : ''}
                onClick={() => setShareKind('score')}
              >
                Score Index
              </button>
              <button
                type="button"
                className={shareKind === 'cal' ? 'on' : ''}
                onClick={() => setShareKind('cal')}
              >
                P&amp;L Calendar
              </button>
            </div>
          </div>
          <ShareReportContent
            kind={shareKind}
            year={Number(todayStr.slice(0, 4))}
            month={Number(todayStr.slice(5, 7)) - 1}
          />
        </div>
      )}
    </div>
  );
};
