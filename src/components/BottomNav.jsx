import React, { useEffect, useRef, useState } from 'react';
import { NavLink, useLocation } from 'react-router-dom';
import { Home, TrendingUp, CalendarDays, History as HistoryIcon } from 'lucide-react';
import ActiveWorkoutBanner from '@/components/ActiveWorkoutBanner';
import { loadActiveSession } from '@/lib/storage';
import { triggerFeedback } from '@/lib/workoutFeedback';

// Primary 4-tab dock: Home → Plan → Progress → History. Settings lives in the header.
const ITEMS = [
  { to: '/', label: 'Home', icon: Home, exact: true },
  { to: '/plan', label: 'Plan', icon: CalendarDays },
  { to: '/progress', label: 'Progress', icon: TrendingUp },
  { to: '/history', label: 'History', icon: HistoryIcon },
];

function getActiveTabIndex(pathname) {
  if (pathname === '/') return 0;
  if (pathname.startsWith('/plan') || pathname.startsWith('/build')) return 1;
  if (pathname.startsWith('/progress')) return 2;
  if (pathname.startsWith('/history')) return 3;
  return -1;
}

export default function BottomNav() {
  const navRef = useRef(null);
  const publishRef = useRef(() => {});
  const { pathname } = useLocation();
  const [hasStrip, setHasStrip] = useState(false);
  const activeIndex = getActiveTabIndex(pathname);

  useEffect(() => {
    const syncStrip = () => {
      const session = loadActiveSession();
      const active = Boolean(session && !session.finishedAt && session.exercises?.length);
      setHasStrip(active && pathname !== '/');
    };
    syncStrip();
    window.addEventListener('califorge:session-changed', syncStrip);
    return () => window.removeEventListener('califorge:session-changed', syncStrip);
  }, [pathname]);

  // Publish the live dock height so Layout can reserve exactly the right space.
  useEffect(() => {
    const el = navRef.current;
    if (!el) return undefined;

    let frame = 0;
    let timer = 0;
    const publish = () => {
      const rect = el.getBoundingClientRect();
      const height = Math.max(0, window.innerHeight - rect.top);
      document.documentElement.style.setProperty('--dock-height', `${Math.round(height)}px`);
    };
    const schedule = () => {
      cancelAnimationFrame(frame);
      clearTimeout(timer);
      publish();
      frame = requestAnimationFrame(publish);
      timer = setTimeout(publish, 80);
    };

    publishRef.current = schedule;
    schedule();

    const resize = new ResizeObserver(schedule);
    resize.observe(el);
    const mutation = new MutationObserver(schedule);
    mutation.observe(el, { childList: true, subtree: true });
    window.addEventListener('califorge:session-changed', schedule);
    window.addEventListener('resize', schedule);

    return () => {
      cancelAnimationFrame(frame);
      clearTimeout(timer);
      resize.disconnect();
      mutation.disconnect();
      window.removeEventListener('califorge:session-changed', schedule);
      window.removeEventListener('resize', schedule);
      document.documentElement.style.removeProperty('--dock-height');
    };
  }, []);

  useEffect(() => {
    const timer = setTimeout(() => publishRef.current(), 0);
    return () => clearTimeout(timer);
  }, [pathname]);

  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-0 z-40">
      <div aria-hidden="true" className="cf-bottom-fade" />
      <nav
        ref={navRef}
        aria-label="Primary"
        className="pointer-events-auto relative px-4 pb-[max(0.875rem,env(safe-area-inset-bottom))]"
      >
        <div
          className={`dock-chrome mx-auto w-full max-w-[440px] overflow-hidden transition-[border-radius] duration-200 ${
            hasStrip ? 'rounded-[28px]' : 'rounded-full'
          }`}
        >
          <ActiveWorkoutBanner />
          <div className="relative grid grid-cols-4 p-1.5">
            {/* Sliding luminous active indicator */}
            <span
              aria-hidden="true"
              className="pointer-events-none absolute inset-y-1.5 left-1.5 w-[calc((100%-0.75rem)/4)] rounded-full transition-[transform,opacity] duration-300"
              style={{
                opacity: activeIndex >= 0 ? 1 : 0,
                transform: `translate3d(${Math.max(0, activeIndex) * 100}%, 0, 0)`,
                transitionTimingFunction: 'cubic-bezier(0.22, 1, 0.36, 1)',
                background: 'color-mix(in srgb, var(--brand) 14%, hsl(var(--foreground) / 0.06))',
                boxShadow: 'inset 0 1px 0 hsl(0 0% 100% / 0.12), 0 0 0 1px color-mix(in srgb, var(--brand) 22%, transparent)',
              }}
            />

            {ITEMS.map(({ to, label, icon: Icon, exact }) => (
              <NavLink
                key={to}
                to={to}
                end={exact}
                onClick={(event) => {
                  triggerFeedback('selection');
                  if (pathname === to && window.scrollY > 12) {
                    event.preventDefault();
                    const reduced = document.documentElement.dataset.reduceMotion === 'true'
                      || window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
                    window.scrollTo({ top: 0, behavior: reduced ? 'instant' : 'smooth' });
                  }
                }}
                className={({ isActive }) =>
                  `group relative z-10 flex h-[56px] flex-col items-center justify-center gap-1 rounded-full outline-none transition-[color,transform] duration-150 active:scale-[0.94] focus-visible:ring-2 focus-visible:ring-[var(--brand)] ${
                    isActive ? 'text-foreground' : 'text-muted-foreground/70 hover:text-foreground'
                  }`
                }
              >
                {({ isActive }) => (
                  <>
                    <Icon
                      size={21}
                      strokeWidth={isActive ? 2.15 : 1.75}
                      aria-hidden="true"
                      className="transition-[color,transform] duration-200 ease-out group-active:scale-95"
                      style={isActive ? { color: 'var(--brand)' } : undefined}
                    />
                    <span
                      className={`text-[11px] leading-none tracking-[0.01em] transition-colors duration-200 ${
                        isActive ? 'font-semibold text-foreground' : 'font-medium'
                      }`}
                    >
                      {label}
                    </span>
                  </>
                )}
              </NavLink>
            ))}
          </div>
        </div>
      </nav>
    </div>
  );
}
