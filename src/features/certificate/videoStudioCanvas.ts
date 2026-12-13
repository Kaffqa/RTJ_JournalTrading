import {
  CURRENCY_SYMBOL,
  formatMoneySigned2,
} from '@/core/calc/tradingMath';
import type { CurrencyCode, Trade, TradingAccount, UserProfile } from '@/core/types/journal';
import { MEDIA_BG_BASE } from '@/shared/mediaUrl';
import {
  BUILTIN_SYMBOL_SVG,
  CF,
  inferSymbolLogo,
  symbolBase,
  SYMBOL_MAP,
  symFlagUrl,
  type SymbolLogoSpec,
} from '@/shared/symbols/symbolDatabase';

export interface Cert2Options {
  look: 'origin' | 'horizon';
  bg: string | null;
  dim: number;
  blur: number;
  zoom: number;
  px: number;
  py: number;
  show: 'usd' | 'pct' | 'r';
  style: 'line' | 'none' | 'pl';
  stats: 'div' | 'box' | 'plain';
  border: number;
  round: number;
  size: 'land' | 'port' | 'w169' | 'sq' | 'f45';
  q: 1 | 2;
  cap: string;
  snd: number;
}

export interface BgItem {
  id: string;
  t: 'img' | 'vid';
  u: string;
  n: string;
  thumb?: string;
  tmp?: boolean;
}

export const MEDIA_BASE_URL = MEDIA_BG_BASE;

export function needsCors(src: string): boolean {
  if (!/^https?:/i.test(src)) return false;
  if (typeof window === 'undefined') return true;
  try {
    return new URL(src, window.location.origin).origin !== window.location.origin;
  } catch {
    return true;
  }
}

export const CERT2_SIZES: [Cert2Options['size'], string, string, number, number, string, string][] = [
  ['land', 'Lanskap', 'Landscape', 1800, 947, 'Cocok untuk X dan Discord', 'Best for X, Discord'],
  ['port', 'Potret', 'Portrait', 1080, 1920, 'Cocok untuk Story dan TikTok', 'Best for Stories and TikTok'],
  ['w169', '16:9', '16:9', 1920, 1080, 'Cocok untuk YouTube', 'Best for YouTube'],
  ['sq', 'Persegi', 'Square', 1254, 1254, 'Cocok untuk feed', 'Best for feeds'],
  ['f45', '4:5', '4:5', 1080, 1350, 'Cocok untuk Instagram', 'Best for Instagram'],
];

export const CERT2_IMGS: BgItem[] = [1, 2, 3, 4].map((i, idx) => ({
  id: `i${idx}`,
  t: 'img',
  u: `${MEDIA_BASE_URL}/gambar${i}.webp`,
  thumb: `${MEDIA_BASE_URL}/gambar${i}.webp`,
  n: `gambar${i}.webp`,
}));

export const CERT2_VIDS: BgItem[] = Array.from({ length: 22 }, (_, i) => i + 1).map((i) => ({
  id: `v${i}`,
  t: 'vid',
  u: `${MEDIA_BASE_URL}/video${i}.mp4`,
  thumb: `${MEDIA_BASE_URL}/posters/video${i}.webp`,
  n: `video${i}.mp4`,
}));

/**
 * Resolves Studio image & video backdrops with optional remote database overrides
 * (ready for Convex File Storage `mediaAssets` hydration in Phase 2).
 */
export function getStudioBackdrops(remoteBackdrops?: BgItem[]): {
  images: BgItem[];
  videos: BgItem[];
  all: BgItem[];
} {
  if (remoteBackdrops && remoteBackdrops.length > 0) {
    const images = remoteBackdrops.filter((x) => x.t === 'img');
    const videos = remoteBackdrops.filter((x) => x.t === 'vid');
    return { images, videos, all: [...images, ...videos] };
  }
  return {
    images: CERT2_IMGS,
    videos: CERT2_VIDS,
    all: [...CERT2_IMGS, ...CERT2_VIDS],
  };
}

