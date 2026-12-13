import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  calcScoreIndex,
  formatMoneySigned2,
  hasPlanAccess,
  sum,
  todayIso,
} from '@/core/calc/tradingMath';
import { useAppState } from '@/core/state/AppStateContext';
import { useTranslation } from '@/shared/i18n/useTranslation';
import { Modal } from '@/shared/ui/Modal';
import { useToast } from '@/shared/ui/ToastContext';
import { getStudioBackdrops, ldImg, needsCors, type BgItem } from './videoStudioCanvas';

type ShareKind = 'score' | 'cal';
type ShareSizeId = 'orig' | 'port' | 'sq' | 'f45' | 'w169';

const ORIG_DIMS: Record<ShareKind, [number, number]> = {
  score: [1200, 1166],
  cal: [1800, 1086],
};

const SHARE_SIZES: [ShareSizeId, string, string, number?, number?][] = [
  ['orig', 'Asli', 'Original'],
  ['port', 'Potret', 'Portrait', 1080, 1920],
  ['sq', 'Persegi', 'Square', 1254, 1254],
  ['f45', '4:5', '4:5', 1080, 1350],
  ['w169', '16:9', '16:9', 1920, 1080],
];

const OK_SIZES: Record<ShareKind, ShareSizeId[]> = {
  score: ['orig', 'sq', 'f45', 'port'],
  cal: ['orig', 'w169', 'sq', 'f45', 'port'],
};

const pad = (n: number) => String(n).padStart(2, '0');
const G = '#13F8A1';

