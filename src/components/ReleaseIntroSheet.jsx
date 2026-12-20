import React, { useEffect, useId, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { ArrowRight, Check, X } from 'lucide-react';
import useDialogFocusTrap from '@/hooks/useDialogFocusTrap';
import { GOAL_OPTIONS, MAX_PRIMARY_GOALS } from '@/domain/athleteProfile';

// Calm cohort-aware sheet:
// - New users see Welcome + optional 0-2 goal selection (or instant skip).
// - Existing upgrading users see a plain-language summary of what changed.
export default function ReleaseIntroSheet({
  open,
  onboarding,
  busy = false,
  onCompleteWelcome,
  onAcknowledgeUpgrade,
  onOpenChangelog,
}) {
  const titleId = useId();
  const dialogRef = useRef(null);
  const closeRef = useRef(null);
  const [selectedPrimary, setSelectedPrimary] = useState([]);

  useDialogFocusTrap(open, dialogRef, closeRef);

  useEffect(() => {
    if (!open) return undefined;
    setSelectedPrimary([]);
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKeyDown = (event) => {
      if (event.key === 'Escape' && !busy) {
        if (onboarding?.mode === 'welcome') onCompleteWelcome?.({ action: 'skipped', primaryGoals: [] });
        else onAcknowledgeUpgrade?.('dismissed');
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [open, busy, onboarding?.mode, onCompleteWelcome, onAcknowledgeUpgrade]);

  if (!open || !onboarding || onboarding.mode === 'none') return null;

  const isWelcome = onboarding.mode === 'welcome';

  const toggleGoal = (goalId) => {
    setSelectedPrimary((prev) => {
      if (prev.includes(goalId)) return prev.filter((id) => id !== goalId);
      if (prev.length >= MAX_PRIMARY_GOALS) return prev;
      return [...prev, goalId];
    });
  };

  return createPortal(
    <div
      className="cf-scrim fixed inset-0 z-[115] flex items-end justify-center p-0 animate-fade-in sm:items-center sm:p-4"
      onClick={() => {
        if (busy) return;
        if (isWelcome) onCompleteWelcome?.({ action: 'skipped', primaryGoals: [] });
        else onAcknowledgeUpgrade?.('dismissed');
      }}
    >
      <section
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        className="cf-sheet w-full max-w-[440px] rounded-t-[24px] px-5 pt-4 pb-[max(1.25rem,env(safe-area-inset-bottom))] animate-scale-in sm:rounded-[24px] sm:p-5"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="mx-auto mb-3 h-1 w-9 rounded-full bg-border sm:hidden" aria-hidden="true" />

        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 id={titleId} className="text-lg font-semibold leading-snug tracking-[-0.02em] text-foreground">
              {onboarding.headline}
            </h2>
            {!isWelcome && (
              <p className="mt-0.5 text-xs font-medium text-muted-foreground tabular-nums">
                Version {onboarding.toVersion}
              </p>
            )}
          </div>
          <button
            ref={closeRef}
            type="button"
            disabled={busy}
            onClick={() => {
              if (isWelcome) onCompleteWelcome?.({ action: 'skipped', primaryGoals: [] });
              else onAcknowledgeUpgrade?.('dismissed');
            }}
            aria-label="Close"
            className="grid h-9 w-9 shrink-0 place-items-center rounded-xl border border-border bg-secondary/50 text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground disabled:opacity-45"
          >
            <X size={16} strokeWidth={1.5} aria-hidden="true" />
          </button>
        </div>

        {onboarding.reassurance && (
          <p className="mt-2.5 text-sm leading-relaxed text-muted-foreground">
            {onboarding.reassurance}
          </p>
        )}

        {isWelcome ? (
          <div className="mt-4">
            <p className="text-xs font-medium text-muted-foreground">
              Optional primary focus (up to {MAX_PRIMARY_GOALS})
            </p>
            <div className="mt-2 flex flex-wrap gap-2">
              {GOAL_OPTIONS.map((goal) => {
                const selected = selectedPrimary.includes(goal.id);
                const maxed = !selected && selectedPrimary.length >= MAX_PRIMARY_GOALS;
                return (
                  <button
                    key={goal.id}
                    type="button"
                    disabled={busy || maxed}
                    aria-pressed={selected}
                    onClick={() => toggleGoal(goal.id)}
                    className={`cf-press inline-flex items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-medium transition-colors disabled:opacity-40 ${
                      selected
                        ? 'border-foreground/30 bg-secondary text-foreground'
                        : 'border-border/70 bg-secondary/20 text-muted-foreground hover:text-foreground'
                    }`}
                  >
                    {selected && <Check size={14} strokeWidth={1.5} aria-hidden="true" />}
                    <span>{goal.label}</span>
                  </button>
                );
              })}
            </div>
          </div>
        ) : (
          onboarding.highlights.length > 0 && (
            <ul className="mt-4 divide-y divide-border/60 rounded-2xl border border-border/70 bg-secondary/20">
              {onboarding.highlights.map((item) => (
                <li key={item.title} className="px-3.5 py-3">
                  <p className="text-sm font-medium text-foreground">{item.title}</p>
                  <p className="mt-0.5 text-xs leading-relaxed text-muted-foreground">{item.detail}</p>
                </li>
              ))}
            </ul>
          )
        )}

        <div className="mt-5 flex flex-col gap-2">
          {isWelcome ? (
            <>
              <button
                type="button"
                disabled={busy}
                onClick={() => onCompleteWelcome?.({ action: 'completed', primaryGoals: selectedPrimary })}
                className="cf-press inline-flex h-12 w-full items-center justify-center gap-2 rounded-xl px-4 text-sm font-semibold transition-opacity hover:opacity-90 disabled:opacity-45"
                style={{ background: 'var(--brand)', color: 'var(--brand-fg)' }}
              >
                <span>{selectedPrimary.length > 0 ? 'Save focus and start' : 'Start with built-in program'}</span>
                <ArrowRight size={16} strokeWidth={1.5} aria-hidden="true" />
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={() => onCompleteWelcome?.({ action: 'skipped', primaryGoals: [] })}
                className="cf-press inline-flex h-11 w-full items-center justify-center rounded-xl border border-border bg-transparent px-4 text-sm font-medium text-muted-foreground transition-colors hover:bg-secondary/40 hover:text-foreground disabled:opacity-45"
              >
                Skip for now
              </button>
            </>
          ) : (
            <>
              <button
                type="button"
                disabled={busy}
                onClick={() => onAcknowledgeUpgrade?.('dismissed')}
                className="cf-press inline-flex h-12 w-full items-center justify-center gap-2 rounded-xl px-4 text-sm font-semibold transition-opacity hover:opacity-90 disabled:opacity-45"
                style={{ background: 'var(--brand)', color: 'var(--brand-fg)' }}
              >
                <span>Continue to Today</span>
                <ArrowRight size={16} strokeWidth={1.5} aria-hidden="true" />
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={() => onOpenChangelog?.()}
                className="cf-press inline-flex h-11 w-full items-center justify-center rounded-xl border border-border bg-transparent px-4 text-sm font-medium text-muted-foreground transition-colors hover:bg-secondary/40 hover:text-foreground disabled:opacity-45"
              >
                See version history
              </button>
            </>
          )}
        </div>
      </section>
    </div>,
    document.body,
  );
}