export const DEFAULT_CERT2_OPTS: Cert2Options = {
  look: 'horizon',
  bg: CERT2_IMGS[0].id,
  dim: 30,
  blur: 0,
  zoom: 100,
  px: 0,
  py: 0,
  show: 'usd',
  style: 'none',
  stats: 'div',
  border: 0,
  round: 1,
  size: 'land',
  q: 1,
  cap: '',
  snd: 1,
};

export type LoadedMedia =
  | { t: 'img'; el: HTMLImageElement }
  | { t: 'vid'; el: HTMLVideoElement; src: string; cors: boolean };

export interface LoadedPairIcon {
  sp: SymbolLogoSpec;
  imgs: (HTMLImageElement | null)[];
  cu: HTMLImageElement | null;
}

export const ldImg = (src: string, cors = false): Promise<HTMLImageElement | null> =>
  new Promise((resolve) => {
    const im = new Image();
    if (cors) im.crossOrigin = 'anonymous';
    im.onload = () => resolve(im);
    im.onerror = () => resolve(null);
    im.src = src;
  });

export async function loadPairIcon(sym: string): Promise<LoadedPairIcon> {
  const sp = inferSymbolLogo(sym);
  const b = symbolBase(sym);
  const urls =
    sp.t === 'fx'
      ? [symFlagUrl(CF[sp.a], 80), symFlagUrl(CF[sp.b], 80)]
      : sp.t === 'f'
        ? [symFlagUrl(sp.cc, 80)]
        : sp.t === 'i'
          ? [sp.u]
          : [];
  const imgs = await Promise.all(urls.map((u) => ldImg(u, true)));
  const cu = BUILTIN_SYMBOL_SVG[b] ? await ldImg(BUILTIN_SYMBOL_SVG[b]) : null;
  return { sp, imgs, cu };
}

const rr = (g: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) => {
  g.beginPath();
  g.moveTo(x + r, y);
  g.arcTo(x + w, y, x + w, y + h, r);
  g.arcTo(x + w, y + h, x, y + h, r);
  g.arcTo(x, y + h, x, y, r);
  g.arcTo(x, y, x + w, y, r);
  g.closePath();
};

function drawIcon(
  g: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  r: number,
  ic: LoadedPairIcon
) {
  const sp = ic.sp;
  const one = (x: number, img: HTMLImageElement | null) => {
    g.save();
    g.beginPath();
    g.arc(x, cy, r, 0, 6.2832);
    g.clip();
    if (img) {
      const s = Math.max((2 * r) / img.width, (2 * r) / img.height);
      g.drawImage(img, x - (img.width * s) / 2, cy - (img.height * s) / 2, img.width * s, img.height * s);
    } else {
      const c = 'c' in sp ? sp.c : ['#444', '#111'];
      const q = g.createLinearGradient(x - r, cy - r, x + r, cy + r);
      q.addColorStop(0, c[0]);
      q.addColorStop(1, c[1]);
      g.fillStyle = q;
      g.fillRect(x - r, cy - r, 2 * r, 2 * r);
      if ('l' in sp && sp.l) {
        g.fillStyle = ('k' in sp && sp.k) || '#fff';
        g.font = `800 ${r * 0.85}px Inter,sans-serif`;
        g.textAlign = 'center';
        g.textBaseline = 'middle';
        g.fillText(sp.l, x, cy + 0.5);
      }
    }
    g.restore();
    g.strokeStyle = 'rgba(0,0,0,.55)';
    g.lineWidth = 1;
    g.beginPath();
    g.arc(x, cy, r, 0, 6.2832);
    g.stroke();
  };

  if (ic.cu) {
    one(cx, ic.cu);
    return r * 2;
  }
  if (sp.t === 'fx') {
    one(cx, ic.imgs[0] || null);
    one(cx + r * 0.95, ic.imgs[1] || null);
    return r * 2 + r * 0.95;
  }
  one(cx, ic.imgs[0] || null);
  return r * 2;
}

