import React, { useEffect, useRef, useState } from 'react';
import { Info, Minus, Play, Plus, RotateCcw, StickyNote, Weight } from 'lucide-react';
import ExerciseVisual from '@/components/ExerciseVisual';
import { getExercise } from '@/lib/programData';
import { formatTarget } from '@/lib/trainingLogic';
import { playRestCountdownSound, playRestCompleteSound, vibrate } from '@/lib/workoutFeedback';

export default function RestState({
  restEndsAt,
  paused = false,
  pausedRestSec = null,
  totalDurationSec = 90,
  nextExercise,
  nextSetIndex = 0,
  targetLabel = null,
  coachHeadline = null,
  undoLabel = null,
  onUndo = null,
  onDone,
  onResume = null,
  onAdjust,
  onOpenCue = null,
  onOpenNote = null,
  onOpenWeight = null,
  accent = '#3FB6F8',
}) {
  const [remaining, setRemaining] = useState(() => {
    if (paused && Number.isFinite(pausedRestSec)) return Math.max(0, Math.ceil(pausedRestSec));
    return Math.max(0, Math.ceil(((restEndsAt || Date.now()) - Date.now()) / 1000));
  });
  const [liveAnnouncement, setLiveAnnouncement] = useState('');
  const firedRef = useRef(false);
  const previousRemainingRef = useRef(null);
  const announcedStartRef = useRef(false);

  useEffect(() => {
    if (paused) {
      if (Number.isFinite(pausedRestSec)) {
        setRemaining(Math.max(0, Math.ceil(pausedRestSec)));
      }
      setLiveAnnouncement('Rest paused');
      return undefined;
    }
    if (!restEndsAt) return undefined;
    firedRef.current = false;
    previousRemainingRef.current = null;
    announcedStartRef.current = false;
    const tick = () => {
      const seconds = Math.max(0, Math.ceil((restEndsAt - Date.now()) / 1000));
      setRemaining(seconds);

      if (!announcedStartRef.current && seconds > 0) {
        announcedStartRef.current = true;
        const m = Math.floor(seconds / 60);
        const s = seconds % 60;
        setLiveAnnouncement(`Rest started, ${m > 0 ? `${m} minutes ` : ''}${s} seconds remaining`);
      }

      if (seconds === 10 && previousRemainingRef.current !== 10) {
        setLiveAnnouncement('10 seconds of rest remaining');
      }

      // Fire once when crossing each second in the final five seconds.
      if (seconds >= 1 && seconds <= 5 && seconds !== previousRemainingRef.current) {
        playRestCountdownSound(seconds);
        const pulse = seconds === 5 ? 18 : seconds === 4 ? 28 : 42;
        vibrate([pulse]);
      }
      previousRemainingRef.current = seconds;

      if (seconds <= 0 && !firedRef.current) {
        firedRef.current = true;
        setLiveAnnouncement('Rest complete');
        playRestCompleteSound();
        vibrate([110, 55, 110, 55, 190]);
        onDone();
      }
    };
    tick();
    const id = setInterval(tick, 250);
    return () => clearInterval(id);
  }, [restEndsAt, paused, pausedRestSec, onDone]);

  const minutes = Math.floor(remaining / 60);
  const seconds = remaining % 60;
  const display = `${minutes}:${String(seconds).padStart(2, '0')}`;
  const pct = Math.max(
    0,
    Math.min(100, totalDurationSec > 0 ? (remaining / totalDurationSec) * 100 : 0),
  );
  const nextDefinition = nextExercise ? getExercise(nextExercise.exerciseId) || nextExercise : null;
  const resolvedTarget = targetLabel || (nextDefinition ? formatTarget(nextDefinition) : null);
  const showVariation = nextExercise?.variation
    && nextExercise.variation.toLowerCase() !== nextExercise.name.toLowerCase();

  return (
    <div className="flex min-h-0 flex-1 flex-col pt-4 pb-2" style={{ '--console-signal': accent }}>
      <span className="sr-only" aria-live="polite" aria-atomic="true">{liveAnnouncement}</span>
      <div className="flex min-h-0 flex-1 flex-col overflow-y-auto">
        <div className="my-auto py-4">
          <p className="text-[12px] font-semibold text-[var(--console-steel)]">
            {paused ? 'Rest · Paused' : 'Rest'}
          </p>
          <div className="console-rest-time mt-2" aria-live="off">{display}</div>
          <div
            className="console-rest-track mt-5"
            role="progressbar"
            aria-label="Rest remaining"
            aria-valuemin={0}
            aria-valuemax={Math.max(totalDurationSec, remaining)}
            aria-valuenow={remaining}
          >
            <div
              className="console-rest-fill"
              style={{ transform: `scaleX(${pct / 100})` }}
            />
          </div>
        </div>

        <div className="pt-4">
          {nextExercise && (
            <div className="console-rest-next-card">
              <div className="flex items-start gap-3.5">
                <div className="h-12 w-12 shrink-0 opacity-85">
                  <ExerciseVisual
                    visualId={nextExercise.visualId}
                    category={nextExercise.category}
                    className="h-full w-full"
                  />
                </div>
                <div className="min-w-0 flex-1">
                  <p className="text-[11px] font-semibold text-[var(--console-steel)] tnum">
                    Next · Set {nextSetIndex + 1} of {nextExercise.sets.length}
                  </p>
                  <p className="mt-0.5 text-[20px] font-bold leading-tight tracking-[-0.03em] text-[var(--console-chalk)] text-balance">
                    {nextExercise.name}
                  </p>
                  {showVariation && (
                    <p className="mt-0.5 truncate text-[12px] text-[var(--console-steel)]">{nextExercise.variation}</p>
                  )}
                </div>
              </div>

              <div className="mt-3 flex items-center justify-between gap-2 pt-1">
                <div className="min-w-0">
                  {resolvedTarget && (
                    <p className="truncate text-[13px] text-[var(--console-steel)] tnum">
                      Target{' '}
                      <span className="font-semibold text-[var(--console-chalk)]">
                        {resolvedTarget}
                      </span>
                    </p>
                  )}
                  {coachHeadline && (
                    <p className="mt-0.5 line-clamp-2 text-[11.5px] leading-snug text-[var(--console-steel)]">
                      {coachHeadline}
                    </p>
                  )}
                </div>
                {onOpenCue && (
                  <button
                    type="button"
                    onClick={onOpenCue}
                    className="inline-flex min-h-[44px] shrink-0 items-center gap-1.5 px-1 text-[12.5px] font-semibold text-[var(--console-steel)] transition-colors hover:text-[var(--console-chalk)]"
                  >
                    <Info size={14} aria-hidden="true" />
                    Form cue
                  </button>
                )}
              </div>
            </div>
          )}

          {(onOpenNote || onOpenWeight) && (
            <div className="mt-2 flex flex-wrap items-center gap-5 pb-1">
              {onOpenNote && (
                <button
                  type="button"
                  onClick={onOpenNote}
                  className="inline-flex min-h-[44px] items-center gap-1.5 text-[12.5px] font-semibold text-[var(--console-steel)] transition-colors hover:text-[var(--console-chalk)]"
                >
                  <StickyNote size={14} aria-hidden="true" />
                  Note &amp; feel
                </button>
              )}
              {onOpenWeight && (
                <button
                  type="button"
                  disabled={paused}
                  onClick={onOpenWeight}
                  className="inline-flex min-h-[44px] items-center gap-1.5 text-[12.5px] font-semibold text-[var(--console-steel)] transition-colors hover:text-[var(--console-chalk)] disabled:opacity-35"
                >
                  <Weight size={14} aria-hidden="true" />
                  Adjust weight
                </button>
              )}
            </div>
          )}
        </div>
      </div>

      <div className="space-y-3 border-t border-[var(--console-line)] pt-3">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <button
              type="button"
              aria-label="Subtract 30 seconds"
              onClick={() => onAdjust(-30)}
              className="inline-flex h-11 items-center justify-center gap-1 rounded-full bg-[var(--console-press-fill)] px-4 text-[12.5px] font-semibold text-[var(--console-chalk)] transition-transform active:scale-95"
            >
              <Minus size={14} aria-hidden="true" /> 30s
            </button>
            <button
              type="button"
              aria-label="Add 30 seconds"
              onClick={() => onAdjust(30)}
              className="inline-flex h-11 items-center justify-center gap-1 rounded-full bg-[var(--console-press-fill)] px-4 text-[12.5px] font-semibold text-[var(--console-chalk)] transition-transform active:scale-95"
            >
              <Plus size={14} aria-hidden="true" /> 30s
            </button>
          </div>

          {onUndo && undoLabel && (
            <button
              type="button"
              disabled={paused}
              onClick={onUndo}
              className="console-rest-undo"
            >
              <RotateCcw size={13} aria-hidden="true" />
              <span>Undo {undoLabel}</span>
            </button>
          )}
        </div>

        {paused && onResume ? (
          <button type="button" onClick={onResume} className="console-primary">
            <Play size={16} fill="currentColor" aria-hidden="true" /> Resume workout
          </button>
        ) : (
          <button type="button" onClick={onDone} className="console-primary">
            Skip rest
          </button>
        )}
      </div>
    </div>
  );
}
