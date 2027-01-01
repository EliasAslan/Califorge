import React, { useEffect, useRef } from 'react';
import { Outlet, useLocation } from 'react-router-dom';
import BottomNav from '@/components/BottomNav';

export default function Layout() {
  const { pathname } = useLocation();
  const topFadeRef = useRef(null);

  // Hide bottom nav during an active workout session, full-screen phase completion review,
  // first-time onboarding, or full-page program creation.
  const inSession = pathname === '/workout'
    || pathname === '/summary'
    || pathname === '/phase-complete'
    || pathname.startsWith('/workout/')
    || pathname === '/onboarding'
    || pathname === '/programs/create';

  const widePage = pathname === '/'
    || pathname === '/plan'
    || pathname === '/progress'
    || pathname === '/build'
    || pathname === '/profile';

  // Drive the top scroll fade purely from scrollY (0 at rest, smoothly fading in
  // only once content begins to scroll beneath the top edge — zero React re-renders).
  useEffect(() => {
    const el = topFadeRef.current;
    if (!el || inSession) return undefined;

    let rafId = 0;
    const apply = () => {
      rafId = 0;
      const y = window.scrollY || document.documentElement.scrollTop || 0;
      // Stay completely invisible for the first 4px, then ease out smoothly over the next 44px.
      const raw = Math.max(0, Math.min(1, (y - 4) / 44));
      const progress = 1 - (1 - raw) * (1 - raw);
      el.style.opacity = progress.toFixed(3);
      el.style.transform = `translate3d(0, ${((1 - progress) * -6).toFixed(2)}px, 0)`;
    };

    const onScroll = () => {
      if (!rafId) rafId = requestAnimationFrame(apply);
    };

    apply();
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onScroll, { passive: true });
    return () => {
      if (rafId) cancelAnimationFrame(rafId);
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('resize', onScroll);
    };
  }, [inSession, pathname]);

  return (
    <div className="min-h-full">
      {!inSession && <div ref={topFadeRef} aria-hidden="true" className="cf-top-fade" />}
      <main
        key={pathname}
        className={`mx-auto min-h-screen ${
          widePage ? 'max-w-[620px] lg:max-w-[980px]' : 'max-w-[620px]'
        } ${
          inSession ? '' : 'pb-[calc(var(--dock-height)+1.75rem)]'
        }`}
      >
        <Outlet />
      </main>
      {!inSession && <BottomNav />}
    </div>
  );
}
