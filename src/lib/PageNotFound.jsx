import { Link, useLocation } from 'react-router-dom';
import { CalendarDays, Home as HomeIcon, TrendingUp } from 'lucide-react';

export default function PageNotFound() {
  const location = useLocation();
  const pageName = location.pathname.replace(/^\/+/, '');

  return (
    <div className="flex min-h-dvh items-center justify-center bg-background px-5 py-10">
      <div className="surface w-full max-w-[420px] rounded-[24px] p-6 text-center animate-fade-in-up">
        <p className="apex-label tabular-nums">404</p>
        <h1 className="mt-2 text-[1.65rem] font-extrabold leading-tight tracking-[-0.03em]">
          Page not found
        </h1>
        <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
          {pageName ? `“/${pageName}” isn’t a screen in Califorge.` : 'That screen doesn’t exist in Califorge.'}
        </p>
        <div className="mt-6 flex flex-col gap-2">
          <Link
            to="/"
            className="apex-press inline-flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-[var(--brand)] px-4 text-sm font-bold text-[var(--brand-fg)]"
          >
            <HomeIcon size={16} /> Return to Today
          </Link>
          <div className="grid grid-cols-2 gap-2">
            <Link
              to="/plan"
              className="surface-subtle apex-press inline-flex h-11 items-center justify-center gap-1.5 rounded-xl px-3 text-xs font-semibold text-foreground"
            >
              <CalendarDays size={14} /> Plan
            </Link>
            <Link
              to="/progress"
              className="surface-subtle apex-press inline-flex h-11 items-center justify-center gap-1.5 rounded-xl px-3 text-xs font-semibold text-foreground"
            >
              <TrendingUp size={14} /> Progress
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}
