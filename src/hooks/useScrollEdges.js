import { useEffect } from 'react';

const clamp01 = (v) => Math.max(0, Math.min(1, v));
const easeOutQuad = (t) => 1 - (1 - t) * (1 - t);

// Drives top/bottom scroll-edge fade overlays directly via DOM style writes
// inside requestAnimationFrame (zero React re-renders, compositor-only opacity).
// Both fades stay completely hidden (opacity 0) when the container isn't scrolled
// past that edge or when content fits without overflowing.
export default function useScrollEdges(scrollRef, topFadeRef, bottomFadeRef, deps = []) {
  useEffect(() => {
    const el = scrollRef?.current;
    if (!el) return undefined;

    let rafId = 0;
    const update = () => {
      rafId = 0;
      const topEl = topFadeRef?.current;
      const bottomEl = bottomFadeRef?.current;
      const maxScroll = Math.max(0, el.scrollHeight - el.clientHeight);

      if (topEl) {
        const p = maxScroll > 2 ? easeOutQuad(clamp01((el.scrollTop - 2) / 28)) : 0;
        topEl.style.opacity = p.toFixed(3);
      }
      if (bottomEl) {
        const remaining = Math.max(0, maxScroll - el.scrollTop);
        const p = maxScroll > 2 ? easeOutQuad(clamp01((remaining - 2) / 28)) : 0;
        bottomEl.style.opacity = p.toFixed(3);
      }
    };

    const schedule = () => {
      if (!rafId) rafId = requestAnimationFrame(update);
    };

    update();
    el.addEventListener('scroll', schedule, { passive: true });
    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(schedule) : null;
    ro?.observe(el);
    window.addEventListener('resize', schedule, { passive: true });

    return () => {
      if (rafId) cancelAnimationFrame(rafId);
      el.removeEventListener('scroll', schedule);
      ro?.disconnect();
      window.removeEventListener('resize', schedule);
    };
  }, deps);
}
