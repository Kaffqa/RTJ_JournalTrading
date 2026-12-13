import { useEffect, useRef, useState } from 'react';

let lastScrollStamp = 0;

if (typeof window !== 'undefined') {
  window.addEventListener(
    'scroll',
    () => {
      lastScrollStamp = performance.now();
    },
    { passive: true }
  );
}

/**
 * Mengaktifkan animasi scroll-reveal berbasis IntersectionObserver pada elemen `[data-reveal]`
 * di dalam container landing page, menghormati `prefers-reduced-motion`.
 */
export function useLandingReveal(rootRef: React.RefObject<HTMLElement | null>) {
  useEffect(() => {
    const root = rootRef.current;
    if (!root) return;

    const nodes = Array.from(root.querySelectorAll<HTMLElement>('[data-reveal]'));
    if (!nodes.length) return;

    const reducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

    if (reducedMotion || typeof IntersectionObserver === 'undefined') {
      nodes.forEach((el) => el.setAttribute('data-revealed', 'true'));
      return;
    }

    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            entry.target.setAttribute('data-revealed', 'true');
            observer.unobserve(entry.target);
          }
        });
      },
      {
        threshold: 0.06,
        rootMargin: '0px 0px -24px 0px',
      }
    );

    nodes.forEach((el) => observer.observe(el));
    return () => observer.disconnect();
  }, [rootRef]);
}

/**
 * Melacak apakah halaman sudah di-scroll melewati threshold untuk memadatkan navbar.
 */
export function useScrolledHeader(threshold = 28): boolean {
  const [scrolled, setScrolled] = useState(false);

  useEffect(() => {
    let raf = 0;
    const update = () => {
      raf = 0;
      const next = window.scrollY > threshold;
      setScrolled((prev) => (prev === next ? prev : next));
    };
    const onScroll = () => {
      if (!raf) raf = window.requestAnimationFrame(update);
    };

    update();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => {
      window.removeEventListener('scroll', onScroll);
      if (raf) window.cancelAnimationFrame(raf);
    };
  }, [threshold]);

  return scrolled;
}

/**
 * Mengembalikan handler pointer ringan untuk efek specular sheen Liquid Glass (`--mx`, `--my`)
 * pada kartu interaktif di perangkat desktop. Melewati update saat user sedang aktif scroll
 * agar frame rate scroll tetap mulus.
 */
export function useSpecularPointer() {
  const frameRef = useRef<number>(0);

  useEffect(() => {
    return () => {
      if (frameRef.current) window.cancelAnimationFrame(frameRef.current);
    };
  }, []);

  const canHover =
    typeof window !== 'undefined' &&
    window.matchMedia?.('(hover: hover) and (pointer: fine)').matches;

  const onPointerMove = (e: React.PointerEvent<HTMLElement>) => {
    if (!canHover) return;
    if (performance.now() - lastScrollStamp < 140) return;

    const target = e.currentTarget;
    const clientX = e.clientX;
    const clientY = e.clientY;
    if (frameRef.current) window.cancelAnimationFrame(frameRef.current);
    frameRef.current = window.requestAnimationFrame(() => {
      const rect = target.getBoundingClientRect();
      const xPct = Math.max(0, Math.min(100, ((clientX - rect.left) / rect.width) * 100));
      const yPct = Math.max(0, Math.min(100, ((clientY - rect.top) / rect.height) * 100));
      target.style.setProperty('--mx', `${xPct.toFixed(1)}%`);
      target.style.setProperty('--my', `${yPct.toFixed(1)}%`);
    });
  };

  const onPointerLeave = (e: React.PointerEvent<HTMLElement>) => {
    e.currentTarget.style.setProperty('--mx', '50%');
    e.currentTarget.style.setProperty('--my', '12%');
  };

  return { onPointerMove, onPointerLeave };
}
