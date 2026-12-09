import React, { useEffect, useRef, useState } from 'react';
import { ChevronRight, Minus, Play, RotateCcw, Square, Plus } from 'lucide-react';
import { missingFields, isSkillType, SET_TAGS } from '@/lib/trainingLogic';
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
// calmly centered between borderless ghost -/+ glyphs while tapping the
// number opens the precision wheel sheet.
function Readout({
  label,
  value,
  unit = '',
  target = null,
  onOpen,
  compact = false,
  onStep = null,
  step = 1,
  prevValue = null,
  onMatchPrev = null,
  disabled = false,
}) {
  const goal = formatRange(target);
  const showMatchPrev = !compact && prevValue != null && value !== prevValue && onMatchPrev;
  const fieldLabel = !goal
    ? label
    : value == null
      ? `${label} target · tap to log`
      : `${label} · target ${goal}${unit}`;

  if (compact) {
    return (
      <div>
        <span className="console-field-label">{fieldLabel}</span>
        <div className="mt-1">
          <button type="button" onClick={onOpen} className="block min-w-0 w-full text-left">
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
            <Minus size={19} strokeWidth={1.8} />
          </button>
        ) : (
          <span className="console-ghost-step-spacer" aria-hidden="true" />
        )}

        <button type="button" onClick={onOpen} className="console-readout-trigger">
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
            <Plus size={19} strokeWidth={1.8} />
          </button>
        ) : (
          <span className="console-ghost-step-spacer" aria-hidden="true" />
        )}
      </div>

      {showMatchPrev && (
        <button
          type="button"
          disabled={disabled}
          onClick={() => onMatchPrev(prevValue)}
          className="console-match-link tnum"
        >
          Match prev {prevValue}{unit}
        </button>
      )}
    </div>
  );
}

