import React, { useEffect, useRef, useState } from 'react';
import { Info, Minus, Play, Plus, RotateCcw, StickyNote, Weight } from 'lucide-react';
import ExerciseVisual from '@/components/ExerciseVisual';
import { getExercise } from '@/lib/programData';
import { formatTarget } from '@/lib/trainingLogic';
import { playRestCountdownSound, playRestCompleteSound, vibrate } from '@/lib/workoutFeedback';
import useScrollEdges from '@/hooks/useScrollEdges';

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
  const scrollRef = useRef(null);
  const topFadeRef = useRef(null);
  const bottomFadeRef = useRef(null);

  useScrollEdges(scrollRef, topFadeRef, bottomFadeRef, [nextExercise?.exerciseId, nextSetIndex, paused]);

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
  // Avoid contradicting the active countdown timer if a coach note mentions a different rest length.
  const safeCoachHeadline = coachHeadline && !/\bRest\s+\d+:\d{2}\b/i.test(coachHeadline)
    ? coachHeadline
    : null;

  return (
    <div className="flex min-h-0 flex-1 flex-col pt-3 pb-2" style={{ '--console-signal': accent }}>
      <span className="sr-only" aria-live="polite" aria-atomic="true">{liveAnnouncement}</span>
      <div className="cf-scroll-wrap">
        <div ref={topFadeRef} aria-hidden="true" className="cf-edge-fade cf-edge-fade-top" />
        <div ref={scrollRef} className="flex min-h-0 flex-1 flex-col overflow-y-auto overscroll-contain">
        <div className="my-auto flex flex-col items-center py-6 text-center">
          <p className="text-[12.5px] font-semibold text-[var(--console-steel)]">
            {paused ? 'Rest · Paused' : 'Rest'}
          </p>
          <div className="console-rest-time mt-2" aria-live="off">{display}</div>
          <div
            className="console-rest-track mt-5 w-full max-w-[260px]"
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
          <div className="mt-4 flex items-center justify-center gap-2">
            <button
              type="button"
              aria-label="Subtract 30 seconds"
              onClick={() => onAdjust(-30)}
              className="inline-flex h-11 items-center justify-center gap-1 rounded-full bg-transparent px-4 text-[13px] font-semibold text-[var(--console-steel)] transition-colors hover:bg-[var(--console-press-fill)] hover:text-[var(--console-chalk)] active:scale-95"
            >
              <Minus size={14} aria-hidden="true" /> 30s
            </button>
            <button
              type="button"
              aria-label="Add 30 seconds"
              onClick={() => onAdjust(30)}
              className="inline-flex h-11 items-center justify-center gap-1 rounded-full bg-transparent px-4 text-[13px] font-semibold text-[var(--console-steel)] transition-colors hover:bg-[var(--console-press-fill)] hover:text-[var(--console-chalk)] active:scale-95"
            >
              <Plus size={14} aria-hidden="true" /> 30s
            </button>
          </div>
        </div>

        <div className="pt-2">
          {nextExercise && (
            <div className="console-rest-next-card">
              <div className="flex items-center gap-3.5">
                <div className="h-11 w-11 shrink-0 opacity-85">
                  <ExerciseVisual
                    visualId={nextExercise.visualId}
                    category={nextExercise.category}
                    className="h-full w-full"
                  />
                </div>
                <div className="min-w-0 flex-1">
                  <p className="text-[11.5px] font-semibold text-[var(--console-steel)] tnum">
                    Up next · Set {nextSetIndex + 1} of {nextExercise.sets.length}
                    {resolvedTarget ? ` · ${resolvedTarget}` : ''}
                  </p>
                  <p className="mt-0.5 truncate text-[19px] font-semibold leading-tight tracking-[-0.025em] text-[var(--console-chalk)]">
                    {nextExercise.name}
                  </p>
                  {showVariation && (
                    <p className="mt-0.5 truncate text-[12px] text-[var(--console-steel)]">{nextExercise.variation}</p>
                  )}
                </div>
              </div>

              {safeCoachHeadline && (
                <p className="mt-2.5 line-clamp-2 text-[12px] leading-snug text-[var(--console-steel)]">
                  {safeCoachHeadline}
                </p>
              )}
            </div>
          )}

          {(onOpenCue || onOpenNote || onOpenWeight) && (
            <div className="mt-2 flex flex-wrap items-center justify-center gap-1 pb-1">
              {onOpenCue && (
                <button
                  type="button"
                  onClick={onOpenCue}
                  className="console-tool-link"
                >
                  <Info size={14} aria-hidden="true" />
                  Form cue
                </button>
              )}
              {onOpenNote && (
                <button
                  type="button"
                  onClick={onOpenNote}
                  className="console-tool-link"
                >
                  <StickyNote size={14} aria-hidden="true" />
                  Note
                </button>
              )}
              {onOpenWeight && (
                <button
                  type="button"
                  disabled={paused}
                  onClick={onOpenWeight}
                  className="console-tool-link"
                >
                  <Weight size={14} aria-hidden="true" />
                  Weight
                </button>
              )}
            </div>
          )}
        </div>
        </div>
        <div ref={bottomFadeRef} aria-hidden="true" className="cf-edge-fade cf-edge-fade-bottom" />
      </div>

      <div className="space-y-2 pt-3">
        {onUndo && undoLabel && (
          <div className="flex justify-center">
            <button
              type="button"
              disabled={paused}
              onClick={onUndo}
              className="console-rest-undo"
            >
              <RotateCcw size={13} aria-hidden="true" />
              <span>Undo {undoLabel}</span>
            </button>
          </div>
        )}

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
