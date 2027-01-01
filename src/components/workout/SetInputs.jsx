import React, { useEffect, useRef, useState } from 'react';
import { ChevronRight, Minus, Play, RotateCcw, Square, Plus } from 'lucide-react';
import { missingFields, isSkillType, SET_TAGS, getWeightUnit, kgToDisplayWeight } from '@/lib/trainingLogic';
import { playRestCountdownSound, triggerFeedback } from '@/lib/workoutFeedback';

export { missingFields, isSkillType };

// "4–6" from a [min, max] target, "5" from a single value.
const formatRange = (target) => {
  if (Array.isArray(target)) return target[0] === target[1] || target[1] == null ? `${target[0]}` : `${target[0]}–${target[1]}`;
  return target ?? null;
};

// Render a target range inside the giant display readout with clean optical
// breathing space around the dash so tight numeral tracking never causes collision.
function TargetValue({ target, unit = '' }) {
  if (Array.isArray(target) && target[1] != null && target[0] !== target[1]) {
    return (
      <span className="console-value-placeholder">
        <span>{target[0]}</span>
        <span className="console-range-sep" aria-hidden="true">–</span>
        <span>{target[1]}</span>
        {unit && <span className="console-value-unit">{unit}</span>}
      </span>
    );
  }
  const single = formatRange(target);
  return (
    <span className="console-value-placeholder">
      {single ?? '—'}
      {single && unit && <span className="console-value-unit">{unit}</span>}
    </span>
  );
}

