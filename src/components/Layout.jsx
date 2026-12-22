import React from 'react';
import { Outlet, useLocation } from 'react-router-dom';
import BottomNav from '@/components/BottomNav';

export default function Layout() {
  const { pathname } = useLocation();
  // Hide bottom nav during an active workout session, full-screen phase completion review,
  // first-time onboarding, or full-page program creation.
  const inSession = pathname === '/workout'
    || pathname === '/summary'
    || pathname === '/phase-complete'
    || pathname.startsWith('/workout/')
    || pathname === '/onboarding'
    || pathname === '/programs/create';

  return (
    <div className="min-h-full">
      <main
        key={pathname}
        className={`mx-auto max-w-[620px] min-h-screen ${
          inSession ? '' : 'pb-[calc(var(--dock-height)+1.25rem)]'
        }`}
      >
        <Outlet />
      </main>
      {!inSession && <BottomNav />}
    </div>
  );
}
