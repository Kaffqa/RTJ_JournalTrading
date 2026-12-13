const COLORS = ['#6fcf9f', '#f3d77a', '#7cc4ea', '#b48be0', '#e58a87', '#f1f3f6'];

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  s: number;
  r: number;
  vr: number;
  c: string;
  life: number;
}

export function launchConfetti(power = 0.6) {
  if (typeof window === 'undefined') return;
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;

  let cv = document.getElementById('fxConfetti') as HTMLCanvasElement | null;
  if (!cv) {
    cv = document.createElement('canvas');
    cv.id = 'fxConfetti';
    cv.style.cssText = 'position:fixed;inset:0;z-index:95;pointer-events:none';
    document.body.appendChild(cv);
  }
  const cx = cv.getContext('2d');
  if (!cx) return;
  cv.width = window.innerWidth;
  cv.height = window.innerHeight;

  const parts: Particle[] = [];
  const n = Math.round(90 * power + 40);
  [0.25, 0.75].forEach((ox) => {
    for (let i = 0; i < n / 2; i++) {
      const a = -Math.PI / 2 + (Math.random() - 0.5) * 1.5;
      const v = 7 + Math.random() * 9 * power;
      parts.push({
        x: window.innerWidth * ox,
        y: window.innerHeight * 0.85,
        vx: Math.cos(a) * v,
        vy: Math.sin(a) * v,
        s: 6 + Math.random() * 7,
        r: Math.random() * 6,
        vr: (Math.random() - 0.5) * 0.35,
        c: COLORS[(Math.random() * COLORS.length) | 0],
        life: 1.2 + Math.random() * 0.5,
      });
    }
  });

  const loop = () => {
    if (!cv || !cx) return;
    cx.clearRect(0, 0, cv.width, cv.height);
    for (let i = parts.length - 1; i >= 0; i--) {
      const p = parts[i];
      p.vy += 0.16;
      p.vx *= 0.992;
      p.x += p.vx;
      p.y += p.vy;
      p.r += p.vr;
      p.life -= 0.008;
      if (p.life <= 0 || p.y >= cv.height + 40) {
        parts.splice(i, 1);
        continue;
      }
      cx.save();
      cx.globalAlpha = Math.max(0, Math.min(1, p.life));
      cx.translate(p.x, p.y);
      cx.rotate(p.r);
      cx.fillStyle = p.c;
      cx.fillRect(-p.s / 2, -p.s / 3, p.s, p.s * 0.6);
      cx.restore();
    }
    if (parts.length > 0) {
      requestAnimationFrame(loop);
    } else {
      cx.clearRect(0, 0, cv.width, cv.height);
    }
  };
  requestAnimationFrame(loop);
}
