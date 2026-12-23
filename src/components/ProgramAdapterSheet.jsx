import React, { useEffect, useId, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { AlertTriangle, Check, SlidersHorizontal, X } from 'lucide-react';
import useDialogFocusTrap from '@/hooks/useDialogFocusTrap';
import { adaptProgramForAthlete, resolveGenerationConfig } from '@/engine/programAdapter';
import { mergeAthleteProfileWithSettings } from '@/domain/athleteProfile';
import { getExercise } from '@/lib/programData';

const DAYS_OPTIONS = [2, 3, 4, 5];
const WEEKS_OPTIONS = [4, 6, 8, 12];
const EXP_OPTIONS = ['Beginner', 'Intermediate', 'Advanced'];

// Calm personalized program draft generator.
// Previews the full structure, rationale, and warnings before saving; never
// silently replaces the currently active program.
export default function ProgramAdapterSheet({
  open,
  athleteProfile,
  settings,
  sessions = [],
  busy = false,
  onClose,
  onSaveDraft,
}) {
  const titleId = useId();
  const dialogRef = useRef(null);
  const closeRef = useRef(null);
  const [daysPerWeek, setDaysPerWeek] = useState(3);
  const [durationWeeks, setDurationWeeks] = useState(6);
  const [experience, setExperience] = useState('Intermediate');
  const [customName, setCustomName] = useState('');

  useDialogFocusTrap(open, dialogRef, closeRef);

  useEffect(() => {
    if (!open) return undefined;
    const cfg = resolveGenerationConfig(athleteProfile);
    setDaysPerWeek(cfg.daysPerWeek);
    setDurationWeeks(cfg.durationWeeks);
    setExperience(cfg.experience);
    setCustomName('');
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
  }, [open, busy, onClose]);

  const effectiveProfile = useMemo(
    () => mergeAthleteProfileWithSettings(athleteProfile, settings),
    [athleteProfile, settings],
  );

  const preview = useMemo(() => {
    if (!open) return null;
    return adaptProgramForAthlete({
      athleteProfile: effectiveProfile,
      daysPerWeek,
      durationWeeks,
      experience,
      sessions,
      programId: `prog_adapted_${daysPerWeek}d_${durationWeeks}w`,
    });
  }, [daysPerWeek, durationWeeks, effectiveProfile, experience, open, sessions]);

  if (!open || !preview) return null;

  const workoutsList = Object.values(preview.program.workouts || {});

  const handleSave = () => {
    const finalId = `prog_adapted_${Date.now()}`;
    const generated = adaptProgramForAthlete({
      athleteProfile: effectiveProfile,
      daysPerWeek,
      durationWeeks,
      experience,
      sessions,
      programId: finalId,
    });
    const trimmedName = customName.trim();
    if (trimmedName) {
      generated.program.name = trimmedName;
      generated.versionRecord.snapshot.name = trimmedName;
    }
    onSaveDraft?.({
      program: generated.program,
      versionRecord: generated.versionRecord,
    });
  };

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
        className="cf-sheet flex max-h-[88dvh] w-full max-w-[460px] flex-col overflow-hidden rounded-t-[24px] animate-scale-in sm:rounded-[24px]"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="shrink-0 px-5 pt-3.5 pb-3">
          <div className="mx-auto mb-3 h-1 w-9 rounded-full bg-border sm:hidden" aria-hidden="true" />
          <div className="flex items-center justify-between gap-3">
            <h2 id={titleId} className="text-lg font-semibold leading-snug tracking-[-0.02em] text-foreground">
              Personalize program
            </h2>
            <button
              ref={closeRef}
              type="button"
              disabled={busy}
              onClick={() => onClose?.()}
              aria-label="Close"
              className="grid h-9 w-9 shrink-0 place-items-center rounded-xl border border-border bg-secondary/50 text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground disabled:opacity-45"
            >
              <X size={16} strokeWidth={1.5} aria-hidden="true" />
            </button>
          </div>
          <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
            Built from your goals, {settings?.equipment?.length || 0} equipment items, and joint restrictions. Saves as a draft.
          </p>
        </div>

        <div className="flex-1 overflow-y-auto px-5 pb-4">

        {/* Controls */}
        <div className="mt-4 space-y-3 rounded-2xl border border-border/70 bg-secondary/20 p-3.5">
          <div>
            <p className="text-xs font-medium text-muted-foreground">Days per week</p>
            <div className="mt-1.5 grid grid-cols-4 gap-1.5">
              {DAYS_OPTIONS.map((d) => (
                <button
                  key={d}
                  type="button"
                  aria-pressed={daysPerWeek === d}
                  onClick={() => setDaysPerWeek(d)}
                  className={`h-9 rounded-xl border text-xs font-semibold tabular-nums transition-colors ${
                    daysPerWeek === d
                      ? 'border-foreground/30 bg-secondary text-foreground'
                      : 'border-border/60 bg-transparent text-muted-foreground hover:text-foreground'
                  }`}
                >
                  {d} days
                </button>
              ))}
            </div>
          </div>

          <div>
            <p className="text-xs font-medium text-muted-foreground">Block length</p>
            <div className="mt-1.5 grid grid-cols-4 gap-1.5">
              {WEEKS_OPTIONS.map((w) => (
                <button
                  key={w}
                  type="button"
                  aria-pressed={durationWeeks === w}
                  onClick={() => setDurationWeeks(w)}
                  className={`h-9 rounded-xl border text-xs font-semibold tabular-nums transition-colors ${
                    durationWeeks === w
                      ? 'border-foreground/30 bg-secondary text-foreground'
                      : 'border-border/60 bg-transparent text-muted-foreground hover:text-foreground'
                  }`}
                >
                  {w} wks
                </button>
              ))}
            </div>
          </div>

          <div>
            <p className="text-xs font-medium text-muted-foreground">Experience tier</p>
            <div className="mt-1.5 grid grid-cols-3 gap-1.5">
              {EXP_OPTIONS.map((tier) => (
                <button
                  key={tier}
                  type="button"
                  aria-pressed={experience === tier}
                  onClick={() => setExperience(tier)}
                  className={`h-9 rounded-xl border text-xs font-semibold transition-colors ${
                    experience === tier
                      ? 'border-foreground/30 bg-secondary text-foreground'
                      : 'border-border/60 bg-transparent text-muted-foreground hover:text-foreground'
                  }`}
                >
                  {tier}
                </button>
              ))}
            </div>
          </div>

          <div>
            <label htmlFor="adapter-prog-name" className="text-xs font-medium text-muted-foreground">
              Draft name (optional)
            </label>
            <input
              id="adapter-prog-name"
              type="text"
              value={customName}
              onChange={(e) => setCustomName(e.target.value)}
              placeholder={preview.program.name}
              className="mt-1.5 h-10 w-full rounded-xl border border-border bg-card px-3 text-sm text-foreground placeholder:text-muted-foreground/60 focus:outline-none focus:ring-2 focus:ring-ring"
            />
          </div>
        </div>

        {/* Preview: Phases & Rationale */}
        <div className="mt-4 space-y-2.5">
          <div className="flex items-center justify-between text-xs">
            <span className="inline-flex items-center gap-1.5 font-medium text-foreground">
              <SlidersHorizontal size={14} strokeWidth={1.5} aria-hidden="true" />
              <span>Proposed structure</span>
            </span>
            <span className="tabular-nums text-muted-foreground">
              {preview.program.phases.length} phases · {workoutsList.length} workouts
            </span>
          </div>

          <div className="flex flex-wrap gap-1.5">
            {preview.program.phases.map((p) => (
              <span
                key={p.id}
                className="rounded-lg border border-border/70 bg-secondary/30 px-2.5 py-1 text-xs text-foreground tabular-nums"
              >
                {p.name} · W{p.startWeek}{p.endWeek > p.startWeek ? `–${p.endWeek}` : ''}
              </span>
            ))}
          </div>

          <ul className="space-y-1 text-xs leading-relaxed text-muted-foreground">
            {preview.rationale.map((line) => <li key={line}>· {line}</li>)}
          </ul>

          {preview.warnings.length > 0 && (
            <div className="rounded-xl border border-border bg-secondary/40 p-3 text-xs text-muted-foreground">
              <p className="flex items-center gap-1.5 font-medium text-foreground">
                <AlertTriangle size={14} strokeWidth={1.5} aria-hidden="true" />
                <span>Guardrail note</span>
              </p>
              <ul className="mt-1 space-y-0.5">
                {preview.warnings.map((w) => <li key={w}>{w}</li>)}
              </ul>
            </div>
          )}

          <div className="space-y-2">
            {workoutsList.map((w) => (
              <div key={w.id} className="rounded-xl border border-border/70 bg-secondary/20 px-3 py-2.5">
                <p className="text-xs font-semibold text-foreground">{w.name}</p>
                <p className="mt-0.5 text-xs leading-relaxed text-muted-foreground">
                  {w.exercises.map((exId) => getExercise(exId)?.name || exId).join(' · ')}
                </p>
              </div>
            ))}
          </div>
        </div>

        </div>

        <div className="shrink-0 border-t border-border/80 bg-card px-5 pt-3 pb-[max(1.25rem,env(safe-area-inset-bottom))] sm:pb-4">
          <button
            type="button"
            disabled={busy}
            onClick={handleSave}
            className="cf-press inline-flex h-12 w-full items-center justify-center gap-2 rounded-xl px-4 text-sm font-semibold transition-opacity hover:opacity-90 disabled:opacity-45"
            style={{ background: 'var(--brand)', color: 'var(--brand-fg)' }}
          >
            <Check size={16} strokeWidth={1.5} aria-hidden="true" />
            <span>{busy ? 'Saving…' : 'Save personalized draft'}</span>
          </button>
        </div>
      </section>
    </div>,
    document.body,
  );
}
