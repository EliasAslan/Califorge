import React, { useEffect, useState } from 'react';
import { ArrowLeftRight, Check, Clock3 } from 'lucide-react';
import ExerciseVisual, { hasPoseMotion } from '@/components/ExerciseVisual';
import ConsoleSheet from '@/components/workout/ConsoleSheet';
import VariationSwitcher from '@/components/workout/VariationSwitcher';
import { getExercise } from '@/lib/programData';
import { getStructuredCoachCue } from '@/lib/coachCues';
import { haptic } from '@/lib/workoutFeedback';

const formatRestLabel = (sec) => {
  if (!sec) return null;
  if (sec % 60 === 0) return `${sec / 60} min`;
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return m > 0 ? `${m}m ${s}s` : `${s}s`;
};

// Clean, calm exercise guide & adjustment sheet used from Focus, Rest, and Overview views.
export default function CoachCueSheet({
  open,
  onOpenChange,
  exercise,
  definition = null,
  recommendation = null,
  isCurrentExercise = false,
  hasOpenSets = true,
  equipment = [],
  onApplyCoach = null,
  onSwitchExercise = null,
  onOpenExercisePicker = null,
}) {
  const [phaseMode, setPhaseMode] = useState('auto');

  useEffect(() => {
    if (open) setPhaseMode('auto');
  }, [open, exercise?.exerciseId]);

  if (!exercise) return null;

  const def = definition || getExercise(exercise.exerciseId) || exercise;
  const visualId = def?.visualId || exercise.visualId;
  const animated = hasPoseMotion(visualId);
  const cue = getStructuredCoachCue(def);
  const steps = cue.steps || cue.setup || [];
  const rec = recommendation || null;
  const recommendedSwapId = rec?.nextExerciseId || rec?.prevExerciseId || null;
  const recommendedSwap = recommendedSwapId ? getExercise(recommendedSwapId) : null;
  const restSec = rec?.suggestedRestSec || (cue.isHighCns ? cue.recommendedRestSec : null);

  return (
    <ConsoleSheet
      open={open}
      onOpenChange={onOpenChange}
      title={exercise.name}
      description="Form cues and exercise alternatives"
      footer={
        <button type="button" onClick={() => onOpenChange(false)} className="console-primary">
          Done
        </button>
      }
    >
      <div className="space-y-5 pb-2">
        {/* Visual demonstration + phase controls */}
        <div className="flex items-center gap-4 border-b border-[var(--console-line)] pb-4">
          <div className="h-24 w-24 shrink-0 rounded-2xl border border-[var(--console-line)] bg-[var(--console-bg)] p-1.5">
            <ExerciseVisual
              visualId={visualId}
              category={exercise.category}
              phaseMode={phaseMode}
              className="h-full w-full"
            />
          </div>
          <div className="min-w-0 flex-1">
            <p className="text-[12px] font-medium capitalize text-[var(--console-steel)]">
              {exercise.category}
              {def?.difficulty ? ` · ${def.difficulty}` : ''}
            </p>
            {exercise.variation && exercise.variation.toLowerCase() !== exercise.name.toLowerCase() && (
              <p className="mt-0.5 text-[13px] text-[var(--console-chalk)]">{exercise.variation}</p>
            )}
            {animated && (
              <div
                className="mt-2.5 inline-flex gap-0.5 rounded-lg border border-[var(--console-line)] bg-[var(--console-bg)] p-0.5"
                role="group"
                aria-label="Movement phase"
              >
                {[
                  { id: 'auto', label: 'Play' },
                  { id: 'start', label: 'Start' },
                  { id: 'peak', label: 'Peak' },
                ].map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    aria-pressed={phaseMode === opt.id}
                    onClick={() => {
                      haptic('selection');
                      setPhaseMode(opt.id);
                    }}
                    className={`rounded-md px-2.5 py-1 text-[11px] font-semibold transition-colors ${
                      phaseMode === opt.id
                        ? 'bg-[var(--console-chalk)] text-[var(--console-bg)]'
                        : 'text-[var(--console-steel)] hover:text-[var(--console-chalk)]'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Session target & adjustment note */}
        {(rec?.text || restSec) && (
          <section className="space-y-2 border-b border-[var(--console-line)] pb-4">
            <div className="flex items-baseline justify-between gap-2">
              <p className="text-[12px] font-semibold text-[var(--console-steel)]">Target</p>
              {rec?.reasons?.length > 0 && (
                <span className="truncate text-[11.5px] text-[var(--console-steel)]">
                  {rec.reasons.join(' · ')}
                </span>
              )}
            </div>

            {rec?.text && (
              <p className="text-[13.5px] leading-relaxed text-[var(--console-chalk)]">
                {rec.text}
              </p>
            )}

            {(rec?.note || (rec?.coachTip && rec.coachTip !== rec.text)) && (
              <p className="text-[12.5px] leading-relaxed text-[var(--console-steel)]">
                {rec.note || rec.coachTip}
              </p>
            )}

            {restSec && (
              <p className="flex items-center gap-1.5 text-[12px] text-[var(--console-steel)]">
                <Clock3 size={13} className="shrink-0 opacity-75" aria-hidden="true" />
                <span>Rest {formatRestLabel(restSec)} between sets.</span>
              </p>
            )}

            {(rec?.adjust && onApplyCoach) || (isCurrentExercise && recommendedSwap && onSwitchExercise) ? (
              <div className="flex flex-wrap gap-2 pt-1">
                {rec?.adjust && onApplyCoach && (
                  <button
                    type="button"
                    onClick={() => onApplyCoach(rec)}
                    className="apex-press inline-flex min-h-[38px] items-center gap-1.5 rounded-xl bg-[var(--console-chalk)] px-3.5 py-1.5 text-[12px] font-semibold text-[var(--console-bg)]"
                  >
                    <Check size={13} />
                    Apply to remaining sets
                  </button>
                )}
                {isCurrentExercise && recommendedSwap && onSwitchExercise && (
                  <button
                    type="button"
                    onClick={() => {
                      onSwitchExercise(recommendedSwap.id);
                      onOpenChange(false);
                    }}
                    className="apex-press inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-[var(--console-line-strong)] bg-[var(--console-surface-2)] px-3.5 py-1.5 text-[12px] font-semibold text-[var(--console-chalk)]"
                  >
                    <ArrowLeftRight size={13} />
                    Switch to {recommendedSwap.name}
                  </button>
                )}
              </div>
            ) : null}
          </section>
        )}

        {/* Step-by-step form instructions */}
        {steps.length > 0 && (
          <section className="space-y-2.5">
            <p className="text-[12px] font-semibold text-[var(--console-steel)]">How to do it</p>
            <ol className="space-y-2">
              {steps.map((line, index) => (
                <li
                  key={index}
                  className="flex items-baseline gap-2.5 text-[13px] leading-relaxed text-[var(--console-chalk)]"
                >
                  <span className="w-4 shrink-0 text-[12px] font-medium tabular-nums text-[var(--console-steel)]">
                    {index + 1}.
                  </span>
                  <span>{line}</span>
                </li>
              ))}
            </ol>
          </section>
        )}

        {/* Common mistakes */}
        {cue.mistakes?.length > 0 && (
          <section className="space-y-2 border-t border-[var(--console-line)] pt-4">
            <p className="text-[12px] font-semibold text-[var(--console-steel)]">Avoid</p>
            <ul className="space-y-1.5">
              {cue.mistakes.map((line, index) => (
                <li
                  key={index}
                  className="flex items-baseline gap-2.5 text-[12.5px] leading-relaxed text-[var(--console-steel)]"
                >
                  <span className="w-4 shrink-0 text-center opacity-60" aria-hidden="true">–</span>
                  <span>{line}</span>
                </li>
              ))}
            </ul>
          </section>
        )}

        {/* Tempo & breathing */}
        {cue.tempo && (
          <section className="space-y-1 border-t border-[var(--console-line)] pt-4">
            <p className="text-[12px] font-semibold text-[var(--console-steel)]">Tempo &amp; breathing</p>
            <p className="text-[12.5px] leading-relaxed text-[var(--console-chalk)]">
              {cue.tempo}
            </p>
          </section>
        )}

        {/* Muscles & equipment */}
        {(def?.muscles?.length > 0 || def?.equipment?.length > 0) && (
          <div className="grid grid-cols-2 gap-4 border-t border-[var(--console-line)] pt-4 text-[12.5px]">
            {def?.muscles?.length > 0 && (
              <div>
                <p className="text-[11.5px] font-medium text-[var(--console-steel)]">Muscles</p>
                <p className="mt-0.5 leading-snug text-[var(--console-chalk)]">
                  {def.muscles.join(', ')}
                </p>
              </div>
            )}
            {def?.equipment?.length > 0 && (
              <div>
                <p className="text-[11.5px] font-medium text-[var(--console-steel)]">Equipment</p>
                <p className="mt-0.5 leading-snug text-[var(--console-chalk)]">
                  {def.equipment.join(', ')}
                </p>
              </div>
            )}
          </div>
        )}

        {/* Same-difficulty alternatives, scaling, and full library swap */}
        {isCurrentExercise && onSwitchExercise && (
          <>
            <VariationSwitcher
              originalId={exercise.originalId || exercise.exerciseId}
              currentId={exercise.exerciseId}
              onSwitch={(nextId) => {
                onSwitchExercise(nextId);
                onOpenChange(false);
              }}
              equipment={equipment}
            />
            {onOpenExercisePicker && (
              <button
                type="button"
                onClick={onOpenExercisePicker}
                disabled={!hasOpenSets}
                className="group flex min-h-[44px] w-full items-center gap-2 rounded-xl border border-[var(--console-line)] px-3 py-2 text-left text-[12.5px] font-semibold text-[var(--console-steel)] transition-colors hover:border-[var(--console-line-strong)] hover:bg-[var(--console-surface-2)] hover:text-[var(--console-chalk)] disabled:opacity-35"
              >
                <ArrowLeftRight size={13} className="shrink-0 opacity-75 transition-transform group-hover:rotate-180" />
                <span className="flex-1">Choose a different exercise</span>
                <span className="text-[11.5px] font-medium opacity-60">Replace</span>
              </button>
            )}
          </>
        )}
      </div>
    </ConsoleSheet>
  );
}
