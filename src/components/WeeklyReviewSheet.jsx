import React, { useEffect, useId, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { ArrowRight, Check, RotateCcw, SkipForward, X } from 'lucide-react';
import useDialogFocusTrap from '@/hooks/useDialogFocusTrap';

const OUTCOME_TITLES = {
  all_completed: 'Week complete',
  completed_with_skips: 'Week wrapped up',
  deload_completed: 'Deload complete',
  incomplete: 'Week review',
  missed_all: 'Week review',
};

// Calm, explicit weekly progression sheet. Never auto-advances; presents exact
// session counts and distinct choices for catching up, repeating, or advancing.
export default function WeeklyReviewSheet({
  open,
  weekInstance,
  review,
  program,
  busy = false,
  onResolve,
  onClose,
}) {
  const titleId = useId();
  const dialogRef = useRef(null);
  const closeRef = useRef(null);
  const [selectedCarryover, setSelectedCarryover] = useState([]);

  useDialogFocusTrap(open, dialogRef, closeRef);

  const unfinishedSlots = useMemo(
    () => (weekInstance?.slots || []).filter((s) => s.status !== 'completed'),
    [weekInstance],
  );

  useEffect(() => {
    if (!open) return undefined;
    setSelectedCarryover(unfinishedSlots.map((s) => s.slotId));
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKeyDown = (event) => {
      if (event.key === 'Escape' && !busy) onClose?.();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [open, busy, onClose, unfinishedSlots]);

  if (!open || !review || !weekInstance) return null;

  const totalSlots = weekInstance.slots.length;
  const completedCount = review.summary.completedSlotIds.length;
  const skippedCount = review.summary.skippedSlotIds.length;
  const incompleteCount = review.summary.incompleteSlotIds.length;
  const phaseInfo = review.summary.phaseTransition;
  const totalWeeks = program?.durationWeeks || 8;
  const title = OUTCOME_TITLES[review.outcome] || 'Week review';

  const toggleSlot = (slotId) => {
    setSelectedCarryover((prev) =>
      prev.includes(slotId) ? prev.filter((id) => id !== slotId) : [...prev, slotId],
    );
  };

  const advanceLabel = phaseInfo.isCycleComplete
    ? 'Finish cycle'
    : phaseInfo.recommendRepeatFinalWeek
      ? `Advance to Week ${weekInstance.weekNumber + 1} anyway`
      : `Advance to Week ${weekInstance.weekNumber + 1}`;

  return createPortal(
    <div
      className="cf-scrim fixed inset-0 z-[110] flex items-end justify-center p-0 animate-fade-in sm:items-center sm:p-4"
      onClick={() => { if (!busy) onClose?.(); }}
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
              {title}
            </h2>
            <p className="mt-0.5 text-xs font-medium text-muted-foreground tabular-nums">
              Week {weekInstance.weekNumber} of {totalWeeks}
              {weekInstance.attemptNumber > 1 ? ` · Attempt ${weekInstance.attemptNumber}` : ''}
            </p>
          </div>
          <button
            ref={closeRef}
            type="button"
            disabled={busy}
            onClick={() => onClose?.()}
            aria-label="Close weekly review"
            className="grid h-9 w-9 shrink-0 place-items-center rounded-xl border border-border bg-secondary/50 text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground disabled:opacity-45"
          >
            <X size={16} strokeWidth={1.5} aria-hidden="true" />
          </button>
        </div>

        <div className="mt-4 grid grid-cols-3 gap-2 rounded-2xl border border-border/70 bg-secondary/30 p-3">
          <div>
            <p className="text-xs text-muted-foreground">Completed</p>
            <p className="mt-0.5 text-lg font-semibold tabular-nums text-foreground">
              {completedCount}/{totalSlots}
            </p>
          </div>
          <div>
            <p className="text-xs text-muted-foreground">Skipped</p>
            <p className="mt-0.5 text-lg font-semibold tabular-nums text-foreground">
              {skippedCount}
            </p>
          </div>
          <div>
            <p className="text-xs text-muted-foreground">Remaining</p>
            <p className="mt-0.5 text-lg font-semibold tabular-nums text-foreground">
              {incompleteCount}
            </p>
          </div>
        </div>

        {phaseInfo.isPhaseEnd && !phaseInfo.isCycleComplete && (
          <div className="mt-3 rounded-xl border border-border/70 bg-secondary/20 px-3.5 py-3 text-sm leading-relaxed text-muted-foreground">
            {phaseInfo.recommendRepeatFinalWeek ? (
              <p>
                You completed {phaseInfo.completedSlotsInPhase} of {phaseInfo.plannedSlotsInPhase} planned
                sessions in this phase. Repeating Week {weekInstance.weekNumber} is recommended before
                starting {phaseInfo.nextPhaseName || 'the next phase'}, or you can advance now.
              </p>
            ) : (
              <p>
                Phase complete. Next up: <span className="font-medium text-foreground">{phaseInfo.nextPhaseName || 'Next phase'}</span>.
              </p>
            )}
          </div>
        )}

        {unfinishedSlots.length > 0 && (
          <div className="mt-4">
            <p className="text-xs font-medium text-muted-foreground">
              Unfinished sessions (select to catch up)
            </p>
            <ul className="mt-2 space-y-1.5">
              {unfinishedSlots.map((slot) => {
                const checked = selectedCarryover.includes(slot.slotId);
                return (
                  <li key={slot.slotId}>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => toggleSlot(slot.slotId)}
                      aria-pressed={checked}
                      className={`flex w-full items-center justify-between gap-3 rounded-xl border px-3 py-2.5 text-left text-sm transition-colors ${
                        checked
                          ? 'border-foreground/30 bg-secondary text-foreground'
                          : 'border-border/70 bg-secondary/20 text-muted-foreground hover:text-foreground'
                      }`}
                    >
                      <span className="min-w-0 flex-1 truncate font-medium">{slot.workoutName}</span>
                      <span className="inline-flex shrink-0 items-center gap-1.5 text-xs text-muted-foreground">
                        {slot.status === 'skipped' ? (
                          <>
                            <SkipForward size={14} strokeWidth={1.5} aria-hidden="true" />
                            <span>Skipped</span>
                          </>
                        ) : checked ? (
                          <Check size={16} strokeWidth={1.5} className="text-foreground" aria-hidden="true" />
                        ) : (
                          <span>Leave</span>
                        )}
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          </div>
        )}

        <div className="mt-5 flex flex-col gap-2">
          <button
            type="button"
            disabled={busy}
            onClick={() => onResolve?.({ type: 'advance_next_week' })}
            className="cf-press inline-flex h-12 w-full items-center justify-center gap-2 rounded-xl px-4 text-sm font-semibold transition-opacity hover:opacity-90 disabled:opacity-45"
            style={{ background: 'var(--brand)', color: 'var(--brand-fg)' }}
          >
            <span>{busy ? 'Saving…' : advanceLabel}</span>
            <ArrowRight size={16} strokeWidth={1.5} aria-hidden="true" />
          </button>

          {unfinishedSlots.length > 0 && (
            <button
              type="button"
              disabled={busy || selectedCarryover.length === 0}
              onClick={() => onResolve?.({ type: 'repeat_unfinished_workouts', selectedSlotIds: selectedCarryover })}
              className="cf-press inline-flex h-11 w-full items-center justify-center gap-2 rounded-xl border border-border bg-secondary/50 px-4 text-sm font-medium text-foreground transition-colors hover:bg-secondary disabled:opacity-45"
            >
              <span>Catch up selected ({selectedCarryover.length})</span>
            </button>
          )}

          <button
            type="button"
            disabled={busy}
            onClick={() => onResolve?.({ type: 'repeat_entire_week' })}
            className="cf-press inline-flex h-11 w-full items-center justify-center gap-2 rounded-xl border border-border bg-transparent px-4 text-sm font-medium text-muted-foreground transition-colors hover:bg-secondary/40 hover:text-foreground disabled:opacity-45"
          >
            <RotateCcw size={16} strokeWidth={1.5} aria-hidden="true" />
            <span>Repeat entire Week {weekInstance.weekNumber}</span>
          </button>
        </div>
      </section>
    </div>,
    document.body,
  );
}