function SecondaryRow({ label, value, unit = '', onOpen }) {
  return (
    <button type="button" onClick={onOpen} className="console-secondary-row">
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

// Inline hands-free stopwatch for isometric holds & skill practice.
function HoldStopwatch({ setKey, onCommit, disabled = false }) {
  const [status, setStatus] = useState('idle'); // 'idle' | 'prep' | 'running'
  const [usePrep, setUsePrep] = useState(true);
  const [prepLeft, setPrepLeft] = useState(3);
  const [elapsedMs, setElapsedMs] = useState(0);
  const startedAtRef = useRef(null);
  const prepEndsAtRef = useRef(null);
  const lastPrepBeepRef = useRef(null);

  // Reset cleanly whenever the user switches set or exercise.
  useEffect(() => {
    setStatus('idle');
    setElapsedMs(0);
    setPrepLeft(3);
    startedAtRef.current = null;
    prepEndsAtRef.current = null;
    lastPrepBeepRef.current = null;
  }, [setKey]);

  useEffect(() => {
    if (status === 'idle') return undefined;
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
  }, [status]);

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
        <div className="flex items-center gap-2">
          <span className="text-[11px] font-semibold text-[var(--console-steel)]">Get set</span>
          <span className="tnum text-[18px] font-extrabold text-[var(--console-chalk)]">{prepLeft}</span>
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
        <div className="flex items-baseline gap-1.5">
          <span className="h-2 w-2 rounded-full bg-[var(--console-signal,var(--brand))]" aria-hidden="true" />
          <span className="tnum text-[20px] font-extrabold tracking-tight text-[var(--console-chalk)]">
            {display}<span className="ml-0.5 text-[12px] font-semibold text-[var(--console-steel)]">s</span>
          </span>
        </div>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={cancel}
            aria-label="Reset hold timer"
            className="console-stopwatch-icon"
          >
            <RotateCcw size={14} />
          </button>
          <button type="button" onClick={stopAndLog} className="console-stopwatch-stop">
            <Square size={12} fill="currentColor" />
            Stop &amp; log
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="console-stopwatch">
      <button type="button" disabled={disabled} onClick={start} className="console-stopwatch-start">
        <Play size={13} fill="currentColor" />
        Start hold timer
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
        3s prep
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
  prevValue = null,
  onMatchPrev = null,
  onCommitHold = null,
  disabled = false,
}) {
  const type = exercise.type;
  const compact = variant === 'list';
  const setKey = `${exercise.exerciseId}:${set.id ?? set.index}`;
  // Weight tracking is opt-in per exercise per session: the "Set added
  // weight" menu action stores a load on the exercise's sets, and this row
  // then appears so the tracking stays visible. Weighted exercises always
  // show it; skill practice never does.
  const weightTracked = type !== 'weighted' && !isSkillType(type)
    && (exercise.sets || []).some((entry) => Number.isFinite(entry.weight));
  const weightRow = weightTracked ? (
    <SecondaryRow
      label="Added weight"
      value={set.weight}
      unit="kg"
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
          target={set.targetReps}
          onOpen={() => onOpen('reps')}
          compact={compact}
          onStep={onStep ? (delta) => onStep('reps', delta) : null}
          step={step}
          prevValue={prevValue}
          onMatchPrev={onMatchPrev ? (val) => onMatchPrev('reps', val) : null}
          disabled={disabled}
        />
        <SecondaryRow
          label="Added weight"
          value={set.weight}
          unit="kg"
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
          target={set.targetReps}
          onOpen={() => onOpen('reps')}
          compact={compact}
          onStep={onStep ? (delta) => onStep('reps', delta) : null}
          step={step}
          prevValue={prevValue}
          onMatchPrev={onMatchPrev ? (val) => onMatchPrev('reps', val) : null}
          disabled={disabled}
        />
        <SecondaryRow
          label="Hold"
          value={set.actualSec}
          unit="s"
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
    return (
      <div>
        <Readout
          label="Hold"
          value={set.actualSec}
          target={set.targetSec}
          unit="s"
          onOpen={() => onOpen('hold')}
          compact={compact}
          onStep={onStep ? (delta) => onStep('hold', delta) : null}
          step={step}
          prevValue={prevValue}
          onMatchPrev={onMatchPrev ? (val) => onMatchPrev('hold', val) : null}
          disabled={disabled}
        />
        {!compact && onCommitHold && (
          <HoldStopwatch setKey={setKey} onCommit={onCommitHold} disabled={disabled} />
        )}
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

export function EffortRow({ exercise, set, update }) {
  const kind = exercise.rpe ? 'rpe' : exercise.rir ? 'rir' : null;
  if (!kind) return null;
  const stops = kind === 'rpe' ? RPE_STOPS : RIR_STOPS;
  const rawTarget = kind === 'rpe' ? exercise.rpe : exercise.rir;
  const targetValues = parseTargetStops(rawTarget);
  const targetLabels = stops.filter((s) => targetValues.has(s.value)).map((s) => s.label);
  const targetHint = targetLabels.length
    ? `${targetLabels.join('–')} · ${kind.toUpperCase()} ${rawTarget}`
    : `${kind.toUpperCase()} ${rawTarget}`;

  return (
    <div className="console-effort-block">
      <div className="console-effort-head">
        <span className="console-effort-label">Effort</span>
        <span className="console-effort-target tnum">Target {targetHint}</span>
      </div>
      <div className="console-effort-track" role="group" aria-label={`Effort (${kind.toUpperCase()})`}>
        <span className="console-effort-line" aria-hidden="true" />
        {stops.map((stop) => {
          const on = set[kind] === stop.value;
          const isTarget = targetValues.has(stop.value);
          return (
            <button
              key={stop.value}
              type="button"
              aria-pressed={on}
              onClick={() => {
                triggerFeedback('selection');
                update({ [kind]: on ? null : stop.value });
              }}
              className={`console-effort-node-btn ${on ? 'is-on' : ''} ${isTarget ? 'is-target' : ''}`}
            >
              <span className="console-effort-dot" aria-hidden="true" />
              <span className="console-effort-word">{stop.label}</span>
              <span className="console-effort-sub tnum">{stop.sub}</span>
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
