import React, { useEffect, useRef, useState } from 'react';
import { BookOpen, Minus, Plus } from 'lucide-react';
import ExerciseVisual from '@/components/ExerciseVisual';
import { getExercise } from '@/lib/programData';
import { formatTarget } from '@/lib/trainingLogic';
import { playRestCountdownSound, playRestCompleteSound, vibrate } from '@/lib/workoutFeedback';

export default function RestState({
  restEndsAt,
  totalDurationSec = 90,
  nextExercise,
  nextSetIndex = 0,
  onDone,
  onAdjust,
  onOpenCue = null,
  accent = '#3FB6F8',
}) {
  const [remaining, setRemaining] = useState(() =>
    Math.max(0, Math.ceil(((restEndsAt || Date.now()) - Date.now()) / 1000)),
  );
  const firedRef = useRef(false);
  const previousRemainingRef = useRef(null);

  useEffect(() => {
    firedRef.current = false;
    previousRemainingRef.current = null;
    const tick = () => {
      const seconds = Math.max(0, Math.ceil((restEndsAt - Date.now()) / 1000));
      setRemaining(seconds);

      // Fire once when crossing each second in the final five seconds.
      if (seconds >= 1 && seconds <= 5 && seconds !== previousRemainingRef.current) {
        playRestCountdownSound(seconds);
        const pulse = seconds === 5 ? 18 : seconds === 4 ? 28 : 42;
        vibrate([pulse]);
      }
      previousRemainingRef.current = seconds;

      if (seconds <= 0 && !firedRef.current) {
        firedRef.current = true;
        playRestCompleteSound();
        vibrate([110, 55, 110, 55, 190]);
        onDone();
      }
    };
    tick();
    const id = setInterval(tick, 250);
    return () => clearInterval(id);
  }, [restEndsAt, onDone]);

  const minutes = Math.floor(remaining / 60);
  const seconds = remaining % 60;
  const display = `${minutes}:${String(seconds).padStart(2, '0')}`;
  const pct = Math.max(
    0,
    Math.min(100, totalDurationSec > 0 ? (remaining / totalDurationSec) * 100 : 0),
  );
  const nextDefinition = nextExercise ? getExercise(nextExercise.exerciseId) || nextExercise : null;

  return (
    <div className="flex min-h-0 flex-1 flex-col justify-between py-4">
      <div className="flex flex-1 flex-col justify-center">
        <p className="text-[12px] font-semibold text-[var(--console-steel)]">Rest</p>
        <div className="console-rest-time mt-2" aria-live="off">{display}</div>
        <div
          className="console-rest-track mt-6"
          role="progressbar"
          aria-label="Rest remaining"
          aria-valuemin={0}
          aria-valuemax={Math.max(totalDurationSec, remaining)}
          aria-valuenow={remaining}
        >
          <div
            className="console-rest-fill"
            style={{ transform: `scaleX(${pct / 100})`, background: accent }}
          />
        </div>

        {nextExercise && (
          <div className="mt-8 border-t border-[var(--console-line)] pt-5">
            <div className="flex items-start gap-3.5">
              <div className="h-16 w-16 shrink-0 rounded-2xl border border-[var(--console-line)] bg-[var(--console-surface)] p-1.5">
                <ExerciseVisual
                  visualId={nextExercise.visualId}
                  category={nextExercise.category}
                  className="h-full w-full"
                />
              </div>
              <div className="min-w-0 flex-1">
                <p className="text-[11px] font-medium text-[var(--console-steel)]">
                  Next · Set {nextSetIndex + 1} of {nextExercise.sets.length}
                </p>
                <p className="mt-0.5 text-[21px] font-bold leading-tight tracking-[-0.03em] text-[var(--console-chalk)]">
                  {nextExercise.name}
                </p>
                <p className="mt-0.5 text-[12.5px] text-[var(--console-steel)]">{nextExercise.variation}</p>
              </div>
            </div>

            <div className="mt-3.5 flex items-center justify-between gap-2">
              {nextDefinition ? (
                <p className="text-[13px] text-[var(--console-steel)]">
                  Target <span className="font-semibold text-[var(--console-chalk)]">{formatTarget(nextDefinition)}</span>
                </p>
              ) : <span />}
              {onOpenCue && (
                <button
                  type="button"
                  onClick={onOpenCue}
                  className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-[var(--console-line)] px-2.5 text-[12px] font-semibold text-[var(--console-steel)] transition-colors hover:border-[var(--console-line-strong)] hover:text-[var(--console-chalk)]"
                >
                  <BookOpen size={13} />
                  Form cue
                </button>
              )}
            </div>
          </div>
        )}
      </div>

      <div className="space-y-2 pt-4">
        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={() => onAdjust(-30)}
            className="flex h-11 items-center justify-center gap-1.5 rounded-xl border border-[var(--console-line)] text-[12px] font-semibold text-[var(--console-steel)] transition-colors hover:text-[var(--console-chalk)]"
          >
            <Minus size={14} /> 30s
          </button>
          <button
            type="button"
            onClick={() => onAdjust(30)}
            className="flex h-11 items-center justify-center gap-1.5 rounded-xl border border-[var(--console-line)] text-[12px] font-semibold text-[var(--console-steel)] transition-colors hover:text-[var(--console-chalk)]"
          >
            <Plus size={14} /> 30s
          </button>
        </div>
        <button type="button" onClick={onDone} className="console-primary">
          Skip rest
        </button>
      </div>
    </div>
  );
}