// Big tappable value. Before anything is logged it shows the target, dimmed,
// so the field reads as "aim for this, tap to log". Once logged, the label
// keeps the target so it is not lost. In Guided mode, the readout floats
// centered between tactile -/+ steppers while tapping the number opens the
// precision wheel sheet, and a clean one-tap action fills the target or
// matches the previous set.
function Readout({
  label,
  value,
  unit = '',
  target = null,
  targetBadge = 'Target',
  onOpen,
  compact = false,
  onStep = null,
  step = 1,
  targetFillValue = null,
  onFillTarget = null,
  prevValue = null,
  onMatchPrev = null,
  disabled = false,
}) {
  const goal = formatRange(target);
  const showMatchPrev = !compact
    && prevValue != null
    && value !== prevValue
    && onMatchPrev;
  const fieldLabel = !goal
    ? label
    : value == null
      ? targetBadge
      : `Logged · target ${goal}${unit}`;
  const triggerAriaLabel = value != null
    ? `${label}: ${value}${unit} completed. Target ${goal || 'none'}${unit}. Tap to edit`
    : goal
      ? `${targetBadge} ${label.toLowerCase()}: ${goal}${unit}. Tap to log exact value`
      : `${label}: not set. Tap to pick value`;

  if (compact) {
    return (
      <div>
        <span className="console-field-label">{fieldLabel}</span>
        <div className="mt-1">
          <button
            type="button"
            disabled={disabled}
            onClick={() => { if (!disabled) onOpen(); }}
            className="block w-full min-w-0 text-left disabled:opacity-45"
          >
            <span className="console-value-compact">
              {value == null ? (
                <TargetValue target={target} unit={unit} />
              ) : (
                <>
                  {value}
                  {unit && <span className="console-value-unit">{unit}</span>}
                </>
              )}
            </span>
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="console-readout-centered">
      <span className="console-field-label console-field-label-centered">{fieldLabel}</span>

      <div className="console-readout-stage">
        {onStep ? (
          <button
            type="button"
            disabled={disabled}
            aria-label={`Decrease ${label.toLowerCase()} by ${step}${unit}`}
            onClick={() => onStep(-step)}
            className="console-ghost-step"
          >
            <Minus size={18} strokeWidth={1.5} />
          </button>
        ) : (
          <span className="console-ghost-step-spacer" aria-hidden="true" />
        )}

        <button
          type="button"
          disabled={disabled}
          aria-label={triggerAriaLabel}
          onClick={() => { if (!disabled) onOpen(); }}
          className="console-readout-trigger disabled:opacity-55"
        >
          <span className="console-value">
            {value == null ? (
              <TargetValue target={target} unit={unit} />
            ) : (
              <>
                {value}
                {unit && <span className="console-value-unit">{unit}</span>}
              </>
            )}
          </span>
        </button>

        {onStep ? (
          <button
            type="button"
            disabled={disabled}
            aria-label={`Increase ${label.toLowerCase()} by ${step}${unit}`}
            onClick={() => onStep(step)}
            className="console-ghost-step"
          >
            <Plus size={18} strokeWidth={1.5} />
          </button>
        ) : (
          <span className="console-ghost-step-spacer" aria-hidden="true" />
        )}
      </div>

      <div className="console-readout-quick">
        {showMatchPrev && (
          <button
            type="button"
            disabled={disabled}
            onClick={() => onMatchPrev(prevValue)}
            className="console-match-link tnum"
          >
            Match prev · {prevValue}{unit}
          </button>
        )}
      </div>
    </div>
  );
}

function SecondaryRow({ label, value, unit = '', onOpen, inline = false, prefix = '', disabled = false }) {
  if (inline) {
    const hasValue = value != null;
    const display = !hasValue
      ? '—'
      : (unit === 'kg' || unit === 'lb') && value === 0
        ? 'BW'
        : `${prefix}${value}${unit ? ` ${unit}` : ''}`;

    return (
      <div className="console-inline-modifier-wrap">
        <button
          type="button"
          disabled={disabled}
          onClick={() => { if (!disabled) onOpen(); }}
          className="console-inline-modifier disabled:opacity-45"
        >
          <span className="console-inline-modifier-label">{label}</span>
          <span className="console-inline-modifier-sep" aria-hidden="true">·</span>
          <span className={`console-inline-modifier-value tnum ${hasValue ? '' : 'is-empty'}`}>
            {display}
          </span>
          <ChevronRight size={13} className="console-inline-modifier-chev" aria-hidden="true" />
        </button>
      </div>
    );
  }

  return (
    <button
      type="button"
      disabled={disabled}
      onClick={() => { if (!disabled) onOpen(); }}
      className="console-secondary-row disabled:opacity-45"
    >
      <span className="text-[12px] font-medium">{label}</span>
      <span className="flex items-center gap-1.5">
        <span className="console-secondary-value">
          {value == null ? <span className="console-value-placeholder">—</span> : value}
          {value != null && unit && (
            <span className="ml-1 text-[12px] font-semibold text-[var(--console-steel)]">{unit}</span>
          )}
        </span>
        <ChevronRight size={15} className="text-[var(--console-steel)]" aria-hidden="true" />
      </span>
    </button>
  );
}

// Unified centered hold readout + live hands-free Califorge chrono instrument.
// Uses requestAnimationFrame to drive the target-zone progress rail directly via
// ref (composite scaleX, 0 React re-renders per frame) and updates the 0.1s
// readout only when the displayed tenth changes.
function HoldReadout({
  setKey,
  value,
  target,
  targetBadge,
  onOpen,
  onStep,
  step,
  prevValue,
  onMatchPrev,
  onCommit,
  onTimerActiveChange = null,
  disabled = false,
}) {
  const [status, setStatus] = useState('idle'); // 'idle' | 'prep' | 'running'
  const [usePrep, setUsePrep] = useState(true);
  const [prepLeft, setPrepLeft] = useState(3);
  const [tenths, setTenths] = useState(0);
  const startedAtRef = useRef(null);
  const prepEndsAtRef = useRef(null);
  const lastPrepBeepRef = useRef(null);
  const lastTenthRef = useRef(0);
  const barFillRef = useRef(null);
  const prepFillRef = useRef(null);

  const goalText = formatRange(target);
  const targetMinSec = Array.isArray(target)
    ? (Number(target[0]) || 10)
    : (Number(target) || 15);
  const targetMaxSec = Array.isArray(target)
    ? (Number(target[1] ?? target[0]) || 15)
    : (Number(target) || 15);

  useEffect(() => {
    setStatus('idle');
    setTenths(0);
    setPrepLeft(3);
    startedAtRef.current = null;
    prepEndsAtRef.current = null;
    lastPrepBeepRef.current = null;
    lastTenthRef.current = 0;
  }, [setKey, disabled]);

  useEffect(() => {
    onTimerActiveChange?.(status !== 'idle');
    return () => onTimerActiveChange?.(false);
  }, [status, onTimerActiveChange]);

  useEffect(() => {
    if (status === 'idle' || disabled) return undefined;
    let frameId = 0;
    const tick = () => {
      const now = Date.now();
      if (status === 'prep') {
        const remainingMs = Math.max(0, prepEndsAtRef.current - now);
        const left = Math.max(0, Math.ceil(remainingMs / 1000));
        if (prepFillRef.current) {
          prepFillRef.current.style.transform = `scaleX(${Math.max(0, Math.min(1, remainingMs / 3000))})`;
        }
        if (left !== lastPrepBeepRef.current) {
          setPrepLeft(left);
          if (left >= 1 && left <= 3) {
            lastPrepBeepRef.current = left;
            playRestCountdownSound(left);
          }
        }
        if (remainingMs <= 0) {
          startedAtRef.current = now;
          lastTenthRef.current = 0;
          setTenths(0);
          setStatus('running');
          triggerFeedback('confirm');
          return;
        }
      } else if (status === 'running') {
        const elapsedMs = Math.max(0, now - startedAtRef.current);
        const ratio = targetMaxSec > 0 ? Math.min(1, elapsedMs / (targetMaxSec * 1000)) : 0;
        if (barFillRef.current) {
          barFillRef.current.style.transform = `scaleX(${ratio})`;
        }
        const nextTenth = Math.floor(elapsedMs / 100);
        if (nextTenth !== lastTenthRef.current) {
          lastTenthRef.current = nextTenth;
          setTenths(nextTenth);
        }
      }
      frameId = requestAnimationFrame(tick);
    };
    frameId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frameId);
  }, [status, disabled, targetMaxSec]);

  const start = () => {
    if (disabled) return;
    triggerFeedback('selection');
    if (usePrep) {
      prepEndsAtRef.current = Date.now() + 3000;
      lastPrepBeepRef.current = null;
      setPrepLeft(3);
      setStatus('prep');
    } else {
      startedAtRef.current = Date.now();
      lastTenthRef.current = 0;
      setTenths(0);
      setStatus('running');
    }
  };

  const stopAndLog = () => {
    if (disabled) return;
    const now = Date.now();
    const totalMs = startedAtRef.current ? Math.max(0, now - startedAtRef.current) : tenths * 100;
    const seconds = Math.max(1, Math.round(totalMs / 1000));
    setStatus('idle');
    setTenths(0);
    startedAtRef.current = null;
    triggerFeedback('confirm');
    onCommit(seconds);
  };

  const cancel = () => {
    triggerFeedback('selection');
    setStatus('idle');
    setTenths(0);
    startedAtRef.current = null;
    prepEndsAtRef.current = null;
  };

  if (status === 'prep') {
    return (
      <div className="console-hold-stage console-hold-enter">
        <span className="sr-only" aria-live="assertive">Get set, {prepLeft}</span>
        <div className="console-hold-meta">
          <span className="console-hold-dot is-prep" aria-hidden="true" />
          <span>Get set{goalText ? ` · Target ${goalText}s` : ''}</span>
        </div>

        <div className="console-hold-clock">
          <span key={prepLeft} className="console-hold-beat console-value" style={{ color: 'var(--brand)' }}>
            {prepLeft}
          </span>
        </div>

        <div className="console-hold-rail" aria-hidden="true">
          <div ref={prepFillRef} className="console-hold-rail-fill" style={{ transform: 'scaleX(1)' }} />
        </div>

        <div className="console-hold-actions">
          <button type="button" onClick={cancel} className="console-hold-reset">
            Cancel
          </button>
        </div>
      </div>
    );
  }

  if (status === 'running') {
    const elapsedSec = tenths / 10;
    const display = elapsedSec.toFixed(1);
    const inTarget = elapsedSec >= targetMinSec;
    const zoneStartPct = targetMaxSec > 0 ? Math.min(92, (targetMinSec / targetMaxSec) * 100) : 75;
    const zoneWidthPct = Math.max(8, 100 - zoneStartPct);

    return (
      <div className="console-hold-stage console-hold-enter">
        <span className="sr-only" aria-live="assertive">Hold timer running</span>
        <div className="console-hold-meta">
          <span className={`console-hold-dot ${inTarget ? 'is-target' : 'is-live'}`} aria-hidden="true" />
          <span>
            {inTarget ? 'Target reached' : 'Holding'}
            {goalText ? ` · ${goalText}s` : ''}
          </span>
        </div>

        <div className="console-hold-clock">
          <span className="console-value">
            {display}
            <span className="console-value-unit">s</span>
          </span>
        </div>

        {/* Precision target-zone rail (60/120fps composite scaleX) */}
        <div className="console-hold-rail-wrap">
          <div className="console-hold-rail" aria-hidden="true">
            {targetMinSec < targetMaxSec && (
              <span
                className="console-hold-zone"
                style={{ left: `${zoneStartPct}%`, width: `${zoneWidthPct}%` }}
              />
            )}
            <div
              ref={barFillRef}
              className={`console-hold-rail-fill ${inTarget ? 'is-target' : ''}`}
              style={{ transform: 'scaleX(0)' }}
            />
          </div>
          <div className="console-hold-ticks tnum" aria-hidden="true">
            <span>0s</span>
            <span>{goalText ? `${goalText}s` : `${targetMaxSec}s`}</span>
          </div>
        </div>

        <div className="console-hold-actions">
          <button type="button" onClick={stopAndLog} className="console-hold-stop">
            <Square size={11} fill="currentColor" aria-hidden="true" />
            Stop &amp; log
          </button>
          <button type="button" onClick={cancel} className="console-hold-reset">
            <RotateCcw size={13} strokeWidth={1.75} aria-hidden="true" />
            Reset
          </button>
        </div>
      </div>
    );
  }

  return (
    <div>
      <Readout
        label="Hold"
        value={value}
        target={target}
        targetBadge={targetBadge}
        unit="s"
        onOpen={onOpen}
        onStep={onStep}
        step={step}
        prevValue={prevValue}
        onMatchPrev={onMatchPrev}
        disabled={disabled}
      />
      <div className="mt-3 flex items-center justify-center gap-4">
        <button type="button" disabled={disabled} onClick={start} className="console-stopwatch-start">
          <Play size={12} fill="currentColor" />
          Hold timer
        </button>
        <button
          type="button"
          disabled={disabled}
          aria-pressed={usePrep}
          onClick={() => {
            triggerFeedback('selection');
            setUsePrep((prev) => !prev);
          }}
          className={`console-stopwatch-prep ${usePrep ? 'is-on' : ''}`}
        >
          3s prep {usePrep ? '· On' : '· Off'}
        </button>
      </div>
    </div>
  );
}