export const ShareReportContent: React.FC<{
  kind: ShareKind;
  year?: number;
  month?: number;
}> = ({ kind, year, month }) => {
  const { state, activeAccount, trades } = useAppState();
  const { L, months, weekdays } = useTranslation();
  const { toast } = useToast();

  const today = todayIso();
  const Y = year ?? Number(today.slice(0, 4));
  const M = month ?? Number(today.slice(5, 7)) - 1;

  const studioImages = useMemo(() => getStudioBackdrops().images, []);
  const [bgId, setBgId] = useState<string | null>(studioImages[0]?.id || null);
  const [customBgs, setCustomBgs] = useState<BgItem[]>([]);
  const [dim, setDim] = useState(35);
  const [size, setSize] = useState<ShareSizeId>('orig');
  const [hidePnl, setHidePnl] = useState(0);
  const [quality, setQuality] = useState<1 | 2>(1);

  const cvRef = useRef<HTMLCanvasElement>(null);
  const logoRef = useRef<HTMLImageElement | null>(null);
  const bgImgRef = useRef<HTMLImageElement | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  const allBgs = useMemo(() => [...studioImages, ...customBgs], [studioImages, customBgs]);

  const dims = useMemo(() => {
    const found = SHARE_SIZES.find((a) => a[0] === size);
    if (!found || found[0] === 'orig') {
      return { w: ORIG_DIMS[kind][0], h: ORIG_DIMS[kind][1] };
    }
    return { w: found[3] || 1200, h: found[4] || 1200 };
  }, [kind, size]);

  const paintShare = useCallback(
    (cv: HTMLCanvasElement, W: number, H: number) => {
      cv.width = W;
      cv.height = H;
      const g = cv.getContext('2d');
      if (!g) return;
      const W0 = kind === 'score' ? 1000 : 1600;
      const s = W / W0;
      const H0 = H / s;

      const rr = (x: number, y: number, w: number, h: number, r: number) => {
        g.beginPath();
        g.moveTo(x + r, y);
        g.arcTo(x + w, y, x + w, y + h, r);
        g.arcTo(x + w, y + h, x, y + h, r);
        g.arcTo(x, y + h, x, y, r);
        g.arcTo(x, y, x + w, y, r);
        g.closePath();
      };

      // Background
      g.clearRect(0, 0, W, H);
      g.save();
      rr(0, 0, W, H, 30 * s);
      g.clip();
      g.fillStyle = '#050a0c';
      g.fillRect(0, 0, W, H);
      const im = bgImgRef.current;
      if (im) {
        const sc = Math.max(W / im.width, H / im.height);
        const dw = im.width * sc;
        const dh = im.height * sc;
        g.drawImage(im, (W - dw) / 2, (H - dh) / 2, dw, dh);
      }
      g.fillStyle = `rgba(0,0,0,${dim / 100})`;
      g.fillRect(0, 0, W, H);
      const q = g.createRadialGradient(W * 0.9, H, 0, W * 0.9, H, W * 0.7);
      q.addColorStop(0, 'rgba(19,248,161,.18)');
      q.addColorStop(1, 'rgba(19,248,161,0)');
      g.fillStyle = q;
      g.fillRect(0, 0, W, H);
      g.restore();

      g.save();
      rr(1.5 * s, 1.5 * s, W - 3 * s, H - 3 * s, 30 * s);
      g.strokeStyle = 'rgba(19,248,161,.35)';
      g.lineWidth = 2 * s;
      g.stroke();
      g.restore();

      g.save();
      g.scale(s, s);
      const FF = 'Inter,Poppins,system-ui,sans-serif';
      const T = {
        t: (
          str: string,
          x: number,
          y: number,
          sz: number,
          wt: string,
          col: string,
          al: CanvasTextAlign = 'left'
        ) => {
          g.font = `${wt} ${sz}px ${FF}`;
          g.fillStyle = col;
          g.textAlign = al;
          g.textBaseline = 'alphabetic';
          g.fillText(str, x, y);
        },
        w: (str: string, sz: number, wt: string) => {
          g.font = `${wt} ${sz}px ${FF}`;
          return g.measureText(str).width;
        },
      };
      const fit = (str: string, sz: number, wt: string, maxw: number) => {
        const w = T.w(str, sz, wt);
        return w > maxw ? (sz * maxw) / w : sz;
      };
      const glass = (x: number, y: number, w: number, h: number, r: number) => {
        rr(x, y, w, h, r);
        g.fillStyle = 'rgba(8,16,18,.58)';
        g.fill();
        g.strokeStyle = 'rgba(19,248,161,.26)';
        g.lineWidth = 1.5;
        g.stroke();
      };
      const brand = (x: number, y: number, sz: number) => {
        g.save();
        rr(x, y, sz, sz, sz * 0.22);
        g.clip();
        g.fillStyle = '#000';
        g.fillRect(x, y, sz, sz);
        if (logoRef.current) {
          const b = sz / 40;
          const w = 65 * b;
          const h = (w * logoRef.current.naturalHeight) / logoRef.current.naturalWidth;
          g.drawImage(logoRef.current, x - 12.7 * b, y - 11 * b, w, h);
        }
        g.restore();
      };
      const userName = (state.prof.user || state.prof.name || 'Trader').trim().slice(0, 18);
      const pill = (xr: number, y: number, h: number, name: string) => {
        const fs = h * 0.44;
        const tw = T.w(name, fs, '600');
        const w = h + tw + 30;
        const x = xr - w;
        rr(x, y, w, h, h / 2);
        g.fillStyle = 'rgba(8,14,16,.62)';
        g.fill();
        g.strokeStyle = 'rgba(255,255,255,.16)';
        g.lineWidth = 1.5;
        g.stroke();
        const cx = x + h / 2 + 4;
        const cy = y + h / 2;
        const r = h * 0.34;
        g.beginPath();
        g.arc(cx, cy, r, 0, 6.2832);
        g.fillStyle = 'rgba(19,248,161,.14)';
        g.fill();
        g.strokeStyle = G;
        g.lineWidth = 2;
        g.stroke();
        g.fillStyle = G;
        g.beginPath();
        g.arc(cx, cy - r * 0.22, r * 0.3, 0, 6.2832);
        g.fill();
        g.beginPath();
        g.moveTo(cx - r * 0.55, cy + r * 0.62);
        g.quadraticCurveTo(cx - r * 0.55, cy + r * 0.12, cx, cy + r * 0.12);
        g.quadraticCurveTo(cx + r * 0.55, cy + r * 0.12, cx + r * 0.55, cy + r * 0.62);
        g.closePath();
        g.fill();
        T.t(name, x + h + 8, y + h / 2 + fs * 0.35, fs, '600', '#fff');
      };

      if (kind === 'score') {
        const d = calcScoreIndex(trades, activeAccount.bal);
        const ax = d.ax;
        const m = 40;
        brand(m, 30, 60);
        T.t('Road To Journal', m + 78, 62, 32, '800', '#fff');
        T.t('Trade. Track. Grow.', m + 78, 92, 19, '500', '#a1a1aa');
        pill(W0 - m, 32, 56, userName);
        glass(m, 126, 480, 140, 22);
        T.t('SCORE INDEX', m + 30, 168, 19, '700', '#d4d4d8');
        const sc = d.tot.toFixed(2);
        T.t(sc, m + 30, 246, 92, '800', '#fff');
        T.t('/ 100', m + 30 + T.w(sc, 92, '800') + 14, 246, 30, '500', '#a1a1aa');

        const th = 86;
        const tg = 14;
        const tilesTop = H0 - m - (th * 2 + tg);
        const tw = (W0 - 2 * m - 2 * tg) / 3;
        [0, 1, 2, 3, 4, 5].forEach((ai, i) => {
          const x = m + (i % 3) * (tw + tg);
          const y = tilesTop + Math.floor(i / 3) * (th + tg);
          const a = ax[ai];
          glass(x, y, tw, th, 18);
          g.fillStyle = G;
          g.beginPath();
          g.arc(x + 26, y + th / 2, 7, 0, 6.2832);
          g.fill();
          T.t(a[0], x + 50, y + 36, 19, '500', '#d4d4d8');
          T.t(a[2], x + 50, y + 66, fit(a[2], 27, '700', tw - 70), '700', '#fff');
        });

        const top = 290;
        const bot = tilesTop - 18;
        const space = bot - top;
        const R = Math.max(90, Math.min((space - 170) / 1.9, W0 * 0.26));
        const spare = Math.max(0, (space - 1.9 * R - 170) / 2);
        const cx = W0 / 2;
        const cy = top + spare + R + 87;
        const N = ax.length;
        const ang = (i: number) => -Math.PI / 2 + (i * 2 * Math.PI) / N;
        const pt = (i: number, r: number): [number, number] => [
          cx + r * Math.cos(ang(i)),
          cy + r * Math.sin(ang(i)),
        ];

        [0.25, 0.5, 0.75, 1].forEach((k) => {
          g.beginPath();
          ax.forEach((_, i) => {
            const p = pt(i, R * k);
            if (i) g.lineTo(p[0], p[1]);
            else g.moveTo(p[0], p[1]);
          });
          g.closePath();
          g.strokeStyle = `rgba(255,255,255,${k === 1 ? 0.3 : 0.14})`;
          g.lineWidth = k === 1 ? 2 : 1.2;
          g.stroke();
        });
        ax.forEach((_, i) => {
          const p = pt(i, R);
          g.beginPath();
          g.moveTo(cx, cy);
          g.lineTo(p[0], p[1]);
          g.strokeStyle = 'rgba(255,255,255,.12)';
          g.lineWidth = 1.2;
          g.stroke();
        });
        const dp = ax.map((a, i) => pt(i, (R * a[1]) / 100));
        g.beginPath();
        dp.forEach((p, i) => (i ? g.lineTo(p[0], p[1]) : g.moveTo(p[0], p[1])));
        g.closePath();
        g.fillStyle = 'rgba(19,248,161,.26)';
        g.fill();
        g.strokeStyle = G;
        g.lineWidth = 4;
        g.lineJoin = 'round';
        g.stroke();
        dp.forEach((p) => {
          g.beginPath();
          g.arc(p[0], p[1], 8, 0, 6.2832);
          g.fillStyle = G;
          g.fill();
          g.strokeStyle = '#06130d';
          g.lineWidth = 3;
          g.stroke();
        });
        ax.forEach((a, i) => {
          const c = Math.cos(ang(i));
          const sn = Math.sin(ang(i));
          const p = pt(i, R + 30);
          const al: CanvasTextAlign = c > 0.25 ? 'left' : c < -0.25 ? 'right' : 'center';
          const top2 = p[1] + sn * 30 - 27;
          const v = i === 0 ? a[2].replace(' hari profit', '') : a[2];
          T.t(a[0], p[0], top2 + 20, 22, '500', '#e4e4e7', al);
          T.t(v, p[0], top2 + 48, 26, '700', '#fff', al);
        });
      } else {
        // Calendar Share
        const mp: Record<string, typeof trades> = {};
        trades.forEach((x) => {
          (mp[x.date] = mp[x.date] || []).push(x);
        });
        const first = new Date(Y, M, 1).getDay();
        const dim = new Date(Y, M + 1, 0).getDate();
        const rows: {
          cells: { day: number; k?: string; n?: number; p?: number }[];
          ws: number;
          wd: number;
        }[] = [];
        let row: { day: number; k?: string; n?: number; p?: number }[] = [];
        let ws = 0;
        let wd = 0;
        const flush = () => {
          rows.push({ cells: row, ws, wd });
          row = [];
          ws = 0;
          wd = 0;
        };
        for (let i = 0; i < first; i++) row.push({ day: 0 });
        for (let i = 1; i <= dim; i++) {
          const k = `${Y}-${pad(M + 1)}-${pad(i)}`;
          const a = mp[k];
          const p = a ? sum(a.map((x) => x.pnl)) : 0;
          row.push({ day: i, k, n: a ? a.length : 0, p });
          if (a) {
            ws += p;
            wd++;
          }
          if (row.length === 7) flush();
        }
        if (row.length) flush();

        const title = `${months[M]} ${Y}`;
        const m = 36;
        const gp = 12;
        const totW = 176;
        const dayW = (W0 - 2 * m - gp * 7 - totW) / 7;
        const colX = (i: number) => m + i * (dayW + gp);

        brand(m, 24, 64);
        T.t('Road To Journal', m + 82, 56, 34, '800', '#fff');
        T.t('TRADE. RECORD. GROW.', m + 82, 86, 17, '500', '#a1a1aa');
        T.t(title, W0 / 2, 92, Math.min(68, fit(title, 68, '800', W0 * 0.4)), '800', '#fff', 'center');
        pill(W0 - m, 26, 64, userName);
        weekdays.forEach((w, i) =>
          T.t(w.toUpperCase(), i < 7 ? colX(i) + dayW / 2 : colX(7) + totW / 2, 172, 24, '700', '#fff', 'center')
        );

        const nw = rows.length;
        const top0 = 196;
        const availH = H0 - top0 - m;
        const cellH = Math.min(230, (availH - gp * (nw - 1)) / nw);
        const cy0 = top0 + Math.max(0, (availH - (cellH * nw + gp * (nw - 1))) / 2);
        const amt = (v: number) => (hidePnl ? '••••' : formatMoneySigned2(v, state.cur));

        rows.forEach((r, ri) => {
          const y = cy0 + ri * (cellH + gp);
          r.cells.forEach((c, ci) => {
            const x = colX(ci);
            const has = !!(c.day && (c.n || 0) > 0);
            const win = (c.p || 0) >= 0;
            const col = win ? G : '#ff5a64';
            g.save();
            if (has) {
              g.shadowColor = win ? 'rgba(19,248,161,.55)' : 'rgba(255,90,100,.5)';
              g.shadowBlur = 24;
            }
            rr(x, y, dayW, cellH, 18);
            g.fillStyle = has
              ? win
                ? 'rgba(19,248,161,.17)'
                : 'rgba(255,90,100,.16)'
              : 'rgba(255,255,255,.05)';
            g.fill();
            g.shadowBlur = 0;
            g.strokeStyle = has ? col : 'rgba(255,255,255,.22)';
            g.lineWidth = has ? 1.8 : 1.3;
            g.stroke();
            g.restore();

            if (!c.day) return;
            if (c.k === today) {
              g.beginPath();
              g.arc(x + 28, y + 27, 15, 0, 6.2832);
              g.fillStyle = '#facc15';
              g.fill();
              T.t(String(c.day), x + 28, y + 34, 20, '800', '#1a1400', 'center');
            } else {
              T.t(String(c.day), x + 16, y + 34, 24, '700', '#fff');
            }
            if (has && c.p !== undefined && c.n !== undefined) {
              const sz = fit(amt(c.p), Math.min(38, cellH * 0.27), '800', dayW - 20);
              T.t(amt(c.p), x + dayW / 2, y + cellH * 0.6, sz, '800', col, 'center');
              T.t(
                `${c.n} trade${c.n > 1 ? 's' : ''}`,
                x + dayW / 2,
                y + cellH * 0.83,
                Math.min(21, cellH * 0.16),
                '600',
                '#e4e4e7',
                'center'
              );
            }
          });
          const x = colX(7);
          rr(x, y, totW, cellH, 18);
          g.fillStyle = 'rgba(8,12,14,.64)';
          g.fill();
          g.strokeStyle = 'rgba(255,255,255,.14)';
          g.lineWidth = 1.3;
          g.stroke();
          T.t(
            `${L('MINGGU', 'WEEK')} ${ri + 1}`,
            x + totW / 2,
            y + cellH * 0.28,
            Math.min(21, cellH * 0.17),
            '700',
            '#fff',
            'center'
          );
          if (r.wd) {
            const a = amt(r.ws);
            T.t(
              a,
              x + totW / 2,
              y + cellH * 0.6,
              fit(a, Math.min(36, cellH * 0.26), '800', totW - 20),
              '800',
              r.ws >= 0 ? G : '#ff5a64',
              'center'
            );
          } else {
            T.t('–', x + totW / 2, y + cellH * 0.6, 30, '700', '#a1a1aa', 'center');
          }
          T.t(
            `${r.wd} ${L('hari', 'days')}`,
            x + totW / 2,
            y + cellH * 0.83,
            Math.min(21, cellH * 0.16),
            '600',
            '#e4e4e7',
            'center'
          );
        });
      }
      g.restore();
    },
    [kind, dim, trades, activeAccount.bal, state.cur, state.prof, Y, M, months, weekdays, hidePnl, today, L]
  );

  const renderPreview = useCallback(() => {
    const cv = cvRef.current;
    if (!cv) return;
    const q = 720 / Math.max(dims.w, dims.h);
    paintShare(cv, Math.round(dims.w * q), Math.round(dims.h * q));
  }, [dims, paintShare]);

  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        await Promise.all([400, 500, 600, 700, 800].map((w) => document.fonts.load(`${w} 20px Inter`)));
      } catch {
        // ignore
      }
      if (!logoRef.current) logoRef.current = await ldImg('/icons/RTJ.jpeg');
      const bgObj = allBgs.find((b) => b.id === bgId);
      bgImgRef.current = bgObj ? await ldImg(bgObj.u, needsCors(bgObj.u)) : null;
      if (alive) renderPreview();
    })();
    return () => {
      alive = false;
    };
  }, [bgId, allBgs, renderPreview]);

  useEffect(() => {
    renderPreview();
  }, [renderPreview, dim, size, hidePnl]);

  const makeExportBlob = (): Promise<Blob | null> => {
    const c = document.createElement('canvas');
    paintShare(c, dims.w * quality, dims.h * quality);
    return new Promise((resolve) => {
      try {
        c.toBlob((b) => resolve(b), 'image/png');
      } catch {
        resolve(null);
      }
    });
  };

  const handleDownload = async () => {
    toast(L('Menyiapkan sertifikat…', 'Preparing certificate…'));
    const b = await makeExportBlob();
    if (!b) return toast(L('Gagal mengekspor gambar', 'Failed to export image'), 'err');
    const url = URL.createObjectURL(b);
    const a = document.createElement('a');
    a.href = url;
    a.download =
      kind === 'score'
        ? `RTJ-score-index-${state.acc.replace(/\W+/g, '_')}.png`
        : `RTJ-pnl-calendar-${Y}-${pad(M + 1)}.png`;
    a.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 2000);
    toast(L('Sertifikat diunduh', 'Certificate downloaded'));
  };

  const handleCopy = async () => {
    if (!navigator.clipboard || typeof ClipboardItem === 'undefined') {
      return toast(L('Browser ini tidak mendukung salin gambar', 'Browser cannot copy images'), 'err');
    }
    const b = await makeExportBlob();
    if (!b) return;
    try {
      await navigator.clipboard.write([new ClipboardItem({ 'image/png': b })]);
      toast(L('Gambar disalin', 'Image copied'));
    } catch {
      toast(L('Gagal menyalin gambar', 'Failed to copy image'), 'err');
    }
  };

  const allowedSizes = SHARE_SIZES.filter((s) => OK_SIZES[kind].includes(s[0]));

  return (
    <div>
      <div className="sh-pv">
        <canvas ref={cvRef} className="sxv" />
      </div>

      <div className="sxp">
        <div className="lab">Background</div>
        <div className="row" style={{ marginBottom: 10 }}>
          <button
            type="button"
            className={`chip ${bgId === null ? 'on' : ''}`}
            onClick={() => setBgId(null)}
          >
            {L('Tanpa background', 'No background')}
          </button>
          <button
            type="button"
            className="chip"
            onClick={() => {
              if (!hasPlanAccess(state.settings, 'plus')) {
                return toast(
                  L('Unggah background sendiri tersedia di paket Plus.', 'Custom background requires Plus plan.'),
                  'err'
                );
              }
              fileRef.current?.click();
            }}
          >
            {L('Unggah gambar', 'Upload image')}
          </button>
          <input
            ref={fileRef}
            type="file"
            accept="image/*"
            hidden
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (!f) return;
              const r = new FileReader();
              r.onload = () => {
                const it: BgItem = {
                  id: `y${Date.now()}`,
                  t: 'img',
                  u: String(r.result),
                  n: f.name.slice(0, 22),
                };
                setCustomBgs((p) => [it, ...p]);
                setBgId(it.id);
              };
              r.readAsDataURL(f);
              e.target.value = '';
            }}
          />
        </div>

        <div className="sh-grid">
          {allBgs.map((it) => (
            <button
              key={it.id}
              type="button"
              className={`sh-it ${bgId === it.id ? 'on' : ''}`}
              onClick={() => setBgId(it.id)}
            >
              <img className="sh-th" src={it.u} alt="" />
              <span className="sh-nm">{it.n}</span>
              {bgId === it.id && <span className="sh-ck">✓</span>}
            </button>
          ))}
        </div>

        <div className="sh-sl" style={{ marginTop: 12 }}>
          <div className="row sp">
            <span className="sm">{L('Redupkan', 'Dim')}</span>
            <b>{dim}%</b>
          </div>
          <input
            type="range"
            min={0}
            max={90}
            value={dim}
            onChange={(e) => setDim(Number(e.target.value))}
          />
        </div>

        <div className="lab">{L('Ukuran', 'Size')}</div>
        <div
          className="sh-sz"
          style={{ gridTemplateColumns: `repeat(${allowedSizes.length}, 1fr)` }}
        >
          {allowedSizes.map((s) => {
            const w = s[0] === 'orig' ? ORIG_DIMS[kind][0] : s[3] || 1080;
            const h = s[0] === 'orig' ? ORIG_DIMS[kind][1] : s[4] || 1080;
            const q = 22 / Math.max(w, h);
            return (
              <button
                key={s[0]}
                type="button"
                className={size === s[0] ? 'on' : ''}
                onClick={() => setSize(s[0])}
              >
                <span
                  className="sh-ic"
                  style={{ width: Math.round(w * q), height: Math.round(h * q) }}
                />
                {L(s[1], s[2])}
              </button>
            );
          })}
        </div>
        <div className="sm" style={{ fontSize: 12, margin: '8px 0 6px' }}>
          {dims.w}×{dims.h}px
        </div>

        {kind === 'cal' && (
          <div className="sh-r">
            <span className="lab">{L('Nominal P&L', 'P&L amounts')}</span>
            <div className="seg" style={{ width: '100%' }}>
              <button
                type="button"
                style={{ flex: 1, justifyContent: 'center' }}
                className={hidePnl === 0 ? 'on' : ''}
                onClick={() => setHidePnl(0)}
              >
                {L('Tampilkan', 'Show')}
              </button>
              <button
                type="button"
                style={{ flex: 1, justifyContent: 'center' }}
                className={hidePnl === 1 ? 'on' : ''}
                onClick={() => setHidePnl(1)}
              >
                {L('Sembunyikan', 'Hide')}
              </button>
            </div>
          </div>
        )}

        <div className="sh-r">
          <span className="lab">{L('Kualitas', 'Quality')}</span>
          <div className="seg" style={{ width: '100%' }}>
            <button
              type="button"
              style={{ flex: 1, justifyContent: 'center' }}
              className={quality === 1 ? 'on' : ''}
              onClick={() => setQuality(1)}
            >
              {L('Standar', 'Standard')}
            </button>
            <button
              type="button"
              style={{ flex: 1, justifyContent: 'center' }}
              className={quality === 2 ? 'on' : ''}
              onClick={() => {
                if (!hasPlanAccess(state.settings, 'plus')) {
                  return toast(
                    L('Kualitas Tinggi 2× tersedia di paket Plus.', 'High 2× quality requires Plus plan.'),
                    'err'
                  );
                }
                setQuality(2);
              }}
            >
              {L('Tinggi 2×', 'High 2×')}
            </button>
          </div>
        </div>
      </div>

      <div className="sh-two">
        <button type="button" className="btn y" onClick={handleDownload}>
          {L('Unduh PNG', 'Download PNG')}
        </button>
        <button type="button" className="btn sec" onClick={handleCopy}>
          {L('Salin gambar', 'Copy image')}
        </button>
      </div>
    </div>
  );
};

export const ShareReportModal: React.FC<{
  kind: ShareKind;
  year?: number;
  month?: number;
  open: boolean;
  onClose: () => void;
}> = ({ kind, year, month, open, onClose }) => {
  const { state } = useAppState();
  const { L, months } = useTranslation();
  const today = todayIso();
  const Y = year ?? Number(today.slice(0, 4));
  const M = month ?? Number(today.slice(5, 7)) - 1;

  return (
    <Modal open={open} onClose={onClose} size="share">
      <div className="row sp" style={{ marginBottom: 4 }}>
        <b style={{ fontSize: 18 }}>{L('Cetak sertifikat', 'Print certificate')}</b>
        <button type="button" className="ib" onClick={onClose}>
          ✕
        </button>
      </div>
      <div className="sm">
        {kind === 'score' ? 'Score Index' : `${L('Kalender P&L', 'P&L Calendar')} · ${months[M]} ${Y}`} ·{' '}
        {state.acc}
      </div>
      <ShareReportContent kind={kind} year={Y} month={M} />
    </Modal>
  );
};