export function buildCert2Data(
  trade: Trade,
  account: TradingAccount,
  cur: CurrencyCode,
  prof: UserProfile,
  opts: Cert2Options
) {
  const w = trade.pnl >= 0;
  const bal = account.bal || 1;
  const r = Math.abs(+trade.rr || 0);
  let amt = formatMoneySigned2(trade.pnl, cur);
  if (opts.show === 'pct') {
    const v = (trade.pnl / bal) * 100;
    amt = `${v < 0 ? '-' : '+'}${Math.abs(v).toFixed(2)}%`;
  } else if (opts.show === 'r' && r) {
    amt = `${w ? '+' : '-'}${r.toFixed(2)}R`;
  }
  const nm = (v: string | number) => {
    const n = parseFloat(String(v));
    return Number.isNaN(n)
      ? '–'
      : n.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 5 });
  };
  const dt = new Date(`${trade.date}T00:00:00`);
  const sorted = account.t
    .slice()
    .sort((a, b) => a.date.localeCompare(b.date) || a.id - b.id);
  const idx = sorted.findIndex((y) => y.id === trade.id);
  let e = 0;
  const eq = sorted
    .slice(0, idx + 1)
    .map((y) => (e += y.pnl))
    .slice(-24);

  const bs = symbolBase(trade.sym);
  const symEntry = SYMBOL_MAP[bs];
  const name = symEntry?.n || '';
  const unit = /futures/i.test(name) ? ' pts' : '';

  return {
    sym: trade.sym,
    name,
    cc: cur,
    long: trade.dir === 'Buy',
    w,
    amt,
    eq,
    date: Number.isNaN(dt.getTime())
      ? trade.date
      : dt.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }),
    ret: r ? `${w ? '+' : '-'}${r.toFixed(2)}R return` : '',
    st: [
      ['ENTRY', nm(trade.entry), unit, '#8b8b95'],
      ['EXIT', nm(trade.exit), unit, '#8b8b95'],
      ['SIZE', String(+trade.lot || 0), ' lots', '#fff'],
    ] as [string, string, string, string][],
    user: (prof.user || prof.name || 'Trader').trim(),
    curSym: CURRENCY_SYMBOL[cur] || '$',
  };
}

let blurOffscreen: HTMLCanvasElement | null = null;