// Inline hands-free stopwatch for isometric holds & skill practice.
function HoldStopwatch({ setKey, onCommit, disabled = false }) {
  const [status, setStatus] = useState('idle'); // 'idle' | 'prep' | 'running'
  const [usePrep, setUsePrep] = useState(true);
  const [prepLeft, setPrepLeft] = useState(3);
  const [elapsedMs, setElapsedMs] = useState(0);
  const startedAtRef = useRef(null);
  const prepEndsAtRef = useRef(null);
  const lastPrepBeepRef = useRef(null);

  // Reset cleanly whenever the user switches set/exercise or pauses the workout.
  useEffect(() => {
    setStatus('idle');
    setElapsedMs(0);
    setPrepLeft(3);
    startedAtRef.current = null;
    prepEndsAtRef.current = null;
    lastPrepBeepRef.current = null;
  }, [setKey, disabled]);

  useEffect(() => {
    if (status === 'idle' || disabled) return undefined;
    const id = window.setInterval(() => {
      const now = Date.now();
      if (status === 'prep') {
        const left = Math.max(0, Math.ceil((prepEndsAtRef.current - now) / 1000));
        setPrepLeft(left);
        if (left >= 1 && left <= 3 && left !== lastPrepBeepRef.current) {
          lastPrepBeepRef.current = left;
          playRestCountdownSound(left);
        }
        if (now >= prepEndsAtRef.current) {
          startedAtRef.current = now;
          setElapsedMs(0);
          setStatus('running');
          triggerFeedback('confirm');
        }
      } else if (status === 'running') {
        setElapsedMs(Math.max(0, now - startedAtRef.current));
      }
    }, 80);
    return () => window.clearInterval(id);
  }, [status, disabled]);

  const start = () => {
    if (disabled) return;
    triggerFeedback('selection');
    if (usePrep) {
      prepEndsAtRef.current = Date.now() + 3000;
      lastPrepBeepRef.current = null;
      setPrepLeft(3);
      setStatus('prep');
    } else {
      startedAtRef.current = Date.now();
      setElapsedMs(0);
      setStatus('running');
    }
  };

  const stopAndLog = () => {
    if (disabled) return;
    const now = Date.now();
    const totalMs = startedAtRef.current ? Math.max(0, now - startedAtRef.current) : elapsedMs;
    const seconds = Math.max(1, Math.round(totalMs / 1000));
    setStatus('idle');
    setElapsedMs(0);
    startedAtRef.current = null;
    triggerFeedback('confirm');
    onCommit(seconds);
  };

  const cancel = () => {
    triggerFeedback('selection');
    setStatus('idle');
    setElapsedMs(0);
    startedAtRef.current = null;
    prepEndsAtRef.current = null;
  };

  if (status === 'prep') {
    return (
      <div className="console-stopwatch is-prep">
        <span className="sr-only" aria-live="assertive">Get set, {prepLeft}</span>
        <div className="flex items-baseline gap-2.5">
          <span className="text-[13px] font-semibold text-[var(--console-steel)]">Get set</span>
          <span className="tnum text-[22px] font-extrabold text-[var(--console-chalk)]">{prepLeft}</span>
        </div>
        <button type="button" onClick={cancel} className="console-stopwatch-ghost">
          Cancel
        </button>
      </div>
    );
  }

  if (status === 'running') {
    const display = (elapsedMs / 1000).toFixed(1);
    return (
      <div className="console-stopwatch is-running">
        <span className="sr-only" aria-live="assertive">Hold timer running</span>
        <div className="flex items-baseline gap-1.5">
          <span className="tnum text-[22px] font-extrabold tracking-tight text-[var(--console-chalk)]">
            {display}<span className="ml-0.5 text-[13px] font-semibold text-[var(--console-steel)]">s</span>
          </span>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={cancel}
            aria-label="Reset hold timer"
            className="console-stopwatch-icon"
          >
            <RotateCcw size={14} />
          </button>
          <button type="button" onClick={stopAndLog} className="console-stopwatch-stop">
            <Square size={10} fill="currentColor" />
            Stop &amp; log
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="console-stopwatch">
      <button type="button" disabled={disabled} onClick={start} className="console-stopwatch-start">
        <Play size={12} fill="currentColor" />
        Hold timer
      </button>
      <button
        type="button"
        disabled={disabled}
        aria-pressed={usePrep}
        onClick={() => {
          triggerFeedback('selection');
          setUsePrep((prev) => !prev);
        }}
        className={`console-stopwatch-prep ${usePrep ? 'is-on' : ''}`}
      >
        3s prep {usePrep ? '· On' : '· Off'}
      </button>
    </div>
  );
}

export default function SetInputs({
  exercise,
  set,
  onOpen,
  variant = 'focus',
  onStep = null,
  step = 1,
  recommendedTarget = null,
  targetFillValue = null,
  onFillTarget = null,
  prevValue = null,
  onMatchPrev = null,
  onCommitHold = null,
  onTimerActiveChange = null,
  disabled = false,
}) {
  const type = exercise.type;
  const compact = variant === 'list';
  const setKey = `${exercise.exerciseId}:${set.id ?? set.index}`;
  const repTarget = recommendedTarget?.field === 'reps'
    ? recommendedTarget.displayTarget
    : (set.suggestedReps ?? set.targetReps);
  const holdTarget = recommendedTarget?.field === 'hold'
    ? recommendedTarget.displayTarget
    : (set.suggestedSec ?? set.targetSec ?? set.holdSec);
  const targetBadge = recommendedTarget?.badge || 'Target';
  // Weight tracking is opt-in per exercise per session: the "Set added
  // weight" menu action stores a load on the exercise's sets, and this row
  // then appears so the tracking stays visible. Weighted exercises always
  // show it; skill practice never does.
  const weightTracked = type !== 'weighted' && !isSkillType(type)
    && (exercise.sets || []).some((entry) => Number.isFinite(entry.weight));
  const weightUnit = getWeightUnit();
  const displayWeight = kgToDisplayWeight(set.weight, weightUnit);
  const weightRow = weightTracked ? (
    <SecondaryRow
      label="Added weight"
      value={displayWeight}
      unit={weightUnit}
      prefix="+"
      inline={!compact}
      disabled={disabled}
      onOpen={() => onOpen('weight')}
    />
  ) : null;

  if (isSkillType(type)) {
    return (
      <div>
        <p className="text-[13px] leading-relaxed text-[var(--console-steel)]">
          Practice for{' '}
          <span className="font-semibold text-[var(--console-chalk)]">{exercise.durationMin} min</span>
          . Log your best hold if you want.
        </p>
        <SecondaryRow
          label="Best hold"
          value={set.actualSec}
          unit="s"
          disabled={disabled}
          onOpen={() => onOpen('hold')}
        />
        {!compact && onCommitHold && type === 'skill' && (
          <HoldStopwatch setKey={setKey} onCommit={onCommitHold} disabled={disabled} />
        )}
      </div>
    );
  }

  if (type === 'weighted') {
    return (
      <div>
        <Readout
          label="Reps"
          value={set.actualReps}
          target={repTarget}
          targetBadge={targetBadge}
          onOpen={() => onOpen('reps')}
          compact={compact}
          onStep={onStep ? (delta) => onStep('reps', delta) : null}
          step={step}
          targetFillValue={targetFillValue}
          onFillTarget={onFillTarget ? (val) => onFillTarget('reps', val) : null}
          prevValue={prevValue}
          onMatchPrev={onMatchPrev ? (val) => onMatchPrev('reps', val) : null}
          disabled={disabled}
        />
        <SecondaryRow
          label="Added weight"
          value={displayWeight}
          unit={weightUnit}
          prefix="+"
          inline={!compact}
          disabled={disabled}
          onOpen={() => onOpen('weight')}
        />
      </div>
    );
  }

  if (type === 'reps_hold') {
    return (
      <div>
        <Readout
          label="Reps"
          value={set.actualReps}
          target={repTarget}
          targetBadge={targetBadge}
          onOpen={() => onOpen('reps')}
          compact={compact}
          onStep={onStep ? (delta) => onStep('reps', delta) : null}
          step={step}
          targetFillValue={targetFillValue}
          onFillTarget={onFillTarget ? (val) => onFillTarget('reps', val) : null}
          prevValue={prevValue}
          onMatchPrev={onMatchPrev ? (val) => onMatchPrev('reps', val) : null}
          disabled={disabled}
        />
        <SecondaryRow
          label="Hold"
          value={set.actualSec}
          unit="s"
          inline={!compact}
          disabled={disabled}
          onOpen={() => onOpen('hold')}
        />
        {!compact && onCommitHold && (
          <HoldStopwatch setKey={setKey} onCommit={onCommitHold} disabled={disabled} />
        )}
        {weightRow}
      </div>
    );
  }

  if (type === 'hold') {
    if (!compact && onCommitHold) {
      return (
        <div>
          <HoldReadout
            setKey={setKey}
            value={set.actualSec}
            target={holdTarget}
            targetBadge={targetBadge}
            onOpen={() => onOpen('hold')}
            onStep={onStep ? (delta) => onStep('hold', delta) : null}
            step={step}
            prevValue={prevValue}
            onMatchPrev={onMatchPrev ? (val) => onMatchPrev('hold', val) : null}
            onCommit={onCommitHold}
            onTimerActiveChange={onTimerActiveChange}
            disabled={disabled}
          />
          {weightRow}
        </div>
      );
    }
    return (
      <div>
        <Readout
          label="Hold"
          value={set.actualSec}
          target={holdTarget}
          targetBadge={targetBadge}
          unit="s"
          onOpen={() => onOpen('hold')}
          compact={compact}
          onStep={onStep ? (delta) => onStep('hold', delta) : null}
          step={step}
          targetFillValue={targetFillValue}
          onFillTarget={onFillTarget ? (val) => onFillTarget('hold', val) : null}
          prevValue={prevValue}
          onMatchPrev={onMatchPrev ? (val) => onMatchPrev('hold', val) : null}
          disabled={disabled}
        />
        {weightRow}
      </div>
    );
  }

  return (
    <div>
      <Readout
        label="Reps"
        value={set.actualReps}
        target={set.targetReps}
        onOpen={() => onOpen('reps')}
        compact={compact}
        onStep={onStep ? (delta) => onStep('reps', delta) : null}
        step={step}
        targetFillValue={targetFillValue}
        onFillTarget={onFillTarget ? (val) => onFillTarget('reps', val) : null}
        prevValue={prevValue}
        onMatchPrev={onMatchPrev ? (val) => onMatchPrev('reps', val) : null}
        disabled={disabled}
      />
      {weightRow}
    </div>
  );
}

const RPE_STOPS = [
  { value: '7', label: 'Smooth', sub: '7' },
  { value: '8', label: 'Solid', sub: '8' },
  { value: '9', label: 'Hard', sub: '9' },
  { value: '10', label: 'Max', sub: '10' },
];

const RIR_STOPS = [
  { value: '3', label: 'Easy', sub: '3+' },
  { value: '2', label: 'Solid', sub: '2' },
  { value: '1', label: 'Hard', sub: '1' },
  { value: '0', label: 'Max', sub: '0' },
];

// Parse prescribed target strings like "8", "7–8", "1–2", "2" into matching stop values.
function parseTargetStops(rawTarget) {
  if (!rawTarget) return new Set();
  const nums = String(rawTarget).match(/\d+/g)?.map(Number) || [];
  if (!nums.length) return new Set();
  const lo = Math.min(...nums);
  const hi = Math.max(...nums);
  const set = new Set();
  for (let n = lo; n <= hi; n += 1) set.add(String(n));
  return set;
}

export function EffortRow({ exercise, set, update, disabled = false }) {
  const kind = exercise.rpe ? 'rpe' : exercise.rir ? 'rir' : null;
  if (!kind) return null;
  const stops = kind === 'rpe' ? RPE_STOPS : RIR_STOPS;
  const rawTarget = kind === 'rpe' ? exercise.rpe : exercise.rir;
  const targetValues = parseTargetStops(rawTarget);
  const activeIdx = stops.findIndex((s) => set[kind] === s.value);
  const activeStop = activeIdx >= 0 ? stops[activeIdx] : null;

  return (
    <div className="console-effort-block">
      <div className="console-effort-head">
        <span className="console-effort-label">Effort</span>
        <span className={`console-effort-meta tnum ${activeStop ? 'is-active' : ''}`}>
          {activeStop ? activeStop.label : `${kind.toUpperCase()} ${rawTarget}`}
        </span>
      </div>

      <div className="console-effort-scale" role="group" aria-label={`Effort (${kind.toUpperCase()})`}>
        <span
          aria-hidden="true"
          className="console-effort-indicator"
          style={{
            opacity: activeIdx >= 0 ? 1 : 0,
            transform: `translate3d(${Math.max(0, activeIdx) * 40}px, 0, 0)`,
          }}
        />
        {stops.map((stop) => {
          const on = set[kind] === stop.value;
          const isTarget = targetValues.has(stop.value);
          return (
            <button
              key={stop.value}
              type="button"
              disabled={disabled}
              aria-pressed={on}
              aria-label={`${stop.label} (${kind.toUpperCase()} ${stop.sub})${isTarget ? ', target' : ''}`}
              onClick={() => {
                if (disabled) return;
                triggerFeedback('selection');
                update({ [kind]: on ? null : stop.value });
              }}
              className={`console-effort-num tnum disabled:opacity-35 ${on ? 'is-on' : ''} ${isTarget ? 'is-target' : ''}`}
            >
              <span>{stop.sub}</span>
              {isTarget && !on && <span className="console-effort-rule" aria-hidden="true" />}
            </button>
          );
        })}
      </div>
    </div>
  );
}

export function SetTagsRow({ set, update, disabled = false }) {
  const activeTags = Array.isArray(set?.tags) ? set.tags : [];

  const toggleTag = (tagId) => {
    if (disabled) return;
    triggerFeedback('selection');
    const exists = activeTags.includes(tagId);
    const next = exists ? activeTags.filter((id) => id !== tagId) : [...activeTags, tagId];
    update({ tags: next });
  };

  return (
    <div className="console-tags-row" role="group" aria-label="Form and tendon feel">
      <span className="console-tags-label">Feel</span>
      <div className="console-tags-track no-scrollbar">
        {SET_TAGS.map((tag) => {
          const on = activeTags.includes(tag.id);
          return (
            <button
              key={tag.id}
              type="button"
              disabled={disabled}
              aria-pressed={on}
              onClick={() => toggleTag(tag.id)}
              className={`console-tag-btn ${tag.kind === 'tendon' ? 'is-tendon' : ''} ${on ? 'is-on' : ''}`}
            >
              {tag.label}
            </button>
          );
        })}
      </div>
    </div>
  );
}
