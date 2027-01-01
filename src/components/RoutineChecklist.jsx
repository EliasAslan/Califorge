import React, { useEffect, useRef, useState } from 'react';
import { Check, Pause, Play, RotateCcw } from 'lucide-react';
import { parseTimerSpec } from '@/lib/routines';
import { haptic, playRestCompleteSound, vibrate } from '@/lib/workoutFeedback';

export const routineItemKey = (item) => `${item.name}::${item.detail}`;

const formatClockShort = (seconds) => {
  const s = Math.max(0, Math.ceil(seconds));
  const m = Math.floor(s / 60);
  const rem = s % 60;
  return m > 0 ? `${m}:${String(rem).padStart(2, '0')}` : `${rem}s`;
};

// Calm, borderless checklist for warm-ups, cooldowns, and recovery.
// Features:
// - Shows the coaching cue cleanly under the current (first unchecked) drill
// - Inline countdown timer for timed drills that auto-checks on completion
// - Quiet focus header + 2px progress hairline + one-tap "Mark all" when applicable
export default function RoutineChecklist({
  items,
  state,
  focus = null,
  tone = 'default',
  className = '',
}) {
  const [activeTimer, setActiveTimer] = useState(null); // { key, totalSec, remainingSec, running, endsAt }
  const [expandedCueKey, setExpandedCueKey] = useState(null);
  const completedRef = useRef(state.completed);
  completedRef.current = state.completed;

  // Clear timer if the underlying items list changes significantly.
  useEffect(() => {
    setActiveTimer((current) => {
      if (!current) return null;
      const stillPresent = (items || []).some((item) => routineItemKey(item) === current.key);
      return stillPresent ? current : null;
    });
  }, [items]);

  // Live countdown ticker for the active timed drill.
  useEffect(() => {
    if (!activeTimer?.running || !activeTimer.endsAt) return undefined;
    const id = window.setInterval(() => {
      const left = Math.max(0, (activeTimer.endsAt - Date.now()) / 1000);
      if (left <= 0.05) {
        const finishedKey = activeTimer.key;
        setActiveTimer(null);
        playRestCompleteSound();
        vibrate([60, 40, 90]);
        if (!completedRef.current.includes(finishedKey)) {
          state.toggle(finishedKey);
        }
        return;
      }
      setActiveTimer((prev) => (prev && prev.key === activeTimer.key ? { ...prev, remainingSec: left } : prev));
    }, 100);
    return () => window.clearInterval(id);
  }, [activeTimer?.running, activeTimer?.endsAt, activeTimer?.key, state]);

  if (!items?.length) return null;
  const isConsole = tone === 'console';
  const keys = items.map(routineItemKey);
  const doneCount = keys.filter((k) => state.completed.includes(k)).length;
  const allDone = doneCount >= items.length;
  const firstOpenKey = keys.find((k) => !state.completed.includes(k)) || null;
  const progress = items.length > 0 ? doneCount / items.length : 0;

  const handleToggle = (key) => {
    haptic('selection');
    if (activeTimer?.key === key) setActiveTimer(null);
    state.toggle(key);
  };

  const handleTimerTap = (event, key, spec) => {
    event.stopPropagation();
    haptic('selection');
    setActiveTimer((prev) => {
      if (prev && prev.key === key) {
        if (prev.running) {
          return { ...prev, running: false, endsAt: null };
        }
        return {
          ...prev,
          running: true,
          endsAt: Date.now() + prev.remainingSec * 1000,
        };
      }
      const totalSec = spec.seconds * (spec.sides > 1 ? spec.sides : 1);
      return {
        key,
        totalSec,
        remainingSec: totalSec,
        running: true,
        endsAt: Date.now() + totalSec * 1000,
      };
    });
  };

  const handleTimerReset = (event, key, spec) => {
    event.stopPropagation();
    haptic('selection');
    const totalSec = spec.seconds * (spec.sides > 1 ? spec.sides : 1);
    setActiveTimer({
      key,
      totalSec,
      remainingSec: totalSec,
      running: false,
      endsAt: null,
    });
  };

  const handleMarkAll = () => {
    haptic('confirm');
    setActiveTimer(null);
    if (typeof state.setAll === 'function') {
      state.setAll(keys);
    } else {
      keys.forEach((k) => {
        if (!state.completed.includes(k)) state.toggle(k);
      });
    }
  };

  return (
    <div
      className={
        isConsole
          ? `border-t border-[var(--console-line)] ${className}`
          : `animate-drawer surface-subtle overflow-hidden rounded-2xl ${className}`
      }
    >
      {!isConsole && focus && (
        <div className="px-4 pt-3.5 pb-2.5">
          <div className="flex items-center justify-between gap-3">
            <p className="min-w-0 truncate text-[12px] font-medium text-muted-foreground">
              {focus}
            </p>
            {!allDone && (
              <button
                type="button"
                onClick={handleMarkAll}
                className="shrink-0 rounded-full px-2 py-0.5 text-[12px] font-medium text-muted-foreground transition-colors hover:bg-foreground/[0.06] hover:text-foreground"
              >
                Mark all
              </button>
            )}
          </div>
          <div className="mt-2.5 h-[2px] w-full overflow-hidden rounded-full bg-border/60">
            <div
              className="h-full w-full origin-left rounded-full transition-transform duration-300"
              style={{
                transform: `scaleX(${progress})`,
                background: allDone ? 'var(--success)' : 'var(--brand)',
              }}
            />
          </div>
        </div>
      )}

      <ul className={isConsole ? 'divide-y divide-[var(--console-line)]' : 'divide-y divide-border/45'}>
        {items.map((item) => {
          const key = routineItemKey(item);
          const checked = state.completed.includes(key);
          const isCurrent = !checked && key === firstOpenKey;
          const timerSpec = !isConsole && !checked ? parseTimerSpec(item) : null;
          const isTimerHere = activeTimer?.key === key;
          const timerPct = isTimerHere && activeTimer.totalSec > 0
            ? Math.max(0, Math.min(1, activeTimer.remainingSec / activeTimer.totalSec))
            : 0;
          const showCue = Boolean(item.cue) && !checked && (isCurrent || expandedCueKey === key || isTimerHere);

          return (
            <li key={key} className="relative">
              <div
                className={
                  isConsole
                    ? 'flex min-h-[46px] items-start gap-3 py-2.5'
                    : 'flex min-h-[48px] items-start gap-3 px-4 py-3 transition-colors hover:bg-foreground/[0.025]'
                }
              >
                <button
                  type="button"
                  onClick={() => handleToggle(key)}
                  role="checkbox"
                  aria-checked={checked}
                  aria-label={`${item.name}${item.detail ? `, ${item.detail}` : ''}`}
                  className="mt-0.5 flex min-w-0 flex-1 items-start gap-3 text-left"
                >
                  <span
                    className={`mt-0.5 grid h-5 w-5 shrink-0 place-items-center rounded-full transition-colors ${
                      checked
                        ? isConsole
                          ? 'bg-[var(--console-chalk)] text-[var(--console-bg)]'
                          : 'bg-[var(--success)] text-[var(--accent-ink)]'
                        : isConsole
                          ? 'border border-[var(--console-line-strong)]'
                          : 'border border-muted-foreground/45'
                    }`}
                    aria-hidden="true"
                  >
                    {checked && <Check size={12} strokeWidth={3} />}
                  </span>

                  <span className="min-w-0 flex-1">
                    <span
                      className={`block text-[14px] font-medium leading-snug ${
                        checked
                          ? isConsole
                            ? 'text-[var(--console-steel)] line-through opacity-70'
                            : 'text-muted-foreground line-through'
                          : isConsole
                            ? 'text-[var(--console-chalk)]'
                            : 'text-foreground'
                      }`}
                    >
                      {item.name}
                    </span>

                    {showCue && (
                      <span className="mt-1 block text-[12.5px] leading-relaxed text-muted-foreground">
                        {item.cue}
                      </span>
                    )}
                  </span>
                </button>

                <div className="flex shrink-0 items-center gap-1.5 pt-0.5">
                  {timerSpec ? (
                    <>
                      {isTimerHere && !activeTimer.running && (
                        <button
                          type="button"
                          onClick={(e) => handleTimerReset(e, key, timerSpec)}
                          aria-label={`Reset timer for ${item.name}`}
                          className="grid h-8 w-8 place-items-center rounded-full text-muted-foreground transition-colors hover:bg-foreground/[0.06] hover:text-foreground"
                        >
                          <RotateCcw size={13} strokeWidth={1.8} aria-hidden="true" />
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={(e) => handleTimerTap(e, key, timerSpec)}
                        aria-label={
                          isTimerHere && activeTimer.running
                            ? `Pause timer for ${item.name}`
                            : `Start ${item.detail} timer for ${item.name}`
                        }
                        className={`cf-press inline-flex h-8 items-center gap-1.5 rounded-full px-2.5 text-[12.5px] font-semibold tabular-nums transition-colors ${
                          isTimerHere
                            ? 'bg-brand-soft text-[var(--brand)]'
                            : 'bg-secondary/75 text-muted-foreground hover:bg-secondary hover:text-foreground'
                        }`}
                      >
                        {isTimerHere && activeTimer.running ? (
                          <Pause size={11} strokeWidth={2.2} aria-hidden="true" />
                        ) : (
                          <Play size={11} fill="currentColor" aria-hidden="true" />
                        )}
                        <span>
                          {isTimerHere ? formatClockShort(activeTimer.remainingSec) : item.detail}
                        </span>
                      </button>
                    </>
                  ) : (
                    item.detail && (
                      <button
                        type="button"
                        onClick={() => {
                          if (item.cue && !checked) {
                            haptic('selection');
                            setExpandedCueKey((prev) => (prev === key ? null : key));
                          } else {
                            handleToggle(key);
                          }
                        }}
                        className={`rounded-full px-1.5 py-0.5 text-[12.5px] tabular-nums transition-colors ${
                          isConsole
                            ? 'text-[var(--console-steel)]'
                            : 'text-muted-foreground hover:text-foreground'
                        }`}
                      >
                        {item.detail}
                      </button>
                    )
                  )}
                </div>
              </div>

              {isTimerHere && (
                <div className="pointer-events-none absolute inset-x-0 bottom-0 h-[2px] overflow-hidden bg-border/40">
                  <div
                    className="h-full w-full origin-left bg-[var(--brand)] transition-transform duration-150 linear"
                    style={{ transform: `scaleX(${timerPct})` }}
                  />
                </div>
              )}
            </li>
          );
        })}
      </ul>
    </div>
  );
}