export function paintCert2(
  cv: HTMLCanvasElement,
  W: number,
  Hp: number,
  params: {
    opts: Cert2Options;
    data: ReturnType<typeof buildCert2Data>;
    med: LoadedMedia | null;
    logo: HTMLImageElement | null;
    icon: LoadedPairIcon | null;
    ap?: number;
    layer?: '' | 'bg' | 'fg';
    fastBlur?: boolean;
    onGeo?: (geo: { dw: number; dh: number; W: number; Hp: number }) => void;
  }
) {
  const { opts: o, data: d, med: m, logo, icon: pairIcon, ap = 99, layer = '', fastBlur = false, onGeo } = params;
  const k = W / 593;
  const hu0 = Hp / k;
  const rA = hu0 / 593;
  const c = rA <= 0.6 ? 1 : Math.min(1.8, 1 + (rA - 0.6) * 0.7);
  const W0 = 593 / c;
  const hu = hu0 / c;
  const wide = W0 >= 480;

  const sg = (a: number, b: number) => {
    const x = Math.max(0, Math.min(1, (ap - a) / (b - a)));
    return 1 - Math.pow(1 - x, 3);
  };
  const cnt = (s: string, p: number) =>
    p >= 1
      ? s
      : s.replace(/\d[\d,]*\.?\d*/, (n) => {
          const dc = (n.split('.')[1] || '').length;
          return (parseFloat(n.replace(/,/g, '')) * p).toLocaleString('en-US', {
            minimumFractionDigits: dc,
            maximumFractionDigits: dc,
          });
        });

  if (cv.width !== W || cv.height !== Hp) {
    cv.width = W;
    cv.height = Hp;
  }
  const g = cv.getContext('2d');
  if (!g) return;
  g.clearRect(0, 0, W, Hp);

  if (layer !== 'fg') {
    g.save();
    if (o.round) {
      rr(g, 0, 0, W, Hp, 18 * k * c);
      g.clip();
    }
    g.fillStyle = '#050505';
    g.fillRect(0, 0, W, Hp);
    const hor = o.look === 'horizon';
    if (hor && m) {
      const mw = m.t === 'img' ? m.el.naturalWidth : m.el.videoWidth;
      const mh = m.t === 'img' ? m.el.naturalHeight : m.el.videoHeight;
      if ((m.t === 'img' || m.el.readyState >= 2) && mw && mh) {
        const sc = Math.max(W / mw, Hp / mh) * (o.zoom / 100);
        const dw = mw * sc;
        const dh = mh * sc;
        const x = (W - dw) / 2 + (o.px * (dw - W)) / 2;
        const y = (Hp - dh) / 2 + (o.py * (dh - Hp)) / 2;
        onGeo?.({ dw, dh, W, Hp });
        if (o.blur > 0 && fastBlur) {
          const f = Math.max(2, Math.round((o.blur * W) / 720 / 2));
          const sw = Math.max(8, Math.round(dw / f));
          const sh = Math.max(8, Math.round(dh / f));
          blurOffscreen = blurOffscreen || document.createElement('canvas');
          if (blurOffscreen.width !== sw || blurOffscreen.height !== sh) {
            blurOffscreen.width = sw;
            blurOffscreen.height = sh;
          }
          blurOffscreen.getContext('2d')?.drawImage(m.el, 0, 0, sw, sh);
          g.save();
          g.imageSmoothingEnabled = true;
          g.imageSmoothingQuality = 'high';
          g.drawImage(blurOffscreen, x, y, dw, dh);
          g.restore();
        } else {
          g.save();
          if (o.blur > 0 && 'filter' in g) {
            g.filter = `blur(${((o.blur * W) / 720).toFixed(1)}px)`;
          }
          g.drawImage(m.el, x, y, dw, dh);
          g.restore();
        }
      }
      g.fillStyle = `rgba(0,0,0,${o.dim / 100})`;
      g.fillRect(0, 0, W, Hp);
      const gr = g.createLinearGradient(0, 0, W * 0.64, 0);
      gr.addColorStop(0, 'rgba(0,0,0,.85)');
      gr.addColorStop(1, 'rgba(0,0,0,0)');
      g.fillStyle = gr;
      g.fillRect(0, 0, W, Hp);
    } else if (!hor) {
      const q = g.createRadialGradient(W * 0.92, 0, 0, W * 0.92, 0, W * 0.75);
      q.addColorStop(0, 'rgba(19,248,161,.16)');
      q.addColorStop(1, 'rgba(19,248,161,0)');
      g.fillStyle = q;
      g.fillRect(0, 0, W, Hp);
      const q2 = g.createRadialGradient(0, Hp, 0, 0, Hp, W * 0.6);
      q2.addColorStop(0, 'rgba(19,248,161,.09)');
      q2.addColorStop(1, 'rgba(19,248,161,0)');
      g.fillStyle = q2;
      g.fillRect(0, 0, W, Hp);
    }
    g.restore();
  }

  if (layer !== 'bg') {
    g.save();
    g.scale(k * c, k * c);
    const FF = 'Inter,Poppins,system-ui,sans-serif';
    const ctxLetter = g as CanvasRenderingContext2D & { letterSpacing?: string };
    const t = (
      s: string,
      x: number,
      y: number,
      sz: number,
      wt: string | number,
      col: string,
      ls = 0,
      al: CanvasTextAlign = 'left'
    ) => {
      g.font = `${wt} ${sz}px ${FF}`;
      g.fillStyle = col;
      g.textAlign = al;
      g.textBaseline = 'alphabetic';
      if ('letterSpacing' in ctxLetter) ctxLetter.letterSpacing = `${ls}px`;
      g.fillText(s, x, y);
      const w = g.measureText(s).width;
      if ('letterSpacing' in ctxLetter) ctxLetter.letterSpacing = '0px';
      return w;
    };
    const mw = (s: string, sz: number, wt: string | number, ls = 0) => {
      g.font = `${wt} ${sz}px ${FF}`;
      if ('letterSpacing' in ctxLetter) ctxLetter.letterSpacing = `${ls}px`;
      const w = g.measureText(s).width;
      if ('letterSpacing' in ctxLetter) ctxLetter.letterSpacing = '0px';
      return w;
    };

    const X0 = 40;
    const XR = W0 - 40;
    const dy = Math.max(0, (hu - 312) * 0.45);
    const pl = o.style === 'pl';
    const GC = d.w ? '#fff' : '#ff5a64';
    const hasCap = !!(o.cap && o.cap.trim());
    const ly = hu - (hasCap ? 100 : 82);
    const lineY = hu - 44;
    const fy = hu - 22;

    if (o.round) rr(g, 0.5, 0.5, W0 - 1, hu - 1, 18);
    else g.rect(0.5, 0.5, W0 - 1, hu - 1);
    g.strokeStyle = 'rgba(255,255,255,.12)';
    g.lineWidth = 1;
    g.stroke();

    // Date Pill
    {
      const dtx = d.date.toUpperCase();
      const dtw = mw(dtx, 10, 600, 0.6);
      const pw = 10 + 13 + 7 + dtw + 11;
      const pxp = W0 - 30 - pw;
      const pyp = 22;
      rr(g, pxp, pyp, pw, 22, 11);
      g.fillStyle = 'rgba(40,48,66,.55)';
      g.fill();
      const cx = pxp + 10;
      const cy = pyp + 5;
      g.save();
      g.strokeStyle = '#e4e4e7';
      g.fillStyle = '#e4e4e7';
      g.lineWidth = 1.2;
      rr(g, cx, cy + 1.5, 13, 11.5, 2.5);
      g.stroke();
      g.beginPath();
      g.moveTo(cx, cy + 5.5);
      g.lineTo(cx + 13, cy + 5.5);
      g.moveTo(cx + 3.5, cy);
      g.lineTo(cx + 3.5, cy + 3);
      g.moveTo(cx + 9.5, cy);
      g.lineTo(cx + 9.5, cy + 3);
      g.stroke();
      [
        [3, 8.2],
        [6.5, 8.2],
        [10, 8.2],
        [3, 10.9],
        [6.5, 10.9],
      ].forEach((p) => g.fillRect(cx + p[0] - 0.65, cy + p[1] - 0.65, 1.3, 1.3));
      g.restore();
      t(dtx, pxp + 10 + 13 + 7, pyp + 15, 10, 600, '#e4e4e7', 0.6);
    }

    // Header
    const hy = 80 + dy;
    const fr = 13;
    const iw = pairIcon ? drawIcon(g, X0 + fr, hy - 8, fr, pairIcon) : fr * 2;
    const sx = X0 + iw + 10;
    const sw = t(d.sym, sx, hy, 21, 700, '#fff', -0.2);
    const lb = d.long ? 'LONG' : 'SHORT';
    const lw = mw(lb, 9, 600, 0.8) + 18;
    const lx = sx + sw + 10;
    rr(g, lx, hy - 17, lw, 19, 9.5);
    g.strokeStyle = 'rgba(255,255,255,.4)';
    g.lineWidth = 1;
    g.stroke();
    t(lb, lx + lw / 2 + 0.4, hy - 4, 9, 600, '#e4e4e7', 0.8, 'center');
    if (d.name) t(d.name, sx, hy + 17, 11, 500, '#a1a1aa', 0);

    // Net P&L
    const ay = pl ? hu / 2 + 14 : 168 + dy;
    const suf = o.show === 'usd' ? d.cc : '';
    const sufw = suf ? mw(suf, 14, 600, 0.6) + 9 : 0;
    let sz = pl ? (wide ? 56 : 66) : wide ? 42 : 48;
    const maxw =
      (o.style === 'line'
        ? wide
          ? 270
          : W0 - 80
        : pl
          ? W0 - 80
          : wide
            ? 360
            : W0 - 80) - sufw;
    const aw0 = mw(d.amt, sz, 700, -1);
    if (aw0 > maxw) sz = (sz * maxw) / aw0;
    const aw = mw(d.amt, sz, 700, -1);
    t('NET P&L', X0, pl ? ay - sz * 0.75 - 8 : ay - 40, 9, 600, '#a1a1aa', 1.4);
    if (o.border) {
      rr(g, X0 - 7, ay - sz * 0.86, aw + 14 + sufw, sz * 1.12, 10);
      g.strokeStyle = d.w ? 'rgba(19,248,161,.75)' : 'rgba(255,90,100,.75)';
      g.lineWidth = 1.3;
      g.stroke();
    }
    const pa = sg(0, 1.2);
    g.save();
    g.globalAlpha = Math.min(1, pa * 2);
    t(cnt(d.amt, pa), X0, ay, sz, 700, GC, -1);
    if (suf) t(suf, X0 + aw + 9, ay - 3, 14, 600, '#a1a1aa', 0.6);
    g.restore();
    if (d.ret) t(d.ret, X0, ay + (pl ? sz * 0.45 : 20), 12.5, 500, '#a1a1aa', 0);

    // Mini equity line
    if (o.style === 'line') {
      const cx0 = wide ? 330 : X0;
      const cx1 = XR;
      const y0 = wide ? ay - 52 : ay + 46;
      const y1 = wide ? ay + 22 : Math.min(ly - 26, y0 + 110);
      if (y1 - y0 >= 36) {
        g.save();
        g.beginPath();
        g.rect(cx0 - 4, 0, (cx1 - cx0 + 8) * sg(0.4, 2.2), hu);
        g.clip();
        let e = d.eq.slice();
        if (e.length < 2) e = [0, e[0] || 0];
        const mn = Math.min(...e);
        const mx = Math.max(...e);
        const rg = mx - mn || 1;
        const pts = e.map((v, i): [number, number] => [
          cx0 + (i / (e.length - 1)) * (cx1 - cx0),
          y1 - ((v - mn) / rg) * (y1 - y0),
        ]);
        const lc = e[e.length - 1] >= e[0] ? '#13F8A1' : '#ff5a64';
        const gf = g.createLinearGradient(0, y0, 0, y1);
        gf.addColorStop(0, `${lc}55`);
        gf.addColorStop(1, `${lc}00`);
        g.beginPath();
        pts.forEach((p, i) => (i ? g.lineTo(p[0], p[1]) : g.moveTo(p[0], p[1])));
        g.lineTo(cx1, y1);
        g.lineTo(cx0, y1);
        g.closePath();
        g.fillStyle = gf;
        g.fill();
        g.beginPath();
        pts.forEach((p, i) => (i ? g.lineTo(p[0], p[1]) : g.moveTo(p[0], p[1])));
        g.strokeStyle = lc;
        g.lineWidth = 1.8;
        g.lineJoin = 'round';
        g.stroke();
        const lp = pts[pts.length - 1];
        g.fillStyle = lc;
        g.beginPath();
        g.arc(lp[0], lp[1], 2.6, 0, 6.2832);
        g.fill();
        g.restore();
      }
    }

    // Stats row
    if (!pl) {
      const mode = o.stats;
      const stp = Math.min(135, (W0 - 80) / 3);
      const dv = mode === 'div';
      d.st.forEach((a, i) => {
        const x = X0 + i * stp;
        const q = sg(0.5 + i * 0.25, 1.3 + i * 0.25);
        g.save();
        g.globalAlpha = q;
        g.translate(0, (1 - q) * 16);
        if (mode === 'box') {
          rr(g, x - 8, ly - 14, stp - 6, 42, 8);
          g.fillStyle = 'rgba(255,255,255,.04)';
          g.fill();
          g.strokeStyle = 'rgba(255,255,255,.1)';
          g.lineWidth = 1;
          g.stroke();
        }
        if (dv && i > 0) {
          g.strokeStyle = 'rgba(255,255,255,.5)';
          g.lineWidth = 1;
          g.beginPath();
          g.moveTo(x - 28, ly - 10);
          g.lineTo(x - 28, ly + 20);
          g.stroke();
        }
        const tx = mode === 'box' ? x + 2 : x;
        t(a[0], tx, ly, 8.5, 600, '#a1a1aa', 1.1);
        const lim = stp - (dv ? 36 : 18);
        let vs = 13.5;
        const tot = mw(a[1], vs, 600, 0) + (a[2] ? mw(a[2], vs, 500, 0) : 0);
        if (tot > lim) vs = (vs * lim) / tot;
        const w1 = mw(a[1], vs, 600, 0);
        t(cnt(a[1], q), tx, ly + 17, vs, 600, '#fff', 0);
        if (a[2]) t(a[2], tx + w1, ly + 17, vs, 500, a[3], 0);
        g.restore();
      });
    }

    // Caption
    if (hasCap) {
      g.font = `400 11.5px ${FF}`;
      const ws = `“${o.cap.trim()}”`.split(/\s+/);
      const mxw = W0 - 80;
      const ls: string[] = [];
      let cur = '';
      ws.forEach((w) => {
        const tr = cur ? `${cur} ${w}` : w;
        if (g.measureText(tr).width > mxw && cur) {
          ls.push(cur);
          cur = w;
        } else cur = tr;
      });
      if (cur) ls.push(cur);
      const l3 = ls.slice(0, 3);
      l3.forEach((ln, i) =>
        t(ln, X0, lineY - 9 - (l3.length - 1 - i) * 15, 11.5, '400', '#e4e4e7', 0)
      );
    }

    // Footer
    const lg = g.createLinearGradient(X0, 0, XR, 0);
    lg.addColorStop(0, 'rgba(212,175,90,.9)');
    lg.addColorStop(0.3, 'rgba(255,255,255,.55)');
    lg.addColorStop(1, 'rgba(255,255,255,.2)');
    g.strokeStyle = lg;
    g.lineWidth = 1;
    g.beginPath();
    g.moveTo(X0, lineY);
    g.lineTo(XR, lineY);
    g.stroke();

    g.save();
    rr(g, X0, fy - 15, 20, 20, 5);
    g.clip();
    g.fillStyle = '#000';
    g.fillRect(X0, fy - 15, 20, 20);
    if (logo) {
      const b = 20 / 40;
      const iw2 = 65 * b;
      const ih = iw2 * (logo.naturalHeight / logo.naturalWidth);
      g.drawImage(logo, X0 - 12.7 * b, fy - 15 - 11 * b, iw2, ih);
    }
    g.restore();

    g.strokeStyle = '#c9a24a';
    g.lineWidth = 1.2;
    g.beginPath();
    g.moveTo(X0 + 30, fy - 13);
    g.lineTo(X0 + 30, fy + 3);
    g.stroke();
    const bw2 = t('Road To Journal', X0 + 40, fy, 10, 600, '#fff', 1.4);
    const uw = mw(d.user, 10.5, 500, 0);
    const ux = XR - uw - 17;
    if (ux > X0 + 40 + bw2 + 20) {
      t(d.user, XR, fy, 10.5, 500, '#e4e4e7', 0, 'right');
      g.fillStyle = '#e4e4e7';
      g.beginPath();
      g.arc(ux, fy - 8.5, 3.2, 0, 6.2832);
      g.fill();
      g.beginPath();
      g.moveTo(ux - 5.5, fy + 1);
      g.quadraticCurveTo(ux - 5.5, fy - 4.5, ux, fy - 4.5);
      g.quadraticCurveTo(ux + 5.5, fy - 4.5, ux + 5.5, fy + 1);
      g.closePath();
      g.fill();
    }

    g.restore();
  }
}
