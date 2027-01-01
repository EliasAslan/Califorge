import React, { useEffect, useId, useRef } from 'react';
import { createPortal } from 'react-dom';
import { ArrowRight, X } from 'lucide-react';
import useDialogFocusTrap from '@/hooks/useDialogFocusTrap';

// Welcome sheet shown to existing users when a new feature update ships.
// Brand-new users go straight to /onboarding instead.
export default function ReleaseIntroSheet({
  open,
  onboarding,
  busy = false,
  onStartOnboarding,
  onAcknowledgeUpgrade,
  onOpenChangelog,
}) {
  const titleId = useId();
  const dialogRef = useRef(null);
  const closeRef = useRef(null);

  useDialogFocusTrap(open, dialogRef, closeRef);

  useEffect(() => {
    if (!open) return undefined;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKeyDown = (event) => {
      if (event.key === 'Escape' && !busy) {
        onAcknowledgeUpgrade?.('dismissed');
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [open, busy, onAcknowledgeUpgrade]);

  if (!open || !onboarding || onboarding.mode !== 'upgrade') return null;

  const topHighlights = (onboarding.highlights || []).slice(0, 3);

  return createPortal(
    <div
      className="cf-scrim fixed inset-0 z-[115] flex items-end justify-center p-0 animate-fade-in sm:items-center sm:p-4"
      onClick={() => {
        if (!busy) onAcknowledgeUpgrade?.('dismissed');
      }}
    >
      <section
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        className="cf-sheet max-h-[88dvh] w-full max-w-[440px] overflow-y-auto overscroll-contain rounded-t-[26px] px-6 pt-4 pb-[max(1.25rem,env(safe-area-inset-bottom))] animate-scale-in sm:rounded-[26px] sm:p-6"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="mx-auto mb-4 h-1 w-9 rounded-full bg-border sm:hidden" aria-hidden="true" />

        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="text-[12px] font-semibold text-muted-foreground tabular-nums">
              Update · v{onboarding.toVersion}
            </p>
            <h2 id={titleId} className="mt-1 text-[22px] font-semibold leading-[1.18] tracking-[-0.025em] text-foreground">
              {onboarding.headline}
            </h2>
          </div>
          <button
            ref={closeRef}
            type="button"
            disabled={busy}
            onClick={() => onAcknowledgeUpgrade?.('dismissed')}
            aria-label="Close"
            className="grid h-9 w-9 shrink-0 place-items-center rounded-full text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground disabled:opacity-45"
          >
            <X size={17} strokeWidth={1.75} aria-hidden="true" />
          </button>
        </div>

        {/* Top description about the update and the new Coach onboarding */}
        <p className="mt-3 text-[14.5px] leading-relaxed text-muted-foreground">
          This update brings a new Coach-guided setup that builds a tailored 8-week plan around your goals, gear, schedule, and joints—alongside calmer visuals and rebuilt workout timers.
        </p>

        {onboarding.reassurance && (
          <p className="mt-2 text-[13px] leading-relaxed text-muted-foreground/85">
            {onboarding.reassurance}
          </p>
        )}

        {topHighlights.length > 0 && (
          <ul className="mt-4 divide-y divide-border/50 rounded-2xl bg-secondary/40">
            {topHighlights.map((item) => (
              <li key={item.title} className="px-4 py-3">
                <p className="text-[13.5px] font-semibold text-foreground">{item.title}</p>
                <p className="mt-0.5 text-[12.5px] leading-snug text-muted-foreground">{item.detail}</p>
              </li>
            ))}
          </ul>
        )}

        <p className="mt-4 text-[13.5px] font-medium text-foreground">
          Want to run the quick Coach setup to personalize your workouts?
        </p>

        <div className="mt-4 flex flex-col gap-2.5">
          {onStartOnboarding && (
            <button
              type="button"
              disabled={busy}
              onClick={() => onStartOnboarding()}
              className="cf-press inline-flex h-12 w-full items-center justify-center gap-2 rounded-full px-5 text-[14.5px] font-semibold transition-opacity hover:opacity-95 disabled:opacity-45"
              style={{ background: 'var(--brand)', color: 'var(--brand-fg)' }}
            >
              <span>Personalize my workouts</span>
              <ArrowRight size={16} strokeWidth={2.1} aria-hidden="true" />
            </button>
          )}
          <button
            type="button"
            disabled={busy}
            onClick={() => onOpenChangelog?.()}
            className="cf-press inline-flex h-11 w-full items-center justify-center rounded-full bg-secondary/75 px-5 text-[14px] font-medium text-foreground transition-colors hover:bg-secondary disabled:opacity-45"
          >
            Cool, what&apos;s new?
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={() => onAcknowledgeUpgrade?.('dismissed')}
            className="mx-auto mt-0.5 inline-flex min-h-[38px] items-center justify-center px-3 text-[13px] font-medium text-muted-foreground transition-colors hover:text-foreground disabled:opacity-45"
          >
            Nice, maybe later
          </button>
        </div>
      </section>
    </div>,
    document.body,
  );
}
