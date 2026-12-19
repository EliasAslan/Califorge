import React, { useMemo, useState } from 'react';
import { CHANGELOG, CURRENT_VERSION } from '@/lib/changelog';
import { BackButton } from '@/components/DataState';

const TYPE_META = {
  major: { label: 'Major', className: 'bg-[var(--brand)] text-[var(--brand-fg)]' },
  feature: { label: 'Feature', className: 'bg-secondary text-foreground' },
  fix: { label: 'Fix', className: 'border border-border text-muted-foreground' },
};

const FILTERS = [
  { key: 'all', label: 'All' },
  { key: 'major', label: 'Major' },
  { key: 'feature', label: 'Features' },
  { key: 'fix', label: 'Fixes' },
];

export default function VersionHistory() {
  const [filter, setFilter] = useState('all');

  const releases = useMemo(
    () => (filter === 'all' ? CHANGELOG : CHANGELOG.filter((item) => item.type === filter)),
    [filter],
  );

  return (
    <div className="cf-page animate-stagger pb-12 pt-[max(1.5rem,env(safe-area-inset-top))]">
      <BackButton fallback="/profile" label="Settings" />

      <header>
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h1 className="text-[1.875rem] font-semibold leading-[1.12] tracking-[-0.025em]">Version history</h1>
          <span className="tnum inline-flex items-center rounded-full bg-secondary px-2.5 py-1 text-xs font-semibold text-foreground">
            v{CURRENT_VERSION}
          </span>
        </div>
        <p className="mt-1 text-sm text-muted-foreground">
          {CHANGELOG.length} releases · every feature, redesign, and fix shipped in Califorge
        </p>
      </header>

      <div className="mt-5 flex flex-wrap gap-2" role="group" aria-label="Filter updates">
        {FILTERS.map((item) => (
          <button
            key={item.key}
            type="button"
            aria-pressed={filter === item.key}
            onClick={() => setFilter(item.key)}
            className="cf-chip"
          >
            {item.label}
          </button>
        ))}
      </div>

      <div className="mt-6 space-y-5">
        {releases.map((release) => {
          const isCurrent = release.version === CURRENT_VERSION;
          const badge = TYPE_META[release.type] || TYPE_META.feature;
          return (
            <section key={release.version} className="cf-group-card">
              <div className="flex items-start justify-between gap-3 px-4 pt-4 pb-3">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <h2 className="tnum text-[17px] font-semibold leading-none tracking-[-0.015em] text-foreground">
                      v{release.version}
                    </h2>
                    <span className={`inline-flex items-center rounded-full px-2 py-0.5 text-xs font-semibold ${badge.className}`}>
                      {badge.label}
                    </span>
                    {isCurrent && (
                      <span className="inline-flex items-center rounded-full border border-[var(--success)]/40 bg-[var(--success)]/15 px-2 py-0.5 text-xs font-semibold text-foreground">
                        Current
                      </span>
                    )}
                  </div>
                  <p className="mt-1.5 text-sm font-medium text-foreground/90">{release.title}</p>
                </div>
                <time className="tnum shrink-0 pt-0.5 text-xs font-medium text-muted-foreground">
                  {release.date}
                </time>
              </div>

              <ul className="divide-y divide-border/60 border-t border-border/60">
                {release.changes.map((change) => (
                  <li key={change.label} className="px-4 py-3">
                    <p className="text-[13px] font-semibold text-foreground">{change.label}</p>
                    <p className="mt-0.5 text-xs leading-relaxed text-muted-foreground">{change.detail}</p>
                  </li>
                ))}
              </ul>
            </section>
          );
        })}

        {releases.length === 0 && (
          <p className="py-10 text-center text-sm text-muted-foreground">
            No releases match this filter.
          </p>
        )}
      </div>
    </div>
  );
}
